"use server";

import { refresh } from "next/cache";
import { createClient } from "@/lib/supabase/server";
import { adminClient } from "@/lib/admin";
import { deliverPending, providersReady } from "@/lib/deliver";
import { CHANNEL_NAMES } from "@/lib/channels";
import { claude } from "@/lib/ai";
import { can, getWorkspace } from "@/lib/data";
import { text, type ActionResult } from "@/lib/forms";

const CHANNELS = ["email", "sms", "whatsapp", "instagram", "messenger", "chat"] as const;
type Channel = (typeof CHANNELS)[number];
const LIMIT: Record<Channel, number> = { email: 5000, sms: 640, whatsapp: 4000, instagram: 1000, messenger: 1000, chat: 2000 };

/**
 * Sends a message to a contact on the channel picked in the composer: email, text, WhatsApp,
 * Instagram, Messenger or website chat. Custom values like {{first_name}} are filled in for this
 * contact before it's saved. In test mode emails and texts go to the workspace's test inbox.
 */
export async function sendMessage(_prev: ActionResult, fd: FormData): Promise<ActionResult> {
  const contactId = text(fd, "contact_id", 40);
  const picked = text(fd, "channel", 12) as Channel;
  const channel: Channel = CHANNELS.includes(picked) ? picked : "email";
  let subject = text(fd, "subject", 200);
  let body = text(fd, "body", LIMIT[channel]);
  if (!body) return { error: "Write a message first." };
  if (channel === "email" && !subject) return { error: "Add a subject." };

  const ws = await getWorkspace();
  if (!can(ws, "inbox.send")) return { error: "You don't have access to send messages." };
  const supabase = await createClient();
  const admin = adminClient();
  const [{ data: contact }, { data: account }] = await Promise.all([
    supabase.from("contacts").select("email, phone, email_unsubscribed_at, sms_unsubscribed_at").eq("id", contactId).eq("account_id", ws.account.id).maybeSingle(),
    supabase.from("accounts").select("test_mode, test_email, test_phone").eq("id", ws.account.id).single(),
  ]);
  if (!contact) return { error: "That contact no longer exists." };
  if (channel === "email" && contact.email_unsubscribed_at) return { error: "This contact unsubscribed from emails." };
  if (channel !== "email" && contact.sms_unsubscribed_at) return { error: "This contact replied STOP, so messages to them are blocked." };

  // Who it goes to on this channel.
  let to: string | null = null;
  if (channel === "email") to = contact.email;
  else if (channel === "sms") to = contact.phone;
  else {
    const { data: h } = admin ? await admin.from("contact_handles").select("handle").eq("account_id", ws.account.id).eq("contact_id", contactId).eq("kind", channel).order("created_at", { ascending: false }).limit(1).maybeSingle() : { data: null };
    to = (h?.handle as string) ?? (channel === "whatsapp" ? contact.phone : null);
  }
  if (!to) {
    const missing: Record<Channel, string> = {
      email: "This contact has no email.",
      sms: "This contact has no phone number.",
      whatsapp: "This contact has no phone number for WhatsApp.",
      instagram: "This contact hasn't messaged you on Instagram yet. Instagram only lets you reply to people who wrote first.",
      messenger: "This contact hasn't messaged you on Messenger yet. Messenger only lets you reply to people who wrote first.",
      chat: "This contact hasn't used your website chat.",
    };
    return { error: missing[channel] };
  }
  const test = Boolean(account?.test_mode) && (channel === "email" || channel === "sms");
  if (test) {
    to = channel === "email" ? account?.test_email : account?.test_phone;
    if (!to) return { error: `Test mode is on but there's no test ${channel === "email" ? "email" : "phone"} set.` };
  }

  // Fill in custom values ({{first_name}}, {{custom_values.booking_link}} and so on) for this contact.
  if (admin && (body.includes("{{") || subject.includes("{{"))) {
    const [b, s] = await Promise.all([admin.rpc("render_template", { body, target_contact: contactId }), subject ? admin.rpc("render_template", { body: subject, target_contact: contactId }) : Promise.resolve({ data: subject })]);
    if (typeof b.data === "string") body = b.data;
    if (typeof s.data === "string") subject = s.data;
  }

  const chat = channel === "chat";
  const { error } = await supabase.from("messages").insert({
    account_id: ws.account.id,
    contact_id: contactId,
    direction: "outbound",
    channel,
    to_address: to,
    subject: channel === "email" ? subject : null,
    body,
    status: chat ? "sent" : test ? "held_test_mode" : "queued",
    ...(chat ? { sent_at: new Date().toISOString(), provider: "chat" } : {}),
  });
  if (error) return { error: "We couldn't save the message." };
  await supabase.from("activity").insert({
    account_id: ws.account.id,
    contact_id: contactId,
    type: `message.${channel}`,
    summary: `${channel === "email" ? `Email: ${subject}` : `${CHANNEL_NAMES[channel]}: ${body.slice(0, 80)}`}${test ? " (test mode)" : ""}`,
  });
  if (chat) {
    refresh();
    return { ok: "Sent. It shows in their chat window straight away." };
  }
  const sent = await deliverPending(supabase, ws.account.id);
  refresh();
  if ((channel === "email" || channel === "sms") && !providersReady()[channel] && !(channel === "email" && admin)) return { ok: `Saved. ${channel === "email" ? "Email" : "Texting"} isn't connected yet, so it will send once it is.` };
  if (!sent) return { error: "Saved, but it couldn't be sent. Check the message status in the thread." };
  return { ok: test ? "Sent to your test inbox (test mode)." : "Sent." };
}

/** Saves a reply template (a snippet) for the team. */
export async function saveTemplate(input: { name: string; body: string; subject?: string; channel: "email" | "sms" }): Promise<{ error?: string; id?: string }> {
  const name = input.name.trim().slice(0, 80);
  const body = input.body.trim().slice(0, 5000);
  if (!name || !body) return { error: "Give the template a name and some text." };
  const ws = await getWorkspace();
  if (!can(ws, "inbox.send")) return { error: "You don't have access to save templates." };
  const supabase = await createClient();
  const { data, error } = await supabase
    .from("message_templates")
    .insert({ account_id: ws.account.id, name, channel: input.channel, subject: input.channel === "email" ? (input.subject?.trim().slice(0, 200) || name) : null, body })
    .select("id")
    .single();
  if (error) return { error: error.code === "23505" ? "There's already a template with that name." : "We couldn't save the template." };
  return { id: data.id as string };
}

export async function deleteTemplate(id: string): Promise<{ error?: string }> {
  const ws = await getWorkspace();
  const supabase = await createClient();
  const { error } = await supabase.from("message_templates").delete().eq("id", id).eq("account_id", ws.account.id);
  return error ? { error: "We couldn't delete it." } : {};
}

/** Drafts a reply to this conversation with AI. The person reads and edits it before sending. */
export async function draftReply(contactId: string, channel: string, hint: string): Promise<{ subject?: string; body?: string; error?: string }> {
  const ws = await getWorkspace();
  const supabase = await createClient();
  const { data: msgs } = await supabase.from("messages").select("direction, channel, subject, body").eq("account_id", ws.account.id).eq("contact_id", contactId).order("created_at", { ascending: false }).limit(14);
  const history = (msgs ?? [])
    .reverse()
    .map((m) => `${m.direction === "inbound" ? "Them" : "Us"} (${CHANNEL_NAMES[m.channel] ?? m.channel}): ${m.subject ? `[${m.subject}] ` : ""}${String(m.body).slice(0, 800)}`)
    .join("\n");
  const r = await claude({
    fast: true,
    maxTokens: 700,
    system: `You write replies for ${ws.account.name}, to a contact in their CRM inbox. UK English, warm and professional, short, no hype, no em dashes, no made-up facts, prices or dates. ${channel === "email" ? "Write an email: a subject and a body." : `This is a ${CHANNEL_NAMES[channel] ?? "text"} message: 1 to 3 short sentences, no subject.`} You may use {{first_name}} for their first name.`,
    messages: [{ role: "user", content: `Conversation so far (oldest first):\n${history || "(no messages yet)"}\n\nWhat the reply should do: ${hint.trim().slice(0, 500) || "answer their last message helpfully and move things forward"}.` }],
    tool: {
      name: "reply",
      description: "The drafted reply.",
      input_schema: { type: "object", properties: { subject: { type: "string" }, body: { type: "string" } }, required: ["body"] },
    },
  });
  if (r.error) return { error: r.error };
  return { subject: typeof r.input?.subject === "string" ? r.input.subject : undefined, body: String(r.input?.body ?? "") };
}
