import type { Metadata } from "next";
import Link from "next/link";
import { ActionForm, SubmitButton } from "@/components/action-form";
import { Page, PageHeader } from "@/components/ui";
import { EmptyState } from "@/components/states";
import { Field, StatusPill, Table, Td } from "@/components/kit";
import { getWorkspace } from "@/lib/data";
import { createClient } from "@/lib/supabase/server";
import { createQuiz } from "../marketing-actions";

export const metadata: Metadata = { title: "Quizzes" };

export default async function Quizzes() {
  const ws = await getWorkspace();
  const supabase = await createClient();
  const { data } = await supabase.from("quizzes").select("id, title, published, responses, questions").eq("account_id", ws.account.id).order("created_at", { ascending: false });
  return (
    <Page>
      <PageHeader title="Quizzes and surveys" subtitle="Quizzes that score each lead, show them a result, save them as a contact and tag them, so a workflow can follow up." />
      <ActionForm action={createQuiz} className="card flex flex-wrap items-end gap-3 p-4">
        <Field label="Quiz title" className="flex-[1_1_220px]">
          <input name="title" required placeholder="Is your business losing leads?" className="field" />
        </Field>
        <Field label="What should it cover? (the AI writes it)" className="flex-[3_1_320px]">
          <input name="topic" placeholder="How fast they reply to enquiries, follow-up, no-shows and after-hours calls" className="field" />
        </Field>
        <SubmitButton icon="spark" pendingText="Writing…">
          New quiz
        </SubmitButton>
      </ActionForm>
      {!data?.length ? (
        <EmptyState icon="form" title="No quizzes yet">
          Create one above. Share its link on social, in ads or on your website.
        </EmptyState>
      ) : (
        <Table head={["Quiz", "Questions", "Responses", "Status"]}>
          {data.map((q) => (
            <tr key={q.id} className="hover:bg-surface/60">
              <Td>
                <Link href={`/quizzes/${q.id}`} className="font-medium text-navy hover:text-brand">
                  {q.title}
                </Link>
              </Td>
              <Td>{(q.questions as unknown[]).length}</Td>
              <Td>{q.responses}</Td>
              <Td>
                <StatusPill status={q.published ? "published" : "draft"} />
              </Td>
            </tr>
          ))}
        </Table>
      )}
    </Page>
  );
}
