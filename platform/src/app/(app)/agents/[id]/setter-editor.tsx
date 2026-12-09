"use client";

// Setting up an AI setter: the clinic's details, when it may message and follow up,
// the GHL connection (key, calendar, pipeline, webhooks), a test chat that uses a
// pretend calendar and sends nothing, and the conversations it has had.

import { ask } from "@/components/confirm";
import { TimeSelect } from "@/components/time-select";
import { useEffect, useMemo, useRef, useState, useTransition } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { Icon, type IconName } from "@/components/icon";
import { notify } from "@/components/toast";
import { Pill } from "@/components/ui";
import { callSetter } from "@/lib/call-setter";
import { cleanBusiness, cleanRules, STAGE_KEYS, BUSINESS_TYPES, DAY_NAMES, THREAD_LOOK, TIMEZONES, businessTypeOf, type SetterBusiness, type SetterRules, type SetterStatus, type ThreadState } from "@/lib/setter";
import { JourneyTab, KnowledgeTab, RetentionTab, ShowUpTab, VersionsPanel, VoiceTab, type CallItem, type KnowledgeItem, type VersionItem } from "./growth-tabs";
import { deleteSetter, newWebhookAddresses, saveGhlChoices, saveSetter, saveSetterEngine, setSetterStatus, setThread } from "../actions";

export type ThreadView = {
  id: string;
  contactId: string;
  name: string;
  state: ThreadState;
  channel: string;
  touches: number;
  nextAt: string | null;
  nextIsOpener: boolean;
  contacted: boolean;
  origin: "lead" | "reply" | "reactivation" | "missed_call" | "rebooking";
  appointmentAt: string | null;
  note: string | null;
  updatedAt: string;
  turns: { role: "lead" | "ai" | "event"; body: string; at: string }[];
};

type Ghl = { locationId: string; locationName: string; calendarId: string; calendarName: string; pipelineId: string; stages: Record<string, string>; checkedAt: string | null; error: string | null };
type Setter = { id: string; name: string; status: SetterStatus; engine: "scalency" | "ghl"; calendarId: string; business: SetterBusiness; rules: SetterRules; ghl: Ghl };
type BookingPage = { id: string; name: string; active: boolean };
export type Tab = "clinic" | "knowledge" | "rules" | "journey" | "showup" | "retention" | "voice" | "ghl" | "test" | "reactivate" | "conversations";
type Options = { calendars: { id: string; name: string }[]; pipelines: { id: string; name: string; stages: { id: string; name: string }[] }[] };

const field = "field h-10 w-full text-[13.5px]";
const area = "field w-full py-2.5 text-[13.5px] leading-relaxed";
const label = "flex flex-col gap-1.5 text-[12.5px] font-semibold text-navy";
const hint = "text-[11.5px] font-normal text-muted";

const NO_STATS = { queued: 0, messaged: 0, replied: 0, booked: 0 };

export function SetterEditor({
  setter,
  threads,
  canEdit,
  reactivation = NO_STATS,
  knowledge = [],
  initialTab,
  versions = [],
  calls = [],
  bookingPages = [],
}: {
  bookingPages?: BookingPage[];
  setter: Setter;
  threads: ThreadView[];
  accountId: string;
  canEdit: boolean;
  reactivation?: { queued: number; messaged: number; replied: number; booked: number };
  knowledge?: KnowledgeItem[];
  initialTab?: Tab;
  versions?: VersionItem[];
  calls?: CallItem[];
}) {
  const router = useRouter();
  const [tab, setTab] = useState<Tab>(initialTab ?? (setter.ghl.checkedAt || (setter.engine === "scalency" && setter.calendarId) ? "test" : "clinic"));
  const [name, setName] = useState(setter.name);
  const [b, setB] = useState<SetterBusiness>(setter.business);
  const [r, setR] = useState<SetterRules>(setter.rules);
  const [dirty, setDirty] = useState(false);
  const [pending, start] = useTransition();
  const ro = !canEdit;

  const setBiz = (patch: Partial<SetterBusiness>) => {
    setB((x) => ({ ...x, ...patch }));
    setDirty(true);
  };
  const setRules = (patch: Partial<SetterRules>) => {
    setR((x) => ({ ...x, ...patch }));
    setDirty(true);
  };
  const save = () =>
    start(async () => {
      const res = await saveSetter(setter.id, { name, business: b, rules: r }).catch(() => ({ error: "We couldn't reach the server." }) as { error?: string; ok?: string });
      notify(res.error ?? "Saved", res.error ? "bad" : "ok");
      if (!res.error) setDirty(false);
    });
  const setStatus = (s: SetterStatus) =>
    start(async () => {
      if (dirty) {
        const res = await saveSetter(setter.id, { name, business: b, rules: r });
        if (res.error) return void notify(res.error, "bad");
        setDirty(false);
      }
      const res = await setSetterStatus(setter.id, s).catch(() => ({ error: "We couldn't reach the server." }) as { error?: string; ok?: string });
      notify(res.error ?? res.ok ?? "Done", res.error ? "bad" : "ok");
      if (!res.error) router.refresh();
    });

  useEffect(() => {
    if (!dirty) return;
    const warn = (e: BeforeUnloadEvent) => e.preventDefault();
    window.addEventListener("beforeunload", warn);
    return () => window.removeEventListener("beforeunload", warn);
  }, [dirty]);

  // Six areas instead of eleven tabs; areas with more than one part show a small switcher.
  const inGhl = setter.engine !== "scalency";
  const groups: { key: string; label: string; icon: IconName; parts: [Tab, string][] }[] = [
    { key: "setup", label: "Setup", icon: "building", parts: [["clinic", "Your business"], ["ghl", "Booking and calendar"]] },
    { key: "knowledge", label: "Knowledge", icon: "book", parts: [["knowledge", "Knowledge"]] },
    { key: "follow", label: "Follow-ups", icon: "zap", parts: [["journey", "Follow-up plan"], ["rules", "Hours and alerts"]] },
    {
      key: "extras",
      label: "Extras",
      icon: "star",
      parts: [["showup", "Reminders and no-shows"], ["retention", "Reviews and rebooking"], ["voice", "AI calls"], ...(inGhl ? ([["reactivate", "Old leads"]] as [Tab, string][]) : [])],
    },
    { key: "test", label: "Test chat", icon: "mail", parts: [["test", "Test chat"]] },
    { key: "conversations", label: `Conversations${threads.length ? ` (${threads.length})` : ""}`, icon: "inbox", parts: [["conversations", "Conversations"]] },
  ];
  const group = groups.find((g) => g.parts.some(([k]) => k === tab)) ?? groups[0];

  return (
    <div className="mx-auto flex w-full max-w-[1280px] flex-col gap-4 px-4 py-4 sm:px-6 sm:py-5">
      <div className="flex flex-wrap items-center gap-2">
        <Link href="/agents" className="inline-flex h-9 w-9 items-center justify-center rounded-xl text-muted hover:bg-white" aria-label="Back to AI setters">
          <Icon name="arrowLeft" size={17} />
        </Link>
        <input
          value={name}
          disabled={ro}
          onChange={(e) => {
            setName(e.target.value);
            setDirty(true);
          }}
          maxLength={120}
          aria-label="Name"
          className="min-w-0 flex-[1_1_220px] rounded-lg bg-transparent px-2 py-1 text-[20px] font-semibold tracking-[-0.02em] outline-none hover:bg-white focus:bg-white focus:ring-2 focus:ring-sky/40"
        />
        <div className="flex rounded-xl bg-white p-1 ring-1 ring-line" role="radiogroup" aria-label="Status">
          {(["off", "test", "live"] as SetterStatus[]).map((s) => (
            <button
              key={s}
              type="button"
              role="radio"
              aria-checked={setter.status === s}
              disabled={ro || pending}
              onClick={() => s !== setter.status && setStatus(s)}
              className={`min-h-9 rounded-lg px-3 text-[13px] font-semibold ${setter.status === s ? (s === "live" ? "bg-ok text-white" : s === "test" ? "bg-warn text-white" : "bg-navy text-white") : "text-muted hover:text-navy"}`}
            >
              {s === "off" ? "Off" : s === "test" ? "Test mode" : "Live"}
            </button>
          ))}
        </div>
        {canEdit && (
          <button type="button" disabled={pending || !dirty} onClick={save} className="btn-primary inline-flex min-h-10 items-center gap-1.5 rounded-xl px-4 text-[13px] font-semibold disabled:opacity-50">
            <Icon name="check" size={14} /> {dirty ? "Save" : "Saved"}
          </button>
        )}
      </div>
      {setter.status === "test" && (
        <p className="rounded-xl bg-warn-bg px-4 py-2.5 text-[13px] text-warn">
          {setter.engine === "scalency" ? (
            <>
              Trying it out: the AI&apos;s messages come to you, not to the lead. Tag yourself as a contact with <strong>AI setter</strong> to try it.
            </>
          ) : (
            <>
              Test mode: the AI only talks to contacts tagged <strong>ai-test</strong> in GHL. Add that tag to yourself, then text the business&apos;s number or send yourself in as a new lead.
            </>
          )}
        </p>
      )}

      <nav className="flex gap-5 overflow-x-auto border-b border-line text-[13.5px] font-medium [scrollbar-width:none]" aria-label="AI setter settings">
        {groups.map((g) => (
          <button key={g.key} type="button" onClick={() => setTab(g.parts[0][0])} className={`-mb-px inline-flex flex-none items-center gap-1.5 whitespace-nowrap border-b-2 px-0.5 pb-2.5 pt-1 ${group.key === g.key ? "border-brand text-brand" : "border-transparent text-muted hover:text-navy"}`}>
            <Icon name={g.icon} size={14} /> {g.label}
          </button>
        ))}
      </nav>
      {group.parts.length > 1 && (
        <div className="flex flex-wrap gap-1.5">
          {group.parts.map(([k, l]) => (
            <button key={k} type="button" onClick={() => setTab(k)} className={`h-8 rounded-full px-3 text-[12.5px] font-medium ${tab === k ? "bg-navy text-white" : "bg-white text-muted ring-1 ring-line hover:text-navy"}`}>
              {l}
            </button>
          ))}
        </div>
      )}

      {tab === "clinic" && <ClinicTab b={b} set={setBiz} ro={ro} />}
      {tab === "knowledge" && <KnowledgeTab setterId={setter.id} items={knowledge} b={b} setBiz={setBiz} ro={ro} />}
      {tab === "rules" && <RulesTab r={r} set={setRules} ro={ro} inGhl={inGhl} />}
      {tab === "journey" && <JourneyTab r={r} set={setRules} ro={ro} />}
      {tab === "retention" && <RetentionTab r={r} set={setRules} b={b} setBiz={setBiz} ro={ro} />}
      {tab === "showup" && <ShowUpTab r={r} set={setRules} ro={ro} />}
      {tab === "voice" && <VoiceTab r={r} set={setRules} ro={ro} setterId={setter.id} calls={calls} />}
      {tab === "clinic" && (
        <VersionsPanel
          versions={versions}
          ro={ro}
          onRestore={(v) => {
            setB(cleanBusiness(v.business));
            setR(cleanRules(v.rules));
            if (v.name) setName(v.name);
            setDirty(true);
            notify("Restored. Check it in the Test chat, then click Save.", "ok");
          }}
        />
      )}
      {tab === "ghl" && <WhereTab setter={setter} ro={ro} pages={bookingPages} />}
      {tab === "test" && <TestTab setterId={setter.id} b={b} r={r} />}
      {tab === "reactivate" && <ReactivateTab setterId={setter.id} b={b} set={setBiz} ro={ro} connected={Boolean(setter.ghl.locationId)} live={setter.status !== "off"} stats={reactivation} />}
      {tab === "conversations" && <ConversationsTab threads={threads} ro={ro} timezone={b.timezone} />}

      {canEdit && tab === "clinic" && (
        <div className="flex justify-end">
          <button
            type="button"
            onClick={async () => (await ask({ title: "Delete this AI setter?", text: "Its conversation history goes too, and it stops straight away. This can't be undone." })) && start(() => deleteSetter(setter.id))}
            className="inline-flex items-center gap-1.5 text-[13px] font-semibold text-bad"
          >
            <Icon name="trash" size={14} /> Delete this AI setter
          </button>
        </div>
      )}
    </div>
  );
}

// ---------------------------------------------------------------- clinic

function Section({ title, text, children }: { title: string; text?: string; children: React.ReactNode }) {
  return (
    <section className="card flex flex-col gap-4 p-5">
      <div>
        <h2 className="text-[15px] font-semibold">{title}</h2>
        {text && <p className="text-[12.5px] text-muted">{text}</p>}
      </div>
      {children}
    </section>
  );
}

function ClinicTab({ b, set, ro }: { b: SetterBusiness; set: (p: Partial<SetterBusiness>) => void; ro: boolean }) {
  // Empty boxes show the chosen business type's example in grey, as a hint only.
  const hintFor = (k: keyof SetterBusiness) => {
    const ex = (BUSINESS_TYPES.find((x) => x.id === b.businessType)?.example ?? {}) as Partial<SetterBusiness>;
    const v = ex[k];
    return typeof v === "string" && v ? `For example: ${v}` : undefined;
  };
  const t = (k: keyof SetterBusiness) => ({ value: String(b[k] ?? ""), placeholder: hintFor(k), disabled: ro, onChange: (e: { target: { value: string } }) => set({ [k]: e.target.value } as Partial<SetterBusiness>) });
  const [more, setMore] = useState(Boolean(b.financing || b.whoTreats || b.proof || b.faqs || b.reactivationOffer || b.depositLink || b.phone || b.website));
  const [advanced, setAdvanced] = useState(Boolean(b.scripts || b.instructions));
  // Safety wording for treatments only matters for health and beauty businesses.
  const clinical = b.businessType === "med_spa" || b.businessType === "dental";

  return (
    <div className="flex flex-col gap-4">
      <Section title="The basics" text="Who the AI is and who it works for. It only states facts you give it here; anything else, it says it'll check with the team.">
        <div className="grid gap-4 sm:grid-cols-3">
          <label className={label}>
            Business name
            <input {...t("clinicName")} maxLength={120} className={field} />
          </label>
          <label className={label}>
            AI&apos;s name
            <input {...t("assistantName")} maxLength={40} placeholder="For example: Ava" className={field} />
          </label>
          <label className={label}>
            Kind of business
            <select value={b.businessType} disabled={ro} onChange={(e) => set({ businessType: e.target.value as SetterBusiness["businessType"] })} className={field}>
              {BUSINESS_TYPES.map((x) => (
                <option key={x.id} value={x.id}>
                  {x.label}
                </option>
              ))}
            </select>
          </label>
          <label className={label}>
            Where you are
            <input {...t("location")} maxLength={200} placeholder="For example: London, or online" className={field} />
          </label>
          <label className={label}>
            Time zone
            <select value={b.timezone} disabled={ro} onChange={(e) => set({ timezone: e.target.value })} className={field}>
              {[...new Set([b.timezone, ...TIMEZONES])].map((z) => (
                <option key={z} value={z}>
                  {z.replace(/_/g, " ")}
                </option>
              ))}
            </select>
          </label>
          <label className={label}>
            Spelling
            <select value={b.spelling} disabled={ro} onChange={(e) => set({ spelling: e.target.value === "UK" ? "UK" : "US" })} className={field}>
              <option value="UK">UK</option>
              <option value="US">US</option>
            </select>
          </label>
        </div>
      </Section>

      <Section title="What the AI books" text="The first step, such as a call, consultation, quote visit or trial. The AI books this; it doesn't sell the service itself.">
        <div className="grid gap-4 sm:grid-cols-3">
          <label className={label}>
            Called
            <input {...t("consultName")} maxLength={80} placeholder="For example: strategy call" className={field} />
          </label>
          <label className={label}>
            How long
            <input {...t("consultLength")} maxLength={40} placeholder="For example: 30 minutes" className={field} />
          </label>
          <label className={label}>
            Price
            <input {...t("consultPrice")} maxLength={120} placeholder="For example: free, no obligation" className={field} />
          </label>
        </div>
        <div className="flex flex-col gap-2">
          <span className={label}>How it gets them booked</span>
          <div className="inline-flex w-fit flex-wrap rounded-lg border border-line bg-surface p-0.5" role="radiogroup">
            {(
              [
                ["times", "Offers 2 times"],
                ["link", "Sends the link"],
                ["both", "Both"],
              ] as const
            ).map(([v, l]) => (
              <button key={v} type="button" role="radio" aria-checked={b.bookingMode === v} disabled={ro} onClick={() => set({ bookingMode: v })} className={`rounded-md px-3 py-1.5 text-[12.5px] font-medium ${b.bookingMode === v ? "bg-white text-navy shadow-sm" : "text-muted hover:text-navy"}`}>
                {l}
              </button>
            ))}
          </div>
          <span className={hint}>{b.bookingMode === "times" ? "It checks the calendar, offers two free times and books the one they pick." : b.bookingMode === "link" ? "It sends your booking link so they pick a time themselves." : "It offers two times, plus the link in case neither suits."}</span>
          {b.bookingMode !== "times" && (
            <label className={label}>
              Booking link
              <input {...t("bookingLink")} maxLength={500} placeholder="https://" className={field} />
              {!b.bookingLink && <span className="text-[12px] font-medium text-warn">Add the link, or the AI will offer times instead.</span>}
            </label>
          )}
        </div>
      </Section>

      <Section title="What you offer" text="One thing per line. Keep it short: the AI works best with plain facts.">
        <label className={label}>
          Services and prices
          <textarea {...t("services")} rows={5} className={area} />
        </label>
        <div className="grid gap-4 sm:grid-cols-2">
          <label className={label}>
            Offer right now (optional)
            <textarea {...t("offer")} rows={2} className={area} />
          </label>
          <label className={label}>
            Rules people should know (optional)
            <textarea {...t("policies")} rows={2} placeholder="For example: 24 hours' notice to move a call." className={area} />
          </label>
        </div>
        <label className={label}>
          How it should sound
          <input {...t("tone")} maxLength={300} placeholder="For example: friendly, short and direct, no hard selling" className={field} />
        </label>

        <button type="button" onClick={() => setMore((x) => !x)} className="inline-flex w-fit items-center gap-1.5 text-[13px] font-semibold text-brand">
          <Icon name={more ? "up" : "chevronDown"} size={14} /> {more ? "Fewer details" : "More details (optional)"}
        </button>
        {more && (
          <div className="grid gap-4 border-t border-line pt-4 sm:grid-cols-2">
            <label className={label}>
              Who they&apos;ll deal with
              <textarea {...t("whoTreats")} rows={2} placeholder="For example: calls are with the founder." className={area} />
            </label>
            <label className={label}>
              Payment options
              <textarea {...t("financing")} rows={2} placeholder="For example: monthly or paid in full." className={area} />
            </label>
            <label className={label}>
              Results and reviews (real ones only)
              <textarea {...t("proof")} rows={2} className={area} />
            </label>
            <label className={label}>
              Other questions people ask
              <textarea {...t("faqs")} rows={2} placeholder="For example: we work with businesses across the UK." className={area} />
            </label>
            <label className={label}>
              Offer for old leads coming back
              <textarea {...t("reactivationOffer")} rows={2} placeholder="Blank: uses the offer above" className={area} />
            </label>
            <div className="grid grid-cols-2 gap-3">
              <label className={label}>
                Phone
                <input {...t("phone")} maxLength={40} className={field} />
              </label>
              <label className={label}>
                Website
                <input {...t("website")} maxLength={200} className={field} />
              </label>
              <label className={label}>
                Deposit link
                <input {...t("depositLink")} maxLength={500} placeholder="https://" className={field} />
              </label>
              <label className={label}>
                Deposit amount
                <input {...t("depositAmount")} maxLength={40} placeholder="£30" className={field} />
              </label>
            </div>
          </div>
        )}
      </Section>

      {clinical && (
        <Section title="If someone reports a problem after a treatment" text="The AI stops, sends one fixed safe message and alerts your team as urgent. It never gives medical advice.">
          <div className="grid gap-4 sm:grid-cols-3">
            <label className={label}>
              On-call number
              <input {...t("urgentPhone")} maxLength={40} placeholder="Blank: uses the main phone" className={field} />
            </label>
            <label className={`${label} sm:col-span-2`}>
              What to tell them (optional)
              <textarea {...t("urgentAdvice")} maxLength={600} rows={2} placeholder="Blank: asks them to call you, and the emergency services for severe signs." className={area} />
            </label>
          </div>
        </Section>
      )}

      <Section title="Your words (optional)" text="Paste a few real replies so it copies your style, and add any rules it must always follow.">
        <button type="button" onClick={() => setAdvanced((x) => !x)} className="inline-flex w-fit items-center gap-1.5 text-[13px] font-semibold text-brand">
          <Icon name={advanced ? "up" : "chevronDown"} size={14} /> {advanced ? "Hide" : "Add example replies and rules"}
        </button>
        {advanced && (
          <div className="grid gap-4 sm:grid-cols-2">
            <label className={label}>
              Example replies
              <textarea {...t("scripts")} rows={6} maxLength={6000} placeholder={"Lead: How much does it cost?\nUs: It depends on what you need, so we cover it on a short call. Would Tuesday or Wednesday suit you?"} className={area} />
              <span className={hint}>It copies the tone and length, never word for word.</span>
            </label>
            <label className={label}>
              Rules to always follow
              <textarea {...t("instructions")} rows={6} maxLength={3000} placeholder={"Always ask what they do before offering times.\nNever offer Saturday calls."} className={area} />
              <span className={hint}>One rule per line. Try them in the Test chat.</span>
            </label>
          </div>
        )}
      </Section>
    </div>
  );
}

// ---------------------------------------------------------------- rules

/** Tags typed as "a, b, c". Kept as text while typing, so commas and spaces aren't eaten. */
function TagListInput({ value, onChange, disabled, placeholder }: { value: string[]; onChange: (v: string[]) => void; disabled?: boolean; placeholder?: string }) {
  const [text, setText] = useState(value.join(", "));
  return (
    <input
      value={text}
      disabled={disabled}
      placeholder={placeholder}
      maxLength={600}
      onChange={(e) => {
        setText(e.target.value);
        onChange([...new Set(e.target.value.split(",").map((t) => t.trim().toLowerCase()).filter(Boolean))].slice(0, 20));
      }}
      className={field}
    />
  );
}

function RulesTab({ r, set, ro, inGhl = true }: { r: SetterRules; set: (p: Partial<SetterRules>) => void; ro: boolean; inGhl?: boolean }) {
  const [days, setDays] = useState(r.followUpDays.join(", "));
  return (
    <div className="flex flex-col gap-4">
      <Section title="When it may message first" text="Follow-ups and reactivation wait for these hours. Replies to people who message in always go out straight away.">
        <label className="flex items-start gap-2 rounded-xl bg-chip px-3 py-2.5 text-[13.5px]">
          <input type="checkbox" checked={r.instantFirstMessage} disabled={ro} onChange={(e) => set({ instantFirstMessage: e.target.checked })} className="mt-0.5 h-4 w-4 accent-[var(--color-brand)]" />
          <span>
            <span className="font-semibold">Message new leads straight away, any time (recommended)</span>
            <span className="block text-[12px] text-muted">Speed to lead: someone who fills in a form at 10pm hears back in a minute, not tomorrow morning. Untick to make new leads wait for the hours below too.</span>
          </span>
        </label>
        <div className="grid gap-4 sm:grid-cols-2">
          <label className={label}>
            From
            <TimeSelect value={r.start} disabled={ro} onChange={(v) => set({ start: v })} className={field} />
          </label>
          <label className={label}>
            Until
            <TimeSelect value={r.end} disabled={ro} onChange={(v) => set({ end: v })} className={field} />
          </label>
        </div>
        <div className="flex flex-wrap gap-1.5" role="group" aria-label="Days">
          {DAY_NAMES.map((d, i) => {
            const on = r.days.includes(i);
            return (
              <button
                key={d}
                type="button"
                disabled={ro}
                aria-pressed={on}
                onClick={() => set({ days: on ? r.days.filter((x) => x !== i) : [...r.days, i].sort() })}
                className={`min-h-9 min-w-12 rounded-xl px-3 text-[13px] font-semibold ring-1 ${on ? "bg-navy text-white ring-navy" : "bg-white text-muted ring-line"}`}
              >
                {d}
              </button>
            );
          })}
        </div>
      </Section>
      <Section title="Follow-up when they go quiet" text="From the setter SOP: every few days, a different style each time, value first. It stops the moment they reply, book or say no.">
        <label className={label}>
          Days after the last message
          <input
            value={days}
            disabled={ro}
            onChange={(e) => {
              setDays(e.target.value);
              set({ followUpDays: e.target.value.split(/[\s,]+/).map(Number).filter((n) => Number.isInteger(n) && n > 0 && n <= 60) });
            }}
            className={field}
          />
          <span className={hint}>
            {r.followUpDays.length} follow-ups: value text, proof, straight talk, &quot;we&apos;re all busy&quot;, value text, then a last friendly check-in.
          </span>
        </label>
        {inGhl && <label className="flex items-start gap-2 text-[13.5px]">
          <input type="checkbox" checked={r.teamTasks} disabled={ro} onChange={(e) => set({ teamTasks: e.target.checked })} className="mt-0.5 h-4 w-4 accent-[var(--color-brand)]" />
          <span>
            Create tasks in GHL for what a person does
            <span className="block text-[12px] text-muted">Call twice when a lead comes in, Instagram DM on day 1, selfie video on day 3, &quot;we&apos;re all busy&quot; video on day 8.</span>
          </span>
        </label>}
      </Section>
      <Section title="Team alerts" text={inGhl ? "Tell the team when a person needs to step in. For WhatsApp group alerts, make a GHL workflow with an Inbound Webhook trigger that sends a WhatsApp or SMS, and paste its address here." : "Tell the team when a person needs to step in. Hand-overs also add a task on the contact and a message in the Leads chat."}>
        <label className={label}>
          Alert the team about
          <select value={r.alertOn} disabled={ro} onChange={(e) => set({ alertOn: e.target.value as SetterRules["alertOn"] })} className={field}>
            <option value="handoffs">Handoffs and no-shows (recommended)</option>
            <option value="urgent">Urgent only (complaints and anything risky)</option>
            <option value="all">Everything, including every booking</option>
            <option value="off">Nothing</option>
          </select>
        </label>
        <div className={`grid gap-4 ${inGhl ? "sm:grid-cols-2" : ""}`}>
          {inGhl && <label className={label}>
            Alert webhook (optional)
            <input value={r.alertWebhook} disabled={ro} onChange={(e) => set({ alertWebhook: e.target.value.trim() })} placeholder="https://services.leadconnectorhq.com/hooks/…" maxLength={500} className={field} />
            <span className={hint}>Gets the contact, reason, priority and a link to them in GHL.</span>
          </label>}
          <label className={label}>
            Alert email (optional)
            <input value={r.alertEmail} disabled={ro} onChange={(e) => set({ alertEmail: e.target.value })} placeholder="team@yourbusiness.co.uk" maxLength={300} className={field} />
            <span className={hint}>Up to 5, separated by commas.</span>
          </label>
        </div>
        <div className="grid gap-4 sm:grid-cols-[1fr_220px]">
          <label className={label}>
            Alert words (what customers say)
            <TagListInput value={r.alertKeywords} onChange={(v) => set({ alertKeywords: v })} disabled={ro} placeholder="refund, manager, complaint, cancel, lawyer" />
            <span className={hint}>If a lead&apos;s message has any of these words or phrases, the team is told straight away. Separate with commas.</span>
          </label>
          <label className={label}>
            When someone says one
            <select value={r.keywordAction} disabled={ro} onChange={(e) => set({ keywordAction: e.target.value === "handoff" ? "handoff" : "alert" })} className={field}>
              <option value="alert">Alert the team, AI carries on</option>
              <option value="handoff">Hand to the team, AI stops</option>
            </select>
          </label>
        </div>
      </Section>
      {inGhl && <>
      <Section title="When the AI joins" text="Which conversations the AI takes part in. Your 3 GHL workflows decide what it hears about; these decide what it does with it.">
        <label className="flex items-start gap-2 text-[13.5px]">
          <input type="checkbox" checked={r.joinNewLeads} disabled={ro} onChange={(e) => set({ joinNewLeads: e.target.checked })} className="mt-0.5 h-4 w-4 accent-[var(--color-brand)]" />
          <span>
            Message new leads first
            <span className="block text-[12px] text-muted">When the &quot;new lead&quot; workflow fires, the AI sends the first message within your hours.</span>
          </span>
        </label>
        <label className={label}>
          Who it answers when they message in
          <select value={r.joinReplies} disabled={ro} onChange={(e) => set({ joinReplies: e.target.value === "own" ? "own" : "all" })} className={field}>
            <option value="all">Anyone who messages the business</option>
            <option value="own">Only people the AI has already messaged</option>
          </select>
        </label>
        <div className="grid gap-4 sm:grid-cols-2">
          <label className={label}>
            Only contacts with these tags (optional)
            <TagListInput value={r.onlyTags} disabled={ro} onChange={(v) => set({ onlyTags: v })} placeholder="new lead, facebook" />
            <span className={hint}>Leave empty for everyone. Separate tags with commas.</span>
          </label>
          <label className={label}>
            Never contacts with these tags
            <TagListInput value={r.skipTags} disabled={ro} onChange={(v) => set({ skipTags: v })} placeholder="customer, do not contact" />
            <span className={hint}>For example existing customers, or people your team is handling.</span>
          </label>
        </div>
        <label className={label}>
          If a team member replies, the AI steps back
          <select value={String(r.teamPauseHours)} disabled={ro} onChange={(e) => set({ teamPauseHours: Number(e.target.value) })} className={field}>
            <option value="0">Until someone hands the lead back</option>
            <option value="4">For 4 hours</option>
            <option value="24">For 1 day</option>
            <option value="72">For 3 days</option>
            <option value="168">For a week</option>
          </select>
          <span className={hint}>After that, if the lead messages again and nobody from the team has replied, the AI answers.</span>
        </label>
      </Section>
      <Section title="Contacts">
        <label className="flex items-start gap-2 text-[13.5px]">
          <input type="checkbox" checked={r.syncContacts} disabled={ro} onChange={(e) => set({ syncContacts: e.target.checked })} className="mt-0.5 h-4 w-4 accent-[var(--color-brand)]" />
          <span>
            Copy each new GHL lead into Scalency&apos;s contacts
            <span className="block text-[12px] text-muted">One way only. Copied contacts aren&apos;t messaged by Scalency and don&apos;t start Scalency workflows.</span>
          </span>
        </label>
      </Section>
      </>}
      <Section title="Booking and replies">
        <div className="grid gap-4 sm:grid-cols-2">
          <label className={label}>
            Minimum notice (hours)
            <input type="number" min={0} max={72} value={r.minNoticeHours} disabled={ro} onChange={(e) => set({ minNoticeHours: Number(e.target.value) })} className={field} />
          </label>
          <label className={label}>
            Wait before replying (seconds)
            <input type="number" min={10} max={60} value={r.replyDelaySeconds} disabled={ro} onChange={(e) => set({ replyDelaySeconds: Number(e.target.value) })} className={field} />
            <span className={hint}>So several texts in a row get one answer, and it doesn&apos;t feel instant and robotic.</span>
          </label>
        </div>
      </Section>
    </div>
  );
}

// ---------------------------------------------------------------- GHL

const SCOPES = [
  "View and edit contacts (contacts.readonly, contacts.write)",
  "View and edit conversations (conversations.readonly, conversations.write)",
  "View and send messages (conversations/message.readonly, conversations/message.write)",
  "View calendars (calendars.readonly)",
  "View and edit calendar events (calendars/events.readonly, calendars/events.write)",
  "View and edit opportunities (opportunities.readonly, opportunities.write)",
  "View locations (locations.readonly)",
];

function CopyBox({ text }: { text: string }) {
  const [done, setDone] = useState(false);
  return (
    <div className="flex items-center gap-1 rounded-xl bg-surface py-1 pl-3 pr-1">
      <code className="min-w-0 flex-1 truncate font-mono text-[12px] text-navy">{text}</code>
      <button
        type="button"
        onClick={async () => {
          try {
            await navigator.clipboard.writeText(text);
          } catch {
            window.prompt("Copy this:", text);
          }
          setDone(true);
          setTimeout(() => setDone(false), 1500);
        }}
        className="inline-flex h-8 flex-none items-center gap-1 rounded-lg px-2.5 text-[12px] font-semibold text-brand hover:bg-white"
      >
        <Icon name={done ? "check" : "copy"} size={13} /> {done ? "Copied" : "Copy"}
      </button>
    </div>
  );
}

/** Where the setter works: inside Scalency (no GHL needed) or in a GHL sub-account. */
function WhereTab({ setter, ro, pages }: { setter: Setter; ro: boolean; pages: BookingPage[] }) {
  const router = useRouter();
  const [engine, setEngine] = useState(setter.engine);
  const [cal, setCal] = useState(setter.calendarId);
  const [pending, start] = useTransition();
  const changed = engine !== setter.engine || (engine === "scalency" && cal !== setter.calendarId);
  const save = () =>
    start(async () => {
      const res = await saveSetterEngine(setter.id, { engine, calendarId: cal });
      notify(res.error ?? res.ok ?? "Saved", res.error ? "bad" : "ok");
      if (!res.error) router.refresh();
    });
  const choice = (k: "scalency" | "ghl", title: string, text: string) => (
    <button
      type="button"
      disabled={ro}
      onClick={() => setEngine(k)}
      className={`flex flex-1 flex-col gap-1 rounded-xl p-4 text-left ring-1 transition-colors ${engine === k ? "bg-[var(--color-brand)]/5 ring-2 ring-[var(--color-brand)]" : "bg-white ring-line hover:ring-[var(--color-brand)]/40"}`}
    >
      <span className="text-[14px] font-semibold text-navy">{title}</span>
      <span className="text-[12.5px] text-muted">{text}</span>
    </button>
  );
  return (
    <div className="flex flex-col gap-4">
      <Section title="Booking" text="The AI works inside Scalency: your contacts, inbox, phone and calendar. Emails go from your own mailbox or domain (Settings, Email sending).">
        {setter.engine === "ghl" && (
          <div className="flex flex-col gap-3 sm:flex-row">
            {choice("scalency", "Inside Scalency", "Move this AI setter to Scalency's own contacts, inbox and calendar.")}
            {choice("ghl", "Keep it in GoHighLevel", "This setter was set up in a GHL sub-account before Scalency had its own calendar and inbox.")}
          </div>
        )}
        {engine === "scalency" && (
          <>
            <label className={label}>
              Booking page the AI books into
              <select value={cal} disabled={ro} onChange={(e) => setCal(e.target.value)} className={field}>
                <option value="">Choose a booking page</option>
                {pages.map((p) => (
                  <option key={p.id} value={p.id}>
                    {p.name}
                    {p.active ? "" : " (not taking bookings)"}
                  </option>
                ))}
              </select>
              <span className={hint}>The AI only offers this page&apos;s open times. Use a page with no required extra questions, so the AI can book on the lead&apos;s behalf.</span>
            </label>
            {!pages.length && <p className="rounded-xl bg-warn-bg px-3 py-2 text-[12.5px] text-warn">You don&apos;t have a booking page yet. Make one under Calendar, Booking pages, then come back.</p>}
          </>
        )}
        {!ro && (
          <div>
            <button type="button" disabled={pending || !changed || (engine === "scalency" && !cal)} onClick={save} className="btn-primary inline-flex min-h-10 items-center gap-1.5 rounded-xl px-4 text-[13px] font-semibold disabled:opacity-50">
              <Icon name="check" size={14} /> {pending ? "Saving…" : "Save"}
            </button>
          </div>
        )}
      </Section>
      {engine === "scalency" && setter.engine === "scalency" && (
        <Section title="How leads reach the AI" text="Any contact tagged AI setter gets a first message, then replies and follow-ups, until they book or say no.">
          <ol className="list-decimal space-y-1.5 pl-5 text-[13px] text-navy">
            <li>
              Open the workflow that runs after your form, and in the branch for people who <strong>didn&apos;t book</strong>, add an <strong>Add tag</strong> step with the tag <strong>AI setter</strong>.
            </li>
            <li>You can also tag a contact by hand from their contact page.</li>
            <li>The AI texts if they gave a phone number, otherwise it emails. Their replies land in the Scalency inbox and the AI answers within about a minute.</li>
            <li>When they book, the AI stops and your booking workflows (confirmations, reminders) take over. Removing the tag stops the AI.</li>
            <li>If it needs a person, it adds a task on the contact and posts in the team&apos;s Leads chat.</li>
          </ol>
          <p className="text-[12.5px] text-muted">The AI sends messages during the hours set in Hours and alerts. Keep it in Test mode until you&apos;ve tried it on yourself.</p>
        </Section>
      )}
      {engine === "scalency" && setter.engine === "scalency" && <VoiceSetup setterId={setter.id} />}
      {engine === "ghl" && <GhlTab setter={setter} ro={ro} />}
    </div>
  );
}

/** AI phone calls for a setter that works inside Scalency: the Retell (or Vapi) steps and the call-report address. */
function VoiceSetup({ setterId }: { setterId: string }) {
  const [hook, setHook] = useState("");
  const [pending, start] = useTransition();
  const show = () =>
    start(async () => {
      const res = await callSetter({ action: "webhooks", agent_id: setterId });
      if ("error" in res && res.error) return void notify(String(res.error), "bad");
      setHook(String((res as Record<string, string>).voice ?? ""));
    });
  return (
    <Section title="AI phone calls (optional)" text="The AI can phone new leads within a minute, and call people who don't reply as a step in the Journey. It uses Retell (or Vapi) for the voice.">
      <ol className="list-decimal space-y-1.5 pl-5 text-[13px] text-navy">
        <li>In Retell, create an agent and a phone number (or import your Twilio number).</li>
        <li>
          In Supabase (Edge Functions, Secrets) add <strong>RETELL_API_KEY</strong>, <strong>RETELL_AGENT_ID</strong> and <strong>RETELL_FROM_NUMBER</strong>.
        </li>
        <li>In Retell&apos;s agent settings, set the webhook URL to the address below, so each call&apos;s summary lands on the contact.</li>
        <li>
          In <strong>Voice AI</strong>, choose Retell and switch on &ldquo;call new leads&rdquo;. In <strong>Journey</strong>, add an <strong>AI call</strong> step where you want one.
        </li>
      </ol>
      {hook ? (
        <CopyBox text={hook} />
      ) : (
        <div>
          <button type="button" disabled={pending} onClick={show} className="btn-ghost inline-flex min-h-9 items-center gap-1.5 rounded-lg px-3 text-[13px] font-medium">
            <Icon name="eye" size={14} /> Show the call report address
          </button>
        </div>
      )}
    </Section>
  );
}

function GhlTab({ setter, ro }: { setter: Setter; ro: boolean }) {
  const router = useRouter();
  const g = setter.ghl;
  const [location, setLocation] = useState(g.locationId);
  const [token, setToken] = useState("");
  const [opts, setOpts] = useState<Options | null>(null);
  const [cal, setCal] = useState(g.calendarId);
  const [pipe, setPipe] = useState(g.pipelineId);
  const [stages, setStages] = useState<Record<string, string>>(g.stages);
  const [hooks, setHooks] = useState<Record<string, string> | null>(null);
  const [pending, start] = useTransition();
  const connected = Boolean(g.checkedAt && !g.error);

  const connect = (withToken: boolean) =>
    start(async () => {
      const res = await callSetter({ action: "connect", agent_id: setter.id, location_id: location.trim(), ...(withToken ? { token: token.trim() } : {}) });
      if ("error" in res && res.error) return void notify(String(res.error), "bad");
      setToken("");
      setOpts({ calendars: (res.calendars as Options["calendars"]) ?? [], pipelines: (res.pipelines as Options["pipelines"]) ?? [] });
      notify(`Connected to ${(res.location as { name?: string })?.name || "GHL"}`, "ok");
      router.refresh();
    });
  useEffect(() => {
    // Load the calendar and pipeline lists once, if it's already connected.
    if (connected && !opts && !ro) connect(false);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  const pipeline = opts?.pipelines.find((p) => p.id === pipe);
  const saveChoices = () =>
    start(async () => {
      const res = await saveGhlChoices(setter.id, { calendarId: cal, calendarName: opts?.calendars.find((c) => c.id === cal)?.name ?? g.calendarName, pipelineId: pipe, stages });
      notify(res.error ?? "Saved", res.error ? "bad" : "ok");
    });
  const showHooks = () =>
    start(async () => {
      const res = await callSetter({ action: "webhooks", agent_id: setter.id });
      if ("error" in res && res.error) return void notify(String(res.error), "bad");
      setHooks(res as Record<string, string>);
    });
  const renewHooks = () =>
    void ask({
      title: "Make new webhook addresses?",
      text: "The current addresses stop working straight away. Until you paste the new ones into your 3 GHL workflows, the AI won't hear about new leads, replies or bookings.",
      confirm: "Make new addresses",
    }).then(
      (ok) =>
        ok &&
        start(async () => {
          const r = await newWebhookAddresses(setter.id);
          if (r.error) return void notify(r.error, "bad");
          const res = await callSetter({ action: "webhooks", agent_id: setter.id });
          if (!("error" in res && res.error)) setHooks(res as Record<string, string>);
          notify(r.ok ?? "Done", "ok");
        }),
    );

  return (
    <div className="flex flex-col gap-4">
      <Section title="1. Connect the GHL sub-account" text="The AI uses this sub-account's calendar, phone number and inbox.">
        <ol className="list-decimal space-y-1 pl-5 text-[13px] text-navy">
          <li>
            In the sub-account, open <strong>Settings</strong>, then <strong>Private Integrations</strong>, then <strong>Create new integration</strong>. Name it &quot;Scalency AI setter&quot;.
          </li>
          <li>Tick these permissions, then create it and copy the key (it starts with pit-):</li>
        </ol>
        <ul className="grid gap-1 pl-5 text-[12.5px] text-muted sm:grid-cols-2">
          {SCOPES.map((s) => (
            <li key={s} className="flex items-start gap-1.5">
              <Icon name="check" size={13} /> {s}
            </li>
          ))}
        </ul>
        <div className="grid gap-4 sm:grid-cols-2">
          <label className={label}>
            Location ID
            <input value={location} disabled={ro} onChange={(e) => setLocation(e.target.value)} placeholder="From Settings, Business Profile" className={`${field} font-mono`} />
            <span className={hint}>Also in the address bar: app.gohighlevel.com/v2/location/<strong>this part</strong>/...</span>
          </label>
          <label className={label}>
            Private Integration key
            <input
              type="password"
              autoComplete="off"
              value={token}
              disabled={ro}
              onChange={(e) => setToken(e.target.value)}
              placeholder={connected ? "Saved. Paste a new one to replace it" : "pit-..."}
              className={`${field} font-mono`}
            />
            <span className={hint}>Stored encrypted. Nobody can read it back, including you.</span>
          </label>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          {!ro && (
            <button type="button" disabled={pending || !location.trim() || (!token.trim() && !connected)} onClick={() => connect(Boolean(token.trim()))} className="btn-primary inline-flex min-h-10 items-center gap-1.5 rounded-xl px-4 text-[13px] font-semibold disabled:opacity-50">
              <Icon name="link" size={14} /> {pending ? "Checking…" : connected && !token ? "Check again" : "Connect"}
            </button>
          )}
          {connected ? <Pill tone="green">Connected{g.locationName ? `: ${g.locationName}` : ""}</Pill> : g.error ? <Pill tone="red">Not connected</Pill> : <Pill tone="neutral">Not connected yet</Pill>}
        </div>
        {g.error && <p className="rounded-xl bg-bad-bg px-3 py-2 text-[12.5px] text-bad">{g.error}</p>}
      </Section>

      <Section title="2. Calendar and pipeline" text="The calendar the AI books into, and where it moves the deal.">
        {!opts ? (
          <p className="text-[13px] text-muted">{connected ? "Loading your calendars and pipelines…" : "Connect first to choose these."}</p>
        ) : (
          <>
            <label className={label}>
              Calendar to book into
              <select value={cal} disabled={ro} onChange={(e) => setCal(e.target.value)} className={field}>
                <option value="">Choose a calendar</option>
                {opts.calendars.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.name}
                  </option>
                ))}
              </select>
              <span className={hint}>The AI only offers this calendar&apos;s free times, so set its availability, length and notice in GHL.</span>
            </label>
            <label className={label}>
              Pipeline (optional)
              <select value={pipe} disabled={ro} onChange={(e) => setPipe(e.target.value)} className={field}>
                <option value="">Don&apos;t move deals</option>
                {opts.pipelines.map((p) => (
                  <option key={p.id} value={p.id}>
                    {p.name}
                  </option>
                ))}
              </select>
            </label>
            {pipeline && (
              <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
                {STAGE_KEYS.map(({ key: k, label: l, hint: h }) => (
                  <label key={k} className={label}>
                    <span>
                      {l} <span className={hint}>· {h}</span>
                    </span>
                    <select value={stages[k] ?? ""} disabled={ro} onChange={(e) => setStages({ ...stages, [k]: e.target.value })} className={field}>
                      <option value="">Don&apos;t move</option>
                      {pipeline.stages.map((s) => (
                        <option key={s.id} value={s.id}>
                          {s.name}
                        </option>
                      ))}
                    </select>
                  </label>
                ))}
              </div>
            )}
            {!ro && (
              <div>
                <button type="button" disabled={pending || !cal} onClick={saveChoices} className="btn-primary inline-flex min-h-10 items-center gap-1.5 rounded-xl px-4 text-[13px] font-semibold disabled:opacity-50">
                  <Icon name="check" size={14} /> Save calendar and pipeline
                </button>
              </div>
            )}
          </>
        )}
      </Section>

      <Section title="3. Three small GHL workflows" text="They tell the AI when something happens. Each is a trigger and one Webhook action (POST) with the address below.">
        {!hooks ? (
          <div>
            <button type="button" disabled={pending} onClick={showHooks} className="btn-ghost inline-flex min-h-10 items-center gap-1.5 rounded-xl px-4 text-[13px] font-semibold">
              <Icon name="eye" size={14} /> Show the webhook addresses
            </button>
            <p className={`${hint} mt-2`}>Keep them private: anyone with an address could trigger the AI for a contact in this sub-account.</p>
          </div>
        ) : (
          <div className="flex flex-col gap-4">
            {(
              [
                ["new_lead", "AI setter: new lead", "Trigger: Facebook Lead Form Submitted (or Form Submitted, or Contact Created). The AI sends the first text within a minute, or when you open."],
                ["inbound", "AI setter: lead replied", "Trigger: Customer Replied (all channels). The AI answers."],
                ["booked", "AI setter: booked", "Trigger: Customer Booked Appointment. Stops follow-ups if they booked another way."],
                ["behaviour", "AI setter: behaviour (optional)", "Trigger: Trigger Link Clicked, Email Opened or a page visit. Webhook custom data: action = what they did, for example looked at lip filler prices. The AI sends a timely, helpful message. Turn it on in Show-up and consent."],
                ["voice", "AI setter: voice calls (for Vapi or Retell)", "Not a GHL workflow: paste this as the Server URL in Vapi (assistant, Advanced) or the webhook URL in Retell (agent settings). Call summaries and transcripts then appear on the conversation and in GHL."],
                ["missed_call", "AI setter: missed call (optional)", "Trigger: Call Status, with status No Answer, Busy or Voicemail (inbound calls). Texts back anyone whose call wasn't answered. Turn it on in Reviews and rebooking."],
                ["appointment", "AI setter: appointment status (optional)", "Trigger: Appointment Status (Showed, No Show, Cancelled). Webhook: add Custom Data status = {{appointment.status}}. Gives you show and no-show rates on Results, alerts you to no-shows, and starts review requests and rebooking. Optional extra custom data: value = the treatment price, treatment = the treatment name."],
              ] as const
            ).map(([k, title, how]) => (
              <div key={k} className="flex flex-col gap-1.5">
                <div className="text-[13.5px] font-semibold">{title}</div>
                <p className="text-[12.5px] text-muted">{how}</p>
                <CopyBox text={hooks[k] ?? ""} />
              </div>
            ))}
            {!ro && (
              <div className="border-t border-line pt-3">
                <button type="button" disabled={pending} onClick={renewHooks} className="btn-ghost inline-flex min-h-10 items-center gap-1.5 rounded-xl px-4 text-[13px] font-semibold">
                  <Icon name="refresh" size={14} /> New addresses
                </button>
                <p className={`${hint} mt-2`}>Use this if an address has been shared by mistake. The old ones stop working.</p>
              </div>
            )}
          </div>
        )}
      </Section>

      <Section title="4. Try it on yourself">
        <ol className="list-decimal space-y-1 pl-5 text-[13px] text-navy">
          <li>
            Switch the AI setter to <strong>Test mode</strong> (top right).
          </li>
          <li>
            In GHL, add the tag <strong>ai-test</strong> to a contact with your own phone number.
          </li>
          <li>Submit the lead form as yourself, or text the sub-account&apos;s number. The AI replies within a minute.</li>
          <li>
            When you&apos;re happy, switch to <strong>Live</strong>.
          </li>
        </ol>
      </Section>
      <GhlContactsImport setterId={setter.id} connected={connected} ro={ro} />
    </div>
  );
}

/** Copies every contact in the GHL sub-account into Scalency, 500 at a time, without duplicates. */
function GhlContactsImport({ setterId, connected, ro }: { setterId: string; connected: boolean; ro: boolean }) {
  const [busy, setBusy] = useState(false);
  const [progress, setProgress] = useState<{ added: number; linked: number; seen: number; total: number | null } | null>(null);
  const run = async () => {
    const ok = await ask({
      title: "Copy all GHL contacts into Scalency?",
      text: "Names, emails, phone numbers and tags are copied. Anyone already in Scalency with the same email or phone is linked, not duplicated, and nothing they have is overwritten. Copied contacts aren't emailed or texted by Scalency and don't start Scalency workflows: GHL stays in charge of them.",
      confirm: "Copy contacts",
      danger: false,
    });
    if (!ok) return;
    setBusy(true);
    const sum = { added: 0, linked: 0, seen: 0, total: null as number | null };
    let after: unknown = null;
    let page = 1;
    try {
      for (let round = 0; round < 60; round++) {
        const res = await callSetter({ action: "import_contacts", agent_id: setterId, after, page });
        if ("error" in res && res.error) {
          notify(String(res.error), "bad");
          break;
        }
        sum.added += Number(res.added) || 0;
        sum.linked += Number(res.linked) || 0;
        sum.seen += Number(res.seen) || 0;
        sum.total = (res.total as number | null) ?? sum.total;
        setProgress({ ...sum });
        if (res.done) {
          notify(`Done: ${sum.added} added, ${sum.linked} already in Scalency and linked.`, "ok");
          break;
        }
        after = res.after;
        page = (Number(res.page) || page) + 1;
      }
    } finally {
      setBusy(false);
    }
  };
  return (
    <Section title="GHL contacts in Scalency" text="Keeps a copy of the sub-account's contacts in Scalency, so the business can move over to Scalency later with everything in place. It only copies from GHL into Scalency, never back.">
      <ul className="list-disc pl-5 text-[13px] text-muted">
        <li>New leads that reach the AI setter are copied in automatically (switch this off in Hours and follow-up).</li>
        <li>Use the button once to bring in everyone already in GHL. You can run it again any time: it won&apos;t make duplicates.</li>
      </ul>
      <div className="flex flex-wrap items-center gap-3">
        <button
          type="button"
          disabled={ro || !connected || busy}
          onClick={() => void run()}
          className="btn-primary inline-flex min-h-10 items-center gap-1.5 rounded-xl px-4 text-[13px] font-semibold disabled:opacity-50"
        >
          <Icon name="users" size={14} /> {busy ? "Copying…" : "Copy all GHL contacts into Scalency"}
        </button>
        {!connected && <span className={hint}>Connect GHL first.</span>}
        {progress && (
          <span className="text-[13px] text-muted" aria-live="polite">
            {progress.seen}
            {progress.total ? ` of ${progress.total}` : ""} checked · {progress.added} added · {progress.linked} linked
          </span>
        )}
      </div>
    </Section>
  );
}

// ---------------------------------------------------------------- reactivation

/** Lead reactivation: message old GHL leads (by tag) to bring them back, spread out over the hours. */
function ReactivateTab({
  setterId,
  b,
  set,
  ro,
  connected,
  live,
  stats,
}: {
  setterId: string;
  b: SetterBusiness;
  set: (p: Partial<SetterBusiness>) => void;
  ro: boolean;
  connected: boolean;
  live: boolean;
  stats: { queued: number; messaged: number; replied: number; booked: number };
}) {
  const [tag, setTag] = useState("");
  const [perHour, setPerHour] = useState(20);
  const [busy, setBusy] = useState(false);
  const [preview, setPreview] = useState<{ found: number; queued: number; skipped: { no_way_to_reach: number; already_in_a_conversation: number } } | null>(null);
  const run = async (action: "reactivate_preview" | "reactivate_start" | "reactivate_stop") => {
    setBusy(true);
    try {
      const res = await callSetter({ action, agent_id: setterId, tag, per_hour: perHour });
      if ("error" in res && res.error) return void notify(String(res.error), "bad");
      if (action === "reactivate_stop") return void notify(`Stopped. ${Number(res.stopped) || 0} leads won't be messaged.`, "ok");
      setPreview(res as never);
      if (action === "reactivate_start") notify(res.started ? `Started: ${res.queued} leads, about ${perHour} an hour within your hours.` : "Nobody to message with that tag.", res.started ? "ok" : "bad");
    } finally {
      setBusy(false);
    }
  };
  const start = () =>
    void ask({
      title: `Message ${preview?.queued ?? "these"} old leads?`,
      text: `Each gets one friendly message from ${b.assistantName || "the AI"}, then up to 2 follow-ups if they don't reply. About ${perHour} go out an hour, only within your hours. Anyone who replies gets answered and booked like a new lead. You can stop it any time.`,
      confirm: "Start reactivation",
      danger: false,
    }).then((ok) => ok && run("reactivate_start"));

  return (
    <div className="flex flex-col gap-4">
      <p className="rounded-xl bg-chip px-4 py-3 text-[13px] text-brand">
        Bring back leads who asked about the business but never booked. Tag them in GHL (for example <strong>reactivate-nov</strong>), then start here. Leads booked, stopped, with the team or messaged in the last 14 days are left alone.
      </p>
      <Section title="The offer" text="Give old leads a reason to come back now.">
        <label className={label}>
          Offer for old leads (optional)
          <textarea value={b.reactivationOffer} disabled={ro} onChange={(e) => set({ reactivationOffer: e.target.value })} rows={2} placeholder="20% off your first treatment if you book this month" className={area} />
          <span className={hint}>Blank: it uses the current offer. Click Save at the top after changing it.</span>
        </label>
      </Section>
      <Section title="Who to message">
        <div className="grid gap-4 sm:grid-cols-2">
          <label className={label}>
            GHL tag
            <input
              value={tag}
              disabled={ro}
              onChange={(e) => {
                setTag(e.target.value);
                setPreview(null);
              }}
              placeholder="reactivate-nov"
              maxLength={60}
              className={field}
            />
          </label>
          <label className={label}>
            How many an hour
            <select value={perHour} disabled={ro} onChange={(e) => setPerHour(Number(e.target.value))} className={field}>
              {[10, 20, 30, 50].map((n) => (
                <option key={n} value={n}>
                  {n} an hour
                </option>
              ))}
            </select>
            <span className={hint}>Slower is safer for your number and easier for the team to keep up with replies.</span>
          </label>
        </div>
        {!connected && <p className="text-[12.5px] font-medium text-warn">Connect GHL first.</p>}
        {!live && <p className="text-[12.5px] font-medium text-warn">Switch the AI setter to Test mode or Live first. In Test mode only contacts tagged ai-test are messaged.</p>}
        <div className="flex flex-wrap items-center gap-2">
          <button type="button" disabled={ro || busy || !tag.trim() || !connected} onClick={() => void run("reactivate_preview")} className="btn-ghost inline-flex min-h-10 items-center gap-1.5 rounded-xl px-4 text-[13px] font-semibold disabled:opacity-50">
            <Icon name="search" size={14} /> {busy && !preview ? "Checking…" : "Check who it would message"}
          </button>
          <button type="button" disabled={ro || busy || !preview?.queued || !live} onClick={start} className="btn-primary inline-flex min-h-10 items-center gap-1.5 rounded-xl px-4 text-[13px] font-semibold disabled:opacity-50">
            <Icon name="send" size={14} /> Start reactivation
          </button>
        </div>
        {preview && (
          <p className="text-[13px] text-muted" aria-live="polite">
            <strong className="text-navy">{preview.queued}</strong> to message out of {preview.found} with that tag
            {preview.skipped.already_in_a_conversation ? ` · ${preview.skipped.already_in_a_conversation} left alone (booked, with the team or recent)` : ""}
            {preview.skipped.no_way_to_reach ? ` · ${preview.skipped.no_way_to_reach} with no phone or email, or Do Not Disturb on` : ""}
          </p>
        )}
      </Section>
      <Section title="How it's going">
        <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
          {(
            [
              ["Waiting to send", stats.queued],
              ["Messaged", stats.messaged],
              ["Replied", stats.replied],
              ["Booked", stats.booked],
            ] as const
          ).map(([k, v]) => (
            <div key={k} className="rounded-xl bg-surface p-3">
              <div className="text-[22px] font-bold tracking-tight">{v}</div>
              <div className="text-[12px] text-muted">{k}</div>
            </div>
          ))}
        </div>
        {stats.queued > 0 && !ro && (
          <button
            type="button"
            disabled={busy}
            onClick={() => void ask({ title: "Stop reactivation?", text: `The ${stats.queued} leads still waiting won't be messaged. Conversations already started carry on.`, confirm: "Stop" }).then((ok) => ok && run("reactivate_stop"))}
            className="btn-ghost inline-flex min-h-9 items-center gap-1.5 self-start rounded-xl px-3 text-[13px] font-semibold text-bad"
          >
            <Icon name="x" size={13} /> Stop sending to the rest
          </button>
        )}
        <span className={hint}>Numbers update when you reload the page. Every conversation is in Conversations and the Inbox.</span>
      </Section>
    </div>
  );
}

// ---------------------------------------------------------------- test chat

type ChatTurn = { who: "lead" | "ai" | "event"; text: string; at: string };

function TestTab({ setterId, b, r }: { setterId: string; b: SetterBusiness; r: SetterRules }) {
  const [turns, setTurns] = useState<ChatTurn[]>([]);
  const [text, setText] = useState("");
  const [first, setFirst] = useState("Jess");
  const [form, setForm] = useState("");
  const [touch, setTouch] = useState(0);
  // What the AI has learnt about the lead so far, and whether this chat has a (pretend) booking to move or cancel.
  const [qual, setQual] = useState<Record<string, string | number | boolean | null> | null>(null);
  const [hasBooking, setHasBooking] = useState(false);
  const [pending, start] = useTransition();
  const end = useRef<HTMLDivElement>(null);
  const list = useRef<HTMLDivElement>(null);
  // On a laptop or desktop the test chat fills exactly the rest of the screen, so the page never
  // scrolls: only the chat does (like GHL's conversations).
  const box = useRef<HTMLDivElement>(null);
  const [fit, setFit] = useState<number | null>(null);
  useEffect(() => {
    const measure = () => {
      const el = box.current;
      if (!el || window.innerWidth < 1024) return setFit(null);
      const top = el.getBoundingClientRect().top + window.scrollY;
      const first = Math.max(460, window.innerHeight - top - 16);
      setFit(first);
      // Then take off whatever the page's own bottom spacing adds, so nothing scrolls.
      requestAnimationFrame(() => {
        const extra = document.documentElement.scrollHeight - window.innerHeight;
        if (extra > 0) setFit(Math.max(460, first - extra));
      });
    };
    measure();
    window.addEventListener("resize", measure);
    return () => window.removeEventListener("resize", measure);
  }, []);
  // Keep the newest message in view by scrolling the chat itself, never the page.
  useEffect(() => {
    const el = list.current;
    if (el) el.scrollTo({ top: el.scrollHeight, behavior: "smooth" });
  }, [turns, pending]);

  const ask = (mode: "opener" | "reply" | "followup", history: ChatTurn[]) =>
    start(async () => {
      const res = await callSetter({
        action: "test",
        agent_id: setterId,
        mode,
        touch,
        first_name: first,
        lead_details: form.trim() ? `Form answers: ${form}` : "",
        business: b,
        rules: r,
        turns: history.filter((t) => t.who !== "event").map((t) => ({ who: t.who, text: t.text, at: t.at })),
        has_booking: hasBooking,
      });
      if ("error" in res && res.error) return void notify(String(res.error), "bad");
      const now = new Date().toISOString();
      const add: ChatTurn[] = [];
      // The test chat books into a pretend calendar: say so, so nobody thinks it's real.
      for (const e of (res.events as string[]) ?? []) add.push({ who: "event", text: /^booked/i.test(e) ? `Test booking only (pretend calendar, nothing was booked): ${e.replace(/^booked:?\s*/i, "")}` : e, at: now });
      if (res.message) add.push({ who: "ai", text: String(res.message), at: now });
      else add.push({ who: "event", text: "Nothing sent.", at: now });
      setTurns([...history, ...add]);
      if (res.qualification) setQual((q) => ({ ...(q ?? {}), ...(res.qualification as Record<string, string | number | boolean | null>) }));
      if (res.booked || res.rescheduled) setHasBooking(true);
      if (res.cancelled) setHasBooking(false);
      if (mode === "followup") setTouch((x) => x + 1);
    });
  // Like the real thing, it pauses before answering (so several texts in a row get one reply),
  // then shows "typing". In the test chat the pause is 5 seconds; for real it's your reply wait.
  const waiting = useRef<{ timer: ReturnType<typeof setTimeout> | null; history: ChatTurn[] }>({ timer: null, history: [] });
  useEffect(() => () => {
    if (waiting.current.timer) clearTimeout(waiting.current.timer);
  }, []);
  const answerNow = () => {
    if (waiting.current.timer) clearTimeout(waiting.current.timer);
    waiting.current.timer = null;
    ask("reply", waiting.current.history);
  };
  const send = () => {
    const t = text.trim();
    if (!t || pending) return;
    const history = [...turns, { who: "lead" as const, text: t, at: new Date().toISOString() }];
    setTurns(history);
    setText("");
    waiting.current.history = history;
    if (waiting.current.timer) clearTimeout(waiting.current.timer);
    waiting.current.timer = setTimeout(answerNow, 5000);
  };

  return (
    // Fits the screen like GHL's conversations: the chat scrolls inside itself, not the page.
    <div ref={box} style={fit ? { height: fit } : undefined} className="grid gap-4 lg:grid-cols-[1fr_300px]">
      <section className="card flex h-[70dvh] min-h-0 flex-col overflow-hidden lg:h-full">
        <div className="flex items-center gap-2 border-b border-line px-4 py-3">
          <Icon name="mail" size={16} />
          <div className="min-w-0 flex-1">
            <div className="text-[14px] font-semibold">Test chat</div>
            <div className="text-[12px] text-muted">You&apos;re the lead. Bookings here go into a pretend calendar and nothing is sent. Unsaved changes are used too.</div>
          </div>
          <button
            type="button"
            onClick={() => {
              if (waiting.current.timer) clearTimeout(waiting.current.timer);
              waiting.current.timer = null;
              setTurns([]);
              setTouch(0);
              setQual(null);
              setHasBooking(false);
            }}
            className="btn-ghost inline-flex min-h-9 items-center gap-1.5 rounded-xl px-3 text-[12.5px] font-semibold"
          >
            <Icon name="refresh" size={13} /> Start again
          </button>
        </div>
        {qual && Object.values(qual).some((v) => v !== null && v !== "") && (
          <div className="flex flex-wrap items-center gap-1.5 border-b border-line bg-white px-4 py-2 text-[11.5px]">
            {typeof qual.score === "number" && (
              <span className={`rounded-full px-2 py-0.5 font-mono font-semibold ${qual.score >= 80 ? "bg-ok-bg text-ok" : qual.score >= 50 ? "bg-chip text-brand" : "bg-surface text-muted"}`}>score {qual.score}/100</span>
            )}
            {Object.entries(qual)
              .filter(([k, v]) => k !== "score" && v !== null && v !== "" && v !== false)
              .map(([k, v]) => (
                <span key={k} className="rounded-full bg-surface px-2 py-0.5 text-navy">
                  <span className="text-muted">{k.replace(/_/g, " ")}:</span> {v === true ? "yes" : String(v)}
                </span>
              ))}
          </div>
        )}
        <div ref={list} className="flex min-h-0 flex-1 flex-col gap-2.5 overflow-y-auto overscroll-contain bg-surface/60 p-4">
          {!turns.length && (
            <div className="m-auto max-w-sm text-center text-[13px] text-muted">
              Click <strong>New lead comes in</strong> to see the first text, then reply as the lead. Try price questions, &quot;does it hurt?&quot;, a medical question, &quot;are you a bot?&quot;, booking a time, or &quot;not interested&quot;.
            </div>
          )}
          {turns.map((t, i) =>
            t.who === "event" ? (
              <div key={i} className="self-center rounded-full bg-white px-3 py-1 text-[11.5px] font-semibold text-muted ring-1 ring-line">
                {t.text}
              </div>
            ) : (
              <div key={i} className={`max-w-[80%] whitespace-pre-wrap rounded-xl px-3.5 py-2.5 text-[14px] leading-relaxed ${t.who === "ai" ? "self-start bg-white text-navy ring-1 ring-line" : "self-end bg-brand text-white"}`}>
                {t.text}
              </div>
            ),
          )}
          {pending && <div className="self-start rounded-xl bg-white px-3.5 py-2.5 text-[13px] text-muted ring-1 ring-line">{b.assistantName || "The AI"} is typing…</div>}
          <div ref={end} />
        </div>
        <form
          className="flex gap-2 border-t border-line p-3"
          onSubmit={(e) => {
            e.preventDefault();
            send();
          }}
        >
          <input value={text} onChange={(e) => setText(e.target.value)} placeholder="Reply as the lead…" className="field h-11 min-w-0 flex-1 text-[14px]" disabled={pending} />
          <button type="submit" disabled={pending || !text.trim()} className="btn-primary inline-flex min-h-9 items-center gap-1.5 rounded-xl px-4 text-[13.5px] font-semibold disabled:opacity-50">
            <Icon name="send" size={14} /> Send
          </button>
        </form>
      </section>
      <aside className="flex min-h-0 flex-col gap-3 lg:overflow-y-auto">
        <div className="card flex flex-col gap-3 p-4">
          <div className="text-[13.5px] font-semibold">The lead</div>
          <label className={label}>
            First name
            <input value={first} onChange={(e) => setFirst(e.target.value)} maxLength={40} className={field} />
          </label>
          <label className={label}>
            Their form answers
            <textarea value={form} onChange={(e) => setForm(e.target.value)} rows={4} placeholder="For example: What do you need help with: more booked appointments. Monthly revenue: £20k. Owner: yes." className={area} />
          </label>
          <button type="button" disabled={pending} onClick={() => ask("opener", [])} className="btn-primary inline-flex min-h-10 items-center justify-center gap-1.5 rounded-xl px-4 text-[13px] font-semibold">
            <Icon name="zap" size={14} /> New lead comes in
          </button>
        </div>
        <div className="card flex flex-col gap-2 p-4">
          <div className="text-[13.5px] font-semibold">They go quiet</div>
          <p className="text-[12px] text-muted">See follow-up {touch + 1} of {r.followUpDays.length || 6}, as it would go out on day {r.followUpDays[touch] ?? "?"}.</p>
          <button type="button" disabled={pending || !turns.length || touch >= (r.followUpDays.length || 6)} onClick={() => ask("followup", turns)} className="btn-ghost inline-flex min-h-10 items-center justify-center gap-1.5 rounded-xl px-4 text-[13px] font-semibold disabled:opacity-50">
            <Icon name="clock" size={14} /> Send follow-up {touch + 1}
          </button>
        </div>
      </aside>
    </div>
  );
}

// ---------------------------------------------------------------- conversations

function ConversationsTab({ threads, ro, timezone }: { threads: ThreadView[]; ro: boolean; timezone: string }) {
  const [open, setOpen] = useState<string | null>(threads[0]?.id ?? null);
  const [pending, start] = useTransition();
  const fmt = useMemo(() => {
    const f = new Intl.DateTimeFormat("en-GB", { timeZone: timezone, weekday: "short", day: "numeric", month: "short", hour: "numeric", minute: "2-digit", hour12: true });
    return (iso: string) => f.format(new Date(iso));
  }, [timezone]);
  const counts = threads.reduce<Record<string, number>>((m, t) => ((m[t.state] = (m[t.state] ?? 0) + 1), m), {});
  const [state, setState] = useState<ThreadState | "all">("all");
  const [origin, setOrigin] = useState<string>("all");
  const [channel, setChannel] = useState<string>("all");
  const [q, setQ] = useState("");
  const [sort, setSort] = useState<"new" | "old" | "next">("new");
  const channels = useMemo(() => [...new Set(threads.map((t) => t.channel).filter(Boolean))].sort(), [threads]);
  const shown = useMemo(() => {
    const needle = q.trim().toLowerCase();
    const list = threads.filter(
      (t) =>
        (state === "all" || t.state === state) &&
        (origin === "all" || t.origin === origin) &&
        (channel === "all" || t.channel === channel) &&
        (!needle || t.name.toLowerCase().includes(needle) || t.turns.some((x) => x.body.toLowerCase().includes(needle))),
    );
    const key = (t: ThreadView) => (sort === "next" ? (t.nextAt ?? t.appointmentAt ?? "9999") : t.updatedAt);
    return list.sort((a, b) => (sort === "new" ? key(b).localeCompare(key(a)) : key(a).localeCompare(key(b))));
  }, [threads, state, origin, channel, q, sort]);
  const filtered = state !== "all" || origin !== "all" || channel !== "all" || q.trim() !== "";
  if (!threads.length)
    return (
      <div className="card p-6 text-center text-[14px] text-muted">
        No conversations yet. Once the GHL workflows are set up and the AI setter is in Test mode or Live, every lead it works shows here.
      </div>
    );
  return (
    <div className="flex flex-col gap-4">
      <div className="card flex flex-col gap-3 p-4">
        <div className="flex flex-wrap items-center gap-2">
          {(["all", ...(Object.keys(THREAD_LOOK) as ThreadState[]).filter((s) => counts[s])] as (ThreadState | "all")[]).map((s) => (
            <button key={s} type="button" onClick={() => setState(s)} aria-pressed={state === s} className={`rounded-full px-3 py-1.5 text-[12.5px] font-semibold ring-1 transition ${state === s ? "bg-brand text-white ring-brand" : "bg-white text-navy ring-line hover:bg-surface"}`}>
              {s === "all" ? `All: ${threads.length}` : `${THREAD_LOOK[s].label}: ${counts[s]}`}
            </button>
          ))}
        </div>
        <div className="grid gap-2 sm:grid-cols-[minmax(0,1fr)_auto_auto_auto]">
          <label className="relative">
            <span className="sr-only">Search conversations</span>
            <span className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-faint">
              <Icon name="search" size={14} />
            </span>
            <input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Search a name or anything said" className={`${field} pl-9`} />
          </label>
          <select value={origin} onChange={(e) => setOrigin(e.target.value)} aria-label="Where the lead came from" className={field}>
            <option value="all">All sources</option>
            <option value="lead">New leads</option>
            <option value="reply">Messaged in</option>
            <option value="missed_call">Missed calls</option>
            <option value="reactivation">Reactivation</option>
            <option value="rebooking">Rebooking</option>
          </select>
          <select value={channel} onChange={(e) => setChannel(e.target.value)} aria-label="Channel" className={field}>
            <option value="all">All channels</option>
            {channels.map((c) => (
              <option key={c} value={c}>
                {c}
              </option>
            ))}
          </select>
          <select value={sort} onChange={(e) => setSort(e.target.value as "new" | "old" | "next")} aria-label="Sort" className={field}>
            <option value="new">Newest first</option>
            <option value="old">Oldest first</option>
            <option value="next">Next action first</option>
          </select>
        </div>
        {filtered && (
          <div className="flex items-center justify-between text-[12.5px] text-muted">
            <span>
              Showing {shown.length} of {threads.length}
            </span>
            <button
              type="button"
              onClick={() => {
                setState("all");
                setOrigin("all");
                setChannel("all");
                setQ("");
              }}
              className="font-semibold text-brand hover:underline"
            >
              Clear filters
            </button>
          </div>
        )}
      </div>
      {!shown.length && <div className="card p-5 text-center text-[13.5px] text-muted">No conversations match these filters.</div>}
      <div className={`card divide-y divide-line overflow-hidden ${shown.length ? "" : "hidden"}`}>
        {shown.map((t) => {
          const look = THREAD_LOOK[t.state];
          const isOpen = open === t.id;
          return (
            <div key={t.id}>
              <button type="button" onClick={() => setOpen(isOpen ? null : t.id)} className="flex w-full flex-wrap items-center gap-3 px-5 py-3.5 text-left hover:bg-surface">
                <div className="min-w-0 flex-[1_1_200px]">
                  <div className="truncate text-[14.5px] font-semibold">{t.name}</div>
                  <div className="truncate text-[12px] text-muted">
                    {t.origin === "reactivation" ? "Reactivation · " : t.origin === "reply" ? "Messaged in · " : t.origin === "missed_call" ? "Missed call · " : t.origin === "rebooking" ? "Rebooking · " : ""}
                    {t.channel} · {t.touches} follow-up{t.touches === 1 ? "" : "s"} · updated {fmt(t.updatedAt)}
                    {t.appointmentAt ? ` · consult ${fmt(t.appointmentAt)}` : ""}
                    {t.state === "active" && t.nextAt ? ` · ${t.nextIsOpener ? "first message" : "next follow-up"} ${fmt(t.nextAt)}` : ""}
                    {t.state === "active" && !t.contacted && !t.nextAt ? " · first message not sent" : ""}
                  </div>
                </div>
                <Pill tone={look.tone}>{look.label}</Pill>
                <Icon name={isOpen ? "up" : "down"} size={15} />
              </button>
              {isOpen && (
                <div className="flex flex-col gap-2 bg-surface/60 px-5 py-4">
                  {t.turns.map((x, i) =>
                    x.role === "event" ? (
                      <div key={i} className="self-center rounded-full bg-white px-3 py-1 text-[11.5px] font-semibold text-muted ring-1 ring-line">
                        {x.body} · {fmt(x.at)}
                      </div>
                    ) : (
                      <div key={i} className={`max-w-[80%] whitespace-pre-wrap rounded-xl px-3.5 py-2 text-[13.5px] ${x.role === "ai" ? "self-start bg-white ring-1 ring-line" : "self-end bg-brand text-white"}`}>
                        {x.body}
                        <div className={`mt-1 text-[10.5px] ${x.role === "ai" ? "text-faint" : "text-white/70"}`}>{fmt(x.at)}</div>
                      </div>
                    ),
                  )}
                  {t.note && <p className="text-[12px] text-muted">Note: {t.note}</p>}
                  {!ro && (
                    <div className="mt-1 flex flex-wrap gap-2">
                      {(t.state === "paused" || t.state === "handed_over" || t.state === "finished") && (
                        <button type="button" disabled={pending} onClick={() => start(async () => void notifyResult(await setThread(t.id, "active")))} className="btn-ghost inline-flex min-h-9 items-center gap-1.5 rounded-xl px-3 text-[12.5px] font-semibold">
                          <Icon name="refresh" size={13} /> Hand back to the AI
                        </button>
                      )}
                      {t.state === "active" && !t.contacted && (
                        <button type="button" disabled={pending} onClick={() => start(async () => void notifyResult(await setThread(t.id, "opener")))} className="btn-primary inline-flex min-h-9 items-center gap-1.5 rounded-xl px-3 text-[12.5px] font-semibold">
                          <Icon name="send" size={13} /> Send first message now
                        </button>
                      )}
                      {t.state === "active" && (
                        <button type="button" disabled={pending} onClick={() => start(async () => void notifyResult(await setThread(t.id, "stopped")))} className="btn-ghost inline-flex min-h-9 items-center gap-1.5 rounded-xl px-3 text-[12.5px] font-semibold text-bad">
                          <Icon name="x" size={13} /> Stop the AI for this lead
                        </button>
                      )}
                    </div>
                  )}
                </div>
              )}
            </div>
          );
        })}
      </div>
    </div>
  );
}

function notifyResult(r: { error?: string; ok?: string }) {
  notify(r.error ?? r.ok ?? "Done", r.error ? "bad" : "ok");
}
