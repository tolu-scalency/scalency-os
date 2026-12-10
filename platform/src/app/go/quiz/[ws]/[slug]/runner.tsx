"use client";

import { useState } from "react";
import type { QuizQuestion, QuizResult } from "@/app/(app)/marketing-actions";
import { submitQuiz } from "../../../actions";
import { pubInput } from "../../../shell-styles";

export function QuizRunner({ ws, slug, title, intro, questions, askPhone }: { ws: string; slug: string; title: string; intro: string | null; questions: QuizQuestion[]; askPhone: boolean }) {
  const [step, setStep] = useState(-1);
  const [answers, setAnswers] = useState<number[]>([]);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [result, setResult] = useState<QuizResult | null>(null);
  const done = step >= questions.length;

  if (result)
    return (
      <div className="flex flex-col gap-3">
        <div className="text-[13px] font-medium uppercase tracking-[0.08em] text-[#8a96a8]">Your result</div>
        <h2 className="text-[24px] font-semibold tracking-[-0.02em] text-[#0b2447]">{result.title}</h2>
        <p className="whitespace-pre-line text-[15px] leading-relaxed text-[#334155]">{result.text}</p>
        {result.button_url && (
          <a href={result.button_url} className="mt-2 inline-flex min-h-12 w-fit items-center rounded-xl px-6 text-[15px] font-semibold text-white" style={{ background: "var(--pub)" }}>
            {result.button_label || "Book a call"}
          </a>
        )}
      </div>
    );

  if (step === -1)
    return (
      <div className="flex flex-col gap-4">
        <h1 className="text-[26px] font-semibold leading-tight tracking-[-0.02em] text-[#0b2447]">{title}</h1>
        {intro && <p className="text-[15px] text-[#52627a]">{intro}</p>}
        <p className="text-[13.5px] text-[#8a96a8]">{questions.length} quick questions</p>
        <button onClick={() => setStep(0)} className="min-h-12 rounded-xl text-[15px] font-semibold text-white" style={{ background: "var(--pub)" }}>
          Start
        </button>
      </div>
    );

  if (!done) {
    const q = questions[step];
    return (
      <div className="flex flex-col gap-4">
        <div className="h-1.5 overflow-hidden rounded-full bg-[#eef2f7]">
          <div className="h-full rounded-full transition-all" style={{ width: `${(step / questions.length) * 100}%`, background: "var(--pub)" }} />
        </div>
        <div className="text-[13px] text-[#8a96a8]">
          Question {step + 1} of {questions.length}
        </div>
        <h2 className="text-[20px] font-semibold text-[#0b2447]">{q.q}</h2>
        <div className="flex flex-col gap-2">
          {q.options.map((o, i) => (
            <button
              key={i}
              onClick={() => {
                const next = [...answers];
                next[step] = i;
                setAnswers(next);
                setStep(step + 1);
              }}
              className="rounded-xl border border-[#d6dfeb] bg-white px-4 py-3.5 text-left text-[15px] text-[#0b2447] transition hover:border-[var(--pub)] hover:bg-[#f7faff]"
            >
              {o.label}
            </button>
          ))}
        </div>
        {step > 0 && (
          <button onClick={() => setStep(step - 1)} className="w-fit text-[13.5px] text-[#52627a]">
            Back
          </button>
        )}
      </div>
    );
  }

  return (
    <form
      className="flex flex-col gap-3"
      onSubmit={async (e) => {
        e.preventDefault();
        const f = new FormData(e.currentTarget);
        setBusy(true);
        setError("");
        const r = await submitQuiz({ ws, slug, answers, name: String(f.get("name") ?? ""), email: String(f.get("email") ?? ""), phone: String(f.get("phone") ?? ""), website: String(f.get("website") ?? "") });
        setBusy(false);
        if (r.error) setError(r.error);
        else if (r.result) setResult(r.result);
      }}
    >
      <h2 className="text-[20px] font-semibold text-[#0b2447]">Where should we send your result?</h2>
      <input name="name" required placeholder="Your name" autoComplete="name" className={pubInput} />
      <input name="email" type="email" required placeholder="Your email" autoComplete="email" className={pubInput} />
      {askPhone && <input name="phone" type="tel" placeholder="Your phone (optional)" autoComplete="tel" className={pubInput} />}
      <input name="website" tabIndex={-1} autoComplete="off" className="hidden" aria-hidden />
      {error && <p className="rounded-xl bg-[#fdecec] px-4 py-2.5 text-[13.5px] text-[#a32020]">{error}</p>}
      <button disabled={busy} className="min-h-12 rounded-xl text-[15px] font-semibold text-white disabled:opacity-70" style={{ background: "var(--pub)" }}>
        {busy ? "One moment…" : "See my result"}
      </button>
      <p className="text-[12px] text-[#8a96a8]">We&apos;ll only use your details to send your result and follow up.</p>
    </form>
  );
}
