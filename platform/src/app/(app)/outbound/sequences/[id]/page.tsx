import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { ActionForm, ConfirmSubmit, IconSubmit, SubmitButton } from "@/components/action-form";
import { Button, Page, PageHeader } from "@/components/ui";
import { RowsEditor } from "@/components/rows-editor";
import { Field, StatusPill, Table, Td, fmtDate, label } from "@/components/kit";
import { getWorkspace } from "@/lib/data";
import { createClient } from "@/lib/supabase/server";
import { saveSequence, setSequenceStatus, stopEnrolment } from "../../actions";

export const metadata: Metadata = { title: "Sequence" };

export default async function SequencePage(props: PageProps<"/outbound/sequences/[id]">) {
  const { id } = await props.params;
  if (!/^[0-9a-f-]{36}$/.test(id)) notFound();
  const ws = await getWorkspace();
  const supabase = await createClient();
  const [{ data: s }, { data: enrol }, { data: videos }] = await Promise.all([
    supabase.from("outbound_sequences").select("*").eq("id", id).eq("account_id", ws.account.id).maybeSingle(),
    supabase.from("outbound_enrolments").select("id, status, step, next_send_at, reply_kind, reply_summary, error, contact_id, outbound_leads(company, email)").eq("sequence_id", id).order("created_at", { ascending: false }).limit(300),
    supabase.from("video_links").select("id, title").eq("account_id", ws.account.id),
  ]);
  if (!s) notFound();
  return (
    <Page>
      <PageHeader
        title={
          <span className="flex items-center gap-2">
            {s.name} <StatusPill status={s.status} />
          </span>
        }
        subtitle="Emails send on weekdays, 8am to 6pm UK time, from your mailboxes in turn. Use {{company}}, {{first_name}}, {{website}}, {{issue}}, {{video_link}} and {{sender}}."
        actions={
          <>
            <ActionForm action={setSequenceStatus}>
              <input type="hidden" name="id" value={s.id} />
              <input type="hidden" name="to" value={s.status === "active" ? "paused" : "active"} />
              <SubmitButton icon={s.status === "active" ? "stop" : "play"} variant={s.status === "active" ? "ghost" : "primary"}>
                {s.status === "active" ? "Pause" : "Start sending"}
              </SubmitButton>
            </ActionForm>
            <Button href="/outbound/sequences" icon="arrowLeft">All</Button>
          </>
        }
      />
      <ActionForm action={saveSequence} className="card flex flex-col gap-4 p-5">
        <input type="hidden" name="id" value={s.id} />
        <div className="grid gap-3 sm:grid-cols-2">
          <Field label="Name">
            <input name="name" defaultValue={s.name} className="field" />
          </Field>
          <Field label="Tag when they're interested" hint="Starts any workflow for this tag.">
            <input name="tag_on_interested" defaultValue={s.tag_on_interested ?? ""} className="field" />
          </Field>
        </div>
        <Field label="What you offer">
          <textarea name="offer" rows={2} defaultValue={s.offer ?? ""} className="field" />
        </Field>
        <div className="grid gap-3 sm:grid-cols-2">
          <Field label="Video for {{video_link}} (optional)" hint="Each lead gets their own link, so you see who watched.">
            <select name="video_link_id" defaultValue={s.video_link_id ?? ""} className="field">
              <option value="">None</option>
              {videos?.map((v) => (
                <option key={v.id} value={v.id}>
                  {v.title}
                </option>
              ))}
            </select>
          </Field>
          <label className="flex items-center gap-2 self-end pb-2 text-[13.5px]">
            <input type="checkbox" name="personalise" defaultChecked={s.personalise} /> AI rewrites each email for the business, using its research
          </label>
        </div>
        <div className="flex flex-col gap-1.5">
          <span className="text-[13px] font-medium">Emails (the first sends straight away, the rest after the days you set)</span>
          <RowsEditor
            name="steps"
            max={6}
            addLabel="Add a follow-up"
            columns={[
              { key: "delay_days", label: "Days after the last email", type: "number" },
              { key: "subject", label: "Subject" },
              { key: "body", label: "Email", type: "textarea" },
            ]}
            initial={s.steps as Record<string, unknown>[]}
            blank={{ delay_days: 3, subject: "", body: "" }}
          />
        </div>
        <div>
          <SubmitButton>Save</SubmitButton>
        </div>
      </ActionForm>

      <h2 className="text-[15px] font-semibold">Leads in this sequence</h2>
      {!enrol?.length ? (
        <p className="text-[13.5px] text-muted">
          None yet. Tick leads in the <Link href="/outbound" className="font-medium text-brand">lead finder</Link> and add them to this sequence.
        </p>
      ) : (
        <Table head={["Business", "Progress", "Next email", "Reply", ""]}>
          {enrol.map((e) => {
            const l = e.outbound_leads as unknown as { company: string; email: string | null } | null;
            const total = (s.steps as unknown[]).length;
            return (
              <tr key={e.id}>
                <Td>
                  <Link href={`/contacts/${e.contact_id}`} className="font-medium text-navy hover:text-brand">
                    {l?.company}
                  </Link>
                  <div className="text-[12.5px] text-muted">{l?.email}</div>
                </Td>
                <Td>
                  {Math.min(e.step, total)} of {total} sent <StatusPill status={e.status} />
                  {e.error && <div className="text-[12px] text-bad">{e.error}</div>}
                </Td>
                <Td className="text-muted">{e.status === "active" ? fmtDate(e.next_send_at, true) : ""}</Td>
                <Td>{e.reply_kind ? <span title={e.reply_summary ?? ""}>{label(e.reply_kind)}: {e.reply_summary}</span> : e.status === "replied" ? "Reading…" : ""}</Td>
                <Td className="text-right">
                  {e.status === "active" && (
                    <ActionForm action={stopEnrolment}>
                      <input type="hidden" name="id" value={e.id} />
                      <IconSubmit icon="stop" label="Stop for this lead" className="text-muted hover:bg-surface" />
                    </ActionForm>
                  )}
                </Td>
              </tr>
            );
          })}
        </Table>
      )}
      <ActionForm action={setSequenceStatus}>
        <input type="hidden" name="id" value={s.id} />
        <input type="hidden" name="to" value="delete" />
        <ConfirmSubmit message="Delete this sequence? Leads in it stop getting emails.">Delete sequence</ConfirmSubmit>
      </ActionForm>
    </Page>
  );
}
