"use server";

import { formatPence, getDashboard, getWorkspace, listContacts, listTasks } from "@/lib/data";
import { aiReady, claude } from "@/lib/ai";
import { NAV, SETTINGS_NAV } from "@/lib/nav";

/** Quick contact search for the command bar. */
export async function quickSearch(q: string) {
  const term = q.trim();
  if (term.length < 2) return [];
  const ws = await getWorkspace();
  const rows = await listContacts(ws.account.id, term, 6);
  return rows.map((c) => ({ id: c.id, name: c.name, sub: c.email ?? c.phone ?? "", stage: c.stage }));
}

/** Where things are in Scalency, so the assistant can tell people how to do things. */
function appGuide() {
  const lines = [...NAV, SETTINGS_NAV].map((g) => `${g.label}: ${(g.links ?? []).filter((l) => !l.soon).map((l) => `${l.label} (${l.href})`).join(", ")}`);
  return [
    "Where things are in Scalency (menu area: pages):",
    ...lines,
    "Shortcuts on the left rail: Ask AI, Build with AI (set up my business, build a workflow, build a page or form, write emails, import contacts), Create (contact, booking, task, workflow, page, form), Inbox, Calendar, Contacts, Pipeline, Tasks, the dialler, notifications and Settings.",
    "Custom values like {{first_name}} can go in any message: use Insert field in the message box.",
    "Connect Google Calendar or Outlook in Calendar, Connections. Change colours and logo in Settings, Branding and menu. Add people in Settings, Members.",
  ].join("\n");
}

/**
 * Answers a question about the workspace, or about how to do something in Scalency, with Claude.
 * Needs ANTHROPIC_API_KEY in Netlify. Only a short summary of the workspace is sent, never the whole database.
 */
export async function askAI(question: string): Promise<{ answer?: string; notice?: string }> {
  const q = question.trim().slice(0, 1000);
  if (!q) return { notice: "Ask a question first." };
  if (!aiReady()) return { notice: "The AI assistant isn't switched on yet. Add an Anthropic API key in Netlify (ANTHROPIC_API_KEY) and it will answer here." };

  const ws = await getWorkspace();
  const [d, contacts, tasks] = await Promise.all([getDashboard(ws.account.id), listContacts(ws.account.id, "", 25), listTasks(ws.account.id, "open", 15)]);
  const summary = [
    `Workspace: ${ws.account.name}. Today: ${new Date().toDateString()}.`,
    `Contacts: ${d.totalContacts} (${d.newContactsThisWeek} new this week). Open deals: ${d.openOpportunities}, worth ${formatPence(d.pipelineTotalPence)}. Tasks due: ${d.tasksDue}.`,
    `Pipeline stages: ${d.stages.map((s) => `${s.name} ${s.count}`).join(", ") || "not set up"}.`,
    `Recent contacts: ${contacts.map((c) => `${c.name}${c.stage ? ` (${c.stage}${c.valuePence ? `, ${formatPence(c.valuePence)}` : ""})` : ""}`).join("; ") || "none"}.`,
    `Open tasks: ${tasks.map((t) => `${t.title}${t.dueOn ? ` due ${t.dueOn}` : ""}${t.contactName ? ` for ${t.contactName}` : ""}`).join("; ") || "none"}.`,
  ].join("\n");

  const r = await claude({
    fast: true,
    maxTokens: 700,
    system:
      "You are Scalency's assistant inside this business's CRM. Answer briefly and practically in UK English, no hype, no em dashes. For questions about their data, use the workspace summary. For how-to questions, give short numbered steps using the exact menu and page names below. If you don't know, say so and suggest where to look.\n\n" +
      summary +
      "\n\n" +
      appGuide(),
    messages: [{ role: "user", content: q }],
  });
  return r.text ? { answer: r.text } : { notice: r.error ?? "No answer came back. Try rephrasing." };
}
