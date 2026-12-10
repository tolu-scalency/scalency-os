import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { adminClient } from "@/lib/admin";
import { logActivity, tagContact } from "@/lib/growth";
import type { Step } from "@/app/(app)/onboarding/actions";
import { NotFoundCard, PublicButton, PublicCard, PublicShell, brandColour, pubInput } from "../../shell";

export const dynamic = "force-dynamic";
export const metadata: Metadata = { title: { absolute: "Getting started" }, robots: { index: false, follow: false } };

type Props = { params: Promise<{ key: string }>; searchParams: Promise<{ saved?: string }> };

async function load(key: string) {
  const admin = adminClient();
  if (!admin || !/^[A-Za-z0-9]{6,40}$/.test(key)) return null;
  const { data: o } = await admin.from("onboardings").select("*").eq("public_key", key).maybeSingle();
  if (!o) return null;
  const { data: acc } = await admin.from("accounts").select("name, branding").eq("id", o.account_id).single();
  return { admin, o, acc };
}

async function save(fd: FormData) {
  "use server";
  const key = String(fd.get("key") ?? "");
  const x = await load(key);
  if (!x) redirect(`/go/start/${key}`);
  const steps = (x.o.steps as Step[]).map((s) => {
    if (s.kind === "question") {
      const answer = String(fd.get(`a_${s.id}`) ?? "").trim().slice(0, 4000);
      return { ...s, answer, done: answer.length > 0 };
    }
    return { ...s, done: fd.get(`d_${s.id}`) === "on" };
  });
  const finished = steps.every((s) => s.done);
  await x.admin
    .from("onboardings")
    .update({ steps, status: finished ? "done" : "open", completed_at: finished ? (x.o.completed_at ?? new Date().toISOString()) : null })
    .eq("id", x.o.id);
  if (finished && x.o.status !== "done" && x.o.contact_id) {
    await logActivity(x.admin, x.o.account_id, x.o.contact_id, "onboarding", `Finished onboarding: ${x.o.title}`);
    await tagContact(x.admin, x.o.account_id, x.o.contact_id, "Onboarding complete");
  }
  redirect(`/go/start/${key}?saved=1`);
}

export default async function PublicOnboarding({ params, searchParams }: Props) {
  const [{ key }, sp] = await Promise.all([params, searchParams]);
  const x = await load(key);
  if (!x) return <NotFoundCard title="This page isn't available" text="Please contact the business that sent it." />;
  const steps = x.o.steps as Step[];
  const done = steps.filter((s) => s.done).length;
  return (
    <PublicShell business={x.acc?.name ?? ""} colour={brandColour(x.acc?.branding)}>
      <PublicCard>
        <h1 className="text-[24px] font-semibold tracking-[-0.02em] text-[#0b2447]">{x.o.title}</h1>
        <p className="mt-1 text-[14.5px] text-[#52627a]">
          {x.o.status === "done" ? "All done, thank you. You can still update your answers." : `A few things to get started. ${done} of ${steps.length} done. Save any time and come back later.`}
        </p>
        <div className="mt-3 h-2 overflow-hidden rounded-full bg-[#eef2f7]">
          <div className="h-full rounded-full" style={{ width: `${steps.length ? (done / steps.length) * 100 : 0}%`, background: "var(--pub)" }} />
        </div>
        {sp.saved && <p className="mt-4 rounded-xl bg-[#e9f8ef] px-4 py-2.5 text-[13.5px] font-medium text-[#14633a]">Saved.</p>}
        <form action={save} className="mt-6 flex flex-col gap-5">
          <input type="hidden" name="key" value={key} />
          {steps.map((s, i) => (
            <div key={s.id} className="flex flex-col gap-2 border-b border-[#eef2f7] pb-5 last:border-0">
              <div className="text-[15px] font-semibold text-[#0b2447]">
                {i + 1}. {s.title}
              </div>
              {s.help && <p className="text-[13.5px] text-[#52627a]">{s.help}</p>}
              {s.kind === "question" ? (
                <textarea name={`a_${s.id}`} rows={3} defaultValue={s.answer ?? ""} className={pubInput} />
              ) : (
                <div className="flex flex-wrap items-center gap-3">
                  {s.kind === "link" && s.url && (
                    <a href={s.url} target="_blank" rel="noreferrer" className="rounded-xl px-4 py-2 text-[14px] font-semibold text-white" style={{ background: "var(--pub)" }}>
                      Open
                    </a>
                  )}
                  <label className="flex items-center gap-2 text-[14px] text-[#334155]">
                    <input type="checkbox" name={`d_${s.id}`} defaultChecked={s.done} className="h-4 w-4" /> Done
                  </label>
                </div>
              )}
            </div>
          ))}
          <PublicButton>Save</PublicButton>
        </form>
      </PublicCard>
    </PublicShell>
  );
}
