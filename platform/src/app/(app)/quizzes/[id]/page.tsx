import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { ActionForm, ConfirmSubmit, SubmitButton } from "@/components/action-form";
import { Button, Page, PageHeader } from "@/components/ui";
import { CopyLink, RowsEditor } from "@/components/rows-editor";
import { Field, Table, Td, fmtDate } from "@/components/kit";
import { getWorkspace } from "@/lib/data";
import { createClient } from "@/lib/supabase/server";
import { appUrl } from "@/lib/money";
import { deleteItem, saveQuiz, type QuizQuestion, type QuizResult } from "../../marketing-actions";

export const metadata: Metadata = { title: "Quiz" };

export default async function QuizPage(props: PageProps<"/quizzes/[id]">) {
  const { id } = await props.params;
  if (!/^[0-9a-f-]{36}$/.test(id)) notFound();
  const ws = await getWorkspace();
  const supabase = await createClient();
  const [{ data: q }, { data: acc }, { data: responses }] = await Promise.all([
    supabase.from("quizzes").select("*").eq("id", id).eq("account_id", ws.account.id).maybeSingle(),
    supabase.from("accounts").select("slug").eq("id", ws.account.id).single(),
    supabase.from("quiz_responses").select("id, score, result, created_at, contacts(first_name, last_name, email)").eq("quiz_id", id).order("created_at", { ascending: false }).limit(50),
  ]);
  if (!q) notFound();
  const url = `${appUrl()}/go/quiz/${acc?.slug}/${q.slug}`;
  const questions = (q.questions as QuizQuestion[]).map((x) => ({ q: x.q, options: x.options.map((o) => [o.label, o.score, o.tag].filter((v) => v !== undefined && v !== "").join(" | ")).join("\n") }));
  return (
    <Page>
      <PageHeader title={q.title} subtitle={`${q.responses} responses`} actions={<Button href="/quizzes" icon="arrowLeft">All quizzes</Button>} />
      <div className="card flex flex-col gap-2 p-4">
        <div className="text-[13px] font-semibold">Share link {!q.published && <span className="font-normal text-muted">(publish it first)</span>}</div>
        <CopyLink url={url} />
      </div>
      <ActionForm action={saveQuiz} className="card flex flex-col gap-4 p-5">
        <input type="hidden" name="id" value={q.id} />
        <div className="grid gap-3 sm:grid-cols-3">
          <Field label="Title" className="sm:col-span-2">
            <input name="title" defaultValue={q.title} className="field" />
          </Field>
          <Field label="Web address">
            <input name="slug" defaultValue={q.slug} className="field" />
          </Field>
        </div>
        <Field label="Intro">
          <textarea name="intro" rows={2} defaultValue={q.intro ?? ""} className="field" />
        </Field>
        <div className="flex flex-col gap-1.5">
          <span className="text-[13px] font-medium">Questions</span>
          <span className="text-[12px] text-muted">One answer per line: Answer | points | tag (optional). Points add up to the score; a tag is added when someone picks that answer.</span>
          <RowsEditor name="questions" max={25} addLabel="Add a question" columns={[{ key: "q", label: "Question" }, { key: "options", label: "Answers", type: "textarea" }]} initial={questions} blank={{ q: "", options: "Yes | 0\nNo | 2" }} />
        </div>
        <div className="flex flex-col gap-1.5">
          <span className="text-[13px] font-medium">Results (shown by score: the highest one they reach)</span>
          <RowsEditor
            name="results"
            max={8}
            addLabel="Add a result"
            columns={[
              { key: "min", label: "From score", type: "number" },
              { key: "title", label: "Result title" },
              { key: "text", label: "What it says", type: "textarea" },
              { key: "tag", label: "Tag (optional)" },
              { key: "button_label", label: "Button text (optional)" },
              { key: "button_url", label: "Button link (optional)" },
            ]}
            initial={q.results as QuizResult[] as unknown as Record<string, unknown>[]}
            blank={{ min: 0, title: "", text: "", tag: "", button_label: "", button_url: "" }}
          />
        </div>
        <div className="grid gap-3 sm:grid-cols-2">
          <Field label="Tag everyone who finishes" hint="Starts any workflow for this tag.">
            <input name="tag_on_complete" defaultValue={q.tag_on_complete ?? ""} className="field" />
          </Field>
          <div className="flex flex-col justify-end gap-2 pb-1 text-[13.5px]">
            <label className="flex items-center gap-2">
              <input type="checkbox" name="ask_phone" defaultChecked={q.ask_phone} /> Ask for a phone number too
            </label>
            <label className="flex items-center gap-2">
              <input type="checkbox" name="published" defaultChecked={q.published} /> Published (the link works)
            </label>
          </div>
        </div>
        <div>
          <SubmitButton>Save</SubmitButton>
        </div>
      </ActionForm>
      {!!responses?.length && (
        <Table head={["Person", "Score", "Result", "When"]}>
          {responses.map((r) => {
            const c = r.contacts as unknown as { first_name: string | null; last_name: string | null; email: string | null } | null;
            return (
              <tr key={r.id}>
                <Td>{c ? [c.first_name, c.last_name].filter(Boolean).join(" ") || c.email : ""}</Td>
                <Td>{r.score}</Td>
                <Td>{r.result}</Td>
                <Td className="text-muted">{fmtDate(r.created_at, true)}</Td>
              </tr>
            );
          })}
        </Table>
      )}
      <ActionForm action={deleteItem}>
        <input type="hidden" name="kind" value="quiz" />
        <input type="hidden" name="id" value={q.id} />
        <ConfirmSubmit message="Delete this quiz and its responses?">Delete quiz</ConfirmSubmit>
      </ActionForm>
    </Page>
  );
}
