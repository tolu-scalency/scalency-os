import "server-only";
import { createPublicKey, verify } from "node:crypto";

// The phone line behind Scalency (Telnyx). Customers never see Telnyx: they buy numbers, call
// and listen to recordings in Scalency. Without TELNYX_API_KEY everything runs in practice mode:
// sample numbers, pretend calls, nothing charged.
//
// Netlify settings (added by the Scalency team, never pasted in chat):
//   TELNYX_API_KEY               API key (Telnyx portal, API Keys)
//   TELNYX_PUBLIC_KEY            webhook signing public key (portal, Keys and Credentials, Public Key)
//   TELNYX_CALL_CONTROL_APP_ID   the Call Control application numbers are attached to (incoming calls)
//   TELNYX_CONNECTION_ID         the credential connection browsers call through (outgoing calls)
//   TELNYX_MESSAGING_PROFILE_ID  optional: lets bought numbers send texts
//   TELNYX_OUTBOUND_PROFILE_ID   optional: outbound voice profile for the connection
//   PHONE_SELF_SERVE             "true" lets every workspace buy real numbers (otherwise Scalency team only)
//   PHONE_PRICE_MARKUP           optional: shown price = phone line cost x this (default 1)

const API = "https://api.telnyx.com/v2";

export function phoneLive() {
  return Boolean(process.env.TELNYX_API_KEY);
}

export function callsLive() {
  return phoneLive() && Boolean(process.env.TELNYX_CONNECTION_ID);
}

export function markup() {
  const m = Number(process.env.PHONE_PRICE_MARKUP ?? "1");
  return Number.isFinite(m) && m >= 1 && m <= 20 ? m : 1;
}

type Json = Record<string, unknown>;

async function telnyx<T = Json>(path: string, init: { method?: string; body?: unknown } = {}, fetcher: typeof fetch = fetch): Promise<T> {
  const res = await fetcher(API + path, {
    method: init.method ?? "GET",
    headers: { authorization: `Bearer ${process.env.TELNYX_API_KEY}`, "content-type": "application/json", accept: "application/json" },
    body: init.body === undefined ? undefined : JSON.stringify(init.body),
    cache: "no-store",
  });
  const text = await res.text();
  const data = text ? (JSON.parse(text) as Json) : {};
  if (!res.ok) {
    const errs = (data.errors as { detail?: string; title?: string }[] | undefined) ?? [];
    throw new Error(errs[0]?.detail ?? errs[0]?.title ?? `Phone line error ${res.status}`);
  }
  return data as T;
}

// ---- Numbers ------------------------------------------------------------------------------------

export type NumberType = "local" | "mobile" | "toll_free" | "national";
export type FoundNumber = { number: string; area: string; type: NumberType; sms: boolean; monthly: number | null; upfront: number | null; currency: string };

export const COUNTRIES: { code: string; name: string; types: NumberType[] }[] = [
  { code: "GB", name: "United Kingdom", types: ["local", "mobile", "national", "toll_free"] },
  { code: "US", name: "United States", types: ["local", "toll_free"] },
  { code: "CA", name: "Canada", types: ["local", "toll_free"] },
  { code: "IE", name: "Ireland", types: ["local", "mobile"] },
  { code: "AU", name: "Australia", types: ["local", "mobile", "toll_free"] },
];

export function isCountry(c: string) {
  return COUNTRIES.some((x) => x.code === c);
}

function money(v: unknown) {
  const n = Number(v);
  return Number.isFinite(n) ? Math.round(n * markup() * 100) / 100 : null;
}

export async function searchNumbers(q: { country: string; type: NumberType; contains?: string; area?: string }, fetcher?: typeof fetch): Promise<FoundNumber[]> {
  const p = new URLSearchParams();
  p.set("filter[country_code]", q.country);
  p.set("filter[phone_number_type]", q.type);
  p.append("filter[features][]", "voice");
  p.set("filter[limit]", "18");
  if (q.contains) p.set("filter[phone_number][contains]", q.contains);
  if (q.area) p.set("filter[locality]", q.area);
  const res = await telnyx<{ data?: Json[] }>(`/available_phone_numbers?${p}`, {}, fetcher);
  return (res.data ?? []).map((d) => {
    const cost = (d.cost_information ?? {}) as Json;
    const region = ((d.region_information as Json[] | undefined) ?? []).map((r) => r.region_name as string).filter(Boolean);
    const features = ((d.features as Json[] | undefined) ?? []).map((f) => f.name as string);
    return {
      number: d.phone_number as string,
      area: region[0] ?? "",
      type: q.type,
      sms: features.includes("sms"),
      monthly: money(cost.monthly_cost),
      upfront: money(cost.upfront_cost),
      currency: (cost.currency as string) ?? "USD",
    };
  });
}

/** Orders a number and attaches it to Scalency's call handling. UK numbers can stay pending until the business address is approved. */
export async function orderNumber(number: string, fetcher?: typeof fetch) {
  const body: Json = { phone_numbers: [{ phone_number: number }] };
  if (process.env.TELNYX_CALL_CONTROL_APP_ID) body.connection_id = process.env.TELNYX_CALL_CONTROL_APP_ID;
  if (process.env.TELNYX_MESSAGING_PROFILE_ID) body.messaging_profile_id = process.env.TELNYX_MESSAGING_PROFILE_ID;
  const res = await telnyx<{ data: Json }>("/number_orders", { method: "POST", body }, fetcher);
  return { orderId: res.data.id as string, status: res.data.status === "success" ? ("active" as const) : ("pending" as const) };
}

export async function orderStatus(orderId: string, fetcher?: typeof fetch) {
  const res = await telnyx<{ data: Json }>(`/number_orders/${encodeURIComponent(orderId)}`, {}, fetcher);
  const s = res.data.status as string;
  return s === "success" ? "active" : s === "failure" || s === "cancelled" ? "failed" : "pending";
}

export async function numberId(number: string, fetcher?: typeof fetch) {
  const res = await telnyx<{ data?: Json[] }>(`/phone_numbers?filter[phone_number]=${encodeURIComponent(number)}`, {}, fetcher);
  return (res.data?.[0]?.id as string) ?? null;
}

export async function releaseNumber(id: string, fetcher?: typeof fetch) {
  await telnyx(`/phone_numbers/${encodeURIComponent(id)}`, { method: "DELETE" }, fetcher);
}

// ---- Browser phone ------------------------------------------------------------------------------

/** A login for a workspace's browsers, made once and reused. */
export async function createCredential(accountId: string, fetcher?: typeof fetch) {
  const res = await telnyx<{ data: Json }>("/telephony_credentials", { method: "POST", body: { connection_id: process.env.TELNYX_CONNECTION_ID, name: `scalency-${accountId}` } }, fetcher);
  return { credentialId: res.data.id as string, sipUsername: res.data.sip_username as string };
}

/** A short-lived token the browser uses to sign in to the phone line. */
export async function credentialToken(credentialId: string, fetcher: typeof fetch = fetch) {
  const res = await fetcher(`${API}/telephony_credentials/${encodeURIComponent(credentialId)}/token`, {
    method: "POST",
    headers: { authorization: `Bearer ${process.env.TELNYX_API_KEY}` },
    cache: "no-store",
  });
  if (!res.ok) throw new Error(`Phone line error ${res.status}`);
  return (await res.text()).trim();
}

// ---- Call control (used by the webhook) -----------------------------------------------------------

export async function callAction(callControlId: string, action: string, body: Json = {}, fetcher?: typeof fetch) {
  await telnyx(`/calls/${encodeURIComponent(callControlId)}/actions/${action}`, { method: "POST", body }, fetcher);
}

export function encodeState(callId: string) {
  return Buffer.from(callId, "utf8").toString("base64");
}

export function decodeState(state: unknown) {
  if (typeof state !== "string" || !state) return null;
  try {
    const v = Buffer.from(state, "base64").toString("utf8");
    return /^[0-9a-f-]{36}$/i.test(v) ? v : null;
  } catch {
    return null;
  }
}

// ---- Webhook signatures ---------------------------------------------------------------------------

const ED25519_SPKI_PREFIX = Buffer.from("302a300506032b6570032100", "hex");

/** Checks Telnyx's ed25519 signature over "timestamp|body", and that the timestamp is recent. */
export function verifySignature(rawBody: string, signature: string | null, timestamp: string | null, publicKey = process.env.TELNYX_PUBLIC_KEY, now = Date.now()) {
  if (!publicKey || !signature || !timestamp) return false;
  const ts = Number(timestamp);
  if (!Number.isFinite(ts) || Math.abs(now / 1000 - ts) > 300) return false;
  try {
    const raw = Buffer.from(publicKey, "base64");
    if (raw.length !== 32) return false;
    const key = createPublicKey({ key: Buffer.concat([ED25519_SPKI_PREFIX, raw]), format: "der", type: "spki" });
    return verify(null, Buffer.from(`${timestamp}|${rawBody}`, "utf8"), key, Buffer.from(signature, "base64"));
  } catch {
    return false;
  }
}

// ---- Practice mode ---------------------------------------------------------------------------------

/** Sample numbers from ranges set aside for drama and testing, so they can never ring anyone. */
export function practiceNumbers(q: { country: string; type: NumberType; contains?: string }): FoundNumber[] {
  const digits = (q.contains ?? "").replace(/\D/g, "").slice(-3);
  const make = (i: number) => {
    const tail = String((Number(digits || "0") * 7 + i * 37) % 1000).padStart(3, "0");
    if (q.country === "GB") {
      if (q.type === "mobile") return `+4477009000${tail.slice(-2)}`;
      if (q.type === "toll_free") return `+448081570${tail}`;
      if (q.type === "national") return `+443069990${tail}`;
      return `+442079460${tail}`;
    }
    if (q.country === "US" || q.country === "CA") return `+1${q.type === "toll_free" ? "800" : "212"}5550${tail.slice(-3)}`.slice(0, 12);
    if (q.country === "AU") return `+6125550${tail}${i}`.slice(0, 12);
    return `+3531555${tail}${i}`.slice(0, 13);
  };
  const seen = new Set<string>();
  const out: FoundNumber[] = [];
  for (let i = 0; out.length < 9 && i < 40; i++) {
    const n = make(i);
    if (seen.has(n)) continue;
    seen.add(n);
    out.push({ number: n, area: q.country === "GB" && q.type === "local" ? "London" : "", type: q.type, sms: q.type !== "toll_free", monthly: null, upfront: null, currency: "USD" });
  }
  return out;
}
