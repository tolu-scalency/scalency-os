"use client";

import { useRef, useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { Icon } from "@/components/icon";
import { notify } from "@/components/toast";
import { brandStyle, DEFAULT_COLOR, FONTS, PRESETS, type Branding } from "@/lib/branding";
import { NAV } from "@/lib/nav";
import { saveBranding } from "../actions";

const label = "text-[12.5px] font-semibold text-navy";
const hint = "text-[12px] text-muted";

// Settings, Branding: the workspace's logo, colour, sidebar, font and menu, with a live preview.
export function BrandingForm({ initial, name, canEdit }: { initial: Branding; name: string; canEdit: boolean }) {
  const [b, setB] = useState(initial);
  const [busy, setBusy] = useState(false);
  const [pending, start] = useTransition();
  const file = useRef<HTMLInputElement>(null);
  const router = useRouter();
  const set = (p: Partial<Branding>) => setB((x) => ({ ...x, ...p }));
  const color = b.color ?? DEFAULT_COLOR;
  const changed = JSON.stringify(b) !== JSON.stringify(initial);

  const upload = async (f: File) => {
    setBusy(true);
    try {
      const fd = new FormData();
      fd.append("file", f);
      const r = await fetch("/api/branding/logo", { method: "POST", body: fd });
      const j = (await r.json().catch(() => ({}))) as { url?: string; error?: string };
      if (!r.ok || !j.url) notify(j.error ?? "The upload failed. Please try again.", "bad");
      else set({ logo: j.url });
    } finally {
      setBusy(false);
      if (file.current) file.current.value = "";
    }
  };

  const save = () =>
    start(async () => {
      const r = await saveBranding(b);
      notify(r.error ?? r.ok ?? "Saved", r.error ? "bad" : "ok");
      if (!r.error) router.refresh();
    });

  return (
    <div className="grid gap-4 lg:grid-cols-[minmax(0,1fr)_340px]">
      <div className="flex flex-col gap-4">
        <section className="card p-5">
          <h2 className="text-[15px] font-semibold">Logo</h2>
          <p className={hint}>Shown at the top of the menu for everyone in this workspace, instead of the workspace name. A wide logo with a see-through background works best.</p>
          <div className="mt-4 flex flex-wrap items-center gap-3">
            <div className={`grid h-14 w-44 place-items-center rounded-lg border ${b.sidebar === "dark" ? "border-transparent bg-[#11151d]" : b.sidebar === "colour" ? "sidebar-blue border-transparent" : "border-line bg-[#fbfbfc]"}`}>
              {b.logo ? (
                // eslint-disable-next-line @next/next/no-img-element
                <img src={b.logo} alt="Logo" className="max-h-9 max-w-[150px] object-contain" />
              ) : (
                <span className={`truncate px-2 text-[14px] font-bold ${b.sidebar === "light" ? "text-navy" : "text-white"}`}>{name}</span>
              )}
            </div>
            {canEdit && (
              <>
                <input ref={file} type="file" accept="image/png,image/jpeg,image/webp" className="hidden" onChange={(e) => e.target.files?.[0] && void upload(e.target.files[0])} />
                <button type="button" disabled={busy} onClick={() => file.current?.click()} className="btn-ghost inline-flex h-9 items-center gap-1.5 rounded-lg px-3 text-[13px] font-medium">
                  <Icon name="upload" size={14} /> {busy ? "Uploading…" : b.logo ? "Change logo" : "Upload logo"}
                </button>
                {b.logo && (
                  <button type="button" onClick={() => set({ logo: null })} className="h-9 rounded-lg px-3 text-[13px] text-muted hover:text-bad">
                    Remove
                  </button>
                )}
              </>
            )}
          </div>
          <p className={`${hint} mt-2`}>PNG, JPG or WebP, up to 2 MB.</p>
        </section>

        <section className="card p-5">
          <h2 className="text-[15px] font-semibold">Colour</h2>
          <p className={hint}>Used for the menu, buttons and highlights. Keep Scalency&apos;s blue, or use your own.</p>
          <div className="mt-4 flex flex-wrap gap-2">
            {PRESETS.map((p) => (
              <button
                key={p.color}
                type="button"
                disabled={!canEdit}
                onClick={() => set({ color: p.color === DEFAULT_COLOR ? null : p.color })}
                title={p.label}
                aria-label={p.label}
                className={`h-9 w-9 rounded-full ring-offset-2 transition ${color === p.color ? "ring-2 ring-navy" : "hover:scale-105"}`}
                style={{ background: p.color }}
              />
            ))}
            <label className={`relative grid h-9 w-9 cursor-pointer place-items-center rounded-full border border-dashed border-line-strong text-muted ${!PRESETS.some((p) => p.color === color) ? "ring-2 ring-navy ring-offset-2" : ""}`} title="Pick any colour" style={!PRESETS.some((p) => p.color === color) ? { background: color } : undefined}>
              <Icon name="plus" size={14} className={!PRESETS.some((p) => p.color === color) ? "text-white" : ""} />
              <input type="color" disabled={!canEdit} value={color} onChange={(e) => set({ color: e.target.value })} className="absolute inset-0 cursor-pointer opacity-0" aria-label="Pick any colour" />
            </label>
          </div>
          <div className="mt-3 flex items-center gap-2">
            <span className={label}>Colour code</span>
            <input value={color} disabled={!canEdit} onChange={(e) => /^#[0-9a-f]{6}$/i.test(e.target.value) && set({ color: e.target.value })} maxLength={7} className="field w-28 font-mono" aria-label="Colour code" />
            {b.color && (
              <button type="button" onClick={() => set({ color: null })} className="text-[12.5px] font-medium text-brand hover:underline">
                Back to Scalency blue
              </button>
            )}
          </div>

          <div className="mt-5">
            <div className={label}>Menu style</div>
            <div className="mt-2 inline-flex rounded-lg border border-line bg-surface p-0.5">
              {(["colour", "light", "dark"] as const).map((k) => (
                <button key={k} type="button" disabled={!canEdit} onClick={() => set({ sidebar: k })} className={`rounded-md px-3 py-1.5 text-[12.5px] font-medium ${b.sidebar === k ? "bg-white text-navy shadow-sm" : "text-muted"}`}>
                  {k === "colour" ? "Colour" : k === "light" ? "Light" : "Dark"}
                </button>
              ))}
            </div>
          </div>
        </section>

        <section className="card p-5">
          <h2 className="text-[15px] font-semibold">Font</h2>
          <p className={hint}>The lettering used across the app for this workspace.</p>
          <div className="mt-4 grid gap-2 sm:grid-cols-2">
            {FONTS.map((f) => (
              <button
                key={f.id}
                type="button"
                disabled={!canEdit}
                onClick={() => set({ font: f.id })}
                className={`flex items-center justify-between rounded-lg border px-3 py-2.5 text-left ${b.font === f.id ? "border-brand bg-[#f3f8ff]" : "border-line bg-white hover:border-line-strong"}`}
                style={{ fontFamily: f.id === "geist" ? "var(--font-geist-sans)" : `var(--font-${f.id.replace("_", "-")})` }}
              >
                <span className="text-[14px] font-medium">{f.label}</span>
                <span className="text-[13px] text-muted">Aa Bb 123</span>
              </button>
            ))}
          </div>
        </section>

        <section className="card p-5">
          <h2 className="text-[15px] font-semibold">Menu</h2>
          <p className={hint}>Choose what this workspace sees in the menu. Hidden sections stay switched on in the background, so nothing stops working. Home and Settings always show.</p>
          <div className="mt-4 grid gap-2 sm:grid-cols-2">
            {NAV.filter((g) => g.key !== "home").map((g) => {
              const on = !b.hidden.includes(g.key);
              return (
                <label key={g.key} className={`flex cursor-pointer items-center gap-3 rounded-lg border px-3 py-2.5 ${on ? "border-line bg-white" : "border-dashed border-line bg-surface"}`}>
                  <input
                    type="checkbox"
                    checked={on}
                    disabled={!canEdit}
                    onChange={(e) => set({ hidden: e.target.checked ? b.hidden.filter((k) => k !== g.key) : [...b.hidden, g.key] })}
                    className="h-4 w-4 accent-[var(--color-brand)]"
                  />
                  <Icon name={g.icon} size={15} className={on ? "text-brand" : "text-faint"} />
                  <span className={`text-[13px] font-medium ${on ? "text-navy" : "text-muted"}`}>{g.label}</span>
                  {g.soon && <span className="ml-auto rounded-full bg-surface px-2 py-0.5 text-[10.5px] text-muted">Soon</span>}
                </label>
              );
            })}
          </div>
        </section>
      </div>

      {/* Live preview */}
      <aside className="flex flex-col gap-3">
        <div className="card overflow-hidden lg:sticky lg:top-4">
          <div className="border-b border-line px-4 py-2.5 text-[11px] font-semibold uppercase tracking-[0.08em] text-faint">Preview</div>
          <div className="flex h-64 gap-2 bg-canvas p-2" style={{ ...brandStyle(b), fontFamily: "var(--font-sans)" } as React.CSSProperties}>
            <div className={`flex w-32 flex-col gap-1 rounded-xl border p-2.5 ${b.sidebar === "dark" ? "border-transparent bg-[#11151d] text-white" : b.sidebar === "colour" ? "sidebar-blue border-transparent text-white" : "border-line bg-[#fbfbfc] text-navy"}`}>
              {b.logo ? (
                // eslint-disable-next-line @next/next/no-img-element
                <img src={b.logo} alt="" className="mb-2 max-h-7 max-w-full object-contain object-left" />
              ) : (
                <span className="mb-2 truncate text-[13px] font-bold">{name}</span>
              )}
              {["Home", "Contacts", "Calendar", "Inbox"].map((l, i) => (
                <span key={l} className={`rounded-md px-2 py-1 text-[11.5px] ${i === 1 ? (b.sidebar === "dark" ? "bg-white/10 font-semibold" : b.sidebar === "colour" ? "bg-white font-semibold text-navy" : "border border-line bg-white font-semibold shadow-sm") : b.sidebar === "light" ? "text-muted" : "text-white/75"}`}>{l}</span>
              ))}
            </div>
            <div className="flex flex-1 flex-col gap-2 p-2">
              <span className="text-[13px] font-semibold">Contacts</span>
              <span className="text-[11px] text-muted">Everyone who has enquired.</span>
              <span className="btn-primary mt-1 inline-flex h-7 w-fit items-center rounded-md px-2.5 text-[11.5px] font-semibold">New contact</span>
              <span className="mt-1 inline-flex w-fit rounded-full border border-line bg-white px-2 py-0.5 text-[10.5px] font-medium text-muted">New lead</span>
            </div>
          </div>
          {canEdit && (
            <div className="flex items-center justify-between gap-2 border-t border-line px-4 py-3">
              <span className="text-[12px] text-muted">{changed ? "Not saved yet" : "Saved"}</span>
              <button type="button" disabled={pending || !changed} onClick={save} className="btn-primary inline-flex h-9 items-center gap-1.5 rounded-lg px-4 text-[13px] font-semibold disabled:opacity-50">
                <Icon name="check" size={14} /> {pending ? "Saving…" : "Save branding"}
              </button>
            </div>
          )}
        </div>
      </aside>
    </div>
  );
}
