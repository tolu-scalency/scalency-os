import "server-only";
import type { SupabaseClient } from "@supabase/supabase-js";
import { META_API } from "./channels";
import { open } from "./secret-box";
import { logActivity, queueMessage } from "./growth";

// The clock's marketing jobs: email and text campaigns, webinar reminders and scheduled social posts.

const londonHour = () => Number(new Intl.DateTimeFormat("en-GB", { timeZone: "Europe/London", hour: "2-digit", hour12: false }).format(new Date()));

export type Audience = { all?: boolean; tags?: string[]; exclude_tags?: string[] };

/** Contacts a campaign goes to: everyone, or anyone with one of the tags, minus excluded tags and test contacts. */
export async function audienceIds(admin: SupabaseClient, accountId: string, channel: "email" | "sms", a: Audience): Promise<string[]> {
  const pick = new Set<string>();
  const col = channel === "email" ? "email" : "phone";
  const unsub = channel === "email" ? "email_unsubscribed_at" : "sms_unsubscribed_at";
  if (a.all || !a.tags?.length) {
    for (let from = 0; from < 50000; from += 1000) {
      const { data } = await admin.from("contacts").select("id").eq("account_id", accountId).not(col, "is", null).is(unsub, null).eq("is_test", false).range(from, from + 999);
      for (const c of data ?? []) pick.add(c.id);
      if (!data || data.length < 1000) break;
    }
  } else {
    const { data: tags } = await admin.from("tags").select("id").eq("account_id", accountId).in("name", a.tags);
    const ids = (tags ?? []).map((t) => t.id);
    if (ids.length) {
      const { data } = await admin.from("contact_tags").select("contact_id, contacts!inner(" + col + ", " + unsub + ", is_test)").eq("account_id", accountId).in("tag_id", ids).not(`contacts.${col}`, "is", null).is(`contacts.${unsub}`, null).eq("contacts.is_test", false).limit(50000);
      for (const r of (data ?? []) as unknown as { contact_id: string }[]) pick.add(r.contact_id);
    }
  }
  if (a.exclude_tags?.length) {
    const { data: tags } = await admin.from("tags").select("id").eq("account_id", accountId).in("name", a.exclude_tags);
    if (tags?.length) {
      const { data } = await admin.from("contact_tags").select("contact_id").eq("account_id", accountId).in("tag_id", tags.map((t) => t.id)).limit(50000);
      for (const r of data ?? []) pick.delete(r.contact_id);
    }
  }
  return [...pick];
}

export async function runBroadcasts(admin: SupabaseClient) {
  const { data: due } = await admin.from("broadcasts").select("*").in("status", ["scheduled", "sending"]).lte("scheduled_at", new Date().toISOString()).order("scheduled_at").limit(3);
  for (const b of due ?? []) {
    // Texts only go out 8am to 9pm UK time.
    if (b.channel === "sms") {
      const h = londonHour();
      if (h < 8 || h >= 21) continue;
    }
    if (b.status === "scheduled") {
      const ids = await audienceIds(admin, b.account_id, b.channel, b.audience as Audience);
      for (let i = 0; i < ids.length; i += 500) {
        await admin.from("broadcast_recipients").upsert(ids.slice(i, i + 500).map((id) => ({ broadcast_id: b.id, contact_id: id, account_id: b.account_id })), { onConflict: "broadcast_id,contact_id", ignoreDuplicates: true });
      }
      await admin.from("broadcasts").update({ status: "sending", started_at: new Date().toISOString(), total: ids.length }).eq("id", b.id).eq("status", "scheduled");
    }
    const { data: batch } = await admin.from("broadcast_recipients").select("contact_id").eq("broadcast_id", b.id).is("message_id", null).is("skipped_reason", null).limit(150);
    let queued = 0;
    let skipped = 0;
    for (const r of batch ?? []) {
      const q = await queueMessage(admin, { accountId: b.account_id, contactId: r.contact_id, channel: b.channel, subject: b.subject ?? undefined, body: b.body, marketing: true });
      if (q.id) queued++;
      else skipped++;
      await admin
        .from("broadcast_recipients")
        .update(q.id ? { message_id: q.id } : { skipped_reason: q.skipped ?? "Skipped" })
        .eq("broadcast_id", b.id)
        .eq("contact_id", r.contact_id);
    }
    const { count: left } = await admin.from("broadcast_recipients").select("contact_id", { count: "exact", head: true }).eq("broadcast_id", b.id).is("message_id", null).is("skipped_reason", null);
    const { data: cur } = await admin.from("broadcasts").select("queued, skipped").eq("id", b.id).single();
    await admin
      .from("broadcasts")
      .update({ queued: (cur?.queued ?? 0) + queued, skipped: (cur?.skipped ?? 0) + skipped, ...(left ? {} : { status: "sent", finished_at: new Date().toISOString() }) })
      .eq("id", b.id);
  }
}

const when = (iso: string) => new Date(iso).toLocaleString("en-GB", { weekday: "long", day: "numeric", month: "long", hour: "numeric", minute: "2-digit", timeZone: "Europe/London" });

export async function webinarEmail(admin: SupabaseClient, w: Record<string, unknown>, contactId: string, kind: "confirm" | "day" | "hour" | "replay") {
  const title = String(w.title);
  const at = when(String(w.starts_at));
  const join = (w.join_url as string) || "the link we'll send before it starts";
  const copy = {
    confirm: { s: `You're registered: ${title}`, b: `Hi {{first_name}},\n\nYou're registered for ${title} on ${at} (UK time).\n\nJoin here: ${join}\n\nWe'll remind you the day before and an hour before.` },
    day: { s: `Tomorrow: ${title}`, b: `Hi {{first_name}},\n\nA reminder that ${title} is tomorrow, ${at} (UK time).\n\nJoin here: ${join}` },
    hour: { s: `Starting in 1 hour: ${title}`, b: `Hi {{first_name}},\n\n${title} starts in an hour.\n\nJoin here: ${join}` },
    replay: { s: `Replay: ${title}`, b: `Hi {{first_name}},\n\nThanks for registering for ${title}. Here's the replay:\n${w.replay_url}` },
  }[kind];
  return queueMessage(admin, { accountId: String(w.account_id), contactId, channel: "email", subject: copy.s, body: copy.b });
}

export async function runWebinars(admin: SupabaseClient) {
  const now = Date.now();
  const { data: list } = await admin
    .from("webinars")
    .select("*")
    .eq("reminders", true)
    .gte("starts_at", new Date(now - 3 * 86400000).toISOString())
    .lte("starts_at", new Date(now + 26 * 3600000).toISOString())
    .limit(20);
  for (const w of list ?? []) {
    const start = new Date(w.starts_at).getTime();
    const jobs: { col: string; due: boolean; kind: "day" | "hour" | "replay" }[] = [
      { col: "reminded_day_at", due: start - now <= 24 * 3600000 && start - now > 2 * 3600000, kind: "day" },
      { col: "reminded_hour_at", due: start - now <= 3600000 && start > now, kind: "hour" },
      { col: "replay_sent_at", due: Boolean(w.replay_url) && now > start + w.duration_minutes * 60000, kind: "replay" },
    ];
    for (const j of jobs.filter((x) => x.due)) {
      const { data: people } = await admin.from("webinar_registrants").select("contact_id").eq("webinar_id", w.id).is(j.col, null).limit(100);
      for (const p of people ?? []) {
        await webinarEmail(admin, w, p.contact_id, j.kind);
        await admin.from("webinar_registrants").update({ [j.col]: new Date().toISOString() }).eq("webinar_id", w.id).eq("contact_id", p.contact_id);
      }
    }
  }
}

/** Posts to Facebook (page) and Instagram (needs an image) through the workspace's Meta connection.
 *  LinkedIn, TikTok and Google Business Profile get a task with the text, ready to paste. */
export async function publishPost(admin: SupabaseClient, p: { id: string; account_id: string; networks: string[]; body: string; image_url: string | null }) {
  const results: Record<string, string> = {};
  for (const n of p.networks) {
    try {
      if (n === "facebook") {
        const { data: conn } = await admin.from("channel_connections").select("external_id, token_sealed").eq("account_id", p.account_id).eq("kind", "messenger").eq("status", "connected").limit(1).maybeSingle();
        if (!conn) throw new Error("Connect your Facebook page in Settings, Channels");
        const token = open(conn.token_sealed as string);
        const res = await fetch(`${META_API}/${conn.external_id}/${p.image_url ? "photos" : "feed"}`, {
          method: "POST",
          headers: { "content-type": "application/json" },
          body: JSON.stringify(p.image_url ? { url: p.image_url, caption: p.body, access_token: token } : { message: p.body, access_token: token }),
          signal: AbortSignal.timeout(20_000),
        });
        const d = (await res.json().catch(() => ({}))) as { id?: string; error?: { message?: string } };
        if (!res.ok) throw new Error(d.error?.message ?? `Facebook error ${res.status}`);
        results[n] = "posted";
      } else if (n === "instagram") {
        if (!p.image_url) throw new Error("Instagram posts need an image");
        const { data: conn } = await admin.from("channel_connections").select("external_id, token_sealed").eq("account_id", p.account_id).eq("kind", "instagram").eq("status", "connected").limit(1).maybeSingle();
        if (!conn) throw new Error("Connect Instagram in Settings, Channels");
        const token = open(conn.token_sealed as string);
        const base = `https://graph.instagram.com/v21.0/${conn.external_id}`;
        const c = await fetch(`${base}/media`, { method: "POST", headers: { authorization: `Bearer ${token}`, "content-type": "application/json" }, body: JSON.stringify({ image_url: p.image_url, caption: p.body }), signal: AbortSignal.timeout(30_000) });
        const cd = (await c.json().catch(() => ({}))) as { id?: string; error?: { message?: string } };
        if (!c.ok || !cd.id) throw new Error(cd.error?.message ?? `Instagram error ${c.status}`);
        const pub = await fetch(`${base}/media_publish`, { method: "POST", headers: { authorization: `Bearer ${token}`, "content-type": "application/json" }, body: JSON.stringify({ creation_id: cd.id }), signal: AbortSignal.timeout(30_000) });
        const pd = (await pub.json().catch(() => ({}))) as { error?: { message?: string } };
        if (!pub.ok) throw new Error(pd.error?.message ?? `Instagram error ${pub.status}`);
        results[n] = "posted";
      } else {
        const where = { linkedin: "LinkedIn", tiktok: "TikTok", google: "Google Business Profile" }[n] ?? n;
        await admin.from("tasks").insert({ account_id: p.account_id, title: `Post to ${where}: ${p.body.slice(0, 120)}`.slice(0, 200), due_on: new Date().toISOString().slice(0, 10) });
        results[n] = "task";
      }
    } catch (e) {
      results[n] = `failed: ${(e instanceof Error ? e.message : String(e)).slice(0, 200)}`;
    }
  }
  const failed = Object.values(results).filter((r) => r.startsWith("failed")).length;
  const status = failed === 0 ? "posted" : failed === p.networks.length ? "failed" : "partly_posted";
  await admin.from("social_posts").update({ status, results, posted_at: new Date().toISOString() }).eq("id", p.id);
  return { status, results };
}

export async function runSocial(admin: SupabaseClient) {
  const { data: due } = await admin.from("social_posts").select("id, account_id, networks, body, image_url").eq("status", "scheduled").lte("scheduled_at", new Date().toISOString()).limit(10);
  for (const p of due ?? []) {
    const { data: claimed } = await admin.from("social_posts").update({ status: "draft" }).eq("id", p.id).eq("status", "scheduled").select("id");
    if (claimed?.length) await publishPost(admin, p);
  }
}

/** Signs a contact up for a webinar (from the public page), with the confirmation email. */
export async function registerForWebinar(admin: SupabaseClient, w: Record<string, unknown>, contactId: string) {
  const { error } = await admin.from("webinar_registrants").insert({ webinar_id: w.id, contact_id: contactId, account_id: w.account_id });
  if (error) return false; // already registered
  await admin.from("webinars").update({ registrants: Number(w.registrants ?? 0) + 1 }).eq("id", w.id);
  await logActivity(admin, String(w.account_id), contactId, "webinar", `Registered for ${w.title}`);
  await webinarEmail(admin, w, contactId, "confirm");
  return true;
}
