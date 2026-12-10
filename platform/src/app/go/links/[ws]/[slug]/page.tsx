import type { Metadata } from "next";
import { adminClient } from "@/lib/admin";
import { accountBySlug } from "@/lib/growth";
import { NotFoundCard } from "../../../shell";

export const dynamic = "force-dynamic";

type Props = { params: Promise<{ ws: string; slug: string }> };
type L = { label: string; url: string; clicks?: number };

async function load(ws: string, slug: string) {
  const admin = adminClient();
  const acc = admin ? await accountBySlug(admin, ws) : null;
  if (!admin || !acc || !/^[a-z0-9-]{1,60}$/.test(slug)) return null;
  const { data: p } = await admin.from("link_pages").select("*").eq("account_id", acc.id).eq("slug", slug).eq("published", true).maybeSingle();
  return p ? { admin, acc, p } : null;
}

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { ws, slug } = await params;
  const x = await load(ws, slug);
  return { title: { absolute: x?.p.title ?? "Links" }, description: x?.p.bio ?? undefined };
}

export default async function LinkPage({ params }: Props) {
  const { ws, slug } = await params;
  const x = await load(ws, slug);
  if (!x) return <NotFoundCard title="This page isn't available" />;
  const { p } = x;
  await x.admin.from("link_pages").update({ views: (p.views ?? 0) + 1 }).eq("id", p.id);
  const colour = p.colour ?? "#0a5fe3";
  return (
    <main className="min-h-screen bg-[#f4f7fb] px-5 py-12">
      <div className="mx-auto flex max-w-md flex-col items-center gap-4 text-center">
        {/* eslint-disable-next-line @next/next/no-img-element */}
        {p.avatar_url && <img src={p.avatar_url} alt="" className="h-24 w-24 rounded-full object-cover ring-4 ring-white" />}
        <h1 className="text-[24px] font-semibold tracking-[-0.02em] text-[#0b2447]">{p.title}</h1>
        {p.bio && <p className="whitespace-pre-line text-[15px] text-[#52627a]">{p.bio}</p>}
        <div className="mt-2 flex w-full flex-col gap-3">
          {(p.links as L[]).map((l, i) => (
            <a key={i} href={`/go/links/${ws}/${slug}/${i}`} className="flex min-h-14 items-center justify-center rounded-2xl px-5 text-[15.5px] font-semibold text-white shadow-sm transition hover:-translate-y-0.5 hover:brightness-110" style={{ background: colour }}>
              {l.label}
            </a>
          ))}
        </div>
        <p className="mt-6 text-[12px] text-[#8a96a8]">Powered by Scalency</p>
      </div>
    </main>
  );
}
