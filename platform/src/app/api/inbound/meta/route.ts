import { createHmac, timingSafeEqual } from "node:crypto";
import { NextResponse } from "next/server";
import { adminClient } from "@/lib/admin";
import { contactFor, handToAi, type Social } from "@/lib/channels";

// Meta sends WhatsApp, Messenger and Instagram messages here. Each one is checked against
// META_APP_SECRET, matched to the workspace that connected that number, page or account, and saved
// in the inbox. New conversations go to the AI setter when it's switched on.
//
// GET is Meta's one-off check when the webhook is added: it must echo hub.challenge back.

export const dynamic = "force-dynamic";

export async function GET(req: Request) {
  const u = new URL(req.url).searchParams;
  const token = process.env.META_VERIFY_TOKEN;
  if (token && u.get("hub.mode") === "subscribe" && u.get("hub.verify_token") === token) return new Response(u.get("hub.challenge") ?? "", { status: 200 });
  return new Response("Forbidden", { status: 403 });
}

type Incoming = { kind: Social; to: string; from: string; id: string; text: string; name?: string | null };

function verified(raw: string, header: string | null) {
  const secret = process.env.META_APP_SECRET;
  if (!secret || !header?.startsWith("sha256=")) return false;
  const want = Buffer.from(createHmac("sha256", secret).update(raw).digest("hex"));
  const got = Buffer.from(header.slice(7));
  return want.length === got.length && timingSafeEqual(want, got);
}

/** Pulls plain messages out of Meta's three webhook shapes. Echoes, reactions and receipts are skipped. */
function parse(body: Record<string, unknown>): Incoming[] {
  const out: Incoming[] = [];
  const entries = (body.entry as Record<string, unknown>[]) ?? [];
  if (body.object === "whatsapp_business_account") {
    for (const e of entries)
      for (const ch of (e.changes as Record<string, unknown>[]) ?? []) {
        const v = (ch.value ?? {}) as Record<string, unknown>;
        const to = String((v.metadata as Record<string, unknown> | undefined)?.phone_number_id ?? "");
        const names = new Map(((v.contacts as Record<string, unknown>[]) ?? []).map((c) => [String(c.wa_id), String((c.profile as Record<string, unknown> | undefined)?.name ?? "")]));
        for (const m of (v.messages as Record<string, unknown>[]) ?? []) {
          const kind = String(m.type);
          const text =
            kind === "text"
              ? String((m.text as Record<string, unknown>)?.body ?? "")
              : kind === "button"
                ? String((m.button as Record<string, unknown>)?.text ?? "")
                : kind === "interactive"
                  ? String(((m.interactive as Record<string, Record<string, unknown>>)?.button_reply ?? (m.interactive as Record<string, Record<string, unknown>>)?.list_reply)?.title ?? "")
                  : `(${kind} message: open WhatsApp to see it)`;
          out.push({ kind: "whatsapp", to, from: String(m.from), id: String(m.id), text, name: names.get(String(m.from)) || null });
        }
      }
  } else if (body.object === "page" || body.object === "instagram") {
    const kind: Social = body.object === "page" ? "messenger" : "instagram";
    for (const e of entries)
      for (const m of (e.messaging as Record<string, unknown>[]) ?? []) {
        const msg = m.message as Record<string, unknown> | undefined;
        if (!msg || msg.is_echo) continue;
        const text = typeof msg.text === "string" ? msg.text : msg.attachments ? "(An attachment: open the app to see it)" : "";
        if (!text) continue;
        out.push({ kind, to: String(e.id), from: String((m.sender as Record<string, unknown>)?.id ?? ""), id: String(msg.mid ?? ""), text });
      }
  }
  return out.filter((m) => m.to && m.from && m.id);
}

export async function POST(req: Request) {
  const raw = await req.text();
  if (!verified(raw, req.headers.get("x-hub-signature-256"))) return new Response("Bad signature", { status: 401 });
  const admin = adminClient();
  if (!admin) return new Response("Not ready", { status: 503 });
  let body: Record<string, unknown>;
  try {
    body = JSON.parse(raw);
  } catch {
    return new Response("Bad JSON", { status: 400 });
  }

  for (const m of parse(body)) {
    const { data: conn } = await admin.from("channel_connections").select("account_id").eq("kind", m.kind).eq("external_id", m.to).maybeSingle();
    if (!conn) continue;
    const accountId = conn.account_id as string;
    const phone = m.kind === "whatsapp" ? `+${m.from.replace(/\D/g, "")}` : null;
    const source = m.kind === "whatsapp" ? "WhatsApp" : m.kind === "instagram" ? "Instagram" : "Facebook Messenger";
    const who = await contactFor(admin, accountId, m.kind, m.kind === "whatsapp" ? phone! : m.from, { name: m.name, phone: phone && /^\+[1-9][0-9]{6,14}$/.test(phone) ? phone : null, source });
    if (!who) continue;
    const { error } = await admin.from("messages").insert({
      account_id: accountId,
      contact_id: who.id,
      direction: "inbound",
      channel: m.kind,
      from_address: m.kind === "whatsapp" ? phone : m.from,
      to_address: m.to,
      body: m.text.slice(0, 5000) || "(empty message)",
      status: "received",
      provider: "meta",
      provider_message_id: m.id,
    });
    // A repeat delivery of the same message hits the unique provider id and is skipped.
    if (error) continue;
    await admin.from("activity").insert({ account_id: accountId, contact_id: who.id, type: `message.${m.kind}`, summary: `${source}: ${m.text.slice(0, 80)}` });
    if (who.isNew) await handToAi(admin, accountId, who.id);
  }
  return NextResponse.json({ ok: true });
}
