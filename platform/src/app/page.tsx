import type { Metadata } from "next";
import { homeHtml } from "@/components/home/home-html";
import { SiteMotion } from "@/components/home/site-motion";
import { AskLauncher } from "@/components/home/ask-launcher";
import { HomeMotion } from "@/components/home/home-motion";
import { StoryFeatures, StorySteps, StoryWindow } from "@/components/home/scroll-story";
import { FlowEngine } from "@/components/home/flow-engine";
import { GrowthEngine } from "@/components/home/growth-engine";
import { AiShowcase } from "@/components/home/ai-showcase";
import { Contact, Faq } from "@/components/home/suite";
import "@/components/home/home.css";
import "@/components/home/hero.css";
import "@/components/home/suite.css";

// The public homepage at os.scalency.us. "Get started" goes to /signup, "Log in" to /login.
export const metadata: Metadata = {
  title: { absolute: "Scalency · Leads, conversations, calls and bookings in one place" },
  description: "Scalency brings your leads, inbox, phone, calendar and follow-up into one place, with an AI setter that answers every enquiry and books the call.",
};

// The approved hero and industry strip, then scroll-story parts with the moving sections between
// them: every channel flowing in, the app window growing, the two engines, the steps fanning out,
// the AI front desk (live chat, feed, features), then each feature sliding up. Then the FAQ, a
// contact form, and the closing call to action and footer.
const sectionAt: number[] = [];
for (let i = homeHtml.indexOf("<section"); i >= 0; i = homeHtml.indexOf("<section", i + 1)) sectionAt.push(i);
const WHY_AT = sectionAt[2] ?? -1;
const FAQ_AT = homeHtml.indexOf('<section id="faq"');
const AFTER_FAQ = FAQ_AT >= 0 ? homeHtml.indexOf("<section", FAQ_AT + 10) : -1;
const ok = WHY_AT > 0 && AFTER_FAQ > WHY_AT;

/** Wording fixes on the approved markup: Scalency is for any business, and test mode isn't a selling point. */
function tidy(html: string) {
  return html
    .replace('<a class="nl" href="#front-desk">AI front desk</a><a class="nl" href="#features">Features</a><a class="nl" href="#ai-features">AI system</a><a class="nl" href="#how">How it works</a><a class="nl" href="#integrations">Integrations</a><a class="nl" href="#faq">FAQ</a>', '<a class="nl" href="#front-desk">AI front desk</a><a class="nl" href="#platform">Platform</a><a class="nl" href="/pricing">Pricing</a><a class="nl" href="#faq">FAQ</a>')
    .replace(/TEST MODE BEFORE GO-LIVE/g, "AI BUILT IN")
    .replace(/TEST MODE INCLUDED/g, "AI BUILT IN")
    .replace(/BUILT IN THE UK/g, "FOR ANY BUSINESS");
}

const head = ok ? tidy(homeHtml.slice(0, WHY_AT)) + "</div>" : tidy(homeHtml);
const bottom = ok ? '<div class="site">' + tidy(homeHtml.slice(AFTER_FAQ)) : "";

export default function Home() {
  return (
    <>
      <SiteMotion />
      <HomeMotion />
      <div dangerouslySetInnerHTML={{ __html: head }} />
      {ok && <FlowEngine />}
      {ok && <StoryWindow />}
      {ok && <GrowthEngine />}
      {ok && <StorySteps />}
      {ok && <AiShowcase />}
      {ok && <StoryFeatures />}
      {ok && (
        <section id="faq" className="suite sx-sec">
          <div className="wrap">
            <Faq />
          </div>
        </section>
      )}
      {ok && <Contact />}
      {bottom && <div dangerouslySetInnerHTML={{ __html: bottom }} />}
      <AskLauncher />
    </>
  );
}
