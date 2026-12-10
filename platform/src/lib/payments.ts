import "server-only";
import type { SupabaseClient } from "@supabase/supabase-js";
import { appUrl, money } from "./money";
import { logActivity, queueMessage, tagContact, upsertContact } from "./growth";
import { getSession, stripeKey, type StripeSession } from "./stripe";

// Invoices, payment links and payments: recording a payment, sending invoices, recurring invoices,
// overdue reminders and re-checking Stripe sessions. Used by the app, the public pay pages and the clock.

export const invoiceUrl = (key: string) => `${appUrl()}/go/invoice/${key}`;
export const payLinkUrl = (key: string) => `${appUrl()}/go/pay/${key}`;

/** Records a paid Stripe session once (safe to call twice). Returns true when it was paid. */
export async function recordStripe(admin: SupabaseClient, accountId: string, s: StripeSession): Promise<boolean> {
  if (s.payment_status !== "paid") return false;
  const { data: seen } = await admin.from("payments").select("id").eq("stripe_session_id", s.id).maybeSingle();
  if (seen) return true;
  const invoiceId = s.metadata?.invoice_id || null;
  const linkId = s.metadata?.link_id || null;
  let contactId: string | null = s.metadata?.contact_id || null;

  if (linkId && !contactId && s.customer_details?.email) {
    contactId = await upsertContact(admin, accountId, { email: s.customer_details.email, phone: s.customer_details.phone, name: s.customer_details.name, source: "Payment link" });
  }
  const { error } = await admin.from("payments").insert({
    account_id: accountId,
    contact_id: contactId,
    invoice_id: invoiceId,
    link_id: linkId,
    amount_pence: s.amount_total,
    currency: s.currency.toUpperCase(),
    method: "stripe",
    stripe_session_id: s.id,
    stripe_payment_intent: s.payment_intent,
  });
  if (error) return true; // already recorded by a parallel run
  const { data: settings } = await admin.from("payment_settings").select("tag_on_paid").eq("account_id", accountId).maybeSingle();
  if (invoiceId) {
    const { data: inv } = await admin.from("invoices").update({ status: "paid", paid_at: new Date().toISOString() }).eq("id", invoiceId).eq("account_id", accountId).select("number").maybeSingle();
    if (contactId) await logActivity(admin, accountId, contactId, "payment", `Paid invoice ${inv?.number ?? ""}: ${money(s.amount_total, s.currency.toUpperCase())} by card`);
  }
  if (linkId) {
    const { data: link } = await admin.from("payment_links").select("title, tag_on_pay").eq("id", linkId).maybeSingle();
    if (contactId) {
      await logActivity(admin, accountId, contactId, "payment", `Paid ${money(s.amount_total, s.currency.toUpperCase())} for ${link?.title ?? "a payment link"}`);
      await tagContact(admin, accountId, contactId, link?.tag_on_pay);
    }
  }
  if (contactId) await tagContact(admin, accountId, contactId, settings?.tag_on_paid);
  return true;
}

/** Marks an invoice paid by hand (bank transfer, cash) and records the payment. */
export async function markInvoicePaid(admin: SupabaseClient, accountId: string, invoiceId: string, method: "bank" | "cash" | "other", reference: string | null) {
  const { data: inv } = await admin.from("invoices").select("id, number, contact_id, total_pence, currency, status").eq("id", invoiceId).eq("account_id", accountId).maybeSingle();
  if (!inv) return "That invoice no longer exists.";
  if (inv.status === "paid") return null;
  await admin.from("payments").insert({ account_id: accountId, contact_id: inv.contact_id, invoice_id: inv.id, amount_pence: inv.total_pence, currency: inv.currency, method, reference });
  await admin.from("invoices").update({ status: "paid", paid_at: new Date().toISOString() }).eq("id", inv.id);
  if (inv.contact_id) {
    await logActivity(admin, accountId, inv.contact_id, "payment", `Invoice ${inv.number} marked as paid (${method})`);
    const { data: settings } = await admin.from("payment_settings").select("tag_on_paid").eq("account_id", accountId).maybeSingle();
    await tagContact(admin, accountId, inv.contact_id, settings?.tag_on_paid);
  }
  return null;
}

/** Emails an invoice link to its contact. */
export async function emailInvoice(admin: SupabaseClient, accountId: string, invoiceId: string, reminder = false): Promise<string | null> {
  const { data: inv } = await admin.from("invoices").select("id, number, contact_id, total_pence, currency, due_on, public_key, title").eq("id", invoiceId).eq("account_id", accountId).maybeSingle();
  if (!inv) return "That invoice no longer exists.";
  if (!inv.contact_id) return "Pick a contact for this invoice first.";
  const { data: acc } = await admin.from("accounts").select("name").eq("id", accountId).single();
  const due = inv.due_on ? ` It's due on ${new Date(inv.due_on).toLocaleDateString("en-GB", { day: "numeric", month: "long", year: "numeric" })}.` : "";
  const body = reminder
    ? `Hi {{first_name}},\n\nA friendly reminder that invoice ${inv.number} for ${money(inv.total_pence, inv.currency)} is still open.${due}\n\nYou can view and pay it here:\n${invoiceUrl(inv.public_key)}\n\nThanks,\n${acc?.name ?? ""}`
    : `Hi {{first_name}},\n\nHere's invoice ${inv.number}${inv.title ? ` for ${inv.title}` : ""}: ${money(inv.total_pence, inv.currency)}.${due}\n\nView and pay it here:\n${invoiceUrl(inv.public_key)}\n\nThanks,\n${acc?.name ?? ""}`;
  const r = await queueMessage(admin, { accountId, contactId: inv.contact_id, channel: "email", subject: `${reminder ? "Reminder: " : ""}Invoice ${inv.number} from ${acc?.name ?? "us"}`, body });
  if (r.skipped) return `It couldn't be emailed: ${r.skipped.toLowerCase()}.`;
  await admin.from("invoices").update(reminder ? { reminded_at: new Date().toISOString() } : { status: "sent", sent_at: new Date().toISOString() }).eq("id", inv.id).neq("status", "paid");
  await logActivity(admin, accountId, inv.contact_id, "invoice", `${reminder ? "Reminder sent for" : "Sent"} invoice ${inv.number} (${money(inv.total_pence, inv.currency)})`);
  return null;
}

const addInterval = (d: Date, every: string) => {
  const n = new Date(d);
  if (every === "year") n.setUTCFullYear(n.getUTCFullYear() + 1);
  else n.setUTCMonth(n.getUTCMonth() + 1);
  return n;
};

/** Clock jobs: new invoices for retainers that are due, overdue reminders, and open Stripe sessions. */
export async function runPayments(admin: SupabaseClient) {
  const today = new Date().toISOString().slice(0, 10);
  const minute = new Date().getUTCMinutes();

  // Recurring invoices: copy the template invoice when its next date comes round, then email it.
  if (minute % 15 === 3) {
    const { data: due } = await admin.from("invoices").select("*").not("recurring", "is", null).neq("status", "void").lte("next_issue_on", today).limit(25);
    for (const t of due ?? []) {
      const { data: number } = await admin.rpc("next_invoice_number", { target: t.account_id });
      const dueOn = new Date(Date.now() + 14 * 86400000).toISOString().slice(0, 10);
      const { data: copy } = await admin
        .from("invoices")
        .insert({ account_id: t.account_id, contact_id: t.contact_id, number, title: t.title, items: t.items, total_pence: t.total_pence, currency: t.currency, notes: t.notes, due_on: dueOn, parent_id: t.id, status: "draft" })
        .select("id")
        .single();
      await admin.from("invoices").update({ next_issue_on: addInterval(new Date(t.next_issue_on), t.recurring).toISOString().slice(0, 10) }).eq("id", t.id);
      if (copy) await emailInvoice(admin, t.account_id, copy.id);
    }
  }

  // Overdue reminders: once, 3 days after the due date, then every 7 days.
  if (minute === 9) {
    const { data: overdue } = await admin
      .from("invoices")
      .select("id, account_id, due_on, reminded_at")
      .eq("status", "sent")
      .lt("due_on", new Date(Date.now() - 3 * 86400000).toISOString().slice(0, 10))
      .or(`reminded_at.is.null,reminded_at.lt.${new Date(Date.now() - 7 * 86400000).toISOString()}`)
      .limit(50);
    for (const inv of overdue ?? []) {
      const { data: s } = await admin.from("payment_settings").select("remind_overdue").eq("account_id", inv.account_id).maybeSingle();
      if (s && s.remind_overdue === false) continue;
      await emailInvoice(admin, inv.account_id, inv.id, true);
    }
  }

  // Stripe sessions the payer didn't come back from.
  if (minute % 5 === 1) {
    const since = new Date(Date.now() - 2 * 86400000).toISOString();
    const { data: open } = await admin.from("invoices").select("id, account_id, stripe_session_id").neq("status", "paid").not("stripe_session_id", "is", null).gte("updated_at", since).limit(30);
    for (const inv of open ?? []) {
      const key = await stripeKey(admin, inv.account_id);
      if (!key) continue;
      try {
        await recordStripe(admin, inv.account_id, await getSession(key, inv.stripe_session_id));
      } catch {
        /* try again next time */
      }
    }
  }
}
