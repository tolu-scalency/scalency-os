"use client";

import { useRef, useState, useTransition } from "react";
import { ActionForm, SubmitButton } from "@/components/action-form";
import { FieldPicker } from "@/components/editor/field-picker";
import { Icon, type IconName } from "@/components/icon";
import type { MergeField } from "@/lib/merge-fields";
import { deleteTemplate, draftReply, saveTemplate, sendMessage } from "./actions";

// The reply box: pick the channel (email, text, WhatsApp, Instagram, Messenger, website chat),
// insert custom values like {{first_name}}, use or save a template, or have the AI draft it.

export type ComposerChannel = { id: "email" | "sms" | "whatsapp" | "instagram" | "messenger" | "chat"; label: string; icon: IconName; note?: string };
export type Template = { id: string; name: string; channel: string; subject: string | null; body: string };

export function Composer({ contactId, channels, initial, fields, templates: initialTemplates, aiReady }: { contactId: string; channels: ComposerChannel[]; initial?: string; fields: MergeField[]; templates: Template[]; aiReady: boolean }) {
  const [channel, setChannel] = useState<ComposerChannel["id"]>((channels.find((c) => c.id === initial) ?? channels[0])?.id ?? "email");
  const [templates, setTemplates] = useState(initialTemplates);
  const [panel, setPanel] = useState<"templates" | "ai" | null>(null);
  const [hint, setHint] = useState("");
  const [note, setNote] = useState<string | null>(null);
  const [count, setCount] = useState(0);
  const [busy, start] = useTransition();
  const body = useRef<HTMLTextAreaElement>(null);
  const subject = useRef<HTMLInputElement>(null);
  const current = channels.find((c) => c.id === channel);
  const email = channel === "email";

  function insert(token: string) {
    const el = body.current;
    if (!el) return;
    const at = el.selectionStart ?? el.value.length;
    el.value = el.value.slice(0, at) + token + el.value.slice(el.selectionEnd ?? at);
    el.focus();
    el.setSelectionRange(at + token.length, at + token.length);
    setCount(el.value.length);
  }
  function fill(s: string | null | undefined, b: string) {
    if (body.current) body.current.value = b;
    if (s && subject.current) subject.current.value = s;
    setCount(b.length);
    body.current?.focus();
  }

  if (!channels.length) return <p className="text-center text-[13px] text-muted">This contact has no email, phone or chat to reply to. Add one on their contact page.</p>;

  return (
    <ActionForm action={sendMessage} resetOnOk className="flex flex-col gap-2 rounded-xl border border-line bg-white p-2.5 focus-within:border-line-strong">
      <input type="hidden" name="contact_id" value={contactId} />
      <input type="hidden" name="channel" value={channel} />
      <div className="flex flex-wrap items-center gap-1" role="tablist" aria-label="Send as">
        {channels.map((c) => (
          <button
            key={c.id}
            type="button"
            role="tab"
            aria-selected={channel === c.id}
            onClick={() => setChannel(c.id)}
            className={`inline-flex h-7 items-center gap-1.5 rounded-lg px-2.5 text-[12.5px] font-medium ${channel === c.id ? "bg-chip text-brand-dark" : "text-muted hover:bg-surface hover:text-navy"}`}
          >
            <Icon name={c.icon} size={13} />
            {c.label}
          </button>
        ))}
      </div>
      {current?.note && <p className="rounded-lg bg-[#fff7e0] px-2.5 py-1.5 text-[12px] text-[#7a5200]">{current.note}</p>}
      {email && <input ref={subject} name="subject" placeholder="Subject" aria-label="Subject" className="border-b border-line bg-transparent px-1.5 pb-2 text-[13.5px] outline-none placeholder:text-faint" />}
      <textarea
        ref={body}
        name="body"
        rows={3}
        required
        aria-label="Message"
        onChange={(e) => setCount(e.target.value.length)}
        maxLength={email ? 5000 : channel === "sms" ? 640 : 2000}
        placeholder={email ? "Write an email…" : channel === "sms" ? "Write a text…" : `Write a ${current?.label ?? ""} message…`}
        className="resize-none bg-transparent px-1.5 text-[13.5px] leading-relaxed outline-none placeholder:text-faint"
      />

      {panel === "ai" && (
        <div className="flex items-center gap-2 rounded-lg border border-line bg-surface p-1.5">
          <Icon name="spark" size={14} className="ml-1 text-brand" />
          <input value={hint} onChange={(e) => setHint(e.target.value)} placeholder="What should the reply say? (optional)" className="min-w-0 flex-1 bg-transparent text-[13px] outline-none placeholder:text-faint" />
          <button
            type="button"
            disabled={busy}
            onClick={() =>
              start(async () => {
                setNote(null);
                const r = await draftReply(contactId, channel, hint);
                if (r.error) setNote(r.error);
                else fill(r.subject, r.body ?? "");
              })
            }
            className="btn-primary inline-flex h-7 items-center rounded-md px-2.5 text-[12px] font-medium disabled:opacity-60"
          >
            {busy ? "Writing…" : "Draft it"}
          </button>
        </div>
      )}

      {panel === "templates" && (
        <div className="rounded-lg border border-line bg-white p-1">
          {templates.length === 0 && <p className="px-2.5 py-2 text-[12.5px] text-muted">No templates yet. Write a message, then save it as a template.</p>}
          <ul className="quiet-scroll max-h-44 overflow-y-auto">
            {templates.map((t) => (
              <li key={t.id} className="group flex items-center gap-2 rounded-md px-2.5 py-1.5 hover:bg-surface">
                <button type="button" onClick={() => { fill(t.subject, t.body); setPanel(null); }} className="min-w-0 flex-1 text-left">
                  <span className="block truncate text-[13px] font-medium text-navy">{t.name}</span>
                  <span className="block truncate text-[12px] text-muted">{t.body}</span>
                </button>
                <button type="button" aria-label={`Delete ${t.name}`} onClick={() => start(async () => { const r = await deleteTemplate(t.id); if (!r.error) setTemplates((x) => x.filter((y) => y.id !== t.id)); })} className="hidden h-6 w-6 place-items-center rounded text-faint hover:text-bad group-hover:grid">
                  <Icon name="trash" size={13} />
                </button>
              </li>
            ))}
          </ul>
          <button
            type="button"
            disabled={busy}
            onClick={() => {
              const b = body.current?.value.trim() ?? "";
              if (!b) return setNote("Write something first, then save it as a template.");
              const name = window.prompt("Name this template");
              if (!name) return;
              start(async () => {
                const r = await saveTemplate({ name, body: b, subject: subject.current?.value, channel: email ? "email" : "sms" });
                if (r.error) setNote(r.error);
                else setTemplates((x) => [...x, { id: r.id!, name, channel: email ? "email" : "sms", subject: subject.current?.value || null, body: b }].sort((a, c) => a.name.localeCompare(c.name)));
              });
            }}
            className="mt-1 flex w-full items-center gap-1.5 rounded-md px-2.5 py-1.5 text-[12.5px] font-medium text-brand hover:bg-surface"
          >
            <Icon name="plus" size={13} /> Save this message as a template
          </button>
        </div>
      )}

      {note && <p className="px-1.5 text-[12px] text-bad">{note}</p>}

      <div className="flex flex-wrap items-center gap-1.5">
        <FieldPicker fields={fields} onPick={insert} compact />
        <button type="button" onClick={() => setPanel(panel === "templates" ? null : "templates")} aria-expanded={panel === "templates"} className="inline-flex h-8 items-center gap-1.5 rounded-lg border border-line bg-white px-2 text-[12px] font-medium text-navy hover:border-line-strong">
          <Icon name="file" size={13} /> Templates
        </button>
        {aiReady && (
          <button type="button" onClick={() => setPanel(panel === "ai" ? null : "ai")} aria-expanded={panel === "ai"} className="inline-flex h-8 items-center gap-1.5 rounded-lg border border-line bg-white px-2 text-[12px] font-medium text-navy hover:border-line-strong">
            <Icon name="spark" size={13} className="text-brand" /> Write with AI
          </button>
        )}
        <span className="ml-auto text-[11.5px] tabular-nums text-faint">{channel === "sms" && count > 0 ? `${count} / 640` : ""}</span>
        <SubmitButton icon="send" pendingText="Sending…">Send</SubmitButton>
      </div>
    </ActionForm>
  );
}
