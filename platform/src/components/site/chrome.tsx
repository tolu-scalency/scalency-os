import Link from "next/link";
import { FEATURES } from "@/lib/site/features";
import "@/components/home/suite.css";

// Header and footer for the website's own pages (pricing, features), matching the homepage.

export function SiteHeader({ current }: { current?: string }) {
  return (
    <header className="suite sx-topbar">
      <div className="wrap sx-topbar-in">
        <Link href="/" className="sx-brand">
          <i aria-hidden="true" />
          scalency
        </Link>
        <nav aria-label="Site" className="sx-topnav">
          <Link href="/features/ai-setter" aria-current={current === "features" ? "page" : undefined}>
            Features
          </Link>
          <Link href="/pricing" aria-current={current === "pricing" ? "page" : undefined}>
            Pricing
          </Link>
          <Link href="/#faq">FAQ</Link>
          <Link href="/#contact">Contact</Link>
        </nav>
        <div className="sx-topright">
          <Link href="/login">Log in</Link>
          <Link href="/signup" className="sx-btn sx-btn-p" style={{ minHeight: 42, padding: "0 18px", fontSize: 14 }}>
            Get started
          </Link>
        </div>
      </div>
    </header>
  );
}

export function SiteFooter() {
  return (
    <footer className="suite sx-foot">
      <div className="wrap">
        <div className="sx-foot-in">
          <div>
            <span className="sx-brand" style={{ color: "#FFFFFF" }}>
              <i aria-hidden="true" />
              scalency
            </span>
            <p style={{ maxWidth: 280, fontSize: 14, lineHeight: 1.6 }}>Helping businesses scale with efficiency.</p>
          </div>
          <div>
            <b>Product</b>
            {FEATURES.map((f) => (
              <Link key={f.slug} href={`/features/${f.slug}`}>
                {f.name}
              </Link>
            ))}
          </div>
          <div>
            <b>Company</b>
            <Link href="/pricing">Pricing</Link>
            <Link href="/#faq">FAQ</Link>
            <Link href="/#contact">Contact</Link>
          </div>
          <div>
            <b>Account</b>
            <Link href="/login">Log in</Link>
            <Link href="/signup">Create an account</Link>
          </div>
        </div>
        <small>© 2026 Scalency LTD. Registered in England and Wales.</small>
      </div>
    </footer>
  );
}
