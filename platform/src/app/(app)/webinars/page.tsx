import type { Metadata } from "next";
import Link from "next/link";
import { ActionForm, SubmitButton } from "@/components/action-form";
import { Page, PageHeader } from "@/components/ui";
import { EmptyState } from "@/components/states";
import { StatusPill, Table, Td, fmtDate } from "@/components/kit";
import { getWorkspace } from "@/lib/data";
import { createClient } from "@/lib/supabase/server";
import { saveWebinar } from "../marketing-actions";
import { WebinarFields } from "./fields";

export const metadata: Metadata = { title: "Events and webinars" };

export default async function Webinars() {
  const ws = await getWorkspace();
  const supabase = await createClient();
  const { data } = await supabase.from("webinars").select("id, title, starts_at, registrants, published").eq("account_id", ws.account.id).order("starts_at", { ascending: false });
  return (
    <Page>
      <PageHeader title="Events and webinars" subtitle="A sign-up page, confirmation and reminder emails, and the replay sent afterwards. Everyone who signs up becomes a contact." />
      <details className="card p-4" open={!data?.length}>
        <summary className="cursor-pointer list-none text-[14.5px] font-semibold">
          <span className="text-brand">+</span> New event
        </summary>
        <ActionForm action={saveWebinar} className="mt-4 flex flex-col gap-3">
          <WebinarFields />
          <div>
            <SubmitButton icon="plus">Create event</SubmitButton>
          </div>
        </ActionForm>
      </details>
      {!data?.length ? (
        <EmptyState icon="video" title="No events yet">
          Create one above and share the sign-up page.
        </EmptyState>
      ) : (
        <Table head={["Event", "When", "Signed up", "Status"]}>
          {data.map((w) => (
            <tr key={w.id} className="hover:bg-surface/60">
              <Td>
                <Link href={`/webinars/${w.id}`} className="font-medium text-navy hover:text-brand">
                  {w.title}
                </Link>
              </Td>
              <Td>{fmtDate(w.starts_at, true)}</Td>
              <Td>{w.registrants}</Td>
              <Td>
                <StatusPill status={new Date(w.starts_at) < new Date() ? "finished" : w.published ? "published" : "draft"} text={new Date(w.starts_at) < new Date() ? "Finished" : undefined} />
              </Td>
            </tr>
          ))}
        </Table>
      )}
    </Page>
  );
}
