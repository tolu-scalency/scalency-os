import { isPlatformAdmin } from "@/lib/deliver";
import type { Metadata } from "next";
import Link from "next/link";
import { Icon, type IconName } from "@/components/icon";
import { Page, PageHeader } from "@/components/ui";
import { can, getWorkspace, memberNames, timeAgo } from "@/lib/data";
import { createClient } from "@/lib/supabase/server";
import { Dialler } from "./dialler";
import { PhoneTabs } from "./tabs";

export const metadata: Metadata = { title: "Phone" };

type Filter = "all" | "missed" | "recorded" | "ai";
const FILTERS: [Filter, string][] = [
  ["all", "All calls"],
  ["missed", "Missed"],
  ["recorded", "Recorded"],
  ["ai", "AI calls"],
];

type Row = {
  id: string;
  transcript?: string | null;
  score?: number | null;
  tips?: string[];
  direction: "inbound" | "outbound";
  ai: boolean;
  number: string;
  contactId: string | null;
  status: string;
  outcome: string | null;
  notes: string;
  seconds: number | null;
  when: string;
  by: string | null;
  recording: string | null;
  summary: string | null;
  practice: boolean;
  test: boolean;
};

const OUTCOME: Record<string, string> = {
  booked: "Booked",
  interested: "Interested",
  call_back: "Call back",
  not_interested: "Not interested",
  voicemail: "Voicemail",
  wrong_number: "Wrong number",
  other: "Other",
};

function dur(s: number | null) {
  if (!s) return "";
  return s >= 60 ? `${Math.floor(s / 60)}m ${s % 60}s` : `${s}s`;
}

function since(days: number) {
  return new Date(Date.now() - days * 86400000).toISOString();
}

export default async function PhonePage({ searchParams }: { searchParams: Promise<{ to?: string; contact?: string; filter?: string }> }) {
  const [ws, sp] = await Promise.all([getWorkspace(), searchParams]);
  const filter: Filter = FILTERS.some(([f]) => f === sp.filter) ? (sp.filter as Filter) : "all";
  const supabase = await createClient();

  let q = supabase
    .from("calls")
    .select("id, direction, kind, from_number, to_number, contact_id, status, outcome, notes, duration_seconds, started_at, user_id, recording_path, summary, provider, test_call, transcript, ai_score, ai_tips")
    .eq("account_id", ws.account.id)
    .order("started_at", { ascending: false })
    .limit(150);
  if (filter === "missed") q = q.in("status", ["missed", "no_answer", "busy"]);
  if (filter === "recorded") q = q.not("recording_path", "is", null);
  if (filter === "ai") q = q.eq("kind", "ai");

  const [{ data: calls }, { data: aiCalls }, { data: acc }, names, { data: week }] = await Promise.all([
    q,
    filter === "all" || filter === "ai" || filter === "recorded"
      ? supabase.from("setter_calls").select("id, direction, phone, status, duration_seconds, summary, recording_url, created_at, thread_id").eq("account_id", ws.account.id).order("created_at", { ascending: false }).limit(50)
      : Promise.resolve({ data: [] as Record<string, unknown>[] }),
    supabase.from("accounts").select("test_mode").eq("id", ws.account.id).single(),
    memberNames(ws.account.id),
    supabase.from("calls").select("status, duration_seconds, direction").eq("account_id", ws.account.id).gte("started_at", since(7)).limit(5000),
  ]);

  const rows: Row[] = [
    ...(calls ?? []).map((c) => ({
      id: c.id as string,
      direction: c.direction as Row["direction"],
      ai: c.kind === "ai",
      number: (c.direction === "inbound" ? c.from_number : c.to_number) as string,
      contactId: (c.contact_id as string) ?? null,
      status: c.status as string,
      outcome: (c.outcome as string) ?? null,
      notes: (c.notes as string) ?? "",
      seconds: (c.duration_seconds as number) ?? null,
      when: c.started_at as string,
      by: c.user_id ? (names[c.user_id as string] ?? "Teammate") : null,
      recording: c.recording_path ? `/api/phone/recordings/${c.id}` : null,
      summary: (c.summary as string) ?? null,
      transcript: (c.transcript as string) ?? null,
      score: (c.ai_score as number) ?? null,
      tips: Array.isArray(c.ai_tips) ? (c.ai_tips as string[]) : [],
      practice: c.provider === "practice",
      test: Boolean(c.test_call),
    })),
    ...(aiCalls ?? [])
      .filter((c) => filter !== "recorded" || c.recording_url)
      .map((c) => ({
        id: `ai-${c.id}`,
        direction: (c.direction === "inbound" ? "inbound" : "outbound") as Row["direction"],
        ai: true,
        number: (c.phone as string) ?? "",
        contactId: null,
        status: c.status === "ended" ? "completed" : "in_progress",
        outcome: null,
        notes: "",
        seconds: (c.duration_seconds as number) ?? null,
        when: c.created_at as string,
        by: "AI setter",
        recording: typeof c.recording_url === "string" && /^https:\/\//.test(c.recording_url) ? (c.recording_url as string) : null,
        summary: (c.summary as string) ?? null,
        practice: false,
        test: false,
      })),
  ].sort((a, b) => (a.when < b.when ? 1 : -1));

  const contactIds = [...new Set(rows.map((r) => r.contactId).filter(Boolean))] as string[];
  const { data: people } = contactIds.length
    ? await supabase.from("contacts").select("id, first_name, last_name").in("id", contactIds)
    : { data: [] as { id: string; first_name: string | null; last_name: string | null }[] };
  const who = new Map((people ?? []).map((p) => [p.id as string, [p.first_name, p.last_name].filter(Boolean).join(" ") || null]));

  // Opened from a contact: fill in their number and name.
  let dialName: string | null = null;
  let dialContact: string | null = null;
  if (sp.contact && /^[0-9a-f-]{36}$/i.test(sp.contact)) {
    const { data: c } = await supabase.from("contacts").select("id, first_name, last_name").eq("id", sp.contact).eq("account_id", ws.account.id).maybeSingle();
    if (c) {
      dialContact = c.id as string;
      dialName = [c.first_name, c.last_name].filter(Boolean).join(" ") || null;
    }
  }

  const wk = week ?? [];
  const stats = [
    { label: "Calls this week", value: String(wk.length), icon: "phone" as IconName },
    { label: "Answered", value: String(wk.filter((c) => c.status === "completed").length), icon: "check" as IconName },
    { label: "Missed", value: String(wk.filter((c) => c.status === "missed").length), icon: "warning" as IconName },
    { label: "Talk time", value: `${Math.round(wk.reduce((s, c) => s + ((c.duration_seconds as number) ?? 0), 0) / 60)} min`, icon: "clock" as IconName },
  ];

  return (
    <Page>
      <PageHeader title="Phone" subtitle="Call leads from your browser. Every call is saved on the contact with its recording, transcript and an AI review." />
      <PhoneTabs />
      <div className="grid items-start gap-5 lg:grid-cols-[minmax(0,1fr)_340px] [&>*]:min-w-0">
        <div className="flex flex-col gap-4">
          <div className="grid grid-cols-2 gap-3 md:grid-cols-4">
            {stats.map((s) => (
              <div key={s.label} className="card flex items-center gap-3 p-4">
                <span className="grid h-9 w-9 place-items-center rounded-xl bg-chip text-brand">
                  <Icon name={s.icon} size={17} />
                </span>
                <div>
                  <p className="text-[12px] text-muted">{s.label}</p>
                  <p className="text-[18px] font-semibold leading-tight">{s.value}</p>
                </div>
              </div>
            ))}
          </div>

          <section className="card overflow-hidden">
            <nav aria-label="Filter calls" className="flex gap-1 overflow-x-auto border-b border-line px-3 pt-2">
              {FILTERS.map(([f, l]) => (
                <Link
                  key={f}
                  href={f === "all" ? "/phone" : `/phone?filter=${f}`}
                  aria-current={filter === f ? "page" : undefined}
                  className={`-mb-px whitespace-nowrap border-b-2 px-3 pb-2.5 pt-1.5 text-[13px] font-medium ${filter === f ? "border-brand text-brand" : "border-transparent text-muted hover:text-navy"}`}
                >
                  {l}
                </Link>
              ))}
            </nav>
            {rows.length === 0 ? (
              <div className="flex flex-col items-center gap-2 px-6 py-14 text-center">
                <span className="grid h-12 w-12 place-items-center rounded-2xl bg-chip text-brand">
                  <Icon name="phone" size={22} />
                </span>
                <p className="text-[14.5px] font-semibold">No calls yet</p>
                <p className="max-w-[360px] text-[13px] text-muted">Calls you make and receive show here, with the recording and your notes.</p>
              </div>
            ) : (
              <ul className="divide-y divide-line">
                {rows.map((r) => {
                  const missed = ["missed", "no_answer", "busy", "failed"].includes(r.status);
                  const name = r.contactId ? who.get(r.contactId) : null;
                  return (
                    <li key={r.id} className="flex flex-col gap-2 px-4 py-3.5 sm:px-5">
                      <div className="flex items-center gap-3">
                        <span className={`grid h-9 w-9 shrink-0 place-items-center rounded-xl ${r.ai ? "border border-line bg-white text-[#344054]" : missed ? "bg-bad-bg text-bad" : "bg-chip text-brand"}`}>
                          <Icon name={r.ai ? "spark" : "phone"} size={16} />
                        </span>
                        <div className="min-w-0 flex-1">
                          <p className="flex flex-wrap items-center gap-x-2 text-[14px] font-semibold">
                            {r.contactId ? (
                              <Link href={`/contacts/${r.contactId}`} className="truncate hover:text-brand">
                                {name ?? r.number}
                              </Link>
                            ) : (
                              <span className="truncate">{r.number || "Unknown number"}</span>
                            )}
                            {r.practice && <span className="rounded-full bg-warn-bg px-2 py-0.5 text-[10.5px] font-semibold text-warn">Practice</span>}
                            {r.test && <span className="rounded-full bg-surface px-2 py-0.5 text-[10.5px] font-semibold text-muted">Test</span>}
                            {r.outcome && <span className="rounded-full bg-chip px-2 py-0.5 text-[10.5px] font-semibold text-brand">{OUTCOME[r.outcome] ?? r.outcome}</span>}
                            {typeof r.score === "number" && <span title="AI call score" className={`rounded-full px-2 py-0.5 text-[10.5px] font-semibold ${r.score >= 75 ? "bg-ok-bg text-ok" : r.score >= 50 ? "bg-warn-bg text-warn" : "bg-bad-bg text-bad"}`}>Score {r.score}</span>}
                          </p>
                          <p className="truncate text-[12.5px] text-muted">
                            {r.direction === "inbound" ? (missed ? "Missed call" : "Incoming") : missed ? "Not answered" : "Outgoing"}
                            {name ? ` · ${r.number}` : ""}
                            {r.by ? ` · ${r.by}` : ""}
                            {r.seconds ? ` · ${dur(r.seconds)}` : ""}
                          </p>
                        </div>
                        <span className="shrink-0 text-[12px] text-faint">{timeAgo(r.when)}</span>
                        {r.number && (
                          <Link href={`/phone?to=${encodeURIComponent(r.number)}${r.contactId ? `&contact=${r.contactId}` : ""}`} aria-label={`Call ${name ?? r.number} back`} className="grid h-8 w-8 shrink-0 place-items-center rounded-lg text-muted hover:bg-chip hover:text-brand">
                            <Icon name="phone" size={15} />
                          </Link>
                        )}
                      </div>
                      {(r.recording || r.notes || r.summary || r.transcript) && (
                        <div className="flex flex-col gap-2 pl-12">
                          {r.recording && <audio controls preload="none" src={r.recording} className="h-9 w-full max-w-[420px]" />}
                          {r.summary && <p className="text-[12.5px] text-muted">{r.summary}</p>}
                          {r.tips && r.tips.length > 0 && (
                            <div className="rounded-lg border border-line px-3 py-2">
                              <p className="text-[11.5px] font-medium text-faint">Do better next time</p>
                              <ul className="mt-1 list-disc pl-4 text-[12.5px] text-navy">
                                {r.tips.map((t) => (
                                  <li key={t}>{t}</li>
                                ))}
                              </ul>
                            </div>
                          )}
                          {r.transcript && (
                            <details className="text-[12.5px]">
                              <summary className="cursor-pointer font-medium text-brand">Transcript</summary>
                              <p className="mt-1.5 max-h-60 overflow-y-auto whitespace-pre-wrap rounded-lg bg-surface px-3 py-2 text-muted">{r.transcript}</p>
                            </details>
                          )}
                          {r.notes && <p className="whitespace-pre-wrap rounded-lg bg-surface px-3 py-2 text-[12.5px]">{r.notes}</p>}
                        </div>
                      )}
                    </li>
                  );
                })}
              </ul>
            )}
          </section>
        </div>
        <aside className="lg:sticky lg:top-20">
          <Dialler key={`${sp.to ?? ""}-${dialContact ?? ""}`} to={sp.to ?? ""} contactId={dialContact} name={dialName} testMode={Boolean(acc?.test_mode) && isPlatformAdmin(ws.userEmail)} />
          {!can(ws, "calls.make") && <p className="mt-2 text-[12px] text-muted">Ask the workspace owner for calling access.</p>}
        </aside>
      </div>
    </Page>
  );
}
