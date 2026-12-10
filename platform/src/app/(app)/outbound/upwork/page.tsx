import type { Metadata } from "next";
import { ActionForm, SubmitButton } from "@/components/action-form";
import { Page, PageHeader } from "@/components/ui";
import { EmptyState } from "@/components/states";
import { Field, StatusPill } from "@/components/kit";
import { getWorkspace } from "@/lib/data";
import { createClient } from "@/lib/supabase/server";
import { addUpworkJob, updateUpworkJob } from "../actions";
import { OutboundTabs } from "../shared";

export const metadata: Metadata = { title: "Upwork" };

export default async function Upwork() {
  const ws = await getWorkspace();
  const supabase = await createClient();
  const { data: jobs } = await supabase.from("upwork_jobs").select("*").eq("account_id", ws.account.id).order("created_at", { ascending: false }).limit(100);
  return (
    <Page>
      <PageHeader title="Outbound" subtitle="Paste an Upwork job. The AI scores whether it's worth bidding on and drafts the proposal for you to check and send." />
      <OutboundTabs active="/outbound/upwork" />
      <ActionForm action={addUpworkJob} resetOnOk className="card flex flex-col gap-3 p-4">
        <Field label="Job post" hint="Copy the whole job description from Upwork. Upwork doesn't let other apps read jobs automatically, so jobs are pasted in.">
          <textarea name="description" rows={6} required className="field" />
        </Field>
        <div className="grid gap-3 sm:grid-cols-2">
          <Field label="Job link (optional)">
            <input name="url" placeholder="https://www.upwork.com/jobs/…" className="field" />
          </Field>
          <Field label="About you (optional, helps the AI)">
            <input name="about" placeholder="We build GoHighLevel and AI automation for agencies" className="field" />
          </Field>
        </div>
        <div>
          <SubmitButton icon="spark" pendingText="Scoring and drafting…">
            Score and draft proposal
          </SubmitButton>
        </div>
      </ActionForm>
      {!jobs?.length ? (
        <EmptyState icon="file" title="No jobs yet">
          Paste a job above to get a fit score and a draft proposal.
        </EmptyState>
      ) : (
        <div className="flex flex-col gap-3">
          {jobs.map((j) => (
            <details key={j.id} className="card p-4">
              <summary className="flex cursor-pointer list-none flex-wrap items-center gap-2">
                <span className="text-[14.5px] font-semibold">{j.title}</span>
                {j.score !== null && <span className={`rounded-md px-1.5 py-0.5 text-[12px] font-semibold ${j.score >= 70 ? "bg-ok-bg text-ok" : j.score >= 45 ? "bg-warn-bg text-warn" : "bg-surface text-muted"}`}>{j.score}/100</span>}
                {j.budget && <span className="text-[12.5px] text-muted">{j.budget}</span>}
                <StatusPill status={j.status} />
              </summary>
              {j.fit_notes && <p className="mt-3 whitespace-pre-line text-[13.5px] text-muted">{j.fit_notes}</p>}
              <ActionForm action={updateUpworkJob} className="mt-3 flex flex-col gap-2">
                <input type="hidden" name="id" value={j.id} />
                <textarea name="proposal" rows={8} defaultValue={j.proposal ?? ""} className="field" />
                <div className="flex flex-wrap items-center gap-2">
                  <select name="status" defaultValue={j.status} className="field w-auto">
                    {["new", "drafted", "sent", "interview", "won", "lost", "skipped"].map((s) => (
                      <option key={s} value={s}>
                        {s.charAt(0).toUpperCase() + s.slice(1)}
                      </option>
                    ))}
                  </select>
                  <SubmitButton variant="ghost">Save</SubmitButton>
                  {j.url && (
                    <a href={j.url} target="_blank" rel="noreferrer" className="text-[13px] font-medium text-brand">
                      Open on Upwork
                    </a>
                  )}
                </div>
              </ActionForm>
            </details>
          ))}
        </div>
      )}
    </Page>
  );
}
