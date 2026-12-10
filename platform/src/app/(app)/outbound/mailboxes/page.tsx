import type { Metadata } from "next";
import Link from "next/link";
import { ActionForm, SubmitButton } from "@/components/action-form";
import { Page, PageHeader } from "@/components/ui";
import { EmptyState } from "@/components/states";
import { SetupNote } from "@/components/kit";
import { getWorkspace } from "@/lib/data";
import { createClient } from "@/lib/supabase/server";
import { nowMs } from "@/lib/money";
import { saveMailbox } from "../actions";
import { OutboundTabs } from "../shared";

export const metadata: Metadata = { title: "Mailboxes" };

export default async function Mailboxes() {
  const ws = await getWorkspace();
  const supabase = await createClient();
  const dayStart = new Date();
  dayStart.setUTCHours(0, 0, 0, 0);
  const [{ data: senders }, { data: limits }, { data: today }] = await Promise.all([
    supabase.from("email_senders").select("id, from_name, from_email, kind, status, last_error, imap_enabled").eq("account_id", ws.account.id).order("created_at"),
    supabase.from("mailbox_limits").select("*").eq("account_id", ws.account.id),
    supabase.from("messages").select("sender_id").eq("account_id", ws.account.id).not("sender_id", "is", null).gte("created_at", dayStart.toISOString()),
  ]);
  return (
    <Page>
      <PageHeader title="Outbound" subtitle="Cold email goes out from these mailboxes in turn. New mailboxes warm up: 5 emails on day one, 3 more each day, up to your limit." />
      <OutboundTabs active="/outbound/mailboxes" />
      <SetupNote>
        Use separate mailboxes for cold email (for example on a second domain), so your main address keeps a good reputation. Add mailboxes in{" "}
        <Link href="/settings/email" className="font-semibold underline">
          Settings, Email sending
        </Link>
        . Turn on &quot;read replies&quot; there so replies stop the sequence.
      </SetupNote>
      {!senders?.length ? (
        <EmptyState icon="mail" title="No mailboxes yet">
          Connect a mailbox in Settings, Email sending, then switch it on for cold email here.
        </EmptyState>
      ) : (
        <div className="grid gap-3 md:grid-cols-2">
          {senders.map((s) => {
            const l = limits?.find((x) => x.sender_id === s.id);
            const sent = (today ?? []).filter((m) => m.sender_id === s.id).length;
            const days = l ? Math.floor((nowMs() - new Date(l.warmup_started_at).getTime()) / 86400000) : 0;
            const cap = l ? (l.warmup ? Math.min(l.daily_limit, 5 + days * 3) : l.daily_limit) : 0;
            return (
              <ActionForm key={s.id} action={saveMailbox} className="card flex flex-col gap-3 p-4">
                <input type="hidden" name="sender_id" value={s.id} />
                <div>
                  <div className="text-[14px] font-semibold">{s.from_name || s.from_email}</div>
                  <div className="text-[12.5px] text-muted">
                    {s.from_email} · {s.status === "verified" ? "Connected" : s.status}
                    {s.kind === "smtp" && !s.imap_enabled && " · replies not read"}
                  </div>
                  {s.last_error && <div className="text-[12px] text-bad">{s.last_error}</div>}
                </div>
                <label className="flex items-center gap-2 text-[13.5px]">
                  <input type="checkbox" name="outbound" defaultChecked={l?.outbound ?? false} disabled={s.status !== "verified"} /> Use for cold email
                </label>
                <div className="flex flex-wrap items-center gap-3 text-[13.5px]">
                  <label className="flex items-center gap-2">
                    Daily limit <input name="daily_limit" type="number" min={1} max={500} defaultValue={l?.daily_limit ?? 30} className="field w-20" />
                  </label>
                  <label className="flex items-center gap-2">
                    <input type="checkbox" name="warmup" defaultChecked={l?.warmup ?? true} /> Warm up slowly
                  </label>
                </div>
                {l?.outbound && (
                  <div className="text-[12.5px] text-muted">
                    Today: {sent} sent of {cap} allowed{l.warmup && cap < l.daily_limit ? ` (warming up, day ${days + 1})` : ""}
                  </div>
                )}
                <div>
                  <SubmitButton variant="ghost">Save</SubmitButton>
                </div>
              </ActionForm>
            );
          })}
        </div>
      )}
    </Page>
  );
}
