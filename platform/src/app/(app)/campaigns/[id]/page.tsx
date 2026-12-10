import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { ActionForm, ConfirmSubmit, SubmitButton } from "@/components/action-form";
import { Button, Page, PageHeader } from "@/components/ui";
import { Field, Stats, StatusPill, fmtDate } from "@/components/kit";
import { getWorkspace } from "@/lib/data";
import { createClient } from "@/lib/supabase/server";
import { deleteItem, saveBroadcast, sendBroadcast } from "../../marketing-actions";

export const metadata: Metadata = { title: "Campaign" };

export default async function Campaign(props: PageProps<"/campaigns/[id]">) {
  const { id } = await props.params;
  if (!/^[0-9a-f-]{36}$/.test(id)) notFound();
  const ws = await getWorkspace();
  const supabase = await createClient();
  const [{ data: b }, { data: tags }] = await Promise.all([supabase.from("broadcasts").select("*").eq("id", id).eq("account_id", ws.account.id).maybeSingle(), supabase.from("tags").select("name").eq("account_id", ws.account.id).order("name")]);
  if (!b) notFound();
  const editable = b.status === "draft" || b.status === "scheduled";
  const a = b.audience as { tags?: string[]; exclude_tags?: string[] };
  let replies = 0;
  if (b.started_at) {
    const { data: rec } = await supabase.from("broadcast_recipients").select("contact_id").eq("broadcast_id", id).not("message_id", "is", null).limit(5000);
    const ids = (rec ?? []).map((r) => r.contact_id);
    if (ids.length) {
      const { count } = await supabase.from("messages").select("id", { count: "exact", head: true }).eq("account_id", ws.account.id).eq("direction", "inbound").eq("channel", b.channel).gte("created_at", b.started_at).in("contact_id", ids.slice(0, 1000));
      replies = count ?? 0;
    }
  }
  return (
    <Page>
      <PageHeader
        title={
          <span className="flex items-center gap-2">
            {b.name} <StatusPill status={b.status} />
          </span>
        }
        subtitle={b.status === "scheduled" ? `Scheduled for ${fmtDate(b.scheduled_at, true)}` : b.channel === "email" ? "Email campaign" : "Text campaign"}
        actions={<Button href={b.channel === "sms" ? "/campaigns?channel=sms" : "/campaigns"} icon="arrowLeft">All campaigns</Button>}
      />
      {b.status !== "draft" && (
        <Stats
          items={[
            { label: "Audience", value: b.total },
            { label: "Sent", value: b.queued },
            { label: "Skipped", value: b.skipped, hint: "No address, unsubscribed or cancelled" },
            { label: "Replies", value: replies },
          ]}
        />
      )}
      <ActionForm action={saveBroadcast} className="card flex flex-col gap-4 p-5">
        <input type="hidden" name="id" value={b.id} />
        <fieldset disabled={!editable} className="flex flex-col gap-4">
          <Field label="Name">
            <input name="name" defaultValue={b.name} className="field" />
          </Field>
          <div className="grid gap-3 sm:grid-cols-2">
            <Field label="Send to people tagged" hint="Comma separated. Leave empty for everyone.">
              <input name="tags" list="tag-list" defaultValue={(a.tags ?? []).join(", ")} placeholder="Everyone" className="field" />
            </Field>
            <Field label="But not people tagged">
              <input name="exclude_tags" list="tag-list" defaultValue={(a.exclude_tags ?? []).join(", ")} placeholder="Client" className="field" />
            </Field>
            <datalist id="tag-list">
              {tags?.map((t) => (
                <option key={t.name} value={t.name} />
              ))}
            </datalist>
          </div>
          {b.channel === "email" && (
            <Field label="Subject">
              <input name="subject" defaultValue={b.subject ?? ""} className="field" />
            </Field>
          )}
          <Field label="Message" hint="Use {{first_name}} and your custom values. Unsubscribe and STOP wording is added for you.">
            <textarea name="body" rows={b.channel === "email" ? 12 : 4} defaultValue={b.body} className="field" />
          </Field>
          {editable && (
            <div>
              <SubmitButton>Save</SubmitButton>
            </div>
          )}
        </fieldset>
      </ActionForm>
      {editable ? (
        <div className="card flex flex-wrap items-end gap-3 p-4">
          {b.channel === "email" && (
            <ActionForm action={sendBroadcast}>
              <input type="hidden" name="id" value={b.id} />
              <input type="hidden" name="do" value="test" />
              <SubmitButton variant="ghost" icon="mail">
                Send me a test
              </SubmitButton>
            </ActionForm>
          )}
          <ActionForm action={sendBroadcast} className="flex flex-wrap items-end gap-2">
            <input type="hidden" name="id" value={b.id} />
            <input type="hidden" name="do" value="schedule" />
            <Field label="Schedule (UK time)">
              <input type="datetime-local" name="at" className="field" />
            </Field>
            <SubmitButton variant="ghost" icon="clock">
              Schedule
            </SubmitButton>
          </ActionForm>
          <ActionForm action={sendBroadcast}>
            <input type="hidden" name="id" value={b.id} />
            <input type="hidden" name="do" value="now" />
            <SubmitButton icon="send" pendingText="Starting…">
              Send now
            </SubmitButton>
          </ActionForm>
          {b.status === "scheduled" && (
            <ActionForm action={sendBroadcast}>
              <input type="hidden" name="id" value={b.id} />
              <input type="hidden" name="do" value="cancel" />
              <SubmitButton variant="danger">Cancel schedule</SubmitButton>
            </ActionForm>
          )}
        </div>
      ) : (
        b.status === "sending" && (
          <ActionForm action={sendBroadcast}>
            <input type="hidden" name="id" value={b.id} />
            <input type="hidden" name="do" value="cancel" />
            <SubmitButton variant="danger">Stop sending</SubmitButton>
          </ActionForm>
        )
      )}
      {b.status === "draft" && (
        <ActionForm action={deleteItem}>
          <input type="hidden" name="kind" value="campaign" />
          <input type="hidden" name="id" value={b.id} />
          <ConfirmSubmit message="Delete this draft campaign?">Delete</ConfirmSubmit>
        </ActionForm>
      )}
    </Page>
  );
}
