"use client";

import { useState } from "react";
import { Icon } from "@/components/icon";

// Edits a list of rows (invoice lines, links, checklist steps, email steps) and puts it in a hidden
// field as JSON, so a normal server-action form can save it.

export type Column = { key: string; label: string; type?: "text" | "number" | "money" | "textarea" | "select"; options?: { value: string; label: string }[]; placeholder?: string; width?: string };

export function RowsEditor({ name, columns, initial, addLabel = "Add a line", max = 50, blank }: { name: string; columns: Column[]; initial: Record<string, unknown>[]; addLabel?: string; max?: number; blank?: Record<string, unknown> }) {
  const empty = blank ?? Object.fromEntries(columns.map((c) => [c.key, c.type === "number" ? 1 : c.type === "select" ? (c.options?.[0]?.value ?? "") : ""]));
  const [rows, setRows] = useState<Record<string, unknown>[]>(initial.length ? initial : [empty]);
  const set = (i: number, k: string, v: unknown) => setRows((r) => r.map((row, j) => (j === i ? { ...row, [k]: v } : row)));
  const stacked = columns.some((c) => c.type === "textarea");

  return (
    <div className="flex flex-col gap-2">
      <input type="hidden" name={name} value={JSON.stringify(rows)} />
      {rows.map((row, i) => (
        <div key={i} className={`flex gap-2 rounded-xl border border-line bg-white p-2 ${stacked ? "flex-col" : "flex-wrap items-center"}`}>
          {columns.map((c) => {
            const v = row[c.key];
            const common = { "aria-label": c.label, placeholder: c.placeholder ?? c.label, className: "field" };
            return (
              <div key={c.key} className={stacked ? "w-full" : c.width ?? "min-w-[120px] flex-1"}>
                {stacked && <div className="mb-1 text-[12px] font-medium text-muted">{c.label}</div>}
                {c.type === "textarea" ? (
                  <textarea {...common} rows={5} value={String(v ?? "")} onChange={(e) => set(i, c.key, e.target.value)} />
                ) : c.type === "select" ? (
                  <select {...common} value={String(v ?? "")} onChange={(e) => set(i, c.key, e.target.value)}>
                    {c.options?.map((o) => (
                      <option key={o.value} value={o.value}>
                        {o.label}
                      </option>
                    ))}
                  </select>
                ) : (
                  <input
                    {...common}
                    inputMode={c.type === "number" || c.type === "money" ? "decimal" : undefined}
                    value={c.type === "money" && typeof v === "number" ? (v / 100).toFixed(2) : String(v ?? "")}
                    onChange={(e) => set(i, c.key, c.type === "number" ? Number(e.target.value) || 0 : e.target.value)}
                  />
                )}
              </div>
            );
          })}
          <div className={`flex gap-1 ${stacked ? "justify-end" : ""}`}>
            <button type="button" aria-label="Move up" disabled={i === 0} onClick={() => setRows((r) => { const n = [...r]; [n[i - 1], n[i]] = [n[i], n[i - 1]]; return n; })} className="inline-flex h-8 w-8 items-center justify-center rounded-lg text-muted hover:bg-surface hover:text-navy disabled:opacity-30">
              <Icon name="arrowUp" size={15} />
            </button>
            <button type="button" aria-label="Remove" onClick={() => setRows((r) => r.filter((_, j) => j !== i))} className="inline-flex h-8 w-8 items-center justify-center rounded-lg text-muted hover:bg-bad-bg hover:text-bad">
              <Icon name="trash" size={15} />
            </button>
          </div>
        </div>
      ))}
      {rows.length < max && (
        <button type="button" onClick={() => setRows((r) => [...r, { ...empty }])} className="inline-flex w-fit items-center gap-1.5 rounded-lg px-2 py-1.5 text-[13px] font-medium text-brand hover:bg-surface">
          <Icon name="plus" size={15} />
          {addLabel}
        </button>
      )}
    </div>
  );
}

/** A link with a copy button. */
export function CopyLink({ url, label = "Copy link" }: { url: string; label?: string }) {
  const [done, setDone] = useState(false);
  return (
    <span className="inline-flex max-w-full items-center gap-1 rounded-lg border border-line bg-surface py-1 pl-2.5 pr-1 text-[12.5px]">
      <a href={url} target="_blank" rel="noreferrer" className="min-w-0 truncate text-navy hover:text-brand">
        {url.replace(/^https?:\/\//, "")}
      </a>
      <button
        type="button"
        onClick={async () => {
          try {
            await navigator.clipboard.writeText(url);
          } catch {
            window.prompt("Copy this link:", url);
          }
          setDone(true);
          setTimeout(() => setDone(false), 1600);
        }}
        className="inline-flex h-7 flex-none items-center gap-1 rounded-md px-2 font-medium text-muted hover:bg-white hover:text-brand"
      >
        <Icon name={done ? "check" : "copy"} size={14} />
        {done ? "Copied" : label}
      </button>
    </span>
  );
}
