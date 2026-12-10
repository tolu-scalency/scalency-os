import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { ActionForm, ConfirmSubmit, SubmitButton } from "@/components/action-form";
import { Button, Page, PageHeader } from "@/components/ui";
import { CopyLink } from "@/components/rows-editor";
import { Field, StatusPill } from "@/components/kit";
import { getWorkspace } from "@/lib/data";
import { createClient } from "@/lib/supabase/server";
import { appUrl } from "@/lib/money";
import { deleteItem, savePost2 } from "../../marketing-actions";

export const metadata: Metadata = { title: "Post" };

export default async function PostEdit(props: PageProps<"/blog/[id]">) {
  const { id } = await props.params;
  if (!/^[0-9a-f-]{36}$/.test(id)) notFound();
  const ws = await getWorkspace();
  const supabase = await createClient();
  const [{ data: p }, { data: acc }] = await Promise.all([supabase.from("blog_posts").select("*").eq("id", id).eq("account_id", ws.account.id).maybeSingle(), supabase.from("accounts").select("slug").eq("id", ws.account.id).single()]);
  if (!p) notFound();
  return (
    <Page>
      <PageHeader
        title={
          <span className="flex items-center gap-2">
            {p.title} <StatusPill status={p.status} />
          </span>
        }
        actions={<Button href="/blog" icon="arrowLeft">All posts</Button>}
      />
      {p.status === "published" && <CopyLink url={`${appUrl()}/go/blog/${acc?.slug}/${p.slug}`} />}
      <ActionForm action={savePost2} className="card flex flex-col gap-4 p-5">
        <input type="hidden" name="id" value={p.id} />
        <div className="grid gap-3 sm:grid-cols-3">
          <Field label="Title" className="sm:col-span-2">
            <input name="title" defaultValue={p.title} className="field" />
          </Field>
          <Field label="Web address">
            <input name="slug" defaultValue={p.slug} className="field" />
          </Field>
        </div>
        <div className="grid gap-3 sm:grid-cols-2">
          <Field label="SEO title" hint="Shown in Google. Under 60 characters.">
            <input name="seo_title" defaultValue={p.seo_title ?? ""} maxLength={70} className="field" />
          </Field>
          <Field label="Meta description" hint="Shown under the title in Google. Under 155 characters.">
            <input name="meta_description" defaultValue={p.meta_description ?? ""} maxLength={170} className="field" />
          </Field>
        </div>
        <Field label="Summary">
          <textarea name="excerpt" rows={2} defaultValue={p.excerpt ?? ""} className="field" />
        </Field>
        <Field label="Post" hint="Simple formatting: ## for a heading, **bold**, - for a list, [text](https://link).">
          <textarea name="body" rows={22} defaultValue={p.body} className="field font-mono text-[13px]" />
        </Field>
        <label className="flex items-center gap-2 text-[13.5px]">
          <input type="checkbox" name="published" defaultChecked={p.status === "published"} /> Published
        </label>
        <div>
          <SubmitButton>Save</SubmitButton>
        </div>
      </ActionForm>
      <ActionForm action={deleteItem}>
        <input type="hidden" name="kind" value="post" />
        <input type="hidden" name="id" value={p.id} />
        <ConfirmSubmit message="Delete this post?">Delete post</ConfirmSubmit>
      </ActionForm>
    </Page>
  );
}
