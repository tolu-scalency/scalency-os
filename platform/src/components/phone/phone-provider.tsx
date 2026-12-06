"use client";

import { createContext, useCallback, useContext, useEffect, useRef, useState } from "react";
import type { Call, TelnyxRTC as RTC } from "@telnyx/webrtc";
import { endPracticeCall, phoneToken, saveCallOutcome, setCallRecording, startCall } from "@/app/(app)/phone/actions";
import { Icon } from "@/components/icon";

// The browser phone. One connection per tab, shared by the floating dialler (the phone button in
// the top bar), the Phone page, the contact page's Call button and incoming calls. Everything shows
// in one small window you can drag anywhere. Practice numbers (or no phone line yet) pretend to
// call, so the whole flow can be tried before anything is switched on.

export type PhoneLine = { id: string; number: string; label: string; practice: boolean; record: boolean };
type Phase = "connecting" | "ringing" | "active" | "ended";
type Active = {
  id: string | null;
  to: string;
  name: string | null;
  phase: Phase;
  startedAt: number | null;
  seconds: number;
  muted: boolean;
  recording: boolean;
  practice: boolean;
  testCall: boolean;
  inbound: boolean;
  error: string | null;
};
type Incoming = { from: string; call: Call };
type CallOpts = { lineId?: string; contactId?: string | null; name?: string | null; record?: boolean };
type Prefill = { to?: string; contactId?: string | null; name?: string | null };

type Ctx = {
  canCall: boolean;
  lines: PhoneLine[];
  status: "off" | "connecting" | "ready" | "error";
  busy: boolean;
  call: (to: string, opts?: CallOpts) => Promise<string | null>;
  /** Opens the floating dialler, optionally with a number filled in. */
  openDialler: (prefill?: Prefill) => void;
};

const PhoneCtx = createContext<Ctx>({ canCall: false, lines: [], status: "off", busy: false, call: async () => "The phone isn't available.", openDialler: () => {} });

export function usePhone() {
  return useContext(PhoneCtx);
}

export function PhoneProvider({ canCall, live, lines, children }: { canCall: boolean; live: boolean; lines: PhoneLine[]; children: React.ReactNode }) {
  const [status, setStatus] = useState<Ctx["status"]>("off");
  const [active, setActive] = useState<Active | null>(null);
  const [incoming, setIncoming] = useState<Incoming | null>(null);
  const [pad, setPad] = useState<Prefill | null>(null);
  const client = useRef<RTC | null>(null);
  const current = useRef<Call | null>(null);
  const practiceTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const hasLive = live && lines.some((l) => !l.practice);

  // Ticking timer while a call is live.
  useEffect(() => {
    if (active?.phase !== "active" || !active.startedAt) return;
    const t = setInterval(() => setActive((a) => (a && a.startedAt ? { ...a, seconds: Math.round((Date.now() - a.startedAt) / 1000) } : a)), 1000);
    return () => clearInterval(t);
  }, [active?.phase, active?.startedAt]);

  const onUpdate = useCallback((c: Call) => {
    const state = c.state as string;
    if (c.direction === "inbound" && state === "ringing" && !current.current) {
      setIncoming({ from: String(c.options.remoteCallerNumber ?? c.options.callerNumber ?? "Unknown"), call: c });
      return;
    }
    if (state === "ringing" || state === "trying" || state === "early") setActive((a) => (a ? { ...a, phase: "ringing" } : a));
    if (state === "active") setActive((a) => (a ? { ...a, phase: "active", startedAt: a.startedAt ?? Date.now() } : a));
    if (state === "hangup" || state === "destroy") {
      if (current.current === c || !current.current) {
        current.current = null;
        setActive((a) => (a && a.phase !== "ended" ? { ...a, phase: "ended", recording: false } : a));
      }
      setIncoming((i) => (i?.call === c ? null : i));
    }
  }, []);

  const connect = useCallback(async () => {
    if (client.current) return client.current;
    setStatus("connecting");
    const t = await phoneToken();
    if (!t.token) {
      setStatus("error");
      throw new Error(t.error ?? "We couldn't connect the phone.");
    }
    const { TelnyxRTC } = await import("@telnyx/webrtc");
    const c = new TelnyxRTC({ login_token: t.token });
    c.remoteElement = "scalency-phone-audio";
    await new Promise<void>((resolve, reject) => {
      const timer = setTimeout(() => reject(new Error("The phone line didn't answer. Check your internet and try again.")), 15000);
      c.on("telnyx.ready", () => {
        clearTimeout(timer);
        setStatus("ready");
        resolve();
      });
      c.on("telnyx.error", () => {
        clearTimeout(timer);
        setStatus("error");
        reject(new Error("We couldn't connect the phone."));
      });
      c.on("telnyx.notification", (n: { type?: string; call?: Call }) => {
        if (n.type === "callUpdate" && n.call) onUpdate(n.call);
      });
      c.on("telnyx.socket.close", () => {
        client.current = null;
        setStatus("off");
      });
      c.connect();
    });
    client.current = c;
    return c;
  }, [onUpdate]);

  // With live numbers, stay connected so incoming calls can ring in this tab.
  useEffect(() => {
    if (!hasLive || !canCall) return;
    const t = setTimeout(() => connect().catch(() => {}), 0);
    return () => {
      clearTimeout(t);
      client.current?.disconnect();
      client.current = null;
    };
  }, [hasLive, canCall, connect]);

  const call: Ctx["call"] = useCallback(
    async (to, opts = {}) => {
      if (!canCall) return "You don't have access to make calls.";
      if (active && active.phase !== "ended") return "Finish the call you're on first.";
      const line = lines.find((l) => l.id === opts.lineId) ?? lines.find((l) => !l.practice) ?? lines[0];
      if (!line) return "Get a phone number first (Phone, Phone numbers).";
      const record = typeof opts.record === "boolean" ? opts.record : line.record;
      const r = await startCall({ to, numberId: line.id, contactId: opts.contactId ?? null, record });
      if (r.error || !r.id) return r.error ?? "We couldn't start the call.";
      const base: Active = { id: r.id, to, name: opts.name ?? null, phase: "connecting", startedAt: null, seconds: 0, muted: false, recording: record, practice: r.mode === "practice", testCall: Boolean(r.testCall), inbound: false, error: null };
      setPad(null);
      setActive(base);
      if (r.mode === "practice") {
        practiceTimer.current = setTimeout(() => {
          setActive((a) => (a ? { ...a, phase: "ringing" } : a));
          practiceTimer.current = setTimeout(() => setActive((a) => (a ? { ...a, phase: "active", startedAt: Date.now() } : a)), 2200);
        }, 700);
        return null;
      }
      try {
        const c = await connect();
        current.current = c.newCall({ destinationNumber: r.dial!, callerNumber: r.from!, clientState: r.state!, audio: true, video: false });
      } catch (e) {
        setActive({ ...base, phase: "ended", recording: false, error: (e as Error).message });
      }
      return null;
    },
    [active, canCall, connect, lines],
  );

  const openDialler = useCallback((prefill: Prefill = {}) => setPad(prefill), []);

  function hangUp() {
    if (practiceTimer.current) clearTimeout(practiceTimer.current);
    if (current.current) current.current.hangup();
    else if (active?.practice && active.id) endPracticeCall(active.id, active.seconds).catch(() => {});
    setActive((a) => (a ? { ...a, phase: "ended", recording: false } : a));
  }

  function toggleMute() {
    if (!active) return;
    if (current.current) {
      if (active.muted) current.current.unmuteAudio();
      else current.current.muteAudio();
    }
    setActive({ ...active, muted: !active.muted });
  }

  async function toggleRecord() {
    if (!active?.id) return;
    const next = !active.recording;
    setActive({ ...active, recording: next });
    const r = await setCallRecording(active.id, next);
    if (r.error) setActive((a) => (a ? { ...a, recording: !next, error: r.error ?? null } : a));
  }

  function answer() {
    if (!incoming) return;
    current.current = incoming.call;
    setPad(null);
    setActive({ id: null, to: incoming.from, name: null, phase: "active", startedAt: Date.now(), seconds: 0, muted: false, recording: false, practice: false, testCall: false, inbound: true, error: null });
    incoming.call.answer();
    setIncoming(null);
  }

  function decline() {
    incoming?.call.hangup();
    setIncoming(null);
  }

  const show = incoming ? "incoming" : active ? "call" : pad ? "pad" : null;

  return (
    <PhoneCtx.Provider value={{ canCall, lines, status, busy: Boolean(active && active.phase !== "ended"), call, openDialler }}>
      {children}
      <audio id="scalency-phone-audio" autoPlay className="hidden" />
      {show && (
        <FloatWin
          title={show === "incoming" ? "Incoming call" : show === "call" ? (active?.inbound ? "Incoming call" : "Call") : "Phone"}
          onClose={show === "pad" ? () => setPad(null) : show === "call" && active?.phase === "ended" ? () => setActive(null) : undefined}
          dark={show !== "pad"}
        >
          {show === "incoming" && incoming && <IncomingBody from={incoming.from} onAnswer={answer} onDecline={decline} />}
          {show === "call" && active && (
            <CallBody a={active} onHangUp={hangUp} onMute={toggleMute} onRecord={toggleRecord} onDigit={(d) => current.current?.dtmf(d)} onClose={() => setActive(null)} />
          )}
          {show === "pad" && pad && <PadBody key={`${pad.to ?? ""}-${pad.contactId ?? ""}`} prefill={pad} lines={lines} onCall={call} />}
        </FloatWin>
      )}
    </PhoneCtx.Provider>
  );
}

/* ---------------------------------------------------------------- floating, movable window */

const POS_KEY = "scalency-phone-pos";
const W = 320;

function FloatWin({ title, onClose, dark, children }: { title: string; onClose?: () => void; dark: boolean; children: React.ReactNode }) {
  const [pos, setPos] = useState<{ x: number; y: number } | null>(null);
  const box = useRef<HTMLDivElement>(null);
  const drag = useRef<{ dx: number; dy: number } | null>(null);

  // Start where it was last left, or bottom right.
  useEffect(() => {
    let saved: { x: number; y: number } | null = null;
    try {
      saved = JSON.parse(localStorage.getItem(POS_KEY) ?? "null");
    } catch {}
    const h = box.current?.offsetHeight ?? 420;
    const fallback = { x: window.innerWidth - W - 20, y: window.innerHeight - h - 20 };
    // eslint-disable-next-line react-hooks/set-state-in-effect
    setPos(clamp(saved ?? fallback, h));
  }, []);

  function clamp(p: { x: number; y: number }, h = box.current?.offsetHeight ?? 420) {
    return { x: Math.min(Math.max(8, p.x), window.innerWidth - W - 8), y: Math.min(Math.max(8, p.y), Math.max(8, window.innerHeight - h - 8)) };
  }

  function down(e: React.PointerEvent) {
    if ((e.target as HTMLElement).closest("button")) return;
    const r = box.current!.getBoundingClientRect();
    drag.current = { dx: e.clientX - r.left, dy: e.clientY - r.top };
    (e.currentTarget as HTMLElement).setPointerCapture(e.pointerId);
  }
  function move(e: React.PointerEvent) {
    if (!drag.current) return;
    setPos(clamp({ x: e.clientX - drag.current.dx, y: e.clientY - drag.current.dy }));
  }
  function up() {
    if (!drag.current) return;
    drag.current = null;
    try {
      if (pos) localStorage.setItem(POS_KEY, JSON.stringify(pos));
    } catch {}
  }
  function nudge(e: React.KeyboardEvent) {
    const step = e.shiftKey ? 40 : 12;
    const d = { ArrowLeft: [-step, 0], ArrowRight: [step, 0], ArrowUp: [0, -step], ArrowDown: [0, step] }[e.key];
    if (!d || !pos) return;
    e.preventDefault();
    const next = clamp({ x: pos.x + d[0], y: pos.y + d[1] });
    setPos(next);
    try {
      localStorage.setItem(POS_KEY, JSON.stringify(next));
    } catch {}
  }

  return (
    <div
      ref={box}
      role="dialog"
      aria-label={title}
      style={{ left: pos?.x ?? -9999, top: pos?.y ?? -9999, width: W }}
      className="fixed z-[80] overflow-hidden rounded-2xl border border-line bg-white shadow-[0_24px_60px_-12px_rgba(16,24,40,0.35)]"
    >
      <div
        onPointerDown={down}
        onPointerMove={move}
        onPointerUp={up}
        onKeyDown={nudge}
        tabIndex={0}
        aria-label="Move the phone window (drag, or use the arrow keys)"
        className={`flex h-10 cursor-grab touch-none select-none items-center gap-2 px-3 active:cursor-grabbing ${dark ? "bg-navy text-white" : "border-b border-line bg-[#fbfbfc] text-navy"}`}
      >
        <span aria-hidden className={`grid grid-cols-2 gap-[3px] ${dark ? "opacity-50" : "opacity-40"}`}>
          {[0, 1, 2, 3, 4, 5].map((i) => (
            <i key={i} className="h-[3px] w-[3px] rounded-full bg-current" />
          ))}
        </span>
        <span className="text-[12.5px] font-semibold">{title}</span>
        {onClose && (
          <button type="button" onClick={onClose} aria-label="Close" className={`ml-auto grid h-7 w-7 place-items-center rounded-lg ${dark ? "hover:bg-white/10" : "hover:bg-[#eceef1]"}`}>
            <Icon name="x" size={15} />
          </button>
        )}
      </div>
      {children}
    </div>
  );
}

/* ---------------------------------------------------------------- keypad */

const KEYS: [string, string][] = [
  ["1", ""],
  ["2", "ABC"],
  ["3", "DEF"],
  ["4", "GHI"],
  ["5", "JKL"],
  ["6", "MNO"],
  ["7", "PQRS"],
  ["8", "TUV"],
  ["9", "WXYZ"],
  ["*", ""],
  ["0", "+"],
  ["#", ""],
];

function PadBody({ prefill, lines, onCall }: { prefill: Prefill; lines: PhoneLine[]; onCall: Ctx["call"] }) {
  const [to, setTo] = useState(prefill.to ?? "");
  const [line, setLine] = useState(lines.find((l) => !l.practice)?.id ?? lines[0]?.id ?? "");
  const chosen = lines.find((l) => l.id === line);
  const [record, setRecord] = useState(chosen?.record ?? true);
  const [error, setError] = useState<string | null>(null);
  const [pending, setPending] = useState(false);

  if (lines.length === 0) {
    return (
      <div className="flex flex-col items-center gap-2 p-5 text-center">
        <span className="tile h-11 w-11 rounded-xl">
          <Icon name="phone" size={19} />
        </span>
        <b className="text-[14.5px]">Get your first number</b>
        <p className="text-[12.5px] text-muted">Pick a number for your business, then call from anywhere in Scalency.</p>
        <a href="/phone/numbers" className="btn-primary mt-1 inline-flex h-9 items-center rounded-[10px] px-3.5 text-[13px] font-semibold">
          Get a number
        </a>
      </div>
    );
  }

  async function go() {
    setError(null);
    setPending(true);
    const same = to === (prefill.to ?? "");
    const err = await onCall(to, { lineId: line, contactId: same ? prefill.contactId : null, name: same ? prefill.name : null, record });
    setPending(false);
    if (err) setError(err);
  }

  return (
    <div className="flex flex-col gap-2.5 p-3.5">
      {prefill.name && to === prefill.to && <p className="-mb-1 text-[12.5px] text-muted">Calling {prefill.name}</p>}
      <input
        value={to}
        onChange={(e) => setTo(e.target.value.replace(/[^0-9+*# ]/g, ""))}
        onKeyDown={(e) => e.key === "Enter" && go()}
        placeholder="+44 7700 900123"
        inputMode="tel"
        aria-label="Number to call"
        autoFocus
        className="h-12 rounded-xl border border-line bg-surface px-3 text-center font-mono text-[19px] tracking-wide outline-none focus:border-line-strong"
      />
      <div className="grid grid-cols-3 gap-1.5">
        {KEYS.map(([k, sub]) => (
          <button key={k} type="button" onClick={() => setTo((v) => (k === "0" && v === "" ? "+" : v + k))} className="flex h-11 flex-col items-center justify-center rounded-xl bg-surface hover:bg-[#eceef1]">
            <span className="text-[16px] font-semibold leading-none">{k}</span>
            <span className="mt-0.5 h-2.5 text-[8.5px] font-semibold tracking-[0.12em] text-faint">{sub}</span>
          </button>
        ))}
      </div>
      <select value={line} onChange={(e) => { setLine(e.target.value); setRecord(lines.find((l) => l.id === e.target.value)?.record ?? true); }} aria-label="Call from" className="field h-9 w-full text-[12.5px]">
        {lines.map((l) => (
          <option key={l.id} value={l.id}>
            From {l.label ? `${l.label} · ` : ""}
            {l.number}
            {l.practice ? " (practice)" : ""}
          </option>
        ))}
      </select>
      <label className="flex items-center justify-between rounded-xl border border-line px-3 py-2 text-[13px]">
        <span className="flex items-center gap-2">
          <span className={`h-2 w-2 rounded-full ${record ? "bg-[#e5484d]" : "bg-line-strong"}`} />
          Record this call
        </span>
        <input type="checkbox" checked={record} onChange={(e) => setRecord(e.target.checked)} className="h-4 w-4 accent-[var(--color-brand)]" />
      </label>
      {error && <p className="rounded-lg bg-bad-bg px-3 py-2 text-[12px] text-bad">{error}</p>}
      <div className="flex gap-2">
        <button type="button" onClick={() => setTo((v) => v.slice(0, -1))} aria-label="Delete last digit" className="btn-ghost grid h-11 w-11 place-items-center rounded-xl">
          <Icon name="undo" size={16} />
        </button>
        <button
          type="button"
          onClick={go}
          disabled={pending || to.replace(/\D/g, "").length < 7}
          className="flex h-11 flex-1 items-center justify-center gap-2 rounded-xl bg-[#18C29C] text-[14px] font-semibold text-white hover:brightness-105 disabled:opacity-50"
        >
          <Icon name="phone" size={17} />
          {pending ? "Starting…" : "Call"}
        </button>
      </div>
    </div>
  );
}

/* ---------------------------------------------------------------- incoming and live call */

function IncomingBody({ from, onAnswer, onDecline }: { from: string; onAnswer: () => void; onDecline: () => void }) {
  return (
    <div className="bg-navy text-white">
      <div className="flex items-center gap-3 px-4 pb-3 pt-2">
        <span className="grid h-11 w-11 animate-pulse place-items-center rounded-full bg-turquoise/25 text-turquoise">
          <Icon name="phone" size={20} />
        </span>
        <p className="truncate text-[17px] font-semibold">{from}</p>
      </div>
      <div className="grid grid-cols-2 gap-2 px-4 pb-4">
        <button type="button" onClick={onDecline} className="h-10 rounded-xl bg-white/10 text-[13.5px] font-semibold hover:bg-white/20">
          Decline
        </button>
        <button type="button" onClick={onAnswer} className="h-10 rounded-xl bg-[#18C29C] text-[13.5px] font-semibold hover:brightness-110">
          Answer
        </button>
      </div>
    </div>
  );
}

function clock(s: number) {
  return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, "0")}`;
}

const OUTCOMES: [string, string][] = [
  ["", "Choose an outcome"],
  ["booked", "Booked a call"],
  ["interested", "Interested"],
  ["call_back", "Call back later"],
  ["not_interested", "Not interested"],
  ["voicemail", "Left a voicemail"],
  ["wrong_number", "Wrong number"],
  ["other", "Other"],
];

function CallBody({ a, onHangUp, onMute, onRecord, onDigit, onClose }: { a: Active; onHangUp: () => void; onMute: () => void; onRecord: () => void; onDigit: (d: string) => void; onClose: () => void }) {
  const [pad, setPad] = useState(false);
  const [outcome, setOutcome] = useState("");
  const [notes, setNotes] = useState("");
  const [saving, setSaving] = useState(false);
  const [msg, setMsg] = useState<string | null>(null);
  const label = a.phase === "connecting" ? "Connecting…" : a.phase === "ringing" ? "Ringing…" : a.phase === "active" ? clock(a.seconds) : a.error ? "Couldn't connect" : "Call ended";

  async function save() {
    if (!a.id) return onClose();
    setSaving(true);
    const r = await saveCallOutcome(a.id, { outcome, notes });
    setSaving(false);
    if (r.error) setMsg(r.error);
    else onClose();
  }

  return (
    <>
      <div className="bg-[linear-gradient(160deg,var(--color-navy),color-mix(in_srgb,var(--color-navy)_70%,var(--color-brand)))] px-4 pb-4 pt-1 text-white">
        <div className="flex items-center gap-2 text-[11px] font-semibold uppercase tracking-wider text-white/70">
          <span className={`h-2 w-2 rounded-full ${a.phase === "active" ? "bg-[#18C29C]" : a.phase === "ended" ? "bg-white/40" : "animate-pulse bg-turquoise"}`} />
          {a.inbound ? "Incoming" : "Outgoing"}
          {a.recording && a.phase !== "ended" && (
            <span className="ml-auto inline-flex items-center gap-1 rounded-full bg-[#e5484d]/90 px-2 py-0.5 normal-case tracking-normal text-white">
              <span className="h-1.5 w-1.5 animate-pulse rounded-full bg-white" /> Recording
            </span>
          )}
          {a.practice && <span className={`${a.recording && a.phase !== "ended" ? "" : "ml-auto"} rounded-full bg-white/15 px-2 py-0.5 normal-case tracking-normal`}>Practice</span>}
        </div>
        <p className="mt-2 truncate text-[18px] font-semibold">{a.name ?? a.to}</p>
        {a.name && <p className="text-[12.5px] text-white/70">{a.to}</p>}
        <p className="mt-1 font-mono text-[15px]">{label}</p>
        {a.testCall && a.phase !== "ended" && <p className="mt-1 text-[11.5px] text-white/70">Test mode: ringing your test phone, not the lead.</p>}
      </div>

      {a.phase !== "ended" ? (
        <div className="p-3.5">
          {pad && (
            <div className="mb-2.5 grid grid-cols-3 gap-1.5">
              {["1", "2", "3", "4", "5", "6", "7", "8", "9", "*", "0", "#"].map((d) => (
                <button key={d} type="button" onClick={() => onDigit(d)} className="h-9 rounded-lg bg-surface text-[14px] font-semibold hover:bg-[#eceef1]">
                  {d}
                </button>
              ))}
            </div>
          )}
          <div className="grid grid-cols-4 gap-1.5">
            <button type="button" onClick={onMute} aria-pressed={a.muted} className={`flex h-12 flex-col items-center justify-center gap-0.5 rounded-xl text-[10.5px] font-semibold ${a.muted ? "bg-navy text-white" : "bg-surface text-ink hover:bg-[#eceef1]"}`}>
              <Icon name="mic" size={16} />
              {a.muted ? "Unmute" : "Mute"}
            </button>
            <button
              type="button"
              onClick={onRecord}
              disabled={!a.id}
              aria-pressed={a.recording}
              title={a.recording ? "Stop recording" : "Record this call"}
              className={`flex h-12 flex-col items-center justify-center gap-0.5 rounded-xl text-[10.5px] font-semibold disabled:opacity-50 ${a.recording ? "bg-[#fdecec] text-[#c4262e]" : "bg-surface text-ink hover:bg-[#eceef1]"}`}
            >
              <span className={`h-3.5 w-3.5 rounded-full border-2 ${a.recording ? "border-[#c4262e] bg-[#e5484d]" : "border-current"}`} />
              {a.recording ? "Stop rec" : "Record"}
            </button>
            <button type="button" onClick={() => setPad(!pad)} aria-pressed={pad} className="flex h-12 flex-col items-center justify-center gap-0.5 rounded-xl bg-surface text-[10.5px] font-semibold text-ink hover:bg-[#eceef1]">
              <Icon name="hash" size={16} />
              Keypad
            </button>
            <button type="button" onClick={onHangUp} className="flex h-12 flex-col items-center justify-center gap-0.5 rounded-xl bg-[#E5484D] text-[10.5px] font-semibold text-white hover:brightness-110">
              <Icon name="phone" size={16} />
              End
            </button>
          </div>
        </div>
      ) : (
        <div className="flex flex-col gap-2.5 p-3.5">
          {a.error && <p className="rounded-lg bg-bad-bg px-3 py-2 text-[12.5px] text-bad">{a.error}</p>}
          {a.id && (
            <>
              <label className="text-[12.5px] font-semibold text-muted">
                How did it go?
                <select value={outcome} onChange={(e) => setOutcome(e.target.value)} className="field mt-1 w-full">
                  {OUTCOMES.map(([v, l]) => (
                    <option key={v} value={v}>
                      {l}
                    </option>
                  ))}
                </select>
              </label>
              <label className="text-[12.5px] font-semibold text-muted">
                Notes
                <textarea value={notes} onChange={(e) => setNotes(e.target.value)} rows={3} maxLength={4000} placeholder="What was said, next steps…" className="field mt-1 w-full resize-y" />
              </label>
            </>
          )}
          {msg && <p className="text-[12.5px] text-bad">{msg}</p>}
          <div className="flex justify-end gap-2">
            <button type="button" onClick={onClose} className="btn-ghost inline-flex h-9 items-center rounded-xl px-3 text-[13px] font-semibold">
              Close
            </button>
            {a.id && (
              <button type="button" disabled={saving} onClick={save} className="btn-primary inline-flex h-9 items-center rounded-xl px-3 text-[13px] font-semibold disabled:opacity-60">
                {saving ? "Saving…" : "Save"}
              </button>
            )}
          </div>
        </div>
      )}
    </>
  );
}
