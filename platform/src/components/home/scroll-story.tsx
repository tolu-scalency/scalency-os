"use client";

import { useEffect, useRef, useState } from "react";
import "./scroll-story.css";

// The homepage's scroll story: an app window that grows to fill the screen, cards that fan out one
// step at a time, then each feature sliding up over the last. Progress is written straight to CSS
// variables, so scrolling never re-renders React. With reduced motion, everything simply stacks.

/** Writes how far the reader has scrolled through `el` (0 to 1) to its --p variable. */
function useProgress<T extends HTMLElement>(onStep?: (p: number) => void) {
  const ref = useRef<T>(null);
  const step = useRef(onStep);
  useEffect(() => {
    step.current = onStep;
  });
  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    let frame = 0;
    const update = () => {
      frame = 0;
      const r = el.getBoundingClientRect();
      const total = r.height - window.innerHeight;
      const p = total > 0 ? Math.min(1, Math.max(0, -r.top / total)) : 0;
      el.style.setProperty("--p", p.toFixed(4));
      step.current?.(p);
    };
    const onScroll = () => {
      if (!frame) frame = requestAnimationFrame(update);
    };
    update();
    window.addEventListener("scroll", onScroll, { passive: true });
    window.addEventListener("resize", onScroll);
    return () => {
      window.removeEventListener("scroll", onScroll);
      window.removeEventListener("resize", onScroll);
      if (frame) cancelAnimationFrame(frame);
    };
  }, []);
  return ref;
}

/** The three parts, used apart on the homepage so the moving sections sit between them. */
export function StoryWindow() {
  return (
    <div className="st">
      <Reveal />
    </div>
  );
}
export function StorySteps() {
  return (
    <div className="st">
      <Steps />
    </div>
  );
}
export function StoryFeatures() {
  return (
    <div className="st">
      <Reel />
    </div>
  );
}

// ------------------------------------------------------------------ 1. The window grows

function Reveal() {
  const ref = useProgress<HTMLElement>();
  return (
    <section ref={ref} className="st-reveal" aria-label="Scalency in one window">
      <div className="st-pin">
        <div className="st-reveal-copy">
          <p className="st-kicker">One platform</p>
          <h2>Your whole business, in one window.</h2>
          <p>Leads, conversations, calls, bookings and follow-up, run from one place, with AI doing the busywork.</p>
        </div>
        <div className="st-window" aria-hidden>
          <AppMock />
        </div>
      </div>
    </section>
  );
}

function AppMock() {
  const rows = [
    { n: "Sarah Mitchell", m: "Is Thursday at 2pm still free?", t: "2m", c: "#0465C7" },
    { n: "James Okafor", m: "AI: I've booked you in for 10:00 tomorrow.", t: "9m", c: "#2FA8EB" },
    { n: "Priya Shah", m: "Can you send the price list?", t: "21m", c: "#64E7EF" },
    { n: "Tom Reed", m: "Missed call, text sent", t: "1h", c: "#0465C7" },
    { n: "Lena Hart", m: "AI: Here are two times that work…", t: "2h", c: "#2FA8EB" },
  ];
  return (
    <div className="st-app">
      <div className="st-app-bar">
        <span />
        <span />
        <span />
        <em>Example</em>
      </div>
      <div className="st-app-body">
        <div className="st-app-rail">
          {Array.from({ length: 7 }, (_, i) => (
            <i key={i} className={i === 2 ? "on" : ""} />
          ))}
        </div>
        <div className="st-app-menu">
          <b>Your business</b>
          {["Home", "Inbox", "Phone", "AI", "Contacts and sales", "Calendar", "Marketing", "Automations"].map((l, i) => (
            <span key={l} className={i === 1 ? "on" : ""}>
              {l}
            </span>
          ))}
        </div>
        <div className="st-app-main">
          <div className="st-app-title">Conversations</div>
          {rows.map((r) => (
            <div key={r.n} className="st-app-row">
              <span className="av" style={{ background: r.c }}>
                {r.n.charAt(0)}
              </span>
              <span className="tx">
                <b>{r.n}</b>
                <span>{r.m}</span>
              </span>
              <span className="tm">{r.t}</span>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}

// ------------------------------------------------------------------ 2. Cards fan out, one step at a time

const STEPS = [
  { title: "Capture", text: "Forms, pages, calls, texts and emails all land in one inbox, with the lead's source attached.", tone: "white" },
  { title: "Answer", text: "Your AI setter replies within a minute, day or night, from what your business actually offers.", tone: "cyan" },
  { title: "Book", text: "It offers real times from your calendar and books the call. Google Meet or Teams is added for you.", tone: "sky" },
  { title: "Follow up", text: "Reminders, no-show texts and follow-ups run by themselves until the lead turns up.", tone: "blue" },
  { title: "See what works", text: "Every booking traced back to the ad, page or form it came from.", tone: "white" },
];

function Steps() {
  const [active, setActive] = useState(0);
  const ref = useProgress<HTMLElement>((p) => {
    const i = Math.min(STEPS.length - 1, Math.floor(p * STEPS.length));
    setActive((a) => (a === i ? a : i));
  });
  return (
    <section ref={ref} className="st-steps" aria-label="How Scalency works" style={{ ["--n" as string]: STEPS.length }}>
      <div className="st-pin">
        <div className="st-steps-head rv">
          <p className="st-kicker">How it works</p>
          <h2>From enquiry to booked call, without the chasing.</h2>
        </div>
        <ol className="st-cards">
          {STEPS.map((s, i) => (
            <li key={s.title} className={`st-card st-${s.tone} ${i === active ? "on" : ""} ${i < active ? "past" : ""}`} style={{ ["--i" as string]: i }}>
              <span className="st-num">{String(i + 1).padStart(2, "0")}</span>
              <h3>{s.title}</h3>
              <p>{s.text}</p>
            </li>
          ))}
        </ol>
        <div className="st-dots" aria-hidden>
          {STEPS.map((s, i) => (
            <span key={s.title} className={i === active ? "on" : ""} />
          ))}
        </div>
      </div>
    </section>
  );
}

// ------------------------------------------------------------------ 3. Features slide up, one over the other

const FEATURES: { kicker: string; title: string; text: string; points: string[]; mock: "inbox" | "ai" | "phone" | "calendar" | "flow" | "pages" }[] = [
  { kicker: "Inbox", title: "Every conversation in one place.", text: "Email, texts and AI chats in one thread per person. Assign, reply, or let the AI handle it.", points: ["One thread per person", "Team chat beside it", "The AI steps back when you reply"], mock: "inbox" },
  { kicker: "AI setter", title: "Answers and books, around the clock.", text: "Trained on your business in minutes. It listens first, qualifies the lead, then offers times from your calendar.", points: ["Replies within a minute", "Hands over when a person should step in", "Test it in a chat before it goes live"], mock: "ai" },
  { kicker: "Phone", title: "Call from any page.", text: "A dialler that floats over your work, with recording on by default and the outcome saved on the contact.", points: ["Record every call, or choose per call", "Notes and outcome after each call", "Numbers in the countries you sell to"], mock: "phone" },
  { kicker: "Calendar", title: "Booking pages that fill your diary.", text: "One person or round robin, with questions, buffers and reminders. Google and Outlook stay in sync.", points: ["Google Meet and Teams links", "Reminders and no-show follow-up", "Embed on any website"], mock: "calendar" },
  { kicker: "Automations", title: "Follow-up that runs itself.", text: "Build workflows on a canvas, or describe one in plain English and the AI builds it for you to check.", points: ["Waits, conditions and branches", "Texts, emails, tasks and tags", "Ready-made templates"], mock: "flow" },
  { kicker: "Pages and forms", title: "Pages that turn visitors into leads.", text: "Websites, funnels and forms on your own domain, with every answer going straight into the pipeline.", points: ["Your own domain", "Forms linked to the pipeline", "QR codes and tracking"], mock: "pages" },
];

function Reel() {
  const ref = useProgress<HTMLElement>();
  return (
    <section ref={ref} id="platform" className="st-reel" aria-label="The platform" style={{ ["--n" as string]: FEATURES.length }}>
      <div className="st-pin">
        <div className="st-reel-stack">
          {FEATURES.map((f, i) => (
            <article key={f.kicker} className="st-panel" style={{ ["--i" as string]: i }}>
              <div className="st-panel-copy">
                <p className="st-kicker">{f.kicker}</p>
                <h3>{f.title}</h3>
                <p>{f.text}</p>
                <ul>
                  {f.points.map((pt) => (
                    <li key={pt}>{pt}</li>
                  ))}
                </ul>
              </div>
              <div className="st-panel-art" aria-hidden>
                <Mock kind={f.mock} />
              </div>
            </article>
          ))}
        </div>
      </div>
    </section>
  );
}

function Mock({ kind }: { kind: (typeof FEATURES)[number]["mock"] }) {
  if (kind === "inbox")
    return (
      <div className="mk">
        <div className="mk-head">Conversations <em>Example</em></div>
        {["Is Thursday still free?", "Thanks, see you then", "Can I bring a friend?"].map((m, i) => (
          <div key={m} className="mk-row">
            <span className="av" style={{ background: ["#0465C7", "#2FA8EB", "#64E7EF"][i] }} />
            <span className="ln" style={{ width: `${70 - i * 12}%` }}>{m}</span>
          </div>
        ))}
      </div>
    );
  if (kind === "ai")
    return (
      <div className="mk mk-chat">
        <div className="mk-head">AI setter <em>Example</em></div>
        <p className="in">Hi, do you have anything this week?</p>
        <p className="out">Yes. What would you like help with, so I can find the right slot?</p>
        <p className="in">A consultation, ideally Thursday.</p>
        <p className="out">Thursday at 10:00 or 14:30. Which suits you?</p>
      </div>
    );
  if (kind === "phone")
    return (
      <div className="mk mk-phone">
        <div className="mk-head">On a call <em>Example</em></div>
        <div className="big">04:12</div>
        <div className="rec">● Recording</div>
        <div className="keys">
          {["Mute", "Keypad", "Stop rec", "End"].map((k) => (
            <span key={k} className={k === "End" ? "end" : ""}>{k}</span>
          ))}
        </div>
      </div>
    );
  if (kind === "calendar")
    return (
      <div className="mk mk-cal">
        <div className="mk-head">Pick a time <em>Example</em></div>
        <div className="grid">
          {Array.from({ length: 14 }, (_, i) => (
            <span key={i} className={i === 9 ? "on" : [2, 5, 11].includes(i) ? "has" : ""}>{i + 8}</span>
          ))}
        </div>
        <div className="slots">
          {["09:30", "10:00", "14:30"].map((t, i) => (
            <span key={t} className={i === 1 ? "on" : ""}>{t}</span>
          ))}
        </div>
      </div>
    );
  if (kind === "flow")
    return (
      <div className="mk mk-flow">
        <div className="mk-head">Workflow <em>Example</em></div>
        {["Form submitted", "Wait 10 minutes", "Send a text", "If no reply: add a call task"].map((s, i) => (
          <div key={s} className="node">
            <span>{i + 1}</span>
            {s}
          </div>
        ))}
      </div>
    );
  return (
    <div className="mk mk-page">
      <div className="mk-head">yourbusiness.com <em>Example</em></div>
      <div className="hero" />
      <div className="ln" style={{ width: "70%" }} />
      <div className="ln" style={{ width: "48%" }} />
      <div className="form">
        <span />
        <span />
        <b>Book a call</b>
      </div>
    </div>
  );
}
