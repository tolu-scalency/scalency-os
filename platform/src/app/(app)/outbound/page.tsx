import type { Metadata } from "next";
import Link from "next/link";
import { ActionForm, SubmitButton } from "@/components/action-form";
import { Page, PageHeader } from "@/components/ui";
import { EmptyState } from "@/components/states";
import { Field, SetupNote, Stats, StatusPill, fmtDate } from "@/components/kit";
import { getWorkspace } from "@/lib/data";
import { createClient } from "@/lib/supabase/server";
import { companiesHouseReady, placesReady, type Research } from "@/lib/outbound";
import { aiReady } from "@/lib/ai";
import { addLead, findLeads, leadAction } from "./actions";
import { OutboundTabs } from "./shared";

export const metadata: Metadata = { title: "Lead finder" };

const FILTERS = [
  { key: "all", label: "All" },
  { key: "new", label: "Not researched" },
  { key: "hot", label: "Score 70+" },
  { key: "in_sequence", label: "In a sequence" },
  { key: "interested", label: "Interested" },
  { key: "not_fit", label: "Not a fit" },
];

export default async function LeadFinder(props: PageProps<"/outbound">) {
  const sp = await props.searchParams;
  const show = String(sp.show ?? "all");
  const ws = await getWorkspace();
  const supabase = await createClient();
  let q = supabase.from("outbound_leads").select("*").eq("account_id", ws.account.id).order("score", { ascending: false, nullsFirst: false }).order("created_at", { ascending: false }).limit(300);
  if (show === "new") q = q.is("researched_at", null);
  if (show === "hot") q = q.gte("score", 70).neq("status", "not_fit");
  if (["in_sequence", "interested", "not_fit"].includes(show)) q = q.eq("status", show);
  const [{ data: leads }, { data: seqs }, { data: searches }, all] = await Promise.all([
    q,
    supabase.from("outbound_sequences").select("id, name").eq("account_id", ws.account.id).order("created_at"),
    supabase.from("lead_searches").select("niche, area, source, found, status, error, created_at").eq("account_id", ws.account.id).order("created_at", { ascending: false }).limit(5),
    supabase.from("outbound_leads").select("status, score, research_queued").eq("account_id", ws.account.id),
  ]);
  const rows = all.data ?? [];
  const queued = rows.filter((r) => r.research_queued).length;

  return (
    <Page>
      <PageHeader title="Outbound" subtitle="Find businesses by niche and area, let the AI research and score each one, then send them a personal cold email sequence." />
      <OutboundTabs active="/outbound" />
      {(!placesReady() || !companiesHouseReady() || !aiReady()) && (
        <SetupNote>
          {!placesReady() && <>Google search needs <b>GOOGLE_PLACES_API_KEY</b> in Netlify (paid per search, needs Tolu&apos;s approval). </>}
          {!companiesHouseReady() && <>Companies House search is free: add <b>COMPANIES_HOUSE_API_KEY</b> in Netlify. </>}
          {!aiReady() && <>AI research needs <b>ANTHROPIC_API_KEY</b>; without it leads get a simpler score from website checks.</>}
        </SetupNote>
      )}
      <Stats
        items={[
          { label: "Leads", value: rows.length, hint: queued ? `${queued} being researched` : undefined },
          { label: "Score 70+", value: rows.filter((r) => (r.score ?? 0) >= 70).length },
          { label: "In a sequence", value: rows.filter((r) => r.status === "in_sequence").length },
          { label: "Interested", value: rows.filter((r) => r.status === "interested").length },
        ]}
      />

      <div className="grid gap-4 lg:grid-cols-[1fr_340px]">
        <ActionForm action={findLeads} className="card flex flex-wrap items-end gap-3 p-4">
          <Field label="Niche" className="flex-[2_1_180px]">
            <input name="niche" required placeholder="Dentists" className="field" />
          </Field>
          <Field label="Area" className="flex-[2_1_160px]">
            <input name="area" required placeholder="Leeds" className="field" />
          </Field>
          <Field label="Search" className="flex-[1_1_160px]">
            <select name="source" className="field">
              <option value="google">Google Maps</option>
              <option value="companies_house">Companies House</option>
            </select>
          </Field>
          <label className="flex min-h-10 items-center gap-2 text-[13px]">
            <input type="checkbox" name="research" defaultChecked /> Research with AI
          </label>
          <SubmitButton icon="search" pendingText="Searching…">
            Find leads
          </SubmitButton>
          {!!searches?.length && (
            <div className="basis-full text-[12.5px] text-muted">
              Recent:{" "}
              {searches.map((s, i) => (
                <span key={i}>
                  {i > 0 && " · "}
                  {s.niche} in {s.area} ({s.status === "failed" ? "failed" : `${s.found} found`}, {fmtDate(s.created_at)})
                </span>
              ))}
            </div>
          )}
        </ActionForm>
        <details className="card p-4">
          <summary className="cursor-pointer list-none text-[14px] font-semibold">
            <span className="text-brand">+</span> Add a lead by hand
          </summary>
          <ActionForm action={addLead} resetOnOk className="mt-3 flex flex-col gap-2">
            <input name="company" required placeholder="Business name" className="field" />
            <input name="website" placeholder="Website" className="field" />
            <input name="email" placeholder="Email" className="field" />
            <input name="phone" placeholder="Phone" className="field" />
            <SubmitButton icon="plus">Add</SubmitButton>
          </ActionForm>
        </details>
      </div>

      <div className="flex flex-wrap gap-1.5 text-[13px]">
        {FILTERS.map((f) => (
          <Link key={f.key} href={f.key === "all" ? "/outbound" : `/outbound?show=${f.key}`} className={`rounded-full px-3 py-1 font-medium ${show === f.key ? "bg-navy text-white" : "bg-white text-muted ring-1 ring-line hover:text-navy"}`}>
            {f.label}
          </Link>
        ))}
      </div>

      {!leads?.length ? (
        <EmptyState icon="search" title="No leads here yet">
          Search for a niche and area above, like &quot;dentists in Leeds&quot;. Each business is saved here with its website, phone and a fit score.
        </EmptyState>
      ) : (
        <ActionForm action={leadAction} className="flex flex-col gap-3">
          <div className="card sticky top-2 z-10 flex flex-wrap items-center gap-2 p-3">
            <span className="text-[13px] font-medium text-muted">With ticked leads:</span>
            <select name="do" className="field w-auto">
              <option value="enrol">Add to a sequence</option>
              <option value="research">Research with AI</option>
              <option value="not_fit">Mark not a fit</option>
              <option value="delete">Delete</option>
            </select>
            <select name="sequence_id" className="field w-auto" defaultValue={seqs?.[0]?.id ?? ""}>
              {!seqs?.length && <option value="">Make a sequence first</option>}
              {seqs?.map((s) => (
                <option key={s.id} value={s.id}>
                  {s.name}
                </option>
              ))}
            </select>
            <SubmitButton>Go</SubmitButton>
          </div>
          <div className="card divide-y divide-line">
            {leads.map((l) => {
              const r = l.research as Research | null;
              return (
                <div key={l.id} className="flex gap-3 p-4">
                  <input type="checkbox" name="lead" value={l.id} className="mt-1 h-4 w-4 flex-none" aria-label={`Select ${l.company}`} />
                  <div className="min-w-0 flex-1">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="text-[14.5px] font-semibold">{l.company}</span>
                      {l.score !== null && <span className={`rounded-md px-1.5 py-0.5 text-[12px] font-semibold ${l.score >= 70 ? "bg-ok-bg text-ok" : l.score >= 45 ? "bg-warn-bg text-warn" : "bg-surface text-muted"}`}>{l.score}/100</span>}
                      <StatusPill status={l.status} />
                      {l.research_queued && <span className="text-[12px] text-muted">Researching…</span>}
                    </div>
                    <div className="mt-0.5 flex flex-wrap gap-x-3 text-[12.5px] text-muted">
                      {l.website && (
                        <a href={/^https?:/.test(l.website) ? l.website : `https://${l.website}`} target="_blank" rel="noreferrer" className="hover:text-brand">
                          {l.website.replace(/^https?:\/\/(www\.)?/, "").replace(/\/$/, "")}
                        </a>
                      )}
                      {l.email && <span>{l.email}</span>}
                      {l.phone && <span>{l.phone}</span>}
                      {l.rating && (
                        <span>
                          ★ {l.rating} ({l.reviews})
                        </span>
                      )}
                      {l.company_number && <span>Company {l.company_number}</span>}
                      {!l.website && l.address && <span>{l.address}</span>}
                    </div>
                    {r && (
                      <div className="mt-2 text-[13px] leading-relaxed">
                        <div>{r.summary}</div>
                        {!!r.issues?.length && (
                          <ul className="mt-1 list-disc pl-5 text-muted">
                            {r.issues.map((x, i) => (
                              <li key={i}>{x}</li>
                            ))}
                          </ul>
                        )}
                        {r.angle && <div className="mt-1 text-muted">Opening angle: {r.angle}</div>}
                      </div>
                    )}
                  </div>
                  {l.website && !l.research_queued && (
                    <SubmitButton variant="ghost" name="one" value={l.id} pendingText="…" className="h-fit">
                      {r ? "Redo" : "Research"}
                    </SubmitButton>
                  )}
                </div>
              );
            })}
          </div>
        </ActionForm>
      )}
    </Page>
  );
}
