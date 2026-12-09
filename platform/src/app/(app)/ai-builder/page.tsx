import type { Metadata } from "next";
import { Button, Page, PageHeader } from "@/components/ui";
import { can, getPipeline, getWorkspace } from "@/lib/data";
import { createClient } from "@/lib/supabase/server";
import { SETUP_TEMPLATES } from "@/lib/setup";
import { SetupWizard, type LastSetup } from "./setup-wizard";
import Link from "next/link";
import { Icon, type IconName } from "@/components/icon";
import { aiReady } from "@/lib/ai";
import { EmailWriter, PageAndForm, WorkflowBuilder } from "./builders";

const JOBS: { id: string; label: string; icon: IconName }[] = [
  { id: "setup", label: "Set up my business", icon: "spark" },
  { id: "workflow", label: "Build a workflow", icon: "zap" },
  { id: "page", label: "Build a page or form", icon: "layout" },
  { id: "email", label: "Write emails", icon: "mail" },
  { id: "import", label: "Import contacts", icon: "upload" },
];

export const metadata: Metadata = { title: "AI setup" };

export default async function AiSetupPage({ searchParams }: { searchParams: Promise<{ welcome?: string; do?: string }> }) {
  const { welcome, do: job = "setup" } = await searchParams;
  const ws = await getWorkspace();
  const manager = can(ws, "settings.manage");
  const supabase = await createClient();

  const [pipeline, last] = await Promise.all([
    getPipeline(ws.account.id),
    supabase
      .from("workspace_setups")
      .select("id, applied_at, result")
      .eq("account_id", ws.account.id)
      .eq("status", "applied")
      .order("applied_at", { ascending: false })
      .limit(1)
      .maybeSingle(),
  ]);
  let deals = 0;
  if (pipeline) {
    const { count } = await supabase.from("opportunities").select("id", { count: "exact", head: true }).eq("pipeline_id", pipeline.id);
    deals = count ?? 0;
  }

  const lastSetup: LastSetup | null = last.data ? { id: last.data.id, appliedAt: last.data.applied_at } : null;

  const ready = aiReady();
  const tabs = (
    <nav aria-label="What to build" className="flex gap-1 overflow-x-auto border-b border-line">
      {JOBS.map((j) => (
        <Link
          key={j.id}
          href={j.id === "import" ? "/contacts/import" : `/ai-builder${j.id === "setup" ? "" : `?do=${j.id}`}`}
          aria-current={job === j.id ? "page" : undefined}
          className={`-mb-px inline-flex items-center gap-1.5 whitespace-nowrap border-b-2 px-3 pb-2.5 pt-1 text-[13px] font-medium ${job === j.id ? "border-brand text-brand" : "border-transparent text-muted hover:text-navy"}`}
        >
          <Icon name={j.icon} size={14} /> {j.label}
        </Link>
      ))}
    </nav>
  );
  if (job !== "setup")
    return (
      <Page>
        <PageHeader title="Build with AI" subtitle="Describe what you want in plain English. The AI builds it in Scalency, and you check it before anything goes out." />
        {tabs}
        {!ready && <p className="rounded-lg border border-[#f5d48a] bg-[#fff7e0] px-4 py-3 text-[13px] text-[#7a5200]">The AI isn&apos;t switched on yet. Add an Anthropic API key in Netlify (ANTHROPIC_API_KEY).</p>}
        {job === "workflow" && <WorkflowBuilder ready={ready} />}
        {job === "email" && <EmailWriter ready={ready} />}
        {job === "page" && <PageAndForm />}
      </Page>
    );

  return (
    <Page>
      <PageHeader
        eyebrow={welcome ? "Welcome to Scalency" : "Build with AI"}
        title={welcome ? "Let's set up your workspace" : "Set up your business with AI"}
        subtitle="Tell us how your business works. We'll suggest your pipeline, fields, tags and starter workflows. You check everything before it's built."
        actions={welcome ? <Button href="/dashboard">Skip for now</Button> : undefined}
      />
      {!welcome && tabs}
      {manager ? (
        <SetupWizard
          accountId={ws.account.id}
          templates={SETUP_TEMPLATES}
          pipeline={pipeline ? { name: pipeline.name, stages: pipeline.stages.map((s) => s.name), deals } : null}
          lastSetup={lastSetup}
          welcome={Boolean(welcome)}
        />
      ) : (
        <p className="card p-6 text-[14px] text-muted">Running the AI setup needs permission to change workspace settings. Ask the workspace owner.</p>
      )}
    </Page>
  );
}
