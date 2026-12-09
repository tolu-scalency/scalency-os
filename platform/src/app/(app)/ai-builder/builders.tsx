"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";
import { Icon } from "@/components/icon";
import { notify } from "@/components/toast";
import { saveTemplate } from "../inbox/actions";
import { buildWorkflow, sequenceToWorkflow, writeEmails, type DraftEmail } from "./build-actions";

const EXAMPLES = [
  "When someone books a call, text them a confirmation, remind them a day before, and if they don't show, follow up by text and email for 3 days.",
  "When a new lead comes in, alert the team, text them within a minute, and if they don't reply in a day, create a call task.",
  "When a deal is won, tag them Customer, send a welcome email, and create a task to book their onboarding call.",
];

/** Describe a workflow in plain English; the AI builds it as a draft to check and turn on. */
export function WorkflowBuilder({ ready }: { ready: boolean }) {
  const [text, setText] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [busy, start] = useTransition();
  const router = useRouter();
  return (
    <section className="card flex flex-col gap-4 p-5">
      <div>
        <h2 className="text-[15px] font-semibold">Build a workflow</h2>
        <p className="text-[13px] text-muted">Say what should happen, in order. The AI builds it on the canvas as a draft; nothing runs until you check it and turn it on.</p>
      </div>
      <textarea value={text} onChange={(e) => setText(e.target.value)} rows={4} maxLength={2000} placeholder="When someone…" className="field w-full px-3 py-2.5 text-[14px] leading-relaxed" />
      <div className="flex flex-wrap gap-2">
        {EXAMPLES.map((e) => (
          <button key={e} type="button" onClick={() => setText(e)} className="max-w-full truncate rounded-lg border border-line bg-white px-2.5 py-1.5 text-left text-[12px] text-muted hover:border-line-strong hover:text-navy">
            {e.slice(0, 70)}…
          </button>
        ))}
      </div>
      {error && <p className="rounded-lg bg-bad-bg px-3 py-2 text-[13px] text-bad">{error}</p>}
      <div className="flex justify-end">
        <button
          type="button"
          disabled={busy || !ready || text.trim().length < 10}
          onClick={() =>
            start(async () => {
              setError(null);
              const r = await buildWorkflow(text);
              if (r.error) return setError(r.error);
              notify(`Built "${r.name}". Check it, then turn it on.`);
              router.push(r.href!);
            })
          }
          className="btn-primary inline-flex h-9 items-center gap-2 rounded-lg px-4 text-[13px] font-medium disabled:opacity-50"
        >
          <Icon name="spark" size={14} /> {busy ? "Building…" : "Build it"}
        </button>
      </div>
    </section>
  );
}

/** One email or a short sequence, written from a description; save as templates or turn into a workflow. */
export function EmailWriter({ ready }: { ready: boolean }) {
  const [text, setText] = useState("");
  const [count, setCount] = useState(1);
  const [emails, setEmails] = useState<DraftEmail[]>([]);
  const [tag, setTag] = useState("Nurture");
  const [error, setError] = useState<string | null>(null);
  const [busy, start] = useTransition();
  const router = useRouter();
  const edit = (i: number, patch: Partial<DraftEmail>) => setEmails((list) => list.map((e, n) => (n === i ? { ...e, ...patch } : e)));

  return (
    <section className="card flex flex-col gap-4 p-5">
      <div>
        <h2 className="text-[15px] font-semibold">Write an email or a sequence</h2>
        <p className="text-[13px] text-muted">Describe the offer and who it&apos;s for. Edit anything, then save the emails as templates or send them as a sequence.</p>
      </div>
      <textarea value={text} onChange={(e) => setText(e.target.value)} rows={3} maxLength={2000} placeholder="For example: a free 30-minute strategy call for business owners who get leads but struggle to follow up." className="field w-full px-3 py-2.5 text-[14px] leading-relaxed" />
      <div className="flex flex-wrap items-center gap-3">
        <label className="flex items-center gap-2 text-[13px]">
          How many
          <select value={count} onChange={(e) => setCount(Number(e.target.value))} className="field h-9 px-2 text-[13px]">
            {[1, 3, 5, 7].map((n) => (
              <option key={n} value={n}>{n === 1 ? "One email" : `${n} emails`}</option>
            ))}
          </select>
        </label>
        <button
          type="button"
          disabled={busy || !ready || text.trim().length < 10}
          onClick={() =>
            start(async () => {
              setError(null);
              const r = await writeEmails(text, count);
              if (r.error) setError(r.error);
              else setEmails(r.emails ?? []);
            })
          }
          className="btn-primary ml-auto inline-flex h-9 items-center gap-2 rounded-lg px-4 text-[13px] font-medium disabled:opacity-50"
        >
          <Icon name="spark" size={14} /> {busy && !emails.length ? "Writing…" : emails.length ? "Write again" : "Write it"}
        </button>
      </div>
      {error && <p className="rounded-lg bg-bad-bg px-3 py-2 text-[13px] text-bad">{error}</p>}

      {emails.length > 0 && (
        <ol className="flex flex-col gap-3">
          {emails.map((e, i) => (
            <li key={i} className="rounded-xl border border-line p-3">
              <div className="mb-2 flex items-center gap-2 text-[12px] text-faint">
                <span className="font-medium text-navy">Email {i + 1}</span>
                {i > 0 && (
                  <label className="flex items-center gap-1">
                    sent
                    <input type="number" min={1} max={60} value={e.wait_days} onChange={(ev) => edit(i, { wait_days: Number(ev.target.value) || 1 })} className="field h-7 w-14 px-1.5 text-[12px]" />
                    days after the last one
                  </label>
                )}
                <button
                  type="button"
                  onClick={async () => {
                    const r = await saveTemplate({ name: e.subject.slice(0, 80), subject: e.subject, body: e.body, channel: "email" });
                    notify(r.error ?? "Saved as a template. Find it under Templates in the inbox.", r.error ? "bad" : undefined);
                  }}
                  className="ml-auto font-medium text-brand hover:underline"
                >
                  Save as template
                </button>
              </div>
              <input value={e.subject} onChange={(ev) => edit(i, { subject: ev.target.value })} aria-label="Subject" className="field mb-2 w-full px-3 text-[13.5px] font-medium" />
              <textarea value={e.body} onChange={(ev) => edit(i, { body: ev.target.value })} rows={7} aria-label="Email" className="field w-full px-3 py-2 text-[13.5px] leading-relaxed" />
            </li>
          ))}
        </ol>
      )}

      {emails.length > 1 && (
        <div className="flex flex-wrap items-center gap-2 rounded-xl bg-surface p-3">
          <span className="text-[13px]">Send these to anyone tagged</span>
          <input value={tag} onChange={(e) => setTag(e.target.value)} className="field h-8 w-40 px-2 text-[13px]" />
          <button
            type="button"
            disabled={busy || !tag.trim()}
            onClick={() =>
              start(async () => {
                const r = await sequenceToWorkflow(`${tag.trim()} emails`, tag, emails);
                if (r.error) return setError(r.error);
                notify("Sequence saved as a draft workflow. Check it, then turn it on.");
                router.push(r.href!);
              })
            }
            className="btn-ghost ml-auto inline-flex h-8 items-center gap-1.5 rounded-lg px-3 text-[12.5px] font-medium"
          >
            <Icon name="zap" size={13} /> Make it a workflow
          </button>
        </div>
      )}
    </section>
  );
}

/** Pages and forms already have AI built in: these go straight there. */
export function PageAndForm() {
  const cards = [
    { href: "/funnels", title: "A page, funnel or website", text: "Describe the page and the AI writes it in your brand, with a form linked to your pipeline.", icon: "globe" as const },
    { href: "/forms", title: "A form or survey", text: "Say what you need to ask. The AI drafts the questions, and every answer lands on the contact.", icon: "form" as const },
  ];
  return (
    <section className="grid gap-4 sm:grid-cols-2">
      {cards.map((c) => (
        <Link key={c.href} href={c.href} className="card flex flex-col gap-2 p-5 hover:border-line-strong">
          <span className="grid h-9 w-9 place-items-center rounded-lg border border-line text-[#475467]"><Icon name={c.icon} size={16} /></span>
          <span className="text-[15px] font-semibold">{c.title}</span>
          <span className="text-[13px] text-muted">{c.text}</span>
          <span className="mt-1 inline-flex items-center gap-1 text-[13px] font-medium text-brand">Start with AI <Icon name="arrowRight" size={13} /></span>
        </Link>
      ))}
    </section>
  );
}
