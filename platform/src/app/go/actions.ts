"use server";

import { adminClient } from "@/lib/admin";
import { accountBySlug, cleanEmail, cleanPhone, logActivity, tagContact, upsertContact } from "@/lib/growth";
import { registerForWebinar } from "@/lib/marketing";
import type { QuizQuestion, QuizResult } from "@/app/(app)/marketing-actions";

// Public form submissions: quiz answers and webinar sign-ups. No sign-in; a hidden "website" field catches bots.

const hits = new Map<string, number[]>();
function tooMany(key: string) {
  const now = Date.now();
  const list = (hits.get(key) ?? []).filter((t) => now - t < 10 * 60_000);
  list.push(now);
  hits.set(key, list);
  return list.length > 10;
}

export async function submitQuiz(input: { ws: string; slug: string; answers: number[]; name: string; email: string; phone?: string; website?: string }): Promise<{ error?: string; result?: QuizResult; score?: number }> {
  if (input.website) return { result: { min: 0, title: "Thanks!", text: "" } };
  const admin = adminClient();
  const acc = admin ? await accountBySlug(admin, input.ws) : null;
  if (!admin || !acc) return { error: "This quiz isn't available." };
  const { data: q } = await admin.from("quizzes").select("*").eq("account_id", acc.id).eq("slug", input.slug).eq("published", true).maybeSingle();
  if (!q) return { error: "This quiz isn't available." };
  const email = cleanEmail(input.email);
  if (!email) return { error: "Please enter a valid email." };
  if (tooMany(`${acc.id}:${email}`)) return { error: "Too many tries. Please wait a few minutes." };
  const phone = cleanPhone(input.phone);
  if (q.ask_phone && input.phone && !phone) return { error: "Please check your phone number." };

  const questions = q.questions as QuizQuestion[];
  const results = [...(q.results as QuizResult[])].sort((a, b) => a.min - b.min);
  let score = 0;
  const tags = new Set<string>();
  const answers = questions.map((qq, i) => {
    const o = qq.options[Math.max(0, Math.min(qq.options.length - 1, Number(input.answers[i]) || 0))];
    score += o?.score ?? 0;
    if (o?.tag) tags.add(o.tag);
    return { q: qq.q, a: o?.label ?? "" };
  });
  const result = results.filter((r) => score >= r.min).pop() ?? results[0];

  const contactId = await upsertContact(admin, acc.id, { email, phone, name: input.name.slice(0, 120), source: `Quiz: ${q.title}`.slice(0, 120) });
  if (!contactId) return { error: "We couldn't save your answers. Please try again." };
  await admin.from("quiz_responses").insert({ account_id: acc.id, quiz_id: q.id, contact_id: contactId, answers, score, result: result?.title ?? null });
  await admin.from("quizzes").update({ responses: (q.responses ?? 0) + 1 }).eq("id", q.id);
  await logActivity(admin, acc.id, contactId, "quiz", `Took the quiz "${q.title}": scored ${score}${result ? ` (${result.title})` : ""}`);
  for (const t of [q.tag_on_complete, result?.tag, ...tags]) await tagContact(admin, acc.id, contactId, t);
  return { result, score };
}

export async function registerWebinar(input: { ws: string; slug: string; name: string; email: string; phone?: string; website?: string }): Promise<{ error?: string; ok?: boolean }> {
  if (input.website) return { ok: true };
  const admin = adminClient();
  const acc = admin ? await accountBySlug(admin, input.ws) : null;
  if (!admin || !acc) return { error: "This event isn't available." };
  const { data: w } = await admin.from("webinars").select("*").eq("account_id", acc.id).eq("slug", input.slug).eq("published", true).maybeSingle();
  if (!w) return { error: "This event isn't available." };
  const email = cleanEmail(input.email);
  if (!email) return { error: "Please enter a valid email." };
  if (!input.name.trim()) return { error: "Please add your name." };
  if (tooMany(`${acc.id}:${email}`)) return { error: "Too many tries. Please wait a few minutes." };
  const contactId = await upsertContact(admin, acc.id, { email, phone: cleanPhone(input.phone), name: input.name.slice(0, 120), source: `Event: ${w.title}`.slice(0, 120) });
  if (!contactId) return { error: "We couldn't register you. Please try again." };
  await registerForWebinar(admin, w, contactId);
  await tagContact(admin, acc.id, contactId, w.tag_on_register);
  return { ok: true };
}
