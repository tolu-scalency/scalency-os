import type { Metadata } from "next";
import { Page, PageHeader } from "@/components/ui";
import { adminClient } from "@/lib/admin";
import { can, getWorkspace } from "@/lib/data";
import { isPlatformAdmin } from "@/lib/deliver";
import { COUNTRIES, orderStatus, phoneLive } from "@/lib/phone/telnyx";
import { createClient } from "@/lib/supabase/server";
import { PhoneTabs } from "../tabs";
import { NumberCard, NumberSearch, type OwnedNumber } from "./numbers";

export const metadata: Metadata = { title: "Phone numbers" };

export default async function NumbersPage() {
  const ws = await getWorkspace();
  const supabase = await createClient();
  const manage = can(ws, "settings.manage");
  const live = phoneLive();
  const realAllowed = live && (process.env.PHONE_SELF_SERVE === "true" || isPlatformAdmin(ws.userEmail));

  // Numbers waiting for approval: check with the phone line when the page opens.
  const admin = adminClient();
  if (live && admin) {
    const { data: pending } = await admin.from("phone_numbers").select("id, provider_order_id").eq("account_id", ws.account.id).eq("status", "pending").not("provider_order_id", "is", null).limit(5);
    for (const p of pending ?? []) {
      const s = await orderStatus(p.provider_order_id as string).catch(() => "pending");
      if (s === "active") await admin.from("phone_numbers").update({ status: "active" }).eq("id", p.id);
    }
  }

  const [{ data: nums }, { data: counts }] = await Promise.all([
    supabase.from("phone_numbers").select("id, number, label, country, number_type, can_sms, provider, status, monthly_cost, currency, record_calls, forward_to, created_at").eq("account_id", ws.account.id).neq("status", "released").order("created_at"),
    supabase.from("calls").select("phone_number_id").eq("account_id", ws.account.id).limit(10000),
  ]);
  const used = new Map<string, number>();
  for (const c of counts ?? []) if (c.phone_number_id) used.set(c.phone_number_id as string, (used.get(c.phone_number_id as string) ?? 0) + 1);

  const owned: OwnedNumber[] = (nums ?? []).map((n) => ({
    id: n.id as string,
    number: n.number as string,
    label: (n.label as string) ?? "",
    country: n.country as string,
    type: n.number_type as string,
    sms: Boolean(n.can_sms),
    practice: n.provider === "practice",
    status: n.status as string,
    monthly: n.monthly_cost === null ? null : Number(n.monthly_cost),
    currency: n.currency as string,
    record: Boolean(n.record_calls),
    forwardTo: (n.forward_to as string) ?? "",
    calls: used.get(n.id as string) ?? 0,
  }));

  return (
    <Page>
      <PageHeader title="Phone" subtitle="Your business numbers. Calls and texts to them land in Scalency." />
      <PhoneTabs />
      {!realAllowed && (
        <div className="rounded-xl border border-line bg-tint px-4 py-3 text-[13px] text-navy">
          <b>Practice mode.</b> {live ? "Buying real numbers isn't switched on for this workspace yet." : "The phone line isn't switched on yet."} You can add a practice number now and try calling, notes and the call log. Practice calls don&apos;t ring anyone and cost nothing.
        </div>
      )}
      <div className="grid items-start gap-5 xl:grid-cols-[minmax(0,1fr)_420px] [&>*]:min-w-0">
        <section className="flex flex-col gap-3">
          <h2 className="text-[15px] font-semibold">Your numbers {owned.length > 0 && <span className="font-normal text-muted">({owned.length})</span>}</h2>
          {owned.length === 0 ? (
            <div className="card px-6 py-10 text-center text-[13.5px] text-muted">No numbers yet. Find one on the right.</div>
          ) : (
            <div className="grid gap-3 md:grid-cols-2">
              {owned.map((n) => (
                <NumberCard key={n.id} n={n} manage={manage} />
              ))}
            </div>
          )}
        </section>
        {manage ? (
          <NumberSearch countries={COUNTRIES} practice={!realAllowed} />
        ) : (
          <div className="card p-5 text-[13px] text-muted">Ask the workspace owner to add numbers.</div>
        )}
      </div>
    </Page>
  );
}
