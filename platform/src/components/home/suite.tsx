"use client";

import Link from "next/link";
import { useEffect, useMemo, useState } from "react";
import { ADD_ONS, hasPrices, PLANS } from "@/lib/site/plans";
import { FEATURES } from "@/lib/site/features";
import "./suite.css";

// Homepage sections, in Scalency's own blues. Anything that looks like a number inside an
// illustration is marked as an example: nothing here claims customers or results we don't have.

const P: Record<string, string> = {
  chat: "M4 5h16v11H8l-4 4z",
  mail: "M3 6h18v12H3z M3 7l9 6 9-6",
  phone: "M5 3h4l2 5-2.5 1.5a11 11 0 0 0 6 6L16 13l5 2v4a2 2 0 0 1-2 2A16 16 0 0 1 3 5a2 2 0 0 1 2-2z",
  spark: "M9.9 14.1 8.5 19l-1.4-4.9L2 12.5l5.1-1.4L8.5 6l1.4 5.1 5.1 1.4z M18 3v4M16 5h4",
  cal: "M3 5h18v16H3z M3 10h18M8 3v4M16 3v4",
  users: "M9 11.5a3.5 3.5 0 1 0 0-7 3.5 3.5 0 0 0 0 7z M2.5 20c.8-3.5 3.4-5.5 6.5-5.5s5.7 2 6.5 5.5 M16 4.5a3.5 3.5 0 0 1 0 7 M18 14.6c1.8.7 3 2.6 3.5 5.4",
  chart: "M4 20V10M10 20V4M16 20v-7M22 20H2",
  zap: "M13 2L4 14h7l-1 8 9-12h-7z",
  shield: "M12 3l8 3v6c0 5-3.5 8-8 9-4.5-1-8-4-8-9V6z M9 12l2 2 4-4",
  pipe: "M3 4h5v16H3z M10 4h5v11h-5z M17 4h4v7h-4z",
  form: "M5 3h14v18H5z M8 8h8M8 12h8M8 16h5",
  check: "M5 12l4 4L19 6",
  x: "M6 6l12 12M18 6L6 18",
  arrow: "M5 12h14M13 6l6 6-6 6",
  arrowUR: "M7 17L17 7M9 7h8v8",
  search: "M11 18a7 7 0 1 0 0-14 7 7 0 0 0 0 14z M20 20l-3.5-3.5",
  building: "M4 21V5l8-3 8 3v16 M9 21v-4h6v4 M8 8h1M8 12h1M15 8h1M15 12h1",
  heart: "M12 20s-7-4.5-7-10a4 4 0 0 1 7-2.6A4 4 0 0 1 19 10c0 5.5-7 10-7 10z",
  briefcase: "M3 7h18v13H3z M8 7V4h8v3 M3 12h18",
  plus: "M12 5v14M5 12h14",
};
function I({ n, s = 18 }: { n: string; s?: number }) {
  return (
    <svg width={s} height={s} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={1.8} strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <path d={P[n]} />
    </svg>
  );
}

function Head({ eyebrow, title, lead, left = false, dark = false }: { eyebrow: string; title: React.ReactNode; lead?: string; left?: boolean; dark?: boolean }) {
  return (
    <div className={`sx-head ${left ? "sx-head-left" : ""}`}>
      <span className={`sx-eyebrow ${dark ? "sx-eyebrow-dark" : ""}`}>{eyebrow}</span>
      <h2 className="sx-h2">{title}</h2>
      {lead && <p className="sx-lead">{lead}</p>}
    </div>
  );
}

export function Suite() {
  return (
    <>
      <Benefits />
      <Services />
      <OneApp />
      <Layers />
      <Platform />
      <WhoFor />
      <Integrations />
      <Compare />
      <Activity />
      <Steps />
      <PricingTeaser />
      <section id="faq" className="suite sx-sec">
        <div className="wrap">
          <Faq />
        </div>
      </section>
      <Contact />
      <Newsletter />
    </>
  );
}

/* Benefits ------------------------------------------------------------------------------------ */

function Benefits() {
  return (
    <section className="suite sx-sec">
      <div className="wrap">
        <Head
          eyebrow="Why Scalency"
          title={
            <>
              <span className="sx-blue">Automate</span>, <span className="sx-blue">manage</span> and <span className="sx-blue">scale</span>
              <br />
              every customer conversation
            </>
          }
          lead="Answer routine questions in seconds, book the right ones straight in, and give your team one calm place to work."
        />
        <div className="sx-bento">
          <article className="sx-card sx-wide">
            <div className="sx-art sx-hub">
              {[
                { q: "Do you have anything on Thursday?", ic: "chat", top: "14%" },
                { q: "How much is a first consultation?", ic: "mail", top: "44%" },
                { q: "Can someone call me back?", ic: "phone", top: "74%" },
              ].map((m) => (
                <div key={m.q} className="sx-q" style={{ top: m.top }}>
                  <span className="sx-qtext">{m.q}</span>
                  <span className="sx-ch">
                    <I n={m.ic} s={14} />
                  </span>
                </div>
              ))}
              <svg className="sx-lines" viewBox="0 0 400 200" preserveAspectRatio="none" aria-hidden="true">
                <path d="M250 30 C 300 30, 300 100, 340 100" />
                <path d="M250 90 C 300 90, 300 100, 340 100" />
                <path d="M250 150 C 300 150, 300 100, 340 100" />
              </svg>
              <span className="sx-logo">
                <span className="sx-logo-dot" />
                Scalency
              </span>
            </div>
            <h3>One place for every conversation</h3>
            <p>Texts, emails, calls and web forms land in one inbox, so nothing slips and everyone sees the full story before they reply.</p>
          </article>
          <article className="sx-card">
            <div className="sx-art sx-chat">
              <div className="sx-msg sx-in">
                <span className="sx-av">J</span>
                <span>Do you take bookings at the weekend?</span>
              </div>
              <div className="sx-msg sx-out">
                <span>Yes, Saturday 9 to 1. I have 10:30 or 11:15 free. Which suits you?</span>
                <span className="sx-ai">
                  <I n="spark" s={12} />
                </span>
              </div>
              <span className="sx-time">AI reply · example</span>
            </div>
            <h3>Instant answers, day and night</h3>
            <p>The AI setter replies in seconds, in your words, and offers real times from your calendar.</p>
          </article>
          <article className="sx-card">
            <div className="sx-art sx-person">
              <div className="sx-pc">
                <span className="sx-av sx-av-lg">AM</span>
                <div>
                  <b>Amara M.</b>
                  <span>Came from your Facebook ad · 2 visits</span>
                </div>
              </div>
              <div className="sx-note">
                <I n="spark" s={13} /> Asked about evening slots last time. Offer after 5pm first.
              </div>
            </div>
            <h3>Personal, not robotic</h3>
            <p>Every reply knows the person: where they came from, what they asked before and what they booked.</p>
          </article>
          <article className="sx-card">
            <div className="sx-art sx-stats">
              <span className="sx-ex">Example</span>
              <div className="sx-stat">
                <b>41</b>
                <span>Calls booked this month</span>
              </div>
              <div className="sx-bars" aria-hidden="true">
                {[30, 45, 38, 60, 52, 74, 68, 88].map((h, i) => (
                  <span key={i} style={{ height: `${h}%` }} className={i === 7 ? "on" : ""} />
                ))}
              </div>
            </div>
            <h3>Decisions backed by data</h3>
            <p>See which channels bring leads, how fast they get a reply and how many turn into booked calls.</p>
          </article>
          <article className="sx-card">
            <div className="sx-art sx-route">
              <div className="sx-node sx-top">New enquiry</div>
              <svg viewBox="0 0 200 60" className="sx-tree" aria-hidden="true">
                <path d="M100 0 V20 M100 20 H30 V60 M100 20 V60 M100 20 H170 V60" />
              </svg>
              <div className="sx-row3">
                <span className="sx-node">Booking</span>
                <span className="sx-node sx-node-on">Sales</span>
                <span className="sx-node">Support</span>
              </div>
            </div>
            <h3>Less manual work</h3>
            <p>Routing, tags, tasks and follow-ups happen on their own, so your team spends time on the people ready to buy.</p>
          </article>
        </div>
      </div>
    </section>
  );
}

/* Services grid (links to feature pages) -------------------------------------------------------- */

const SERVICE_ICON: Record<string, string> = { inbox: "chat", "ai-setter": "spark", calendar: "cal", phone: "phone", pipeline: "pipe", workflows: "zap" };

function Services() {
  return (
    <section className="suite sx-sec sx-soft">
      <div className="wrap">
        <Head eyebrow="What you get" title="All the tools you need in one place" lead="Each part works on its own, and better together. Open any of them to see how it works." />
        <div className="sx-svc">
          {FEATURES.map((f) => (
            <Link key={f.slug} href={`/features/${f.slug}`} className="sx-svc-card">
              <span className="sx-svc-ic">
                <I n={SERVICE_ICON[f.slug] ?? "spark"} />
              </span>
              <span className="sx-svc-arrow">
                <I n="arrowUR" s={16} />
              </span>
              <b>{f.name}</b>
              <span>{f.lead}</span>
            </Link>
          ))}
        </div>
      </div>
    </section>
  );
}

/* Everything in one app: a stepper that changes the card ------------------------------------------ */

const ONE_APP = [
  { t: "A lead comes in", d: "From a form, an ad, a call or a text. Scalency creates the contact and tags where they came from.", k: "lead" },
  { t: "The AI replies in seconds", d: "It answers their question in your words and offers two real times from your calendar.", k: "reply" },
  { t: "They book a call", d: "The booking lands in your calendar with a meeting link, and reminders go out on their own.", k: "book" },
  { t: "Your team takes it from there", d: "Every message, call and note is on the contact, and the deal moves along your pipeline.", k: "team" },
] as const;

function OneApp() {
  const [i, setI] = useState(0);
  useEffect(() => {
    if (typeof window !== "undefined" && window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    const t = setInterval(() => setI((x) => (x + 1) % ONE_APP.length), 4200);
    return () => clearInterval(t);
  }, []);
  const k = ONE_APP[i].k;
  return (
    <section className="suite sx-sec">
      <div className="wrap sx-one">
        <div className="sx-one-card" aria-live="polite">
          <span className="sx-ex sx-ex-light">Example</span>
          {k === "lead" && (
            <div className="sx-one-in">
              <small>New lead</small>
              <b>Amara Mensah</b>
              <span>Facebook ad · Teeth whitening offer</span>
              <div className="sx-one-tags">
                <i>New lead</i>
                <i>Facebook</i>
              </div>
            </div>
          )}
          {k === "reply" && (
            <div className="sx-one-in">
              <small>AI setter · replied in seconds</small>
              <div className="sx-one-bubble">Hi Amara, thanks for getting in touch. Would Tuesday at 10:00 or Wednesday at 14:30 suit you?</div>
            </div>
          )}
          {k === "book" && (
            <div className="sx-one-in">
              <small>Booked</small>
              <b>Tue 10:00 · Consultation</b>
              <span>Google Meet link sent · reminder the day before</span>
              <div className="sx-one-bar">
                <span style={{ width: "72%" }} />
              </div>
            </div>
          )}
          {k === "team" && (
            <div className="sx-one-in">
              <small>Pipeline</small>
              <div className="sx-one-stages">
                {["New", "Contacted", "Booked", "Won"].map((s, n) => (
                  <span key={s} className={n === 2 ? "on" : ""}>
                    {s}
                  </span>
                ))}
              </div>
              <span>Call notes and the recording are saved on Amara&apos;s record.</span>
            </div>
          )}
        </div>
        <div>
          <span className="sx-eyebrow">How it fits together</span>
          <h2 className="sx-h2 sx-h2-sm">Everything you need, in one app</h2>
          <ol className="sx-stepper">
            {ONE_APP.map((s, n) => (
              <li key={s.t} className={n === i ? "on" : ""}>
                <button type="button" onClick={() => setI(n)} aria-current={n === i ? "step" : undefined}>
                  <b>{s.t}</b>
                  <span>{s.d}</span>
                </button>
              </li>
            ))}
          </ol>
        </div>
      </div>
    </section>
  );
}

/* One platform, many layers ---------------------------------------------------------------------- */

function Layers() {
  const nodes = [
    { l: "CRM and pipeline", x: 14, y: 26 },
    { l: "AI setter", x: 84, y: 20 },
    { l: "Calendar", x: 10, y: 78 },
    { l: "Phone and texts", x: 88, y: 76 },
    { l: "Workflows", x: 50, y: 92 },
  ];
  return (
    <section className="suite sx-sec">
      <div className="wrap">
        <Head eyebrow="One platform" title={<>One platform. <span className="sx-blue">Every layer</span> of your front office.</>} />
        <div className="sx-layers">
          <svg viewBox="0 0 100 100" preserveAspectRatio="none" className="sx-layer-lines" aria-hidden="true">
            {nodes.map((n) => (
              <line key={n.l} x1="50" y1="50" x2={n.x} y2={n.y} />
            ))}
          </svg>
          <div className="sx-core">
            <span className="sx-core-ring" />
            <b>Scalency</b>
            <small>One record per customer</small>
          </div>
          {nodes.map((n) => (
            <span key={n.l} className="sx-layer-node" style={{ left: `${n.x}%`, top: `${n.y}%` }}>
              <i />
              {n.l}
            </span>
          ))}
        </div>
        <div className="sx-layer-caps">
          {[
            ["One record", "Every message, call, booking and note on the same contact."],
            ["Shared by the team", "Roles decide who sees what. Everyone works from the same truth."],
            ["Works on its own", "Workflows and the AI setter keep going when you're busy."],
          ].map(([t, d]) => (
            <div key={t}>
              <b>{t}</b>
              <span>{d}</span>
            </div>
          ))}
        </div>
      </div>
    </section>
  );
}

/* Platform tabs ------------------------------------------------------------------------------------ */

const VIEWS = [
  { key: "inbox", label: "Inbox", title: "Every channel, one inbox", text: "Texts, emails and calls in one thread per person, with their details beside the chat." },
  { key: "ai", label: "AI setter", title: "Replies and books in under a minute", text: "Trained on your services and prices. Hands over to a person the moment it should." },
  { key: "calendar", label: "Calendar", title: "Bookings that turn up", text: "Team calendars, booking pages, reminders and real meeting links, all built in." },
  { key: "phone", label: "Phone", title: "Call from the browser", text: "Business numbers, calls, recordings and notes, saved on the contact." },
] as const;

function Platform() {
  const [v, setV] = useState<(typeof VIEWS)[number]["key"]>("inbox");
  const view = VIEWS.find((x) => x.key === v)!;
  return (
    <section className="suite sx-sec sx-dark">
      <div className="wrap">
        <Head dark eyebrow="The platform" title="One platform for every customer conversation" lead="Your CRM, inbox, AI setter, calendar and phone, working together instead of five tools that don't talk." />
        <div className="sx-tabs" role="tablist" aria-label="Platform views">
          {VIEWS.map((x) => (
            <button key={x.key} type="button" role="tab" aria-selected={v === x.key} onClick={() => setV(x.key)} className={v === x.key ? "on" : ""}>
              {x.label}
            </button>
          ))}
        </div>
        <div className="sx-tabcopy">
          <b>{view.title}</b>
          <span>{view.text}</span>
        </div>
        <div className="sx-screen" role="tabpanel" aria-label={view.label}>
          <div className="sx-chrome">
            <span />
            <span />
            <span />
          </div>
          <div className="sx-app">
            <div className="sx-side">
              {["Home", "Inbox", "Contacts", "Calendar", "Phone", "AI setter"].map((l) => (
                <span key={l} className={l.toLowerCase().startsWith(v === "ai" ? "ai" : v) ? "on" : ""}>
                  {l}
                </span>
              ))}
            </div>
            <div className="sx-main">{v === "inbox" ? <InboxMock /> : v === "ai" ? <AiMock /> : v === "calendar" ? <CalMock /> : <PhoneMock />}</div>
          </div>
        </div>
      </div>
    </section>
  );
}

function InboxMock() {
  return (
    <div className="sx-split">
      <div className="sx-list">
        {[
          ["Amara M.", "Thanks, see you Thursday"],
          ["Kofi B.", "What time do you close?"],
          ["Ella R.", "Can I move my booking?"],
          ["Sam P.", "Sounds good"],
        ].map(([n, m], i) => (
          <div key={n} className={`sx-li ${i === 0 ? "on" : ""}`}>
            <span className="sx-av">{n[0]}</span>
            <span>
              <b>{n}</b>
              <small>{m}</small>
            </span>
          </div>
        ))}
      </div>
      <div className="sx-thread">
        <div className="sx-msg sx-in">
          <span className="sx-av">A</span>
          <span>Hi, is Thursday at 4 still free?</span>
        </div>
        <div className="sx-msg sx-out">
          <span>It is. I&apos;ve booked you in and sent the details by email.</span>
        </div>
        <div className="sx-msg sx-in">
          <span className="sx-av">A</span>
          <span>Thanks, see you Thursday</span>
        </div>
        <div className="sx-compose">
          <span>Write a reply…</span>
          <b>Send</b>
        </div>
      </div>
    </div>
  );
}
function AiMock() {
  return (
    <div className="sx-pad">
      <span className="sx-ex sx-ex-in">Example</span>
      <div className="sx-kpis">
        {[
          ["Live chats", "12"],
          ["Booked this week", "9"],
          ["First reply", "18s"],
        ].map(([k, v]) => (
          <div key={k}>
            <small>{k}</small>
            <b>{v}</b>
          </div>
        ))}
      </div>
      <div className="sx-msg sx-in">
        <span className="sx-av">K</span>
        <span>How much is it and is there parking?</span>
      </div>
      <div className="sx-msg sx-out">
        <span>It&apos;s £60 for the first session and there&apos;s free parking behind us. Want me to find you a time?</span>
        <span className="sx-ai">
          <I n="spark" s={12} />
        </span>
      </div>
    </div>
  );
}
function CalMock() {
  const days = ["Mon", "Tue", "Wed", "Thu", "Fri"];
  const slots: Record<string, [number, string][]> = { Mon: [[1, "Discovery call"]], Tue: [[3, "Demo"]], Wed: [[0, "Onboarding"], [4, "Follow-up"]], Thu: [[2, "Discovery call"]], Fri: [[1, "Review"]] };
  return (
    <div className="sx-cal">
      {days.map((d) => (
        <div key={d} className="sx-day">
          <small>{d}</small>
          {[0, 1, 2, 3, 4].map((i) => {
            const hit = slots[d]?.find(([n]) => n === i);
            return (
              <span key={i} className={hit ? "sx-ev" : "sx-slot"}>
                {hit ? hit[1] : ""}
              </span>
            );
          })}
        </div>
      ))}
    </div>
  );
}
function PhoneMock() {
  return (
    <div className="sx-pad">
      {(
        [
          ["Outgoing", "Amara M.", "4m 12s", true],
          ["Missed", "+44 7700 900123", "", false],
          ["Incoming", "Kofi B.", "2m 40s", true],
        ] as const
      ).map(([d, n, t, rec]) => (
        <div key={n} className="sx-call">
          <span className="sx-ch">
            <I n="phone" s={14} />
          </span>
          <span>
            <b>{n}</b>
            <small>
              {d}
              {t ? ` · ${t}` : ""}
            </small>
          </span>
          <span className="sx-wave" aria-hidden="true">
            {rec && Array.from({ length: 22 }).map((_, i) => <i key={i} style={{ height: `${20 + ((i * 37) % 70)}%` }} />)}
          </span>
        </div>
      ))}
    </div>
  );
}

/* Who it's for -------------------------------------------------------------------------------------- */

const WHO = [
  {
    k: "agencies",
    label: "Agencies",
    icon: "briefcase",
    title: "Run every client from one login",
    text: "Give each client their own workspace with your logo and colours. Set up the AI setter, calendars and workflows once, then copy what works.",
    points: ["A workspace per client", "Your branding and menu", "Roles for your team and theirs"],
  },
  {
    k: "clinics",
    label: "Clinics",
    icon: "heart",
    title: "Fill the diary without chasing",
    text: "Answer enquiries in seconds, book consultations, send reminders and ask for reviews afterwards, all without the front desk lifting a finger.",
    points: ["Instant replies to every enquiry", "Bookings with reminders", "Reviews and rebooking follow-ups"],
  },
  {
    k: "local",
    label: "Local services",
    icon: "building",
    title: "Never miss a job again",
    text: "Calls, texts and web enquiries land in one inbox. The AI books the visit, and your phone number, quotes and follow-ups live in one place.",
    points: ["Business number and call recordings", "Quotes and follow-ups on autopilot", "Every job tracked in the pipeline"],
  },
] as const;

function WhoFor() {
  const [k, setK] = useState<(typeof WHO)[number]["k"]>("agencies");
  const w = WHO.find((x) => x.k === k)!;
  return (
    <section className="suite sx-sec sx-soft">
      <div className="wrap">
        <Head eyebrow="Who it's for" title="Built for businesses that live on leads" />
        <div className="sx-who">
          <div className="sx-who-tabs" role="tablist" aria-label="Who it's for">
            {WHO.map((x) => (
              <button key={x.k} type="button" role="tab" aria-selected={k === x.k} onClick={() => setK(x.k)} className={k === x.k ? "on" : ""}>
                <I n={x.icon} s={17} />
                {x.label}
              </button>
            ))}
          </div>
          <div className="sx-who-body" role="tabpanel">
            <div>
              <h3>{w.title}</h3>
              <p>{w.text}</p>
              <ul>
                {w.points.map((p) => (
                  <li key={p}>
                    <span>
                      <I n="check" s={14} />
                    </span>
                    {p}
                  </li>
                ))}
              </ul>
              <Link href="/signup" className="sx-btn sx-btn-p">
                Start free
              </Link>
            </div>
            <div className="sx-who-art" aria-hidden="true">
              <div className="sx-who-glow" />
              <div className="sx-who-card">
                <small>{w.label}</small>
                <b>{w.points[0]}</b>
                <div className="sx-bars sx-bars-in">
                  {[40, 55, 48, 70, 62, 86].map((h, i) => (
                    <span key={i} style={{ height: `${h}%` }} className={i === 5 ? "on" : ""} />
                  ))}
                </div>
              </div>
              <div className="sx-who-chip sx-who-chip1">
                <I n="spark" s={13} /> AI replied
              </div>
              <div className="sx-who-chip sx-who-chip2">
                <I n="cal" s={13} /> Booked
              </div>
            </div>
          </div>
        </div>
      </div>
    </section>
  );
}

/* Integrations (only tools Scalency actually connects to) ------------------------------------------ */

const TOOLS = ["Google Calendar", "Outlook", "Calendly", "Zoom", "Google Meet", "Microsoft Teams", "Telnyx", "Twilio", "Resend", "GoHighLevel"];

function Integrations() {
  return (
    <section className="suite sx-sec">
      <div className="wrap">
        <Head eyebrow="Integrations" title="Works with the tools you already use" lead="Sign in with your calendar, keep your meeting app and bring your numbers. Scalency connects them so you don't have to." />
        <div className="sx-orbit">
          {TOOLS.map((t, i) => (
            <span key={t} className="sx-bubble" style={{ ["--d" as string]: `${(i % 5) * 0.6}s` }}>
              <i>{t.split(" ").map((w) => w[0]).join("").slice(0, 2)}</i>
              {t}
            </span>
          ))}
        </div>
      </div>
    </section>
  );
}

/* Comparison ---------------------------------------------------------------------------------------- */

const ROWS: [string, boolean, boolean][] = [
  ["Every channel in one inbox", true, false],
  ["AI that replies and books in seconds", true, false],
  ["Calendar with real meeting links", true, true],
  ["Business phone with recordings", true, false],
  ["Workflows and follow-ups", true, true],
  ["One record per customer", true, false],
  ["One login, one bill", true, false],
];

function Compare() {
  return (
    <section className="suite sx-sec sx-soft">
      <div className="wrap">
        <Head eyebrow="Compare" title={<>Built for today. <span className="sx-blue">Not five tools</span> stitched together.</>} />
        <div className="sx-cmp" role="table" aria-label="Scalency compared with separate tools">
          <div className="sx-cmp-row sx-cmp-head" role="row">
            <span role="columnheader">What you need</span>
            <span role="columnheader" className="sx-cmp-us">
              Scalency
            </span>
            <span role="columnheader">Separate tools</span>
          </div>
          {ROWS.map(([l, us, them]) => (
            <div key={l} className="sx-cmp-row" role="row">
              <span role="cell">{l}</span>
              <span role="cell" className="sx-cmp-us">
                <i className="yes">
                  <I n="check" s={14} />
                </i>
              </span>
              <span role="cell">{them ? <i className="part">Separately</i> : <i className="no">Not joined up</i>}</span>
            </div>
          ))}
        </div>
      </div>
    </section>
  );
}

/* Live activity (a demo, labelled as one) ------------------------------------------------------------ */

const FEED: [string, string, string][] = [
  ["spark", "AI replied to a new lead", "Offered two times from the calendar"],
  ["cal", "Consultation booked", "Meeting link and reminder sent"],
  ["phone", "Missed call followed up", "A text went out a minute later"],
  ["pipe", "Deal moved to Won", "Notes and recording on the contact"],
  ["mail", "Review request sent", "Two days after the appointment"],
  ["zap", "Follow-up workflow ran", "Day 3 message to a quiet lead"],
];

function Activity() {
  const [n, setN] = useState(0);
  useEffect(() => {
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    const t = setInterval(() => setN((x) => (x + 1) % FEED.length), 2600);
    return () => clearInterval(t);
  }, []);
  const items = useMemo(() => [0, 1, 2, 3].map((i) => FEED[(n + i) % FEED.length]), [n]);
  return (
    <section className="suite sx-sec">
      <div className="wrap">
        <div className="sx-act-head">
          <span className="sx-live">
            <i /> Live activity
          </span>
          <span className="sx-ex sx-ex-in">Demo</span>
        </div>
        <div className="sx-act">
          {items.map(([ic, t, d], i) => (
            <div key={`${n}-${i}`} className={`sx-act-item ${i === 0 ? "new" : ""}`}>
              <span className="sx-act-ic">
                <I n={ic} s={15} />
              </span>
              <b>{t}</b>
              <span>{d}</span>
            </div>
          ))}
        </div>
      </div>
    </section>
  );
}

/* Three steps and a start form ------------------------------------------------------------------------ */

function Steps() {
  return (
    <section className="suite sx-sec sx-soft">
      <div className="wrap">
        <Head eyebrow="Quick and easy" title={<>Get running in <span className="sx-blue">3 easy steps</span></>} lead="Most businesses are set up in an afternoon. We're on hand if you'd like help." />
        <div className="sx-steps">
          <ol>
            {[
              ["Tell us about your business", "Your services, prices, opening hours and how you like to talk to customers."],
              ["Connect your channels", "Your calendar, email, phone number and forms. It takes a few clicks."],
              ["Switch on and grow", "Test it safely first, then switch on. Every lead gets a reply in seconds."],
            ].map(([t, d], i) => (
              <li key={t}>
                <span className="sx-n">{i + 1}</span>
                <span>
                  <b>{t}</b>
                  <small>{d}</small>
                </span>
              </li>
            ))}
          </ol>
          <form className="sx-form" action="/signup" method="get">
            <b className="sx-form-title">Get started here</b>
            <label>
              Your name
              <input name="name" required maxLength={120} autoComplete="name" placeholder="Alex Morgan" />
            </label>
            <label>
              Work email
              <input name="email" type="email" required autoComplete="email" placeholder="you@company.co.uk" />
            </label>
            <button type="submit">
              Create my workspace <I n="arrow" s={16} />
            </button>
            <small>Free to set up. Your workspace starts in test mode, so nothing reaches a real lead until you say so.</small>
          </form>
        </div>
      </div>
    </section>
  );
}

/* Pricing --------------------------------------------------------------------------------------------- */

function PricingTeaser() {
  return (
    <section className="suite sx-sec">
      <div className="wrap">
        <Head eyebrow="Pricing" title="Simple plans that grow with you" lead="Start with the CRM, add the AI setter and phone when you're ready." />
        <PricingTable />
        <p className="sx-more">
          <Link href="/pricing">See full pricing and add-ons</Link>
        </p>
      </div>
    </section>
  );
}

export function PricingTable() {
  const [yearly, setYearly] = useState(false);
  return (
    <>
      {hasPrices && (
        <div className="sx-toggle" role="group" aria-label="Billing period">
          <button type="button" className={!yearly ? "on" : ""} onClick={() => setYearly(false)} aria-pressed={!yearly}>
            Monthly
          </button>
          <button type="button" className={yearly ? "on" : ""} onClick={() => setYearly(true)} aria-pressed={yearly}>
            Yearly
          </button>
        </div>
      )}
      <div className="sx-plans">
        {PLANS.map((p) => {
          const price = yearly ? p.yearly : p.monthly;
          return (
            <article key={p.key} className={`sx-plan ${p.popular ? "pop" : ""}`}>
              <div className="sx-plan-top">
                <b>{p.name}</b>
                {p.popular && <span className="sx-plan-badge">Most popular</span>}
              </div>
              <div className="sx-price">{price === null ? <span className="sx-talk">Talk to us</span> : <><span>£{price}</span><small>/month{yearly ? ", billed yearly" : ""}</small></>}</div>
              <p>{p.blurb}</p>
              <Link href={p.cta === "Talk to us" ? "#contact" : "/signup"} className={`sx-btn ${p.popular ? "sx-btn-w" : "sx-btn-s"}`}>
                {p.cta}
              </Link>
              <ul>
                {p.features.map((f) => (
                  <li key={f}>
                    <span>
                      <I n="check" s={13} />
                    </span>
                    {f}
                  </li>
                ))}
              </ul>
            </article>
          );
        })}
      </div>
    </>
  );
}

export function AddOns() {
  return (
    <div className="sx-addons">
      <b>Add-ons</b>
      {ADD_ONS.map(([k, v]) => (
        <div key={k}>
          <span>{k}</span>
          <span>{v}</span>
        </div>
      ))}
    </div>
  );
}

/* FAQ with categories and search ------------------------------------------------------------------- */

const FAQ: { cat: string; q: string; a: string }[] = [
  { cat: "General", q: "Do I need to move off my current CRM straight away?", a: "No. Scalency can run alongside your current tools while you test it. Move one workflow at a time when you are ready." },
  { cat: "General", q: "Can my team use it on their phones?", a: "Yes. Alerts, team chat and contact records work on mobile, so the team can act on a new lead straight away." },
  { cat: "General", q: "Can an agency run Scalency for its clients?", a: "Yes. Each client gets their own workspace with your logo, colours and menu, and you switch between them from one login." },
  { cat: "AI and automation", q: "How does the AI setter know what to say?", a: "You give it your services, prices, policies and tone, and approve what it's allowed to say. It hands over to a person when a question goes beyond that." },
  { cat: "AI and automation", q: "How does the AI workflow builder work?", a: "You describe what should happen in plain English. It drafts the steps using your templates and settings. Nothing goes live until you have tested and approved it." },
  { cat: "AI and automation", q: "What is test mode?", a: "While test mode is on, emails and texts meant for leads go to your own test inbox and phone instead, so you can try everything safely." },
  { cat: "Phone and messages", q: "Can I text leads from a UK number?", a: "Yes. Texts are sent from your own number, with quiet hours set for your time zone, and replies land in your inbox." },
  { cat: "Phone and messages", q: "Can I make calls from Scalency?", a: "Yes. Pick a business number, call from the browser, and every call is saved on the contact with its recording and notes." },
  { cat: "Phone and messages", q: "What happens if a text fails to send?", a: "The workflow logs it, retries where it can, and can email the lead instead so they still hear from you." },
  { cat: "Data and security", q: "Where is my data stored?", a: "In a secure workspace that only your team can open. Each business only sees its own data, and you own it." },
  { cat: "Data and security", q: "Can I control what each person sees?", a: "Yes. Roles decide who can see contacts, send messages, change settings or manage billing." },
];

export function Faq() {
  const cats = ["All", ...Array.from(new Set(FAQ.map((f) => f.cat)))];
  const [cat, setCat] = useState("All");
  const [q, setQ] = useState("");
  const [open, setOpen] = useState<string | null>(FAQ[0].q);
  const list = FAQ.filter((f) => (cat === "All" || f.cat === cat) && (!q.trim() || `${f.q} ${f.a}`.toLowerCase().includes(q.trim().toLowerCase())));
  return (
    <div className="sx-faq">
      <div className="sx-faq-side">
        <span className="sx-eyebrow">FAQ</span>
        <h2 className="sx-h2 sx-h2-sm">Questions, answered</h2>
        <p className="sx-faq-lead">Can&apos;t find what you need? Ask us and a real person will reply.</p>
        <a href="#contact" className="sx-link">
          Contact us <I n="arrowUR" s={14} />
        </a>
        <div className="sx-faq-cats" role="tablist" aria-label="Question topics">
          {cats.map((c) => (
            <button key={c} type="button" role="tab" aria-selected={cat === c} onClick={() => setCat(c)} className={cat === c ? "on" : ""}>
              {c}
              <I n="arrow" s={14} />
            </button>
          ))}
        </div>
      </div>
      <div>
        <label className="sx-faq-search">
          <I n="search" s={16} />
          <span className="sr-only">Search questions</span>
          <input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Search questions" />
        </label>
        {list.length === 0 ? (
          <p className="sx-faq-none">No questions match that. Try another word, or contact us.</p>
        ) : (
          <ul className="sx-faq-list">
            {list.map((f) => {
              const on = open === f.q;
              return (
                <li key={f.q}>
                  <button type="button" aria-expanded={on} onClick={() => setOpen(on ? null : f.q)}>
                    {f.q}
                    <span className={on ? "on" : ""}>
                      <I n="plus" s={16} />
                    </span>
                  </button>
                  {on && <p>{f.a}</p>}
                </li>
              );
            })}
          </ul>
        )}
      </div>
    </div>
  );
}

/* Contact: email, book a call, or ask for a demo ------------------------------------------------------ */

async function sendLead(body: Record<string, string>) {
  const res = await fetch("/api/site/lead", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(body) });
  const data = (await res.json().catch(() => ({}))) as { error?: string };
  return res.ok ? null : (data.error ?? "Something went wrong. Please try again.");
}

export function Contact() {
  const email = process.env.NEXT_PUBLIC_SITE_EMAIL;
  const booking = process.env.NEXT_PUBLIC_SITE_BOOKING_URL;
  const [state, setState] = useState<"idle" | "busy" | "done">("idle");
  const [err, setErr] = useState<string | null>(null);
  async function submit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const f = new FormData(e.currentTarget);
    setState("busy");
    setErr(null);
    const problem = await sendLead({ kind: "demo", name: String(f.get("name") ?? ""), email: String(f.get("email") ?? ""), company: String(f.get("company") ?? ""), message: String(f.get("message") ?? ""), website: String(f.get("website") ?? "") });
    if (problem) {
      setErr(problem);
      setState("idle");
    } else setState("done");
  }
  return (
    <section id="contact" className="suite sx-sec sx-soft">
      <div className="wrap sx-contact">
        <div>
          <span className="sx-eyebrow">Contact</span>
          <h2 className="sx-h2 sx-h2-sm">We&apos;d love to hear from you</h2>
          <p className="sx-faq-lead">Ask a question, see a demo, or talk through how Scalency fits your business.</p>
          <div className="sx-contact-ways">
            {email && (
              <a href={`mailto:${email}`}>
                <span>
                  <I n="mail" s={16} />
                </span>
                <b>Email us</b>
                <small>{email}</small>
              </a>
            )}
            <a href={booking || "#demo-form"}>
              <span>
                <I n="cal" s={16} />
              </span>
              <b>Book a call</b>
              <small>{booking ? "Pick a time that suits you" : "Tell us when suits you"}</small>
            </a>
          </div>
        </div>
        <form id="demo-form" className="sx-demo" onSubmit={submit}>
          {state === "done" ? (
            <div className="sx-done">
              <span>
                <I n="check" s={20} />
              </span>
              <b>Thanks, we&apos;ve got it.</b>
              <p>Someone from the team will be in touch shortly.</p>
            </div>
          ) : (
            <>
              <b className="sx-demo-title">Ask for a demo</b>
              <div className="sx-demo-grid">
                <label>
                  Name
                  <input name="name" required maxLength={120} autoComplete="name" />
                </label>
                <label>
                  Work email
                  <input name="email" type="email" required autoComplete="email" />
                </label>
              </div>
              <label>
                Company (optional)
                <input name="company" maxLength={120} autoComplete="organization" />
              </label>
              <label>
                What would you like to see? (optional)
                <textarea name="message" rows={3} maxLength={2000} />
              </label>
              <input name="website" tabIndex={-1} autoComplete="off" className="sx-hp" aria-hidden="true" />
              {err && <p className="sx-err">{err}</p>}
              <button type="submit" disabled={state === "busy"}>
                {state === "busy" ? "Sending…" : "Send"}
              </button>
            </>
          )}
        </form>
      </div>
    </section>
  );
}

/* Newsletter band just above the footer ---------------------------------------------------------------- */

export function Newsletter() {
  const [state, setState] = useState<"idle" | "busy" | "done">("idle");
  const [err, setErr] = useState<string | null>(null);
  async function submit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const f = new FormData(e.currentTarget);
    setState("busy");
    setErr(null);
    const problem = await sendLead({ kind: "newsletter", email: String(f.get("email") ?? ""), website: String(f.get("website") ?? "") });
    if (problem) {
      setErr(problem);
      setState("idle");
    } else setState("done");
  }
  return (
    <section className="suite sx-news">
      <div className="wrap sx-news-in">
        <div>
          <h2>Keep up with the latest</h2>
          <p>New features, guides and tips for answering leads faster. No spam, unsubscribe any time.</p>
        </div>
        {state === "done" ? (
          <p className="sx-news-done">Thanks, you&apos;re on the list.</p>
        ) : (
          <form onSubmit={submit} className="sx-news-form">
            <label className="sr-only" htmlFor="news-email">
              Email
            </label>
            <input id="news-email" name="email" type="email" required placeholder="Enter your email" autoComplete="email" />
            <input name="website" tabIndex={-1} autoComplete="off" className="sx-hp" aria-hidden="true" />
            <button type="submit" disabled={state === "busy"}>
              {state === "busy" ? "…" : "Subscribe"}
            </button>
            {err && <p className="sx-err sx-err-light">{err}</p>}
          </form>
        )}
      </div>
    </section>
  );
}

/** The big faded name under the footer. */
export function Wordmark() {
  return (
    <div className="suite sx-word" aria-hidden="true">
      <span>Scalency</span>
    </div>
  );
}
