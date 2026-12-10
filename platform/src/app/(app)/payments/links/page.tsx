import type { Metadata } from "next";
import { ActionForm, SubmitButton } from "@/components/action-form";
import { Page, PageHeader } from "@/components/ui";
import { EmptyState } from "@/components/states";
import { CopyLink } from "@/components/rows-editor";
import { Field, SetupNote, StatusPill, Table, Td } from "@/components/kit";
import { getWorkspace } from "@/lib/data";
import { createClient } from "@/lib/supabase/server";
import { CURRENCIES, money } from "@/lib/money";
import { payLinkUrl } from "@/lib/payments";
import { saveLink, toggleLink } from "../actions";
import { PaymentTabs } from "../shared";

export const metadata: Metadata = { title: "Payment links" };

export default async function LinksPage() {
  const ws = await getWorkspace();
  const supabase = await createClient();
  const [{ data }, { data: s }, { data: pays }] = await Promise.all([
    supabase.from("payment_links").select("*").eq("account_id", ws.account.id).order("created_at", { ascending: false }),
    supabase.from("payment_settings").select("currency, stripe_ready").eq("account_id", ws.account.id).maybeSingle(),
    supabase.from("payments").select("link_id, amount_pence").eq("account_id", ws.account.id).eq("status", "paid").not("link_id", "is", null),
  ]);
  const totals = new Map<string, { n: number; sum: number }>();
  for (const p of pays ?? []) {
    const t = totals.get(p.link_id) ?? { n: 0, sum: 0 };
    totals.set(p.link_id, { n: t.n + 1, sum: t.sum + p.amount_pence });
  }
  return (
    <Page>
      <PageHeader title="Payments" subtitle="Share a link and get paid by card. No website or invoice needed." />
      <PaymentTabs active="/payments/links" />
      {!s?.stripe_ready && <SetupNote>Payment links take card payments, so they need Stripe. Connect it in Payments, then Settings.</SetupNote>}
      <ActionForm action={saveLink} resetOnOk className="card flex flex-wrap items-end gap-3 p-4">
        <Field label="What it's for" className="flex-[2_1_220px]">
          <input name="title" required placeholder="Strategy session" className="field" />
        </Field>
        <Field label="Amount" className="flex-[1_1_110px]">
          <input name="amount" required inputMode="decimal" placeholder="197" className="field" />
        </Field>
        <Field label="Currency" className="flex-[0_1_100px]">
          <select name="currency" defaultValue={s?.currency ?? "GBP"} className="field">
            {CURRENCIES.map((c) => (
              <option key={c}>{c}</option>
            ))}
          </select>
        </Field>
        <Field label="Tag payers (optional)" hint="Starts any workflow for this tag." className="flex-[1_1_180px]">
          <input name="tag_on_pay" placeholder="Paid: strategy session" className="field" />
        </Field>
        <SubmitButton icon="plus">Create link</SubmitButton>
      </ActionForm>
      {!data?.length ? (
        <EmptyState icon="link" title="No payment links yet">
          Create one above, then share it in a message, on social or on a page. Payers are added to your contacts.
        </EmptyState>
      ) : (
        <Table head={["Link", "Amount", "Paid", "", ""]}>
          {data.map((l) => {
            const t = totals.get(l.id);
            return (
              <tr key={l.id}>
                <Td>
                  <div className="font-medium">{l.title}</div>
                  <div className="mt-1">
                    <CopyLink url={payLinkUrl(l.public_key)} />
                  </div>
                </Td>
                <Td>{money(l.amount_pence, l.currency)}</Td>
                <Td>{t ? `${t.n} · ${money(t.sum, l.currency)}` : "None yet"}</Td>
                <Td>
                  <StatusPill status={l.active ? "active" : "paused"} text={l.active ? "Live" : "Off"} />
                </Td>
                <Td className="text-right">
                  <ActionForm action={toggleLink}>
                    <input type="hidden" name="id" value={l.id} />
                    <input type="hidden" name="active" value={l.active ? "0" : "1"} />
                    <SubmitButton variant="ghost">{l.active ? "Turn off" : "Turn on"}</SubmitButton>
                  </ActionForm>
                </Td>
              </tr>
            );
          })}
        </Table>
      )}
    </Page>
  );
}
