import "server-only";
import type { SupabaseClient } from "@supabase/supabase-js";
import { open } from "./secret-box";

// Card payments through each workspace's own Stripe account. The workspace pastes its Stripe secret key
// in Payments > Settings; it's stored sealed and only read here. No webhook is needed: when the payer
// comes back from Stripe we ask Stripe whether the session was paid, and the clock re-checks open
// sessions every few minutes in case they closed the tab.

const API = "https://api.stripe.com/v1";

export async function stripeKey(admin: SupabaseClient, accountId: string): Promise<string | null> {
  const { data } = await admin.from("payment_settings").select("stripe_key_sealed").eq("account_id", accountId).maybeSingle();
  if (!data?.stripe_key_sealed) return null;
  try {
    return open(data.stripe_key_sealed as string);
  } catch {
    return null;
  }
}

function form(obj: Record<string, string | number | undefined>) {
  const f = new URLSearchParams();
  for (const [k, v] of Object.entries(obj)) if (v !== undefined && v !== "") f.set(k, String(v));
  return f;
}

async function call<T>(key: string, path: string, init?: { method?: string; body?: URLSearchParams }): Promise<T> {
  const res = await fetch(`${API}${path}`, {
    method: init?.method ?? "GET",
    headers: { authorization: `Bearer ${key}`, ...(init?.body ? { "content-type": "application/x-www-form-urlencoded" } : {}) },
    body: init?.body,
    cache: "no-store",
    signal: AbortSignal.timeout(20_000),
  });
  const data = (await res.json().catch(() => ({}))) as T & { error?: { message?: string } };
  if (!res.ok) throw new Error(data.error?.message ?? `Stripe error ${res.status}`);
  return data;
}

/** Checks a key works (used when it's saved). */
export async function checkKey(key: string) {
  if (!/^(sk|rk)_(live|test)_[A-Za-z0-9]{10,}$/.test(key)) throw new Error("That doesn't look like a Stripe secret key. It starts with sk_live_ or sk_test_.");
  await call(key, "/balance");
}

export async function createCheckout(key: string, o: { amountPence: number; currency: string; name: string; email?: string | null; successUrl: string; cancelUrl: string; metadata: Record<string, string> }) {
  const body = form({
    mode: "payment",
    success_url: o.successUrl,
    cancel_url: o.cancelUrl,
    "line_items[0][quantity]": 1,
    "line_items[0][price_data][currency]": o.currency.toLowerCase(),
    "line_items[0][price_data][unit_amount]": o.amountPence,
    "line_items[0][price_data][product_data][name]": o.name.slice(0, 250),
    customer_email: o.email ?? undefined,
  });
  for (const [k, v] of Object.entries(o.metadata)) body.set(`metadata[${k}]`, v);
  return call<{ id: string; url: string }>(key, "/checkout/sessions", { method: "POST", body });
}

export type StripeSession = { id: string; payment_status: string; status: string; amount_total: number; currency: string; payment_intent: string | null; customer_details?: { email?: string; name?: string; phone?: string } | null; metadata?: Record<string, string> };

export async function getSession(key: string, id: string) {
  return call<StripeSession>(key, `/checkout/sessions/${encodeURIComponent(id)}`);
}

export async function refund(key: string, paymentIntent: string) {
  return call<{ id: string; status: string }>(key, "/refunds", { method: "POST", body: form({ payment_intent: paymentIntent }) });
}
