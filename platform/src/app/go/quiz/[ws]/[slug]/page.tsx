import type { Metadata } from "next";
import { adminClient } from "@/lib/admin";
import { accountBySlug } from "@/lib/growth";
import type { QuizQuestion } from "@/app/(app)/marketing-actions";
import { NotFoundCard, PublicCard, PublicShell, brandColour } from "../../../shell";
import { QuizRunner } from "./runner";

export const dynamic = "force-dynamic";

type Props = { params: Promise<{ ws: string; slug: string }> };

async function load(ws: string, slug: string) {
  const admin = adminClient();
  const acc = admin ? await accountBySlug(admin, ws) : null;
  if (!admin || !acc || !/^[a-z0-9-]{1,60}$/.test(slug)) return null;
  const { data: q } = await admin.from("quizzes").select("title, intro, questions, ask_phone").eq("account_id", acc.id).eq("slug", slug).eq("published", true).maybeSingle();
  return q ? { acc, q } : null;
}

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { ws, slug } = await params;
  const x = await load(ws, slug);
  return { title: { absolute: x ? `${x.q.title} · ${x.acc.name}` : "Quiz" } };
}

export default async function PublicQuiz({ params }: Props) {
  const { ws, slug } = await params;
  const x = await load(ws, slug);
  if (!x) return <NotFoundCard title="This quiz isn't available" />;
  // Answers' points and tags stay on the server; the page only gets the labels.
  const questions = (x.q.questions as QuizQuestion[]).map((q) => ({ q: q.q, options: q.options.map((o) => ({ label: o.label, score: 0 })) }));
  return (
    <PublicShell business={x.acc.name} colour={brandColour(x.acc.branding)}>
      <PublicCard>
        <QuizRunner ws={ws} slug={slug} title={x.q.title} intro={x.q.intro} questions={questions} askPhone={x.q.ask_phone} />
      </PublicCard>
    </PublicShell>
  );
}
