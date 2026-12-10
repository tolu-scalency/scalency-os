import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { ActionForm, ConfirmSubmit, SubmitButton } from "@/components/action-form";
import { Button, Page, PageHeader } from "@/components/ui";
import { CopyLink } from "@/components/rows-editor";
import { Field, Table, Td, fmtDate } from "@/components/kit";
import { getWorkspace } from "@/lib/data";
import { createClient } from "@/lib/supabase/server";
import { appUrl } from "@/lib/money";
import { deleteItem, saveWebinar } from "../../marketing-actions";
import { WebinarFields } from "../fields";

export const metadata: Metadata = { title: "Event" };

export default async function Webinar(props: PageProps<"/webinars/[id]">) {
  const { id } = await props.params;
  if (!/^[0-9a-f-]{36}$/.test(id)) notFound();
  const ws = await getWorkspace();
  const supabase = await createClient();
  const [{ data: w }, { data: acc }, { data: people }] = await Promise.all([
    supabase.from("webinars").select("*").eq("id", id).eq("account_id", ws.account.id).maybeSingle(),
    supabase.from("accounts").select("slug").eq("id", ws.account.id).single(),
    supabase.from("webinar_registrants").select("registered_at, reminded_day_at, replay_sent_at, contacts(first_name, last_name, email)").eq("webinar_id", id).order("registered_at", { ascending: false }).limit(500),
  ]);
  if (!w) notFound();
  return (
    <Page>
      <PageHeader title={w.title} subtitle={`${fmtDate(w.starts_at, true)} · ${w.registrants} signed up`} actions={<Button href="/webinars" icon="arrowLeft">All events</Button>} />
      <div className="card flex flex-col gap-2 p-4">
        <div className="text-[13px] font-semibold">Sign-up page</div>
        <CopyLink url={`${appUrl()}/go/event/${acc?.slug}/${w.slug}`} />
      </div>
      <ActionForm action={saveWebinar} className="card flex flex-col gap-3 p-5">
        <input type="hidden" name="id" value={w.id} />
        <WebinarFields w={w} />
        <div className="grid gap-3 sm:grid-cols-2">
          <Field label="Web address">
            <input name="slug" defaultValue={w.slug} className="field" />
          </Field>
          <label className="flex items-center gap-2 self-end pb-2 text-[13.5px]">
            <input type="checkbox" name="published" defaultChecked={w.published} /> Taking sign-ups
          </label>
        </div>
        <div>
          <SubmitButton>Save</SubmitButton>
        </div>
      </ActionForm>
      {!!people?.length && (
        <Table head={["Name", "Email", "Signed up", "Replay sent"]}>
          {people.map((p, i) => {
            const c = p.contacts as unknown as { first_name: string | null; last_name: string | null; email: string | null } | null;
            return (
              <tr key={i}>
                <Td>{c ? [c.first_name, c.last_name].filter(Boolean).join(" ") : ""}</Td>
                <Td>{c?.email}</Td>
                <Td className="text-muted">{fmtDate(p.registered_at, true)}</Td>
                <Td className="text-muted">{p.replay_sent_at ? "Yes" : ""}</Td>
              </tr>
            );
          })}
        </Table>
      )}
      <ActionForm action={deleteItem}>
        <input type="hidden" name="kind" value="webinar" />
        <input type="hidden" name="id" value={w.id} />
        <ConfirmSubmit message="Delete this event? The sign-up page stops working.">Delete event</ConfirmSubmit>
      </ActionForm>
    </Page>
  );
}
