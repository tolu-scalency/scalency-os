"use client";

import Link from "next/link";
import { useState } from "react";
import { Icon } from "@/components/icon";
import { usePhone } from "@/components/phone/phone-provider";

const KEYS: [string, string][] = [
  ["1", ""], ["2", "ABC"], ["3", "DEF"], ["4", "GHI"], ["5", "JKL"], ["6", "MNO"], ["7", "PQRS"], ["8", "TUV"], ["9", "WXYZ"], ["*", ""], ["0", "+"], ["#", ""],
];

/** The dialler on the Calls page. Opened from a contact, it arrives with their number filled in. */
export function Dialler({ to: start, contactId, name, testMode }: { to: string; contactId: string | null; name: string | null; testMode: boolean }) {
  const { lines, call, busy, canCall } = usePhone();
  const [to, setTo] = useState(start);
  const [line, setLine] = useState(lines.find((l) => !l.practice)?.id ?? lines[0]?.id ?? "");
  const [error, setError] = useState<string | null>(null);
  const [pending, setPending] = useState(false);
  const chosen = lines.find((l) => l.id === line);
  const [record, setRecord] = useState(chosen?.record ?? true);

  async function go() {
    setError(null);
    setPending(true);
    const err = await call(to, { lineId: line, contactId: to === start ? contactId : null, name: to === start ? name : null, record });
    setPending(false);
    if (err) setError(err);
  }

  if (lines.length === 0) {
    return (
      <section className="card flex flex-col items-center gap-3 p-6 text-center">
        <span className="grid h-12 w-12 place-items-center rounded-2xl bg-chip text-brand">
          <Icon name="phone" size={22} />
        </span>
        <h2 className="text-[16px] font-semibold">Get your first number</h2>
        <p className="text-[13px] text-muted">Pick a number for your business, then call leads from here. Calls are recorded on the contact.</p>
        <Link href="/phone/numbers" className="btn-primary inline-flex h-10 items-center rounded-xl px-4 text-[13.5px] font-semibold">
          Get a number
        </Link>
      </section>
    );
  }

  return (
    <section className="card flex flex-col gap-3 p-5">
      <div className="flex items-center justify-between">
        <h2 className="text-[15px] font-semibold">Dialler</h2>
        {chosen?.practice && <span className="rounded-full bg-warn-bg px-2 py-0.5 text-[11px] font-semibold text-warn">Practice line</span>}
      </div>
      {name && to === start && <p className="-mt-1 text-[13px] text-muted">Calling {name}</p>}
      <label className="sr-only" htmlFor="dial-to">Number to call</label>
      <input
        id="dial-to"
        value={to}
        onChange={(e) => setTo(e.target.value.replace(/[^0-9+*# ]/g, ""))}
        onKeyDown={(e) => e.key === "Enter" && go()}
        placeholder="+44 7700 900123"
        inputMode="tel"
        className="h-14 rounded-xl border border-line bg-surface px-4 text-center font-mono text-[22px] tracking-wide outline-none focus:border-brand"
      />
      <div className="grid grid-cols-3 gap-2">
        {KEYS.map(([k, sub]) => (
          <button key={k} type="button" onClick={() => setTo((v) => (k === "0" && v === "" ? "+" : v + k))} className="flex h-14 flex-col items-center justify-center rounded-xl bg-surface hover:bg-chip">
            <span className="text-[19px] font-semibold leading-none">{k}</span>
            <span className="mt-0.5 h-3 text-[9.5px] font-semibold tracking-[0.12em] text-faint">{sub}</span>
          </button>
        ))}
      </div>
      <label className="text-[12.5px] font-semibold text-muted">
        Call from
        <select value={line} onChange={(e) => { setLine(e.target.value); setRecord(lines.find((l) => l.id === e.target.value)?.record ?? true); }} className="field mt-1 w-full">
          {lines.map((l) => (
            <option key={l.id} value={l.id}>
              {l.label ? `${l.label} · ` : ""}{l.number}{l.practice ? " (practice)" : ""}
            </option>
          ))}
        </select>
      </label>
      <label className="flex items-center justify-between rounded-xl border border-line px-3 py-2.5 text-[13px]">
        <span className="flex items-center gap-2">
          <span className={`h-2 w-2 rounded-full ${record ? "bg-[#e5484d]" : "bg-line-strong"}`} />
          Record this call
        </span>
        <input type="checkbox" checked={record} onChange={(e) => setRecord(e.target.checked)} className="h-4 w-4 accent-[var(--color-brand)]" />
      </label>
      {error && <p className="rounded-lg bg-bad-bg px-3 py-2 text-[12.5px] text-bad">{error}</p>}
      <div className="flex gap-2">
        <button type="button" onClick={() => setTo((v) => v.slice(0, -1))} aria-label="Delete last digit" className="btn-ghost grid h-12 w-12 place-items-center rounded-xl">
          <Icon name="undo" size={17} />
        </button>
        <button
          type="button"
          onClick={go}
          disabled={!canCall || busy || pending || to.replace(/\D/g, "").length < 7}
          className="flex h-12 flex-1 items-center justify-center gap-2 rounded-xl bg-[#18C29C] text-[14.5px] font-semibold text-white hover:brightness-105 disabled:opacity-50"
        >
          <Icon name="phone" size={18} />
          {pending ? "Starting…" : busy ? "On a call" : "Call"}
        </button>
      </div>
      {testMode && !chosen?.practice && <p className="text-[12px] text-muted">Test mode is on, so calls ring your test phone instead of the lead.</p>}
      {!canCall && <p className="text-[12px] text-muted">You don&apos;t have access to make calls.</p>}
    </section>
  );
}
