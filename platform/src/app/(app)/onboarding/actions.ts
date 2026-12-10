"use server";

import { refresh } from "next/cache";
import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import { adminClient } from "@/lib/admin";
import { can, getWorkspace } from "@/lib/data";
import { text, type ActionResult } from "@/lib/forms";
import { NO_ACCESS } from "@/lib/permissions";
import { appUrl } from "@/lib/money";
import { logActivity, queueMessage } from "@/lib/growth";

export type Step = { id: string; title: string; kind: "task" | "question" | "link"; help?: string; url?: string; answer?: string; done?: boolean };

const json = (fd: FormData, key: string) => {
  try {
    return JSON.parse(String(fd.get(key) ?? "[]"));
  } catch {
    return [];
  }
};

function cleanSteps(raw: unknown): Step[] {
  return (Array.isArray(raw) ? raw : [])
    .slice(0, 40)
    .map((s, i) => {
      const o = (s ?? {}) as Record<string, unknown>;
      const kind = o.kind === "question" || o.kind === "link" ? o.kind : "task";
      const url = String(o.url ?? "").trim();
      return { id: String(o.id ?? `s${i}${Date.now().toString(36)}`).slice(0, 30), title: String(o.title ?? "").trim().slice(0, 200), kind, help: String(o.help ?? "").trim().slice(0, 600) || undefined, url: /^https:\/\//.test(url) ? url.slice(0, 500) : undefined } as Step;
    })
    .filter((s) => s.title);
}

async function access() {
  const ws = await getWorkspace();
  return can(ws, "deals.edit") ? ws : null;
}

export async function saveTemplate(_p: ActionResult, fd: FormData): Promise<ActionResult> {
  const ws = await access();
  if (!ws) return { error: NO_ACCESS };
  const name = text(fd, "name", 120);
  const steps = cleanSteps(json(fd, "steps"));
  if (!name) return { error: "Name the checklist." };
  if (!steps.length) return { error: "Add at least one step." };
  const supabase = await createClient();
  const id = text(fd, "id", 40);
  const { error } = id ? await supabase.from("onboarding_templates").update({ name, steps }).eq("id", id).eq("account_id", ws.account.id) : await supabase.from("onboarding_templates").insert({ account_id: ws.account.id, name, steps });
  if (error) return { error: "We couldn't save the checklist." };
  refresh();
  return { ok: "Checklist saved." };
}

export async function deleteTemplate(_p: ActionResult, fd: FormData): Promise<ActionResult> {
  const ws = await access();
  if (!ws) return { error: NO_ACCESS };
  const supabase = await createClient();
  await supabase.from("onboarding_templates").delete().eq("id", text(fd, "id", 40)).eq("account_id", ws.account.id);
  refresh();
  return {};
}

export async function startOnboarding(_p: ActionResult, fd: FormData): Promise<ActionResult> {
  const ws = await access();
  const admin = adminClient();
  if (!ws || !admin) return { error: NO_ACCESS };
  const contactId = text(fd, "contact_id", 40);
  const templateId = text(fd, "template_id", 40);
  if (!contactId || !templateId) return { error: "Pick the client and a checklist." };
  const supabase = await createClient();
  const { data: t } = await supabase.from("onboarding_templates").select("name, steps").eq("id", templateId).eq("account_id", ws.account.id).maybeSingle();
  if (!t) return { error: "That checklist no longer exists." };
  const { data: ob, error } = await supabase.from("onboardings").insert({ account_id: ws.account.id, contact_id: contactId, title: t.name, steps: t.steps }).select("id, public_key").single();
  if (error || !ob) return { error: "We couldn't start onboarding." };
  if (fd.get("send") === "on") {
    const r = await queueMessage(admin, {
      accountId: ws.account.id,
      contactId,
      channel: "email",
      subject: `Welcome! A few things to get started`,
      body: `Hi {{first_name}},\n\nWelcome aboard. To get started, please work through this short checklist. It takes a few minutes and you can come back to it any time:\n${appUrl()}/go/start/${ob.public_key}\n\nThanks,\n${ws.firstName}\n${ws.account.name}`,
    });
    if (!r.skipped) await supabase.from("onboardings").update({ sent_at: new Date().toISOString() }).eq("id", ob.id);
  }
  await logActivity(admin, ws.account.id, contactId, "onboarding", `Onboarding started: ${t.name}`);
  redirect(`/onboarding/${ob.id}`);
}

export async function removeOnboarding(_p: ActionResult, fd: FormData): Promise<ActionResult> {
  const ws = await access();
  if (!ws) return { error: NO_ACCESS };
  const supabase = await createClient();
  await supabase.from("onboardings").delete().eq("id", text(fd, "id", 40)).eq("account_id", ws.account.id);
  redirect("/onboarding");
}
