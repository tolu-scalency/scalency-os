import type { Metadata } from "next";
import Link from "next/link";
import { ActionForm, SubmitButton } from "@/components/action-form";
import { Page, PageHeader } from "@/components/ui";
import { EmptyState } from "@/components/states";
import { Field, StatusPill, Table, Td } from "@/components/kit";
import { getWorkspace } from "@/lib/data";
import { createClient } from "@/lib/supabase/server";
import { saveLinkPage } from "../marketing-actions";

export const metadata: Metadata = { title: "Link in bio" };

export default async function LinkInBio() {
  const ws = await getWorkspace();
  const supabase = await createClient();
  const { data } = await supabase.from("link_pages").select("id, title, views, links, published").eq("account_id", ws.account.id).order("created_at");
  return (
    <Page>
      <PageHeader title="Link in bio" subtitle="One simple page for your Instagram, TikTok and LinkedIn profiles: your links, booking page and offers, with clicks counted." />
      <ActionForm action={saveLinkPage} className="card flex flex-wrap items-end gap-3 p-4">
        <Field label="Title" className="flex-[1_1_240px]">
          <input name="title" required defaultValue={data?.length ? "" : ws.account.name} placeholder="Your business name" className="field" />
        </Field>
        <input type="hidden" name="links" value="[]" />
        <SubmitButton icon="plus">New page</SubmitButton>
      </ActionForm>
      {!data?.length ? (
        <EmptyState icon="link" title="No link pages yet">
          Create one, add your links, then put its address in your social profiles.
        </EmptyState>
      ) : (
        <Table head={["Page", "Links", "Views", "Clicks", "Status"]}>
          {data.map((p) => {
            const links = p.links as { clicks?: number }[];
            return (
              <tr key={p.id} className="hover:bg-surface/60">
                <Td>
                  <Link href={`/link-in-bio/${p.id}`} className="font-medium text-navy hover:text-brand">
                    {p.title}
                  </Link>
                </Td>
                <Td>{links.length}</Td>
                <Td>{p.views}</Td>
                <Td>{links.reduce((s, l) => s + (l.clicks ?? 0), 0)}</Td>
                <Td>
                  <StatusPill status={p.published ? "published" : "draft"} />
                </Td>
              </tr>
            );
          })}
        </Table>
      )}
    </Page>
  );
}
