import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { ActionForm, ConfirmSubmit, SubmitButton } from "@/components/action-form";
import { Button, Page, PageHeader } from "@/components/ui";
import { CopyLink, RowsEditor } from "@/components/rows-editor";
import { Field, StatusPill, fmtDate } from "@/components/kit";
import { contactOptions, getWorkspace } from "@/lib/data";
import { createClient } from "@/lib/supabase/server";
import { CURRENCIES, money, type LineItem } from "@/lib/money";
import { markProposal, proposalUrl, saveProposal, sendProposal } from "../actions";
import { itemColumns, toRows } from "../../payments/shared";

export const metadata: Metadata = { title: "Proposal" };

export default async function ProposalPage(props: PageProps<"/contracts/[id]">) {
  const { id } = await props.params;
  if (!/^[0-9a-f-]{36}$/.test(id)) notFound();
  const ws = await getWorkspace();
  const supabase = await createClient();
  const [{ data: p }, contacts] = await Promise.all([supabase.from("proposals").select("*").eq("id", id).eq("account_id", ws.account.id).maybeSingle(), contactOptions(ws.account.id)]);
  if (!p) notFound();
  const locked = p.status === "accepted" || p.status === "declined";
  const url = await proposalUrl(p.public_key);
  return (
    <Page>
      <PageHeader
        title={
          <span className="flex items-center gap-2">
            {p.title} <StatusPill status={p.status} />
          </span>
        }
        subtitle={
          p.status === "accepted"
            ? `Accepted by ${p.signer_name} on ${fmtDate(p.signed_at, true)}`
            : p.status === "declined"
              ? `Declined${p.declined_reason ? `: ${p.declined_reason}` : ""}`
              : p.viewed_at
                ? `Opened ${fmtDate(p.viewed_at, true)}`
                : p.sent_at
                  ? `Sent ${fmtDate(p.sent_at, true)}, not opened yet`
                  : "Draft"
        }
        actions={<Button href="/contracts" icon="arrowLeft">All proposals</Button>}
      />
      <div className="grid gap-5 lg:grid-cols-[1fr_320px]">
        <ActionForm action={saveProposal} className="card flex flex-col gap-4 p-5">
          <input type="hidden" name="id" value={p.id} />
          <fieldset disabled={locked} className="flex flex-col gap-4">
            <div className="grid gap-3 sm:grid-cols-2">
              <Field label="Title">
                <input name="title" defaultValue={p.title} className="field" />
              </Field>
              <Field label="For">
                <select name="contact_id" defaultValue={p.contact_id ?? ""} className="field">
                  <option value="">Pick a contact</option>
                  {contacts.map((c) => (
                    <option key={c.id} value={c.id}>
                      {c.name}
                    </option>
                  ))}
                </select>
              </Field>
            </div>
            <Field label="Opening">
              <textarea name="intro" rows={4} defaultValue={p.intro ?? ""} className="field" />
            </Field>
            <div className="flex flex-col gap-1.5">
              <span className="text-[13px] font-medium">Sections</span>
              <RowsEditor name="sections" addLabel="Add a section" max={20} columns={[{ key: "heading", label: "Heading" }, { key: "body", label: "Text", type: "textarea" }]} initial={p.sections as Record<string, unknown>[]} blank={{ heading: "", body: "" }} />
            </div>
            <div className="flex flex-col gap-1.5">
              <span className="text-[13px] font-medium">Price</span>
              <RowsEditor name="items" columns={itemColumns} initial={toRows(p.items as LineItem[])} blank={{ name: "", qty: 1, price: "" }} />
              <div className="text-right text-[14px] font-semibold">Total {money(p.total_pence, p.currency)} (saved)</div>
            </div>
            <div className="grid gap-3 sm:grid-cols-3">
              <Field label="Currency">
                <select name="currency" defaultValue={p.currency} className="field">
                  {CURRENCIES.map((c) => (
                    <option key={c}>{c}</option>
                  ))}
                </select>
              </Field>
              <Field label="Valid until">
                <input type="date" name="valid_until" defaultValue={p.valid_until ?? ""} className="field" />
              </Field>
              <Field label="Tag when accepted" hint="Starts any workflow for this tag.">
                <input name="tag_on_accept" defaultValue={p.tag_on_accept ?? ""} placeholder="Client won" className="field" />
              </Field>
            </div>
            <Field label="Terms">
              <textarea name="terms" rows={3} defaultValue={p.terms ?? ""} className="field" />
            </Field>
            <label className="flex items-center gap-2 text-[13.5px]">
              <input type="checkbox" name="make_invoice" defaultChecked={p.make_invoice} />
              When accepted, create the invoice and show the client how to pay
            </label>
            {!locked && (
              <div>
                <SubmitButton>Save</SubmitButton>
              </div>
            )}
          </fieldset>
        </ActionForm>
        <aside className="flex flex-col gap-4">
          <div className="card flex flex-col gap-3 p-4">
            <div className="text-[13px] font-semibold">Client link</div>
            <CopyLink url={url} />
            {!locked && (
              <ActionForm action={sendProposal}>
                <input type="hidden" name="id" value={p.id} />
                <SubmitButton icon="send" pendingText="Sending…" className="w-full">
                  {p.status === "draft" ? "Email it to the client" : "Email it again"}
                </SubmitButton>
              </ActionForm>
            )}
            {p.invoice_id && <Button href={`/payments/invoices/${p.invoice_id}`} icon="card">Open the invoice</Button>}
          </div>
          <div className="flex flex-wrap gap-2">
            <ActionForm action={markProposal}>
              <input type="hidden" name="id" value={p.id} />
              <input type="hidden" name="to" value="copy" />
              <SubmitButton variant="ghost" icon="copy">
                Duplicate
              </SubmitButton>
            </ActionForm>
            <ActionForm action={markProposal}>
              <input type="hidden" name="id" value={p.id} />
              <input type="hidden" name="to" value="delete" />
              <ConfirmSubmit message="Delete this proposal? The client link stops working.">Delete</ConfirmSubmit>
            </ActionForm>
          </div>
        </aside>
      </div>
    </Page>
  );
}
