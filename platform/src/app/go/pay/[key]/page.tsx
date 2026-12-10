import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { adminClient } from "@/lib/admin";
import { appUrl, money } from "@/lib/money";
import { createCheckout, getSession, stripeKey } from "@/lib/stripe";
import { recordStripe } from "@/lib/payments";
import { cleanEmail } from "@/lib/growth";
import { NotFoundCard, PublicButton, PublicCard, PublicShell, brandColour, pubInput } from "../../shell";

export const dynamic = "force-dynamic";
export const metadata: Metadata = { title: { absolute: "Pay" }, robots: { index: false, follow: false } };

type Props = { params: Promise<{ key: string }>; searchParams: Promise<{ session?: string; cancelled?: string; error?: string }> };

async function load(key: string) {
  const admin = adminClient();
  if (!admin || !/^[A-Za-z0-9]{6,40}$/.test(key)) return null;
  const { data: link } = await admin.from("payment_links").select("*").eq("public_key", key).maybeSingle();
  if (!link) return null;
  const { data: acc } = await admin.from("accounts").select("name, branding").eq("id", link.account_id).single();
  return { admin, link, acc };
}

async function start(fd: FormData) {
  "use server";
  const key = String(fd.get("key") ?? "");
  const email = cleanEmail(String(fd.get("email") ?? ""));
  if (!email) redirect(`/go/pay/${key}?error=email`);
  const x = await load(key);
  if (!x || !x.link.active) redirect(`/go/pay/${key}`);
  const sk = await stripeKey(x.admin, x.link.account_id);
  if (!sk) redirect(`/go/pay/${key}?cancelled=1`);
  const base = `${appUrl()}/go/pay/${key}`;
  const session = await createCheckout(sk, {
    amountPence: x.link.amount_pence,
    currency: x.link.currency,
    name: x.link.title,
    email,
    successUrl: `${base}?session={CHECKOUT_SESSION_ID}`,
    cancelUrl: `${base}?cancelled=1`,
    metadata: { link_id: x.link.id, account_id: x.link.account_id, payer_name: String(fd.get("name") ?? "").slice(0, 100) },
  }).catch(() => null);
  if (!session) redirect(`/go/pay/${key}?cancelled=1`);
  redirect(session.url);
}

export default async function PayLink({ params, searchParams }: Props) {
  const [{ key }, sp] = await Promise.all([params, searchParams]);
  const x = await load(key);
  if (!x) return <NotFoundCard title="This payment link isn't available" />;
  let paid = false;
  if (sp.session && /^cs_[A-Za-z0-9_]+$/.test(sp.session)) {
    const sk = await stripeKey(x.admin, x.link.account_id);
    const s = sk ? await getSession(sk, sp.session).catch(() => null) : null;
    if (s && s.metadata?.link_id === x.link.id) paid = await recordStripe(x.admin, x.link.account_id, s);
  }
  return (
    <PublicShell business={x.acc?.name ?? ""} colour={brandColour(x.acc?.branding)}>
      <PublicCard>
        <h1 className="text-[24px] font-semibold tracking-[-0.02em] text-[#0b2447]">{x.link.title}</h1>
        {x.link.description && <p className="mt-2 whitespace-pre-line text-[14.5px] text-[#52627a]">{x.link.description}</p>}
        <div className="mt-4 text-[30px] font-semibold text-[#0b2447]">{money(x.link.amount_pence, x.link.currency)}</div>
        {paid ? (
          <p className="mt-6 rounded-xl bg-[#e9f8ef] px-4 py-3 text-[14.5px] font-medium text-[#14633a]">Payment received. Thank you, a receipt is on its way from Stripe.</p>
        ) : !x.link.active ? (
          <p className="mt-6 text-[14.5px] text-[#52627a]">This link isn&apos;t taking payments right now.</p>
        ) : (
          <form action={start} className="mt-6 flex flex-col gap-3">
            <input type="hidden" name="key" value={key} />
            {sp.cancelled && <p className="rounded-xl bg-[#fff4e5] px-4 py-2.5 text-[13.5px] text-[#7a5410]">The payment wasn&apos;t finished. You can try again.</p>}
            {sp.error && <p className="rounded-xl bg-[#fdecec] px-4 py-2.5 text-[13.5px] text-[#a32020]">Please enter a valid email.</p>}
            <input name="name" placeholder="Your name" autoComplete="name" className={pubInput} />
            <input name="email" type="email" required placeholder="Your email" autoComplete="email" className={pubInput} />
            <PublicButton>Pay by card</PublicButton>
          </form>
        )}
      </PublicCard>
    </PublicShell>
  );
}
