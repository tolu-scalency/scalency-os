import type { Metadata } from "next";
import Link from "next/link";
import { ActionForm, IconSubmit, SubmitButton } from "@/components/action-form";
import { Page, PageHeader } from "@/components/ui";
import { EmptyState } from "@/components/states";
import { RowsEditor } from "@/components/rows-editor";
import { Field, StatusPill, Table, Td, fmtDate } from "@/components/kit";
import { contactOptions, getWorkspace } from "@/lib/data";
import { createClient } from "@/lib/supabase/server";
import { deleteTemplate, saveTemplate, startOnboarding, type Step } from "./actions";

export const metadata: Metadata = { title: "Client onboarding" };

const stepColumns = [
  { key: "title", label: "Step", placeholder: "Share your logo and brand colours", width: "min-w-[220px] flex-[3]" },
  { key: "kind", label: "Type", type: "select" as const, options: [{ value: "task", label: "Tick when done" }, { value: "question", label: "Question to answer" }, { value: "link", label: "Open a link" }], width: "w-44" },
  { key: "help", label: "Help text (optional)", width: "min-w-[180px] flex-[2]" },
  { key: "url", label: "Link (for link steps)", placeholder: "https://", width: "min-w-[160px] flex-[2]" },
];

const STARTER: Step[] = [
  { id: "a", title: "What are your goals for the next 90 days?", kind: "question" },
  { id: "b", title: "Who should we contact day to day? (name, email, phone)", kind: "question" },
  { id: "c", title: "Share your logo and brand colours", kind: "question", help: "Paste a Google Drive or Dropbox link." },
  { id: "d", title: "Book your kick-off call", kind: "link", url: "https://" },
  { id: "e", title: "Give us access to your ad account and website", kind: "task" },
];

export default async function OnboardingPage() {
  const ws = await getWorkspace();
  const supabase = await createClient();
  const [{ data: list }, { data: templates }, contacts] = await Promise.all([
    supabase.from("onboardings").select("id, title, status, steps, sent_at, completed_at, created_at, contacts(first_name, last_name, email)").eq("account_id", ws.account.id).order("created_at", { ascending: false }).limit(200),
    supabase.from("onboarding_templates").select("id, name, steps").eq("account_id", ws.account.id).order("created_at"),
    contactOptions(ws.account.id),
  ]);
  return (
    <Page>
      <PageHeader title="Client onboarding" subtitle="A checklist new clients fill in on their own page: questions, tasks and links. You see their answers here, and they're tagged when it's done." />
      {templates?.length ? (
        <ActionForm action={startOnboarding} className="card flex flex-wrap items-end gap-3 p-4">
          <Field label="Client" className="flex-[2_1_220px]">
            <select name="contact_id" required defaultValue="" className="field">
              <option value="" disabled>
                Pick a contact
              </option>
              {contacts.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.name}
                </option>
              ))}
            </select>
          </Field>
          <Field label="Checklist" className="flex-[2_1_200px]">
            <select name="template_id" className="field">
              {templates.map((t) => (
                <option key={t.id} value={t.id}>
                  {t.name}
                </option>
              ))}
            </select>
          </Field>
          <label className="flex min-h-10 items-center gap-2 text-[13.5px]">
            <input type="checkbox" name="send" defaultChecked /> Email them the link
          </label>
          <SubmitButton icon="send">Start onboarding</SubmitButton>
        </ActionForm>
      ) : null}

      {!list?.length ? (
        <EmptyState icon="onboarding" title="No clients onboarding yet">
          {templates?.length ? "Pick a client and a checklist above." : "Make your first checklist below, then send it to a new client."}
        </EmptyState>
      ) : (
        <Table head={["Client", "Checklist", "Progress", "Started", "Status"]}>
          {list.map((o) => {
            const c = o.contacts as unknown as { first_name: string | null; last_name: string | null; email: string | null } | null;
            const steps = o.steps as Step[];
            const done = steps.filter((s) => s.done).length;
            return (
              <tr key={o.id} className="hover:bg-surface/60">
                <Td>
                  <Link href={`/onboarding/${o.id}`} className="font-medium text-navy hover:text-brand">
                    {c ? [c.first_name, c.last_name].filter(Boolean).join(" ") || c.email : "Client"}
                  </Link>
                </Td>
                <Td>{o.title}</Td>
                <Td>
                  <div className="flex items-center gap-2">
                    <div className="h-1.5 w-24 overflow-hidden rounded-full bg-surface">
                      <div className="h-full rounded-full bg-brand" style={{ width: `${steps.length ? (done / steps.length) * 100 : 0}%` }} />
                    </div>
                    <span className="text-[12.5px] text-muted">
                      {done}/{steps.length}
                    </span>
                  </div>
                </Td>
                <Td className="text-muted">{fmtDate(o.created_at)}</Td>
                <Td>
                  <StatusPill status={o.status} text={o.status === "done" ? "Complete" : "In progress"} />
                </Td>
              </tr>
            );
          })}
        </Table>
      )}

      <div className="flex flex-col gap-3">
        <h2 className="text-[15px] font-semibold">Checklists</h2>
        {(templates ?? []).map((t) => (
          <details key={t.id} className="card p-4">
            <summary className="flex cursor-pointer list-none items-center justify-between text-[14px] font-semibold">
              {t.name}
              <span className="text-[12.5px] font-normal text-muted">{(t.steps as Step[]).length} steps</span>
            </summary>
            <ActionForm action={saveTemplate} className="mt-3 flex flex-col gap-3">
              <input type="hidden" name="id" value={t.id} />
              <Field label="Name">
                <input name="name" defaultValue={t.name} className="field" />
              </Field>
              <RowsEditor name="steps" columns={stepColumns} initial={t.steps as Record<string, unknown>[]} addLabel="Add a step" max={40} blank={{ title: "", kind: "task", help: "", url: "" }} />
              <div className="flex gap-2">
                <SubmitButton>Save</SubmitButton>
              </div>
            </ActionForm>
            <ActionForm action={deleteTemplate} className="mt-2">
              <input type="hidden" name="id" value={t.id} />
              <IconSubmit icon="trash" label="Delete checklist" className="text-muted hover:bg-bad-bg hover:text-bad" />
            </ActionForm>
          </details>
        ))}
        <details className="card p-4" open={!templates?.length}>
          <summary className="cursor-pointer list-none text-[14px] font-semibold">
            <span className="text-brand">+</span> New checklist
          </summary>
          <ActionForm action={saveTemplate} className="mt-3 flex flex-col gap-3">
            <Field label="Name">
              <input name="name" defaultValue={templates?.length ? "" : "New client onboarding"} placeholder="New client onboarding" className="field" />
            </Field>
            <RowsEditor name="steps" columns={stepColumns} initial={templates?.length ? [] : (STARTER as unknown as Record<string, unknown>[])} addLabel="Add a step" max={40} blank={{ title: "", kind: "task", help: "", url: "" }} />
            <div>
              <SubmitButton icon="plus">Save checklist</SubmitButton>
            </div>
          </ActionForm>
        </details>
      </div>
    </Page>
  );
}
