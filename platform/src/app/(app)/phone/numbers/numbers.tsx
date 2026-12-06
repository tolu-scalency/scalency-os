"use client";

import { useState, useTransition } from "react";
import { Icon } from "@/components/icon";
import type { FoundNumber, NumberType } from "@/lib/phone/telnyx";
import { buyNumber, findNumbers, releasePhoneNumber, saveNumber } from "../actions";

export type OwnedNumber = { id: string; number: string; label: string; country: string; type: string; sms: boolean; practice: boolean; status: string; monthly: number | null; currency: string; record: boolean; forwardTo: string; calls: number };

const TYPE_LABEL: Record<string, string> = { local: "Local", mobile: "Mobile", toll_free: "Freephone", national: "National" };

/** "+442079460123" as "+44 20 7946 0123" (UK), otherwise grouped in threes. */
export function pretty(n: string) {
  if (n.startsWith("+44")) {
    const r = n.slice(3);
    if (r.startsWith("7")) return `+44 ${r.slice(0, 4)} ${r.slice(4)}`;
    if (r.startsWith("20")) return `+44 20 ${r.slice(2, 6)} ${r.slice(6)}`;
    return `+44 ${r.slice(0, 3)} ${r.slice(3, 6)} ${r.slice(6)}`;
  }
  if (n.startsWith("+1")) return `+1 ${n.slice(2, 5)} ${n.slice(5, 8)} ${n.slice(8)}`;
  return n.replace(/(\+\d{2,3})(\d{3})(\d{3})(\d+)/, "$1 $2 $3 $4");
}

function price(v: number | null, cur: string) {
  if (v === null) return null;
  const sym = cur === "GBP" ? "£" : cur === "EUR" ? "€" : "$";
  return `${sym}${v.toFixed(2)}`;
}

export function NumberCard({ n, manage }: { n: OwnedNumber; manage: boolean }) {
  const [editing, setEditing] = useState(false);
  const [label, setLabel] = useState(n.label);
  const [record, setRecord] = useState(n.record);
  const [forward, setForward] = useState(n.forwardTo);
  const [msg, setMsg] = useState<{ error?: string; ok?: string } | null>(null);
  const [pending, start] = useTransition();

  return (
    <article className="card flex flex-col gap-3 p-4">
      <div className="flex items-start gap-3">
        <span className={`grid h-10 w-10 shrink-0 place-items-center rounded-xl ${n.practice ? "bg-warn-bg text-warn" : "bg-[linear-gradient(135deg,var(--color-brand-2),var(--color-brand))] text-white"}`}>
          <Icon name="phone" size={18} />
        </span>
        <div className="min-w-0 flex-1">
          <p className="font-mono text-[16px] font-semibold">{pretty(n.number)}</p>
          <p className="truncate text-[12.5px] text-muted">
            {n.label || "No label"} · {TYPE_LABEL[n.type] ?? n.type} · {n.country}
          </p>
        </div>
        {n.status === "pending" ? (
          <span className="rounded-full bg-warn-bg px-2 py-0.5 text-[11px] font-semibold text-warn">Waiting for approval</span>
        ) : n.practice ? (
          <span className="rounded-full bg-warn-bg px-2 py-0.5 text-[11px] font-semibold text-warn">Practice</span>
        ) : (
          <span className="rounded-full bg-ok-bg px-2 py-0.5 text-[11px] font-semibold text-ok">Live</span>
        )}
      </div>
      <div className="flex flex-wrap gap-1.5 text-[11.5px]">
        <span className="rounded-full bg-surface px-2 py-0.5 text-muted">Calls{n.sms ? " and texts" : ""}</span>
        <span className="rounded-full bg-surface px-2 py-0.5 text-muted">{n.record ? "Recording on" : "Recording off"}</span>
        {n.forwardTo && <span className="rounded-full bg-surface px-2 py-0.5 text-muted">Forwards to {pretty(n.forwardTo)}</span>}
        <span className="rounded-full bg-surface px-2 py-0.5 text-muted">{n.calls} calls</span>
        {price(n.monthly, n.currency) && <span className="rounded-full bg-surface px-2 py-0.5 text-muted">{price(n.monthly, n.currency)} a month</span>}
      </div>

      {manage && !editing && (
        <button type="button" onClick={() => setEditing(true)} className="btn-ghost inline-flex h-9 w-fit items-center gap-1.5 rounded-xl px-3 text-[13px] font-semibold">
          <Icon name="edit" size={14} /> Settings
        </button>
      )}
      {manage && editing && (
        <div className="flex flex-col gap-2.5 rounded-xl border border-line bg-surface/60 p-3">
          <label className="text-[12.5px] font-semibold text-muted">
            Label
            <input value={label} onChange={(e) => setLabel(e.target.value)} maxLength={60} placeholder="Main line" className="field mt-1 w-full" />
          </label>
          <label className="flex items-center gap-2 text-[13px]">
            <input type="checkbox" checked={record} onChange={(e) => setRecord(e.target.checked)} className="h-4 w-4 accent-[var(--color-brand)]" />
            Record calls (tell callers they may be recorded)
          </label>
          <label className="text-[12.5px] font-semibold text-muted">
            Forward incoming calls to a mobile (optional)
            <input value={forward} onChange={(e) => setForward(e.target.value)} placeholder="+44 7700 900123" inputMode="tel" className="field mt-1 w-full" />
            <span className="mt-1 block font-normal">Leave blank to ring Scalency in the browser.</span>
          </label>
          {msg?.error && <p className="text-[12.5px] text-bad">{msg.error}</p>}
          {msg?.ok && <p className="text-[12.5px] text-ok">{msg.ok}</p>}
          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              disabled={pending}
              onClick={() => start(async () => setMsg(await saveNumber(n.id, { label, record, forwardTo: forward })))}
              className="btn-primary inline-flex h-9 items-center rounded-xl px-3 text-[13px] font-semibold disabled:opacity-60"
            >
              Save
            </button>
            <button type="button" onClick={() => setEditing(false)} className="btn-ghost inline-flex h-9 items-center rounded-xl px-3 text-[13px] font-semibold">
              Close
            </button>
            <button
              type="button"
              disabled={pending}
              onClick={() => {
                if (window.confirm(`Release ${pretty(n.number)}? ${n.practice ? "" : "You'll lose this number and can't get it back."}`)) start(async () => setMsg(await releasePhoneNumber(n.id)));
              }}
              className="ml-auto text-[12.5px] font-semibold text-bad hover:underline"
            >
              Release number
            </button>
          </div>
        </div>
      )}
    </article>
  );
}

export function NumberSearch({ countries, practice }: { countries: { code: string; name: string; types: NumberType[] }[]; practice: boolean }) {
  const [country, setCountry] = useState("GB");
  const [type, setType] = useState<NumberType>("local");
  const [contains, setContains] = useState("");
  const [area, setArea] = useState("");
  const [label, setLabel] = useState("");
  const [found, setFound] = useState<FoundNumber[] | null>(null);
  const [isPractice, setIsPractice] = useState(practice);
  const [msg, setMsg] = useState<{ error?: string; ok?: string } | null>(null);
  const [pending, start] = useTransition();
  const types = countries.find((c) => c.code === country)?.types ?? ["local"];

  function search() {
    setMsg(null);
    start(async () => {
      const r = await findNumbers({ country, type, contains, area });
      if (r.error) setMsg({ error: r.error });
      setFound(r.numbers ?? []);
      setIsPractice(Boolean(r.practice));
    });
  }

  function buy(f: FoundNumber) {
    setMsg(null);
    start(async () => {
      const r = await buyNumber({ number: f.number, country, type: f.type, sms: f.sms, monthly: f.monthly, currency: f.currency, label, practice: isPractice });
      setMsg(r);
      if (r.ok) setFound(null);
    });
  }

  return (
    <section className="card flex flex-col gap-3 p-5">
      <div>
        <h2 className="text-[15px] font-semibold">Get a number</h2>
        <p className="text-[12.5px] text-muted">Pick where your customers are and the kind of number you want.</p>
      </div>
      <div className="grid grid-cols-2 gap-2">
        <label className="text-[12.5px] font-semibold text-muted">
          Country
          <select
            value={country}
            onChange={(e) => {
              const c = e.target.value;
              setCountry(c);
              const t = countries.find((x) => x.code === c)?.types ?? ["local"];
              if (!t.includes(type)) setType(t[0]);
              setFound(null);
            }}
            className="field mt-1 w-full"
          >
            {countries.map((c) => (
              <option key={c.code} value={c.code}>
                {c.name}
              </option>
            ))}
          </select>
        </label>
        <label className="text-[12.5px] font-semibold text-muted">
          Kind
          <select value={type} onChange={(e) => { setType(e.target.value as NumberType); setFound(null); }} className="field mt-1 w-full">
            {types.map((t) => (
              <option key={t} value={t}>
                {TYPE_LABEL[t]}
              </option>
            ))}
          </select>
        </label>
        <label className="text-[12.5px] font-semibold text-muted">
          Town or city (optional)
          <input value={area} onChange={(e) => setArea(e.target.value)} placeholder="Manchester" className="field mt-1 w-full" />
        </label>
        <label className="text-[12.5px] font-semibold text-muted">
          Contains digits (optional)
          <input value={contains} onChange={(e) => setContains(e.target.value.replace(/\D/g, ""))} placeholder="123" inputMode="numeric" className="field mt-1 w-full" />
        </label>
      </div>
      <button type="button" onClick={search} disabled={pending} className="btn-primary inline-flex h-10 items-center justify-center gap-2 rounded-xl px-4 text-[13.5px] font-semibold disabled:opacity-60">
        <Icon name="search" size={15} /> {pending && !found ? "Searching…" : "Find numbers"}
      </button>

      {msg?.error && <p className="rounded-lg bg-bad-bg px-3 py-2 text-[12.5px] text-bad">{msg.error}</p>}
      {msg?.ok && <p className="rounded-lg bg-ok-bg px-3 py-2 text-[12.5px] text-ok">{msg.ok}</p>}

      {found && (
        <div className="flex flex-col gap-2">
          {isPractice && <p className="text-[12px] text-warn">Practice numbers: they can&apos;t ring anyone and are free.</p>}
          <label className="text-[12.5px] font-semibold text-muted">
            Label for the number (optional)
            <input value={label} onChange={(e) => setLabel(e.target.value)} maxLength={60} placeholder="Main line, Sales, Ads…" className="field mt-1 w-full" />
          </label>
          {found.length === 0 ? (
            <p className="text-[13px] text-muted">Nothing matched. Try another town or fewer digits.</p>
          ) : (
            <ul className="flex max-h-[420px] flex-col divide-y divide-line overflow-y-auto rounded-xl border border-line">
              {found.map((f) => (
                <li key={f.number} className="flex items-center gap-3 px-3 py-2.5">
                  <div className="min-w-0 flex-1">
                    <p className="font-mono text-[14.5px] font-semibold">{pretty(f.number)}</p>
                    <p className="text-[11.5px] text-muted">
                      {[f.area, f.sms ? "Calls and texts" : "Calls only", price(f.monthly, f.currency) ? `${price(f.monthly, f.currency)} a month` : isPractice ? "Free" : null].filter(Boolean).join(" · ")}
                    </p>
                  </div>
                  <button type="button" disabled={pending} onClick={() => buy(f)} className="btn-primary inline-flex h-8 items-center rounded-lg px-3 text-[12.5px] font-semibold disabled:opacity-60">
                    {isPractice ? "Add" : "Buy"}
                  </button>
                </li>
              ))}
            </ul>
          )}
        </div>
      )}
    </section>
  );
}
