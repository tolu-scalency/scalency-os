import "server-only";
import type { SupabaseClient } from "@supabase/supabase-js";
import { claude } from "@/lib/ai";

// AI call coaching: after a call, Claude reads the transcript and writes a short summary, a score out
// of 100 and three things to do better. Needs TELNYX_TRANSCRIBE=on (transcripts are charged per minute
// by Telnyx) and ANTHROPIC_API_KEY.

export function transcribeOn() {
  return process.env.TELNYX_TRANSCRIBE === "on" && Boolean(process.env.TELNYX_API_KEY);
}

export async function analyseCall(admin: SupabaseClient, callId: string) {
  const { data: call } = await admin.from("calls").select("id, account_id, contact_id, direction, transcript, duration_seconds").eq("id", callId).maybeSingle();
  if (!call?.transcript || call.transcript.length < 40) {
    await admin.from("calls").update({ transcript_status: "done" }).eq("id", callId);
    return null;
  }
  const { data: acc } = await admin.from("accounts").select("name").eq("id", call.account_id).maybeSingle();
  const r = await claude({
    maxTokens: 900,
    system: `You coach the sales and booking team at ${acc?.name ?? "a business"}. Read a call transcript ("You" is the team member, "Them" is the other person) and give fair, specific feedback in UK English. No hype, no em dashes. Score 0 to 100 on: a clear opener, good questions and listening, handling objections, and agreeing a next step.`,
    messages: [{ role: "user", content: `A ${call.direction} call of ${call.duration_seconds ?? 0} seconds.\n\nTranscript:\n${String(call.transcript).slice(0, 40000)}` }],
    tool: {
      name: "call_review",
      description: "The review of this call.",
      input_schema: {
        type: "object",
        properties: {
          summary: { type: "string", description: "2 to 4 sentences: what the call was about, what was agreed, any next step with a date." },
          score: { type: "integer", minimum: 0, maximum: 100 },
          tips: { type: "array", items: { type: "string" }, minItems: 1, maxItems: 3, description: "The 3 most useful things to do better, each one sentence and specific to this call." },
          outcome: { type: "string", enum: ["booked", "interested", "call_back", "not_interested", "voicemail", "wrong_number", "other"] },
        },
        required: ["summary", "score", "tips", "outcome"],
      },
    },
  });
  if (!r.input) {
    await admin.from("calls").update({ transcript_status: "done" }).eq("id", callId);
    return null;
  }
  const score = Math.max(0, Math.min(100, Math.round(Number(r.input.score) || 0)));
  const tips = Array.isArray(r.input.tips) ? (r.input.tips as unknown[]).map((t) => String(t).slice(0, 300)).slice(0, 3) : [];
  const summary = String(r.input.summary ?? "").slice(0, 2000);
  const { data: before } = await admin.from("calls").select("outcome").eq("id", callId).maybeSingle();
  await admin
    .from("calls")
    .update({ summary, ai_score: score, ai_tips: tips, transcript_status: "done", ...(before?.outcome ? {} : { outcome: String(r.input.outcome ?? "other") }) })
    .eq("id", callId);
  if (call.contact_id) await admin.from("activity").insert({ account_id: call.account_id, contact_id: call.contact_id, type: "call.summary", summary: `Call summary: ${summary.slice(0, 200)}`, detail: { call_id: callId, score } });
  return { summary, score, tips };
}
