import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { adminClient } from "@/lib/admin";
import { checkUnsub, logActivity } from "@/lib/growth";
import { NotFoundCard, PublicCard, PublicShell } from "../../shell";

export const dynamic = "force-dynamic";
export const metadata: Metadata = { title: { absolute: "Unsubscribe" }, robots: { index: false, follow: false } };

async function confirm(fd: FormData) {
  "use server";
  const id = checkUnsub(String(fd.get("token") ?? ""));
  const admin = adminClient();
  if (!id || !admin) return;
  const { data: c } = await admin.from("contacts").update({ email_unsubscribed_at: new Date().toISOString() }).eq("id", id).is("email_unsubscribed_at", null).select("account_id").maybeSingle();
  if (c) await logActivity(admin, c.account_id, id, "unsubscribe", "Unsubscribed from emails");
  await admin.from("outbound_enrolments").update({ status: "stopped", error: "Unsubscribed" }).eq("contact_id", id).eq("status", "active");
  redirect(`/go/unsubscribe/${String(fd.get("token"))}`);
}

export default async function Unsubscribe({ params }: { params: Promise<{ token: string }> }) {
  const { token } = await params;
  const id = checkUnsub(token);
  const admin = adminClient();
  if (!id || !admin) return <NotFoundCard title="This link isn't valid" />;
  const { data: c } = await admin.from("contacts").select("account_id, email_unsubscribed_at").eq("id", id).maybeSingle();
  if (!c) return <NotFoundCard title="This link isn't valid" />;
  const { data: acc } = await admin.from("accounts").select("name").eq("id", c.account_id).single();
  return (
    <PublicShell business={acc?.name ?? ""}>
      <PublicCard>
        {c.email_unsubscribed_at ? (
          <p className="text-[16px] font-semibold text-[#0b2447]">You&apos;re unsubscribed. You won&apos;t get marketing emails from {acc?.name} any more.</p>
        ) : (
          <form action={confirm} className="flex flex-col gap-4">
            <input type="hidden" name="token" value={token} />
            <p className="text-[16px] font-semibold text-[#0b2447]">Stop getting marketing emails from {acc?.name}?</p>
            <button className="min-h-12 rounded-xl bg-[#0b2447] px-5 text-[15px] font-semibold text-white">Unsubscribe</button>
          </form>
        )}
      </PublicCard>
    </PublicShell>
  );
}
