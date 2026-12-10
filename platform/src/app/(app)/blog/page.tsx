import type { Metadata } from "next";
import Link from "next/link";
import { ActionForm, SubmitButton } from "@/components/action-form";
import { Page, PageHeader } from "@/components/ui";
import { EmptyState } from "@/components/states";
import { CopyLink } from "@/components/rows-editor";
import { Field, StatusPill, Table, Td, fmtDate } from "@/components/kit";
import { getWorkspace } from "@/lib/data";
import { createClient } from "@/lib/supabase/server";
import { appUrl } from "@/lib/money";
import { createPost } from "../marketing-actions";

export const metadata: Metadata = { title: "Blog and SEO" };

export default async function Blog() {
  const ws = await getWorkspace();
  const supabase = await createClient();
  const [{ data }, { data: acc }] = await Promise.all([
    supabase.from("blog_posts").select("id, title, kind, location, status, published_at, updated_at").eq("account_id", ws.account.id).order("updated_at", { ascending: false }).limit(300),
    supabase.from("accounts").select("slug").eq("id", ws.account.id).single(),
  ]);
  return (
    <Page>
      <PageHeader title="Blog and SEO" subtitle="The AI writes helpful posts and a page for each town you serve, ready to check and publish. Each page has its own SEO title and description." />
      <div className="card flex flex-col gap-2 p-4">
        <div className="text-[13px] font-semibold">Your blog</div>
        <CopyLink url={`${appUrl()}/go/blog/${acc?.slug}`} />
      </div>
      <div className="grid gap-4 lg:grid-cols-2">
        <ActionForm action={createPost} className="card flex flex-col gap-3 p-4">
          <div className="text-[14px] font-semibold">Blog post</div>
          <Field label="Topic">
            <input name="topic" required placeholder="5 ways dental clinics lose new patients (and how to fix them)" className="field" />
          </Field>
          <label className="flex items-center gap-2 text-[13.5px]">
            <input type="checkbox" name="ai" defaultChecked /> Write it with AI
          </label>
          <div>
            <SubmitButton icon="spark" pendingText="Writing…">
              Create post
            </SubmitButton>
          </div>
        </ActionForm>
        <ActionForm action={createPost} className="card flex flex-col gap-3 p-4">
          <div className="text-[14px] font-semibold">Location pages</div>
          <Field label="Service">
            <input name="topic" required placeholder="Emergency dentist" className="field" />
          </Field>
          <Field label="Areas (3 at a time, comma separated)" hint="One page per area, saved as drafts.">
            <input name="areas" required placeholder="Leeds, Bradford, Wakefield" className="field" />
          </Field>
          <div>
            <SubmitButton icon="map" pendingText="Writing pages…">
              Write pages
            </SubmitButton>
          </div>
        </ActionForm>
      </div>
      {!data?.length ? (
        <EmptyState icon="edit" title="No posts yet">
          Write a post or location pages above. Nothing goes live until you publish it.
        </EmptyState>
      ) : (
        <Table head={["Title", "Type", "Updated", "Status"]}>
          {data.map((p) => (
            <tr key={p.id} className="hover:bg-surface/60">
              <Td>
                <Link href={`/blog/${p.id}`} className="font-medium text-navy hover:text-brand">
                  {p.title}
                </Link>
              </Td>
              <Td>{p.kind === "location" ? `Location: ${p.location}` : "Post"}</Td>
              <Td className="text-muted">{fmtDate(p.updated_at)}</Td>
              <Td>
                <StatusPill status={p.status} />
              </Td>
            </tr>
          ))}
        </Table>
      )}
    </Page>
  );
}
