"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { Icon, type IconName } from "@/components/icon";

type Item = { href: string; label: string; icon: IconName; soon?: boolean };

const GROUPS: { label: string; items: Item[] }[] = [
  {
    label: "Workspace",
    items: [
      { href: "/settings", label: "General", icon: "settings" },
      { href: "/settings/branding", label: "Branding and menu", icon: "layout" },
      { href: "/settings/email", label: "Email sending", icon: "mail" },
      { href: "/settings/channels", label: "WhatsApp, Instagram, Messenger", icon: "chat" },
      { href: "/inbox/chat-widget", label: "Website chat", icon: "inbox" },
      { href: "/phone/numbers", label: "Phone numbers", icon: "phone" },
    ],
  },
  {
    label: "People",
    items: [
      { href: "/settings/team", label: "Members", icon: "team" },
      { href: "/settings/roles", label: "Roles and access", icon: "shield" },
    ],
  },
  {
    label: "Data",
    items: [
      { href: "/settings/pipeline", label: "Pipeline", icon: "pipeline" },
      { href: "/settings/fields", label: "Custom fields", icon: "database" },
    ],
  },
  {
    label: "System",
    items: [
      { href: "/settings/integrations", label: "Integrations and health", icon: "zap" },
      { href: "/settings/notifications", label: "Notifications", icon: "bell", soon: true },
      { href: "/settings/billing", label: "Billing", icon: "card", soon: true },
    ],
  },
];

/** The settings menu: a column beside the page on a computer, a sliding row on a phone. */
export function SettingsTabs() {
  const pathname = usePathname();
  return (
    <nav aria-label="Settings" className="quiet-scroll lg:sticky lg:top-[calc(var(--chrome-h,56px)+16px)] lg:z-10 lg:max-h-[calc(100vh-var(--chrome-h,56px)-32px)] lg:self-start lg:overflow-y-auto">
      {/* Phone and tablet: one sliding row */}
      <ul className="quiet-scroll -mx-1 flex gap-1 overflow-x-auto px-1 pb-1 lg:hidden">
        {GROUPS.flatMap((g) => g.items).map((t) => {
          const on = pathname === t.href;
          return (
            <li key={t.href}>
              <Link href={t.href} aria-current={on ? "page" : undefined} className={`inline-flex h-9 items-center gap-2 whitespace-nowrap rounded-[10px] border px-3 text-[13px] ${on ? "border-line bg-white font-semibold text-navy shadow-[var(--shadow-raise)]" : "border-transparent text-muted"}`}>
                <Icon name={t.icon} size={15} />
                {t.label}
              </Link>
            </li>
          );
        })}
      </ul>
      {/* Computer: grouped column */}
      <div className="hidden flex-col gap-5 lg:flex">
        {GROUPS.map((g) => (
          <div key={g.label}>
            <div className="px-3 pb-1.5 text-[11px] font-medium uppercase tracking-[0.06em] text-faint">{g.label}</div>
            <ul className="flex flex-col gap-0.5">
              {g.items.map((t) => {
                const on = pathname === t.href;
                return (
                  <li key={t.href}>
                    <Link
                      href={t.href}
                      aria-current={on ? "page" : undefined}
                      className={`nav-item flex h-9 items-center gap-2.5 rounded-[10px] border px-3 text-[13.5px] ${on ? "border-line bg-white font-semibold text-navy shadow-[var(--shadow-raise)]" : "border-transparent text-[#3d4655] hover:bg-[#eceef1]"}`}
                    >
                      <Icon name={t.icon} size={16} strokeWidth={1.7} className={on ? "" : "text-[#667085]"} />
                      <span className="min-w-0 flex-1 truncate">{t.label}</span>
                      {t.soon && <span className="rounded-md bg-[#eceef1] px-1.5 py-px text-[10px] font-medium text-faint">Soon</span>}
                    </Link>
                  </li>
                );
              })}
            </ul>
          </div>
        ))}
      </div>
    </nav>
  );
}
