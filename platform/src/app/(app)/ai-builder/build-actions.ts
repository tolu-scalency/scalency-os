"use server";

import { createClient } from "@/lib/supabase/server";
import { claude } from "@/lib/ai";
import { can, getWorkspace, listAllStages, type WorkflowStep, type WorkflowTrigger } from "@/lib/data";
import { shortId } from "@/lib/short-id-shared";
import { saveWorkflow } from "../workflows/actions";

// "Build with AI": a workflow from a plain-English description, and emails or email sequences.
// The AI only uses Scalency's own step types, and everything it builds is checked by the same rules
// as a workflow built by hand. Workflows are saved as drafts, so a person checks them before they run.

const STEP_SCHEMA = {
  type: "object",
  properties: {
    type: { type: "string", enum: ["wait", "wait_for_reply", "email", "sms", "task", "notify_team", "add_tag", "remove_tag", "move_stage", "set_status", "stop_if_no_reply", "stop_if_replied", "end"] },
    amount: { type: "integer", description: "For wait and wait_for_reply." },
    unit: { type: "string", enum: ["minutes", "hours", "days"] },
    subject: { type: "string", description: "Email subject." },
    body: { type: "string", description: "Email or text body. Use {{first_name}} and {{workspace}} where useful." },
    title: { type: "string", description: "Task title." },
    due_in_days: { type: "integer" },
    text: { type: "string", description: "Team alert text." },
    tag: { type: "string" },
    stage: { type: "string", description: "For move_stage: the stage name exactly as listed." },
    status: { type: "string", enum: ["open", "won", "lost"] },
  },
  required: ["type"],
};

const TRIGGERS = ["contact_created", "form_submitted", "appointment_booked", "appointment_cancelled", "appointment_no_show", "appointment_showed", "tag_added", "stage_entered", "deal_won", "deal_lost", "message_received", "manual"] as const;

/** The name, or the name with a number after it if a workflow already uses it. */
async function freeName(supabase: Awaited<ReturnType<typeof createClient>>, accountId: string, base: string) {
  let name = base;
  for (let i = 2; i < 50; i++) {
    const { count } = await supabase.from("workflows").select("id", { count: "exact", head: true }).eq("account_id", accountId).eq("name", name);
    if (!count) break;
    name = `${base} ${i}`;
  }
  return name;
}

export async function buildWorkflow(description: string): Promise<{ error?: string; href?: string; name?: string }> {
  const what = description.trim().slice(0, 2000);
  if (what.length < 10) return { error: "Describe the workflow in a sentence or two." };
  const ws = await getWorkspace();
  if (!can(ws, "workflows.manage")) return { error: "You don't have access to build workflows." };
  const stages = await listAllStages(ws.account.id);

  const r = await claude({
    maxTokens: 2500,
    system: `You build automations for ${ws.account.name} in Scalency, a CRM. Turn the request into one workflow: a trigger and an ordered list of steps, using only the allowed types. UK English, warm and professional, no hype, no em dashes. Messages are short. Pipeline stages available: ${stages.map((s) => s.name).join(", ") || "none"}. Rules: wait_for_reply pauses until they reply or the time passes; follow it with stop_if_replied (end the workflow if they replied) before chasing again. Use notify_team for team alerts and task for to-dos. Don't invent stage names.`,
    messages: [{ role: "user", content: what }],
    tool: {
      name: "workflow",
      description: "The workflow to build.",
      input_schema: {
        type: "object",
        properties: {
          name: { type: "string", description: "Short name, 2 to 5 words." },
          description: { type: "string", description: "One sentence: what it does." },
          trigger: { type: "string", enum: [...TRIGGERS] },
          trigger_tag: { type: "string", description: "For tag_added." },
          trigger_stage: { type: "string", description: "For stage_entered: the stage name." },
          steps: { type: "array", items: STEP_SCHEMA, minItems: 1, maxItems: 30 },
        },
        required: ["name", "trigger", "steps"],
      },
    },
  });
  if (!r.input) return { error: r.error ?? "The AI couldn't build that. Try describing it differently." };
  const input = r.input as { name?: string; description?: string; trigger?: string; trigger_tag?: string; trigger_stage?: string; steps?: Record<string, unknown>[] };
  const stageId = (name?: unknown) => stages.find((s) => s.name.toLowerCase() === String(name ?? "").toLowerCase())?.id;

  let trigger: WorkflowTrigger = { type: "manual" };
  const t = input.trigger;
  if (t === "tag_added" && input.trigger_tag) trigger = { type: "tag_added", tag: String(input.trigger_tag).slice(0, 60) };
  else if (t === "stage_entered" && stageId(input.trigger_stage)) trigger = { type: "stage_entered", stage_id: stageId(input.trigger_stage)! };
  else if (t === "message_received") trigger = { type: "message_received", channel: "any" };
  else if (t && t !== "tag_added" && t !== "stage_entered" && (TRIGGERS as readonly string[]).includes(t)) trigger = { type: t } as WorkflowTrigger;

  const steps: WorkflowStep[] = [];
  let n = 0;
  const id = () => `ai${++n}`;
  for (const s of input.steps ?? []) {
    const unit = (["minutes", "hours", "days"].includes(String(s.unit)) ? s.unit : "days") as "minutes" | "hours" | "days";
    const amount = Math.max(1, Math.min(365, Number(s.amount) || 1));
    switch (s.type) {
      case "wait":
        steps.push({ id: id(), type: "wait", amount, unit });
        break;
      case "wait_for_reply":
        steps.push({ id: id(), type: "wait_for_reply", amount, unit });
        break;
      case "email":
        if (s.body) steps.push({ id: id(), type: "email", subject: String(s.subject || "A quick note").slice(0, 200), body: String(s.body).slice(0, 5000) });
        break;
      case "sms":
        if (s.body) steps.push({ id: id(), type: "sms", body: String(s.body).slice(0, 640) });
        break;
      case "task":
        steps.push({ id: id(), type: "task", title: String(s.title || "Follow up with {{first_name}}").slice(0, 200), due_in_days: Math.max(0, Math.min(60, Number(s.due_in_days) || 0)) });
        break;
      case "notify_team":
        steps.push({ id: id(), type: "notify_team", text: String(s.text || "{{name}} needs attention").slice(0, 500) });
        break;
      case "add_tag":
      case "remove_tag":
        if (s.tag) steps.push({ id: id(), type: s.type, tag: String(s.tag).slice(0, 60) });
        break;
      case "move_stage":
        if (stageId(s.stage)) steps.push({ id: id(), type: "move_stage", stage_id: stageId(s.stage)! });
        break;
      case "set_status":
        if (["open", "won", "lost"].includes(String(s.status))) steps.push({ id: id(), type: "set_status", status: s.status as "open" | "won" | "lost" });
        break;
      case "stop_if_replied":
        steps.push({ id: id(), type: "if_else", condition: { field: "replied", negate: true }, else: "end" } as WorkflowStep);
        break;
      case "stop_if_no_reply":
        steps.push({ id: id(), type: "if_else", condition: { field: "replied" }, else: "end" } as WorkflowStep);
        break;
      case "end":
        steps.push({ id: id(), type: "end" });
        break;
    }
  }
  if (!steps.length) return { error: "The AI couldn't turn that into steps. Try describing what should happen, in order." };

  const supabase = await createClient();
  const name = await freeName(supabase, ws.account.id, String(input.name || "AI workflow").slice(0, 70));
  const { data: row, error } = await supabase.from("workflows").insert({ account_id: ws.account.id, name: `${name}`, description: String(input.description ?? "").slice(0, 300), trigger: { type: "manual" }, steps: [] }).select("id").single();
  if (error || !row) return { error: error?.code === "23505" ? "There's already a workflow with that name. Rename it and try again." : "We couldn't create the workflow." };
  const saved = await saveWorkflow(row.id, { name, description: String(input.description ?? ""), trigger, steps });
  if (saved.error) {
    await supabase.from("workflows").delete().eq("id", row.id);
    return { error: `The AI's workflow didn't pass the checks: ${saved.error}` };
  }
  return { href: `/workflows/${shortId(row.id)}`, name };
}

export type DraftEmail = { subject: string; body: string; wait_days: number };

/** Writes one email or a short sequence from a description of the offer. */
export async function writeEmails(description: string, count: number): Promise<{ error?: string; emails?: DraftEmail[] }> {
  const what = description.trim().slice(0, 2000);
  if (what.length < 10) return { error: "Describe the offer or what the email is for." };
  const ws = await getWorkspace();
  const n = Math.max(1, Math.min(7, Math.round(count) || 1));
  const r = await claude({
    maxTokens: 3000,
    system: `You write emails for ${ws.account.name}. UK English, warm, clear and specific; short paragraphs; one call to action each; no hype, no em dashes, no made-up facts, prices or testimonials. Use {{first_name}} for the reader's first name and {{workspace}} for the business name.`,
    messages: [{ role: "user", content: `Write ${n === 1 ? "one email" : `a sequence of ${n} emails`}. ${what}` }],
    tool: {
      name: "emails",
      description: "The emails, in sending order.",
      input_schema: {
        type: "object",
        properties: {
          emails: {
            type: "array",
            minItems: n,
            maxItems: n,
            items: { type: "object", properties: { subject: { type: "string" }, body: { type: "string" }, wait_days: { type: "integer", description: "Days after the previous email (0 for the first)." } }, required: ["subject", "body", "wait_days"] },
          },
        },
        required: ["emails"],
      },
    },
  });
  if (!r.input) return { error: r.error ?? "The AI couldn't write that. Try again." };
  const emails = ((r.input.emails as DraftEmail[]) ?? []).map((e, i) => ({ subject: String(e.subject ?? "").slice(0, 200), body: String(e.body ?? "").slice(0, 5000), wait_days: i === 0 ? 0 : Math.max(1, Math.min(60, Number(e.wait_days) || 2)) }));
  return { emails };
}

/** Turns a written sequence into a draft workflow: started by a tag, with waits between the emails. */
export async function sequenceToWorkflow(name: string, tag: string, emails: DraftEmail[]): Promise<{ error?: string; href?: string }> {
  const ws = await getWorkspace();
  if (!can(ws, "workflows.manage")) return { error: "You don't have access to build workflows." };
  const steps: WorkflowStep[] = [];
  emails.slice(0, 7).forEach((e, i) => {
    if (i > 0) steps.push({ id: `w${i}`, type: "wait", amount: Math.max(1, e.wait_days), unit: "days" });
    steps.push({ id: `e${i}`, type: "email", subject: e.subject.slice(0, 200), body: e.body.slice(0, 5000) });
  });
  const supabase = await createClient();
  const n = await freeName(supabase, ws.account.id, name.trim().slice(0, 70) || "Email sequence");
  const { data: row, error } = await supabase.from("workflows").insert({ account_id: ws.account.id, name: n, description: `Emails sent to anyone tagged ${tag}.`, trigger: { type: "manual" }, steps: [] }).select("id").single();
  if (error || !row) return { error: error?.code === "23505" ? "There's already a workflow with that name." : "We couldn't create the workflow." };
  const saved = await saveWorkflow(row.id, { name: n, description: `Emails sent to anyone tagged ${tag}.`, trigger: { type: "tag_added", tag: tag.trim().slice(0, 60) || "Sequence" }, steps });
  if (saved.error) {
    await supabase.from("workflows").delete().eq("id", row.id);
    return { error: saved.error };
  }
  return { href: `/workflows/${shortId(row.id)}` };
}
