import type { Metadata } from "next";
import Link from "next/link";
import { ActionForm, SubmitButton } from "@/components/action-form";
import { Page, PageHeader } from "@/components/ui";
import { EmptyState } from "@/components/states";
import { Field, Stats, StatusPill, Table, Td, fmtDate } from "@/components/kit";
import { contactOptions, getWorkspace } from "@/lib/data";
import { createClient } from "@/lib/supabase/server";
import { money } from "@/lib/money";
import { createProposal } from "./actions";

export const metadata: Metadata = { title: "Proposals" };

export default async function ProposalsPage() {
  const ws = await getWorkspace();
  const supabase = await createClient();
  const [{ data }, contacts] = await Promise.all([
    supabase.from("proposals").select("id, title, status, total_pence, currency, sent_at, signed_at, viewed_at, created_at, contacts(first_name, last_name, email)").eq("account_id", ws.account.id).order("created_at", { ascending: false }).limit(200),
    contactOptions(ws.account.id),
  ]);
  const list = data ?? [];
  const sent = list.filter((p) => p.status !== "draft");
  const won = list.filter((p) => p.status === "accepted");
  return (
    <Page>
      <PageHeader title="Proposals" subtitle="Write a proposal with AI, send it, and let the client accept it online. Accepting can create the first invoice." />
      <Stats
        items={[
          { label: "Sent", value: sent.length },
          { label: "Opened", value: list.filter((p) => p.viewed_at).length },
          { label: "Accepted", value: won.length, hint: sent.length ? `${Math.round((won.length / sent.length) * 100)}% of sent` : undefined },
          { label: "Accepted value", value: money(won.reduce((s, p) => s + p.total_pence, 0), won[0]?.currency ?? "GBP") },
        ]}
      />
      <details className="card p-4" open={!list.length}>
        <summary className="cursor-pointer list-none text-[14.5px] font-semibold">
          <span className="text-brand">+</span> New proposal
        </summary>
        <ActionForm action={createProposal} className="mt-4 flex flex-col gap-3">
          <div className="grid gap-3 sm:grid-cols-2">
            <Field label="Title">
              <input name="title" required placeholder="Lead generation for Smith Dental" className="field" />
            </Field>
            <Field label="For">
              <select name="contact_id" defaultValue="" className="field">
                <option value="">Pick later</option>
                {contacts.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.name}
                  </option>
                ))}
              </select>
            </Field>
          </div>
          <Field label="What do they need? (optional)" hint="Write a few lines and the AI drafts the whole proposal with your products and prices. Leave it empty to start blank.">
            <textarea name="brief" rows={4} placeholder="Dental clinic in Leeds, 3 dentists. Misses calls at lunch and evenings. Wants more Invisalign consults. We'll set up the AI front desk, follow-ups and a monthly report." className="field" />
          </Field>
          <div>
            <SubmitButton icon="spark" pendingText="Writing…">
              Create proposal
            </SubmitButton>
          </div>
        </ActionForm>
      </details>
      {!list.length ? (
        <EmptyState icon="file" title="No proposals yet">
          Create one above. The client gets a link to read and accept it, and you see when they open it.
        </EmptyState>
      ) : (
        <Table head={["Proposal", "Client", "Value", "Sent", "Status"]}>
          {list.map((p) => {
            const c = p.contacts as unknown as { first_name: string | null; last_name: string | null; email: string | null } | null;
            return (
              <tr key={p.id} className="hover:bg-surface/60">
                <Td>
                  <Link href={`/contracts/${p.id}`} className="font-medium text-navy hover:text-brand">
                    {p.title}
                  </Link>
                </Td>
                <Td>{c ? [c.first_name, c.last_name].filter(Boolean).join(" ") || c.email : <span className="text-muted">Not set</span>}</Td>
                <Td className="font-medium">{money(p.total_pence, p.currency)}</Td>
                <Td className="text-muted">{fmtDate(p.sent_at)}</Td>
                <Td>
                  <StatusPill status={p.status} />
                </Td>
              </tr>
            );
          })}
        </Table>
      )}
    </Page>
  );
}
