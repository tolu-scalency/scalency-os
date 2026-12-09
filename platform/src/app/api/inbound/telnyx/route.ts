import { adminClient } from "@/lib/admin";
import { callAction, decodeState, encodeState, verifySignature } from "@/lib/phone/telnyx";
import { analyseCall, transcribeOn } from "@/lib/phone/coach";

// Call events from the phone line (Telnyx). Set this as the webhook URL on the Call Control
// application and on the credential connection: https://os.scalency.us/api/inbound/telnyx
// Every event is signed; anything unsigned or older than 5 minutes is refused.
// With TELNYX_TRANSCRIBE=on, answered calls are transcribed live and the AI scores the call when it ends.

type P = Record<string, unknown>;
type Admin = NonNullable<ReturnType<typeof adminClient>>;

const CALL_COLS = "id, account_id, contact_id, phone_number_id, direction, status, answered_at, ended_at, to_number, from_number, test_call, record_requested";

export async function POST(req: Request) {
  const raw = await req.text();
  if (!process.env.TELNYX_PUBLIC_KEY) return Response.json({ error: "Phone line not set up" }, { status: 503 });
  if (!verifySignature(raw, req.headers.get("telnyx-signature-ed25519"), req.headers.get("telnyx-timestamp"))) return Response.json({ error: "Bad signature" }, { status: 401 });
  const admin = adminClient();
  if (!admin) return Response.json({ error: "Server not set up" }, { status: 503 });

  let event: { data?: { event_type?: string; payload?: P } };
  try {
    event = JSON.parse(raw);
  } catch {
    return Response.json({ error: "Bad body" }, { status: 400 });
  }
  const type = event.data?.event_type ?? "";
  const p = event.data?.payload ?? {};
  try {
    if (type === "call.initiated") await initiated(admin, p);
    else if (type === "call.answered") await answered(admin, p);
    else if (type === "call.hangup") await hungUp(admin, p);
    else if (type === "call.recording.saved") await recordingSaved(admin, p);
    else if (type === "call.transcription") await transcriptLine(admin, p);
    else if (type === "number_order.complete") await orderComplete(admin, p);
  } catch (e) {
    console.error("[telnyx]", type, (e as Error).message);
  }
  // Always 200 once signed, so the phone line doesn't retry events we've already handled.
  return Response.json({ ok: true });
}

async function findCall(admin: Admin, p: P) {
  const id = decodeState(p.client_state);
  if (id) {
    const { data } = await admin.from("calls").select(CALL_COLS).eq("id", id).maybeSingle();
    if (data) return data;
  }
  const ccid = p.call_control_id as string | undefined;
  if (!ccid) return null;
  const { data } = await admin.from("calls").select(CALL_COLS).eq("provider_call_id", ccid).maybeSingle();
  return data;
}

function e164(v: unknown) {
  const s = String(v ?? "").replace(/^sip:/, "").replace(/@.*$/, "");
  return /^\+[1-9]\d{6,14}$/.test(s) ? s : "";
}

async function initiated(admin: Admin, p: P) {
  const ccid = p.call_control_id as string;
  if (p.direction !== "incoming" || (process.env.TELNYX_CALL_CONTROL_APP_ID && p.connection_id !== process.env.TELNYX_CALL_CONTROL_APP_ID)) {
    // A browser's outgoing call, or our own transfer leg: link it to the saved call.
    const call = await findCall(admin, p);
    if (call && !call.ended_at) await admin.from("calls").update({ status: "ringing", provider_call_id: call.status === "starting" ? ccid : undefined }).eq("id", call.id);
    return;
  }

  // Someone is calling one of our numbers.
  const to = e164(p.to);
  const from = e164(p.from);
  const { data: line } = await admin.from("phone_numbers").select("id, account_id, forward_to, status").eq("number", to).eq("provider", "telnyx").neq("status", "released").maybeSingle();
  if (!line) {
    await callAction(ccid, "hangup");
    return;
  }
  const { data: contact } = from ? await admin.from("contacts").select("id").eq("account_id", line.account_id).eq("phone", from).limit(1).maybeSingle() : { data: null };
  const { data: row } = await admin
    .from("calls")
    .insert({ account_id: line.account_id, contact_id: contact?.id ?? null, phone_number_id: line.id, direction: "inbound", from_number: from, to_number: to, status: "ringing", provider: "telnyx", provider_call_id: ccid })
    .select("id")
    .single();
  if (!row) return;
  const state = encodeState(row.id as string);

  if (line.forward_to) {
    await callAction(ccid, "transfer", { to: line.forward_to, from: to, timeout_secs: 30, client_state: state });
    return;
  }
  const { data: cred } = await admin.from("phone_credentials").select("sip_username").eq("account_id", line.account_id).maybeSingle();
  if (!cred) {
    // Nobody in this workspace has opened the phone yet, so there's nowhere to ring.
    await callAction(ccid, "hangup", { client_state: state });
    return;
  }
  await callAction(ccid, "transfer", { to: `sip:${cred.sip_username}@sip.telnyx.com`, from: to, timeout_secs: 30, client_state: state });
}

async function answered(admin: Admin, p: P) {
  const call = await findCall(admin, p);
  if (!call || call.answered_at || call.ended_at) return;
  await admin.from("calls").update({ status: "in_progress", answered_at: new Date().toISOString() }).eq("id", call.id);
  // The caller's choice in the dialler wins; otherwise the number's own setting.
  let record = typeof call.record_requested === "boolean" ? call.record_requested : true;
  if (typeof call.record_requested !== "boolean" && call.phone_number_id) {
    const { data: line } = await admin.from("phone_numbers").select("record_calls").eq("id", call.phone_number_id).maybeSingle();
    record = line?.record_calls !== false;
  }
  if (record) {
    await callAction(p.call_control_id as string, "record_start", { format: "mp3", channels: "dual", client_state: encodeState(call.id as string) });
    await admin.from("calls").update({ recording_on: true }).eq("id", call.id);
  }
  // Transcripts follow the same choice as recording: nothing is transcribed on calls that aren't recorded.
  if (record && transcribeOn()) {
    await callAction(p.call_control_id as string, "transcription_start", { language: "en", transcription_tracks: "both", client_state: encodeState(call.id as string) });
    await admin.from("calls").update({ transcript_status: "listening" }).eq("id", call.id);
  }
}

/** One finished line of the live transcript. "inbound" is the other person, "outbound" is you. */
async function transcriptLine(admin: Admin, p: P) {
  const d = (p.transcription_data ?? {}) as P;
  const text = String(d.transcript ?? "").trim();
  if (!text || d.is_final === false) return;
  const call = await findCall(admin, p);
  if (!call) return;
  const track = String(p.transcription_track ?? d.transcription_track ?? "");
  const them = call.direction === "inbound" ? "inbound" : "outbound";
  const who = track ? (track.startsWith(them) ? "Them" : "You") : "";
  await admin.rpc("append_call_transcript", { target_call: call.id, line: who ? `${who}: ${text}` : text });
}

function outcomeFor(call: { direction: string; answered_at: string | null }, cause: string) {
  if (call.answered_at) return "completed";
  if (call.direction === "inbound") return "missed";
  if (cause === "user_busy") return "busy";
  if (cause === "timeout" || cause === "no_answer" || cause === "call_rejected" || cause === "originator_cancel") return "no_answer";
  return "failed";
}

async function hungUp(admin: Admin, p: P) {
  const call = await findCall(admin, p);
  if (!call || call.ended_at) return;
  const now = new Date();
  const status = outcomeFor(call as { direction: string; answered_at: string | null }, String(p.hangup_cause ?? ""));
  const secs = call.answered_at ? Math.max(0, Math.round((now.getTime() - new Date(call.answered_at as string).getTime()) / 1000)) : 0;
  await admin.from("calls").update({ status, ended_at: now.toISOString(), duration_seconds: secs, recording_on: false }).eq("id", call.id);
  // Score the call once the last transcript lines are in.
  if (status === "completed" && secs >= 20 && transcribeOn()) {
    await new Promise((r) => setTimeout(r, 4000));
    await analyseCall(admin, call.id as string).catch((e) => console.error("[coach]", (e as Error).message));
  }
  if (!call.contact_id) return;
  const mins = secs >= 60 ? `${Math.floor(secs / 60)} min ${secs % 60} sec` : `${secs} sec`;
  const summary =
    status === "missed" ? `Missed call from ${call.from_number}` : status === "completed" ? `${call.direction === "inbound" ? "Call from" : "Call to"} ${call.direction === "inbound" ? call.from_number : call.to_number} (${mins})` : `Call to ${call.to_number} not answered`;
  await admin.from("activity").insert({ account_id: call.account_id, contact_id: call.contact_id, type: "call", summary, detail: { call_id: call.id, status, seconds: secs } });
}

async function recordingSaved(admin: Admin, p: P) {
  const call = await findCall(admin, p);
  const url = (p.recording_urls as P | undefined)?.mp3 as string | undefined;
  if (!call || !url || !/^https:\/\//.test(url)) return;
  const res = await fetch(url);
  if (!res.ok) return;
  const bytes = new Uint8Array(await res.arrayBuffer());
  if (bytes.length === 0 || bytes.length > 100 * 1024 * 1024) return;
  const path = `${call.account_id}/${call.id}.mp3`;
  const { error } = await admin.storage.from("call-recordings").upload(path, bytes, { contentType: "audio/mpeg", upsert: true });
  if (!error) await admin.from("calls").update({ recording_path: path }).eq("id", call.id);
}

async function orderComplete(admin: Admin, p: P) {
  const orderId = p.id as string | undefined;
  if (!orderId) return;
  const status = p.status === "success" ? "active" : null;
  if (status) await admin.from("phone_numbers").update({ status }).eq("provider_order_id", orderId).eq("status", "pending");
}
