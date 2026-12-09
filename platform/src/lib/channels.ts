import "server-only";
import type { SupabaseClient } from "@supabase/supabase-js";
import { open } from "./secret-box";

// Chat, WhatsApp, Instagram and Messenger: finding the contact a message is from, handing new
// conversations to the AI setter, and sending replies through Meta.
//
// Meta setup (Netlify environment variables), once per Scalency:
//   META_APP_SECRET     the Meta app's secret, to check every webhook really came from Meta
//   META_VERIFY_TOKEN   any long random text; the same text goes in the Meta app's webhook settings
// Each workspace then connects its own WhatsApp number, Facebook page or Instagram account in
// Settings, Channels, with an access token from Meta. Tokens are stored sealed.

export type Social = "whatsapp" | "instagram" | "messenger";
export type Handle = Social | "chat";
export const META_API = "https://graph.facebook.com/v21.0";

export const CHANNEL_NAMES: Record<string, string> = { email: "Email", sms: "Text", whatsapp: "WhatsApp", instagram: "Instagram", messenger: "Messenger", chat: "Website chat" };

export function metaReady() {
  return Boolean(process.env.META_APP_SECRET && process.env.META_VERIFY_TOKEN);
}

/** The contact behind a handle (a WhatsApp number, an Instagram or Messenger id, a chat session), made if new. */
export async function contactFor(admin: SupabaseClient, accountId: string, kind: Handle, handle: string, person: { name?: string | null; phone?: string | null; email?: string | null; source: string }): Promise<{ id: string; isNew: boolean } | null> {
  const { data: known } = await admin.from("contact_handles").select("contact_id").eq("account_id", accountId).eq("kind", kind).eq("handle", handle).maybeSingle();
  if (known?.contact_id) return { id: known.contact_id as string, isNew: false };

  // A WhatsApp number may already be a contact's phone.
  let id: string | null = null;
  if (person.phone) {
    const { data } = await admin.from("contacts").select("id").eq("account_id", accountId).eq("phone", person.phone).limit(1).maybeSingle();
    id = (data?.id as string) ?? null;
  }
  if (!id && person.email) {
    const { data } = await admin.from("contacts").select("id").eq("account_id", accountId).ilike("email", person.email).limit(1).maybeSingle();
    id = (data?.id as string) ?? null;
  }
  let isNew = false;
  if (!id) {
    const [first, ...rest] = (person.name ?? "").trim().split(/\s+/).filter(Boolean);
    const { data, error } = await admin
      .from("contacts")
      .insert({ account_id: accountId, first_name: first?.slice(0, 80) || null, last_name: rest.join(" ").slice(0, 80) || null, phone: person.phone ?? null, email: person.email ?? null, source: person.source })
      .select("id")
      .single();
    if (error || !data) return null;
    id = data.id as string;
    isNew = true;
  }
  await admin.from("contact_handles").upsert({ account_id: accountId, contact_id: id, kind, handle }, { onConflict: "account_id,kind,handle" });
  return { id, isNew };
}

/**
 * Hands a conversation to the workspace's AI setter, if one is switched on: tags the contact
 * "AI setter" and asks for a reply to their message straight away (rather than an opening message).
 */
export async function handToAi(admin: SupabaseClient, accountId: string, contactId: string) {
  const { data: agent } = await admin.from("setter_agents").select("id").eq("account_id", accountId).eq("engine", "scalency").neq("status", "off").limit(1).maybeSingle();
  if (!agent) return false;
  let { data: tag } = await admin.from("tags").select("id").eq("account_id", accountId).ilike("name", "AI setter").limit(1).maybeSingle();
  if (!tag) ({ data: tag } = await admin.from("tags").insert({ account_id: accountId, name: "AI setter" }).select("id").single());
  if (!tag) return false;
  await admin.from("contact_tags").upsert({ account_id: accountId, contact_id: contactId, tag_id: tag.id }, { onConflict: "contact_id,tag_id", ignoreDuplicates: true });
  await admin.from("setter_threads").update({ next_action: null, next_action_at: null, pending_reply_at: new Date().toISOString() }).eq("contact_id", contactId).eq("state", "active");
  return true;
}

/** Sends one message through Meta with the workspace's own connection. Returns Meta's message id. */
export async function sendMeta(admin: SupabaseClient, m: { account_id: string; channel: Social; to_address: string; body: string; test: boolean }) {
  const { data: conn } = await admin.from("channel_connections").select("id, external_id, token_sealed").eq("account_id", m.account_id).eq("kind", m.channel).eq("status", "connected").order("created_at").limit(1).maybeSingle();
  if (!conn) throw new Error(`${CHANNEL_NAMES[m.channel]} isn't connected. Connect it in Settings, Channels.`);
  const token = open(conn.token_sealed as string);
  const text = (m.test ? "[TEST] " : "") + m.body;
  // WhatsApp sends from the phone number id, Messenger from the page id, Instagram from the account id.
  const url = m.channel === "instagram" ? `https://graph.instagram.com/v21.0/${conn.external_id}/messages` : `${META_API}/${conn.external_id}/messages`;
  const payload =
    m.channel === "whatsapp"
      ? { messaging_product: "whatsapp", to: m.to_address.replace(/^\+/, ""), type: "text", text: { body: text.slice(0, 4096) } }
      : { recipient: { id: m.to_address }, messaging_type: "RESPONSE", message: { text: text.slice(0, 1000) } };
  const res = await fetch(url, { method: "POST", headers: { authorization: `Bearer ${token}`, "content-type": "application/json" }, body: JSON.stringify(payload), signal: AbortSignal.timeout(20_000) });
  const data = (await res.json().catch(() => ({}))) as { messages?: { id?: string }[]; message_id?: string; error?: { message?: string } };
  if (!res.ok) {
    const reason = data.error?.message ?? `Meta error ${res.status}`;
    await admin.from("channel_connections").update({ status: "error", last_error: reason.slice(0, 300) }).eq("id", conn.id);
    throw new Error(reason);
  }
  return data.messages?.[0]?.id ?? data.message_id ?? null;
}
