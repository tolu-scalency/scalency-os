import "server-only";
import { createHmac, timingSafeEqual } from "node:crypto";
import type { SupabaseClient } from "@supabase/supabase-js";
import { appUrl } from "./money";

// Shared server helpers for package B (payments, proposals, outbound and marketing tools):
// finding or adding a contact, tagging (which starts any "tag added" workflow), the timeline,
// and queueing an email or text the same way the inbox does (test mode and unsubscribes respected).

export type Person = { email?: string | null; phone?: string | null; name?: string | null; source: string; custom?: Record<string, unknown> };

const like = (s: string) => s.replace(/[%_\\]/g, "\\$&");

export function cleanPhone(raw: string | null | undefined): string | null {
  const p = String(raw ?? "").replace(/[^\d+]/g, "");
  const full = p.startsWith("+") ? p : p.startsWith("0") ? `+44${p.slice(1)}` : p ? `+${p}` : "";
  return /^\+[1-9][0-9]{6,14}$/.test(full) ? full : null;
}

export function cleanEmail(raw: string | null | undefined): string | null {
  const e = String(raw ?? "").trim().toLowerCase();
  return /^[^\s@]{1,64}@[^\s@]{1,190}\.[^\s@]{2,}$/.test(e) ? e : null;
}

/** Finds a contact by email (then phone) in the workspace, or adds one. Returns its id, or null. */
export async function upsertContact(admin: SupabaseClient, accountId: string, p: Person): Promise<string | null> {
  const email = cleanEmail(p.email);
  const phone = cleanPhone(p.phone);
  if (!email && !phone) return null;
  if (email) {
    const { data } = await admin.from("contacts").select("id, phone").eq("account_id", accountId).ilike("email", like(email)).maybeSingle();
    if (data) {
      if (phone && !data.phone) await admin.from("contacts").update({ phone }).eq("id", data.id);
      return data.id as string;
    }
  }
  if (phone) {
    const { data } = await admin.from("contacts").select("id, email").eq("account_id", accountId).eq("phone", phone).limit(1).maybeSingle();
    if (data) {
      if (email && !data.email) await admin.from("contacts").update({ email }).eq("id", data.id);
      return data.id as string;
    }
  }
  const [first, ...rest] = String(p.name ?? "").trim().split(/\s+/);
  const { data, error } = await admin
    .from("contacts")
    .insert({ account_id: accountId, first_name: first || null, last_name: rest.join(" ") || null, email, phone, source: p.source.slice(0, 120), custom: p.custom ?? {} })
    .select("id")
    .single();
  if (error || !data) return null;
  return data.id as string;
}

/** Adds a tag (by name) to a contact. Any active "tag added" workflow for that tag starts. */
export async function tagContact(admin: SupabaseClient, accountId: string, contactId: string, tagName: string | null | undefined) {
  const name = String(tagName ?? "").trim().slice(0, 60);
  if (!name) return;
  let { data: tag } = await admin.from("tags").select("id").eq("account_id", accountId).eq("name", name).maybeSingle();
  if (!tag) ({ data: tag } = await admin.from("tags").insert({ account_id: accountId, name }).select("id").single());
  if (!tag) ({ data: tag } = await admin.from("tags").select("id").eq("account_id", accountId).eq("name", name).maybeSingle());
  if (tag) await admin.from("contact_tags").upsert({ account_id: accountId, contact_id: contactId, tag_id: tag.id }, { onConflict: "contact_id,tag_id", ignoreDuplicates: true });
}

/** Adds a line to the contact's timeline. */
export async function logActivity(admin: SupabaseClient, accountId: string, contactId: string | null, type: string, summary: string) {
  await admin.from("activity").insert({ account_id: accountId, contact_id: contactId, type, summary: summary.slice(0, 500) });
}

function unsubSig(contactId: string) {
  const key = process.env.EMAIL_SECRET_KEY || process.env.SUPABASE_SECRET_KEY || "scalency";
  return createHmac("sha256", key).update(`unsub:${contactId}`).digest("base64url").slice(0, 22);
}

/** A one-click unsubscribe link for marketing emails. */
export const unsubUrl = (contactId: string) => `${appUrl()}/go/unsubscribe/${contactId}.${unsubSig(contactId)}`;

export function checkUnsub(token: string): string | null {
  const [id, sig] = token.split(".");
  if (!id || !sig || !/^[0-9a-f-]{36}$/.test(id)) return null;
  const want = Buffer.from(unsubSig(id));
  const got = Buffer.from(sig);
  return want.length === got.length && timingSafeEqual(want, got) ? id : null;
}

type Queue = { accountId: string; contactId: string; channel: "email" | "sms"; subject?: string; body: string; html?: string | null; senderId?: string | null; marketing?: boolean };

/** Queues an email or text for a contact. The clock sends it within a minute.
 *  Returns the message id, or a reason it was skipped. */
export async function queueMessage(admin: SupabaseClient, q: Queue): Promise<{ id?: string; skipped?: string }> {
  const [{ data: c }, { data: acc }] = await Promise.all([
    admin.from("contacts").select("email, phone, email_unsubscribed_at, sms_unsubscribed_at").eq("id", q.contactId).eq("account_id", q.accountId).maybeSingle(),
    admin.from("accounts").select("test_mode, test_email, test_phone").eq("id", q.accountId).single(),
  ]);
  if (!c) return { skipped: "Contact not found" };
  if (q.channel === "email" && c.email_unsubscribed_at) return { skipped: "Unsubscribed from email" };
  if (q.channel === "sms" && c.sms_unsubscribed_at) return { skipped: "Replied STOP" };
  let to = q.channel === "email" ? c.email : c.phone;
  if (!to) return { skipped: q.channel === "email" ? "No email" : "No phone" };
  const test = Boolean(acc?.test_mode);
  if (test) {
    to = q.channel === "email" ? acc?.test_email : acc?.test_phone;
    if (!to) return { skipped: "Test mode is on with no test address" };
  }
  let body = q.body;
  let subject = q.subject ?? "";
  if (body.includes("{{") || subject.includes("{{")) {
    const [b, s] = await Promise.all([admin.rpc("render_template", { body, target_contact: q.contactId }), subject ? admin.rpc("render_template", { body: subject, target_contact: q.contactId }) : Promise.resolve({ data: subject })]);
    if (typeof b.data === "string") body = b.data;
    if (typeof s.data === "string") subject = s.data;
  }
  if (q.channel === "sms" && q.marketing && !/stop/i.test(body)) body = `${body}\n\nReply STOP to opt out.`;
  if (q.channel === "email" && q.marketing) body = `${body}\n\n--\nDon't want these emails? Unsubscribe: ${unsubUrl(q.contactId)}`;
  const { data, error } = await admin
    .from("messages")
    .insert({
      account_id: q.accountId,
      contact_id: q.contactId,
      direction: "outbound",
      channel: q.channel,
      to_address: to,
      subject: q.channel === "email" ? subject || "(no subject)" : null,
      body,
      html: q.html ?? null,
      sender_id: q.senderId ?? null,
      status: test ? "held_test_mode" : "queued",
    })
    .select("id")
    .single();
  if (error || !data) return { skipped: "Couldn't save the message" };
  return { id: data.id as string };
}

/** The workspace's public slug and name, for public links. */
export async function accountSlug(admin: SupabaseClient, accountId: string) {
  const { data } = await admin.from("accounts").select("slug, name").eq("id", accountId).single();
  return { slug: (data?.slug as string) ?? "", name: (data?.name as string) ?? "" };
}

/** Workspace by its public slug, for public pages. */
export async function accountBySlug(admin: SupabaseClient, slug: string) {
  if (!/^[a-z0-9-]{1,80}$/.test(slug)) return null;
  const { data } = await admin.from("accounts").select("id, name, slug, branding").eq("slug", slug).maybeSingle();
  return data as { id: string; name: string; slug: string; branding: { color?: string; logo?: string } | null } | null;
}

/** Very small markdown to HTML (headings, bold, italic, links, lists, paragraphs). Escapes everything else. */
export function mdToHtml(md: string) {
  const esc = (s: string) => s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");
  const inline = (s: string) =>
    esc(s)
      .replace(/\*\*(.+?)\*\*/g, "<strong>$1</strong>")
      .replace(/(^|[^*])\*(?!\s)(.+?)\*/g, "$1<em>$2</em>")
      .replace(/\[([^\]]+)\]\((https?:\/\/[^\s)]+)\)/g, '<a href="$2" rel="noopener nofollow">$1</a>');
  const out: string[] = [];
  let list: string[] = [];
  let para: string[] = [];
  const flush = () => {
    if (para.length) out.push(`<p>${inline(para.join(" "))}</p>`);
    para = [];
    if (list.length) out.push(`<ul>${list.map((l) => `<li>${inline(l)}</li>`).join("")}</ul>`);
    list = [];
  };
  for (const raw of md.replace(/\r/g, "").split("\n")) {
    const line = raw.trim();
    const h = /^(#{1,3})\s+(.+)$/.exec(line);
    if (!line) flush();
    else if (h) {
      flush();
      const n = Math.min(4, h[1].length + 1);
      out.push(`<h${n}>${inline(h[2])}</h${n}>`);
    } else if (/^[-*]\s+/.test(line)) {
      if (para.length) {
        out.push(`<p>${inline(para.join(" "))}</p>`);
        para = [];
      }
      list.push(line.replace(/^[-*]\s+/, ""));
    } else {
      if (list.length) flush();
      para.push(line);
    }
  }
  flush();
  return out.join("\n");
}
