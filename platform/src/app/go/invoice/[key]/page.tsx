import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { adminClient } from "@/lib/admin";
import { appUrl, money, type LineItem } from "@/lib/money";
import { createCheckout, getSession, stripeKey } from "@/lib/stripe";
import { recordStripe } from "@/lib/payments";
import { NotFoundCard, PublicButton, PublicCard, PublicShell, brandColour } from "../../shell";

export const dynamic = "force-dynamic";
export const metadata: Metadata = { title: { absolute: "Invoice" }, robots: { index: false, follow: false } };

type Props = { params: Promise<{ key: string }>; searchParams: Promise<{ session?: string; cancelled?: string }> };

async function load(key: string) {
  const admin = adminClient();
  if (!admin || !/^[A-Za-z0-9]{6,40}$/.test(key)) return null;
  const { data: inv } = await admin.from("invoices").select("*, contacts(first_name, last_name, email)").eq("public_key", key).maybeSingle();
  if (!inv || inv.status === "draft") return null;
  const [{ data: acc }, { data: s }] = await Promise.all([
    admin.from("accounts").select("name, branding").eq("id", inv.account_id).single(),
    admin.from("payment_settings").select("business_name, address, vat_number, bank_details, stripe_ready").eq("account_id", inv.account_id).maybeSingle(),
  ]);
  return { admin, inv, acc, s };
}

async function pay(fd: FormData) {
  "use server";
  const key = String(fd.get("key") ?? "");
  const x = await load(key);
  if (!x || x.inv.status !== "sent") redirect(`/go/invoice/${key}`);
  const sk = await stripeKey(x.admin, x.inv.account_id);
  if (!sk) redirect(`/go/invoice/${key}`);
  const c = x.inv.contacts as { email: string | null } | null;
  const base = `${appUrl()}/go/invoice/${key}`;
  const session = await createCheckout(sk, {
    amountPence: x.inv.total_pence,
    currency: x.inv.currency,
    name: `Invoice ${x.inv.number}${x.inv.title ? `: ${x.inv.title}` : ""}`,
    email: c?.email,
    successUrl: `${base}?session={CHECKOUT_SESSION_ID}`,
    cancelUrl: `${base}?cancelled=1`,
    metadata: { invoice_id: x.inv.id, contact_id: x.inv.contact_id ?? "", account_id: x.inv.account_id },
  }).catch(() => null);
  if (!session) redirect(`/go/invoice/${key}?cancelled=1`);
  await x.admin.from("invoices").update({ stripe_session_id: session.id }).eq("id", x.inv.id);
  redirect(session.url);
}

export default async function PublicInvoice({ params, searchParams }: Props) {
  const [{ key }, sp] = await Promise.all([params, searchParams]);
  const x = await load(key);
  if (!x) return <NotFoundCard title="This invoice isn't available" text="Please contact the business that sent it." />;
  let { inv } = x;
  if (!inv.viewed_at) await x.admin.from("invoices").update({ viewed_at: new Date().toISOString() }).eq("id", inv.id);
  // Back from Stripe: check the payment straight away.
  if (sp.session && inv.status !== "paid" && /^cs_[A-Za-z0-9_]+$/.test(sp.session)) {
    const sk = await stripeKey(x.admin, inv.account_id);
    if (sk) {
      const s = await getSession(sk, sp.session).catch(() => null);
      if (s && s.metadata?.invoice_id === inv.id && (await recordStripe(x.admin, inv.account_id, s))) inv = { ...inv, status: "paid", paid_at: new Date().toISOString() };
    }
  }
  const business = x.s?.business_name || x.acc?.name || "";
  const c = inv.contacts as { first_name: string | null; last_name: string | null; email: string | null } | null;
  const items = inv.items as LineItem[];

  return (
    <PublicShell business={business} colour={brandColour(x.acc?.branding)} wide>
      <PublicCard>
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div>
            <div className="text-[13px] font-medium uppercase tracking-[0.08em] text-[#8a96a8]">Invoice</div>
            <h1 className="text-[26px] font-semibold tracking-[-0.02em] text-[#0b2447]">{inv.number}</h1>
            {inv.title && <p className="text-[14px] text-[#52627a]">{inv.title}</p>}
          </div>
          <div className="text-right text-[13px] text-[#52627a]">
            <div className="font-semibold text-[#0b2447]">{business}</div>
            {x.s?.address && <div className="whitespace-pre-line">{x.s.address}</div>}
            {x.s?.vat_number && <div>VAT {x.s.vat_number}</div>}
          </div>
        </div>
        <div className="mt-6 grid gap-1 text-[13.5px] text-[#52627a] sm:grid-cols-2">
          <div>
            <span className="font-medium text-[#0b2447]">Billed to: </span>
            {c ? [c.first_name, c.last_name].filter(Boolean).join(" ") || c.email : ""}
          </div>
          <div className="sm:text-right">
            <span className="font-medium text-[#0b2447]">Issued: </span>
            {new Date(inv.sent_at ?? inv.created_at).toLocaleDateString("en-GB")}
            {inv.due_on && (
              <>
                {" · "}
                <span className="font-medium text-[#0b2447]">Due: </span>
                {new Date(inv.due_on).toLocaleDateString("en-GB")}
              </>
            )}
          </div>
        </div>
        <div className="mt-6 divide-y divide-[#eef2f7] border-y border-[#eef2f7] text-[14.5px]">
          {items.map((l, i) => (
            <div key={i} className="flex justify-between gap-4 py-3">
              <span className="text-[#0b2447]">
                {l.name}
                {l.qty !== 1 && <span className="text-[#8a96a8]"> × {l.qty}</span>}
              </span>
              <span className="font-medium text-[#0b2447]">{money(Math.round(l.qty * l.price_pence), inv.currency)}</span>
            </div>
          ))}
        </div>
        <div className="mt-4 flex justify-between text-[18px] font-semibold text-[#0b2447]">
          <span>Total</span>
          <span>{money(inv.total_pence, inv.currency)}</span>
        </div>
        {inv.notes && <p className="mt-5 whitespace-pre-line text-[13.5px] text-[#52627a]">{inv.notes}</p>}
      </PublicCard>

      <PublicCard>
        {inv.status === "paid" ? (
          <div className="text-center">
            <div className="text-[20px] font-semibold text-[#0b2447]">Paid, thank you</div>
            <p className="mt-1 text-[14px] text-[#52627a]">This invoice was paid{inv.paid_at ? ` on ${new Date(inv.paid_at).toLocaleDateString("en-GB")}` : ""}.</p>
          </div>
        ) : inv.status === "void" ? (
          <div className="text-center text-[15px] font-medium text-[#52627a]">This invoice was cancelled and doesn&apos;t need paying.</div>
        ) : (
          <div className="flex flex-col gap-4">
            {sp.cancelled && <p className="rounded-xl bg-[#fff4e5] px-4 py-2.5 text-[13.5px] text-[#7a5410]">The card payment wasn&apos;t finished. You can try again.</p>}
            {x.s?.stripe_ready && (
              <form action={pay}>
                <input type="hidden" name="key" value={key} />
                <PublicButton>Pay {money(inv.total_pence, inv.currency)} by card</PublicButton>
              </form>
            )}
            {x.s?.bank_details && (
              <div className="rounded-xl bg-[#f4f7fb] p-4 text-[13.5px] text-[#0b2447]">
                <div className="mb-1 font-semibold">Pay by bank transfer</div>
                <div className="whitespace-pre-line text-[#52627a]">{x.s.bank_details}</div>
                <div className="mt-2 text-[#52627a]">
                  Reference: <b className="text-[#0b2447]">{inv.number}</b>
                </div>
              </div>
            )}
          </div>
        )}
      </PublicCard>
    </PublicShell>
  );
}
