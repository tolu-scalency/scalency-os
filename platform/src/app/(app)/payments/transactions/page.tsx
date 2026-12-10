import type { Metadata } from "next";
import { ActionForm, ConfirmSubmit } from "@/components/action-form";
import { Page, PageHeader } from "@/components/ui";
import { EmptyState } from "@/components/states";
import { Stats, StatusPill, Table, Td, fmtDate } from "@/components/kit";
import { getWorkspace } from "@/lib/data";
import { createClient } from "@/lib/supabase/server";
import { money } from "@/lib/money";
import { refundPayment } from "../actions";
import { PaymentTabs } from "../shared";

export const metadata: Metadata = { title: "Transactions" };

export default async function TransactionsPage() {
  const ws = await getWorkspace();
  const supabase = await createClient();
  const { data } = await supabase
    .from("payments")
    .select("id, amount_pence, currency, method, status, paid_at, reference, invoices(number), payment_links(title), contacts(first_name, last_name, email)")
    .eq("account_id", ws.account.id)
    .order("paid_at", { ascending: false })
    .limit(300);
  const paid = (data ?? []).filter((p) => p.status === "paid");
  const cur = data?.[0]?.currency ?? "GBP";
  return (
    <Page>
      <PageHeader title="Payments" subtitle="Every payment and refund." />
      <PaymentTabs active="/payments/transactions" />
      <Stats
        items={[
          { label: "Payments", value: paid.length },
          { label: "Total received", value: money(paid.reduce((s, p) => s + p.amount_pence, 0), cur) },
          { label: "By card", value: paid.filter((p) => p.method === "stripe").length },
          { label: "Refunds", value: (data ?? []).filter((p) => p.status === "refunded").length },
        ]}
      />
      {!data?.length ? (
        <EmptyState icon="pound" title="No payments yet">
          Payments show here when a client pays an invoice or a payment link, or when you mark an invoice as paid.
        </EmptyState>
      ) : (
        <Table head={["Date", "From", "For", "Amount", "Method", ""]}>
          {data.map((p) => {
            const c = p.contacts as unknown as { first_name: string | null; last_name: string | null; email: string | null } | null;
            const inv = p.invoices as unknown as { number: string } | null;
            const link = p.payment_links as unknown as { title: string } | null;
            return (
              <tr key={p.id}>
                <Td className="text-muted">{fmtDate(p.paid_at, true)}</Td>
                <Td>{c ? [c.first_name, c.last_name].filter(Boolean).join(" ") || c.email : "Unknown"}</Td>
                <Td>{inv ? `Invoice ${inv.number}` : link ? link.title : p.reference ?? ""}</Td>
                <Td className={p.status === "refunded" ? "text-bad line-through" : "font-medium"}>{money(p.amount_pence, p.currency)}</Td>
                <Td>{p.method === "stripe" ? "Card" : p.method === "bank" ? "Bank transfer" : p.method}</Td>
                <Td className="text-right">
                  {p.status === "refunded" ? (
                    <StatusPill status="refunded" />
                  ) : (
                    <ActionForm action={refundPayment}>
                      <input type="hidden" name="id" value={p.id} />
                      <ConfirmSubmit message={p.method === "stripe" ? "Refund this card payment? Stripe sends the money back to the card." : "Mark this payment as refunded? Send the money back yourself."}>Refund</ConfirmSubmit>
                    </ActionForm>
                  )}
                </Td>
              </tr>
            );
          })}
        </Table>
      )}
    </Page>
  );
}
