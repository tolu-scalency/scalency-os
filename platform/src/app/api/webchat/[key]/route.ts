import { randomBytes } from "node:crypto";
import { NextResponse } from "next/server";
import { adminClient } from "@/lib/admin";
import { contactFor, handToAi } from "@/lib/channels";

// The website chat window talks to this. GET: the widget's settings and the visitor's messages.
// POST: the visitor sends a message (and, the first time, their name and email or phone). Each
// visitor has a random token kept in their browser; nothing else identifies them.

export const dynamic = "force-dynamic";

type Widget = { id: string; account_id: string; enabled: boolean; title: string; greeting: string; colour: string | null; position: string; ask_details: boolean; ai_reply: boolean };

async function widgetFor(key: string) {
  const admin = adminClient();
  if (!admin || !/^[0-9a-f]{16,40}$/.test(key)) return { admin, widget: null };
  const { data } = await admin.from("chat_widgets").select("id, account_id, enabled, title, greeting, colour, position, ask_details, ai_reply").eq("public_key", key).maybeSingle();
  return { admin, widget: (data as Widget | null) ?? null };
}

const TOKEN = /^[A-Za-z0-9_-]{24,64}$/;

export async function GET(req: Request, ctx: RouteContext<"/api/webchat/[key]">) {
  const { key } = await ctx.params;
  const { admin, widget } = await widgetFor(key);
  if (!admin || !widget || !widget.enabled) return NextResponse.json({ error: "This chat isn't available." }, { status: 404 });
  const { data: acc } = await admin.from("accounts").select("name, branding").eq("id", widget.account_id).maybeSingle();
  const token = new URL(req.url).searchParams.get("t") ?? "";
  let messages: { id: string; from: "you" | "us"; text: string; at: string }[] = [];
  let known = false;
  if (TOKEN.test(token)) {
    const { data: session } = await admin.from("chat_sessions").select("id, contact_id").eq("widget_id", widget.id).eq("token", token).maybeSingle();
    if (session?.contact_id) {
      known = true;
      await admin.from("chat_sessions").update({ last_seen_at: new Date().toISOString() }).eq("id", session.id);
      const { data } = await admin.from("messages").select("id, direction, body, created_at").eq("account_id", widget.account_id).eq("contact_id", session.contact_id).eq("channel", "chat").order("created_at").limit(200);
      messages = (data ?? []).map((m) => ({ id: m.id as string, from: m.direction === "inbound" ? "you" : "us", text: m.body as string, at: m.created_at as string }));
    }
  }
  const brand = (acc?.branding as { color?: string } | null)?.color;
  return NextResponse.json(
    { business: acc?.name ?? "", title: widget.title, greeting: widget.greeting, colour: widget.colour ?? (brand && /^#[0-9a-f]{6}$/i.test(brand) ? brand : "#0465C7"), askDetails: widget.ask_details && !known, ai: widget.ai_reply, messages },
    { headers: { "cache-control": "no-store" } },
  );
}

export async function POST(req: Request, ctx: RouteContext<"/api/webchat/[key]">) {
  const { key } = await ctx.params;
  const { admin, widget } = await widgetFor(key);
  if (!admin || !widget || !widget.enabled) return NextResponse.json({ error: "This chat isn't available." }, { status: 404 });
  const body = (await req.json().catch(() => ({}))) as Record<string, unknown>;
  const text = String(body.text ?? "").trim().slice(0, 2000);
  if (!text) return NextResponse.json({ error: "Write a message first." }, { status: 400 });
  let token = String(body.t ?? "");
  const name = String(body.name ?? "").trim().slice(0, 120) || null;
  const emailIn = String(body.email ?? "").trim().toLowerCase().slice(0, 200);
  const email = /^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(emailIn) ? emailIn : null;
  const phoneIn = String(body.phone ?? "").replace(/[^\d+]/g, "");
  const phone = /^\+[1-9][0-9]{6,14}$/.test(phoneIn) ? phoneIn : null;
  const page = String(body.page ?? "").slice(0, 500) || null;

  type Session = { id: string; contact_id: string | null };
  let session: Session | null = null;
  if (TOKEN.test(token)) {
    const { data } = await admin.from("chat_sessions").select("id, contact_id").eq("widget_id", widget.id).eq("token", token).maybeSingle();
    session = data as Session;
  }
  if (!session) {
    token = randomBytes(24).toString("base64url");
    const { data, error } = await admin.from("chat_sessions").insert({ account_id: widget.account_id, widget_id: widget.id, token, page_url: page }).select("id, contact_id").single();
    if (error || !data) return NextResponse.json({ error: "The chat couldn't start. Please try again." }, { status: 500 });
    session = data as Session;
  }

  // Slow down anyone sending lots of messages: 20 in 10 minutes per visitor.
  if (session!.contact_id) {
    const since = new Date(Date.now() - 10 * 60_000).toISOString();
    const { count } = await admin.from("messages").select("id", { count: "exact", head: true }).eq("contact_id", session!.contact_id).eq("channel", "chat").eq("direction", "inbound").gte("created_at", since);
    if ((count ?? 0) >= 20) return NextResponse.json({ error: "Please wait a moment before sending more." }, { status: 429 });
  }

  const who = await contactFor(admin, widget.account_id, "chat", token, { name, email, phone, source: "Website chat" });
  if (!who) return NextResponse.json({ error: "The chat couldn't start. Please try again." }, { status: 500 });
  if (!session!.contact_id) await admin.from("chat_sessions").update({ contact_id: who.id }).eq("id", session!.id);
  // Details given later fill in what's missing.
  if (!who.isNew && (name || email || phone)) {
    const { data: c } = await admin.from("contacts").select("first_name, email, phone").eq("id", who.id).maybeSingle();
    const patch: Record<string, string> = {};
    if (name && !c?.first_name) {
      const [first, ...rest] = name.split(/\s+/);
      patch.first_name = first;
      if (rest.length) patch.last_name = rest.join(" ");
    }
    if (email && !c?.email) patch.email = email;
    if (phone && !c?.phone) patch.phone = phone;
    if (Object.keys(patch).length) await admin.from("contacts").update(patch).eq("id", who.id);
  }

  const { data: msg, error } = await admin
    .from("messages")
    .insert({ account_id: widget.account_id, contact_id: who.id, direction: "inbound", channel: "chat", from_address: token, to_address: "website", body: text, status: "received", provider: "chat" })
    .select("id, created_at")
    .single();
  if (error || !msg) return NextResponse.json({ error: "Your message couldn't be sent. Please try again." }, { status: 500 });
  await admin.from("activity").insert({ account_id: widget.account_id, contact_id: who.id, type: "message.chat", summary: `Website chat: ${text.slice(0, 80)}` });
  if (who.isNew && widget.ai_reply) await handToAi(admin, widget.account_id, who.id);
  return NextResponse.json({ t: token, id: msg.id, at: msg.created_at });
}
