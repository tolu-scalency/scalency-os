import type { Metadata } from "next";
import Link from "next/link";
import { ActionForm, SubmitButton } from "@/components/action-form";
import { Page, PageHeader } from "@/components/ui";
import { EmptyState } from "@/components/states";
import { Field, LinkTabs, StatusPill, Table, Td, fmtDate } from "@/components/kit";
import { getWorkspace } from "@/lib/data";
import { createClient } from "@/lib/supabase/server";
import { createBroadcast } from "../marketing-actions";

export const metadata: Metadata = { title: "Campaigns" };

export default async function Campaigns(props: PageProps<"/campaigns">) {
  const channel = (await props.searchParams).channel === "sms" ? "sms" : "email";
  const ws = await getWorkspace();
  const supabase = await createClient();
  const { data } = await supabase.from("broadcasts").select("id, name, status, scheduled_at, total, queued, skipped, finished_at, created_at").eq("account_id", ws.account.id).eq("channel", channel).order("created_at", { ascending: false }).limit(100);
  return (
    <Page>
      <PageHeader title={channel === "email" ? "Email campaigns" : "Text campaigns"} subtitle={channel === "email" ? "Newsletters and offers to everyone, or to people with certain tags. Unsubscribe links are added for you." : "Bulk texts to a tag or everyone. Sent 8am to 9pm UK time only, with STOP opt-out added."} />
      <LinkTabs active={channel === "email" ? "/campaigns" : "/campaigns?channel=sms"} tabs={[{ href: "/campaigns", label: "Email" }, { href: "/campaigns?channel=sms", label: "Text" }]} />
      <ActionForm action={createBroadcast} className="card flex flex-wrap items-end gap-3 p-4">
        <input type="hidden" name="channel" value={channel} />
        <Field label="Name" className="flex-[1_1_200px]">
          <input name="name" required placeholder="December offer" className="field" />
        </Field>
        <Field label="What's it about? (the AI writes it)" className="flex-[3_1_320px]">
          <input name="brief" placeholder="20% off teeth whitening booked before 31 December, book online" className="field" />
        </Field>
        <SubmitButton icon="spark" pendingText="Writing…">
          New campaign
        </SubmitButton>
      </ActionForm>
      {!data?.length ? (
        <EmptyState icon={channel === "email" ? "mail" : "sms"} title="No campaigns yet">
          Create one above. You pick who gets it, send yourself a test, then send now or schedule it.
        </EmptyState>
      ) : (
        <Table head={["Campaign", "Status", "Sent to", "When"]}>
          {data.map((b) => (
            <tr key={b.id} className="hover:bg-surface/60">
              <Td>
                <Link href={`/campaigns/${b.id}`} className="font-medium text-navy hover:text-brand">
                  {b.name}
                </Link>
              </Td>
              <Td>
                <StatusPill status={b.status} />
              </Td>
              <Td>{b.status === "draft" ? "" : `${b.queued} of ${b.total}${b.skipped ? ` (${b.skipped} skipped)` : ""}`}</Td>
              <Td className="text-muted">{fmtDate(b.finished_at ?? b.scheduled_at ?? b.created_at, true)}</Td>
            </tr>
          ))}
        </Table>
      )}
    </Page>
  );
}
