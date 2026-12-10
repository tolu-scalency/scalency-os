import type { Metadata } from "next";
import { FlowEngine } from "@/components/home/flow-engine";
import { AiShowcase } from "@/components/home/ai-showcase";
import { StorySteps, StoryWindow } from "@/components/home/scroll-story";
import { HomeMotion } from "@/components/home/home-motion";
import { SiteMotion } from "@/components/home/site-motion";
import { AuditForm } from "@/components/uk/audit-form";
import "@/components/home/home.css";
import "@/components/home/hero.css";
import "@/components/uk/uk.css";

// scalency.co.uk: the UK site. Every button books a free 30-minute audit call with Tolu, where a
// business finds the bottlenecks costing it customers. The app and login stay on os.scalency.us.
//
// Netlify settings: NEXT_PUBLIC_AUDIT_BOOKING_URL = the Scalency booking page for the audit call
// (shown on this page; without it, a request form is shown instead), SITE_LEADS_ACCOUNT_ID = the
// workspace that receives audit requests.

export const metadata: Metadata = {
  title: { absolute: "Scalency · Free business audit for UK businesses" },
  description: "Book a free 30-minute audit call. We find the bottlenecks costing your business customers and show you how to fix them with AI.",
  alternates: { canonical: "https://www.scalency.co.uk" },
};

const APP = process.env.NEXT_PUBLIC_APP_URL || "https://os.scalency.us";
const BOOKING = process.env.NEXT_PUBLIC_AUDIT_BOOKING_URL || "";
const PHONE = "07362 282375";
const TEL = "+447362282375";
const BOOK = "#book";

const LOOK_AT = [
  { t: "Where your leads come from", d: "Which channels bring enquiries, and which ones you're paying for but not hearing from." },
  { t: "How fast you reply", d: "How long a new enquiry waits for an answer, in the day, in the evening and at weekends." },
  { t: "What happens after the first reply", d: "Follow-up, quotes, reminders and no-shows: where people drop off and stop answering." },
  { t: "Where your team's time goes", d: "The admin and chasing that takes hours each week and could run by itself." },
  { t: "The tools you pay for", d: "What overlaps, what isn't used, and what could live in one place." },
  { t: "What AI can take off your plate", d: "Replies, booking, follow-up and reporting that AI can handle today, safely." },
];

const STEPS = [
  { n: "01", t: "Book a 30-minute slot", d: "Pick a time that suits you. The call is on Google Meet, so there's nothing to install." },
  { n: "02", t: "We look at your bottlenecks together", d: "You talk us through how enquiries come in and get handled. We ask the questions and take the notes." },
  { n: "03", t: "You get your free audit", d: "Your top bottlenecks, what they're likely costing you, and a simple plan to fix them, whether or not you work with us." },
];

const FAQ = [
  { q: "Is the audit really free?", a: "Yes. There's no cost and no obligation. If Scalency is a good fit we'll tell you how it would work; if not, you keep the plan." },
  { q: "Who will I speak to?", a: "Tolu, Scalency's founder. You'll speak to a person, not a sales script." },
  { q: "What kind of businesses is it for?", a: "Any UK business that gets enquiries and books calls, quotes, visits or appointments: service businesses, trades, clinics, agencies, coaches, consultants and local businesses." },
  { q: "What should I have ready?", a: "A rough idea of how many enquiries you get each week, where they come from, and who answers them. That's all." },
  { q: "Do I need to change my systems?", a: "No. The audit looks at what you have now. If you go ahead later, Scalency can run alongside your current tools while you test it." },
  { q: "What happens to my details?", a: "We only use them to arrange and prepare for your call. We don't sell or share them." },
];

export default function UkHome() {
  return (
    <div className="uk">
      <SiteMotion />
      <HomeMotion />

      <header className="uk-top">
        <div className="uk-wrap uk-top-in">
          <a href="#top" className="uk-logo" aria-label="Scalency">
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img src="/brand/wordmark.png" alt="Scalency" width={130} height={33} />
          </a>
          <nav className="uk-nav" aria-label="Main">
            <a href="#audit">The audit</a>
            <a href="#how">How it works</a>
            <a href="#faq">FAQ</a>
          </nav>
          <div className="uk-top-cta">
            <a href={`${APP}/login`} className="uk-login">Log in</a>
            <a href={BOOK} className="uk-btn uk-btn-sm">Book a free audit</a>
          </div>
        </div>
      </header>

      <section id="top" className="uk-hero">
        <div className="uk-glow" aria-hidden>
          <span />
          <span />
          <span />
        </div>
        <div className="uk-wrap uk-hero-in">
          <div className="uk-hero-copy rv">
            <p className="uk-kicker">Free for UK businesses</p>
            <h1>
              Find the bottlenecks <span>costing you customers.</span>
            </h1>
            <p className="uk-lead">Book a free 30-minute audit call. We look at how you get, answer and follow up enquiries, show you where people are slipping away, and how to fix it with AI.</p>
            <div className="uk-ctas">
              <a href={BOOK} className="uk-btn">Book your free audit call</a>
              <a href="#audit" className="uk-btn-ghost">What we look at</a>
            </div>
            <ul className="uk-ticks">
              <li>30 minutes</li>
              <li>Google Meet</li>
              <li>No obligation</li>
              <li>No card needed</li>
            </ul>
          </div>
          <div className="uk-card rv" aria-hidden>
            <div className="uk-card-head">
              <span className="uk-dot" />
              Your free audit
              <em>Example</em>
            </div>
            {["How fast new enquiries get a reply", "Evenings and weekends", "Follow-up after the first message", "No-shows and reminders", "Time spent chasing", "What AI can take over"].map((t, i) => (
              <div key={t} className="uk-check" style={{ animationDelay: `${0.6 + i * 0.45}s` }}>
                <span className="uk-box" />
                {t}
              </div>
            ))}
            <div className="uk-card-foot">
              <span className="uk-av">T</span>
              <span>
                <b>With Tolu</b>
                Founder, Scalency
              </span>
            </div>
          </div>
        </div>
      </section>

      <FlowEngine />

      <section id="audit" className="uk-sec">
        <div className="uk-wrap">
          <div className="uk-head rv">
            <p className="uk-kicker">The audit</p>
            <h2>What we look at on your call</h2>
            <p>Thirty minutes, six areas. Most businesses find at least one place they&apos;re losing customers without knowing it.</p>
          </div>
          <div className="uk-grid">
            {LOOK_AT.map((x, i) => (
              <article key={x.t} className="uk-tile rv">
                <span className="uk-num">{String(i + 1).padStart(2, "0")}</span>
                <h3>{x.t}</h3>
                <p>{x.d}</p>
              </article>
            ))}
          </div>
          <div className="uk-get rv">
            <h3>What you get, free</h3>
            <ul>
              <li>Your top bottlenecks, in plain English</li>
              <li>What they&apos;re likely costing you each month</li>
              <li>A simple plan to fix them, step by step</li>
              <li>An honest view on whether Scalency would help</li>
            </ul>
            <a href={BOOK} className="uk-btn">Book your free audit call</a>
          </div>
        </div>
      </section>

      <StoryWindow />
      <StorySteps />
      <AiShowcase cta={{ href: BOOK, label: "Book your free audit call" }} />

      <section id="how" className="uk-sec uk-tint">
        <div className="uk-wrap">
          <div className="uk-head rv">
            <p className="uk-kicker">How it works</p>
            <h2>Three steps, thirty minutes</h2>
          </div>
          <ol className="uk-steps">
            {STEPS.map((s) => (
              <li key={s.n} className="rv">
                <span>{s.n}</span>
                <h3>{s.t}</h3>
                <p>{s.d}</p>
              </li>
            ))}
          </ol>
        </div>
      </section>

      <section id="book" className="uk-sec">
        <div className="uk-wrap uk-book">
          <div className="uk-book-copy rv">
            <p className="uk-kicker">Book your call</p>
            <h2>Pick a time for your free audit</h2>
            <p>30 minutes on Google Meet with Tolu, Scalency&apos;s founder. You&apos;ll leave with your bottlenecks and a plan, whatever you decide.</p>
            <p className="uk-call">
              Prefer to talk now? Call <a href={`tel:${TEL}`}>{PHONE}</a>
            </p>
          </div>
          <div className="uk-book-box rv">
            {BOOKING ? <iframe title="Book your free audit call" src={`${BOOKING}${BOOKING.includes("?") ? "&" : "?"}embed=1`} className="uk-frame" loading="lazy" /> : <AuditForm />}
          </div>
        </div>
      </section>

      <section id="faq" className="uk-sec uk-tint">
        <div className="uk-wrap uk-faq">
          <div className="uk-head rv">
            <p className="uk-kicker">FAQ</p>
            <h2>Questions, answered</h2>
          </div>
          <div className="uk-qs">
            {FAQ.map((f) => (
              <details key={f.q}>
                <summary>{f.q}</summary>
                <p>{f.a}</p>
              </details>
            ))}
          </div>
        </div>
      </section>

      <section className="uk-final">
        <div className="uk-wrap">
          <div className="uk-final-box rv">
            <h2>Stop losing customers you never hear about.</h2>
            <p>Book a free 30-minute audit and see exactly where enquiries slip away.</p>
            <a href={BOOK} className="uk-btn uk-btn-white">Book your free audit call</a>
          </div>
        </div>
      </section>

      <footer className="uk-foot">
        <div className="uk-wrap uk-foot-in">
          <div>
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img src="/brand/wordmark-white.png" alt="Scalency" width={118} height={30} />
            <p>Leads, conversations, calls and bookings in one place, with AI that answers every enquiry.</p>
          </div>
          <div>
            <b>Contact</b>
            <a href={`tel:${TEL}`}>{PHONE}</a>
            <a href={BOOK}>Book a free audit</a>
            <a href={`${APP}/login`}>Log in</a>
          </div>
          <div>
            <b>SCALENCY LTD</b>
            <span>28 City Road</span>
            <span>London EC1V 2NX</span>
            <span>Company number 16598785</span>
          </div>
        </div>
        <div className="uk-wrap uk-foot-base">© {new Date().getFullYear()} SCALENCY LTD. All rights reserved.</div>
      </footer>
    </div>
  );
}
