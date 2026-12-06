"use client";

import { Toaster } from "@/components/toast";
import { ConfirmHost } from "@/components/confirm";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import { Icon, type IconName } from "@/components/icon";
import { ActionForm, SubmitButton } from "@/components/action-form";
import { acceptInvite, createWorkspace, switchWorkspace } from "@/app/(app)/workspace-actions";
import { CommandBar } from "./command";
import { NavList } from "./nav-list";
import { usePhone } from "@/components/phone/phone-provider";
import { NAV, SETTINGS_NAV, navFor, permForPath } from "@/lib/nav";
import { createClient } from "@/lib/supabase/browser";

type Alert = { id: string; priority: string; reason: string; created_at: string; setter_threads: { contact_name: string | null } | null };

/** Leads waiting for a person (the setter console's queue), for the bell. Checks every minute. */
function useAlerts(enabled: boolean, workspaceId: string) {
  const [alerts, setAlerts] = useState<Alert[]>([]);
  useEffect(() => {
    if (!enabled) return;
    let live = true;
    const load = async () => {
      const { data } = await createClient().from("setter_handoffs").select("id, priority, reason, created_at, setter_threads(contact_name)").eq("account_id", workspaceId).neq("status", "done").order("created_at", { ascending: false }).limit(8);
      if (live && data) setAlerts(data as unknown as Alert[]);
    };
    load();
    const t = setInterval(load, 60_000);
    return () => {
      live = false;
      clearInterval(t);
    };
  }, [enabled, workspaceId]);
  return alerts;
}

export type ShellUser = {
  name: string;
  email: string;
  initials: string;
  workspace: string;
  workspaceId: string;
  role: string;
  leadsThisWeek: number;
  workspaces: { id: string; name: string; role: string }[];
  invites: { id: string; workspace: string; role: string }[];
  canCreateWorkspace: boolean;
  /** What this person may use here; the menu only shows those parts. */
  permissions: string[];
  /** The workspace's own logo, shown in the sidebar instead of its name. */
  logo?: string | null;
  /** Menu sections the workspace has hidden. */
  hiddenNav?: string[];
  /** The menu's look: blue gradient (default), light or dark. */
  menuTone?: "colour" | "light" | "dark";
  /** Set while the workspace is in test mode: where lead messages go instead. */
  testMode?: { email: string | null; phone: string | null } | null;
};

const allHrefs = [...NAV, SETTINGS_NAV].flatMap((g) => [g.href, ...(g.links ?? []).map((l) => l.href)]);
function activeHref(pathname: string) {
  return allHrefs.filter((h) => pathname === h || pathname.startsWith(h + "/")).sort((a, b) => b.length - a.length)[0];
}

const STORAGE_KEY = "scalency.sidebar";

/** Builders (a form, a workflow, later pages and funnels) open full screen, like GHL. */
const BUILDER = /^\/(forms|workflows|sites|funnels|websites)\/[^/]+(?!.*\/overview$)/;

export function AppShell({ user, children }: { user: ShellUser; children: React.ReactNode }) {
  const pathname = usePathname();
  const [collapsed, setCollapsed] = useState(false);
  const [mobileOpen, setMobileOpen] = useState(false);
  const [commandOpen, setCommandOpen] = useState(false);

  // Ctrl+K or Cmd+K opens the command bar from anywhere.
  useEffect(() => {
    function onKey(e: KeyboardEvent) {
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === "k") {
        e.preventDefault();
        setCommandOpen((o) => !o);
      }
    }
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, []);

  // Remember the sidebar choice in this browser.
  useEffect(() => {
    try {
      // eslint-disable-next-line react-hooks/set-state-in-effect
      if (localStorage.getItem(STORAGE_KEY) === "collapsed") setCollapsed(true);
    } catch {}
  }, []);
  function toggle() {
    setCollapsed((c) => {
      try {
        localStorage.setItem(STORAGE_KEY, c ? "open" : "collapsed");
      } catch {}
      return !c;
    });
  }

  // Close the phone menu after moving to another page.
  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect
    setMobileOpen(false);
  }, [pathname]);

  const focus = BUILDER.test(pathname);
  const page = (() => {
    const need = permForPath(pathname);
    return need && !user.permissions.includes(need) ? <NoAccess /> : children;
  })();

  if (focus)
    return (
      <div className="min-h-screen bg-canvas" style={{ ["--chrome-h" as string]: "0px" }}>
        <Toaster />
        <ConfirmHost />
        <CommandBar open={commandOpen} onClose={() => setCommandOpen(false)} permissions={user.permissions} />
        <div key={pathname} className="page-in">
          {page}
        </div>
      </div>
    );

  return (
    <div className="flex min-h-screen bg-canvas" style={{ ["--chrome-h" as string]: "64px" }}>
      <Toaster />
      <ConfirmHost />
      <aside className={`sticky top-0 z-40 hidden h-screen flex-none py-3 pl-3 transition-[width] duration-200 ease-out lg:block ${collapsed ? "w-[88px]" : "w-[280px]"}`}>
        <Sidebar pathname={pathname} user={user} collapsed={collapsed} onToggle={toggle} onCommand={() => setCommandOpen(true)} />
      </aside>

      {mobileOpen && (
        <div className="fixed inset-0 z-50 lg:hidden">
          <button type="button" aria-label="Close menu" onClick={() => setMobileOpen(false)} className="absolute inset-0 bg-ink/40 backdrop-blur-[2px]" />
          <div className="rise absolute inset-y-0 left-0 w-[290px] shadow-2xl">
            <Sidebar pathname={pathname} user={user} collapsed={false} onToggle={() => setMobileOpen(false)} onCommand={() => { setMobileOpen(false); setCommandOpen(true); }} mobile />
          </div>
        </div>
      )}

      <div className="flex min-w-0 flex-1 flex-col">
        <TopBar user={user} onMenu={() => setMobileOpen(true)} onCommand={() => setCommandOpen(true)} />
        <CommandBar open={commandOpen} onClose={() => setCommandOpen(false)} permissions={user.permissions} />
        {user.testMode && <TestModeBar t={user.testMode} canChange={user.permissions.includes("settings.manage")} />}
        <div className="app-grid flex-1 pb-[var(--nav-h)]">
          <div key={pathname} className="page-in">
            {page}
          </div>
        </div>
      </div>
      <MobileTabBar pathname={pathname} onMore={() => setMobileOpen(true)} />
    </div>
  );
}

const TABS: { href: string; label: string; icon: IconName }[] = [
  { href: "/dashboard", label: "Home", icon: "home" },
  { href: "/contacts", label: "Contacts", icon: "users" },
  { href: "/pipeline", label: "Pipeline", icon: "pipeline" },
  { href: "/inbox", label: "Inbox", icon: "inbox" },
];

/** Phone navigation: the main pages one tap away, with "More" opening the full menu. */
function MobileTabBar({ pathname, onMore }: { pathname: string; onMore: () => void }) {
  const current = activeHref(pathname);
  const onTab = TABS.some((t) => t.href === current);
  return (
    <nav
      aria-label="Quick"
      className="fixed inset-x-0 bottom-0 z-40 border-t border-line bg-white/95 pb-[env(safe-area-inset-bottom)] backdrop-blur-md lg:hidden"
    >
      <ul className="grid h-16 grid-cols-5">
        {TABS.map((t) => {
          const on = current === t.href;
          return (
            <li key={t.href}>
              <Link
                href={t.href}
                aria-current={on ? "page" : undefined}
                className={`flex h-full flex-col items-center justify-center gap-1 text-[11px] font-medium ${on ? "text-navy" : "text-muted"}`}
              >
                <span className={`inline-flex h-7 w-12 items-center justify-center rounded-full transition-colors ${on ? "bg-[#eceef1]" : ""}`}>
                  <Icon name={t.icon} size={19} />
                </span>
                {t.label}
              </Link>
            </li>
          );
        })}
        <li>
          <button
            type="button"
            onClick={onMore}
            className={`flex h-full w-full flex-col items-center justify-center gap-1 text-[11px] font-medium ${!onTab && current ? "text-navy" : "text-muted"}`}
          >
            <span className={`inline-flex h-7 w-12 items-center justify-center rounded-full ${!onTab && current ? "bg-[#eceef1]" : ""}`}>
              <Icon name="menu" size={19} />
            </span>
            More
          </button>
        </li>
      </ul>
    </nav>
  );
}

function Sidebar({ pathname, user, collapsed, onToggle, onCommand, mobile = false }: { pathname: string; user: ShellUser; collapsed: boolean; onToggle: () => void; onCommand: () => void; mobile?: boolean }) {
  const tone = user.menuTone ?? "colour";
  const dark = tone !== "light";
  const menu = navFor(user.permissions);
  const inSettings = pathname === "/settings" || pathname.startsWith("/settings/");
  const muted = dark ? "text-white/55" : "text-faint";
  return (
    <nav
      aria-label="Main"
      onPointerMove={tone === "colour" ? followPointer : undefined}
      onPointerLeave={tone === "colour" ? (e) => e.currentTarget.style.setProperty("--glow-o", "0") : undefined}
      className={`relative isolate flex h-full flex-col overflow-hidden rounded-[20px] border ${tone === "colour" ? "sidebar-blue border-white/10 text-white" : dark ? "border-white/[0.06] bg-[#11151d] text-white" : "border-line bg-[#fbfbfc] text-navy"} shadow-[0_1px_2px_rgba(16,24,40,0.04),0_8px_24px_-12px_rgba(16,24,40,0.10)] ${mobile ? "rounded-none border-0 sm:rounded-r-[20px]" : ""}`}
    >
      {tone === "colour" && <MenuGlow />}
      {/* Logo and fold button */}
      <div className={`flex flex-none items-center px-4 pb-3 pt-4 ${collapsed ? "flex-col gap-3 px-0" : "justify-between"}`}>
        <Link href="/dashboard" className={`flex min-w-0 items-center ${collapsed ? "" : "flex-1 pr-2"}`} aria-label={`${user.workspace} home`} title={user.workspace}>
          {user.logo ? (
            // eslint-disable-next-line @next/next/no-img-element
            <img src={user.logo} alt={user.workspace} className={`object-contain object-left ${collapsed ? "h-8 w-8" : "h-8 max-w-[170px]"}`} />
          ) : (
            <span className="flex min-w-0 items-center gap-2.5">
              <span className={`inline-flex h-8 w-8 flex-none items-center justify-center rounded-[10px] text-[14px] font-bold ${dark ? "bg-white text-[#11151d]" : "bg-navy text-white"}`}>{user.workspace.charAt(0).toUpperCase()}</span>
              {!collapsed && <span className="truncate text-[15.5px] font-semibold tracking-[-0.02em]">{user.workspace}</span>}
            </span>
          )}
        </Link>
        <button
          type="button"
          onClick={onToggle}
          aria-label={mobile ? "Close menu" : collapsed ? "Open the menu" : "Fold the menu"}
          title={mobile ? "Close menu" : collapsed ? "Open the menu" : "Fold the menu"}
          className={`inline-flex h-8 w-8 items-center justify-center rounded-lg transition-colors ${dark ? "text-white/60 hover:bg-white/10 hover:text-white" : "text-[#667085] hover:bg-[#f0f1f4] hover:text-navy"}`}
        >
          <Icon name={mobile ? "x" : "panel"} size={17} />
        </button>
      </div>

      <div className={`flex flex-none flex-col gap-2 pb-3 ${collapsed ? "items-center px-2" : "px-3"}`}>
        <WorkspaceSwitcher user={user} collapsed={collapsed} dark={dark} />

        {/* Jump anywhere (the command bar) */}
        {collapsed ? (
          <button type="button" onClick={onCommand} aria-label="Search and jump" title="Search and jump (Ctrl K)" className={`inline-flex h-10 w-10 items-center justify-center rounded-[11px] border ${dark ? "border-white/10 text-white/70 hover:bg-white/10" : "border-line bg-white text-[#667085] hover:text-navy"}`}>
            <Icon name="search" size={17} />
          </button>
        ) : (
          <button
            type="button"
            onClick={onCommand}
            className={`flex h-10 w-full items-center gap-2.5 rounded-[11px] border px-3 text-left text-[13.5px] transition-colors ${dark ? "border-white/15 bg-white/[0.08] text-white/70 hover:bg-white/[0.12]" : "border-line bg-white text-faint hover:border-line-strong"}`}
          >
            <Icon name="search" size={16} />
            <span className="flex-1">Search…</span>
            <kbd className={`rounded-md px-1.5 py-0.5 font-sans text-[10.5px] font-medium ${dark ? "bg-white/10 text-white/60" : "bg-[#f0f1f4] text-[#667085]"}`}>Ctrl K</kbd>
          </button>
        )}

        {/* New leads this week, always live */}
        <Link
          href="/contacts"
          title="New leads in the last 7 days"
          className={`flex items-center gap-3 rounded-[12px] border transition-colors ${dark ? "border-white/15 bg-white/[0.08] hover:bg-white/[0.12]" : "border-line bg-white hover:border-line-strong"} ${collapsed ? "h-10 w-10 justify-center" : "p-2"}`}
        >
          <span className={`inline-flex min-w-8 items-center justify-center rounded-[9px] px-1.5 text-[15px] font-semibold tabular-nums ${collapsed ? "h-8" : "h-9"} ${dark ? "bg-white/15 text-white" : "bg-chip text-brand-dark"}`}>{user.leadsThisWeek}</span>
          {!collapsed && (
            <>
              <span className="min-w-0 flex-1">
                <span className="block text-[13px] font-semibold leading-tight">New leads</span>
                <span className={`block text-[11.5px] ${muted}`}>This week</span>
              </span>
              <span aria-hidden className="mr-1 flex h-6 items-end gap-[3px]">
                {[5, 9, 6, 12, 8, 15, 11].map((h, i) => (
                  <span key={i} className="w-[3px] rounded-full" style={{ height: h + 4, background: i === 6 ? "linear-gradient(180deg,var(--color-brand-2),var(--color-brand))" : dark ? "rgba(255,255,255,0.18)" : "#d9dde3" }} />
                ))}
              </span>
            </>
          )}
        </Link>
      </div>

      <NavList pathname={pathname} collapsed={collapsed} mobile={mobile} dark={dark} tone={tone} groups={menu.nav.filter((g) => !user.hiddenNav?.includes(g.key))} />

      <div className={`flex flex-none flex-col gap-1 border-t px-3 pb-3 pt-2 ${dark ? "border-white/[0.06]" : "border-line"}`}>
        {menu.settings && (
          <Link
            href="/settings"
            aria-current={inSettings ? "page" : undefined}
            title="Settings"
            className={`nav-item flex h-9 items-center gap-2.5 rounded-[10px] border px-2.5 text-[13.5px] ${collapsed ? "mx-auto w-10 justify-center px-0" : ""} ${
              tone === "colour" ? (inSettings ? "border-transparent bg-white font-semibold text-navy shadow-[0_6px_16px_-8px_rgba(0,0,0,0.35)]" : "border-transparent text-white/80 hover:bg-white/10 hover:text-white") : dark ? (inSettings ? "border-transparent bg-white/10 font-semibold" : "border-transparent text-white/70 hover:bg-white/[0.06] hover:text-white") : inSettings ? "border-line bg-white font-semibold shadow-[var(--shadow-raise)]" : "border-transparent text-[#3d4655] hover:bg-[#f0f1f4]"
            }`}
          >
            <Icon name="settings" size={17} strokeWidth={1.7} className={inSettings ? (tone === "dark" ? "text-turquoise" : "text-brand") : dark ? "" : "text-[#667085]"} />
            {!collapsed && "Settings"}
          </Link>
        )}
        <UserMenu user={user} collapsed={collapsed} dark={dark} />
      </div>
    </nav>
  );
}

/** Your name at the foot of the menu, opening profile, members and sign out. */
function UserMenu({ user, collapsed, dark }: { user: ShellUser; collapsed: boolean; dark: boolean }) {
  const [open, setOpen] = useState(false);
  return (
    <div className="relative">
      <button
        type="button"
        onClick={() => setOpen((o) => !o)}
        aria-expanded={open}
        aria-label="Your account"
        className={`flex w-full items-center gap-2.5 rounded-[12px] text-left transition-colors ${collapsed ? "justify-center p-1" : "p-1.5"} ${dark ? "hover:bg-white/[0.06]" : "hover:bg-[#f0f1f4]"}`}
      >
        <span className={`inline-flex h-9 w-9 flex-none items-center justify-center rounded-full text-[12.5px] font-semibold ${dark ? "bg-white/10 text-white" : "border border-line bg-white text-navy"}`}>{user.initials}</span>
        {!collapsed && (
          <>
            <span className="min-w-0 flex-1">
              <span className="block truncate text-[13px] font-semibold leading-tight">{user.name}</span>
              <span className={`block truncate text-[11.5px] ${dark ? "text-white/50" : "text-faint"}`}>{user.email}</span>
            </span>
            <Icon name="chevronsUpDown" size={15} className={dark ? "text-white/40" : "text-faint"} />
          </>
        )}
      </button>
      {open && (
        <>
          <button type="button" aria-label="Close" className="fixed inset-0 z-40 cursor-default" onClick={() => setOpen(false)} />
          <div className={`rise z-50 w-60 rounded-2xl border border-line bg-white p-1.5 text-navy shadow-[var(--shadow-pop)] ${collapsed ? "fixed bottom-4 left-[92px]" : "absolute bottom-[calc(100%+8px)] left-0"}`}>
            <div className="px-3 py-2.5">
              <div className="truncate text-[13.5px] font-semibold">{user.name}</div>
              <div className="truncate text-[12px] text-muted">{user.email}</div>
            </div>
            <div className="my-1 h-px bg-line" />
            <MenuLink href="/settings" icon="user" onClick={() => setOpen(false)}>Profile and settings</MenuLink>
            <MenuLink href="/settings/team" icon="team" onClick={() => setOpen(false)}>Members</MenuLink>
            <MenuLink href="/settings/branding" icon="layout" onClick={() => setOpen(false)}>Branding and menu</MenuLink>
            <div className="my-1 h-px bg-line" />
            <form action="/auth/signout" method="post">
              <button type="submit" className="flex h-10 w-full items-center gap-2.5 rounded-xl px-3 text-[13.5px] text-navy hover:bg-surface">
                <Icon name="logout" size={16} className="text-muted" />
                Sign out
              </button>
            </form>
          </div>
        </>
      )}
    </div>
  );
}

/** Shown on every screen while test mode is on, so nobody expects a lead to get a message. */
function TestModeBar({ t, canChange }: { t: { email: string | null; phone: string | null }; canChange: boolean }) {
  const where = [t.email, t.phone].filter(Boolean).join(" and ");
  return (
    <div role="status" className="flex flex-wrap items-center gap-x-3 gap-y-1 border-b border-[#f5d48a] bg-[#fff7e0] px-4 py-2 text-[13px] text-[#7a5200] sm:px-6">
      <span className="inline-flex items-center gap-1.5 rounded-full bg-[#f5c451] px-2 py-0.5 text-[11.5px] font-bold uppercase tracking-wide text-[#4a3200]">Test mode</span>
      <span className="min-w-0 flex-1">
        Emails and texts to leads are not sent to them.{" "}
        {where ? <>They go to <strong>{where}</strong> instead.</> : <>They&apos;re held, because no test email or mobile is set.</>}
      </span>
      {canChange && (
        <Link href="/settings" className="font-semibold text-[#7a5200] underline underline-offset-2 hover:text-[#4a3200]">
          Change in Settings
        </Link>
      )}
    </div>
  );
}

function TopBar({ user, onMenu, onCommand }: { user: ShellUser; onMenu: () => void; onCommand: () => void }) {
  const router = useRouter();
  const [q, setQ] = useState("");
  const [open, setOpen] = useState<"alerts" | null>(null);
  const alerts = useAlerts(user.permissions.includes("inbox.send") || user.permissions.includes("ai.manage"), user.workspaceId);
  const urgent = alerts.some((a) => a.priority === "urgent");

  return (
    <header className="sticky top-0 z-30 flex h-16 items-center gap-2 bg-canvas/85 px-3 backdrop-blur-md sm:gap-3 sm:px-8">
      <button type="button" onClick={onMenu} aria-label="Open menu" className="inline-flex h-10 w-10 items-center justify-center rounded-xl text-navy hover:bg-surface lg:hidden">
        <Icon name="menu" size={20} />
      </button>

      <form
        role="search"
        onSubmit={(e) => {
          e.preventDefault();
          router.push(`/contacts${q.trim() ? `?q=${encodeURIComponent(q.trim())}` : ""}`);
        }}
        className="hidden h-10 min-w-0 max-w-[380px] flex-1 items-center gap-2.5 rounded-[11px] border border-line bg-white px-3 shadow-[0_1px_2px_rgba(16,24,40,0.03)] transition-colors focus-within:border-line-strong sm:flex"
      >
        <Icon name="search" size={16} className="text-faint" />
        <label className="sr-only" htmlFor="global-search">Search contacts</label>
        <input
          id="global-search"
          type="search"
          value={q}
          onChange={(e) => setQ(e.target.value)}
          placeholder="Search contacts"
          className="min-w-0 flex-1 bg-transparent text-[14px] text-navy outline-none placeholder:text-faint"
        />
      </form>

      <div className="ml-auto flex items-center gap-1 sm:gap-1.5">
        <button
          type="button"
          onClick={onCommand}
          aria-label="Search"
          className="inline-flex h-10 w-10 items-center justify-center rounded-xl text-muted hover:bg-surface hover:text-navy sm:hidden"
        >
          <Icon name="search" size={18} />
        </button>
        {user.permissions.includes("calls.make") && (
          <PhoneButton />
        )}
        <button
          type="button"
          onClick={onCommand}
          className="btn-ghost inline-flex h-10 items-center gap-2 rounded-[11px] px-3 text-[13.5px] font-medium"
        >
          <Icon name="spark" size={16} className="text-brand" />
          <span className="hidden sm:inline">Ask AI</span>
        </button>
        <div className="relative">
          <button
            type="button"
            onClick={() => setOpen(open === "alerts" ? null : "alerts")}
            aria-expanded={open === "alerts"}
            aria-label="Notifications"
            className="relative inline-flex h-10 w-10 items-center justify-center rounded-[11px] border border-line bg-white text-[#667085] transition-colors hover:text-navy"
          >
            <Icon name="bell" size={17} />
            {alerts.length > 0 && (
              <span className={`absolute -right-1 -top-1 inline-flex h-[18px] min-w-[18px] items-center justify-center rounded-full px-1 text-[10px] font-semibold text-white ring-2 ring-canvas ${urgent ? "animate-pulse bg-bad" : "bg-navy"}`}>{alerts.length}</span>
            )}
          </button>
          {open === "alerts" && (
            <Popover onClose={() => setOpen(null)} width="w-[340px]">
              {alerts.length === 0 ? (
                <div className="flex flex-col items-center gap-2 px-4 py-8 text-center">
                  <span className="tile h-11 w-11 rounded-xl"><Icon name="bell" size={18} /></span>
                  <div className="text-[14px] font-semibold">You&apos;re all caught up</div>
                  <p className="text-[12.5px] text-muted">Leads the AI passes to your team show here.</p>
                </div>
              ) : (
                <div className="flex flex-col">
                  <div className="flex items-center justify-between px-3 pb-1.5 pt-2">
                    <span className="text-[13.5px] font-semibold">Needs a person</span>
                    <Link href="/setter-console" onClick={() => setOpen(null)} className="text-[12px] font-semibold text-brand hover:underline">
                      Open the queue
                    </Link>
                  </div>
                  {alerts.map((a) => (
                    <Link key={a.id} href="/setter-console" onClick={() => setOpen(null)} className="flex items-start gap-2.5 rounded-xl px-3 py-2.5 hover:bg-surface">
                      <span className={`mt-1.5 h-2 w-2 flex-none rounded-full ${a.priority === "urgent" ? "bg-bad" : a.priority === "high" ? "bg-warn" : "bg-brand"}`} />
                      <span className="min-w-0 flex-1">
                        <span className="block truncate text-[13px] font-semibold text-navy">{a.setter_threads?.contact_name || "A lead"}</span>
                        <span className="block truncate text-[12px] text-muted">{a.reason}</span>
                      </span>
                    </Link>
                  ))}
                </div>
              )}
            </Popover>
          )}
        </div>

      </div>
    </header>
  );
}

function Popover({ children, onClose, width }: { children: React.ReactNode; onClose: () => void; width: string }) {
  return (
    <>
      <button type="button" aria-label="Close" className="fixed inset-0 z-40 cursor-default" onClick={onClose} />
      <div className={`rise absolute right-0 top-12 z-50 ${width} max-w-[calc(100vw-24px)] rounded-xl border border-line bg-white p-1.5 shadow-[var(--shadow-pop)]`}>{children}</div>
    </>
  );
}

function MenuLink({ href, icon, children, onClick }: { href: string; icon: IconName; children: React.ReactNode; onClick: () => void }) {
  return (
    <Link href={href} onClick={onClick} className="flex h-10 items-center gap-2.5 rounded-xl px-3 text-[13.5px] text-navy hover:bg-surface">
      <Icon name={icon} size={16} className="text-muted" />
      {children}
    </Link>
  );
}

function WorkspaceSwitcher({ user, collapsed, dark }: { user: ShellUser; collapsed: boolean; dark: boolean }) {
  const [open, setOpen] = useState(false);
  const [creating, setCreating] = useState(false);

  return (
    <div className="relative">
      <button
        type="button"
        onClick={() => setOpen((o) => !o)}
        aria-expanded={open}
        title={user.workspace}
        className={`flex items-center gap-2.5 rounded-[12px] border text-left transition-colors ${dark ? "border-white/15 bg-white/[0.08] hover:bg-white/[0.12]" : "border-line bg-white hover:border-line-strong"} ${collapsed ? "h-10 w-10 justify-center" : "w-full p-2"}`}
      >
        <span className={`relative inline-flex h-8 w-8 flex-none items-center justify-center rounded-[9px] text-[13px] font-semibold ${dark ? "bg-white/10 text-white" : "bg-chip text-brand-dark"} ${collapsed ? "h-7 w-7" : ""}`}>
          {user.workspace.charAt(0).toUpperCase()}
          {user.invites.length > 0 && <span className="absolute -right-1 -top-1 h-3 w-3 rounded-full border-2 border-white bg-brand" />}
        </span>
        {!collapsed && (
          <>
            <span className="min-w-0 flex-1">
              <span className="block truncate text-[13px] font-semibold leading-tight">{user.workspace}</span>
              <span className={`block text-[11.5px] capitalize ${dark ? "text-white/50" : "text-faint"}`}>{user.role}</span>
            </span>
            <Icon name="chevronsUpDown" size={15} className={dark ? "text-white/40" : "text-faint"} />
          </>
        )}
      </button>

      {open && (
        <>
          <button type="button" aria-label="Close" className="fixed inset-0 z-40 cursor-default" onClick={() => setOpen(false)} />
          <div className={`rise z-50 rounded-2xl border border-line bg-white p-1.5 text-navy shadow-[var(--shadow-pop)] ${collapsed ? "fixed left-[96px] top-[64px] w-[268px]" : "absolute inset-x-0 top-[calc(100%+6px)]"}`}>
            <div className="px-2.5 pb-1 pt-1.5 text-[11px] font-medium text-faint">Your workspaces</div>
            <ul className="max-h-64 overflow-y-auto">
              {user.workspaces.map((w) => (
                <li key={w.id}>
                  <form action={switchWorkspace}>
                    <input type="hidden" name="id" value={w.id} />
                    <button type="submit" className={`flex w-full items-center gap-2.5 rounded-xl px-2.5 py-2 text-left text-[13.5px] hover:bg-surface ${w.id === user.workspaceId ? "bg-surface" : ""}`}>
                      <span className="inline-flex h-7 w-7 flex-none items-center justify-center rounded-lg bg-chip text-[12px] font-semibold text-brand-dark">{w.name.charAt(0).toUpperCase()}</span>
                      <span className="min-w-0 flex-1">
                        <span className="block truncate font-medium">{w.name}</span>
                        <span className="block text-[11.5px] text-muted"><span className="capitalize">{w.role}</span>{user.workspaces.filter((x) => x.name === w.name).length > 1 ? ` · ${w.id.slice(0, 6)}` : ""}</span>
                      </span>
                      {w.id === user.workspaceId && <Icon name="check" size={15} className="text-navy" />}
                    </button>
                  </form>
                </li>
              ))}
            </ul>

            {user.invites.length > 0 && (
              <>
                <div className="my-1 h-px bg-line" />
                <div className="px-2.5 pb-1 pt-1.5 text-[11px] font-medium text-faint">Invitations</div>
                {user.invites.map((i) => (
                  <form key={i.id} action={acceptInvite} className="flex items-center gap-2 rounded-xl px-2.5 py-2">
                    <input type="hidden" name="id" value={i.id} />
                    <span className="min-w-0 flex-1 truncate text-[13px]">Join <strong>{i.workspace}</strong></span>
                    <button type="submit" className="btn-primary rounded-lg px-2.5 py-1 text-[12px] font-semibold">Join</button>
                  </form>
                ))}
              </>
            )}

            <div className="my-1 h-px bg-line" />
            <a href="/workspaces" className="flex w-full items-center gap-2.5 rounded-xl px-2.5 py-2 text-[13.5px] text-navy hover:bg-surface">
              <span className="inline-flex h-7 w-7 items-center justify-center rounded-lg bg-surface text-muted"><Icon name="grip" size={14} /></span>
              All workspaces
            </a>
            {!user.canCreateWorkspace ? null : creating ? (
              <ActionForm action={createWorkspace} className="flex flex-col gap-2 p-1.5">
                <input name="name" required autoFocus placeholder="Workspace name, e.g. a client" className="field h-10 min-h-0" />
                <div className="flex justify-end gap-1.5">
                  <button type="button" onClick={() => setCreating(false)} className="rounded-lg px-3 text-[12.5px] font-medium text-muted hover:text-navy">Cancel</button>
                  <SubmitButton pendingText="Creating…" className="min-h-9 px-3">Create</SubmitButton>
                </div>
              </ActionForm>
            ) : (
              <button type="button" onClick={() => setCreating(true)} className="flex w-full items-center gap-2.5 rounded-xl px-2.5 py-2 text-[13.5px] font-medium text-navy hover:bg-surface">
                <span className="inline-flex h-7 w-7 items-center justify-center rounded-lg border border-dashed border-line-strong text-muted"><Icon name="plus" size={14} /></span>
                New workspace
              </button>
            )}
            <a href="/settings/team" className="flex w-full items-center gap-2.5 rounded-xl px-2.5 py-2 text-[13.5px] text-navy hover:bg-surface">
              <span className="inline-flex h-7 w-7 items-center justify-center rounded-lg bg-surface text-muted"><Icon name="team" size={14} /></span>
              Invite people
            </a>
          </div>
        </>
      )}
    </div>
  );
}

/** Shown instead of a page this person isn't allowed to use. */
function NoAccess() {
  return (
    <main className="mx-auto flex min-h-[60vh] w-full max-w-[520px] flex-col items-center justify-center gap-4 px-6 text-center">
      <span className="inline-flex h-14 w-14 items-center justify-center rounded-xl bg-chip text-brand">
        <Icon name="lock" size={24} />
      </span>
      <h1 className="text-[22px] font-semibold tracking-[-0.02em]">You don&apos;t have access to this</h1>
      <p className="text-[14.5px] text-muted">Ask the workspace owner to give you access in Settings, Members.</p>
      <Link href="/dashboard" className="btn-primary inline-flex min-h-11 items-center gap-2 rounded-xl px-5 text-[14px] font-semibold">
        <Icon name="home" size={15} /> Go to Home
      </Link>
    </main>
  );
}

/** The phone button in the top bar: opens the floating dialler on any page. */
function PhoneButton() {
  const { openDialler, busy } = usePhone();
  return (
    <button type="button" onClick={() => openDialler()} aria-label="Open the dialler" title="Make a call" className="btn-ghost relative inline-flex h-10 items-center gap-2 rounded-[11px] px-3 text-[13.5px] font-medium">
      <Icon name="phone" size={16} className="text-brand" />
      <span className="hidden md:inline">Call</span>
      {busy && <span className="absolute -right-1 -top-1 h-2.5 w-2.5 animate-pulse rounded-full bg-[#18C29C] ring-2 ring-canvas" />}
    </button>
  );
}

/** Moves the menu's light to the pointer. Writes CSS variables straight on the menu, so nothing re-renders. */
function followPointer(e: React.PointerEvent<HTMLElement>) {
  const el = e.currentTarget;
  const r = el.getBoundingClientRect();
  el.style.setProperty("--glow-x", `${e.clientX - r.left}px`);
  el.style.setProperty("--glow-y", `${e.clientY - r.top}px`);
  el.style.setProperty("--glow-o", "1");
}

/** Soft light behind the blue menu: it drifts slowly, and a brighter glow follows your pointer. */
function MenuGlow() {
  return (
    <div aria-hidden className="pointer-events-none absolute inset-0 -z-10 overflow-hidden">
      <span className="menu-pointer-glow" />
      <span className="menu-orb menu-orb-1" />
      <span className="menu-orb menu-orb-2" />
      <span className="menu-orb menu-orb-3" />
    </div>
  );
}
