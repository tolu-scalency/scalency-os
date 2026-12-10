import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { ActionForm, ConfirmSubmit, SubmitButton } from "@/components/action-form";
import { Button, Page, PageHeader } from "@/components/ui";
import { CopyLink, RowsEditor } from "@/components/rows-editor";
import { Field } from "@/components/kit";
import { getWorkspace } from "@/lib/data";
import { createClient } from "@/lib/supabase/server";
import { appUrl } from "@/lib/money";
import { deleteItem, saveLinkPage } from "../../marketing-actions";

export const metadata: Metadata = { title: "Link in bio" };

export default async function LinkPageEdit(props: PageProps<"/link-in-bio/[id]">) {
  const { id } = await props.params;
  if (!/^[0-9a-f-]{36}$/.test(id)) notFound();
  const ws = await getWorkspace();
  const supabase = await createClient();
  const [{ data: p }, { data: acc }, { data: cals }] = await Promise.all([
    supabase.from("link_pages").select("*").eq("id", id).eq("account_id", ws.account.id).maybeSingle(),
    supabase.from("accounts").select("slug").eq("id", ws.account.id).single(),
    supabase.from("calendars").select("name, slug").eq("account_id", ws.account.id).eq("status", "active").limit(5),
  ]);
  if (!p) notFound();
  const url = `${appUrl()}/go/links/${acc?.slug}/${p.slug}`;
  return (
    <Page>
      <PageHeader title={p.title} subtitle={`${p.views} views`} actions={<Button href="/link-in-bio" icon="arrowLeft">All pages</Button>} />
      <div className="card flex flex-col gap-2 p-4">
        <div className="text-[13px] font-semibold">Put this in your bio</div>
        <CopyLink url={url} />
      </div>
      <ActionForm action={saveLinkPage} className="card flex flex-col gap-4 p-5">
        <input type="hidden" name="id" value={p.id} />
        <div className="grid gap-3 sm:grid-cols-3">
          <Field label="Title" className="sm:col-span-2">
            <input name="title" defaultValue={p.title} className="field" />
          </Field>
          <Field label="Web address">
            <input name="slug" defaultValue={p.slug} className="field" />
          </Field>
        </div>
        <Field label="Short bio">
          <textarea name="bio" rows={2} defaultValue={p.bio ?? ""} className="field" />
        </Field>
        <div className="grid gap-3 sm:grid-cols-2">
          <Field label="Photo or logo link (optional)">
            <input name="avatar_url" defaultValue={p.avatar_url ?? ""} placeholder="https://" className="field" />
          </Field>
          <Field label="Button colour">
            <input type="color" name="colour" defaultValue={p.colour ?? ws.account.branding.color ?? "#0a5fe3"} className="h-10 w-20 rounded-lg border border-line" />
          </Field>
        </div>
        <div className="flex flex-col gap-1.5">
          <span className="text-[13px] font-medium">Links</span>
          {!!cals?.length && (
            <span className="text-[12px] text-muted">
              Your booking page: {appUrl()}/book/{acc?.slug}/{cals[0].slug}
            </span>
          )}
          <RowsEditor name="links" max={20} addLabel="Add a link" columns={[{ key: "label", label: "Button text", width: "min-w-[180px] flex-[2]" }, { key: "url", label: "Link", placeholder: "https://", width: "min-w-[220px] flex-[3]" }]} initial={p.links as Record<string, unknown>[]} blank={{ label: "", url: "" }} />
        </div>
        <label className="flex items-center gap-2 text-[13.5px]">
          <input type="checkbox" name="published" defaultChecked={p.published} /> Published
        </label>
        <div>
          <SubmitButton>Save</SubmitButton>
        </div>
      </ActionForm>
      <ActionForm action={deleteItem}>
        <input type="hidden" name="kind" value="links" />
        <input type="hidden" name="id" value={p.id} />
        <ConfirmSubmit message="Delete this page? Its link stops working.">Delete page</ConfirmSubmit>
      </ActionForm>
    </Page>
  );
}
