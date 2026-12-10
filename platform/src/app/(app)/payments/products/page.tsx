import type { Metadata } from "next";
import { ActionForm, IconSubmit, SubmitButton } from "@/components/action-form";
import { Page, PageHeader } from "@/components/ui";
import { EmptyState } from "@/components/states";
import { Field, StatusPill, Table, Td } from "@/components/kit";
import { getWorkspace } from "@/lib/data";
import { createClient } from "@/lib/supabase/server";
import { money } from "@/lib/money";
import { saveProduct, toggleProduct } from "../actions";
import { PaymentTabs } from "../shared";

export const metadata: Metadata = { title: "Products" };

export default async function ProductsPage() {
  const ws = await getWorkspace();
  const supabase = await createClient();
  const [{ data }, { data: s }] = await Promise.all([
    supabase.from("products").select("*").eq("account_id", ws.account.id).order("created_at", { ascending: false }),
    supabase.from("payment_settings").select("currency").eq("account_id", ws.account.id).maybeSingle(),
  ]);
  const cur = s?.currency ?? "GBP";
  return (
    <Page>
      <PageHeader title="Payments" subtitle="Your services and prices, ready to use on invoices and proposals." />
      <PaymentTabs active="/payments/products" />
      <ActionForm action={saveProduct} resetOnOk className="card flex flex-wrap items-end gap-3 p-4">
        <Field label="Product or service" className="flex-[2_1_220px]">
          <input name="name" required placeholder="Monthly lead generation" className="field" />
        </Field>
        <Field label={`Price (${cur})`} className="flex-[1_1_120px]">
          <input name="price" required inputMode="decimal" placeholder="1500" className="field" />
        </Field>
        <Field label="Billed" className="flex-[1_1_140px]">
          <select name="interval" className="field">
            <option value="one_off">Once</option>
            <option value="month">Monthly</option>
            <option value="year">Yearly</option>
          </select>
        </Field>
        <Field label="Description (optional)" className="flex-[3_1_260px]">
          <input name="description" placeholder="What's included" className="field" />
        </Field>
        <SubmitButton icon="plus">Add product</SubmitButton>
      </ActionForm>
      {!data?.length ? (
        <EmptyState icon="tag" title="No products yet">
          Add the services you sell, so invoices and proposals use the same names and prices every time.
        </EmptyState>
      ) : (
        <Table head={["Product", "Price", "Status", ""]}>
          {data.map((p) => (
            <tr key={p.id}>
              <Td>
                <div className="font-medium">{p.name}</div>
                {p.description && <div className="text-[12.5px] text-muted">{p.description}</div>}
              </Td>
              <Td>
                {money(p.price_pence, cur)}
                {p.interval !== "one_off" && <span className="text-muted"> / {p.interval}</span>}
              </Td>
              <Td>
                <StatusPill status={p.active ? "active" : "paused"} text={p.active ? "Active" : "Hidden"} />
              </Td>
              <Td className="text-right">
                <div className="inline-flex gap-1">
                  <ActionForm action={toggleProduct}>
                    <input type="hidden" name="id" value={p.id} />
                    <input type="hidden" name="active" value={p.active ? "0" : "1"} />
                    <IconSubmit icon={p.active ? "eyeOff" : "eye"} label={p.active ? "Hide" : "Show"} className="text-muted hover:bg-surface" />
                  </ActionForm>
                  <ActionForm action={toggleProduct}>
                    <input type="hidden" name="id" value={p.id} />
                    <input type="hidden" name="delete" value="1" />
                    <IconSubmit icon="trash" label="Delete" className="text-muted hover:bg-bad-bg hover:text-bad" />
                  </ActionForm>
                </div>
              </Td>
            </tr>
          ))}
        </Table>
      )}
    </Page>
  );
}
