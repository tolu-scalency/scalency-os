import type { Metadata } from "next";
import Link from "next/link";
import { SiteFooter, SiteHeader } from "@/components/site/chrome";
import { AddOns, Faq, Newsletter, PricingTable, Wordmark } from "@/components/home/suite";

export const metadata: Metadata = {
  title: { absolute: "Pricing · Scalency" },
  description: "Simple plans for the Scalency CRM, AI setter, calendar and business phone.",
};

export default function PricingPage() {
  return (
    <>
      <SiteHeader current="pricing" />
      <main className="suite">
        <section className="sx-page-hero">
          <div className="wrap">
            <span className="sx-eyebrow">Pricing</span>
            <h1>Simple plans that grow with you</h1>
            <p>Start with the CRM, then add the AI setter, phone and more when you&apos;re ready. Every workspace starts in test mode.</p>
          </div>
        </section>
        <section className="sx-sec" style={{ paddingTop: 0 }}>
          <div className="wrap">
            <PricingTable />
            <AddOns />
            <p className="sx-more">
              Not sure which plan fits? <Link href="/#contact">Talk to us</Link>
            </p>
          </div>
        </section>
        <section className="sx-sec sx-soft">
          <div className="wrap">
            <Faq />
          </div>
        </section>
        <Newsletter />
      </main>
      <SiteFooter />
      <Wordmark />
    </>
  );
}
