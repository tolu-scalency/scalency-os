import Link from "next/link";
import type { ReactNode } from "react";
import { Pill, type PillTone } from "@/components/ui";

// Small building blocks shared by the payments, sales, outbound and marketing pages.

export function Field({ label, hint, children, className = "" }: { label: string; hint?: string; children: ReactNode; className?: string }) {
  return (
    <label className={`flex min-w-0 flex-col gap-1.5 ${className}`}>
      <span className="text-[13px] font-medium">{label}</span>
      {children}
      {hint && <span className="text-[12px] leading-snug text-muted">{hint}</span>}
    </label>
  );
}

/** Tabs that are links, so each tab has its own address. */
export function LinkTabs({ tabs, active }: { tabs: { href: string; label: string; count?: number }[]; active: string }) {
  return (
    <nav className="flex gap-1 overflow-x-auto rounded-xl bg-[#eaeff6] p-1 text-[13.5px] font-medium sm:w-fit">
      {tabs.map((t) => (
        <Link
          key={t.href}
          href={t.href}
          className={`flex-none whitespace-nowrap rounded-lg px-3.5 py-1.5 text-center transition-colors ${active === t.href ? "bg-white text-navy shadow-sm" : "text-muted hover:text-navy"}`}
        >
          {t.label}
          {typeof t.count === "number" && <span className="ml-1.5 text-[12px] text-muted">{t.count}</span>}
        </Link>
      ))}
    </nav>
  );
}

const TONES: Record<string, PillTone> = {
  draft: "neutral",
  sent: "blue",
  viewed: "blue",
  scheduled: "blue",
  sending: "amber",
  active: "green",
  paid: "green",
  accepted: "green",
  posted: "green",
  published: "green",
  done: "green",
  won: "green",
  interested: "green",
  booked: "green",
  replied: "amber",
  open: "amber",
  partly_posted: "amber",
  paused: "amber",
  drafted: "blue",
  researched: "blue",
  in_sequence: "blue",
  interview: "blue",
  new: "neutral",
  finished: "neutral",
  void: "neutral",
  cancelled: "neutral",
  skipped: "neutral",
  stopped: "neutral",
  refunded: "red",
  declined: "red",
  failed: "red",
  lost: "red",
  not_fit: "red",
};

export const label = (s: string) => (s.charAt(0).toUpperCase() + s.slice(1)).replace(/_/g, " ");

export function StatusPill({ status, text }: { status: string; text?: string }) {
  return <Pill tone={TONES[status] ?? "neutral"}>{text ?? label(status)}</Pill>;
}

export function Stats({ items }: { items: { label: string; value: ReactNode; hint?: string }[] }) {
  return (
    <div className="grid grid-cols-2 gap-3 md:grid-cols-4">
      {items.map((s) => (
        <div key={s.label} className="card p-4">
          <div className="text-[12.5px] font-medium text-muted">{s.label}</div>
          <div className="mt-1 text-[22px] font-semibold tracking-[-0.02em]">{s.value}</div>
          {s.hint && <div className="mt-0.5 text-[12px] text-muted">{s.hint}</div>}
        </div>
      ))}
    </div>
  );
}

/** A simple table inside a card. */
export function Table({ head, children, empty }: { head: string[]; children: ReactNode; empty?: ReactNode }) {
  return (
    <div className="card overflow-x-auto">
      <table className="w-full min-w-[640px] text-left text-[13.5px]">
        <thead>
          <tr className="border-b border-line text-[12px] font-medium uppercase tracking-[0.04em] text-muted">
            {head.map((h, i) => (
              <th key={i} className="px-4 py-2.5 font-medium">
                {h}
              </th>
            ))}
          </tr>
        </thead>
        <tbody className="divide-y divide-line">{children}</tbody>
      </table>
      {empty}
    </div>
  );
}

export function Td({ children, className = "" }: { children?: ReactNode; className?: string }) {
  return <td className={`px-4 py-3 align-middle ${className}`}>{children}</td>;
}

/** A note about a part that needs an account or key before it works for real. */
export function SetupNote({ children }: { children: ReactNode }) {
  return <div className="rounded-xl border border-[#f1d9a8] bg-[#fff8ea] px-4 py-3 text-[13px] leading-relaxed text-[#7a5410]">{children}</div>;
}

export const fmtDate = (d: string | null | undefined, time = false) =>
  d ? new Date(d).toLocaleString("en-GB", { day: "numeric", month: "short", year: "numeric", ...(time ? { hour: "2-digit", minute: "2-digit", timeZone: "Europe/London" } : {}) }) : "";
