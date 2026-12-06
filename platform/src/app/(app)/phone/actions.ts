"use server";

import { refresh } from "next/cache";
import { adminClient } from "@/lib/admin";
import { can, getWorkspace } from "@/lib/data";
import { isPlatformAdmin } from "@/lib/deliver";
import { normalisePhone } from "@/lib/forms";
import { createClient } from "@/lib/supabase/server";
import {
  callAction,
  callsLive,
  COUNTRIES,
  createCredential,
  credentialToken,
  encodeState,
  isCountry,
  numberId,
  orderNumber,
  phoneLive,
  practiceNumbers,
  releaseNumber,
  searchNumbers,
  type FoundNumber,
  type NumberType,
} from "@/lib/phone/telnyx";

type Result = { error?: string; ok?: string };
const NO_SETTINGS = "You don't have access to manage phone numbers. Ask the workspace owner.";
const NO_CALLS = "You don't have access to make calls. Ask the workspace owner.";
const TYPES: NumberType[] = ["local", "mobile", "toll_free", "national"];
const OUTCOMES = ["booked", "interested", "call_back", "not_interested", "voicemail", "wrong_number", "other"];

/** Real numbers cost money, so until billing is live only the Scalency team can buy them. */
function canBuyReal(email: string) {
  return phoneLive() && (process.env.PHONE_SELF_SERVE === "true" || isPlatformAdmin(email));
}

// ------------------------------------------------------------------ numbers

export async function findNumbers(q: { country: string; type: string; contains?: string; area?: string }): Promise<{ error?: string; numbers?: FoundNumber[]; practice?: boolean }> {
  const ws = await getWorkspace();
  if (!can(ws, "settings.manage")) return { error: NO_SETTINGS };
  const country = String(q.country ?? "").toUpperCase();
  const type = String(q.type ?? "") as NumberType;
  if (!isCountry(country)) return { error: "Choose a country." };
  if (!TYPES.includes(type) || !COUNTRIES.find((c) => c.code === country)!.types.includes(type)) return { error: "That kind of number isn't available in this country." };
  const contains = String(q.contains ?? "").replace(/\D/g, "").slice(0, 8) || undefined;
  const area = String(q.area ?? "").replace(/[^A-Za-z ,'-]/g, "").trim().slice(0, 40) || undefined;
  if (!canBuyReal(ws.userEmail)) return { numbers: practiceNumbers({ country, type, contains }), practice: true };
  try {
    return { numbers: await searchNumbers({ country, type, contains, area }), practice: false };
  } catch (e) {
    return { error: `We couldn't search for numbers: ${(e as Error).message}` };
  }
}

export async function buyNumber(input: { number: string; country: string; type: string; sms: boolean; monthly: number | null; currency: string; label: string; practice: boolean }): Promise<Result> {
  const ws = await getWorkspace();
  if (!can(ws, "settings.manage")) return { error: NO_SETTINGS };
  const admin = adminClient();
  if (!admin) return { error: "The server isn't set up yet." };
  const number = normalisePhone(String(input.number ?? ""));
  if (!number || number === "invalid") return { error: "That number isn't valid." };
  const country = String(input.country ?? "").toUpperCase();
  const type = String(input.type) as NumberType;
  if (!isCountry(country) || !TYPES.includes(type)) return { error: "Choose a country and kind of number." };
  const label = String(input.label ?? "").trim().slice(0, 60);

  const { count } = await admin.from("phone_numbers").select("id", { count: "exact", head: true }).eq("account_id", ws.account.id).neq("status", "released");
  if ((count ?? 0) >= 20) return { error: "A workspace can have up to 20 numbers. Release one first." };

  const real = !input.practice && canBuyReal(ws.userEmail);
  if (!input.practice && !real) return { error: "Buying real numbers isn't switched on for this workspace yet." };
  let order: { orderId: string; status: "active" | "pending" } | null = null;
  if (real) {
    try {
      order = await orderNumber(number);
    } catch (e) {
      return { error: `That number couldn't be bought: ${(e as Error).message}` };
    }
  }
  const { error } = await admin.from("phone_numbers").insert({
    account_id: ws.account.id,
    number,
    label: label || (real ? "Main line" : "Practice line"),
    country,
    number_type: type,
    can_sms: Boolean(input.sms),
    provider: real ? "telnyx" : "practice",
    provider_order_id: order?.orderId ?? null,
    status: order?.status ?? "active",
    monthly_cost: real && Number.isFinite(input.monthly) ? input.monthly : null,
    currency: /^[A-Z]{3}$/.test(input.currency) ? input.currency : "USD",
    bought_by: ws.userId,
  });
  if (error) return { error: error.code === "23505" ? "Someone already has that number." : "We couldn't save the number. Please try again." };
  refresh();
  return { ok: order?.status === "pending" ? "Ordered. The number goes live once the phone line approves it (UK numbers need the business address first)." : "Number added." };
}

export async function saveNumber(id: string, input: { label: string; record: boolean; forwardTo: string }): Promise<Result> {
  const ws = await getWorkspace();
  if (!can(ws, "settings.manage")) return { error: NO_SETTINGS };
  let forward: string | null = null;
  if (input.forwardTo.trim()) {
    const f = normalisePhone(input.forwardTo);
    if (!f || f === "invalid") return { error: "Enter the forwarding number with its country code, like +44 7700 900123." };
    forward = f;
  }
  const supabase = await createClient();
  const { error } = await supabase
    .from("phone_numbers")
    .update({ label: input.label.trim().slice(0, 60), record_calls: Boolean(input.record), forward_to: forward })
    .eq("id", id)
    .eq("account_id", ws.account.id);
  if (error) return { error: "We couldn't save that. Please try again." };
  refresh();
  return { ok: "Saved." };
}

export async function releasePhoneNumber(id: string): Promise<Result> {
  const ws = await getWorkspace();
  if (!can(ws, "settings.manage")) return { error: NO_SETTINGS };
  const admin = adminClient();
  if (!admin) return { error: "The server isn't set up yet." };
  const { data: n } = await admin.from("phone_numbers").select("id, number, provider, provider_id, status").eq("id", id).eq("account_id", ws.account.id).maybeSingle();
  if (!n || n.status === "released") return { error: "That number is already gone." };
  if (n.provider === "telnyx" && phoneLive()) {
    try {
      const pid = (n.provider_id as string | null) ?? (await numberId(n.number as string));
      if (pid) await releaseNumber(pid);
    } catch (e) {
      return { error: `The phone line wouldn't release it: ${(e as Error).message}` };
    }
  }
  await admin.from("phone_numbers").update({ status: "released", released_at: new Date().toISOString() }).eq("id", id);
  refresh();
  return { ok: "Number released." };
}

// ------------------------------------------------------------------ calls

export type StartedCall = { error?: string; id?: string; mode?: "live" | "practice"; dial?: string; from?: string; state?: string; testCall?: boolean };

/** Saves the call first, then tells the browser what to dial. In test mode it rings the workspace's test phone instead of the lead. */
export async function startCall(input: { to: string; numberId: string; contactId?: string | null; record?: boolean | null }): Promise<StartedCall> {
  const ws = await getWorkspace();
  if (!can(ws, "calls.make")) return { error: NO_CALLS };
  const admin = adminClient();
  if (!admin) return { error: "The server isn't set up yet." };
  const to = normalisePhone(String(input.to ?? ""));
  if (!to || to === "invalid") return { error: "Enter the number with its country code, like +44 7700 900123." };

  const { data: line } = await admin.from("phone_numbers").select("id, number, provider, status").eq("id", input.numberId).eq("account_id", ws.account.id).maybeSingle();
  if (!line || line.status === "released") return { error: "Choose one of your numbers to call from." };
  if (line.status === "pending") return { error: "That number is still waiting for approval." };

  let contactId: string | null = null;
  if (input.contactId) {
    const { data: c } = await admin.from("contacts").select("id").eq("id", input.contactId).eq("account_id", ws.account.id).maybeSingle();
    contactId = (c?.id as string) ?? null;
  }
  if (!contactId) {
    const { data: c } = await admin.from("contacts").select("id").eq("account_id", ws.account.id).eq("phone", to).limit(1).maybeSingle();
    contactId = (c?.id as string) ?? null;
  }

  const practice = line.provider === "practice" || !callsLive();
  let dial = to;
  let testCall = false;
  if (!practice && ws.account.testMode) {
    const { data: acc } = await admin.from("accounts").select("test_phone").eq("id", ws.account.id).single();
    if (!acc?.test_phone) return { error: "This workspace is in test mode. Add a test phone in Settings, or switch test mode off, to call real people." };
    dial = acc.test_phone as string;
    testCall = true;
  }

  const { data: row, error } = await admin
    .from("calls")
    .insert({
      account_id: ws.account.id,
      contact_id: contactId,
      phone_number_id: line.id,
      user_id: ws.userId,
      direction: "outbound",
      from_number: line.number,
      to_number: to,
      status: practice ? "practice" : "starting",
      test_call: testCall,
      provider: practice ? "practice" : "telnyx",
      record_requested: typeof input.record === "boolean" ? input.record : null,
    })
    .select("id")
    .single();
  if (error || !row) return { error: "We couldn't start the call. Please try again." };
  return { id: row.id as string, mode: practice ? "practice" : "live", dial, from: line.number as string, state: encodeState(row.id as string), testCall };
}

/** Starts or stops recording during a call (the Record button in the call window). */
export async function setCallRecording(id: string, on: boolean): Promise<{ error?: string; on?: boolean }> {
  const ws = await getWorkspace();
  if (!can(ws, "calls.make")) return { error: NO_CALLS };
  const admin = adminClient();
  if (!admin) return { error: "The server isn't set up yet." };
  const { data: call } = await admin.from("calls").select("id, provider, provider_call_id, ended_at, answered_at").eq("id", id).eq("account_id", ws.account.id).maybeSingle();
  if (!call || call.ended_at) return { error: "That call has ended." };
  if (call.provider === "telnyx") {
    // Before the call is answered, just remember the choice: the webhook starts recording on answer.
    if (call.answered_at && call.provider_call_id) {
      try {
        await callAction(call.provider_call_id as string, on ? "record_start" : "record_stop", on ? { format: "mp3", channels: "dual", client_state: encodeState(id) } : {});
      } catch (e) {
        return { error: `The phone line didn't ${on ? "start" : "stop"} recording: ${(e as Error).message}` };
      }
    }
  }
  await admin.from("calls").update({ recording_on: on, record_requested: on }).eq("id", id);
  return { on };
}

/** Practice calls end here (real calls are finished by the phone line's webhook). */
export async function endPracticeCall(id: string, seconds: number): Promise<Result> {
  const ws = await getWorkspace();
  const admin = adminClient();
  if (!admin) return { error: "The server isn't set up yet." };
  const { data: call } = await admin.from("calls").select("id, contact_id, to_number, provider, user_id").eq("id", id).eq("account_id", ws.account.id).maybeSingle();
  if (!call || call.provider !== "practice" || call.user_id !== ws.userId) return { error: "That call wasn't found." };
  const secs = Math.max(0, Math.min(4 * 3600, Math.round(Number(seconds) || 0)));
  await admin.from("calls").update({ duration_seconds: secs, ended_at: new Date().toISOString(), answered_at: new Date(Date.now() - secs * 1000).toISOString() }).eq("id", id);
  if (call.contact_id) {
    await admin.from("activity").insert({ account_id: ws.account.id, contact_id: call.contact_id, type: "call", summary: `Practice call to ${call.to_number}`, detail: { call_id: id, seconds: secs, practice: true } });
  }
  return { ok: "Call ended." };
}

export async function saveCallOutcome(id: string, input: { outcome: string; notes: string }): Promise<Result> {
  const ws = await getWorkspace();
  if (!can(ws, "calls.make")) return { error: NO_CALLS };
  const outcome = OUTCOMES.includes(input.outcome) ? input.outcome : null;
  const supabase = await createClient();
  const { error } = await supabase.from("calls").update({ outcome, notes: String(input.notes ?? "").slice(0, 4000) }).eq("id", id).eq("account_id", ws.account.id);
  if (error) return { error: "We couldn't save the notes. Please try again." };
  refresh();
  return { ok: "Saved." };
}

/** A short-lived login for this browser on the phone line, so calls can be made and answered here. */
export async function phoneToken(): Promise<{ error?: string; token?: string }> {
  const ws = await getWorkspace();
  if (!can(ws, "calls.make")) return { error: NO_CALLS };
  if (!callsLive()) return { error: "The phone line isn't switched on yet." };
  const admin = adminClient();
  if (!admin) return { error: "The server isn't set up yet." };
  try {
    let { data: cred } = await admin.from("phone_credentials").select("credential_id").eq("account_id", ws.account.id).maybeSingle();
    if (!cred) {
      const made = await createCredential(ws.account.id);
      await admin.from("phone_credentials").insert({ account_id: ws.account.id, credential_id: made.credentialId, sip_username: made.sipUsername });
      cred = { credential_id: made.credentialId };
    }
    return { token: await credentialToken(cred.credential_id as string) };
  } catch (e) {
    return { error: `We couldn't connect the browser phone: ${(e as Error).message}` };
  }
}
