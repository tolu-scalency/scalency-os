import type { Metadata } from "next";
import Link from "next/link";
import { ActionForm, SubmitButton } from "@/components/action-form";
import { Page, PageHeader } from "@/components/ui";
import { EmptyState } from "@/components/states";
import { SetupNote, Stats, StatusPill, Table, Td, fmtDate } from "@/components/kit";
import { contactOptions, getWorkspace } from "@/lib/data";
import { createClient } from "@/lib/supabase/server";
import { money } from "@/lib/money";
import { createInvoice } from "./actions";
import { InvoiceFields, PaymentTabs } from "./shared";

export const metadata: Metadata = { title: "Invoices" };

export default async function InvoicesPage(props: PageProps<"/payments">) {
  const show = String((await props.searchParams).show ?? "all");
  const ws = await getWorkspace();
  const supabase = await createClient();
  const today = new Date().toISOString().slice(0, 10);
  const monthStart = new Date(new Date().getFullYear(), new Date().getMonth(), 1).toISOString();
  let q = supabase.from("invoices").select("id, number, title, total_pence, currency, status, due_on, created_at, recurring, contacts(first_name, last_name, email)").eq("account_id", ws.account.id).order("created_at", { ascending: false }).limit(200);
  if (show === "open") q = q.eq("status", "sent");
  if (show === "overdue") q = q.eq("status", "sent").lt("due_on", today);
  if (show === "paid") q = q.eq("status", "paid");
  if (show === "draft") q = q.eq("status", "draft");
  const [{ data: invoices }, { data: open }, { data: paid }, contacts, { data: settings }] = await Promise.all([
    q,
    supabase.from("invoices").select("total_pence, due_on").eq("account_id", ws.account.id).eq("status", "sent"),
    supabase.from("payments").select("amount_pence").eq("account_id", ws.account.id).eq("status", "paid").gte("paid_at", monthStart),
    contactOptions(ws.account.id),
    supabase.from("payment_settings").select("currency, stripe_ready, bank_details").eq("account_id", ws.account.id).maybeSingle(),
  ]);
  const cur = settings?.currency ?? "GBP";
  const outstanding = (open ?? []).reduce((s, i) => s + i.total_pence, 0);
  const overdue = (open ?? []).filter((i) => i.due_on && i.due_on < today);

  return (
    <Page>
      <PageHeader title="Payments" subtitle="Send invoices, take card payments and see what's been paid." />
      <PaymentTabs active="/payments" />
      {!settings?.stripe_ready && !settings?.bank_details && (
        <SetupNote>
          Before sending invoices, add your bank details or connect Stripe for card payments in <Link href="/payments/settings" className="font-semibold underline">Payments settings</Link>.
        </SetupNote>
      )}
      <Stats
        items={[
          { label: "Outstanding", value: money(outstanding, cur), hint: `${open?.length ?? 0} open invoices` },
          { label: "Overdue", value: money(overdue.reduce((s, i) => s + i.total_pence, 0), cur), hint: `${overdue.length} invoices` },
          { label: "Paid this month", value: money((paid ?? []).reduce((s, p) => s + p.amount_pence, 0), cur) },
          { label: "Card payments", value: settings?.stripe_ready ? "On" : "Off", hint: settings?.stripe_ready ? "Stripe connected" : "Connect Stripe in settings" },
        ]}
      />

      <details className="card group p-4" open={!invoices?.length}>
        <summary className="cursor-pointer list-none text-[14.5px] font-semibold">
          <span className="text-brand">+</span> New invoice
        </summary>
        {contacts.length === 0 ? (
          <p className="mt-3 text-[13.5px] text-muted">Add a contact first, then you can invoice them.</p>
        ) : (
          <ActionForm action={createInvoice} className="mt-4 flex flex-col gap-4">
            <InvoiceFields contacts={contacts} currency={cur} />
            <div>
              <SubmitButton icon="plus" pendingText="Creating…">
                Create invoice
              </SubmitButton>
            </div>
          </ActionForm>
        )}
      </details>

      <div className="flex flex-wrap gap-1.5 text-[13px]">
        {["all", "draft", "open", "overdue", "paid"].map((s) => (
          <Link key={s} href={s === "all" ? "/payments" : `/payments?show=${s}`} className={`rounded-full px-3 py-1 font-medium ${show === s ? "bg-navy text-white" : "bg-white text-muted ring-1 ring-line hover:text-navy"}`}>
            {s === "all" ? "All" : s.charAt(0).toUpperCase() + s.slice(1)}
          </Link>
        ))}
      </div>

      {!invoices?.length ? (
        <EmptyState icon="card" title="No invoices here">
          Create an invoice above. The client gets a link where they can see it and pay by card or bank transfer.
        </EmptyState>
      ) : (
        <Table head={["Invoice", "Client", "Amount", "Due", "Status"]}>
          {invoices.map((i) => {
            const c = i.contacts as unknown as { first_name: string | null; last_name: string | null; email: string | null } | null;
            const late = i.status === "sent" && i.due_on && i.due_on < today;
            return (
              <tr key={i.id} className="hover:bg-surface/60">
                <Td>
                  <Link href={`/payments/invoices/${i.id}`} className="font-medium text-navy hover:text-brand">
                    {i.number}
                  </Link>
                  {i.title && <div className="text-[12.5px] text-muted">{i.title}</div>}
                </Td>
                <Td>{c ? [c.first_name, c.last_name].filter(Boolean).join(" ") || c.email : "No contact"}</Td>
                <Td className="font-medium">
                  {money(i.total_pence, i.currency)}
                  {i.recurring && <span className="ml-1 text-[12px] text-muted">/ {i.recurring}</span>}
                </Td>
                <Td className={late ? "font-medium text-bad" : "text-muted"}>{fmtDate(i.due_on)}</Td>
                <Td>
                  <StatusPill status={late ? "failed" : i.status} text={late ? "Overdue" : undefined} />
                </Td>
              </tr>
            );
          })}
        </Table>
      )}
    </Page>
  );
}
