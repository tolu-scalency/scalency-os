"use server";

import { refresh } from "next/cache";
import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import { adminClient } from "@/lib/admin";
import { can, getWorkspace } from "@/lib/data";
import { text, type ActionResult } from "@/lib/forms";
import { NO_ACCESS } from "@/lib/permissions";
import { appUrl, cleanItems, money } from "@/lib/money";
import { claude } from "@/lib/ai";
import { logActivity, queueMessage } from "@/lib/growth";

const json = (fd: FormData, key: string) => {
  try {
    return JSON.parse(String(fd.get(key) ?? "[]"));
  } catch {
    return [];
  }
};

async function access() {
  const ws = await getWorkspace();
  return can(ws, "deals.edit") ? ws : null;
}

export const proposalUrl = async (key: string) => `${appUrl()}/go/proposal/${key}`;

function sections(raw: unknown) {
  return (Array.isArray(raw) ? raw : [])
    .slice(0, 20)
    .map((s) => ({ heading: String((s as Record<string, unknown>)?.heading ?? "").trim().slice(0, 160), body: String((s as Record<string, unknown>)?.body ?? "").trim().slice(0, 6000) }))
    .filter((s) => s.heading || s.body);
}

export async function createProposal(_p: ActionResult, fd: FormData): Promise<ActionResult> {
  const ws = await access();
  if (!ws) return { error: NO_ACCESS };
  const title = text(fd, "title", 160);
  if (!title) return { error: "Give the proposal a title." };
  const contactId = text(fd, "contact_id", 40) || null;
  const brief = text(fd, "brief", 3000);
  const supabase = await createClient();
  const { data: s } = await supabase.from("payment_settings").select("currency").eq("account_id", ws.account.id).maybeSingle();
  let draft: { intro?: string; sections?: unknown; items?: unknown } = {};
  if (brief) {
    const [{ data: products }, { data: c }] = await Promise.all([
      supabase.from("products").select("name, price_pence, interval, description").eq("account_id", ws.account.id).eq("active", true).limit(40),
      contactId ? supabase.from("contacts").select("first_name, last_name, custom").eq("id", contactId).maybeSingle() : Promise.resolve({ data: null }),
    ]);
    const r = await claude({
      system:
        "You write clear, warm, professional business proposals in UK English for a small business to send to a client. No hype, no em dashes, no made-up results or statistics. Use the business's own products and prices where they fit; only invent a line item if nothing fits, and keep prices realistic. Keep each section to 1 to 3 short paragraphs.",
      messages: [
        {
          role: "user",
          content: `Business: ${ws.account.name}\nClient: ${c ? [c.first_name, c.last_name].filter(Boolean).join(" ") : "unknown"} ${JSON.stringify((c?.custom as Record<string, unknown>) ?? {}).slice(0, 400)}\nProposal title: ${title}\nWhat the client needs and what we'll do:\n${brief}\n\nOur products (price in pence):\n${JSON.stringify(products ?? [])}`,
        },
      ],
      maxTokens: 2500,
      tool: {
        name: "proposal",
        description: "The proposal content.",
        input_schema: {
          type: "object",
          properties: {
            intro: { type: "string", description: "A short opening addressed to the client." },
            sections: { type: "array", items: { type: "object", properties: { heading: { type: "string" }, body: { type: "string" } }, required: ["heading", "body"] }, description: "E.g. Where you are now, What we'll do, Timeline, Why us." },
            items: { type: "array", items: { type: "object", properties: { name: { type: "string" }, qty: { type: "number" }, price_pence: { type: "number" } }, required: ["name", "qty", "price_pence"] } },
          },
          required: ["intro", "sections", "items"],
        },
      },
    });
    if (r.error) return { error: r.error };
    draft = r.input ?? {};
  }
  const { items, total } = cleanItems(draft.items ?? []);
  const { data, error } = await supabase
    .from("proposals")
    .insert({
      account_id: ws.account.id,
      contact_id: contactId,
      title,
      intro: typeof draft.intro === "string" ? draft.intro.slice(0, 4000) : null,
      sections: sections(draft.sections ?? [{ heading: "What we'll do", body: "" }, { heading: "Timeline", body: "" }]),
      items,
      total_pence: total,
      currency: s?.currency ?? "GBP",
      valid_until: new Date(Date.now() + 30 * 86400000).toISOString().slice(0, 10),
      terms: "By accepting, you agree to the scope and price above. Work starts once the first invoice is paid.",
    })
    .select("id")
    .single();
  if (error || !data) return { error: "We couldn't create the proposal." };
  redirect(`/contracts/${data.id}`);
}

export async function saveProposal(_p: ActionResult, fd: FormData): Promise<ActionResult> {
  const ws = await access();
  if (!ws) return { error: NO_ACCESS };
  const id = text(fd, "id", 40);
  const { items, total } = cleanItems(json(fd, "items"));
  const valid = text(fd, "valid_until", 10);
  const supabase = await createClient();
  const { error } = await supabase
    .from("proposals")
    .update({
      title: text(fd, "title", 160) || "Proposal",
      contact_id: text(fd, "contact_id", 40) || null,
      intro: text(fd, "intro", 4000) || null,
      sections: sections(json(fd, "sections")),
      items,
      total_pence: total,
      currency: text(fd, "currency", 3) || "GBP",
      terms: text(fd, "terms", 6000) || null,
      valid_until: /^\d{4}-\d{2}-\d{2}$/.test(valid) ? valid : null,
      make_invoice: fd.get("make_invoice") === "on",
      tag_on_accept: text(fd, "tag_on_accept", 60) || null,
    })
    .eq("id", id)
    .eq("account_id", ws.account.id)
    .in("status", ["draft", "sent", "viewed"]);
  if (error) return { error: "We couldn't save the proposal." };
  refresh();
  return { ok: "Saved." };
}

export async function sendProposal(_p: ActionResult, fd: FormData): Promise<ActionResult> {
  const ws = await access();
  const admin = adminClient();
  if (!ws || !admin) return { error: NO_ACCESS };
  const { data: p } = await admin.from("proposals").select("id, title, contact_id, public_key, total_pence, currency, status").eq("id", text(fd, "id", 40)).eq("account_id", ws.account.id).maybeSingle();
  if (!p) return { error: "That proposal no longer exists." };
  if (!p.contact_id) return { error: "Pick who it's for first, then save." };
  const url = await proposalUrl(p.public_key);
  const r = await queueMessage(admin, {
    accountId: ws.account.id,
    contactId: p.contact_id,
    channel: "email",
    subject: `Proposal: ${p.title}`,
    body: `Hi {{first_name}},\n\nThanks for your time. Here's our proposal for ${p.title} (${money(p.total_pence, p.currency)}).\n\nYou can read it and accept it online here:\n${url}\n\nAny questions, just reply to this email.\n\n${ws.firstName}\n${ws.account.name}`,
  });
  if (r.skipped) return { error: `It couldn't be emailed: ${r.skipped.toLowerCase()}.` };
  if (p.status === "draft") await admin.from("proposals").update({ status: "sent", sent_at: new Date().toISOString() }).eq("id", p.id);
  await logActivity(admin, ws.account.id, p.contact_id, "proposal", `Proposal sent: ${p.title}`);
  refresh();
  return { ok: "Proposal sent." };
}

export async function markProposal(_p: ActionResult, fd: FormData): Promise<ActionResult> {
  const ws = await access();
  if (!ws) return { error: NO_ACCESS };
  const supabase = await createClient();
  const id = text(fd, "id", 40);
  if (fd.get("to") === "delete") {
    await supabase.from("proposals").delete().eq("id", id).eq("account_id", ws.account.id);
    redirect("/contracts");
  }
  if (fd.get("to") === "copy") {
    const { data: p } = await supabase.from("proposals").select("*").eq("id", id).eq("account_id", ws.account.id).maybeSingle();
    if (!p) return { error: "Not found." };
    const { data } = await supabase
      .from("proposals")
      .insert({ account_id: ws.account.id, contact_id: null, title: `${p.title} (copy)`, intro: p.intro, sections: p.sections, items: p.items, total_pence: p.total_pence, currency: p.currency, terms: p.terms, make_invoice: p.make_invoice, tag_on_accept: p.tag_on_accept })
      .select("id")
      .single();
    if (data) redirect(`/contracts/${data.id}`);
  }
  return {};
}
