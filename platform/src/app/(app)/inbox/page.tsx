import { isPlatformAdmin } from "@/lib/deliver";
import { shortId } from "@/lib/short-id-shared";
import type { Metadata } from "next";
import { can, getContactDetail, getWorkspace, listCustomFields, listCustomValues, listThreadMessages, listThreads, type Thread } from "@/lib/data";
import { adminClient } from "@/lib/admin";
import { providersReady } from "@/lib/deliver";
import { aiReady } from "@/lib/ai";
import { mergeFields } from "@/lib/merge-fields";
import { createClient } from "@/lib/supabase/server";
import { Composer, type ComposerChannel, type Template } from "./composer";
import { ContactActions } from "./contact-actions";
import { AiInbox } from "./ai-inbox";
import { InboxView, type InboxContact } from "./view";

export const metadata: Metadata = { title: "Inbox" };

export default async function InboxPage(props: PageProps<"/inbox">) {
  const params = await props.searchParams;
  const ws = await getWorkspace();
  if (params.view === "ai") return <AiInbox accountId={ws.account.id} selectedId={typeof params.t === "string" ? params.t : undefined} canManage={can(ws, "ai.manage")} />;
  const q = typeof params.q === "string" ? params.q.trim().slice(0, 60) : "";
  const all = await listThreads(ws.account.id);
  const threads = q ? all.filter((t) => t.name.toLowerCase().includes(q.toLowerCase())) : all;
  const selectedId = typeof params.c === "string" ? params.c : threads[0]?.contactId;
  let selected: Thread | undefined = all.find((t) => t.contactId === selectedId);
  const detail = selectedId && /^[0-9a-f-]{36}$/i.test(selectedId) ? await getContactDetail(selectedId, ws.account.id) : null;
  // Opened from a contact who has no messages yet: start a new conversation.
  if (!selected && detail) selected = { contactId: detail.id, name: detail.name, initials: detail.initials, last: "", lastAt: detail.createdAt, channel: "email", count: 0 };
  const messages = selected ? await listThreadMessages(ws.account.id, selected.contactId) : [];
  const stage = detail?.opportunity && detail.pipeline ? (detail.pipeline.stages.find((s) => s.id === detail.opportunity!.stageId)?.name ?? null) : null;
  const contact: InboxContact | null = detail
    ? { id: detail.id, short: shortId(detail.id), name: detail.name, initials: detail.initials, email: detail.email, phone: detail.phone, source: detail.source, tags: detail.tags.map((t) => t.name), stage }
    : null;

  // The channels this contact can be reached on, and anything that isn't connected yet.
  let composer: React.ReactNode = null;
  if (!can(ws, "inbox.send")) {
    composer = <p className="text-center text-[13px] text-muted">You can read conversations here. Ask the workspace owner if you need to reply.</p>;
  } else if (selected && contact) {
    const admin = adminClient();
    const supabase = await createClient();
    const [handles, conns, tpl, fields, values] = await Promise.all([
      admin ? admin.from("contact_handles").select("kind").eq("account_id", ws.account.id).eq("contact_id", contact.id).then((r) => (r.data ?? []).map((h) => h.kind as string)) : Promise.resolve([] as string[]),
      admin ? admin.from("channel_connections").select("kind").eq("account_id", ws.account.id).eq("status", "connected").then((r) => (r.data ?? []).map((h) => h.kind as string)) : Promise.resolve([] as string[]),
      supabase.from("message_templates").select("id, name, channel, subject, body").eq("account_id", ws.account.id).order("name").then((r) => (r.data ?? []) as Template[]),
      listCustomFields(ws.account.id),
      listCustomValues(ws.account.id),
    ]);
    const ready = providersReady();
    const notConnected = (what: string) => `${what} isn't connected yet. Connect it in Settings, Channels; until then messages wait and send once it is.`;
    const channels: ComposerChannel[] = [];
    if (contact.email) channels.push({ id: "email", label: "Email", icon: "mail" });
    if (contact.phone) channels.push({ id: "sms", label: "Text", icon: "sms", note: ready.sms ? undefined : "Texting isn't connected yet, so texts wait and send once it is." });
    if (contact.phone || handles.includes("whatsapp")) channels.push({ id: "whatsapp", label: "WhatsApp", icon: "whatsapp", note: conns.includes("whatsapp") ? undefined : notConnected("WhatsApp") });
    if (handles.includes("instagram")) channels.push({ id: "instagram", label: "Instagram", icon: "camera", note: conns.includes("instagram") ? undefined : notConnected("Instagram") });
    if (handles.includes("messenger")) channels.push({ id: "messenger", label: "Messenger", icon: "chat", note: conns.includes("messenger") ? undefined : notConnected("Messenger") });
    if (handles.includes("chat")) channels.push({ id: "chat", label: "Website chat", icon: "chat" });
    const lastIn = [...messages].reverse().find((m) => m.direction === "inbound")?.channel;
    const ch = typeof params.ch === "string" ? params.ch : lastIn;
    composer = <Composer key={`${contact.id}-${ch ?? ""}`} contactId={contact.id} channels={channels} initial={ch} fields={mergeFields(fields, values)} templates={tpl} aiReady={aiReady()} />;
  }
  const actions = contact ? <ContactActions contactId={contact.id} name={contact.name} phone={contact.phone} email={contact.email} base={`/inbox?c=${contact.id}`} /> : null;

  return (
    <InboxView
      threads={threads}
      selected={selected}
      contact={contact}
      messages={messages}
      picked={typeof params.c === "string"}
      q={q}
      testMode={ws.account.testMode && isPlatformAdmin(ws.userEmail)}
      composer={composer}
      actions={actions}
      now={new Date()}
    />
  );
}
