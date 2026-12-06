"use client";

import Link from "next/link";
import { useState, useTransition } from "react";
import { ask } from "@/components/confirm";
import { Icon } from "@/components/icon";
import { notify } from "@/components/toast";
import { Pill, Tile } from "@/components/ui";
import { deleteSetters } from "./actions";

export type SetterRow = { id: string; short: string; name: string; status: "off" | "test" | "live"; where: string; leads: number; booked: number };

const STATUS = { off: { label: "Off", tone: "neutral" }, test: { label: "Test mode", tone: "amber" }, live: { label: "Live", tone: "green" } } as const;

/** The setters list, with ticks to delete several at once, or the bin on one row. */
export function SetterList({ rows, canEdit }: { rows: SetterRow[]; canEdit: boolean }) {
  const [picked, setPicked] = useState<Set<string>>(new Set());
  const [pending, start] = useTransition();
  const all = rows.length > 0 && picked.size === rows.length;

  function toggle(id: string) {
    setPicked((p) => {
      const n = new Set(p);
      if (n.has(id)) n.delete(id);
      else n.add(id);
      return n;
    });
  }

  async function remove(ids: string[]) {
    const live = rows.filter((r) => ids.includes(r.id) && r.status === "live").length;
    const ok = await ask({
      title: ids.length === 1 ? "Delete this AI setter?" : `Delete ${ids.length} AI setters?`,
      text: `Their conversation history goes too${live ? `, and ${live === 1 ? "one is" : `${live} are`} live and will stop straight away` : ""}. This can't be undone.`,
      confirm: "Delete",
      danger: true,
    });
    if (!ok) return;
    start(async () => {
      const r = await deleteSetters(ids);
      if (r.error) notify(r.error, "bad");
      else {
        notify(r.ok ?? "Deleted.");
        setPicked(new Set());
      }
    });
  }

  return (
    <div className="card overflow-hidden">
      {canEdit && (
        <div className="flex min-h-12 items-center gap-3 border-b border-line px-5 py-2">
          <label className="flex items-center gap-2 text-[13px] text-muted">
            <input type="checkbox" checked={all} onChange={() => setPicked(all ? new Set() : new Set(rows.map((r) => r.id)))} className="h-4 w-4 accent-[var(--color-brand)]" />
            {picked.size ? `${picked.size} selected` : "Select all"}
          </label>
          {picked.size > 0 && (
            <button type="button" disabled={pending} onClick={() => remove([...picked])} className="ml-auto inline-flex h-9 items-center gap-1.5 rounded-xl bg-bad-bg px-3 text-[13px] font-semibold text-bad hover:brightness-95 disabled:opacity-60">
              <Icon name="trash" size={14} /> {pending ? "Deleting…" : `Delete ${picked.size}`}
            </button>
          )}
        </div>
      )}
      <ul className="divide-y divide-line">
        {rows.map((a) => {
          const s = STATUS[a.status] ?? STATUS.off;
          return (
            <li key={a.id} className={`flex items-center gap-3 px-5 py-3.5 ${picked.has(a.id) ? "bg-tint" : "hover:bg-surface"}`}>
              {canEdit && <input type="checkbox" checked={picked.has(a.id)} onChange={() => toggle(a.id)} aria-label={`Select ${a.name}`} className="h-4 w-4 shrink-0 accent-[var(--color-brand)]" />}
              <Link href={`/agents/${a.short}`} className="flex min-w-0 flex-1 flex-wrap items-center gap-4">
                <Tile icon="spark" tone={a.status === "live" ? "green" : "grey"} size={40} />
                <div className="min-w-0 flex-[1_1_240px]">
                  <div className="truncate text-[15px] font-semibold">{a.name}</div>
                  <div className="truncate text-[12.5px] text-muted">{a.where}</div>
                </div>
                <div className="flex gap-5 text-[12px] text-muted">
                  <div>
                    <div className="text-[15px] font-semibold text-navy">{a.leads}</div>leads (30 days)
                  </div>
                  <div>
                    <div className="text-[15px] font-semibold text-navy">{a.booked}</div>booked
                  </div>
                </div>
                <Pill tone={s.tone}>{s.label}</Pill>
              </Link>
              {canEdit && (
                <button type="button" disabled={pending} onClick={() => remove([a.id])} aria-label={`Delete ${a.name}`} className="grid h-9 w-9 shrink-0 place-items-center rounded-lg text-faint hover:bg-bad-bg hover:text-bad">
                  <Icon name="trash" size={16} />
                </button>
              )}
            </li>
          );
        })}
      </ul>
    </div>
  );
}
