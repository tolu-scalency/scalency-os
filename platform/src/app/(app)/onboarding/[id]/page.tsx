import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { ActionForm, ConfirmSubmit } from "@/components/action-form";
import { Button, Page, PageHeader } from "@/components/ui";
import { CopyLink } from "@/components/rows-editor";
import { StatusPill, fmtDate } from "@/components/kit";
import { Icon } from "@/components/icon";
import { getWorkspace } from "@/lib/data";
import { createClient } from "@/lib/supabase/server";
import { appUrl } from "@/lib/money";
import { removeOnboarding, type Step } from "../actions";

export const metadata: Metadata = { title: "Onboarding" };

export default async function OnboardingDetail(props: PageProps<"/onboarding/[id]">) {
  const { id } = await props.params;
  if (!/^[0-9a-f-]{36}$/.test(id)) notFound();
  const ws = await getWorkspace();
  const supabase = await createClient();
  const { data: o } = await supabase.from("onboardings").select("*, contacts(id, first_name, last_name, email)").eq("id", id).eq("account_id", ws.account.id).maybeSingle();
  if (!o) notFound();
  const c = o.contacts as { id: string; first_name: string | null; last_name: string | null; email: string | null } | null;
  const steps = o.steps as Step[];
  return (
    <Page>
      <PageHeader
        title={
          <span className="flex items-center gap-2">
            {c ? [c.first_name, c.last_name].filter(Boolean).join(" ") || c.email : "Client"} <StatusPill status={o.status} text={o.status === "done" ? "Complete" : "In progress"} />
          </span>
        }
        subtitle={`${o.title} · ${steps.filter((s) => s.done).length} of ${steps.length} done${o.completed_at ? ` · finished ${fmtDate(o.completed_at, true)}` : ""}`}
        actions={
          <>
            {c && <Button href={`/contacts/${c.id}`} icon="user">Contact</Button>}
            <Button href="/onboarding" icon="arrowLeft">All</Button>
          </>
        }
      />
      <div className="card flex flex-col gap-2 p-4">
        <div className="text-[13px] font-semibold">Client link</div>
        <CopyLink url={`${appUrl()}/go/start/${o.public_key}`} />
      </div>
      <div className="card divide-y divide-line">
        {steps.map((s) => (
          <div key={s.id} className="flex gap-3 p-4">
            <span className={`mt-0.5 inline-flex h-5 w-5 flex-none items-center justify-center rounded-full ${s.done ? "bg-ok text-white" : "ring-1 ring-line"}`}>{s.done && <Icon name="check" size={13} />}</span>
            <div className="min-w-0">
              <div className="text-[14px] font-medium">{s.title}</div>
              {s.kind === "question" && <div className="mt-1 whitespace-pre-line text-[13.5px] text-muted">{s.answer || "No answer yet"}</div>}
            </div>
          </div>
        ))}
      </div>
      <ActionForm action={removeOnboarding}>
        <input type="hidden" name="id" value={o.id} />
        <ConfirmSubmit message="Delete this onboarding? The client's link stops working and their answers are removed.">Delete</ConfirmSubmit>
      </ActionForm>
    </Page>
  );
}
