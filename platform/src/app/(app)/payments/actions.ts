"use server";

import { refresh } from "next/cache";
import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import { adminClient } from "@/lib/admin";
import { can, getWorkspace } from "@/lib/data";
import { text, type ActionResult } from "@/lib/forms";
import { NO_ACCESS } from "@/lib/permissions";
import { cleanItems, toPence } from "@/lib/money";
import { seal } from "@/lib/secret-box";
import { checkKey, refund, stripeKey } from "@/lib/stripe";
import { emailInvoice, markInvoicePaid } from "@/lib/payments";

async function access() {
  const ws = await getWorkspace();
  if (!can(ws, "payments.manage")) return null;
  return ws;
}

const json = (fd: FormData, key: string) => {
  try {
    return JSON.parse(String(fd.get(key) ?? "[]"));
  } catch {
    return [];
  }
};

// ---- Settings ------------------------------------------------------------------------------------

export async function saveSettings(_p: ActionResult, fd: FormData): Promise<ActionResult> {
  const ws = await access();
  if (!ws) return { error: NO_ACCESS };
  const prefix = text(fd, "invoice_prefix", 10).toUpperCase() || "INV";
  if (!/^[A-Z0-9-]{1,10}$/.test(prefix)) return { error: "The invoice prefix can only use letters, numbers and dashes." };
  const row = {
    business_name: text(fd, "business_name", 120) || null,
    address: text(fd, "address", 400) || null,
    vat_number: text(fd, "vat_number", 40) || null,
    bank_details: text(fd, "bank_details", 600) || null,
    currency: text(fd, "currency", 3) || "GBP",
    invoice_prefix: prefix,
    tag_on_paid: text(fd, "tag_on_paid", 60) || null,
    remind_overdue: fd.get("remind_overdue") === "on",
  };
  const supabase = await createClient();
  const { data: has } = await supabase.from("payment_settings").select("account_id").eq("account_id", ws.account.id).maybeSingle();
  const { error } = has ? await supabase.from("payment_settings").update(row).eq("account_id", ws.account.id) : await supabase.from("payment_settings").insert({ account_id: ws.account.id, ...row });
  if (error) return { error: "We couldn't save the settings." };
  refresh();
  return { ok: "Saved." };
}

export async function saveStripeKey(_p: ActionResult, fd: FormData): Promise<ActionResult> {
  const ws = await access();
  if (!ws) return { error: NO_ACCESS };
  const admin = adminClient();
  if (!admin) return { error: "The server isn't fully set up (SUPABASE_SECRET_KEY)." };
  const key = text(fd, "stripe_key", 300);
  try {
    await checkKey(key);
  } catch (e) {
    return { error: e instanceof Error ? e.message : "Stripe didn't accept that key." };
  }
  await admin.from("payment_settings").upsert({ account_id: ws.account.id }, { onConflict: "account_id", ignoreDuplicates: true });
  const { error } = await admin.from("payment_settings").update({ stripe_key_sealed: seal(key), stripe_ready: true }).eq("account_id", ws.account.id);
  if (error) return { error: "We couldn't save the key." };
  refresh();
  return { ok: key.includes("_test_") ? "Stripe connected in test mode." : "Stripe connected." };
}

export async function removeStripeKey(): Promise<ActionResult> {
  const ws = await access();
  const admin = adminClient();
  if (!ws || !admin) return { error: NO_ACCESS };
  await admin.from("payment_settings").update({ stripe_key_sealed: null, stripe_ready: false }).eq("account_id", ws.account.id);
  refresh();
  return { ok: "Stripe disconnected." };
}

// ---- Invoices ------------------------------------------------------------------------------------

function invoiceFields(fd: FormData) {
  const { items, total } = cleanItems(json(fd, "items"));
  const due = text(fd, "due_on", 10);
  const recurring = text(fd, "recurring", 5);
  return {
    contact_id: text(fd, "contact_id", 40) || null,
    title: text(fd, "title", 160) || null,
    items,
    total_pence: total,
    currency: text(fd, "currency", 3) || "GBP",
    due_on: /^\d{4}-\d{2}-\d{2}$/.test(due) ? due : null,
    notes: text(fd, "notes", 2000) || null,
    recurring: recurring === "month" || recurring === "year" ? recurring : null,
  };
}

export async function createInvoice(_p: ActionResult, fd: FormData): Promise<ActionResult> {
  const ws = await access();
  if (!ws) return { error: NO_ACCESS };
  const f = invoiceFields(fd);
  if (!f.items.length) return { error: "Add at least one line with a name, quantity and price." };
  const supabase = await createClient();
  const { data: number, error: nErr } = await supabase.rpc("next_invoice_number", { target: ws.account.id });
  if (nErr || !number) return { error: "We couldn't number the invoice." };
  const { data, error } = await supabase
    .from("invoices")
    .insert({ account_id: ws.account.id, number, ...f, next_issue_on: f.recurring ? nextDate(f.recurring) : null })
    .select("id")
    .single();
  if (error || !data) return { error: "We couldn't create the invoice." };
  redirect(`/payments/invoices/${data.id}`);
}

const nextDate = (every: string) => {
  const d = new Date();
  if (every === "year") d.setFullYear(d.getFullYear() + 1);
  else d.setMonth(d.getMonth() + 1);
  return d.toISOString().slice(0, 10);
};

export async function updateInvoice(_p: ActionResult, fd: FormData): Promise<ActionResult> {
  const ws = await access();
  if (!ws) return { error: NO_ACCESS };
  const id = text(fd, "id", 40);
  const f = invoiceFields(fd);
  if (!f.items.length) return { error: "Add at least one line with a name, quantity and price." };
  const supabase = await createClient();
  const { data: cur } = await supabase.from("invoices").select("status, recurring, next_issue_on").eq("id", id).eq("account_id", ws.account.id).maybeSingle();
  if (!cur) return { error: "That invoice no longer exists." };
  if (cur.status === "paid" || cur.status === "void") return { error: "Paid and void invoices can't be changed." };
  const next = f.recurring ? (cur.recurring === f.recurring && cur.next_issue_on ? cur.next_issue_on : nextDate(f.recurring)) : null;
  const { error } = await supabase.from("invoices").update({ ...f, next_issue_on: next }).eq("id", id).eq("account_id", ws.account.id);
  if (error) return { error: "We couldn't save the invoice." };
  refresh();
  return { ok: "Saved." };
}

export async function sendInvoice(_p: ActionResult, fd: FormData): Promise<ActionResult> {
  const ws = await access();
  const admin = adminClient();
  if (!ws || !admin) return { error: NO_ACCESS };
  const err = await emailInvoice(admin, ws.account.id, text(fd, "id", 40), fd.get("reminder") === "1");
  if (err) return { error: err };
  refresh();
  return { ok: fd.get("reminder") === "1" ? "Reminder sent." : "Invoice sent." };
}

export async function markPaid(_p: ActionResult, fd: FormData): Promise<ActionResult> {
  const ws = await access();
  const admin = adminClient();
  if (!ws || !admin) return { error: NO_ACCESS };
  const method = text(fd, "method", 10);
  const err = await markInvoicePaid(admin, ws.account.id, text(fd, "id", 40), method === "cash" || method === "other" ? method : "bank", text(fd, "reference", 200) || null);
  if (err) return { error: err };
  refresh();
  return { ok: "Marked as paid." };
}

export async function setInvoiceStatus(_p: ActionResult, fd: FormData): Promise<ActionResult> {
  const ws = await access();
  if (!ws) return { error: NO_ACCESS };
  const id = text(fd, "id", 40);
  const to = text(fd, "to", 10);
  const supabase = await createClient();
  if (to === "delete") {
    const { error } = await supabase.from("invoices").delete().eq("id", id).eq("account_id", ws.account.id).eq("status", "draft");
    if (error) return { error: "Only draft invoices can be deleted." };
    redirect("/payments");
  }
  if (to === "stop") {
    await supabase.from("invoices").update({ recurring: null, next_issue_on: null }).eq("id", id).eq("account_id", ws.account.id);
    refresh();
    return { ok: "It won't repeat any more." };
  }
  if (to !== "void") return { error: "Unknown change." };
  await supabase.from("invoices").update({ status: "void", recurring: null, next_issue_on: null }).eq("id", id).eq("account_id", ws.account.id).neq("status", "paid");
  refresh();
  return { ok: "Invoice voided." };
}

// ---- Products ------------------------------------------------------------------------------------

export async function saveProduct(_p: ActionResult, fd: FormData): Promise<ActionResult> {
  const ws = await access();
  if (!ws) return { error: NO_ACCESS };
  const name = text(fd, "name", 120);
  const price = toPence(text(fd, "price", 20));
  const interval = text(fd, "interval", 10);
  if (!name) return { error: "Give the product a name." };
  if (price === null) return { error: "Enter a price, like 250 or 99.50." };
  const row = { name, description: text(fd, "description", 600) || null, price_pence: price, interval: ["month", "year"].includes(interval) ? interval : "one_off" };
  const id = text(fd, "id", 40);
  const supabase = await createClient();
  const { error } = id ? await supabase.from("products").update(row).eq("id", id).eq("account_id", ws.account.id) : await supabase.from("products").insert({ account_id: ws.account.id, ...row });
  if (error) return { error: "We couldn't save the product." };
  refresh();
  return { ok: "Product saved." };
}

export async function toggleProduct(_p: ActionResult, fd: FormData): Promise<ActionResult> {
  const ws = await access();
  if (!ws) return { error: NO_ACCESS };
  const supabase = await createClient();
  if (fd.get("delete") === "1") await supabase.from("products").delete().eq("id", text(fd, "id", 40)).eq("account_id", ws.account.id);
  else await supabase.from("products").update({ active: fd.get("active") === "1" }).eq("id", text(fd, "id", 40)).eq("account_id", ws.account.id);
  refresh();
  return {};
}

// ---- Payment links -------------------------------------------------------------------------------

export async function saveLink(_p: ActionResult, fd: FormData): Promise<ActionResult> {
  const ws = await access();
  if (!ws) return { error: NO_ACCESS };
  const title = text(fd, "title", 120);
  const amount = toPence(text(fd, "amount", 20));
  if (!title) return { error: "Say what the payment is for." };
  if (amount === null || amount < 50) return { error: "Enter an amount of at least 0.50." };
  const supabase = await createClient();
  const { error } = await supabase.from("payment_links").insert({
    account_id: ws.account.id,
    title,
    description: text(fd, "description", 600) || null,
    amount_pence: amount,
    currency: text(fd, "currency", 3) || "GBP",
    tag_on_pay: text(fd, "tag_on_pay", 60) || null,
  });
  if (error) return { error: "We couldn't create the link." };
  refresh();
  return { ok: "Payment link created." };
}

export async function toggleLink(_p: ActionResult, fd: FormData): Promise<ActionResult> {
  const ws = await access();
  if (!ws) return { error: NO_ACCESS };
  const supabase = await createClient();
  await supabase.from("payment_links").update({ active: fd.get("active") === "1" }).eq("id", text(fd, "id", 40)).eq("account_id", ws.account.id);
  refresh();
  return {};
}

// ---- Refunds -------------------------------------------------------------------------------------

export async function refundPayment(_p: ActionResult, fd: FormData): Promise<ActionResult> {
  const ws = await access();
  const admin = adminClient();
  if (!ws || !admin) return { error: NO_ACCESS };
  const { data: p } = await admin.from("payments").select("id, method, status, stripe_payment_intent, invoice_id").eq("id", text(fd, "id", 40)).eq("account_id", ws.account.id).maybeSingle();
  if (!p || p.status === "refunded") return { error: "That payment can't be refunded." };
  if (p.method === "stripe") {
    const key = await stripeKey(admin, ws.account.id);
    if (!key || !p.stripe_payment_intent) return { error: "Connect Stripe again to refund this card payment." };
    try {
      await refund(key, p.stripe_payment_intent);
    } catch (e) {
      return { error: e instanceof Error ? e.message : "Stripe couldn't refund it." };
    }
  }
  await admin.from("payments").update({ status: "refunded", refunded_at: new Date().toISOString() }).eq("id", p.id);
  if (p.invoice_id) await admin.from("invoices").update({ status: "sent", paid_at: null }).eq("id", p.invoice_id);
  refresh();
  return { ok: p.method === "stripe" ? "Refunded through Stripe." : "Marked as refunded. Send the money back yourself." };
}
