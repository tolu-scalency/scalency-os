import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { ActionForm, ConfirmSubmit, SubmitButton } from "@/components/action-form";
import { Page, PageHeader, Button } from "@/components/ui";
import { CopyLink } from "@/components/rows-editor";
import { Field, StatusPill, fmtDate } from "@/components/kit";
import { contactOptions, getWorkspace } from "@/lib/data";
import { createClient } from "@/lib/supabase/server";
import { money, type LineItem } from "@/lib/money";
import { invoiceUrl } from "@/lib/payments";
import { markPaid, sendInvoice, setInvoiceStatus, updateInvoice } from "../../actions";
import { InvoiceFields } from "../../shared";

export const metadata: Metadata = { title: "Invoice" };

export default async function InvoicePage(props: PageProps<"/payments/invoices/[id]">) {
  const { id } = await props.params;
  if (!/^[0-9a-f-]{36}$/.test(id)) notFound();
  const ws = await getWorkspace();
  const supabase = await createClient();
  const [{ data: inv }, contacts, { data: pays }, { data: settings }] = await Promise.all([
    supabase.from("invoices").select("*").eq("id", id).eq("account_id", ws.account.id).maybeSingle(),
    contactOptions(ws.account.id),
    supabase.from("payments").select("id, amount_pence, currency, method, status, paid_at, reference").eq("invoice_id", id).order("paid_at", { ascending: false }),
    supabase.from("payment_settings").select("currency").eq("account_id", ws.account.id).maybeSingle(),
  ]);
  if (!inv) notFound();
  const editable = inv.status === "draft" || inv.status === "sent";
  const url = invoiceUrl(inv.public_key);

  return (
    <Page>
      <PageHeader
        title={
          <span className="flex items-center gap-2">
            Invoice {inv.number} <StatusPill status={inv.status} />
          </span>
        }
        subtitle={`${money(inv.total_pence, inv.currency)}${inv.recurring ? ` every ${inv.recurring}, next on ${fmtDate(inv.next_issue_on)}` : ""}${inv.paid_at ? ` · paid ${fmtDate(inv.paid_at)}` : inv.viewed_at ? ` · opened ${fmtDate(inv.viewed_at, true)}` : ""}`}
        actions={<Button href="/payments" icon="arrowLeft">All invoices</Button>}
      />

      <div className="grid gap-5 lg:grid-cols-[1fr_320px]">
        <div className="card p-5">
          {editable ? (
            <ActionForm action={updateInvoice} className="flex flex-col gap-4">
              <input type="hidden" name="id" value={inv.id} />
              <InvoiceFields contacts={contacts} currency={settings?.currency ?? "GBP"} value={{ contact_id: inv.contact_id, title: inv.title, items: inv.items as LineItem[], due_on: inv.due_on, notes: inv.notes, recurring: inv.recurring, currency: inv.currency }} />
              <div>
                <SubmitButton>Save changes</SubmitButton>
              </div>
            </ActionForm>
          ) : (
            <div className="flex flex-col gap-2 text-[14px]">
              {(inv.items as LineItem[]).map((l, i) => (
                <div key={i} className="flex justify-between border-b border-line py-2">
                  <span>
                    {l.name} × {l.qty}
                  </span>
                  <span className="font-medium">{money(l.qty * l.price_pence, inv.currency)}</span>
                </div>
              ))}
              <div className="flex justify-between pt-2 text-[16px] font-semibold">
                <span>Total</span>
                <span>{money(inv.total_pence, inv.currency)}</span>
              </div>
            </div>
          )}
        </div>

        <aside className="flex flex-col gap-4">
          <div className="card flex flex-col gap-3 p-4">
            <div className="text-[13px] font-semibold">Client link</div>
            <CopyLink url={url} />
            {editable && (
              <ActionForm action={sendInvoice}>
                <input type="hidden" name="id" value={inv.id} />
                {inv.status === "sent" && <input type="hidden" name="reminder" value="1" />}
                <SubmitButton icon="send" pendingText="Sending…" className="w-full">
                  {inv.status === "draft" ? "Email it to the client" : "Send a reminder"}
                </SubmitButton>
              </ActionForm>
            )}
          </div>

          {editable && (
            <div className="card p-4">
              <div className="mb-2 text-[13px] font-semibold">Paid another way?</div>
              <ActionForm action={markPaid} className="flex flex-col gap-2">
                <input type="hidden" name="id" value={inv.id} />
                <Field label="How">
                  <select name="method" className="field">
                    <option value="bank">Bank transfer</option>
                    <option value="cash">Cash</option>
                    <option value="other">Other</option>
                  </select>
                </Field>
                <input name="reference" placeholder="Reference (optional)" className="field" />
                <SubmitButton variant="ghost" icon="check">
                  Mark as paid
                </SubmitButton>
              </ActionForm>
            </div>
          )}

          {!!pays?.length && (
            <div className="card p-4 text-[13px]">
              <div className="mb-2 font-semibold">Payments</div>
              {pays.map((p) => (
                <div key={p.id} className="flex justify-between py-1">
                  <span className="text-muted">
                    {fmtDate(p.paid_at)} · {p.method}
                  </span>
                  <span className={p.status === "refunded" ? "text-bad line-through" : "font-medium"}>{money(p.amount_pence, p.currency)}</span>
                </div>
              ))}
            </div>
          )}

          <div className="flex flex-wrap gap-2">
            {inv.recurring && inv.status !== "void" && (
              <ActionForm action={setInvoiceStatus}>
                <input type="hidden" name="id" value={inv.id} />
                <input type="hidden" name="to" value="stop" />
                <SubmitButton variant="ghost">Stop repeating</SubmitButton>
              </ActionForm>
            )}
            {editable && inv.status !== "draft" && (
              <ActionForm action={setInvoiceStatus}>
                <input type="hidden" name="id" value={inv.id} />
                <input type="hidden" name="to" value="void" />
                <ConfirmSubmit message="Void this invoice? The client can no longer pay it.">Void</ConfirmSubmit>
              </ActionForm>
            )}
            {inv.status === "draft" && (
              <ActionForm action={setInvoiceStatus}>
                <input type="hidden" name="id" value={inv.id} />
                <input type="hidden" name="to" value="delete" />
                <ConfirmSubmit message="Delete this draft invoice?">Delete draft</ConfirmSubmit>
              </ActionForm>
            )}
          </div>
        </aside>
      </div>
    </Page>
  );
}
