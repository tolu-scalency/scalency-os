import { LinkTabs } from "@/components/kit";
import { RowsEditor } from "@/components/rows-editor";
import { Field } from "@/components/kit";
import { CURRENCIES, dateFromToday, type LineItem } from "@/lib/money";

export function PaymentTabs({ active }: { active: string }) {
  return (
    <LinkTabs
      active={active}
      tabs={[
        { href: "/payments", label: "Invoices" },
        { href: "/payments/subscriptions", label: "Subscriptions" },
        { href: "/payments/links", label: "Payment links" },
        { href: "/payments/products", label: "Products" },
        { href: "/payments/transactions", label: "Transactions" },
        { href: "/payments/settings", label: "Settings" },
      ]}
    />
  );
}

export const itemColumns = [
  { key: "name", label: "Item", placeholder: "Website build", width: "min-w-[200px] flex-[3]" },
  { key: "qty", label: "Qty", type: "number" as const, width: "w-20" },
  { key: "price", label: "Price", placeholder: "250.00", width: "w-32" },
];

export const toRows = (items: LineItem[]) => items.map((i) => ({ name: i.name, qty: i.qty, price: (i.price_pence / 100).toFixed(2) }));

/** Contact, title, lines, due date, currency, repeat and notes: used for new and existing invoices. */
export function InvoiceFields({
  contacts,
  value,
  currency,
}: {
  contacts: { id: string; name: string }[];
  value?: { contact_id: string | null; title: string | null; items: LineItem[]; due_on: string | null; notes: string | null; recurring: string | null; currency: string };
  currency: string;
}) {
  return (
    <>
      <div className="grid gap-3 sm:grid-cols-2">
        <Field label="Bill to">
          <select name="contact_id" defaultValue={value?.contact_id ?? ""} className="field" required>
            <option value="" disabled>
              Pick a contact
            </option>
            {contacts.map((c) => (
              <option key={c.id} value={c.id}>
                {c.name}
              </option>
            ))}
          </select>
        </Field>
        <Field label="What it's for (optional)">
          <input name="title" defaultValue={value?.title ?? ""} placeholder="December retainer" className="field" />
        </Field>
      </div>
      <div className="flex flex-col gap-1.5">
        <span className="text-[13px] font-medium">Lines</span>
        <RowsEditor name="items" columns={itemColumns} initial={toRows(value?.items ?? [])} blank={{ name: "", qty: 1, price: "" }} />
      </div>
      <div className="grid gap-3 sm:grid-cols-3">
        <Field label="Due date">
          <input type="date" name="due_on" defaultValue={value?.due_on ?? dateFromToday(14)} className="field" />
        </Field>
        <Field label="Currency">
          <select name="currency" defaultValue={value?.currency ?? currency} className="field">
            {CURRENCIES.map((c) => (
              <option key={c}>{c}</option>
            ))}
          </select>
        </Field>
        <Field label="Repeat" hint="Repeating invoices are created and emailed automatically.">
          <select name="recurring" defaultValue={value?.recurring ?? ""} className="field">
            <option value="">Doesn&apos;t repeat</option>
            <option value="month">Every month</option>
            <option value="year">Every year</option>
          </select>
        </Field>
      </div>
      <Field label="Notes on the invoice (optional)">
        <textarea name="notes" rows={2} defaultValue={value?.notes ?? ""} placeholder="Thank you for your business." className="field" />
      </Field>
    </>
  );
}
