import type { Metadata } from "next";
import { adminClient } from "@/lib/admin";
import { accountBySlug } from "@/lib/growth";
import { nowMs } from "@/lib/money";
import { NotFoundCard, PublicCard, PublicShell, brandColour } from "../../../shell";
import { Signup } from "./signup";

export const dynamic = "force-dynamic";

type Props = { params: Promise<{ ws: string; slug: string }> };

async function load(ws: string, slug: string) {
  const admin = adminClient();
  const acc = admin ? await accountBySlug(admin, ws) : null;
  if (!admin || !acc || !/^[a-z0-9-]{1,60}$/.test(slug)) return null;
  const { data: w } = await admin.from("webinars").select("title, description, host_name, starts_at, duration_minutes, replay_url, published").eq("account_id", acc.id).eq("slug", slug).maybeSingle();
  return w?.published ? { acc, w } : null;
}

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { ws, slug } = await params;
  const x = await load(ws, slug);
  return { title: { absolute: x ? `${x.w.title} · ${x.acc.name}` : "Event" }, description: x?.w.description?.slice(0, 155) };
}

export default async function PublicEvent({ params }: Props) {
  const { ws, slug } = await params;
  const x = await load(ws, slug);
  if (!x) return <NotFoundCard title="This event isn't available" />;
  const { w } = x;
  const past = new Date(w.starts_at).getTime() + w.duration_minutes * 60000 < nowMs();
  const when = new Date(w.starts_at).toLocaleString("en-GB", { weekday: "long", day: "numeric", month: "long", hour: "numeric", minute: "2-digit", timeZone: "Europe/London" });
  return (
    <PublicShell business={x.acc.name} colour={brandColour(x.acc.branding)}>
      <PublicCard>
        <div className="text-[13px] font-medium uppercase tracking-[0.08em]" style={{ color: "var(--pub)" }}>
          {past ? "Replay" : "Free live event"}
        </div>
        <h1 className="mt-1 text-[28px] font-semibold leading-tight tracking-[-0.02em] text-[#0b2447]">{w.title}</h1>
        <p className="mt-2 text-[14.5px] font-medium text-[#334155]">
          {when} UK time · {w.duration_minutes} minutes{w.host_name ? ` · with ${w.host_name}` : ""}
        </p>
        {w.description && <p className="mt-4 whitespace-pre-line text-[15px] leading-relaxed text-[#334155]">{w.description}</p>}
      </PublicCard>
      <PublicCard>
        {past && w.replay_url ? (
          <a href={w.replay_url} className="flex min-h-12 items-center justify-center rounded-xl text-[15px] font-semibold text-white" style={{ background: "var(--pub)" }}>
            Watch the replay
          </a>
        ) : past ? (
          <p className="text-center text-[15px] text-[#52627a]">This event has finished.</p>
        ) : (
          <Signup ws={ws} slug={slug} joinNote="We've emailed you the details, and we'll remind you before it starts." />
        )}
      </PublicCard>
    </PublicShell>
  );
}
