"use client";

import Link from "next/link";
import { useState, useTransition } from "react";
import { Icon } from "@/components/icon";
import { importBatch, mapColumns, type Target } from "./actions";

/** Reads a CSV file: quoted values, commas or semicolons, and line breaks inside quotes. */
function parseCsv(text: string): string[][] {
  const first = text.split(/\r?\n/, 1)[0] ?? "";
  const sep = (first.match(/;/g)?.length ?? 0) > (first.match(/,/g)?.length ?? 0) ? ";" : ",";
  const rows: string[][] = [];
  let row: string[] = [];
  let cell = "";
  let quoted = false;
  for (let i = 0; i < text.length; i++) {
    const ch = text[i];
    if (quoted) {
      if (ch === '"' && text[i + 1] === '"') {
        cell += '"';
        i++;
      } else if (ch === '"') quoted = false;
      else cell += ch;
    } else if (ch === '"') quoted = true;
    else if (ch === sep) {
      row.push(cell);
      cell = "";
    } else if (ch === "\n" || ch === "\r") {
      if (ch === "\r" && text[i + 1] === "\n") i++;
      row.push(cell);
      if (row.some((c) => c.trim())) rows.push(row);
      row = [];
      cell = "";
    } else cell += ch;
  }
  row.push(cell);
  if (row.some((c) => c.trim())) rows.push(row);
  return rows;
}

const BASE: { value: Target; label: string }[] = [
  { value: "skip", label: "Don't import" },
  { value: "first_name", label: "First name" },
  { value: "last_name", label: "Last name" },
  { value: "full_name", label: "Full name" },
  { value: "email", label: "Email" },
  { value: "phone", label: "Phone" },
  { value: "source", label: "Source" },
  { value: "tags", label: "Tags" },
];

export function Importer({ fields, stages, ai }: { fields: { key: string; label: string }[]; stages: { id: string; name: string }[]; ai: boolean }) {
  const [file, setFile] = useState<string | null>(null);
  const [headers, setHeaders] = useState<string[]>([]);
  const [rows, setRows] = useState<string[][]>([]);
  const [map, setMap] = useState<Target[]>([]);
  const [by, setBy] = useState<"ai" | "names" | null>(null);
  const [tag, setTag] = useState("Imported");
  const [source, setSource] = useState("Import");
  const [stageId, setStageId] = useState("");
  const [cc, setCc] = useState("44");
  const [progress, setProgress] = useState<{ done: number; added: number; existing: number; skipped: number; error?: string } | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [busy, start] = useTransition();
  const options = [...BASE, ...fields.map((f) => ({ value: `custom:${f.key}` as Target, label: f.label }))];

  async function read(f: File) {
    setError(null);
    setProgress(null);
    if (f.size > 15 * 1024 * 1024) return setError("That file is over 15 MB. Split it into smaller files.");
    const all = parseCsv(await f.text());
    if (all.length < 2) return setError("The file needs a header row and at least one contact.");
    const [h, ...data] = all;
    if (data.length > 20000) return setError("Import up to 20,000 contacts at a time. Split the file and import each part.");
    setFile(f.name);
    setHeaders(h.map((x) => x.trim()));
    setRows(data);
    start(async () => {
      const r = await mapColumns(h.map((x) => x.trim()), data.slice(0, 5));
      setMap(r.map);
      setBy(r.by);
    });
  }

  function run() {
    if (!map.some((t) => t === "email" || t === "phone" || t === "first_name" || t === "full_name")) return setError("Match at least one column to a name, email or phone.");
    setError(null);
    start(async () => {
      const people = rows.map((r) => {
        const p: Record<string, unknown> & { custom: Record<string, string> } = { custom: {} };
        map.forEach((t, i) => {
          const v = (r[i] ?? "").trim();
          if (!v || t === "skip") return;
          if (t.startsWith("custom:")) p.custom[t.slice(7)] = v.slice(0, 1000);
          else p[t] = v;
        });
        return p;
      });
      const total = { done: 0, added: 0, existing: 0, skipped: 0 } as { done: number; added: number; existing: number; skipped: number; error?: string };
      setProgress({ ...total });
      for (let i = 0; i < people.length; i += 500) {
        const r = await importBatch(people.slice(i, i + 500), { tag, source, stageId: stageId || null, countryCode: cc });
        total.done = Math.min(people.length, i + 500);
        total.added += r.added;
        total.existing += r.existing;
        total.skipped += r.skipped;
        if (r.error) total.error = r.error;
        setProgress({ ...total });
      }
    });
  }

  const finished = progress && progress.done >= rows.length;

  return (
    <div className="flex flex-col gap-5">
      <label className="card flex cursor-pointer flex-col items-center gap-2 border-dashed p-8 text-center hover:border-line-strong">
        <Icon name="upload" size={20} className="text-muted" />
        <span className="text-[14px] font-semibold">{file ?? "Choose a CSV file"}</span>
        <span className="text-[12.5px] text-muted">{file ? `${rows.length} rows · click to pick another file` : "Export it from your spreadsheet or old CRM as CSV."}</span>
        <input type="file" accept=".csv,text/csv" className="sr-only" onChange={(e) => e.target.files?.[0] && read(e.target.files[0])} />
      </label>
      {error && <p className="rounded-lg bg-bad-bg px-3 py-2 text-[13px] text-bad">{error}</p>}

      {headers.length > 0 && (
        <section className="card overflow-hidden">
          <div className="flex flex-wrap items-center justify-between gap-2 border-b border-line px-4 py-3">
            <h2 className="text-[14px] font-semibold">Match the columns</h2>
            {busy && !map.length ? <span className="text-[12.5px] text-muted">{ai ? "The AI is matching your columns…" : "Matching…"}</span> : by && <span className="text-[12.5px] text-muted">{by === "ai" ? "Matched by AI. Check and change anything that's wrong." : "Matched by column names. Check and change anything that's wrong."}</span>}
          </div>
          <table className="w-full text-left text-[13px]">
            <thead>
              <tr className="border-b border-line text-[12px] text-muted">
                <th className="px-4 py-2 font-medium">Column in your file</th>
                <th className="px-4 py-2 font-medium">Example</th>
                <th className="px-4 py-2 font-medium">Goes into</th>
              </tr>
            </thead>
            <tbody>
              {headers.map((h, i) => (
                <tr key={i} className="border-b border-line last:border-0">
                  <td className="px-4 py-2 font-medium">{h || `Column ${i + 1}`}</td>
                  <td className="max-w-[220px] truncate px-4 py-2 text-muted">{rows[0]?.[i] ?? ""}</td>
                  <td className="px-4 py-1.5">
                    <select value={map[i] ?? "skip"} onChange={(e) => setMap((m) => m.map((x, n) => (n === i ? (e.target.value as Target) : x)))} className="field h-8 w-full max-w-[220px] px-2 text-[13px]">
                      {options.map((o) => (
                        <option key={o.value} value={o.value}>{o.label}</option>
                      ))}
                    </select>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </section>
      )}

      {map.length > 0 && !finished && (
        <section className="card grid gap-4 p-4 sm:grid-cols-2 lg:grid-cols-4">
          <label className="text-[12.5px] font-medium">
            Tag everyone
            <input value={tag} onChange={(e) => setTag(e.target.value)} className="field mt-1.5 w-full px-3 text-[13.5px] font-normal" />
          </label>
          <label className="text-[12.5px] font-medium">
            Source
            <input value={source} onChange={(e) => setSource(e.target.value)} className="field mt-1.5 w-full px-3 text-[13.5px] font-normal" />
          </label>
          <label className="text-[12.5px] font-medium">
            Add new people to a stage
            <select value={stageId} onChange={(e) => setStageId(e.target.value)} className="field mt-1.5 w-full px-2 text-[13.5px] font-normal">
              <option value="">No, just add them</option>
              {stages.map((s) => (
                <option key={s.id} value={s.id}>{s.name}</option>
              ))}
            </select>
          </label>
          <label className="text-[12.5px] font-medium">
            Country code for numbers without one
            <input value={cc} onChange={(e) => setCc(e.target.value.replace(/\D/g, "").slice(0, 3))} inputMode="numeric" className="field mt-1.5 w-full px-3 text-[13.5px] font-normal" />
          </label>
          <div className="flex items-center justify-end sm:col-span-2 lg:col-span-4">
            <button type="button" disabled={busy} onClick={run} className="btn-primary inline-flex h-9 items-center gap-2 rounded-lg px-4 text-[13px] font-medium disabled:opacity-50">
              <Icon name="upload" size={14} /> {busy ? "Importing…" : `Import ${rows.length} contacts`}
            </button>
          </div>
        </section>
      )}

      {progress && (
        <section className="card flex flex-col gap-3 p-5">
          <div className="h-2 overflow-hidden rounded-full bg-surface">
            <div className="h-full rounded-full bg-brand transition-all" style={{ width: `${Math.round((progress.done / Math.max(1, rows.length)) * 100)}%` }} />
          </div>
          <p className="text-[13.5px]">
            {finished ? "Done. " : `Importing ${progress.done} of ${rows.length}… `}
            <strong>{progress.added}</strong> added, {progress.existing} already here (tags added), {progress.skipped} skipped (no name, email or phone).
          </p>
          {progress.error && <p className="text-[12.5px] text-bad">{progress.error}</p>}
          {finished && (
            <Link href="/contacts" className="text-[13px] font-medium text-brand hover:underline">
              Go to contacts
            </Link>
          )}
        </section>
      )}
    </div>
  );
}
