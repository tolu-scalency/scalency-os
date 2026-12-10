import type { Metadata } from "next";
import { ActionForm, SubmitButton } from "@/components/action-form";
import { Page, PageHeader } from "@/components/ui";
import { Field } from "@/components/kit";
import { getWorkspace } from "@/lib/data";
import { createClient } from "@/lib/supabase/server";
import { CURRENCIES } from "@/lib/money";
import { removeStripeKey, saveSettings, saveStripeKey } from "../actions";
import { PaymentTabs } from "../shared";

export const metadata: Metadata = { title: "Payment settings" };

export default async function PaymentSettingsPage() {
  const ws = await getWorkspace();
  const supabase = await createClient();
  const { data: s } = await supabase.from("payment_settings").select("business_name, address, vat_number, bank_details, currency, invoice_prefix, next_number, tag_on_paid, remind_overdue, stripe_ready").eq("account_id", ws.account.id).maybeSingle();
  return (
    <Page>
      <PageHeader title="Payments" subtitle="Your details on invoices, and how clients pay you." />
      <PaymentTabs active="/payments/settings" />
      <div className="grid gap-5 lg:grid-cols-[1fr_380px]">
        <ActionForm action={saveSettings} className="card flex flex-col gap-4 p-5">
          <div className="text-[15px] font-semibold">Invoice details</div>
          <div className="grid gap-3 sm:grid-cols-2">
            <Field label="Business name on invoices">
              <input name="business_name" defaultValue={s?.business_name ?? ws.account.name} className="field" />
            </Field>
            <Field label="VAT number (optional)">
              <input name="vat_number" defaultValue={s?.vat_number ?? ""} className="field" />
            </Field>
          </div>
          <Field label="Business address">
            <textarea name="address" rows={3} defaultValue={s?.address ?? ""} className="field" />
          </Field>
          <Field label="Bank details for transfers" hint="Shown on invoices so clients can pay by bank transfer.">
            <textarea name="bank_details" rows={3} defaultValue={s?.bank_details ?? ""} placeholder={"Account name\nSort code\nAccount number"} className="field" />
          </Field>
          <div className="grid gap-3 sm:grid-cols-3">
            <Field label="Currency">
              <select name="currency" defaultValue={s?.currency ?? "GBP"} className="field">
                {CURRENCIES.map((c) => (
                  <option key={c}>{c}</option>
                ))}
              </select>
            </Field>
            <Field label="Invoice prefix" hint={`Next: ${(s?.invoice_prefix ?? "INV")}-${String(s?.next_number ?? 1).padStart(4, "0")}`}>
              <input name="invoice_prefix" defaultValue={s?.invoice_prefix ?? "INV"} className="field" />
            </Field>
            <Field label="Tag when paid" hint="Starts any workflow for this tag.">
              <input name="tag_on_paid" defaultValue={s?.tag_on_paid ?? ""} placeholder="Paid" className="field" />
            </Field>
          </div>
          <label className="flex items-center gap-2 text-[13.5px]">
            <input type="checkbox" name="remind_overdue" defaultChecked={s?.remind_overdue ?? true} />
            Email a reminder 3 days after an invoice is overdue, then weekly
          </label>
          <div>
            <SubmitButton>Save</SubmitButton>
          </div>
        </ActionForm>

        <div className="card flex h-fit flex-col gap-3 p-5">
          <div className="text-[15px] font-semibold">Card payments (Stripe)</div>
          {s?.stripe_ready ? (
            <>
              <p className="text-[13.5px] text-muted">Stripe is connected. Clients can pay invoices and payment links by card, and the money goes to your Stripe account.</p>
              <ActionForm action={removeStripeKey}>
                <SubmitButton variant="ghost">Disconnect Stripe</SubmitButton>
              </ActionForm>
            </>
          ) : (
            <ActionForm action={saveStripeKey} className="flex flex-col gap-3">
              <p className="text-[13.5px] leading-relaxed text-muted">
                In Stripe, go to Developers, then API keys, and copy the <b>Secret key</b>. It&apos;s stored encrypted and only used to create payments and refunds.
              </p>
              <input name="stripe_key" type="password" autoComplete="off" required placeholder="sk_live_…" className="field" />
              <SubmitButton icon="lock" pendingText="Checking…">
                Connect Stripe
              </SubmitButton>
            </ActionForm>
          )}
        </div>
      </div>
    </Page>
  );
}
