"use client";

import { createContext, useCallback, useContext, useEffect, useRef, useState } from "react";
import type { Call, TelnyxRTC as RTC } from "@telnyx/webrtc";
import { endPracticeCall, phoneToken, saveCallOutcome, startCall } from "@/app/(app)/phone/actions";
import { Icon } from "@/components/icon";

// The browser phone. One connection per tab, shared by the dialler, the contact page's Call
// button and incoming calls. Practice numbers (or no phone line yet) pretend to call, so the
// whole flow can be tried before anything is switched on.

export type PhoneLine = { id: string; number: string; label: string; practice: boolean };
type Phase = "connecting" | "ringing" | "active" | "ended";
type Active = { id: string | null; to: string; name: string | null; phase: Phase; startedAt: number | null; seconds: number; muted: boolean; practice: boolean; testCall: boolean; inbound: boolean; error: string | null };
type Incoming = { from: string; call: Call };

type Ctx = {
  canCall: boolean;
  lines: PhoneLine[];
  status: "off" | "connecting" | "ready" | "error";
  busy: boolean;
  call: (to: string, opts?: { lineId?: string; contactId?: string | null; name?: string | null }) => Promise<string | null>;
};

const PhoneCtx = createContext<Ctx>({ canCall: false, lines: [], status: "off", busy: false, call: async () => "The phone isn't available." });

export function usePhone() {
  return useContext(PhoneCtx);
}

export function PhoneProvider({ canCall, live, lines, children }: { canCall: boolean; live: boolean; lines: PhoneLine[]; children: React.ReactNode }) {
  const [status, setStatus] = useState<Ctx["status"]>("off");
  const [active, setActive] = useState<Active | null>(null);
  const [incoming, setIncoming] = useState<Incoming | null>(null);
  const client = useRef<RTC | null>(null);
  const current = useRef<Call | null>(null);
  const callId = useRef<string | null>(null);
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
        setActive((a) => (a && a.phase !== "ended" ? { ...a, phase: "ended" } : a));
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
      if (!line) return "Get a phone number first (Phone, Numbers).";
      const r = await startCall({ to, numberId: line.id, contactId: opts.contactId ?? null });
      if (r.error || !r.id) return r.error ?? "We couldn't start the call.";
      callId.current = r.id;
      const base: Active = { id: r.id, to, name: opts.name ?? null, phase: "connecting", startedAt: null, seconds: 0, muted: false, practice: r.mode === "practice", testCall: Boolean(r.testCall), inbound: false, error: null };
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
        setActive({ ...base, phase: "ended", error: (e as Error).message });
      }
      return null;
    },
    [active, canCall, connect, lines],
  );

  function hangUp() {
    if (practiceTimer.current) clearTimeout(practiceTimer.current);
    if (current.current) current.current.hangup();
    else if (active?.practice && active.id) endPracticeCall(active.id, active.seconds).catch(() => {});
    setActive((a) => (a ? { ...a, phase: "ended" } : a));
  }

  function toggleMute() {
    if (!active) return;
    if (current.current) {
      if (active.muted) current.current.unmuteAudio();
      else current.current.muteAudio();
    }
    setActive({ ...active, muted: !active.muted });
  }

  function answer() {
    if (!incoming) return;
    current.current = incoming.call;
    setActive({ id: null, to: incoming.from, name: null, phase: "active", startedAt: Date.now(), seconds: 0, muted: false, practice: false, testCall: false, inbound: true, error: null });
    incoming.call.answer();
    setIncoming(null);
  }

  function decline() {
    incoming?.call.hangup();
    setIncoming(null);
  }

  return (
    <PhoneCtx.Provider value={{ canCall, lines, status, busy: Boolean(active && active.phase !== "ended"), call }}>
      {children}
      <audio id="scalency-phone-audio" autoPlay className="hidden" />
      {incoming && <IncomingCard from={incoming.from} onAnswer={answer} onDecline={decline} />}
      {active && <CallCard a={active} onHangUp={hangUp} onMute={toggleMute} onDigit={(d) => current.current?.dtmf(d)} onClose={() => setActive(null)} />}
    </PhoneCtx.Provider>
  );
}

function clock(s: number) {
  return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, "0")}`;
}

function IncomingCard({ from, onAnswer, onDecline }: { from: string; onAnswer: () => void; onDecline: () => void }) {
  return (
    <div role="alertdialog" aria-label="Incoming call" className="fixed bottom-5 right-5 z-[80] w-[320px] overflow-hidden rounded-2xl bg-[var(--color-navy)] text-white shadow-[0_20px_50px_rgba(11,36,71,.35)]">
      <div className="flex items-center gap-3 p-4">
        <span className="grid h-11 w-11 animate-pulse place-items-center rounded-full bg-turquoise/25 text-turquoise">
          <Icon name="phone" size={20} />
        </span>
        <div className="min-w-0">
          <p className="text-[12px] text-white/70">Incoming call</p>
          <p className="truncate text-[17px] font-semibold">{from}</p>
        </div>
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

function CallCard({ a, onHangUp, onMute, onDigit, onClose }: { a: Active; onHangUp: () => void; onMute: () => void; onDigit: (d: string) => void; onClose: () => void }) {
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
    <div role="dialog" aria-label="Phone call" className="fixed bottom-5 right-5 z-[80] w-[320px] overflow-hidden rounded-2xl border border-line bg-white shadow-[0_20px_50px_rgba(11,36,71,.22)]">
      <div className="bg-[linear-gradient(120deg,var(--color-navy),var(--color-brand))] p-4 text-white">
        <div className="flex items-center gap-2 text-[11.5px] font-semibold uppercase tracking-wider text-white/70">
          <span className={`h-2 w-2 rounded-full ${a.phase === "active" ? "bg-[#18C29C]" : a.phase === "ended" ? "bg-white/40" : "animate-pulse bg-turquoise"}`} />
          {a.inbound ? "Incoming" : "Outgoing"}
          {a.practice && <span className="ml-auto rounded-full bg-white/15 px-2 py-0.5 normal-case tracking-normal">Practice</span>}
          {a.testCall && <span className="ml-auto rounded-full bg-white/15 px-2 py-0.5 normal-case tracking-normal">Test mode</span>}
        </div>
        <p className="mt-2 truncate text-[18px] font-semibold">{a.name ?? a.to}</p>
        {a.name && <p className="text-[12.5px] text-white/70">{a.to}</p>}
        <p className="mt-1 font-mono text-[15px]">{label}</p>
        {a.testCall && a.phase !== "ended" && <p className="mt-1 text-[11.5px] text-white/70">Ringing your test phone, not the lead.</p>}
      </div>

      {a.phase !== "ended" ? (
        <div className="p-4">
          {pad && (
            <div className="mb-3 grid grid-cols-3 gap-1.5">
              {["1", "2", "3", "4", "5", "6", "7", "8", "9", "*", "0", "#"].map((d) => (
                <button key={d} type="button" onClick={() => onDigit(d)} className="h-10 rounded-lg bg-surface text-[15px] font-semibold hover:bg-chip">
                  {d}
                </button>
              ))}
            </div>
          )}
          <div className="grid grid-cols-3 gap-2">
            <button type="button" onClick={onMute} aria-pressed={a.muted} className={`flex h-12 flex-col items-center justify-center rounded-xl text-[11px] font-semibold ${a.muted ? "bg-brand text-white" : "bg-surface text-ink hover:bg-chip"}`}>
              <Icon name="mic" size={17} />
              {a.muted ? "Unmute" : "Mute"}
            </button>
            <button type="button" onClick={() => setPad(!pad)} aria-pressed={pad} className="flex h-12 flex-col items-center justify-center rounded-xl bg-surface text-[11px] font-semibold text-ink hover:bg-chip">
              <Icon name="hash" size={17} />
              Keypad
            </button>
            <button type="button" onClick={onHangUp} className="flex h-12 flex-col items-center justify-center rounded-xl bg-[#E5484D] text-[11px] font-semibold text-white hover:brightness-110">
              <Icon name="phone" size={17} />
              Hang up
            </button>
          </div>
        </div>
      ) : (
        <div className="flex flex-col gap-2.5 p-4">
          {a.error && <p className="rounded-lg bg-[#fff1f1] px-3 py-2 text-[12.5px] text-bad">{a.error}</p>}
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
    </div>
  );
}
