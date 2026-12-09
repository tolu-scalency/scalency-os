"use client";

import { useCallback, useEffect, useRef, useState } from "react";

// The chat window inside the website's chat bubble. The visitor's token is kept in this browser,
// so coming back to the site shows the same conversation. New replies are checked every few seconds.

type Msg = { id: string; from: "you" | "us"; text: string; at: string };
type Config = { business: string; title: string; greeting: string; colour: string; askDetails: boolean; ai: boolean; messages: Msg[] };

export function ChatWindow({ chatKey }: { chatKey: string }) {
  const store = `scalency-chat-${chatKey}`;
  const [cfg, setCfg] = useState<Config | null>(null);
  const [missing, setMissing] = useState(false);
  const [msgs, setMsgs] = useState<Msg[]>([]);
  const [token, setToken] = useState("");
  const [text, setText] = useState("");
  const [name, setName] = useState("");
  const [contact, setContact] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [sending, setSending] = useState(false);
  const [awaiting, setAwaiting] = useState(false);
  const list = useRef<HTMLDivElement>(null);

  const load = useCallback(
    async (t: string) => {
      const res = await fetch(`/api/webchat/${chatKey}${t ? `?t=${encodeURIComponent(t)}` : ""}`, { cache: "no-store" }).catch(() => null);
      if (!res?.ok) {
        if (res?.status === 404) setMissing(true);
        return;
      }
      const data = (await res.json()) as Config;
      setCfg((c) => c ?? data);
      setMsgs(data.messages);
      try {
        window.parent.postMessage({ scalencyChat: 1, colour: data.colour }, "*");
      } catch {}
    },
    [chatKey],
  );

  useEffect(() => {
    let t = "";
    try {
      t = localStorage.getItem(store) ?? "";
    } catch {}
    // eslint-disable-next-line react-hooks/set-state-in-effect
    setToken(t);
    load(t);
  }, [load, store]);

  // Check for replies every 4 seconds while the window is open.
  useEffect(() => {
    if (!token) return;
    const i = setInterval(() => {
      if (document.visibilityState === "visible") load(token);
    }, 4000);
    return () => clearInterval(i);
  }, [token, load]);

  useEffect(() => {
    list.current?.scrollTo({ top: list.current.scrollHeight, behavior: "smooth" });
  }, [msgs.length]);

  async function send(e: React.FormEvent) {
    e.preventDefault();
    const body = text.trim();
    if (!body || sending) return;
    setSending(true);
    setError(null);
    const first = !token && cfg?.askDetails;
    const isEmail = contact.includes("@");
    const res = await fetch(`/api/webchat/${chatKey}`, {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ t: token, text: body, page: new URLSearchParams(location.search).get("page") ?? "", ...(first ? { name, email: isEmail ? contact : "", phone: isEmail ? "" : contact } : {}) }),
    }).catch(() => null);
    setSending(false);
    const data = (await res?.json().catch(() => ({}))) as { t?: string; id?: string; at?: string; error?: string };
    if (!res?.ok || !data.t) return setError(data?.error ?? "Your message couldn't be sent. Please try again.");
    if (data.t !== token) {
      setToken(data.t);
      try {
        localStorage.setItem(store, data.t);
      } catch {}
    }
    setMsgs((m) => [...m, { id: data.id!, from: "you", text: body, at: data.at! }]);
    setText("");
    // Show "typing" while the AI is answering, for up to 2 minutes.
    setAwaiting(true);
    setTimeout(() => setAwaiting(false), 120_000);
  }

  if (missing) return <div className="grid h-screen place-items-center p-6 text-center text-[14px] text-[#475467]">This chat isn&apos;t available right now.</div>;
  if (!cfg) return <div className="h-screen bg-white" />;

  const colour = cfg.colour;
  const lastYou = msgs.length > 0 && msgs[msgs.length - 1].from === "you";
  const waiting = cfg.ai && lastYou && awaiting;
  const needDetails = !token && cfg.askDetails;

  return (
    <div className="flex h-screen flex-col bg-white text-[#101828]" style={{ fontFamily: "Inter, system-ui, sans-serif" }}>
      <header className="flex flex-none items-center gap-3 px-4 py-3.5 text-white" style={{ background: colour }}>
        <span className="grid h-9 w-9 place-items-center rounded-full bg-white/20 text-[15px] font-semibold">{(cfg.business || cfg.title).charAt(0).toUpperCase()}</span>
        <div className="min-w-0 flex-1">
          <div className="truncate text-[15px] font-semibold">{cfg.title}</div>
          {cfg.business && <div className="truncate text-[12px] opacity-85">{cfg.business}</div>}
        </div>
        <button type="button" aria-label="Close chat" onClick={() => window.parent.postMessage({ scalencyChat: 1, close: true }, "*")} className="grid h-8 w-8 place-items-center rounded-full hover:bg-white/15">
          <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round"><path d="M18 6 6 18M6 6l12 12" /></svg>
        </button>
      </header>

      <div ref={list} className="flex min-h-0 flex-1 flex-col gap-2.5 overflow-y-auto bg-[#f8f9fb] px-4 py-4">
        <Bubble us text={cfg.greeting} />
        {msgs.map((m) => (
          <Bubble key={m.id} us={m.from === "us"} text={m.text} colour={colour} />
        ))}
        {waiting && (
          <div className="flex w-fit items-center gap-1 rounded-2xl rounded-bl-md bg-white px-3.5 py-3 shadow-[0_1px_2px_rgba(16,24,40,0.08)]" aria-label="Typing">
            {[0, 1, 2].map((i) => (
              <span key={i} className="h-1.5 w-1.5 animate-bounce rounded-full bg-[#98a2b3]" style={{ animationDelay: `${i * 0.15}s` }} />
            ))}
          </div>
        )}
      </div>

      <form onSubmit={send} className="flex flex-none flex-col gap-2 border-t border-[#eaecf0] p-3">
        {needDetails && (
          <div className="grid grid-cols-2 gap-2">
            <input value={name} onChange={(e) => setName(e.target.value)} placeholder="Your name" aria-label="Your name" autoComplete="name" className="h-9 rounded-lg border border-[#d0d5dd] px-2.5 text-[13.5px] outline-none focus:border-[#98a2b3]" />
            <input value={contact} onChange={(e) => setContact(e.target.value)} placeholder="Email or phone" aria-label="Email or phone" autoComplete="email" className="h-9 rounded-lg border border-[#d0d5dd] px-2.5 text-[13.5px] outline-none focus:border-[#98a2b3]" />
          </div>
        )}
        {error && <p className="text-[12.5px] text-[#b42318]">{error}</p>}
        <div className="flex items-end gap-2">
          <textarea
            value={text}
            onChange={(e) => setText(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === "Enter" && !e.shiftKey) {
                e.preventDefault();
                e.currentTarget.form?.requestSubmit();
              }
            }}
            rows={1}
            maxLength={2000}
            placeholder="Write a message…"
            aria-label="Message"
            className="max-h-28 min-h-10 flex-1 resize-none rounded-xl border border-[#d0d5dd] px-3 py-2.5 text-[14px] outline-none focus:border-[#98a2b3]"
          />
          <button type="submit" disabled={sending || !text.trim()} aria-label="Send" className="grid h-10 w-10 flex-none place-items-center rounded-xl text-white disabled:opacity-50" style={{ background: colour }}>
            <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><path d="M22 2 11 13M22 2l-7 20-4-9-9-4z" /></svg>
          </button>
        </div>
        <p className="text-center text-[10.5px] text-[#98a2b3]">Powered by Scalency</p>
      </form>
    </div>
  );
}

function Bubble({ us, text, colour }: { us: boolean; text: string; colour?: string }) {
  return us ? (
    <div className="max-w-[85%] whitespace-pre-wrap rounded-2xl rounded-bl-md bg-white px-3.5 py-2.5 text-[14px] leading-relaxed shadow-[0_1px_2px_rgba(16,24,40,0.08)]">{text}</div>
  ) : (
    <div className="ml-auto max-w-[85%] whitespace-pre-wrap rounded-2xl rounded-br-md px-3.5 py-2.5 text-[14px] leading-relaxed text-white" style={{ background: colour }}>
      {text}
    </div>
  );
}
