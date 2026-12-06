"use client";

import { useState } from "react";
import "./suite.css";

// Homepage sections: one place for every conversation, the platform in four views, everything
// included, getting started in three steps, and a closing call to action. Numbers shown inside
// the illustrations are marked as examples: nothing here claims customers or results we don't have.

const P: Record<string, string> = {
  chat: "M4 5h16v11H8l-4 4z",
  mail: "M3 6h18v12H3z M3 7l9 6 9-6",
  phone: "M5 3h4l2 5-2.5 1.5a11 11 0 0 0 6 6L16 13l5 2v4a2 2 0 0 1-2 2A16 16 0 0 1 3 5a2 2 0 0 1 2-2z",
  insta: "M4 4h16v16H4z M12 8.5a3.5 3.5 0 1 0 0 7 3.5 3.5 0 0 0 0-7z M17 7h.01",
  spark: "M9.9 14.1 8.5 19l-1.4-4.9L2 12.5l5.1-1.4L8.5 6l1.4 5.1 5.1 1.4z M18 3v4M16 5h4",
  cal: "M3 5h18v16H3z M3 10h18M8 3v4M16 3v4",
  users: "M9 11.5a3.5 3.5 0 1 0 0-7 3.5 3.5 0 0 0 0 7z M2.5 20c.8-3.5 3.4-5.5 6.5-5.5s5.7 2 6.5 5.5 M16 4.5a3.5 3.5 0 0 1 0 7 M18 14.6c1.8.7 3 2.6 3.5 5.4",
  route: "M6 3v6a3 3 0 0 0 3 3h6a3 3 0 0 1 3 3v6 M6 21v-6",
  chart: "M4 20V10M10 20V4M16 20v-7M22 20H2",
  zap: "M13 2L4 14h7l-1 8 9-12h-7z",
  shield: "M12 3l8 3v6c0 5-3.5 8-8 9-4.5-1-8-4-8-9V6z M9 12l2 2 4-4",
  pipe: "M3 4h5v16H3z M10 4h5v11h-5z M17 4h4v7h-4z",
  form: "M5 3h14v18H5z M8 8h8M8 12h8M8 16h5",
  star: "m12 3 2.8 5.7 6.2.9-4.5 4.4 1 6.2L12 17.3 6.5 20.2l1-6.2L3 9.6l6.2-.9z",
  check: "M5 12l4 4L19 6",
  arrow: "M5 12h14M13 6l6 6-6 6",
  send: "M4 12l16-8-6 16-3-7z",
};
function I({ n, s = 18 }: { n: string; s?: number }) {
  return (
    <svg width={s} height={s} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={1.8} strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <path d={P[n]} />
    </svg>
  );
}

export function Suite() {
  return (
    <>
      <Benefits />
      <Platform />
      <Everything />
      <Steps />
      <Closing />
    </>
  );
}

/* 1. Benefits bento ------------------------------------------------------------------------- */

function Benefits() {
  return (
    <section className="suite sx-sec">
      <div className="wrap">
        <div className="sx-head">
          <span className="sx-eyebrow">Why Scalency</span>
          <h2 className="sx-h2">
            <span className="sx-blue">Automate</span>, <span className="sx-blue">manage</span> and <span className="sx-blue">scale</span>
            <br />
            every customer conversation
          </h2>
          <p className="sx-lead">Answer routine questions in seconds, book the right ones straight in, and give your team one calm place to work.</p>
        </div>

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
                <span>Yes, we&apos;re open Saturday 9 to 1. I have 10:30 or 11:15 free. Which suits you?</span>
                <span className="sx-ai">
                  <I n="spark" s={12} />
                </span>
              </div>
              <span className="sx-time">AI reply · 12 seconds</span>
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

/* 2. The platform, in four views ------------------------------------------------------------ */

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
        <div className="sx-head">
          <span className="sx-eyebrow sx-eyebrow-dark">The platform</span>
          <h2 className="sx-h2">One platform for every customer conversation</h2>
          <p className="sx-lead">Your CRM, inbox, AI setter, calendar and phone, working together instead of five tools that don&apos;t talk.</p>
        </div>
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
      <span className="sx-ex sx-ex-in">Example</span>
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
            return <span key={i} className={hit ? "sx-ev" : "sx-slot"}>{hit ? hit[1] : ""}</span>;
          })}
        </div>
      ))}
    </div>
  );
}
function PhoneMock() {
  return (
    <div className="sx-pad">
      {[
        ["Outgoing", "Amara M.", "4m 12s", true],
        ["Missed", "+44 7700 900123", "", false],
        ["Incoming", "Kofi B.", "2m 40s", true],
      ].map(([d, n, t, rec]) => (
        <div key={String(n)} className="sx-call">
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
          {rec ? <span className="sx-wave" aria-hidden="true">{Array.from({ length: 22 }).map((_, i) => <i key={i} style={{ height: `${20 + ((i * 37) % 70)}%` }} />)}</span> : <span className="sx-wave" />}
        </div>
      ))}
    </div>
  );
}

/* 3. Everything included ---------------------------------------------------------------------- */

const ALL: [string, string, string][] = [
  ["chat", "Shared inbox", "Texts, emails and calls in one thread per person."],
  ["spark", "AI setter", "Replies to new leads in seconds and books them in."],
  ["users", "Contacts and companies", "Every detail, note and conversation in one record."],
  ["pipe", "Pipelines", "See every deal by stage and what to do next."],
  ["cal", "Calendar and booking pages", "Team calendars, reminders and real meeting links."],
  ["phone", "Business phone", "Numbers, browser calls and recordings."],
  ["zap", "Workflows", "Follow-ups, tags and tasks that run on their own."],
  ["form", "Forms and funnels", "Capture leads and send them straight into the CRM."],
  ["shield", "Roles and test mode", "Control who sees what, and test safely before going live."],
];

function Everything() {
  return (
    <section className="suite sx-sec">
      <div className="wrap">
        <div className="sx-head sx-head-left">
          <span className="sx-eyebrow">Everything included</span>
          <h2 className="sx-h2">
            Your whole <span className="sx-blue">front office</span>, in one place
          </h2>
        </div>
        <div className="sx-grid">
          {ALL.map(([ic, t, d]) => (
            <div key={t} className="sx-feat">
              <span className="sx-fi">
                <I n={ic} />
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

/* 4. Three steps and a start form -------------------------------------------------------------- */

function Steps() {
  return (
    <section className="suite sx-sec sx-soft">
      <div className="wrap">
        <div className="sx-head">
          <span className="sx-eyebrow">Quick and easy</span>
          <h2 className="sx-h2">
            Get running in <span className="sx-blue">3 easy steps</span>
          </h2>
          <p className="sx-lead">Most businesses are set up in an afternoon. We&apos;re on hand if you&apos;d like help.</p>
        </div>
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

/* 5. Closing ------------------------------------------------------------------------------------ */

function Closing() {
  return (
    <section className="suite sx-sec sx-close">
      <div className="wrap">
        <h2 className="sx-h2">Ready to put your customer conversations on autopilot?</h2>
        <div className="sx-ctas">
          <a href="/signup" className="sx-btn sx-btn-p">
            Get started
          </a>
          <a href="#faq" className="sx-btn sx-btn-s">
            Read the FAQ
          </a>
        </div>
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
