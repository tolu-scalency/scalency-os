"use server";

import { refresh } from "next/cache";
import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import { adminClient } from "@/lib/admin";
import { can, getWorkspace } from "@/lib/data";
import { text, type ActionResult } from "@/lib/forms";
import { NO_ACCESS } from "@/lib/permissions";
import { claude } from "@/lib/ai";
import { cleanEmail, cleanPhone } from "@/lib/growth";
import { enrolLeads, researchSaved, searchCompaniesHouse, searchGoogle, type SeqStep } from "@/lib/outbound";

async function access() {
  const ws = await getWorkspace();
  return can(ws, "marketing.manage") ? ws : null;
}
const json = (fd: FormData, key: string) => {
  try {
    return JSON.parse(String(fd.get(key) ?? "[]"));
  } catch {
    return [];
  }
};

// ---- Lead finder ---------------------------------------------------------------------------------

export async function findLeads(_p: ActionResult, fd: FormData): Promise<ActionResult> {
  const ws = await access();
  const admin = adminClient();
  if (!ws || !admin) return { error: NO_ACCESS };
  const niche = text(fd, "niche", 120);
  const area = text(fd, "area", 120);
  const source = text(fd, "source", 20) === "companies_house" ? "companies_house" : "google";
  if (!niche || !area) return { error: "Enter a niche and an area, like dentists in Leeds." };
  let found;
  try {
    found = source === "google" ? await searchGoogle(niche, area) : await searchCompaniesHouse(niche, area);
  } catch (e) {
    const msg = e instanceof Error ? e.message : "The search failed.";
    await admin.from("lead_searches").insert({ account_id: ws.account.id, niche, area, source, status: "failed", error: msg.slice(0, 300), created_by: ws.userId });
    return { error: msg };
  }
  const { data: search } = await admin.from("lead_searches").insert({ account_id: ws.account.id, niche, area, source, found: found.length, created_by: ws.userId }).select("id").single();
  const rows = found.map((f) => ({ account_id: ws.account.id, search_id: search?.id ?? null, niche, area, source, company: f.company, website: f.website ?? null, phone: cleanPhone(f.phone), address: f.address ?? null, rating: f.rating ?? null, reviews: f.reviews ?? null, company_number: f.company_number ?? null, external_id: f.external_id, research_queued: Boolean(f.website) && fd.get("research") === "on" }));
  let added = 0;
  for (let i = 0; i < rows.length; i += 50) {
    const { data } = await admin.from("outbound_leads").upsert(rows.slice(i, i + 50), { onConflict: "account_id,source,external_id", ignoreDuplicates: true }).select("id");
    added += data?.length ?? 0;
  }
  refresh();
  return { ok: `Found ${found.length} businesses, ${added} new.${fd.get("research") === "on" ? " The AI is researching the ones with websites, a few each minute." : ""}` };
}

export async function addLead(_p: ActionResult, fd: FormData): Promise<ActionResult> {
  const ws = await access();
  if (!ws) return { error: NO_ACCESS };
  const company = text(fd, "company", 200);
  if (!company) return { error: "Add the business name." };
  const website = text(fd, "website", 300);
  const supabase = await createClient();
  const { error } = await supabase.from("outbound_leads").insert({
    account_id: ws.account.id,
    company,
    website: website || null,
    email: cleanEmail(text(fd, "email", 200)),
    phone: cleanPhone(text(fd, "phone", 40)),
    source: "manual",
    external_id: `m-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
    research_queued: Boolean(website),
  });
  if (error) return { error: "We couldn't add the lead." };
  refresh();
  return { ok: "Lead added." };
}

export async function leadAction(_p: ActionResult, fd: FormData): Promise<ActionResult> {
  const ws = await access();
  const admin = adminClient();
  if (!ws || !admin) return { error: NO_ACCESS };
  const ids = fd.getAll("lead").map(String).filter((x) => /^[0-9a-f-]{36}$/.test(x)).slice(0, 200);
  const one = text(fd, "one", 40);
  const what = text(fd, "do", 20);
  const supabase = await createClient();
  if (one) {
    await researchSaved(admin, one);
    refresh();
    return { ok: "Researched." };
  }
  if (!ids.length) return { error: "Tick the leads first." };
  if (what === "research") {
    await supabase.from("outbound_leads").update({ research_queued: true }).eq("account_id", ws.account.id).in("id", ids).not("website", "is", null);
    refresh();
    return { ok: "Queued. The AI researches a few each minute." };
  }
  if (what === "not_fit") {
    await supabase.from("outbound_leads").update({ status: "not_fit" }).eq("account_id", ws.account.id).in("id", ids);
    refresh();
    return { ok: "Marked as not a fit." };
  }
  if (what === "delete") {
    await supabase.from("outbound_leads").delete().eq("account_id", ws.account.id).in("id", ids);
    refresh();
    return { ok: "Deleted." };
  }
  if (what === "enrol") {
    const seq = text(fd, "sequence_id", 40);
    if (!seq) return { error: "Pick a sequence." };
    const n = await enrolLeads(admin, ws.account.id, seq, ids);
    refresh();
    return n ? { ok: `${n} added to the sequence.` } : { error: "None were added. Leads need an email address, and can only be in a sequence once." };
  }
  return {};
}

export async function saveLeadEmail(_p: ActionResult, fd: FormData): Promise<ActionResult> {
  const ws = await access();
  if (!ws) return { error: NO_ACCESS };
  const email = cleanEmail(text(fd, "email", 200));
  if (!email) return { error: "That email doesn't look right." };
  const supabase = await createClient();
  await supabase.from("outbound_leads").update({ email }).eq("id", text(fd, "id", 40)).eq("account_id", ws.account.id);
  refresh();
  return { ok: "Saved." };
}

// ---- Sequences -----------------------------------------------------------------------------------

const STARTER_STEPS: SeqStep[] = [
  { delay_days: 0, subject: "Quick question about {{company}}", body: "Hi {{first_name}},\n\nI was looking at {{website}} and noticed {{issue}}.\n\nWe help businesses like yours answer every enquiry in seconds and book them in, even out of hours.\n\nWorth a quick chat?\n\n{{sender}}" },
  { delay_days: 3, subject: "Re: Quick question about {{company}}", body: "Hi {{first_name}},\n\nJust bringing this back to the top of your inbox. Happy to show you how it would work for {{company}} in 15 minutes.\n\n{{sender}}" },
  { delay_days: 5, subject: "Should I close your file?", body: "Hi {{first_name}},\n\nI haven't heard back, so I'll assume now isn't the right time. If that changes, just reply to this email.\n\n{{sender}}" },
];

function cleanSteps(raw: unknown): SeqStep[] {
  return (Array.isArray(raw) ? raw : [])
    .slice(0, 6)
    .map((s, i) => ({ delay_days: i === 0 ? 0 : Math.max(1, Math.min(30, Number((s as Record<string, unknown>)?.delay_days) || 3)), subject: String((s as Record<string, unknown>)?.subject ?? "").trim().slice(0, 200), body: String((s as Record<string, unknown>)?.body ?? "").trim().slice(0, 4000) }))
    .filter((s) => s.subject && s.body);
}

export async function createSequence(_p: ActionResult, fd: FormData): Promise<ActionResult> {
  const ws = await access();
  if (!ws) return { error: NO_ACCESS };
  const name = text(fd, "name", 120);
  if (!name) return { error: "Name the sequence." };
  const supabase = await createClient();
  const { data, error } = await supabase.from("outbound_sequences").insert({ account_id: ws.account.id, name, offer: text(fd, "offer", 2000) || null, steps: STARTER_STEPS }).select("id").single();
  if (error || !data) return { error: "We couldn't create the sequence." };
  redirect(`/outbound/sequences/${data.id}`);
}

export async function saveSequence(_p: ActionResult, fd: FormData): Promise<ActionResult> {
  const ws = await access();
  if (!ws) return { error: NO_ACCESS };
  const steps = cleanSteps(json(fd, "steps"));
  if (!steps.length) return { error: "Add at least one email with a subject and text." };
  const supabase = await createClient();
  const { error } = await supabase
    .from("outbound_sequences")
    .update({ name: text(fd, "name", 120) || "Sequence", offer: text(fd, "offer", 2000) || null, steps, personalise: fd.get("personalise") === "on", video_link_id: text(fd, "video_link_id", 40) || null, tag_on_interested: text(fd, "tag_on_interested", 60) || null })
    .eq("id", text(fd, "id", 40))
    .eq("account_id", ws.account.id);
  if (error) return { error: "We couldn't save the sequence." };
  refresh();
  return { ok: "Saved." };
}

export async function setSequenceStatus(_p: ActionResult, fd: FormData): Promise<ActionResult> {
  const ws = await access();
  if (!ws) return { error: NO_ACCESS };
  const to = text(fd, "to", 10);
  const supabase = await createClient();
  if (to === "delete") {
    await supabase.from("outbound_sequences").delete().eq("id", text(fd, "id", 40)).eq("account_id", ws.account.id);
    redirect("/outbound/sequences");
  }
  if (to === "active") {
    const { count } = await supabase.from("mailbox_limits").select("sender_id", { count: "exact", head: true }).eq("account_id", ws.account.id).eq("outbound", true);
    if (!count) return { error: "Add a sending mailbox first in Outbound, then Mailboxes." };
  }
  await supabase.from("outbound_sequences").update({ status: to === "active" ? "active" : "paused" }).eq("id", text(fd, "id", 40)).eq("account_id", ws.account.id);
  refresh();
  return { ok: to === "active" ? "Sequence is live. Emails go out on weekdays between 8am and 6pm." : "Paused." };
}

export async function stopEnrolment(_p: ActionResult, fd: FormData): Promise<ActionResult> {
  const ws = await access();
  if (!ws) return { error: NO_ACCESS };
  const supabase = await createClient();
  await supabase.from("outbound_enrolments").update({ status: "stopped" }).eq("id", text(fd, "id", 40)).eq("account_id", ws.account.id).eq("status", "active");
  refresh();
  return {};
}

// ---- Mailboxes -----------------------------------------------------------------------------------

export async function saveMailbox(_p: ActionResult, fd: FormData): Promise<ActionResult> {
  const ws = await access();
  if (!ws) return { error: NO_ACCESS };
  const senderId = text(fd, "sender_id", 40);
  const limit = Math.max(1, Math.min(500, Number(text(fd, "daily_limit", 4)) || 30));
  const supabase = await createClient();
  const { data: has } = await supabase.from("mailbox_limits").select("sender_id, warmup").eq("sender_id", senderId).maybeSingle();
  const row = { daily_limit: limit, warmup: fd.get("warmup") === "on", outbound: fd.get("outbound") === "on" };
  const { error } = has
    ? await supabase.from("mailbox_limits").update({ ...row, ...(row.warmup && !has.warmup ? { warmup_started_at: new Date().toISOString() } : {}) }).eq("sender_id", senderId).eq("account_id", ws.account.id)
    : await supabase.from("mailbox_limits").insert({ sender_id: senderId, account_id: ws.account.id, ...row });
  if (error) return { error: "We couldn't save that mailbox." };
  refresh();
  return { ok: "Saved." };
}

// ---- Video links ---------------------------------------------------------------------------------

export async function saveVideo(_p: ActionResult, fd: FormData): Promise<ActionResult> {
  const ws = await access();
  if (!ws) return { error: NO_ACCESS };
  const title = text(fd, "title", 160);
  const url = text(fd, "video_url", 500);
  const button = text(fd, "button_url", 500);
  if (!title) return { error: "Give the video a title." };
  if (!/^https:\/\//.test(url)) return { error: "Paste the video link (Loom, YouTube or Vimeo), starting with https://" };
  if (button && !/^https:\/\//.test(button)) return { error: "The button link must start with https://" };
  const supabase = await createClient();
  const { error } = await supabase.from("video_links").insert({ account_id: ws.account.id, title, video_url: url, message: text(fd, "message", 1000) || null, button_label: text(fd, "button_label", 40) || null, button_url: button || null, tag_on_view: text(fd, "tag_on_view", 60) || null });
  if (error) return { error: "We couldn't save the video." };
  refresh();
  return { ok: "Video link created." };
}

export async function deleteVideo(_p: ActionResult, fd: FormData): Promise<ActionResult> {
  const ws = await access();
  if (!ws) return { error: NO_ACCESS };
  const supabase = await createClient();
  await supabase.from("video_links").delete().eq("id", text(fd, "id", 40)).eq("account_id", ws.account.id);
  refresh();
  return {};
}

// ---- Upwork --------------------------------------------------------------------------------------

export async function addUpworkJob(_p: ActionResult, fd: FormData): Promise<ActionResult> {
  const ws = await access();
  if (!ws) return { error: NO_ACCESS };
  const description = text(fd, "description", 12000);
  if (description.length < 40) return { error: "Paste the full job post." };
  const url = text(fd, "url", 500);
  const supabase = await createClient();
  const { data: about } = await supabase.from("accounts").select("name").eq("id", ws.account.id).single();
  const r = await claude({
    maxTokens: 1500,
    system:
      "You help a freelancer or agency decide whether to bid on an Upwork job and write the proposal. UK English, plain, specific, no hype, no em dashes, no made-up experience, numbers or clients. The proposal is under 180 words: open with the client's problem, say how we'd solve it in 2 or 3 concrete steps, ask one useful question, and end with a short call to action.",
    messages: [{ role: "user", content: `Who we are: ${about?.name ?? ws.account.name}. ${text(fd, "about", 1500)}\n\nJob post:\n${description}` }],
    tool: {
      name: "bid",
      description: "Fit and proposal.",
      input_schema: {
        type: "object",
        properties: { title: { type: "string" }, budget: { type: "string" }, score: { type: "number", description: "0 to 100, how good a fit and worth bidding" }, fit_notes: { type: "string", description: "2 or 3 short points: why it fits or doesn't, red flags." }, proposal: { type: "string" } },
        required: ["title", "score", "fit_notes", "proposal"],
      },
    },
  });
  const i = r.input ?? {};
  const { error } = await supabase.from("upwork_jobs").insert({
    account_id: ws.account.id,
    title: String(i.title ?? text(fd, "title", 200) ?? "Upwork job").slice(0, 200) || "Upwork job",
    url: /^https:\/\//.test(url) ? url : null,
    description,
    budget: String(i.budget ?? "").slice(0, 80) || null,
    score: r.input ? Math.max(0, Math.min(100, Math.round(Number(i.score) || 0))) : null,
    fit_notes: r.input ? String(i.fit_notes ?? "").slice(0, 2000) : r.error ?? null,
    proposal: r.input ? String(i.proposal ?? "").slice(0, 5000) : null,
    status: r.input ? "drafted" : "new",
  });
  if (error) return { error: "We couldn't save the job." };
  refresh();
  return r.error ? { ok: `Saved. ${r.error}` } : { ok: "Scored and proposal drafted." };
}

export async function updateUpworkJob(_p: ActionResult, fd: FormData): Promise<ActionResult> {
  const ws = await access();
  if (!ws) return { error: NO_ACCESS };
  const status = text(fd, "status", 12);
  const supabase = await createClient();
  const patch: Record<string, unknown> = {};
  if (["new", "drafted", "sent", "interview", "won", "lost", "skipped"].includes(status)) patch.status = status;
  if (fd.has("proposal")) patch.proposal = text(fd, "proposal", 5000);
  if (fd.get("delete") === "1") await supabase.from("upwork_jobs").delete().eq("id", text(fd, "id", 40)).eq("account_id", ws.account.id);
  else await supabase.from("upwork_jobs").update(patch).eq("id", text(fd, "id", 40)).eq("account_id", ws.account.id);
  refresh();
  return { ok: "Saved." };
}
