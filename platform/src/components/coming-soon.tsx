import Link from "next/link";
import type { Metadata } from "next";
import { Icon } from "@/components/icon";
import { Page } from "@/components/ui";
import { FEATURES, type Feature } from "@/lib/features";

export function comingSoonMetadata(key: string): Metadata {
  return { title: FEATURES[key]?.title ?? "Coming soon" };
}

/** A preview of a feature on the roadmap: what it will do, and what to use in the meantime. */
export function ComingSoon({ feature: key, bare = false }: { feature: string; bare?: boolean }) {
  const f = FEATURES[key];
  if (!f) return null;
  return <ComingSoonView f={f} bare={bare} />;
}

export function ComingSoonView({ f, bare = false }: { f: Feature; bare?: boolean }) {
  const Wrap = bare ? Bare : Page;
  return (
    <Wrap>
      <section className="card p-6 sm:p-8">
        <div className="flex flex-wrap items-start gap-4">
          <span className="inline-flex h-10 w-10 flex-none items-center justify-center rounded-lg border border-line bg-white text-[#475467]">
            <Icon name={f.icon} size={18} />
          </span>
          <div className="min-w-0 flex-1">
            <div className="flex flex-wrap items-center gap-2">
              <h1 className="text-[20px] font-semibold tracking-[-0.02em]">{f.title}</h1>
              <span className="rounded-md bg-surface px-2 py-0.5 text-[11.5px] font-medium text-muted ring-1 ring-line">In development</span>
            </div>
            <p className="mt-1 max-w-[560px] text-[14px] leading-relaxed text-muted">{f.tagline}</p>
          </div>
          {f.meanwhile && (
            <Link href={f.meanwhile.href} className="btn-ghost inline-flex h-9 items-center gap-1.5 rounded-lg px-3.5 text-[13px] font-medium">
              For now: {f.meanwhile.label} <Icon name="arrowRight" size={14} />
            </Link>
          )}
        </div>
        <div className="mt-6 border-t border-line pt-5">
          <div className="text-[12px] font-medium text-faint">What it will do</div>
          <ul className="mt-3 grid gap-2.5 sm:grid-cols-3">
            {f.points.map((p) => (
              <li key={p.title} className="flex items-start gap-2 text-[13.5px] text-navy">
                <Icon name="check" size={15} className="mt-0.5 flex-none text-brand" />
                <span>
                  {p.title}
                  {p.text && <span className="block text-[12.5px] text-muted">{p.text}</span>}
                </span>
              </li>
            ))}
          </ul>
        </div>
      </section>
    </Wrap>
  );
}

function Bare({ children }: { children: React.ReactNode }) {
  return <div className="flex flex-col gap-5">{children}</div>;
}
