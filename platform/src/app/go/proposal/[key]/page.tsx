import type { Metadata } from "next";
import { headers } from "next/headers";
import { redirect } from "next/navigation";
import { adminClient } from "@/lib/admin";
import { money, type LineItem } from "@/lib/money";
import { logActivity, tagContact } from "@/lib/growth";
import { emailInvoice } from "@/lib/payments";
import { NotFoundCard, PublicButton, PublicCard, PublicShell, brandColour, pubInput } from "../../shell";

export const dynamic = "force-dynamic";
export const metadata: Metadata = { title: { absolute: "Proposal" }, robots: { index: false, follow: false } };

type Props = { params: Promise<{ key: string }>; searchParams: Promise<{ error?: string }> };

async function load(key: string) {
  const admin = adminClient();
  if (!admin || !/^[A-Za-z0-9]{6,40}$/.test(key)) return null;
  const { data: p } = await admin.from("proposals").select("*, contacts(first_name, last_name)").eq("public_key", key).maybeSingle();
  if (!p || p.status === "draft") return null;
  const [{ data: acc }, { data: inv }] = await Promise.all([
    admin.from("accounts").select("name, branding").eq("id", p.account_id).single(),
    p.invoice_id ? admin.from("invoices").select("public_key, status").eq("id", p.invoice_id).maybeSingle() : Promise.resolve({ data: null }),
  ]);
  return { admin, p, acc, inv };
}

async function respond(fd: FormData) {
  "use server";
  const key = String(fd.get("key") ?? "");
  const x = await load(key);
  if (!x || !["sent", "viewed"].includes(x.p.status)) redirect(`/go/proposal/${key}`);
  const { admin, p } = x;
  if (p.valid_until && p.valid_until < new Date().toISOString().slice(0, 10)) redirect(`/go/proposal/${key}?error=expired`);

  if (fd.get("decision") === "decline") {
    const reason = String(fd.get("reason") ?? "").trim().slice(0, 500) || null;
    await admin.from("proposals").update({ status: "declined", declined_reason: reason }).eq("id", p.id);
    if (p.contact_id) await logActivity(admin, p.account_id, p.contact_id, "proposal", `Declined the proposal "${p.title}"${reason ? `: ${reason}` : ""}`);
    redirect(`/go/proposal/${key}`);
  }

  const name = String(fd.get("name") ?? "").trim().slice(0, 120);
  if (name.length < 2 || fd.get("agree") !== "on") redirect(`/go/proposal/${key}?error=sign`);
  const ip = ((await headers()).get("x-forwarded-for") ?? "").split(",")[0].trim().slice(0, 60) || null;
  const { data: done } = await admin
    .from("proposals")
    .update({ status: "accepted", signer_name: name, signed_at: new Date().toISOString(), signer_ip: ip })
    .eq("id", p.id)
    .in("status", ["sent", "viewed"])
    .select("id");
  if (!done?.length) redirect(`/go/proposal/${key}`);

  if (p.contact_id) {
    await logActivity(admin, p.account_id, p.contact_id, "proposal", `Accepted the proposal "${p.title}" (${money(p.total_pence, p.currency)}), signed by ${name}`);
    await tagContact(admin, p.account_id, p.contact_id, p.tag_on_accept);
    // Let the team know with a task for whoever sent it.
    await admin.from("tasks").insert({ account_id: p.account_id, title: `Proposal accepted: ${p.title}. Start onboarding.`.slice(0, 200), contact_id: p.contact_id, due_on: new Date().toISOString().slice(0, 10) });
  }
  // Turn it into the first invoice.
  if (p.make_invoice && p.contact_id && p.total_pence > 0) {
    const { data: number } = await admin.rpc("next_invoice_number", { target: p.account_id });
    const { data: inv } = await admin
      .from("invoices")
      .insert({ account_id: p.account_id, contact_id: p.contact_id, number, title: p.title, items: p.items, total_pence: p.total_pence, currency: p.currency, due_on: new Date(Date.now() + 7 * 86400000).toISOString().slice(0, 10), status: "draft" })
      .select("id, public_key")
      .single();
    if (inv) {
      await admin.from("proposals").update({ invoice_id: inv.id }).eq("id", p.id);
      await emailInvoice(admin, p.account_id, inv.id);
      redirect(`/go/invoice/${inv.public_key}`);
    }
  }
  redirect(`/go/proposal/${key}`);
}

export default async function PublicProposal({ params, searchParams }: Props) {
  const [{ key }, sp] = await Promise.all([params, searchParams]);
  const x = await load(key);
  if (!x) return <NotFoundCard title="This proposal isn't available" text="Please contact the business that sent it." />;
  const { p } = x;
  if (p.status === "sent") await x.admin.from("proposals").update({ status: "viewed", viewed_at: new Date().toISOString() }).eq("id", p.id);
  else if (!p.viewed_at) await x.admin.from("proposals").update({ viewed_at: new Date().toISOString() }).eq("id", p.id);
  const c = p.contacts as { first_name: string | null; last_name: string | null } | null;
  const items = p.items as LineItem[];
  const sections = p.sections as { heading: string; body: string }[];
  const open = p.status === "sent" || p.status === "viewed";
  const expired = p.valid_until && p.valid_until < new Date().toISOString().slice(0, 10);

  return (
    <PublicShell business={x.acc?.name ?? ""} colour={brandColour(x.acc?.branding)} wide>
      <PublicCard>
        <div className="text-[13px] font-medium uppercase tracking-[0.08em] text-[#8a96a8]">Proposal{c?.first_name ? ` for ${[c.first_name, c.last_name].filter(Boolean).join(" ")}` : ""}</div>
        <h1 className="mt-1 text-[28px] font-semibold leading-tight tracking-[-0.02em] text-[#0b2447]">{p.title}</h1>
        {p.intro && <p className="mt-4 whitespace-pre-line text-[15px] leading-relaxed text-[#334155]">{p.intro}</p>}
        {sections.map((s, i) => (
          <section key={i} className="mt-7">
            {s.heading && <h2 className="text-[18px] font-semibold text-[#0b2447]">{s.heading}</h2>}
            {s.body && <p className="mt-2 whitespace-pre-line text-[15px] leading-relaxed text-[#334155]">{s.body}</p>}
          </section>
        ))}
        {items.length > 0 && (
          <section className="mt-8">
            <h2 className="text-[18px] font-semibold text-[#0b2447]">Investment</h2>
            <div className="mt-3 divide-y divide-[#eef2f7] border-y border-[#eef2f7] text-[14.5px]">
              {items.map((l, i) => (
                <div key={i} className="flex justify-between gap-4 py-3">
                  <span className="text-[#0b2447]">
                    {l.name}
                    {l.qty !== 1 && <span className="text-[#8a96a8]"> × {l.qty}</span>}
                  </span>
                  <span className="font-medium">{money(Math.round(l.qty * l.price_pence), p.currency)}</span>
                </div>
              ))}
            </div>
            <div className="mt-3 flex justify-between text-[18px] font-semibold text-[#0b2447]">
              <span>Total</span>
              <span>{money(p.total_pence, p.currency)}</span>
            </div>
          </section>
        )}
        {p.terms && <p className="mt-6 whitespace-pre-line text-[13px] text-[#52627a]">{p.terms}</p>}
        {p.valid_until && <p className="mt-2 text-[13px] text-[#8a96a8]">Valid until {new Date(p.valid_until).toLocaleDateString("en-GB")}.</p>}
      </PublicCard>

      <PublicCard>
        {p.status === "accepted" ? (
          <div className="text-center">
            <div className="text-[20px] font-semibold text-[#0b2447]">Accepted, thank you</div>
            <p className="mt-1 text-[14px] text-[#52627a]">
              Signed by {p.signer_name} on {new Date(p.signed_at).toLocaleDateString("en-GB")}. We&apos;ll be in touch about next steps.
            </p>
            {x.inv && x.inv.status !== "paid" && (
              <a href={`/go/invoice/${x.inv.public_key}`} className="mt-4 inline-block font-semibold" style={{ color: "var(--pub)" }}>
                View and pay the invoice
              </a>
            )}
          </div>
        ) : p.status === "declined" ? (
          <div className="text-center text-[15px] text-[#52627a]">You declined this proposal. Thanks for letting us know.</div>
        ) : expired ? (
          <div className="text-center text-[15px] text-[#52627a]">This proposal has expired. Please get in touch for an updated one.</div>
        ) : open ? (
          <div className="flex flex-col gap-5">
            <form action={respond} className="flex flex-col gap-3">
              <input type="hidden" name="key" value={key} />
              <input type="hidden" name="decision" value="accept" />
              <div className="text-[17px] font-semibold text-[#0b2447]">Accept this proposal</div>
              {sp.error === "sign" && <p className="rounded-xl bg-[#fdecec] px-4 py-2.5 text-[13.5px] text-[#a32020]">Type your full name and tick the box to accept.</p>}
              <input name="name" required placeholder="Type your full name to sign" autoComplete="name" className={pubInput} />
              <label className="flex items-start gap-2 text-[13.5px] text-[#334155]">
                <input type="checkbox" name="agree" required className="mt-0.5" />
                I agree to this proposal and its terms, and my typed name is my signature.
              </label>
              <PublicButton>Accept and sign</PublicButton>
            </form>
            <details className="text-[13.5px] text-[#52627a]">
              <summary className="cursor-pointer">Not right for you?</summary>
              <form action={respond} className="mt-3 flex flex-col gap-2">
                <input type="hidden" name="key" value={key} />
                <input type="hidden" name="decision" value="decline" />
                <textarea name="reason" rows={2} placeholder="Anything we should know? (optional)" className={pubInput} />
                <button className="w-fit rounded-xl border border-[#d6dfeb] px-4 py-2 font-medium text-[#334155]">Decline</button>
              </form>
            </details>
          </div>
        ) : null}
      </PublicCard>
    </PublicShell>
  );
}
