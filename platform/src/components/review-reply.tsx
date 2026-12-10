"use client";

import { useState } from "react";
import { Icon } from "@/components/icon";

/** Paste a Google review, get a reply written by the AI to copy back into Google. */
export function ReviewReply({ action }: { action: (i: { review: string; stars: number; name: string }) => Promise<{ text?: string; error?: string }> }) {
  const [review, setReview] = useState("");
  const [name, setName] = useState("");
  const [stars, setStars] = useState(5);
  const [out, setOut] = useState<{ text?: string; error?: string }>({});
  const [busy, setBusy] = useState(false);
  return (
    <div className="flex flex-col gap-3">
      <div className="flex flex-wrap gap-3">
        <input value={name} onChange={(e) => setName(e.target.value)} placeholder="Reviewer's name" className="field flex-[2_1_180px]" />
        <select value={stars} onChange={(e) => setStars(Number(e.target.value))} className="field flex-[1_1_120px]" aria-label="Stars">
          {[5, 4, 3, 2, 1].map((s) => (
            <option key={s} value={s}>
              {s} star{s > 1 ? "s" : ""}
            </option>
          ))}
        </select>
      </div>
      <textarea value={review} onChange={(e) => setReview(e.target.value)} rows={4} placeholder="Paste the review" className="field" />
      <button
        type="button"
        disabled={busy}
        onClick={async () => {
          setBusy(true);
          setOut(await action({ review, stars, name }));
          setBusy(false);
        }}
        className="btn-primary inline-flex min-h-10 w-fit items-center gap-2 rounded-xl px-4 text-[13.5px] font-semibold disabled:opacity-60"
      >
        <Icon name="spark" size={15} />
        {busy ? "Writing…" : "Write a reply"}
      </button>
      {out.error && <p className="rounded-xl bg-bad-bg px-3 py-2 text-[13px] text-bad">{out.error}</p>}
      {out.text && (
        <div className="rounded-xl border border-line bg-surface p-3">
          <p className="whitespace-pre-line text-[14px]">{out.text}</p>
          <button type="button" onClick={() => navigator.clipboard.writeText(out.text ?? "")} className="mt-2 inline-flex items-center gap-1 text-[13px] font-medium text-brand">
            <Icon name="copy" size={14} /> Copy
          </button>
        </div>
      )}
    </div>
  );
}
