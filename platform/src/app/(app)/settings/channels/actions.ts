"use server";

import { refresh } from "next/cache";
import { adminClient } from "@/lib/admin";
import { META_API, type Social } from "@/lib/channels";
import { can, getWorkspace } from "@/lib/data";
import { text, type ActionResult } from "@/lib/forms";
import { seal } from "@/lib/secret-box";

const NAMES: Record<Social, string> = { whatsapp: "WhatsApp", instagram: "Instagram", messenger: "Messenger" };

/**
 * Connects a WhatsApp number, Facebook page or Instagram account with an access token from Meta.
 * The token is checked with Meta first, then stored sealed; nobody can read it back.
 */
export async function connectChannel(_prev: ActionResult, fd: FormData): Promise<ActionResult> {
  const ws = await getWorkspace();
  if (!can(ws, "settings.manage")) return { error: "Only the owner or an admin can connect channels." };
  const admin = adminClient();
  if (!admin) return { error: "The server isn't set up to store connections yet (SUPABASE_SECRET_KEY in Netlify)." };
  const kind = text(fd, "kind", 12) as Social;
  if (!(kind in NAMES)) return { error: "Pick a channel." };
  const id = text(fd, "external_id", 64).replace(/\s/g, "");
  const token = text(fd, "token", 1000).trim();
  if (!/^[0-9]{5,30}$/.test(id)) return { error: `Add the ${kind === "whatsapp" ? "phone number ID" : kind === "messenger" ? "Facebook page ID" : "Instagram account ID"} (numbers only).` };
  if (token.length < 20) return { error: "Paste the access token from Meta." };

  // Check the token works for that number, page or account.
  const base = kind === "instagram" ? "https://graph.instagram.com/v21.0" : META_API;
  const fields = kind === "whatsapp" ? "display_phone_number,verified_name" : kind === "instagram" ? "username" : "name";
  const res = await fetch(`${base}/${id}?fields=${fields}`, { headers: { authorization: `Bearer ${token}` }, cache: "no-store", signal: AbortSignal.timeout(15_000) }).catch(() => null);
  const info = (await res?.json().catch(() => ({}))) as { display_phone_number?: string; verified_name?: string; username?: string; name?: string; error?: { message?: string } };
  if (!res?.ok) return { error: `Meta didn't accept that: ${info?.error?.message ?? "check the ID and token"}.` };
  const label = (info.display_phone_number ? `${info.verified_name ?? ""} ${info.display_phone_number}`.trim() : info.username ? `@${info.username}` : info.name ?? "").slice(0, 80);

  // Messenger: ask Meta to send this page's messages to Scalency.
  if (kind === "messenger") {
    await fetch(`${META_API}/${id}/subscribed_apps?subscribed_fields=messages`, { method: "POST", headers: { authorization: `Bearer ${token}` } }).catch(() => null);
  }

  const { data: other } = await admin.from("channel_connections").select("account_id").eq("kind", kind).eq("external_id", id).maybeSingle();
  if (other && other.account_id !== ws.account.id) return { error: `That ${NAMES[kind]} is already connected to another workspace.` };
  const { error } = await admin
    .from("channel_connections")
    .upsert({ account_id: ws.account.id, kind, external_id: id, label, token_sealed: seal(token), status: "connected", last_error: null }, { onConflict: "kind,external_id" });
  if (error) return { error: "We couldn't save the connection." };
  refresh();
  return { ok: `${NAMES[kind]} connected${label ? `: ${label}` : ""}.` };
}

export async function disconnectChannel(id: string): Promise<{ error?: string }> {
  const ws = await getWorkspace();
  if (!can(ws, "settings.manage")) return { error: "Only the owner or an admin can do this." };
  const admin = adminClient();
  if (!admin) return { error: "The server isn't set up yet." };
  const { error } = await admin.from("channel_connections").delete().eq("id", id).eq("account_id", ws.account.id);
  refresh();
  return error ? { error: "We couldn't disconnect it." } : {};
}
