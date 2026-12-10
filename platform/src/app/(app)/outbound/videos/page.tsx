import type { Metadata } from "next";
import { ActionForm, IconSubmit, SubmitButton } from "@/components/action-form";
import { Page, PageHeader } from "@/components/ui";
import { EmptyState } from "@/components/states";
import { CopyLink } from "@/components/rows-editor";
import { Field, Table, Td, fmtDate } from "@/components/kit";
import { getWorkspace } from "@/lib/data";
import { createClient } from "@/lib/supabase/server";
import { appUrl } from "@/lib/money";
import { deleteVideo, saveVideo } from "../actions";
import { OutboundTabs } from "../shared";

export const metadata: Metadata = { title: "Video links" };

export default async function Videos() {
  const ws = await getWorkspace();
  const supabase = await createClient();
  const [{ data: list }, { data: views }] = await Promise.all([
    supabase.from("video_links").select("*").eq("account_id", ws.account.id).order("created_at", { ascending: false }),
    supabase.from("video_views").select("link_id, viewed_at, contacts(first_name, last_name, email)").eq("account_id", ws.account.id).not("contact_id", "is", null).order("viewed_at", { ascending: false }).limit(50),
  ]);
  return (
    <Page>
      <PageHeader title="Outbound" subtitle="A page for your Loom or YouTube video. When a lead opens their link, they're tagged, so a workflow can follow up while you're on their mind." />
      <OutboundTabs active="/outbound/videos" />
      <ActionForm action={saveVideo} resetOnOk className="card grid gap-3 p-4 sm:grid-cols-2">
        <Field label="Title">
          <input name="title" required placeholder="A quick idea for your business" className="field" />
        </Field>
        <Field label="Video link" hint="Loom, YouTube or Vimeo.">
          <input name="video_url" required placeholder="https://www.loom.com/share/…" className="field" />
        </Field>
        <Field label="Message under the video (optional)">
          <input name="message" className="field" />
        </Field>
        <Field label="Tag viewers" hint="Starts any workflow for this tag.">
          <input name="tag_on_view" defaultValue="Watched video" className="field" />
        </Field>
        <Field label="Button text (optional)">
          <input name="button_label" placeholder="Book a call" className="field" />
        </Field>
        <Field label="Button link (optional)">
          <input name="button_url" placeholder="https://" className="field" />
        </Field>
        <div>
          <SubmitButton icon="plus">Create video link</SubmitButton>
        </div>
      </ActionForm>
      {!list?.length ? (
        <EmptyState icon="video" title="No video links yet">
          Create one, then pick it in a cold email sequence and use {"{{video_link}}"} in an email. Each lead gets their own link.
        </EmptyState>
      ) : (
        <Table head={["Video", "Views", ""]}>
          {list.map((v) => (
            <tr key={v.id}>
              <Td>
                <div className="font-medium">{v.title}</div>
                <div className="mt-1">
                  <CopyLink url={`${appUrl()}/go/watch/${v.public_key}`} />
                </div>
              </Td>
              <Td>{v.views}</Td>
              <Td className="text-right">
                <ActionForm action={deleteVideo}>
                  <input type="hidden" name="id" value={v.id} />
                  <IconSubmit icon="trash" label="Delete" className="text-muted hover:bg-bad-bg hover:text-bad" />
                </ActionForm>
              </Td>
            </tr>
          ))}
        </Table>
      )}
      {!!views?.length && (
        <div className="card p-4">
          <div className="mb-2 text-[14px] font-semibold">Recent viewers</div>
          {views.map((v, i) => {
            const c = v.contacts as unknown as { first_name: string | null; last_name: string | null; email: string | null } | null;
            return (
              <div key={i} className="flex justify-between py-1 text-[13.5px]">
                <span>{c ? [c.first_name, c.last_name].filter(Boolean).join(" ") || c.email : "Someone"}</span>
                <span className="text-muted">
                  {list?.find((x) => x.id === v.link_id)?.title} · {fmtDate(v.viewed_at, true)}
                </span>
              </div>
            );
          })}
        </div>
      )}
    </Page>
  );
}
