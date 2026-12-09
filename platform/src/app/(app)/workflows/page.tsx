import { shortId } from "@/lib/short-id-shared";
import type { Metadata } from "next";
import Link from "next/link";
import { Icon, type IconName } from "@/components/icon";
import { Page, PageHeader, Pill, Tile, type Tone } from "@/components/ui";
import {
  can,
  getWorkspace,
  listWorkflows,
  timeAgo,
  listAllStages,
  listPipelines,
} from "@/lib/data";
import { createWorkflow } from "./actions";
import { isPlatformAdmin } from "@/lib/deliver";
import { triggerLabel } from "./labels";
import { WorkflowRowMenu } from "./row-menu";

export const metadata: Metadata = { title: "Workflows" };

const templates: {
  key: string;
  title: string;
  text: string;
  icon: IconName;
  tone: Tone;
}[] = [
  {
    key: "speed",
    title: "Speed to lead",
    text: "Text and email new leads within minutes, alert the team, add a call task.",
    icon: "zap",
    tone: "blue",
  },
  {
    key: "reply",
    title: "Lead replied",
    text: "Tag, alert the team and create a task the moment a lead replies.",
    icon: "inbox",
    tone: "green",
  },
  {
    key: "noshow",
    title: "No-show follow-up",
    text: "Rebook people who missed their call, and stop if they reply.",
    icon: "calendar",
    tone: "violet",
  },
  {
    key: "booked",
    title: "Appointment reminders",
    text: "Remind people the day and hour before, with the meeting link. Stops if they cancel.",
    icon: "calendar",
    tone: "blue",
  },
  {
    key: "missed",
    title: "Missed appointment",
    text: "Text no-shows a rebooking link, then add a call task.",
    icon: "clock",
    tone: "orange",
  },
  {
    key: "won",
    title: "Deal won",
    text: "Welcome new customers and tell the team.",
    icon: "thumbsUp",
    tone: "green",
  },
  {
    key: "hook",
    title: "Leads from another app",
    text: "Bring leads in from your website, Zapier, Make or ads.",
    icon: "link",
    tone: "blue",
  },
  {
    key: "alert",
    title: "New lead alert",
    text: "Post every new lead in team chat.",
    icon: "hash",
    tone: "orange",
  },
  {
    key: "blank",
    title: "Start from scratch",
    text: "Pick a trigger and add your own steps.",
    icon: "plus",
    tone: "grey",
  },
];

const statusTone = {
  active: "green",
  draft: "neutral",
  paused: "amber",
  archived: "neutral",
} as const;

export default async function WorkflowsPage() {
  const ws = await getWorkspace();
  const [workflows, pipeline, pipes] = await Promise.all([
    listWorkflows(ws.account.id),
    listAllStages(ws.account.id),
    listPipelines(ws.account.id),
  ]);
  const stages = pipeline;
  const canManage = can(ws, "workflows.manage");
  const others = ws.workspaces
    .filter((x) => x.id !== ws.account.id)
    .map((x) => ({ id: x.id, name: x.name }));

  return (
    <Page>
      <PageHeader
        title="Workflows"
        subtitle="Follow-ups that run themselves. Every step is logged."
        actions={
          can(ws, "workflows.manage") ? (
            <Link href="/ai-builder?do=workflow" className="btn-ghost inline-flex h-9 items-center gap-1.5 rounded-lg px-3 text-[13px] font-medium">
              <Icon name="spark" size={14} className="text-brand" /> Build with AI
            </Link>
          ) : undefined
        }
      />

      {ws.account.testMode && isPlatformAdmin(ws.userEmail) && (
        <p className="flex items-center gap-2 rounded-xl border border-sky/30 bg-chip px-4 py-3 text-[13.5px] text-navy">
          <Icon name="shield" size={16} className="text-brand" />
          Test mode is on, so emails and texts go to your own test inbox, not to
          leads. Change it in Settings.
        </p>
      )}

      <section>
        <h2 className="mb-3 text-[15px] font-semibold">Start a new workflow</h2>
        <div className="-mx-4 flex snap-x snap-mandatory scroll-px-4 gap-3 overflow-x-auto px-4 pb-2 sm:mx-0 sm:grid sm:snap-none sm:grid-cols-2 sm:overflow-visible sm:px-0 sm:pb-0 lg:grid-cols-4">
          {templates.map((t) => (
            <form
              key={t.key}
              action={createWorkflow}
              className="w-[68vw] max-w-[260px] flex-none snap-start sm:w-auto sm:max-w-none"
            >
              <input type="hidden" name="template" value={t.key} />
              <button
                type="submit"
                className="card group flex h-full w-full flex-col items-start gap-3 p-4 text-left transition-all hover:-translate-y-0.5 hover:border-sky/60 hover:shadow-[var(--shadow-pop)]"
              >
                <Tile icon={t.icon} tone={t.tone} size={38} />
                <span className="text-[14.5px] font-semibold">{t.title}</span>
                <span className="text-[13px] text-muted">{t.text}</span>
              </button>
            </form>
          ))}
        </div>
      </section>

      <section>
        <h2 className="mb-3 text-[15px] font-semibold">Your workflows</h2>
        {workflows.length === 0 ? (
          <p className="rounded-xl border border-dashed border-line-strong bg-white/60 p-5 text-center text-[14px] text-muted">
            No workflows yet. Pick a template above.
          </p>
        ) : (
          <div className="card divide-y divide-line">
            {workflows.map((w) => (
              <div
                key={w.id}
                className="flex items-center gap-2 pr-3 transition-colors hover:bg-surface"
              >
                <Link
                  href={`/workflows/${shortId(w.id)}`}
                  className="flex min-w-0 flex-1 flex-wrap items-center gap-4 py-4 pl-5"
                >
                  <Tile
                    icon="zap"
                    tone={w.status === "active" ? "blue" : "grey"}
                    size={38}
                  />
                  <div className="min-w-0 flex-[1_1_220px]">
                    <div className="truncate text-[14.5px] font-semibold">
                      {w.name}
                    </div>
                    <div className="truncate text-[12.5px] text-muted">
                      {triggerLabel(w.trigger, stages, pipes)} ·{" "}
                      {w.steps.filter((x) => x.type !== "goto").length} step
                      {w.steps.filter((x) => x.type !== "goto").length === 1
                        ? ""
                        : "s"}
                    </div>
                  </div>
                  <div className="text-[12.5px] text-muted">
                    <strong className="text-navy">{w.activeCount}</strong>{" "}
                    running · {w.totalCount} total
                  </div>
                  <Pill tone={statusTone[w.status]}>
                    <span className="capitalize">
                      {w.status === "active" ? "On" : w.status}
                    </span>
                  </Pill>
                  <span className="hidden text-[12px] text-faint sm:block">
                    {timeAgo(w.updatedAt)}
                  </span>
                </Link>
                {canManage && (
                  <WorkflowRowMenu
                    id={w.id}
                    name={w.name}
                    running={w.activeCount}
                    others={others}
                  />
                )}
              </div>
            ))}
          </div>
        )}
      </section>
    </Page>
  );
}
