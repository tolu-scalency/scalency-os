import { adminClient } from "@/lib/admin";
import { accountBySlug } from "@/lib/growth";

// Counts a click on a link-in-bio button, then sends the visitor on.
export async function GET(_req: Request, { params }: { params: Promise<{ ws: string; slug: string; i: string }> }) {
  const { ws, slug, i } = await params;
  const admin = adminClient();
  const acc = admin ? await accountBySlug(admin, ws) : null;
  if (!admin || !acc) return new Response("Not found", { status: 404 });
  const { data: p } = await admin.from("link_pages").select("id, links").eq("account_id", acc.id).eq("slug", slug).eq("published", true).maybeSingle();
  const links = (p?.links ?? []) as { label: string; url: string; clicks?: number }[];
  const n = Number(i);
  const link = Number.isInteger(n) ? links[n] : undefined;
  if (!p || !link || !/^(https:\/\/|mailto:|tel:)/.test(link.url)) return new Response("Not found", { status: 404 });
  links[n] = { ...link, clicks: (link.clicks ?? 0) + 1 };
  await admin.from("link_pages").update({ links }).eq("id", p.id);
  return new Response(null, { status: 302, headers: { location: link.url, "cache-control": "no-store" } });
}
