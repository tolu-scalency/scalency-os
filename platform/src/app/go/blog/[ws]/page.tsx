import type { Metadata } from "next";
import Link from "next/link";
import { adminClient } from "@/lib/admin";
import { accountBySlug } from "@/lib/growth";
import { NotFoundCard, PublicShell, brandColour } from "../../shell";

export const dynamic = "force-dynamic";

type Props = { params: Promise<{ ws: string }> };

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { ws } = await params;
  const admin = adminClient();
  const acc = admin ? await accountBySlug(admin, ws) : null;
  return { title: { absolute: acc ? `Blog · ${acc.name}` : "Blog" } };
}

export default async function BlogIndex({ params }: Props) {
  const { ws } = await params;
  const admin = adminClient();
  const acc = admin ? await accountBySlug(admin, ws) : null;
  if (!admin || !acc) return <NotFoundCard title="This blog isn't available" />;
  const { data: posts } = await admin.from("blog_posts").select("slug, title, excerpt, published_at, kind").eq("account_id", acc.id).eq("status", "published").order("published_at", { ascending: false }).limit(100);
  return (
    <PublicShell business={acc.name} colour={brandColour(acc.branding)} wide>
      <h1 className="text-[30px] font-semibold tracking-[-0.02em] text-[#0b2447]">Blog</h1>
      {!posts?.length && <p className="text-[15px] text-[#52627a]">No posts yet.</p>}
      <div className="flex flex-col gap-3">
        {posts?.map((p) => (
          <Link key={p.slug} href={`/go/blog/${ws}/${p.slug}`} className="rounded-2xl bg-white p-5 shadow-sm ring-1 ring-black/[0.04] transition hover:-translate-y-0.5">
            <div className="text-[18px] font-semibold text-[#0b2447]">{p.title}</div>
            {p.excerpt && <p className="mt-1 text-[14.5px] text-[#52627a]">{p.excerpt}</p>}
            <div className="mt-2 text-[12.5px] text-[#8a96a8]">{p.published_at ? new Date(p.published_at).toLocaleDateString("en-GB", { day: "numeric", month: "long", year: "numeric" }) : ""}</div>
          </Link>
        ))}
      </div>
    </PublicShell>
  );
}
