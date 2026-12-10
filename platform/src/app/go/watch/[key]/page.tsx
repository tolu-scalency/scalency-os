import type { Metadata } from "next";
import { adminClient } from "@/lib/admin";
import { logActivity, tagContact } from "@/lib/growth";
import { nowMs } from "@/lib/money";
import { NotFoundCard, PublicCard, PublicShell, brandColour } from "../../shell";

export const dynamic = "force-dynamic";
export const metadata: Metadata = { title: { absolute: "Video" }, robots: { index: false, follow: false } };

type Props = { params: Promise<{ key: string }>; searchParams: Promise<{ c?: string }> };

/** Loom, YouTube and Vimeo links as an embeddable player address. */
function embed(url: string) {
  try {
    const u = new URL(url);
    if (u.hostname.endsWith("loom.com")) return url.replace("/share/", "/embed/");
    if (u.hostname === "youtu.be") return `https://www.youtube.com/embed/${u.pathname.slice(1)}`;
    if (u.hostname.endsWith("youtube.com")) return `https://www.youtube.com/embed/${u.searchParams.get("v") ?? u.pathname.split("/").pop()}`;
    if (u.hostname.endsWith("vimeo.com")) return `https://player.vimeo.com/video/${u.pathname.split("/").filter(Boolean).pop()}`;
  } catch {
    return null;
  }
  return null;
}

export default async function Watch({ params, searchParams }: Props) {
  const [{ key }, { c }] = await Promise.all([params, searchParams]);
  const admin = adminClient();
  if (!admin || !/^[A-Za-z0-9]{6,40}$/.test(key)) return <NotFoundCard title="This video isn't available" />;
  const { data: v } = await admin.from("video_links").select("*").eq("public_key", key).maybeSingle();
  if (!v) return <NotFoundCard title="This video isn't available" />;
  const { data: acc } = await admin.from("accounts").select("name, branding").eq("id", v.account_id).single();

  // Who watched: the lead's own link carries their contact id.
  let contactId: string | null = null;
  if (c && /^[0-9a-f-]{36}$/.test(c)) {
    const { data: ok } = await admin.from("contacts").select("id").eq("id", c).eq("account_id", v.account_id).maybeSingle();
    contactId = ok?.id ?? null;
  }
  const hourAgo = new Date(nowMs() - 3600000).toISOString();
  const { data: recent } = contactId ? await admin.from("video_views").select("id").eq("link_id", v.id).eq("contact_id", contactId).gte("viewed_at", hourAgo).limit(1) : { data: [] };
  if (!recent?.length) {
    await admin.from("video_views").insert({ account_id: v.account_id, link_id: v.id, contact_id: contactId });
    await admin.from("video_links").update({ views: (v.views ?? 0) + 1 }).eq("id", v.id);
    if (contactId) {
      await logActivity(admin, v.account_id, contactId, "video", `Watched the video "${v.title}"`);
      await tagContact(admin, v.account_id, contactId, v.tag_on_view);
    }
  }
  const src = embed(v.video_url);
  return (
    <PublicShell business={acc?.name ?? ""} colour={brandColour(acc?.branding)} wide>
      <PublicCard className="!p-0 overflow-hidden">
        {src ? (
          <div className="relative aspect-video w-full bg-black">
            <iframe src={src} title={v.title} className="absolute inset-0 h-full w-full" allow="autoplay; fullscreen; picture-in-picture" allowFullScreen />
          </div>
        ) : (
          <a href={v.video_url} target="_blank" rel="noreferrer" className="block p-8 text-center font-semibold" style={{ color: "var(--pub)" }}>
            Watch the video
          </a>
        )}
        <div className="p-6">
          <h1 className="text-[22px] font-semibold tracking-[-0.02em] text-[#0b2447]">{v.title}</h1>
          {v.message && <p className="mt-2 whitespace-pre-line text-[15px] text-[#334155]">{v.message}</p>}
          {v.button_url && (
            <a href={v.button_url} className="mt-5 inline-flex min-h-12 items-center rounded-xl px-6 text-[15px] font-semibold text-white" style={{ background: "var(--pub)" }}>
              {v.button_label || "Book a call"}
            </a>
          )}
        </div>
      </PublicCard>
    </PublicShell>
  );
}
