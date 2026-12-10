import type { Metadata } from "next";
import Link from "next/link";
import { ActionForm, SubmitButton } from "@/components/action-form";
import { Page, PageHeader } from "@/components/ui";
import { EmptyState } from "@/components/states";
import { Field, StatusPill, Table, Td } from "@/components/kit";
import { getWorkspace } from "@/lib/data";
import { createClient } from "@/lib/supabase/server";
import { createSequence } from "../actions";
import { OutboundTabs } from "../shared";

export const metadata: Metadata = { title: "Cold email" };

export default async function Sequences() {
  const ws = await getWorkspace();
  const supabase = await createClient();
  const [{ data: seqs }, { data: enrol }] = await Promise.all([
    supabase.from("outbound_sequences").select("id, name, status, steps").eq("account_id", ws.account.id).order("created_at", { ascending: false }),
    supabase.from("outbound_enrolments").select("sequence_id, status, reply_kind, step").eq("account_id", ws.account.id),
  ]);
  const stat = (id: string) => {
    const e = (enrol ?? []).filter((x) => x.sequence_id === id);
    const contacted = e.filter((x) => x.step > 0).length;
    const replied = e.filter((x) => x.reply_kind && x.reply_kind !== "out_of_office").length;
    return { total: e.length, active: e.filter((x) => x.status === "active").length, contacted, replied, interested: e.filter((x) => x.reply_kind === "interested" || x.reply_kind === "question").length };
  };
  return (
    <Page>
      <PageHeader title="Outbound" subtitle="Sequences of up to 6 emails. The AI writes each one for that business, and a reply stops the sequence for that lead." />
      <OutboundTabs active="/outbound/sequences" />
      <ActionForm action={createSequence} className="card flex flex-wrap items-end gap-3 p-4">
        <Field label="Name" className="flex-[1_1_200px]">
          <input name="name" required placeholder="Dentists, Yorkshire" className="field" />
        </Field>
        <Field label="What you offer (the AI uses this)" className="flex-[3_1_320px]">
          <input name="offer" placeholder="We answer every enquiry in seconds with an AI front desk and book them in, for a monthly fee." className="field" />
        </Field>
        <SubmitButton icon="plus">New sequence</SubmitButton>
      </ActionForm>
      {!seqs?.length ? (
        <EmptyState icon="send" title="No sequences yet">
          Create one above. It starts with 3 proven emails you can edit, then add leads to it from the lead finder.
        </EmptyState>
      ) : (
        <Table head={["Sequence", "Emails", "Leads", "Contacted", "Replies", "Interested", "Status"]}>
          {seqs.map((s) => {
            const t = stat(s.id);
            return (
              <tr key={s.id} className="hover:bg-surface/60">
                <Td>
                  <Link href={`/outbound/sequences/${s.id}`} className="font-medium text-navy hover:text-brand">
                    {s.name}
                  </Link>
                </Td>
                <Td>{(s.steps as unknown[]).length}</Td>
                <Td>
                  {t.total}
                  {t.active > 0 && <span className="text-muted"> ({t.active} active)</span>}
                </Td>
                <Td>{t.contacted}</Td>
                <Td>
                  {t.replied}
                  {t.contacted > 0 && <span className="text-muted"> ({Math.round((t.replied / t.contacted) * 100)}%)</span>}
                </Td>
                <Td>{t.interested}</Td>
                <Td>
                  <StatusPill status={s.status} />
                </Td>
              </tr>
            );
          })}
        </Table>
      )}
    </Page>
  );
}
