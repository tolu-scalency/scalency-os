"use server";

import { refresh } from "next/cache";
import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import { adminClient } from "@/lib/admin";
import { can, getWorkspace } from "@/lib/data";
import { text, type ActionResult } from "@/lib/forms";
import { NO_ACCESS } from "@/lib/permissions";
import { claude } from "@/lib/ai";
import { londonToUtc, slugify } from "@/lib/money";
import { audienceIds, publishPost } from "@/lib/marketing";
import { queueMessage } from "@/lib/growth";

// Email and text campaigns, social planner, Google Business Profile, quizzes, webinars, link in bio and blog.

async function access(perm: "marketing.manage" | "sites.manage" = "marketing.manage") {
  const ws = await getWorkspace();
  return can(ws, perm) ? ws : null;
}
const json = (fd: FormData, key: string) => {
  try {
    return JSON.parse(String(fd.get(key) ?? "[]"));
  } catch {
    return [];
  }
};
const tagsOf = (raw: string) =>
  raw
    .split(",")
    .map((t) => t.trim())
    .filter(Boolean)
    .slice(0, 20);
const isoLocal = (raw: string) => {
  // <input type="datetime-local"> gives "2026-12-14T09:30"; times are UK time.
  if (!/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}$/.test(raw)) return null;
  return raw;
};

async function write(system: string, prompt: string, schema: Record<string, unknown>, max = 1500, fast = false) {
  return claude({ fast, system: `${system} UK English, plain and specific, no hype, no em dashes, no made-up facts, results or statistics.`, messages: [{ role: "user", content: prompt }], maxTokens: max, tool: { name: "write", description: "The written content.", input_schema: { type: "object", ...schema } } });
}

// ---- Campaigns -----------------------------------------------------------------------------------

export async function createBroadcast(_p: ActionResult, fd: FormData): Promise<ActionResult> {
  const ws = await access();
  if (!ws) return { error: NO_ACCESS };
  const channel = text(fd, "channel", 5) === "sms" ? "sms" : "email";
  const name = text(fd, "name", 120);
  const brief = text(fd, "brief", 2000);
  if (!name) return { error: "Name the campaign." };
  let subject = channel === "email" ? "Hello from " + ws.account.name : null;
  let body = channel === "email" ? "Hi {{first_name}},\n\n" : "Hi {{first_name}}, ";
  if (brief) {
    const r = await write(
      channel === "email" ? "You write marketing emails for a small business. Under 180 words, one clear call to action, start with 'Hi {{first_name}},'." : "You write marketing text messages for a small business. Under 300 characters, start with 'Hi {{first_name}},', one clear call to action, no emojis.",
      `Business: ${ws.account.name}\nWhat the campaign is about: ${brief}`,
      { properties: { subject: { type: "string" }, body: { type: "string" } }, required: ["body"] },
    );
    if (r.error) return { error: r.error };
    body = String(r.input?.body ?? body).slice(0, channel === "email" ? 20000 : 600);
    if (channel === "email") subject = String(r.input?.subject ?? subject).slice(0, 200);
  }
  const supabase = await createClient();
  const { data, error } = await supabase.from("broadcasts").insert({ account_id: ws.account.id, name, channel, subject, body, created_by: ws.userId }).select("id").single();
  if (error || !data) return { error: "We couldn't create the campaign." };
  redirect(`/campaigns/${data.id}`);
}

export async function saveBroadcast(_p: ActionResult, fd: FormData): Promise<ActionResult> {
  const ws = await access();
  if (!ws) return { error: NO_ACCESS };
  const id = text(fd, "id", 40);
  const supabase = await createClient();
  const { data: b } = await supabase.from("broadcasts").select("channel, status").eq("id", id).eq("account_id", ws.account.id).maybeSingle();
  if (!b) return { error: "Not found." };
  if (b.status !== "draft" && b.status !== "scheduled") return { error: "This campaign has already gone out." };
  const body = text(fd, "body", b.channel === "email" ? 20000 : 600);
  const subject = text(fd, "subject", 200);
  if (!body) return { error: "Write the message." };
  if (b.channel === "email" && !subject) return { error: "Add a subject." };
  const tags = tagsOf(text(fd, "tags", 600));
  const audience = { all: tags.length === 0, tags, exclude_tags: tagsOf(text(fd, "exclude_tags", 600)) };
  const { error } = await supabase.from("broadcasts").update({ name: text(fd, "name", 120) || "Campaign", subject: b.channel === "email" ? subject : null, body, audience }).eq("id", id).eq("account_id", ws.account.id);
  if (error) return { error: "We couldn't save it." };
  const admin = adminClient();
  const count = admin ? (await audienceIds(admin, ws.account.id, b.channel, audience)).length : 0;
  refresh();
  return { ok: `Saved. It would go to ${count} ${count === 1 ? "person" : "people"} right now.` };
}

export async function sendBroadcast(_p: ActionResult, fd: FormData): Promise<ActionResult> {
  const ws = await access();
  const admin = adminClient();
  if (!ws || !admin) return { error: NO_ACCESS };
  const id = text(fd, "id", 40);
  const what = text(fd, "do", 10);
  const supabase = await createClient();
  const { data: b } = await supabase.from("broadcasts").select("*").eq("id", id).eq("account_id", ws.account.id).maybeSingle();
  if (!b) return { error: "Not found." };
  if (what === "test") {
    const { data: me } = await admin.from("contacts").select("id").eq("account_id", ws.account.id).ilike("email", ws.userEmail.replace(/[%_\\]/g, "\\$&")).maybeSingle();
    let cid = me?.id as string | undefined;
    if (!cid) {
      const { data } = await admin.from("contacts").insert({ account_id: ws.account.id, email: ws.userEmail, first_name: ws.firstName, is_test: true, source: "Campaign test" }).select("id").single();
      cid = data?.id;
    }
    if (!cid) return { error: "We couldn't send a test." };
    if (b.channel === "sms") return { error: "Test texts go to the test phone when test mode is on. Turn on test mode in Settings to try it." };
    const q = await queueMessage(admin, { accountId: ws.account.id, contactId: cid, channel: "email", subject: `[Test] ${b.subject}`, body: b.body, marketing: true });
    return q.id ? { ok: `Test sent to ${ws.userEmail}.` } : { error: q.skipped };
  }
  if (what === "cancel") {
    await supabase.from("broadcasts").update(b.status === "sending" ? { status: "sent", finished_at: new Date().toISOString() } : { status: "draft", scheduled_at: null }).eq("id", id).in("status", ["scheduled", "sending"]);
    await admin.from("broadcast_recipients").update({ skipped_reason: "Cancelled" }).eq("broadcast_id", id).is("message_id", null).is("skipped_reason", null);
    refresh();
    return { ok: b.status === "sending" ? "Stopped. Nobody else will get it." : "Back to a draft." };
  }
  if (b.status !== "draft" && b.status !== "scheduled") return { error: "This campaign has already gone out." };
  const local = isoLocal(text(fd, "at", 20));
  const at = what === "schedule" && local ? londonToUtc(local) : new Date().toISOString();
  if (what === "schedule" && !local) return { error: "Pick a date and time." };
  const n = (await audienceIds(admin, ws.account.id, b.channel, b.audience)).length;
  if (!n) return { error: "Nobody matches this audience yet." };
  await supabase.from("broadcasts").update({ status: "scheduled", scheduled_at: at }).eq("id", id);
  refresh();
  return { ok: what === "schedule" ? `Scheduled for ${n} people.` : `Sending to ${n} people. It goes out over the next few minutes.` };
}

// ---- Social planner and Google Business Profile ------------------------------------------------------

export async function savePost(_p: ActionResult, fd: FormData): Promise<ActionResult> {
  const ws = await access();
  const admin = adminClient();
  if (!ws || !admin) return { error: NO_ACCESS };
  const networks = fd.getAll("networks").map(String).filter((n) => ["facebook", "instagram", "linkedin", "tiktok", "google"].includes(n));
  if (!networks.length) return { error: "Pick at least one place to post." };
  let body = text(fd, "body", 5000);
  const brief = text(fd, "brief", 1500);
  if (!body && brief) {
    const r = await write(
      `You write social media posts for a small business. Match the platform${networks.includes("google") ? " (Google Business Profile updates are short and local)" : ""}. Under 120 words, a clear call to action, at most 3 relevant hashtags except on Google.`,
      `Business: ${ws.account.name}\nPost for: ${networks.join(", ")}\nAbout: ${brief}`,
      { properties: { body: { type: "string" } }, required: ["body"] },
      800,
    );
    if (r.error) return { error: r.error };
    body = String(r.input?.body ?? "").slice(0, 5000);
  }
  if (!body) return { error: "Write the post, or describe it and let the AI write it." };
  const image = text(fd, "image_url", 600);
  if (image && !/^https:\/\//.test(image)) return { error: "The image link must start with https://" };
  const what = text(fd, "do", 10);
  const local = isoLocal(text(fd, "at", 20));
  if (what === "schedule" && !local) return { error: "Pick when to post it." };
  const { data, error } = await admin
    .from("social_posts")
    .insert({ account_id: ws.account.id, networks, body, image_url: image || null, status: what === "schedule" ? "scheduled" : "draft", scheduled_at: what === "schedule" && local ? londonToUtc(local) : null, created_by: ws.userId })
    .select("id, account_id, networks, body, image_url")
    .single();
  if (error || !data) return { error: "We couldn't save the post." };
  if (what === "now") {
    const r = await publishPost(admin, data);
    refresh();
    return r.status === "failed" ? { error: Object.entries(r.results).map(([k, v]) => `${k}: ${v}`).join(". ") } : { ok: r.status === "posted" ? "Posted." : "Posted where possible. Check the results on the post." };
  }
  refresh();
  return { ok: what === "schedule" ? "Scheduled." : "Saved as a draft." };
}

export async function postAction(_p: ActionResult, fd: FormData): Promise<ActionResult> {
  const ws = await access();
  const admin = adminClient();
  if (!ws || !admin) return { error: NO_ACCESS };
  const id = text(fd, "id", 40);
  if (fd.get("do") === "delete") {
    await admin.from("social_posts").delete().eq("id", id).eq("account_id", ws.account.id);
    refresh();
    return {};
  }
  const { data: p } = await admin.from("social_posts").select("id, account_id, networks, body, image_url").eq("id", id).eq("account_id", ws.account.id).maybeSingle();
  if (!p) return { error: "Not found." };
  const r = await publishPost(admin, p);
  refresh();
  return r.status === "failed" ? { error: Object.values(r.results).join(". ") } : { ok: "Posted." };
}

/** A reply to a Google review, written by the AI. Returns the text to copy. */
export async function draftReviewReply(input: { review: string; stars: number; name: string }): Promise<{ text?: string; error?: string }> {
  const ws = await access();
  if (!ws) return { error: NO_ACCESS };
  if (!input.review.trim()) return { error: "Paste the review first." };
  const r = await write(
    "You reply to Google reviews for a small business. Warm, short (2 to 4 sentences), personal to what they said. For bad reviews: thank them, own it without arguing, offer to talk offline. Never offer refunds or discounts unless the business said so.",
    `Business: ${ws.account.name}\nReviewer: ${input.name.slice(0, 60)}\nStars: ${input.stars}\nReview: ${input.review.slice(0, 3000)}`,
    { properties: { reply: { type: "string" } }, required: ["reply"] },
    500,
  );
  return r.error ? { error: r.error } : { text: String(r.input?.reply ?? "") };
}

// ---- Quizzes -------------------------------------------------------------------------------------

export type QuizQuestion = { q: string; options: { label: string; score: number; tag?: string }[] };
export type QuizResult = { min: number; title: string; text: string; tag?: string; button_label?: string; button_url?: string };

async function uniqueSlug(table: "quizzes" | "webinars" | "link_pages" | "blog_posts", accountId: string, base: string) {
  const supabase = await createClient();
  const root = slugify(base) || "page";
  for (let i = 0; i < 20; i++) {
    const slug = i ? `${root}-${i + 1}` : root;
    const { data } = await supabase.from(table).select("id").eq("account_id", accountId).eq("slug", slug).maybeSingle();
    if (!data) return slug;
  }
  return `${root}-${Date.now().toString(36)}`;
}

export async function createQuiz(_p: ActionResult, fd: FormData): Promise<ActionResult> {
  const ws = await access();
  if (!ws) return { error: NO_ACCESS };
  const title = text(fd, "title", 120);
  const topic = text(fd, "topic", 1500);
  if (!title) return { error: "Give the quiz a title." };
  let questions: QuizQuestion[] = [{ q: "How do you handle new enquiries today?", options: [{ label: "We reply within minutes", score: 0 }, { label: "Within a few hours", score: 1 }, { label: "Next day or later", score: 2 }] }];
  let results: QuizResult[] = [
    { min: 0, title: "You're in good shape", text: "You're already doing the basics well." },
    { min: 2, title: "There's room to grow", text: "A few changes could bring in noticeably more customers." },
  ];
  if (topic) {
    const r = await write(
      "You design short lead-generation quizzes for a small business. 5 to 7 multiple-choice questions, 3 or 4 options each. Higher scores mean the person needs the business's help more. 3 results from low to high score, each with an encouraging title and 2 sentences.",
      `Business: ${ws.account.name}\nQuiz: ${title}\nAbout: ${topic}`,
      {
        properties: {
          questions: { type: "array", items: { type: "object", properties: { q: { type: "string" }, options: { type: "array", items: { type: "object", properties: { label: { type: "string" }, score: { type: "number" } }, required: ["label", "score"] } } }, required: ["q", "options"] } },
          results: { type: "array", items: { type: "object", properties: { min: { type: "number" }, title: { type: "string" }, text: { type: "string" } }, required: ["min", "title", "text"] } },
        },
        required: ["questions", "results"],
      },
      3000,
    );
    if (r.error) return { error: r.error };
    if (Array.isArray(r.input?.questions)) questions = r.input.questions as QuizQuestion[];
    if (Array.isArray(r.input?.results)) results = r.input.results as QuizResult[];
  }
  const supabase = await createClient();
  const { data, error } = await supabase.from("quizzes").insert({ account_id: ws.account.id, slug: await uniqueSlug("quizzes", ws.account.id, title), title, intro: topic ? null : "Answer a few quick questions to see where you stand.", questions: questions.slice(0, 25), results: results.slice(0, 8) }).select("id").single();
  if (error || !data) return { error: "We couldn't create the quiz." };
  redirect(`/quizzes/${data.id}`);
}

function parseOptions(raw: string): QuizQuestion["options"] {
  // One option per line: "Label | score | tag (optional)"
  return raw
    .split("\n")
    .map((l) => l.split("|").map((x) => x.trim()))
    .filter((p) => p[0])
    .slice(0, 8)
    .map((p) => ({ label: p[0].slice(0, 160), score: Math.max(-100, Math.min(100, Number(p[1]) || 0)), ...(p[2] ? { tag: p[2].slice(0, 60) } : {}) }));
}

export async function saveQuiz(_p: ActionResult, fd: FormData): Promise<ActionResult> {
  const ws = await access();
  if (!ws) return { error: NO_ACCESS };
  const questions = (json(fd, "questions") as { q?: string; options?: string }[]).map((x) => ({ q: String(x.q ?? "").trim().slice(0, 300), options: parseOptions(String(x.options ?? "")) })).filter((x) => x.q && x.options.length >= 2);
  const results = (json(fd, "results") as Record<string, unknown>[]).map((x) => ({ min: Number(x.min) || 0, title: String(x.title ?? "").trim().slice(0, 120), text: String(x.text ?? "").trim().slice(0, 1000), tag: String(x.tag ?? "").trim().slice(0, 60) || undefined, button_label: String(x.button_label ?? "").trim().slice(0, 40) || undefined, button_url: /^https:\/\//.test(String(x.button_url ?? "")) ? String(x.button_url).slice(0, 500) : undefined })).filter((x) => x.title);
  if (!questions.length) return { error: "Add at least one question with two or more answers." };
  if (!results.length) return { error: "Add at least one result." };
  const slug = slugify(text(fd, "slug", 60));
  if (!slug) return { error: "The web address can use letters, numbers and dashes." };
  const supabase = await createClient();
  const { error } = await supabase
    .from("quizzes")
    .update({ title: text(fd, "title", 120) || "Quiz", slug, intro: text(fd, "intro", 1000) || null, questions, results: results.sort((a, b) => a.min - b.min), ask_phone: fd.get("ask_phone") === "on", tag_on_complete: text(fd, "tag_on_complete", 60) || null, published: fd.get("published") === "on" })
    .eq("id", text(fd, "id", 40))
    .eq("account_id", ws.account.id);
  if (error) return { error: error.code === "23505" ? "Another quiz uses that web address." : "We couldn't save the quiz." };
  refresh();
  return { ok: "Saved." };
}

// ---- Webinars ------------------------------------------------------------------------------------

export async function saveWebinar(_p: ActionResult, fd: FormData): Promise<ActionResult> {
  const ws = await access();
  if (!ws) return { error: NO_ACCESS };
  const title = text(fd, "title", 160);
  const local = isoLocal(text(fd, "starts_at", 20));
  if (!title) return { error: "Give the event a title." };
  if (!local) return { error: "Pick the date and time." };
  const join = text(fd, "join_url", 500);
  const replay = text(fd, "replay_url", 500);
  if ((join && !/^https:\/\//.test(join)) || (replay && !/^https:\/\//.test(replay))) return { error: "Links must start with https://" };
  const id = text(fd, "id", 40);
  const row = {
    title,
    description: text(fd, "description", 4000) || null,
    host_name: text(fd, "host_name", 80) || null,
    starts_at: londonToUtc(local),
    duration_minutes: Math.max(10, Math.min(600, Number(text(fd, "duration_minutes", 4)) || 60)),
    join_url: join || null,
    replay_url: replay || null,
    tag_on_register: text(fd, "tag_on_register", 60) || null,
    reminders: fd.getAll("reminders").includes("on"),
    published: id ? fd.get("published") === "on" : true,
  };
  const supabase = await createClient();
  if (id) {
    const slug = slugify(text(fd, "slug", 60));
    if (!slug) return { error: "The web address can use letters, numbers and dashes." };
    const { error } = await supabase.from("webinars").update({ ...row, slug }).eq("id", id).eq("account_id", ws.account.id);
    if (error) return { error: error.code === "23505" ? "Another event uses that web address." : "We couldn't save the event." };
    refresh();
    return { ok: "Saved." };
  }
  const { data, error } = await supabase.from("webinars").insert({ account_id: ws.account.id, slug: await uniqueSlug("webinars", ws.account.id, title), ...row }).select("id").single();
  if (error || !data) return { error: "We couldn't create the event." };
  redirect(`/webinars/${data.id}`);
}

// ---- Link in bio ---------------------------------------------------------------------------------

export async function saveLinkPage(_p: ActionResult, fd: FormData): Promise<ActionResult> {
  const ws = await access();
  if (!ws) return { error: NO_ACCESS };
  const title = text(fd, "title", 80);
  if (!title) return { error: "Add a title." };
  const links = (json(fd, "links") as Record<string, unknown>[])
    .map((l) => ({ label: String(l.label ?? "").trim().slice(0, 80), url: String(l.url ?? "").trim().slice(0, 500), clicks: Number(l.clicks) || 0 }))
    .filter((l) => l.label && /^(https:\/\/|mailto:|tel:)/.test(l.url))
    .slice(0, 20);
  const avatar = text(fd, "avatar_url", 500);
  const colour = text(fd, "colour", 7);
  const row = { title, bio: text(fd, "bio", 300) || null, avatar_url: /^https:\/\//.test(avatar) ? avatar : null, colour: /^#[0-9a-fA-F]{6}$/.test(colour) ? colour : null, links, published: text(fd, "id", 40) ? fd.get("published") === "on" : true };
  const supabase = await createClient();
  const id = text(fd, "id", 40);
  if (id) {
    const slug = slugify(text(fd, "slug", 60));
    if (!slug) return { error: "The web address can use letters, numbers and dashes." };
    const { error } = await supabase.from("link_pages").update({ ...row, slug }).eq("id", id).eq("account_id", ws.account.id);
    if (error) return { error: error.code === "23505" ? "Another page uses that web address." : "We couldn't save the page." };
    refresh();
    return { ok: "Saved." };
  }
  const { data, error } = await supabase.from("link_pages").insert({ account_id: ws.account.id, slug: await uniqueSlug("link_pages", ws.account.id, title), ...row }).select("id").single();
  if (error || !data) return { error: "We couldn't create the page." };
  redirect(`/link-in-bio/${data.id}`);
}

// ---- Blog and SEO ----------------------------------------------------------------------------------

async function aiPost(business: string, topic: string, kind: "post" | "location", location?: string) {
  return write(
    kind === "location"
      ? "You write helpful local service pages for a small business's website, for SEO. 450 to 650 words in simple markdown (## headings, short paragraphs, a bulleted list), specific to the area without inventing facts about the business (no made-up addresses, prices, awards or years). End with a call to action to get in touch."
      : "You write helpful blog posts for a small business's website, for SEO. 600 to 900 words in simple markdown (## headings, short paragraphs, a bulleted list or two). Practical and specific; never invent facts about the business. End with a short call to action.",
    `Business: ${business}\n${kind === "location" ? `Service: ${topic}\nArea: ${location}` : `Topic: ${topic}`}`,
    {
      properties: { title: { type: "string" }, seo_title: { type: "string", description: "Under 60 characters" }, meta_description: { type: "string", description: "Under 155 characters" }, excerpt: { type: "string" }, body: { type: "string" } },
      required: ["title", "seo_title", "meta_description", "excerpt", "body"],
    },
    2400,
    true,
  );
}

export async function createPost(_p: ActionResult, fd: FormData): Promise<ActionResult> {
  const ws = await access("sites.manage");
  if (!ws) return { error: NO_ACCESS };
  const topic = text(fd, "topic", 300);
  const areas = text(fd, "areas", 1500)
    .split(/[\n,]/)
    .map((a) => a.trim())
    .filter(Boolean)
    .slice(0, 10);
  if (!topic) return { error: "Say what to write about." };
  const supabase = await createClient();
  if (areas.length) {
    // Location pages: one per area, written side by side (3 at a time so it finishes quickly).
    const results = await Promise.all(areas.slice(0, 3).map(async (area) => ({ area, r: await aiPost(ws.account.name, topic, "location", area) })));
    let made = 0;
    for (const { area, r } of results) {
      if (r.error || !r.input) continue;
      const i = r.input;
      const title = String(i.title ?? `${topic} in ${area}`).slice(0, 160);
      await supabase.from("blog_posts").insert({ account_id: ws.account.id, kind: "location", location: area, slug: await uniqueSlug("blog_posts", ws.account.id, `${topic} ${area}`), title, excerpt: String(i.excerpt ?? "").slice(0, 400), body: String(i.body ?? "").slice(0, 60000), seo_title: String(i.seo_title ?? title).slice(0, 70), meta_description: String(i.meta_description ?? "").slice(0, 170) });
      made++;
    }
    refresh();
    if (!made) return { error: results[0]?.r.error ?? "The AI couldn't write the pages. Try again." };
    return { ok: `${made} location page${made === 1 ? "" : "s"} written as drafts.${areas.length > 3 ? " Add the other areas in another go (3 at a time)." : ""}` };
  }
  const r = fd.get("ai") === "on" ? await aiPost(ws.account.name, topic, "post") : { input: { title: topic, body: "" } };
  if ("error" in r && r.error) return { error: r.error };
  const i = (r.input ?? {}) as Record<string, unknown>;
  const title = String(i.title ?? topic).slice(0, 160);
  const { data, error } = await supabase
    .from("blog_posts")
    .insert({ account_id: ws.account.id, kind: "post", slug: await uniqueSlug("blog_posts", ws.account.id, title), title, excerpt: i.excerpt ? String(i.excerpt).slice(0, 400) : null, body: String(i.body ?? "").slice(0, 60000), seo_title: i.seo_title ? String(i.seo_title).slice(0, 70) : null, meta_description: i.meta_description ? String(i.meta_description).slice(0, 170) : null })
    .select("id")
    .single();
  if (error || !data) return { error: "We couldn't create the post." };
  redirect(`/blog/${data.id}`);
}

export async function savePost2(_p: ActionResult, fd: FormData): Promise<ActionResult> {
  const ws = await access("sites.manage");
  if (!ws) return { error: NO_ACCESS };
  const slug = slugify(text(fd, "slug", 100), 100);
  if (!slug) return { error: "The web address can use letters, numbers and dashes." };
  const publish = fd.get("published") === "on";
  const supabase = await createClient();
  const { data: cur } = await supabase.from("blog_posts").select("published_at").eq("id", text(fd, "id", 40)).eq("account_id", ws.account.id).maybeSingle();
  const { error } = await supabase
    .from("blog_posts")
    .update({
      title: text(fd, "title", 160) || "Untitled",
      slug,
      excerpt: text(fd, "excerpt", 400) || null,
      body: String(fd.get("body") ?? "").slice(0, 60000),
      seo_title: text(fd, "seo_title", 70) || null,
      meta_description: text(fd, "meta_description", 170) || null,
      status: publish ? "published" : "draft",
      published_at: publish ? (cur?.published_at ?? new Date().toISOString()) : null,
    })
    .eq("id", text(fd, "id", 40))
    .eq("account_id", ws.account.id);
  if (error) return { error: error.code === "23505" ? "Another post uses that web address." : "We couldn't save the post." };
  refresh();
  return { ok: publish ? "Saved and published." : "Saved as a draft." };
}

/** Deletes a quiz, event, link page, blog post or campaign. */
export async function deleteItem(_p: ActionResult, fd: FormData): Promise<ActionResult> {
  const kind = text(fd, "kind", 20);
  const map: Record<string, { table: string; back: string; perm: "marketing.manage" | "sites.manage" }> = {
    quiz: { table: "quizzes", back: "/quizzes", perm: "marketing.manage" },
    webinar: { table: "webinars", back: "/webinars", perm: "marketing.manage" },
    links: { table: "link_pages", back: "/link-in-bio", perm: "marketing.manage" },
    post: { table: "blog_posts", back: "/blog", perm: "sites.manage" },
    campaign: { table: "broadcasts", back: "/campaigns", perm: "marketing.manage" },
  };
  const m = map[kind];
  if (!m) return { error: "Unknown item." };
  const ws = await access(m.perm);
  if (!ws) return { error: NO_ACCESS };
  const supabase = await createClient();
  await supabase.from(m.table).delete().eq("id", text(fd, "id", 40)).eq("account_id", ws.account.id);
  redirect(m.back);
}
