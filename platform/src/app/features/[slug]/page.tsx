import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { SiteFooter, SiteHeader } from "@/components/site/chrome";
import { Newsletter, Wordmark } from "@/components/home/suite";
import { feature, FEATURES } from "@/lib/site/features";

export function generateStaticParams() {
  return FEATURES.map((f) => ({ slug: f.slug }));
}

export async function generateMetadata({ params }: { params: Promise<{ slug: string }> }): Promise<Metadata> {
  const f = feature((await params).slug);
  return f ? { title: { absolute: `${f.name} · Scalency` }, description: f.lead } : {};
}

export default async function FeaturePage({ params }: { params: Promise<{ slug: string }> }) {
  const f = feature((await params).slug);
  if (!f) notFound();
  return (
    <>
      <SiteHeader current="features" />
      <main className="suite">
        <section className="sx-page-hero">
          <div className="wrap">
            <span className="sx-eyebrow">{f.name}</span>
            <h1>{f.title}</h1>
            <p>{f.lead}</p>
            <div className="sx-page-ctas">
              <Link href="/signup" className="sx-btn sx-btn-p">
                Get started
              </Link>
              <Link href="/#contact" className="sx-btn sx-btn-s">
                Ask for a demo
              </Link>
            </div>
          </div>
        </section>
        <section className="sx-sec" style={{ paddingTop: 20 }}>
          <div className="wrap">
            <div className="sx-points">
              {f.points.map(([t, d], i) => (
                <div key={t} className="sx-point">
                  <i>{i + 1}</i>
                  <b>{t}</b>
                  <span>{d}</span>
                </div>
              ))}
            </div>
          </div>
        </section>
        <section className="sx-sec sx-soft">
          <div className="wrap">
            <div className="sx-head">
              <span className="sx-eyebrow">How it works</span>
              <h2 className="sx-h2 sx-h2-sm">Up and running in three steps</h2>
            </div>
            <div className="sx-steps" style={{ gridTemplateColumns: "1fr", maxWidth: 560, margin: "48px auto 0" }}>
              <ol>
                {f.steps.map((s, i) => (
                  <li key={s}>
                    <span className="sx-n">{i + 1}</span>
                    <span>
                      <b>{s}</b>
                    </span>
                  </li>
                ))}
              </ol>
            </div>
          </div>
        </section>
        <section className="sx-sec">
          <div className="wrap">
            <span className="sx-eyebrow">More of Scalency</span>
            <div className="sx-other">
              {FEATURES.filter((x) => x.slug !== f.slug).map((x) => (
                <Link key={x.slug} href={`/features/${x.slug}`}>
                  {x.name}
                </Link>
              ))}
            </div>
          </div>
        </section>
        <Newsletter />
      </main>
      <SiteFooter />
      <Wordmark />
    </>
  );
}
