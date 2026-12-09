import { isPlatformAdmin } from "@/lib/deliver";
import { shortId } from "@/lib/short-id-shared";
import type { Metadata } from "next";
import { ActionForm, SubmitButton } from "@/components/action-form";
import { can, getContactDetail, getWorkspace, listThreadMessages, listThreads, type Thread } from "@/lib/data";
import { sendMessage } from "./actions";
import { ChannelPicker } from "./channel-picker";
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

  const composer = !can(ws, "inbox.send") ? (
    <p className="text-center text-[13px] text-muted">You can read conversations here. Ask the workspace owner if you need to reply.</p>
  ) : selected ? (
    <ActionForm action={sendMessage} resetOnOk className="flex flex-col gap-2 rounded-xl border border-line bg-white p-2.5 focus-within:border-line-strong">
      <input type="hidden" name="contact_id" value={selected.contactId} />
      <ChannelPicker />
      <div className="flex justify-end">
        <SubmitButton icon="send" pendingText="Sending…">Send</SubmitButton>
      </div>
    </ActionForm>
  ) : null;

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
      now={new Date()}
    />
  );
}
