import type { Metadata } from "next";
import Link from "next/link";
import { Page, PageHeader } from "@/components/ui";
import { can, getWorkspace } from "@/lib/data";
import { createClient } from "@/lib/supabase/server";
import { PhoneTabs } from "../tabs";
import { PowerDialer, type DialContact } from "./power-dialer";

export const metadata: Metadata = { title: "Power dialer" };

const daysAgo = (n: number) => new Date(Date.now() - n * 86400000).toISOString();
const startOfToday = () => new Date(new Date().setHours(0, 0, 0, 0)).toISOString();

// Phone, Power dialer: pick a list (a tag, a pipeline stage, or new leads nobody has called), then
// call through it one after another. Each call is recorded and logged on the contact as usual.
export default async function DialerPage(props: PageProps<"/phone/dialer">) {
  const sp = await props.searchParams;
  const ws = await getWorkspace();
  const supabase = await createClient();
  const tagId = typeof sp.tag === "string" && /^[0-9a-f-]{36}$/i.test(sp.tag) ? sp.tag : null;
  const stageId = typeof sp.stage === "string" && /^[0-9a-f-]{36}$/i.test(sp.stage) ? sp.stage : null;
  const fresh = sp.list === "new";

  const [{ data: tags }, { data: stages }] = await Promise.all([
    supabase.from("tags").select("id, name").eq("account_id", ws.account.id).order("name").limit(200),
    supabase.from("pipeline_stages").select("id, name, position, pipelines(name)").eq("account_id", ws.account.id).order("position").limit(200),
  ]);

  let ids: string[] | null = null;
  if (tagId) ids = ((await supabase.from("contact_tags").select("contact_id").eq("account_id", ws.account.id).eq("tag_id", tagId).limit(500)).data ?? []).map((r) => r.contact_id as string);
  else if (stageId) ids = ((await supabase.from("opportunities").select("contact_id").eq("account_id", ws.account.id).eq("stage_id", stageId).eq("status", "open").limit(500)).data ?? []).map((r) => r.contact_id as string);

  let contacts: DialContact[] = [];
  if (ids !== null || fresh) {
    let q = supabase.from("contacts").select("id, first_name, last_name, phone, source, created_at").eq("account_id", ws.account.id).not("phone", "is", null).order("created_at", { ascending: false }).limit(200);
    if (ids !== null) q = q.in("id", ids.length ? ids.slice(0, 500) : ["00000000-0000-0000-0000-000000000000"]);
    if (fresh) q = q.gte("created_at", daysAgo(30));
    const { data } = await q;
    const list = data ?? [];
    // Who's already been called (ever, for new leads; today, for other lists).
    const since = fresh ? "2000-01-01" : startOfToday();
    const { data: called } = list.length ? await supabase.from("calls").select("contact_id").eq("account_id", ws.account.id).in("contact_id", list.map((c) => c.id)).gte("started_at", since) : { data: [] };
    const done = new Set((called ?? []).map((c) => c.contact_id as string));
    contacts = list
      .filter((c) => !(fresh && done.has(c.id)))
      .map((c) => ({ id: c.id as string, name: [c.first_name, c.last_name].filter(Boolean).join(" ") || (c.phone as string), phone: c.phone as string, source: (c.source as string) ?? null, calledToday: done.has(c.id) }));
  }

  const chip = (on: boolean) => `inline-flex h-8 items-center whitespace-nowrap rounded-lg px-3 text-[12.5px] font-medium ${on ? "bg-chip text-brand-dark" : "border border-line bg-white text-navy hover:border-line-strong"}`;
  const picked = tagId || stageId || fresh;
  const listName = fresh ? "New leads nobody has called" : tagId ? `Tag: ${tags?.find((t) => t.id === tagId)?.name ?? ""}` : stageId ? `Stage: ${stages?.find((s) => s.id === stageId)?.name ?? ""}` : "";

  return (
    <Page>
      <PageHeader title="Phone" subtitle="Call through a list one after another. Outcomes and notes are saved on each contact." />
      <PhoneTabs />
      {!can(ws, "calls.make") ? (
        <p className="card p-6 text-center text-[13.5px] text-muted">Ask the workspace owner for calling access.</p>
      ) : (
        <>
          <section className="card flex flex-col gap-3 p-4">
            <h2 className="text-[14px] font-semibold">Who to call</h2>
            <div className="flex flex-wrap gap-2">
              <Link href="/phone/dialer?list=new" className={chip(fresh)}>New leads (last 30 days), not called yet</Link>
            </div>
            {(stages?.length ?? 0) > 0 && (
              <div className="flex flex-wrap items-center gap-2">
                <span className="text-[12px] text-faint">Pipeline stage</span>
                {stages!.map((s) => (
                  <Link key={s.id} href={`/phone/dialer?stage=${s.id}`} className={chip(stageId === s.id)}>{s.name}</Link>
                ))}
              </div>
            )}
            {(tags?.length ?? 0) > 0 && (
              <div className="flex flex-wrap items-center gap-2">
                <span className="text-[12px] text-faint">Tag</span>
                {tags!.slice(0, 40).map((t) => (
                  <Link key={t.id} href={`/phone/dialer?tag=${t.id}`} className={chip(tagId === t.id)}>{t.name}</Link>
                ))}
              </div>
            )}
          </section>
          {picked ? <PowerDialer key={listName} listName={listName} contacts={contacts} /> : <p className="text-[13.5px] text-muted">Pick a list above to start calling.</p>}
        </>
      )}
    </Page>
  );
}
