"use client";

import Link from "next/link";
import { useEffect, useRef, useState } from "react";
import { Icon } from "@/components/icon";
import { usePhone } from "@/components/phone/phone-provider";

export type DialContact = { id: string; name: string; phone: string; source: string | null; calledToday: boolean };

/**
 * Calls a list in order. Press Start and the first call goes out; when a call ends, the floating
 * dialler asks for the outcome, and the next call starts when you press Next (or by itself after a
 * few seconds, if auto-dial is on).
 */
export function PowerDialer({ listName, contacts }: { listName: string; contacts: DialContact[] }) {
  const { call, busy, status } = usePhone();
  const [i, setI] = useState(0);
  const [running, setRunning] = useState(false);
  const [auto, setAuto] = useState(false);
  const [countdown, setCountdown] = useState<number | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [done, setDone] = useState<Set<string>>(new Set());
  const wasBusy = useRef(false);
  const current = contacts[i];

  async function dial(n: number) {
    const c = contacts[n];
    if (!c) return;
    setError(null);
    setCountdown(null);
    const err = await call(c.phone, { contactId: c.id, name: c.name });
    if (err) setError(err);
    else setDone((d) => new Set(d).add(c.id));
  }

  // A call just ended: move to the next person, and count down if auto-dial is on.
  useEffect(() => {
    if (wasBusy.current && !busy && running) {
      // eslint-disable-next-line react-hooks/set-state-in-effect
      setI((n) => Math.min(n + 1, contacts.length));
      // eslint-disable-next-line react-hooks/set-state-in-effect
      if (auto) setCountdown(8);
    }
    wasBusy.current = busy;
  }, [busy, running, auto, contacts.length]);

  useEffect(() => {
    if (countdown === null || !running) return;
    if (countdown <= 0) {
      // eslint-disable-next-line react-hooks/set-state-in-effect
      setCountdown(null);
      dial(i);
      return;
    }
    const t = setTimeout(() => setCountdown((c) => (c === null ? null : c - 1)), 1000);
    return () => clearTimeout(t);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [countdown, running]);

  if (!contacts.length) return <p className="card p-6 text-center text-[13.5px] text-muted">Nobody to call in this list. Contacts need a phone number to show here.</p>;
  const finished = i >= contacts.length;

  return (
    <div className="grid items-start gap-5 lg:grid-cols-[minmax(0,1fr)_340px]">
      <section className="card overflow-hidden">
        <div className="flex items-center justify-between border-b border-line px-4 py-3">
          <div>
            <h2 className="text-[14px] font-semibold">{listName}</h2>
            <p className="text-[12.5px] text-muted">{contacts.length} to call · {done.size} called this session</p>
          </div>
        </div>
        <ol className="quiet-scroll max-h-[520px] divide-y divide-line overflow-y-auto">
          {contacts.map((c, n) => (
            <li key={c.id} className={`flex items-center gap-3 px-4 py-2.5 ${n === i && !finished ? "bg-chip" : ""}`}>
              <span className="w-6 text-right text-[12px] tabular-nums text-faint">{n + 1}</span>
              <span className="min-w-0 flex-1">
                <Link href={`/contacts/${c.id}`} className="block truncate text-[13.5px] font-medium hover:text-brand">{c.name}</Link>
                <span className="block truncate text-[12px] text-muted">{c.phone}{c.source ? ` · ${c.source}` : ""}</span>
              </span>
              {done.has(c.id) ? <span className="text-[11.5px] font-medium text-ok">Called</span> : c.calledToday ? <span className="text-[11.5px] text-faint">Called today</span> : null}
              <button type="button" disabled={busy} onClick={() => { setRunning(true); setI(n); dial(n); }} aria-label={`Call ${c.name}`} className="grid h-8 w-8 place-items-center rounded-lg text-muted hover:bg-white hover:text-brand disabled:opacity-40">
                <Icon name="phone" size={15} />
              </button>
            </li>
          ))}
        </ol>
      </section>

      <aside className="card flex flex-col gap-4 p-5 lg:sticky lg:top-[calc(var(--chrome-h,56px)+16px)]">
        {finished ? (
          <div className="text-center">
            <Icon name="checkCircle" size={22} className="mx-auto text-ok" />
            <p className="mt-2 text-[14px] font-semibold">That&apos;s the whole list</p>
            <button type="button" onClick={() => { setI(0); setRunning(false); }} className="mt-3 text-[13px] font-medium text-brand hover:underline">Start again from the top</button>
          </div>
        ) : (
          <>
            <div>
              <p className="text-[12px] text-faint">{busy ? "On a call with" : running ? "Next up" : "First up"}</p>
              <p className="mt-0.5 text-[18px] font-semibold tracking-[-0.015em]">{current.name}</p>
              <p className="text-[13px] text-muted">{current.phone}</p>
            </div>
            {countdown !== null && <p className="rounded-lg bg-surface px-3 py-2 text-[13px]">Calling in {countdown}s… <button type="button" onClick={() => setCountdown(null)} className="font-medium text-brand hover:underline">Wait</button></p>}
            {error && <p className="rounded-lg bg-bad-bg px-3 py-2 text-[12.5px] text-bad">{error}</p>}
            <div className="flex gap-2">
              <button type="button" disabled={busy} onClick={() => { setRunning(true); dial(i); }} className="btn-primary inline-flex h-10 flex-1 items-center justify-center gap-2 rounded-lg text-[13.5px] font-medium disabled:opacity-50">
                <Icon name="phone" size={15} /> {running ? "Call" : "Start calling"}
              </button>
              <button type="button" disabled={busy} onClick={() => { setCountdown(null); setI((n) => n + 1); }} className="btn-ghost inline-flex h-10 items-center rounded-lg px-3 text-[13px] font-medium disabled:opacity-50">Skip</button>
            </div>
            <label className="flex items-center gap-2 text-[13px]">
              <input type="checkbox" checked={auto} onChange={(e) => setAuto(e.target.checked)} className="h-4 w-4" />
              Call the next person automatically (after 8 seconds)
            </label>
            {status === "error" && <p className="text-[12px] text-bad">The phone line couldn&apos;t connect. Check Phone, Numbers.</p>}
            <p className="text-[12px] text-muted">After each call, pick the outcome in the dialler window. It&apos;s saved on the contact, with the recording and transcript.</p>
          </>
        )}
      </aside>
    </div>
  );
}
