import Link from "next/link";
import type { ReactNode } from "react";
import { Icon, type IconName } from "@/components/icon";
import { Avatar } from "@/components/ui";
import { timeAgo, type InboxMessage, type Thread } from "@/lib/data";
import { InboxTabs } from "./tabs";

// The inbox, laid out like a chat app: conversations on the left, the chat in the middle,
// and who you're talking to on the right. Email, text, WhatsApp, Instagram, Messenger and website
// chat all sit in one thread per person.

export type InboxContact = { id: string; short: string; name: string; initials: string; email: string | null; phone: string | null; source: string | null; tags: string[]; stage: string | null };

const CHANNEL_ICON: Record<string, IconName> = { email: "mail", sms: "sms", whatsapp: "whatsapp", instagram: "camera", messenger: "chat", chat: "chat" };
const CHANNEL_LABEL: Record<string, string> = { email: "Email", sms: "Text", whatsapp: "WhatsApp", instagram: "Instagram", messenger: "Messenger", chat: "Website chat" };

const statusLabel: Record<string, string> = { held_test_mode: "Test mode, not sent yet", queued: "Queued", sent: "Sent", delivered: "Delivered", failed: "Failed", received: "Received" };

function clock(iso: string) {
  return new Intl.DateTimeFormat("en-GB", { hour: "2-digit", minute: "2-digit", timeZone: "Europe/London" }).format(new Date(iso));
}
function dayLabel(iso: string, now: Date) {
  const d = new Date(iso);
  const key = (x: Date) => x.toLocaleDateString("en-GB", { timeZone: "Europe/London" });
  if (key(d) === key(now)) return "Today";
  if (key(d) === key(new Date(now.getTime() - 86400000))) return "Yesterday";
  return new Intl.DateTimeFormat("en-GB", { weekday: "short", day: "numeric", month: "short", timeZone: "Europe/London" }).format(d);
}

export function InboxView({
  threads,
  selected,
  contact,
  messages,
  picked,
  q,
  testMode,
  composer,
  actions,
  now,
}: {
  threads: Thread[];
  selected: Thread | undefined;
  contact: InboxContact | null;
  messages: InboxMessage[];
  picked: boolean;
  q: string;
  testMode: boolean;
  composer: ReactNode;
  actions?: ReactNode;
  now: Date;
}) {
  const today = threads.filter((t) => dayLabel(t.lastAt, now) === "Today");
  const earlier = threads.filter((t) => dayLabel(t.lastAt, now) !== "Today");
  const groups = [
    { label: "Today", items: today },
    { label: "Earlier", items: earlier },
  ].filter((g) => g.items.length);

  // Messages with a divider each time the day changes.
  const rows: ({ kind: "day"; label: string } | { kind: "msg"; m: InboxMessage })[] = [];
  let last = "";
  for (const m of messages) {
    const label = dayLabel(m.createdAt, now);
    if (label !== last) rows.push({ kind: "day", label });
    last = label;
    rows.push({ kind: "msg", m });
  }

  return (
    <div className="px-3 pb-4 sm:px-8">
      <div className="card flex h-[calc(var(--app-h)-16px)] min-h-[460px] overflow-hidden">
        {/* Conversations */}
        <aside className={`w-full flex-none flex-col border-r border-line md:flex md:w-[320px] ${picked && selected ? "hidden" : "flex"}`}>
          <div className="flex flex-none flex-col gap-3 px-4 pb-3 pt-4">
            <div className="flex items-center justify-between">
              <h1 className="text-[18px] font-semibold tracking-[-0.02em]">Chats</h1>
              <Link href="/contacts" className="btn-ghost inline-flex h-8 items-center gap-1.5 rounded-[9px] px-2.5 text-[12.5px] font-medium">
                <Icon name="plus" size={14} /> New chat
              </Link>
            </div>
            <form role="search" action="/inbox" className="flex h-9 items-center gap-2 rounded-[10px] border border-line bg-white px-2.5 focus-within:border-line-strong">
              <Icon name="search" size={15} className="text-faint" />
              <label htmlFor="inbox-q" className="sr-only">Search conversations</label>
              <input id="inbox-q" name="q" defaultValue={q} placeholder="Search contact" className="min-w-0 flex-1 bg-transparent text-[13px] outline-none placeholder:text-faint" />
            </form>
            <InboxTabs view="contacts" />
          </div>
          {threads.length === 0 ? (
            <div className="mx-4 rounded-xl border border-dashed border-line-strong p-6 text-center text-[13px] text-muted">
              {q ? "No conversations match that name." : "No conversations yet. Messages from workflows and contact pages show here."}
            </div>
          ) : (
            <div className="quiet-scroll min-h-0 flex-1 overflow-y-auto px-2 pb-3">
              {groups.map((g) => (
                <div key={g.label}>
                  <div className="px-2.5 pb-1 pt-2 text-[12px] font-medium text-faint">{g.label}</div>
                  <ul className="flex flex-col gap-0.5">
                    {g.items.map((t) => {
                      const on = t.contactId === selected?.contactId;
                      return (
                        <li key={t.contactId}>
                          <Link href={`/inbox?c=${t.contactId}${q ? `&q=${encodeURIComponent(q)}` : ""}`} className={`flex items-center gap-3 rounded-[12px] px-2.5 py-2.5 transition-colors ${on ? "bg-[#f2f3f5]" : "hover:bg-[#f7f8f9]"}`}>
                            <Avatar initials={t.initials} size={38} />
                            <span className="min-w-0 flex-1">
                              <span className="flex items-baseline justify-between gap-2">
                                <span className="truncate text-[13.5px] font-semibold">{t.name}</span>
                                <span className="whitespace-nowrap text-[11.5px] text-faint">{dayLabel(t.lastAt, now) === "Today" ? clock(t.lastAt) : timeAgo(t.lastAt)}</span>
                              </span>
                              <span className="mt-0.5 flex items-center gap-1.5 text-[12.5px] text-muted">
                                <Icon name={CHANNEL_ICON[t.channel] ?? "mail"} size={12} className="flex-none text-faint" />
                                <span className="truncate">{t.last}</span>
                              </span>
                            </span>
                          </Link>
                        </li>
                      );
                    })}
                  </ul>
                </div>
              ))}
            </div>
          )}
        </aside>

        {/* The chat */}
        <section className={`min-w-0 flex-1 flex-col ${picked && selected ? "flex" : "hidden md:flex"}`}>
          {!selected ? (
            <div className="flex flex-1 flex-col items-center justify-center gap-2 p-6 text-center">
              <span className="tile h-12 w-12 rounded-xl"><Icon name="inbox" size={20} /></span>
              <div className="text-[15px] font-semibold">Pick a conversation</div>
              <p className="max-w-[340px] text-[13.5px] text-muted">Or open a contact and send them a message.</p>
            </div>
          ) : (
            <>
              <header className="flex flex-none items-center gap-3 border-b border-line px-4 py-3">
                <Link href="/inbox" className="text-muted md:hidden" aria-label="Back"><Icon name="arrowLeft" size={18} /></Link>
                <Avatar initials={selected.initials} size={38} />
                <div className="min-w-0">
                  <div className="flex items-center gap-2">
                    <span className="truncate text-[15px] font-semibold">{selected.name}</span>
                    {testMode && <span className="rounded-full border border-[#f5d48a] bg-[#fff7e0] px-2 py-0.5 text-[11px] font-medium text-[#7a5200]">Test mode</span>}
                  </div>
                  <div className="truncate text-[12.5px] text-muted">{contact?.phone ?? contact?.email ?? ""}</div>
                </div>
                <div className="ml-auto flex items-center gap-1.5">
                  {actions}
                  {contact && (
                    <Link href={`/contacts/${contact.short}`} className="btn-ghost hidden h-9 items-center gap-1.5 whitespace-nowrap rounded-lg px-3 text-[13px] font-medium 2xl:inline-flex">
                      Open contact
                    </Link>
                  )}
                </div>
              </header>

              <ul className="quiet-scroll flex min-h-0 flex-1 flex-col gap-4 overflow-y-auto px-4 py-5 sm:px-6">
                {rows.map((r, i) =>
                  r.kind === "day" ? (
                    <li key={`d${i}`} className="flex items-center gap-3 py-1 text-[11px] font-medium uppercase tracking-[0.06em] text-faint">
                      <span className="h-px flex-1 bg-line" />
                      {r.label}
                      <span className="h-px flex-1 bg-line" />
                    </li>
                  ) : r.m.direction === "inbound" ? (
                    <li key={r.m.id} className="flex max-w-[620px] gap-2.5">
                      <Avatar initials={selected.initials} size={28} />
                      <div className="min-w-0">
                        <div className="flex items-baseline gap-2 text-[12.5px]">
                          <span className="font-semibold">{selected.name}</span>
                          <span className="text-faint">{clock(r.m.createdAt)}</span>
                          {r.m.channel !== "email" && <span className="inline-flex items-center gap-1 text-[11px] text-faint"><Icon name={CHANNEL_ICON[r.m.channel] ?? "mail"} size={11} />{CHANNEL_LABEL[r.m.channel]}</span>}
                        </div>
                        <div className="mt-1 rounded-xl rounded-tl-[4px] bg-[#f2f4f7] px-3.5 py-2.5">
                          {r.m.subject && <div className="mb-1 text-[13px] font-semibold">{r.m.subject}</div>}
                          <p className="whitespace-pre-wrap text-[13.5px] leading-relaxed">{r.m.body}</p>
                        </div>
                      </div>
                    </li>
                  ) : (
                    <li key={r.m.id} className="ml-auto flex max-w-[620px] flex-col items-end">
                      <div className="rounded-xl rounded-tr-[4px] bg-[#eef3fb] px-3.5 py-2.5">
                        {r.m.subject && <div className="mb-1 text-[13px] font-semibold">{r.m.subject}</div>}
                        <p className="whitespace-pre-wrap text-[13.5px] leading-relaxed">{r.m.body}</p>
                      </div>
                      <div className="mt-1 flex items-center gap-1.5 text-[11px] text-faint">
                        <Icon name={CHANNEL_ICON[r.m.channel] ?? "mail"} size={11} />
                        {CHANNEL_LABEL[r.m.channel]} ·
                        {r.m.status === "held_test_mode" && r.m.sentAt ? "Sent to test inbox" : (statusLabel[r.m.status] ?? r.m.status)}
                        {r.m.error ? ` (${r.m.error})` : ""} · {clock(r.m.createdAt)}
                      </div>
                    </li>
                  ),
                )}
              </ul>

              <div className="flex-none border-t border-line p-3 sm:p-4">{composer}</div>
            </>
          )}
        </section>

        {/* Who you're talking to */}
        {selected && contact && (
          <aside className="quiet-scroll hidden w-[280px] flex-none flex-col gap-5 overflow-y-auto border-l border-line p-5 xl:flex">
            <div className="flex flex-col items-center gap-2 text-center">
              <Avatar initials={contact.initials} size={56} />
              <div className="text-[15px] font-semibold">{contact.name}</div>
              {contact.stage && <span className="rounded-full border border-line bg-surface px-2.5 py-0.5 text-[11.5px] text-muted">{contact.stage}</span>}
            </div>
            <dl className="flex flex-col gap-3 text-[13px]">
              {[
                ["Email", contact.email],
                ["Phone", contact.phone],
                ["Source", contact.source],
              ].map(([k, v]) => (
                <div key={k}>
                  <dt className="text-[11.5px] text-faint">{k}</dt>
                  <dd className="truncate">{v || "Not given"}</dd>
                </div>
              ))}
            </dl>
            {contact.tags.length > 0 && (
              <div>
                <div className="mb-1.5 text-[11.5px] text-faint">Tags</div>
                <div className="flex flex-wrap gap-1.5">
                  {contact.tags.map((t) => (
                    <span key={t} className="rounded-full border border-line bg-white px-2 py-0.5 text-[11.5px] text-muted">{t}</span>
                  ))}
                </div>
              </div>
            )}
            <Link href={`/contacts/${contact.short}`} className="btn-ghost mt-auto inline-flex h-9 items-center justify-center rounded-[10px] text-[13px] font-medium">
              Open contact
            </Link>
          </aside>
        )}
      </div>
    </div>
  );
}
