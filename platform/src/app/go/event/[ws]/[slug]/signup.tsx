"use client";

import { useState } from "react";
import { registerWebinar } from "../../../actions";
import { pubInput } from "../../../shell-styles";

export function Signup({ ws, slug, joinNote }: { ws: string; slug: string; joinNote: string }) {
  const [state, setState] = useState<{ busy?: boolean; error?: string; ok?: boolean }>({});
  if (state.ok)
    return (
      <div className="rounded-xl bg-[#e9f8ef] px-4 py-4 text-[15px] text-[#14633a]">
        <b>You&apos;re registered.</b> {joinNote}
      </div>
    );
  return (
    <form
      className="flex flex-col gap-3"
      onSubmit={async (e) => {
        e.preventDefault();
        const f = new FormData(e.currentTarget);
        setState({ busy: true });
        const r = await registerWebinar({ ws, slug, name: String(f.get("name") ?? ""), email: String(f.get("email") ?? ""), phone: String(f.get("phone") ?? ""), website: String(f.get("website") ?? "") });
        setState(r.error ? { error: r.error } : { ok: true });
      }}
    >
      <input name="name" required placeholder="Your name" autoComplete="name" className={pubInput} />
      <input name="email" type="email" required placeholder="Your email" autoComplete="email" className={pubInput} />
      <input name="phone" type="tel" placeholder="Phone for a text reminder (optional)" autoComplete="tel" className={pubInput} />
      <input name="website" tabIndex={-1} autoComplete="off" className="hidden" aria-hidden />
      {state.error && <p className="rounded-xl bg-[#fdecec] px-4 py-2.5 text-[13.5px] text-[#a32020]">{state.error}</p>}
      <button disabled={state.busy} className="min-h-12 rounded-xl text-[15px] font-semibold text-white disabled:opacity-70" style={{ background: "var(--pub)" }}>
        {state.busy ? "One moment…" : "Save my seat"}
      </button>
    </form>
  );
}
