import type { Metadata } from "next";
import Link from "next/link";
import { Page, PageHeader } from "@/components/ui";
import { EmptyState } from "@/components/states";
import { Stats, StatusPill, Table, Td, fmtDate } from "@/components/kit";
import { getWorkspace } from "@/lib/data";
import { createClient } from "@/lib/supabase/server";
import { money } from "@/lib/money";
import { PaymentTabs } from "../shared";

export const metadata: Metadata = { title: "Subscriptions" };

// Retainers and memberships: invoices that repeat every month or year. Each one is copied and
// emailed automatically on its next date.
export default async function SubscriptionsPage() {
  const ws = await getWorkspace();
  const supabase = await createClient();
  const { data } = await supabase
    .from("invoices")
    .select("id, number, title, total_pence, currency, recurring, next_issue_on, status, contacts(first_name, last_name, email)")
    .eq("account_id", ws.account.id)
    .not("recurring", "is", null)
    .neq("status", "void")
    .order("next_issue_on");
  const monthly = (data ?? []).reduce((s, i) => s + (i.recurring === "year" ? Math.round(i.total_pence / 12) : i.total_pence), 0);
  return (
    <Page>
      <PageHeader title="Payments" subtitle="Retainers and memberships billed automatically." />
      <PaymentTabs active="/payments/subscriptions" />
      <Stats items={[{ label: "Active subscriptions", value: data?.length ?? 0 }, { label: "Monthly recurring", value: money(monthly, data?.[0]?.currency ?? "GBP"), hint: "Yearly plans counted per month" }]} />
      {!data?.length ? (
        <EmptyState icon="refresh" title="No subscriptions yet">
          Create an invoice and set Repeat to every month or every year. Scalency creates and emails the next one automatically.
        </EmptyState>
      ) : (
        <Table head={["Client", "Plan", "Amount", "Next invoice", ""]}>
          {data.map((i) => {
            const c = i.contacts as unknown as { first_name: string | null; last_name: string | null; email: string | null } | null;
            return (
              <tr key={i.id}>
                <Td className="font-medium">{c ? [c.first_name, c.last_name].filter(Boolean).join(" ") || c.email : "No contact"}</Td>
                <Td>{i.title || i.number}</Td>
                <Td>
                  {money(i.total_pence, i.currency)} / {i.recurring}
                </Td>
                <Td>{fmtDate(i.next_issue_on)}</Td>
                <Td className="text-right">
                  <StatusPill status="active" />{" "}
                  <Link href={`/payments/invoices/${i.id}`} className="ml-2 text-[13px] font-medium text-brand">
                    Manage
                  </Link>
                </Td>
              </tr>
            );
          })}
        </Table>
      )}
    </Page>
  );
}
