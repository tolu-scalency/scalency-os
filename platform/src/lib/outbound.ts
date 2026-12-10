import "server-only";
import type { SupabaseClient } from "@supabase/supabase-js";
import { aiReady, claude } from "./ai";
import { appUrl } from "./money";
import { logActivity, queueMessage, tagContact, upsertContact } from "./growth";

// Outbound lead generation, the way Tolu described it:
// 1. Find businesses by niche and area (Google Places, or Companies House which is free).
// 2. The AI visits each website and scores the fit out of 100, with the issues it could fix.
// 3. Good leads go into a cold email sequence. The AI writes each email for that business.
// 4. Mailboxes rotate, with daily limits and a warm-up, and only send on weekdays in working hours.
// 5. A reply stops the sequence straight away (database trigger); the AI reads it and sorts it:
//    interested leads are tagged and get a task, unsubscribes are honoured.

export const placesReady = () => Boolean(process.env.GOOGLE_PLACES_API_KEY);
export const companiesHouseReady = () => Boolean(process.env.COMPANIES_HOUSE_API_KEY);

export type FoundLead = { company: string; website?: string | null; phone?: string | null; address?: string | null; rating?: number | null; reviews?: number | null; company_number?: string | null; external_id: string };

export async function searchGoogle(niche: string, area: string, max = 60): Promise<FoundLead[]> {
  const key = process.env.GOOGLE_PLACES_API_KEY;
  if (!key) throw new Error("Google search isn't switched on yet (GOOGLE_PLACES_API_KEY in Netlify).");
  const out: FoundLead[] = [];
  let pageToken: string | undefined;
  for (let page = 0; page < 3 && out.length < max; page++) {
    const res = await fetch("https://places.googleapis.com/v1/places:searchText", {
      method: "POST",
      headers: {
        "content-type": "application/json",
        "x-goog-api-key": key,
        "x-goog-fieldmask": "places.id,places.displayName,places.formattedAddress,places.websiteUri,places.internationalPhoneNumber,places.rating,places.userRatingCount,places.businessStatus,nextPageToken",
      },
      body: JSON.stringify({ textQuery: `${niche} in ${area}`, pageSize: 20, regionCode: "GB", ...(pageToken ? { pageToken } : {}) }),
      signal: AbortSignal.timeout(20_000),
    });
    const data = (await res.json().catch(() => ({}))) as { places?: Record<string, unknown>[]; nextPageToken?: string; error?: { message?: string } };
    if (!res.ok) throw new Error(data.error?.message ?? `Google error ${res.status}`);
    for (const p of data.places ?? []) {
      if (p.businessStatus && p.businessStatus !== "OPERATIONAL") continue;
      out.push({
        company: String((p.displayName as { text?: string })?.text ?? "").slice(0, 200),
        website: (p.websiteUri as string) ?? null,
        phone: (p.internationalPhoneNumber as string) ?? null,
        address: (p.formattedAddress as string) ?? null,
        rating: (p.rating as number) ?? null,
        reviews: (p.userRatingCount as number) ?? null,
        external_id: String(p.id),
      });
    }
    pageToken = data.nextPageToken;
    if (!pageToken) break;
  }
  return out.filter((l) => l.company).slice(0, max);
}

export async function searchCompaniesHouse(niche: string, area: string, max = 100): Promise<FoundLead[]> {
  const key = process.env.COMPANIES_HOUSE_API_KEY;
  if (!key) throw new Error("Companies House search isn't switched on yet. Get a free key at developer.company-information.service.gov.uk and add COMPANIES_HOUSE_API_KEY in Netlify.");
  const q = new URLSearchParams({ company_name_includes: niche, location: area, company_status: "active", size: String(Math.min(max, 100)) });
  const res = await fetch(`https://api.company-information.service.gov.uk/advanced-search/companies?${q}`, {
    headers: { authorization: "Basic " + Buffer.from(`${key}:`).toString("base64") },
    signal: AbortSignal.timeout(20_000),
  });
  if (res.status === 404) return [];
  const data = (await res.json().catch(() => ({}))) as { items?: { company_name?: string; company_number?: string; registered_office_address?: Record<string, string> }[] };
  if (!res.ok) throw new Error(`Companies House error ${res.status}`);
  return (data.items ?? []).map((c) => ({
    company: String(c.company_name ?? "").slice(0, 200),
    company_number: c.company_number ?? null,
    address: c.registered_office_address ? Object.values(c.registered_office_address).filter(Boolean).join(", ") : null,
    external_id: String(c.company_number),
  }));
}

// ---- Research --------------------------------------------------------------------------------------

type Site = { ok: boolean; title?: string; description?: string; text?: string; emails: string[]; signals: string[] };

const BAD_EMAIL = /\.(png|jpe?g|gif|webp|svg)$|example\.|sentry|wixpress|@[0-9]|godaddy|domain\.com/i;

export async function readSite(url: string): Promise<Site> {
  const u = /^https?:\/\//.test(url) ? url : `https://${url}`;
  try {
    const host = new URL(u).hostname;
    if (/^(localhost|127\.|10\.|192\.168\.|169\.254\.|0\.|172\.(1[6-9]|2\d|3[01])\.|\[)/.test(host) || host.endsWith(".internal") || host.endsWith(".local")) return { ok: false, emails: [], signals: [] };
    const res = await fetch(u, { headers: { "user-agent": "Mozilla/5.0 (compatible; ScalencyResearch/1.0)" }, redirect: "follow", signal: AbortSignal.timeout(12_000) });
    if (!res.ok) return { ok: false, emails: [], signals: [`Website returned ${res.status}`] };
    const html = (await res.text()).slice(0, 400_000);
    const lower = html.toLowerCase();
    const title = /<title[^>]*>([^<]{1,200})/i.exec(html)?.[1]?.trim();
    const description = /<meta[^>]+name=["']description["'][^>]+content=["']([^"']{1,400})/i.exec(html)?.[1]?.trim();
    const emails = [...new Set((html.match(/[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,}/g) ?? []).map((e) => e.toLowerCase()).filter((e) => !BAD_EMAIL.test(e)))].slice(0, 5);
    const signals: string[] = [];
    if (!u.startsWith("https://") || res.url.startsWith("http://")) signals.push("No secure (https) website");
    if (!/calendly|book(ing)?[- ]?(now|online|a)|acuity|setmore|fresha|treatwell|square\.site|simplybook/.test(lower)) signals.push("No online booking found");
    if (!/intercom|tawk|crisp|drift|livechat|tidio|hubspot|zendesk|chat-widget|webchat/.test(lower)) signals.push("No live chat on the website");
    if (!/<form/.test(lower)) signals.push("No contact form found");
    if (!/viewport/.test(lower)) signals.push("Website may not work well on phones");
    if (/facebook\.com\/tr|fbq\(/.test(lower)) signals.push("Runs Facebook ads (pixel found)");
    if (/googletagmanager|gtag\(/.test(lower)) signals.push("Uses Google tracking");
    const text = html
      .replace(/<script[\s\S]*?<\/script>|<style[\s\S]*?<\/style>|<noscript[\s\S]*?<\/noscript>/gi, " ")
      .replace(/<[^>]+>/g, " ")
      .replace(/&nbsp;|&amp;|&#\d+;/g, " ")
      .replace(/\s+/g, " ")
      .trim()
      .slice(0, 6000);
    return { ok: true, title, description, text, emails, signals };
  } catch {
    return { ok: false, emails: [], signals: ["Website didn't load"] };
  }
}

export type Research = { summary: string; issues: string[]; angle: string; decision_maker?: string; email?: string; signals: string[]; website_ok: boolean };

/** Visits the lead's website and scores the fit out of 100. Works without the AI too (simpler score). */
export async function researchLead(lead: { company: string; website?: string | null; niche?: string | null; area?: string | null; rating?: number | null; reviews?: number | null }, offer: string): Promise<{ score: number; research: Research; email?: string }> {
  const site = lead.website ? await readSite(lead.website) : { ok: false, emails: [], signals: ["No website listed"] };
  const base = Math.min(100, 40 + site.signals.filter((s) => s.startsWith("No ")).length * 10 + (lead.reviews && lead.reviews > 20 ? 10 : 0));
  if (!aiReady()) {
    return { score: base, research: { summary: site.title ?? lead.company, issues: site.signals, angle: "", signals: site.signals, website_ok: site.ok }, email: site.emails[0] };
  }
  const r = await claude({
    fast: true,
    maxTokens: 900,
    system:
      "You research small businesses for an agency's outbound sales. Score how well the business fits the agency's offer (0 to 100) and list concrete issues the agency could fix, based only on the evidence given. Never invent facts. UK English, plain words.",
    messages: [
      {
        role: "user",
        content: `Our offer: ${offer || "AI front desk, fast lead follow-up, booking and reminders for service businesses"}\n\nBusiness: ${lead.company}\nNiche: ${lead.niche ?? ""}\nArea: ${lead.area ?? ""}\nGoogle rating: ${lead.rating ?? "unknown"} from ${lead.reviews ?? "unknown"} reviews\nWebsite: ${lead.website ?? "none"}\nWebsite title: ${site.title ?? ""}\nDescription: ${site.description ?? ""}\nChecks: ${site.signals.join("; ")}\nEmails found: ${site.emails.join(", ")}\nWebsite text: ${site.text ?? "(couldn't read the website)"}`,
      },
    ],
    tool: {
      name: "research",
      description: "The research result.",
      input_schema: {
        type: "object",
        properties: {
          score: { type: "number", description: "0 to 100 fit score" },
          summary: { type: "string", description: "One or two sentences on what the business does." },
          issues: { type: "array", items: { type: "string" }, description: "Up to 4 specific issues we could fix." },
          angle: { type: "string", description: "The one thing to open a cold email with." },
          decision_maker: { type: "string", description: "Owner or manager name if the website names one, otherwise empty." },
          email: { type: "string", description: "Best email address to contact them, from the emails found, otherwise empty." },
        },
        required: ["score", "summary", "issues", "angle"],
      },
    },
  });
  const i = r.input ?? {};
  const score = Math.max(0, Math.min(100, Math.round(Number(i.score ?? base))));
  const email = String(i.email ?? "").trim().toLowerCase() || site.emails[0];
  return {
    score: r.input ? score : base,
    email: email || undefined,
    research: {
      summary: String(i.summary ?? site.title ?? lead.company).slice(0, 600),
      issues: (Array.isArray(i.issues) ? i.issues : site.signals).slice(0, 5).map((x) => String(x).slice(0, 200)),
      angle: String(i.angle ?? "").slice(0, 400),
      decision_maker: String(i.decision_maker ?? "").slice(0, 80) || undefined,
      signals: site.signals,
      website_ok: site.ok,
    },
  };
}

// ---- Writing and sending ---------------------------------------------------------------------------

export type SeqStep = { delay_days: number; subject: string; body: string };

function fill(tpl: string, v: Record<string, string>) {
  return tpl.replace(/\{\{\s*(\w+)\s*\}\}/g, (m, k) => (k in v ? v[k] : m));
}

async function writeEmail(seq: { offer: string | null; personalise: boolean }, step: SeqStep, stepNo: number, lead: { company: string; website: string | null; research: Research | null }, vars: Record<string, string>, sender: string) {
  const base = { subject: fill(step.subject, vars), body: fill(step.body, vars) };
  if (!seq.personalise || !aiReady()) return base;
  const r = await claude({
    fast: true,
    maxTokens: 700,
    system:
      "You write short, personal cold emails for a small agency in UK English. Plain text, under 120 words, no hype, no em dashes, no fake familiarity, no made-up facts or results. Keep the meaning and any links of the template, make it specific to this business using the research. Sign off with the sender's first name only.",
    messages: [
      {
        role: "user",
        content: `Email ${stepNo + 1} of the sequence.\nOur offer: ${seq.offer ?? ""}\nSender: ${sender}\nBusiness: ${lead.company} (${lead.website ?? "no website"})\nResearch: ${JSON.stringify(lead.research ?? {})}\n\nTemplate subject: ${base.subject}\nTemplate body:\n${base.body}`,
      },
    ],
    tool: { name: "email", description: "The email.", input_schema: { type: "object", properties: { subject: { type: "string" }, body: { type: "string" } }, required: ["subject", "body"] } },
  });
  const subject = String(r.input?.subject ?? "").trim();
  const body = String(r.input?.body ?? "").trim();
  return subject && body ? { subject: subject.slice(0, 200), body: body.slice(0, 4000) } : base;
}

/** Mailboxes that may send cold email today, with how many each has left. */
async function mailboxes(admin: SupabaseClient, accountId: string) {
  const { data: limits } = await admin.from("mailbox_limits").select("sender_id, daily_limit, warmup, warmup_started_at, outbound").eq("account_id", accountId).eq("outbound", true);
  const { data: senders } = await admin.from("email_senders").select("id, from_name, from_email").eq("account_id", accountId).eq("status", "verified");
  const dayStart = new Date();
  dayStart.setUTCHours(0, 0, 0, 0);
  const out: { id: string; name: string; left: number }[] = [];
  for (const l of limits ?? []) {
    const s = (senders ?? []).find((x) => x.id === l.sender_id);
    if (!s) continue;
    const days = Math.floor((Date.now() - new Date(l.warmup_started_at).getTime()) / 86400000);
    const cap = l.warmup ? Math.min(l.daily_limit, 5 + days * 3) : l.daily_limit;
    const { count } = await admin.from("messages").select("id", { count: "exact", head: true }).eq("sender_id", s.id).gte("created_at", dayStart.toISOString());
    out.push({ id: s.id, name: s.from_name || s.from_email, left: Math.max(0, cap - (count ?? 0)) });
  }
  return out;
}

/** Weekdays 8am to 6pm UK time only. */
export function inSendingWindow(d = new Date()) {
  const parts = new Intl.DateTimeFormat("en-GB", { timeZone: "Europe/London", weekday: "short", hour: "2-digit", hour12: false }).formatToParts(d);
  const wd = parts.find((p) => p.type === "weekday")?.value ?? "";
  const h = Number(parts.find((p) => p.type === "hour")?.value ?? 0);
  return !["Sat", "Sun"].includes(wd) && h >= 8 && h < 18;
}

/** Adds leads to a sequence (creating contacts for them). Returns how many were added. */
export async function enrolLeads(admin: SupabaseClient, accountId: string, sequenceId: string, leadIds: string[]) {
  let added = 0;
  const { data: leads } = await admin.from("outbound_leads").select("*").eq("account_id", accountId).in("id", leadIds.slice(0, 200));
  for (const l of leads ?? []) {
    if (!l.email) continue;
    let contactId = l.contact_id as string | null;
    if (!contactId) {
      contactId = await upsertContact(admin, accountId, { email: l.email, phone: l.phone, name: (l.research as Research | null)?.decision_maker ?? null, source: "Outbound", custom: { company: l.company, website: l.website ?? "" } });
      if (!contactId) continue;
      await admin.from("outbound_leads").update({ contact_id: contactId }).eq("id", l.id);
    }
    const { error } = await admin.from("outbound_enrolments").insert({ account_id: accountId, sequence_id: sequenceId, lead_id: l.id, contact_id: contactId, next_send_at: new Date().toISOString() });
    if (!error) {
      added++;
      await admin.from("outbound_leads").update({ status: "in_sequence" }).eq("id", l.id);
    }
  }
  return added;
}

export async function classifyReply(text: string) {
  if (!aiReady()) {
    const t = text.toLowerCase();
    const kind = /unsubscribe|remove me|stop emailing/.test(t) ? "unsubscribe" : /out of (the )?office|annual leave|auto.?reply/.test(t) ? "out_of_office" : /not interested|no thanks|no thank you/.test(t) ? "not_interested" : "question";
    return { kind, summary: text.slice(0, 200) };
  }
  const r = await claude({
    fast: true,
    maxTokens: 300,
    system: "Sort a reply to a cold email. UK English.",
    messages: [{ role: "user", content: text.slice(0, 4000) }],
    tool: {
      name: "sort",
      description: "How to treat the reply.",
      input_schema: {
        type: "object",
        properties: { kind: { type: "string", enum: ["interested", "question", "not_now", "not_interested", "unsubscribe", "out_of_office"] }, summary: { type: "string", description: "One sentence." } },
        required: ["kind", "summary"],
      },
    },
  });
  return { kind: String(r.input?.kind ?? "question"), summary: String(r.input?.summary ?? text.slice(0, 200)).slice(0, 300) };
}

/** Researches one saved lead and stores the result. */
export async function researchSaved(admin: SupabaseClient, leadId: string) {
  const { data: l } = await admin.from("outbound_leads").select("*").eq("id", leadId).maybeSingle();
  if (!l) return;
  const { data: seq } = await admin.from("outbound_sequences").select("offer").eq("account_id", l.account_id).not("offer", "is", null).order("updated_at", { ascending: false }).limit(1).maybeSingle();
  const r = await researchLead(l, seq?.offer ?? "");
  await admin
    .from("outbound_leads")
    .update({ score: r.score, research: r.research, researched_at: new Date().toISOString(), research_queued: false, email: l.email ?? r.email ?? null, status: l.status === "new" ? "researched" : l.status })
    .eq("id", l.id);
}

/** The clock: research queued leads, send due sequence emails and sort new replies. */
export async function runOutbound(admin: SupabaseClient) {
  const { data: queued } = await admin.from("outbound_leads").select("id").eq("research_queued", true).order("created_at").limit(3);
  await Promise.all((queued ?? []).map((q) => researchSaved(admin, q.id).catch(() => admin.from("outbound_leads").update({ research_queued: false }).eq("id", q.id))));

  // 1. Sort replies.
  const { data: replies } = await admin.from("outbound_enrolments").select("id, account_id, contact_id, lead_id, reply_message_id, sequence_id").eq("status", "replied").is("reply_kind", null).limit(10);
  for (const e of replies ?? []) {
    const { data: msg } = e.reply_message_id ? await admin.from("messages").select("body").eq("id", e.reply_message_id).maybeSingle() : { data: null };
    const sorted = await classifyReply(String(msg?.body ?? ""));
    await admin.from("outbound_enrolments").update({ reply_kind: sorted.kind, reply_summary: sorted.summary }).eq("id", e.id);
    const leadStatus = sorted.kind === "interested" || sorted.kind === "question" ? "interested" : sorted.kind === "not_interested" || sorted.kind === "unsubscribe" ? "not_fit" : "replied";
    await admin.from("outbound_leads").update({ status: leadStatus }).eq("id", e.lead_id);
    if (sorted.kind === "unsubscribe") await admin.from("contacts").update({ email_unsubscribed_at: new Date().toISOString() }).eq("id", e.contact_id);
    if (sorted.kind === "out_of_office") {
      // Carry on with the sequence after they're back (a week later).
      await admin.from("outbound_enrolments").update({ status: "active", reply_kind: null, replied_at: null, next_send_at: new Date(Date.now() + 7 * 86400000).toISOString() }).eq("id", e.id);
      continue;
    }
    if (sorted.kind === "interested" || sorted.kind === "question") {
      const { data: seq } = await admin.from("outbound_sequences").select("tag_on_interested").eq("id", e.sequence_id).maybeSingle();
      await tagContact(admin, e.account_id, e.contact_id, seq?.tag_on_interested ?? "Interested");
      await admin.from("tasks").insert({ account_id: e.account_id, contact_id: e.contact_id, title: `Cold email reply: ${sorted.summary}`.slice(0, 200), due_on: new Date().toISOString().slice(0, 10) });
    }
    await logActivity(admin, e.account_id, e.contact_id, "outbound", `Replied to cold email (${sorted.kind.replace(/_/g, " ")}): ${sorted.summary}`);
  }

  // 2. Send what's due, in working hours only.
  if (!inSendingWindow()) return;
  const { data: due } = await admin.from("outbound_enrolments").select("*").eq("status", "active").lte("next_send_at", new Date().toISOString()).order("next_send_at").limit(15);
  const boxes = new Map<string, { id: string; name: string; left: number }[]>();
  for (const e of due ?? []) {
    const { data: seq } = await admin.from("outbound_sequences").select("*").eq("id", e.sequence_id).maybeSingle();
    if (!seq || seq.status !== "active") continue;
    const steps = (seq.steps as SeqStep[]) ?? [];
    const step = steps[e.step];
    if (!step) {
      await admin.from("outbound_enrolments").update({ status: "finished" }).eq("id", e.id);
      continue;
    }
    if (!boxes.has(e.account_id)) boxes.set(e.account_id, await mailboxes(admin, e.account_id));
    const list = boxes.get(e.account_id)!;
    // Stay with the lead's first mailbox so the thread looks natural; otherwise the one with most room.
    const box = (e.sender_id ? list.find((b) => b.id === e.sender_id && b.left > 0) : null) ?? [...list].sort((a, b) => b.left - a.left)[0];
    if (!box || box.left <= 0) continue; // no room today, try tomorrow
    const { data: lead } = await admin.from("outbound_leads").select("company, website, research").eq("id", e.lead_id).maybeSingle();
    const { data: c } = await admin.from("contacts").select("first_name").eq("id", e.contact_id).maybeSingle();
    let video = "";
    if (seq.video_link_id) {
      const { data: v } = await admin.from("video_links").select("public_key").eq("id", seq.video_link_id).maybeSingle();
      if (v) video = `${appUrl()}/go/watch/${v.public_key}?c=${e.contact_id}`;
    }
    const research = (lead?.research as Research | null) ?? null;
    const vars = { company: lead?.company ?? "", first_name: c?.first_name ?? "there", website: lead?.website ?? "", issue: research?.issues?.[0] ?? "", video_link: video, sender: box.name.split(" ")[0] };
    const mail = await writeEmail({ offer: seq.offer, personalise: seq.personalise }, step, e.step, { company: lead?.company ?? "", website: lead?.website ?? null, research }, vars, box.name);
    const q = await queueMessage(admin, { accountId: e.account_id, contactId: e.contact_id, channel: "email", subject: mail.subject, body: mail.body, senderId: box.id, marketing: true });
    if (q.skipped) {
      await admin.from("outbound_enrolments").update({ status: "stopped", error: q.skipped }).eq("id", e.id);
      continue;
    }
    box.left -= 1;
    const next = steps[e.step + 1];
    await admin
      .from("outbound_enrolments")
      .update({ step: e.step + 1, last_message_id: q.id, sender_id: box.id, status: next ? "active" : "finished", next_send_at: new Date(Date.now() + (next ? Math.max(1, next.delay_days) : 0) * 86400000).toISOString() })
      .eq("id", e.id)
      .eq("status", "active");
  }
}
