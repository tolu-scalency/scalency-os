import Link from "next/link";
import type { ReactNode } from "react";
import { Icon, type IconName } from "./icon";

// Small building blocks shared by every screen.

export type Tone = "blue" | "violet" | "orange" | "green" | "pink" | "red" | "grey";

const tileTone: Record<Tone, string> = {
  blue: "",
  violet: "tile-violet",
  orange: "tile-orange",
  green: "tile-green",
  pink: "tile-pink",
  red: "tile-red",
  grey: "tile-grey",
};

/** A gradient square with an icon inside. */
export function Tile({ icon, tone = "blue", size = 36, iconSize }: { icon: IconName; tone?: Tone; size?: number; iconSize?: number }) {
  return (
    <span className={`tile ${tileTone[tone]}`} style={{ width: size, height: size, borderRadius: Math.round(size * 0.3) }}>
      <Icon name={icon} size={iconSize ?? Math.round(size * 0.44)} />
    </span>
  );
}

export type PillTone = "blue" | "green" | "amber" | "red" | "neutral";

const pillTone: Record<PillTone, string> = {
  blue: "bg-chip text-brand",
  green: "bg-ok-bg text-ok",
  amber: "bg-warn-bg text-warn",
  red: "bg-bad-bg text-bad",
  neutral: "bg-surface text-muted border border-line",
};

export function Pill({ tone = "blue", mono = false, children }: { tone?: PillTone; mono?: boolean; children: ReactNode }) {
  return (
    <span
      className={`inline-flex h-6 items-center gap-1.5 whitespace-nowrap rounded-full px-2.5 text-[11.5px] font-medium ${pillTone[tone]} ${mono ? "font-mono text-[10.5px] tracking-wide" : ""}`}
    >
      {children}
    </span>
  );
}

// Soft, neutral initials, like a contact card. A hint of colour only tells people apart.
const avatarTone: Record<Tone, string> = {
  blue: "bg-[#eef1f5] text-[#344054]",
  violet: "bg-[#f0eff8] text-[#3e3a6b]",
  orange: "bg-[#f8f1ea] text-[#6b4a2b]",
  green: "bg-[#ecf5ef] text-[#245a3a]",
  pink: "bg-[#f7eef4] text-[#6b2f55]",
  red: "bg-[#f8eeee] text-[#7a2a2a]",
  grey: "bg-[#eef0f3] text-[#475467]",
};

export function Avatar({ initials, tone = "blue", size = 36 }: { initials: string; tone?: Tone; size?: number }) {
  return (
    <span
      className={`inline-flex flex-none items-center justify-center rounded-full font-semibold ring-1 ring-black/[0.04] ${avatarTone[tone]}`}
      style={{ width: size, height: size, fontSize: Math.max(10, Math.round(size * 0.34)) }}
      aria-hidden
    >
      {initials}
    </span>
  );
}

type ButtonProps = {
  children: ReactNode;
  href?: string;
  variant?: "primary" | "secondary";
  icon?: IconName;
  iconRight?: IconName;
  size?: "sm" | "md";
  className?: string;
  label?: string;
};

/** A button, or a link styled as one when `href` is given. */
export function Button({ children, href, variant = "secondary", icon, iconRight, size = "md", className = "", label }: ButtonProps) {
  const base = `inline-flex items-center justify-center gap-2 whitespace-nowrap rounded-[11px] font-semibold ${
    size === "sm" ? "min-h-9 px-3 text-[13px]" : "min-h-10 px-4 text-[13.5px]"
  }`;
  const look =
    variant === "primary"
      ? "btn-primary"
      : "btn-ghost";
  const content = (
    <>
      {icon && <Icon name={icon} size={15} />}
      {children}
      {iconRight && <Icon name={iconRight} size={15} />}
    </>
  );
  if (href) {
    return (
      <Link href={href} className={`${base} ${look} ${className}`} aria-label={label}>
        {content}
      </Link>
    );
  }
  return (
    <button type="button" className={`${base} ${look} ${className}`} aria-label={label}>
      {content}
    </button>
  );
}

/** Title block at the top of each screen. */
export function PageHeader({ title, subtitle, actions }: { eyebrow?: string; title: ReactNode; subtitle?: ReactNode; actions?: ReactNode }) {
  return (
    <div className="flex flex-wrap items-end justify-between gap-4">
      <div className="min-w-0">
        <h1 className="text-[24px] font-semibold leading-tight tracking-[-0.025em]">{title}</h1>
        {subtitle && <div className="mt-1 max-w-[640px] text-[14px] leading-relaxed text-muted">{subtitle}</div>}
      </div>
      {actions && <div className="flex flex-wrap items-center gap-2">{actions}</div>}
    </div>
  );
}

/** The padded column every page sits in. */
export function Page({ children, wide = false }: { children: ReactNode; wide?: boolean }) {
  return <main className={`fade-in mx-auto flex w-full flex-col gap-6 px-4 pb-14 pt-3 sm:px-8 sm:pt-4 ${wide ? "" : "max-w-[1440px]"}`}>{children}</main>;
}

/** Segmented control. Visual only for now. */
export function Segmented({ options, active, mono = false }: { options: string[]; active: string; mono?: boolean }) {
  return (
    <div className="inline-flex flex-wrap rounded-[11px] border border-line bg-surface p-[3px]" role="tablist">
      {options.map((o) => (
        <span
          key={o}
          role="tab"
          aria-selected={o === active}
          className={`rounded-lg px-3 py-1.5 ${mono ? "font-mono text-[11px]" : "text-[12.5px]"} ${
            o === active ? "border border-line-strong bg-white text-navy shadow-sm" : "border border-transparent text-muted"
          }`}
        >
          {o}
        </span>
      ))}
    </div>
  );
}

/** A tiny line chart for stat cards. `points` are y values from 0 (top) to 40 (bottom). */
export function Sparkline({ points }: { points: number[] }) {
  const step = 200 / (points.length - 1);
  const line = "M" + points.map((y, i) => `${Math.round(i * step)} ${y}`).join(" L");
  return (
    <svg viewBox="0 0 200 40" preserveAspectRatio="none" className="h-9 w-full" aria-hidden>
      <path d={`${line} L200 40 L0 40 Z`} fill="rgba(47,168,235,0.12)" />
      <path d={line} fill="none" stroke="var(--color-brand-2)" strokeWidth={2} strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  );
}

/** A label shown on every sample number until real data is connected. */
export function SampleNote() {
  return <span className="font-mono text-[10.5px] tracking-wide text-muted">SAMPLE DATA</span>;
}
