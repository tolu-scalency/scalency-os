import type { Metadata } from "next";
import Link from "next/link";
import { adminClient } from "@/lib/admin";
import { accountBySlug, mdToHtml } from "@/lib/growth";
import { appUrl } from "@/lib/money";
import { NotFoundCard, PublicCard, PublicShell, brandColour } from "../../../shell";

export const dynamic = "force-dynamic";

type Props = { params: Promise<{ ws: string; slug: string }> };

async function load(ws: string, slug: string) {
  const admin = adminClient();
  const acc = admin ? await accountBySlug(admin, ws) : null;
  if (!admin || !acc || !/^[a-z0-9-]{1,100}$/.test(slug)) return null;
  const { data: p } = await admin.from("blog_posts").select("*").eq("account_id", acc.id).eq("slug", slug).eq("status", "published").maybeSingle();
  return p ? { acc, p } : null;
}

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { ws, slug } = await params;
  const x = await load(ws, slug);
  if (!x) return { title: { absolute: "Blog" } };
  return {
    title: { absolute: x.p.seo_title || `${x.p.title} · ${x.acc.name}` },
    description: x.p.meta_description ?? x.p.excerpt ?? undefined,
    alternates: { canonical: `${appUrl()}/go/blog/${ws}/${slug}` },
    openGraph: { title: x.p.seo_title || x.p.title, description: x.p.meta_description ?? undefined, type: "article" },
  };
}

export default async function BlogPost({ params }: Props) {
  const { ws, slug } = await params;
  const x = await load(ws, slug);
  if (!x) return <NotFoundCard title="This post isn't available" />;
  return (
    <PublicShell business={x.acc.name} colour={brandColour(x.acc.branding)} wide>
      <Link href={`/go/blog/${ws}`} className="text-[13.5px] font-medium" style={{ color: "var(--pub)" }}>
        All posts
      </Link>
      <PublicCard>
        <article className="blog">
          <h1 className="text-[30px] font-semibold leading-tight tracking-[-0.02em] text-[#0b2447]">{x.p.title}</h1>
          {x.p.published_at && <div className="mt-2 text-[13px] text-[#8a96a8]">{new Date(x.p.published_at).toLocaleDateString("en-GB", { day: "numeric", month: "long", year: "numeric" })}</div>}
          <div className="mt-6 text-[16px] leading-[1.75] text-[#334155] [&_a]:underline [&_h2]:mb-2 [&_h2]:mt-8 [&_h2]:text-[21px] [&_h2]:font-semibold [&_h2]:text-[#0b2447] [&_h3]:mb-2 [&_h3]:mt-6 [&_h3]:text-[17px] [&_h3]:font-semibold [&_h3]:text-[#0b2447] [&_li]:mb-1 [&_p]:mb-4 [&_ul]:mb-4 [&_ul]:list-disc [&_ul]:pl-6" dangerouslySetInnerHTML={{ __html: mdToHtml(x.p.body) }} />
        </article>
      </PublicCard>
    </PublicShell>
  );
}
