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
  /** The workspace's own logo, shown in the menu instead of its first letter. */
  logo?: string | null;
  /** Menu areas the workspace has hidden. */
  hiddenNav?: string[];
  /** Kept for older saved settings; the menu is always light now. */
  menuTone?: "colour" | "light" | "dark";
  /** Set only for Scalency's own team while a workspace is in test mode: where lead messages go instead. */
  testMode?: { email: string | null; phone: string | null } | null;
};

const allHrefs = [...NAV, SETTINGS_NAV].flatMap((g) => [g.href, ...(g.links ?? []).map((l) => l.href)]);
function activeHref(pathname: string) {
  return allHrefs.filter((h) => pathname === h || pathname.startsWith(h + "/")).sort((a, b) => b.length - a.length)[0];
}

const STORAGE_KEY = "scalency.sidebar";

/** Builders (a form, a workflow, pages and funnels) open full screen. */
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

  // Remember whether the menu panel is open, in this browser.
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
    <div className="flex min-h-screen bg-canvas" style={{ ["--chrome-h" as string]: "56px" }}>
      <Toaster />
      <ConfirmHost />
      {/* Computer: the icon rail and, beside it, the menu (which folds away) */}
      <aside className="sticky top-0 z-40 hidden h-screen flex-none lg:flex">
        <Rail user={user} pathname={pathname} panelOpen={!collapsed} onTogglePanel={toggle} onCommand={() => setCommandOpen(true)} />
        {!collapsed && <Panel pathname={pathname} user={user} onCommand={() => setCommandOpen(true)} />}
      </aside>

      {mobileOpen && (
        <div className="fixed inset-0 z-50 lg:hidden">
          <button type="button" aria-label="Close menu" onClick={() => setMobileOpen(false)} className="absolute inset-0 bg-ink/30" />
          <div className="rise absolute inset-y-0 left-0 flex w-[284px] shadow-2xl">
            <Panel pathname={pathname} user={user} onCommand={() => { setMobileOpen(false); setCommandOpen(true); }} onClose={() => setMobileOpen(false)} />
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
    <nav aria-label="Quick" className="fixed inset-x-0 bottom-0 z-40 border-t border-line bg-white/95 pb-[env(safe-area-inset-bottom)] backdrop-blur-md lg:hidden">
      <ul className="grid h-16 grid-cols-5">
        {TABS.map((t) => {
          const on = current === t.href;
          return (
            <li key={t.href}>
              <Link href={t.href} aria-current={on ? "page" : undefined} className={`flex h-full flex-col items-center justify-center gap-1 text-[11px] font-medium ${on ? "text-navy" : "text-muted"}`}>
                <span className={`inline-flex h-7 w-12 items-center justify-center rounded-full transition-colors ${on ? "bg-[#eef0f3]" : ""}`}>
                  <Icon name={t.icon} size={19} />
                </span>
                {t.label}
              </Link>
            </li>
          );
        })}
        <li>
          <button type="button" onClick={onMore} className={`flex h-full w-full flex-col items-center justify-center gap-1 text-[11px] font-medium ${!onTab && current ? "text-navy" : "text-muted"}`}>
            <span className={`inline-flex h-7 w-12 items-center justify-center rounded-full ${!onTab && current ? "bg-[#eef0f3]" : ""}`}>
              <Icon name="menu" size={19} />
            </span>
            More
          </button>
        </li>
      </ul>
    </nav>
  );
}

// ---------------------------------------------------------------- Icon rail

/** Things people start most often, one click from any page. */
const CREATE: { label: string; hint: string; icon: IconName; href: string; perm?: string }[] = [
  { label: "Contact", hint: "Add a person or company", icon: "users", href: "/contacts?new=1" },
  { label: "Booking", hint: "Put a meeting in the calendar", icon: "calendar", href: "/calendar" },
  { label: "Task", hint: "Something to do, with a due date", icon: "tasks", href: "/tasks" },
  { label: "Workflow", hint: "An automation", icon: "zap", href: "/workflows", perm: "workflows.manage" },
  { label: "Page or funnel", hint: "A landing page or website", icon: "globe", href: "/funnels", perm: "sites.manage" },
  { label: "Form", hint: "Capture leads", icon: "form", href: "/forms", perm: "sites.manage" },
  { label: "Import contacts", hint: "From a spreadsheet or another CRM", icon: "upload", href: "/contacts/import" },
];

/** AI that does the work for you: each opens the place where the AI builds it. */
const AI_ACTIONS: { label: string; hint: string; icon: IconName; href: string; perm?: string }[] = [
  { label: "Set up my business", hint: "Pipeline, fields, calendar and starter workflows", icon: "spark", href: "/ai-builder", perm: "settings.manage" },
  { label: "Build a workflow", hint: "Describe it, the AI builds it", icon: "zap", href: "/ai-builder?do=workflow", perm: "workflows.manage" },
  { label: "Build a page or form", hint: "Describe it, the AI builds it", icon: "layout", href: "/ai-builder?do=page", perm: "sites.manage" },
  { label: "Write emails", hint: "One email or a whole sequence", icon: "mail", href: "/ai-builder?do=email" },
  { label: "Import contacts", hint: "From a spreadsheet or another CRM", icon: "upload", href: "/contacts/import" },
  { label: "Train the AI setter", hint: "Your business, offer and booking rules", icon: "book", href: "/agents", perm: "ai.manage" },
  { label: "Test the AI", hint: "Chat with it as a lead", icon: "inbox", href: "/qa", perm: "ai.manage" },
];

function Rail({ user, pathname, panelOpen, onTogglePanel, onCommand }: { user: ShellUser; pathname: string; panelOpen: boolean; onTogglePanel: () => void; onCommand: () => void }) {
  const [open, setOpen] = useState<"create" | "ai" | "alerts" | null>(null);
  const has = (p?: string) => !p || user.permissions.includes(p);
  const alerts = useAlerts(user.permissions.includes("inbox.send") || user.permissions.includes("ai.manage"), user.workspaceId);
  const urgent = alerts.some((a) => a.priority === "urgent");
  const current = activeHref(pathname);
  const quick: { href: string; label: string; icon: IconName; perm?: string }[] = [
    { href: "/inbox", label: "Inbox", icon: "inbox" },
    { href: "/calendar", label: "Calendar", icon: "calendar" },
    { href: "/contacts", label: "Contacts", icon: "users" },
    { href: "/pipeline", label: "Pipeline", icon: "pipeline" },
    { href: "/tasks", label: "Tasks", icon: "tasks" },
  ];

  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect
    setOpen(null);
  }, [pathname]);

  return (
    <nav aria-label="Shortcuts" className="relative flex h-full w-[60px] flex-none flex-col items-center gap-1 border-r border-[var(--rail-border,var(--color-line))] bg-[var(--rail-bg,#fafafb)] py-3">
      <Link href="/dashboard" aria-label={`${user.workspace} home`} className="mb-2 inline-flex h-9 w-9 items-center justify-center overflow-hidden rounded-[9px] bg-[var(--rail-logo-bg,var(--color-brand))] text-[14px] font-semibold text-[var(--rail-logo-fg,#ffffff)]">
        {user.logo ? (
          // eslint-disable-next-line @next/next/no-img-element
          <img src={user.logo} alt="" className="h-full w-full bg-white object-contain p-1" />
        ) : (
          user.workspace.charAt(0).toUpperCase()
        )}
      </Link>
      <RailButton label={panelOpen ? "Hide the menu" : "Show the menu"} icon="panel" onClick={onTogglePanel} />
      <div className="my-1.5 h-px w-6 bg-[var(--rail-line,var(--color-line))]" />

      {/* AI first: ask it anything, or have it build something */}
      <RailButton label="Ask AI (Ctrl K)" icon="spark" onClick={onCommand} accent />
      <div className="relative">
        <RailButton label="Build with AI" icon="layout" onClick={() => setOpen(open === "ai" ? null : "ai")} active={open === "ai"} />
        {open === "ai" && (
          <RailMenu title="Build with AI" onClose={() => setOpen(null)}>
            {AI_ACTIONS.filter((a) => has(a.perm)).map((a) => (
              <RailMenuItem key={a.label} href={a.href} icon={a.icon} label={a.label} hint={a.hint} />
            ))}
          </RailMenu>
        )}
      </div>
      <div className="relative">
        <RailButton label="Create" icon="plus" onClick={() => setOpen(open === "create" ? null : "create")} active={open === "create"} />
        {open === "create" && (
          <RailMenu title="Create" onClose={() => setOpen(null)}>
            {CREATE.filter((a) => has(a.perm)).map((a) => (
              <RailMenuItem key={a.label} href={a.href} icon={a.icon} label={a.label} hint={a.hint} />
            ))}
          </RailMenu>
        )}
      </div>
      <div className="my-1.5 h-px w-6 bg-[var(--rail-line,var(--color-line))]" />

      {quick.filter((q) => has(permForPath(q.href))).map((q) => (
        <RailButton key={q.href} label={q.label} icon={q.icon} href={q.href} active={current === q.href} />
      ))}
      {user.permissions.includes("calls.make") && <RailPhone />}

      <div className="mt-auto flex flex-col items-center gap-1">
        <div className="relative">
          <RailButton label="Notifications" icon="bell" onClick={() => setOpen(open === "alerts" ? null : "alerts")} active={open === "alerts"} badge={alerts.length ? (urgent ? "urgent" : "count") : undefined} />
          {open === "alerts" && (
            <RailMenu title="Needs a person" onClose={() => setOpen(null)} bottom>
              <AlertList alerts={alerts} onPick={() => setOpen(null)} />
            </RailMenu>
          )}
        </div>
        {user.permissions.includes("settings.manage") && <RailButton label="Settings" icon="settings" href="/settings" active={pathname === "/settings" || pathname.startsWith("/settings/")} />}
      </div>
    </nav>
  );
}

function RailButton({ label, icon, href, onClick, active = false, accent = false, badge }: { label: string; icon: IconName; href?: string; onClick?: () => void; active?: boolean; accent?: boolean; badge?: "count" | "urgent" }) {
  const cls = `rail-btn relative inline-flex h-9 w-9 items-center justify-center rounded-[9px] transition-colors ${active ? "bg-[var(--rail-active,#ffffff)] text-[var(--rail-active-fg,var(--color-brand))] shadow-[0_0_0_1px_var(--rail-active-ring,var(--color-line)),0_1px_2px_rgba(16,24,40,0.06)]" : accent ? "text-[var(--rail-fg,var(--color-brand))] hover:bg-[var(--rail-hover,#eef0f3)]" : "text-[var(--rail-fg-muted,#667085)] hover:bg-[var(--rail-hover,#eef0f3)] hover:text-[var(--rail-fg,#101828)]"}`;
  const inner = (
    <>
      <Icon name={icon} size={18} strokeWidth={1.7} />
      {badge && <span className={`absolute right-1.5 top-1.5 h-2 w-2 rounded-full ring-2 ring-[var(--rail-bg,#fafafb)] ${badge === "urgent" ? "bg-bad" : "bg-brand"}`} />}
      <span role="tooltip" className="rail-tip">{label}</span>
    </>
  );
  return href ? (
    <Link href={href} aria-label={label} aria-current={active ? "page" : undefined} className={cls}>
      {inner}
    </Link>
  ) : (
    <button type="button" onClick={onClick} aria-label={label} aria-expanded={onClick ? active : undefined} className={cls}>
      {inner}
    </button>
  );
}

/** The dialler, opened from the rail on any page. A green dot shows while a call is on. */
function RailPhone() {
  const { openDialler, busy } = usePhone();
  return (
    <button type="button" onClick={() => openDialler()} aria-label="Make a call" className="rail-btn relative inline-flex h-9 w-9 items-center justify-center rounded-[9px] text-[var(--rail-fg-muted,#667085)] transition-colors hover:bg-[var(--rail-hover,#eef0f3)] hover:text-[var(--rail-fg,#101828)]">
      <Icon name="phone" size={18} strokeWidth={1.7} />
      {busy && <span className="absolute right-1.5 top-1.5 h-2 w-2 animate-pulse rounded-full bg-[#12a37f] ring-2 ring-[var(--rail-bg,#fafafb)]" />}
      <span role="tooltip" className="rail-tip">Make a call</span>
    </button>
  );
}

function RailMenu({ title, children, onClose, bottom = false }: { title: string; children: React.ReactNode; onClose: () => void; bottom?: boolean }) {
  return (
    <>
      <button type="button" aria-label="Close" className="fixed inset-0 z-40 cursor-default" onClick={onClose} />
      <div role="menu" className={`flyout absolute left-[calc(100%+10px)] z-50 w-[292px] rounded-xl border border-line bg-white p-1.5 shadow-[var(--shadow-pop)] ${bottom ? "bottom-0" : "top-0"}`}>
        <div className="px-2.5 pb-1 pt-1.5 text-[12px] font-medium text-faint">{title}</div>
        {children}
      </div>
    </>
  );
}

function RailMenuItem({ href, icon, label, hint }: { href: string; icon: IconName; label: string; hint: string }) {
  return (
    <Link href={href} role="menuitem" className="flex items-center gap-3 rounded-lg px-2.5 py-2 hover:bg-surface">
      <span className="inline-flex h-8 w-8 flex-none items-center justify-center rounded-lg border border-line bg-white text-[#475467]">
        <Icon name={icon} size={15} />
      </span>
      <span className="min-w-0">
        <span className="block text-[13.5px] font-medium text-navy">{label}</span>
        <span className="block truncate text-[12px] text-muted">{hint}</span>
      </span>
    </Link>
  );
}

function AlertList({ alerts, onPick }: { alerts: Alert[]; onPick: () => void }) {
  if (!alerts.length)
    return (
      <div className="flex flex-col items-center gap-1.5 px-4 py-7 text-center">
        <Icon name="bell" size={18} className="text-faint" />
        <div className="text-[13.5px] font-medium">You&apos;re all caught up</div>
        <p className="text-[12.5px] text-muted">Leads the AI passes to your team show here.</p>
      </div>
    );
  return (
    <div className="flex flex-col">
      {alerts.map((a) => (
        <Link key={a.id} href="/setter-console" onClick={onPick} className="flex items-start gap-2.5 rounded-lg px-2.5 py-2 hover:bg-surface">
          <span className={`mt-1.5 h-2 w-2 flex-none rounded-full ${a.priority === "urgent" ? "bg-bad" : a.priority === "high" ? "bg-warn" : "bg-brand"}`} />
          <span className="min-w-0 flex-1">
            <span className="block truncate text-[13px] font-medium text-navy">{a.setter_threads?.contact_name || "A lead"}</span>
            <span className="block truncate text-[12px] text-muted">{a.reason}</span>
          </span>
        </Link>
      ))}
      <Link href="/setter-console" onClick={onPick} className="mt-1 rounded-lg px-2.5 py-2 text-[12.5px] font-medium text-brand hover:bg-surface">
        Open the queue
      </Link>
    </div>
  );
}

// ---------------------------------------------------------------- Menu panel

function Panel({ pathname, user, onCommand, onClose }: { pathname: string; user: ShellUser; onCommand: () => void; onClose?: () => void }) {
  const menu = navFor(user.permissions);
  return (
    <nav aria-label="Main" className="flex h-full w-[248px] flex-none flex-col border-r border-line bg-white">
      <div className="flex flex-none flex-col gap-2 px-3 pb-2 pt-3">
        <div className="flex items-center gap-1">
          <div className="min-w-0 flex-1">
            <WorkspaceSwitcher user={user} />
          </div>
          {onClose && (
            <button type="button" onClick={onClose} aria-label="Close menu" className="inline-flex h-8 w-8 flex-none items-center justify-center rounded-lg text-muted hover:bg-surface hover:text-navy">
              <Icon name="x" size={16} />
            </button>
          )}
        </div>
        <button type="button" onClick={onCommand} className="flex h-9 w-full items-center gap-2 rounded-lg border border-line bg-white px-2.5 text-left text-[13.5px] text-faint shadow-[0_1px_2px_rgba(16,24,40,0.04)] transition-colors hover:border-line-strong">
          <Icon name="search" size={15} />
          <span className="flex-1">Search…</span>
          <kbd className="rounded border border-line px-1.5 py-px font-sans text-[11px] text-muted">Ctrl K</kbd>
        </button>
        <Link href="/contacts" title="New leads in the last 7 days" className="flex h-8 items-center gap-2.5 rounded-lg px-2 text-[13.5px] text-[#344054] hover:bg-surface">
          <Icon name="activity" size={16} strokeWidth={1.7} className="text-[#667085]" />
          <span className="flex-1">New leads this week</span>
          <span className="rounded-md bg-chip px-1.5 text-[12px] font-semibold tabular-nums text-brand-dark">{user.leadsThisWeek}</span>
        </Link>
      </div>

      <NavList pathname={pathname} groups={menu.nav.filter((g) => !user.hiddenNav?.includes(g.key))} settings={menu.settings} />

      <div className="flex-none border-t border-line p-2">
        <UserMenu user={user} />
      </div>
    </nav>
  );
}

/** Your name at the foot of the menu, opening profile, members and sign out. */
function UserMenu({ user }: { user: ShellUser }) {
  const [open, setOpen] = useState(false);
  return (
    <div className="relative">
      <button type="button" onClick={() => setOpen((o) => !o)} aria-expanded={open} aria-label="Your account" className="flex w-full items-center gap-2.5 rounded-lg p-1.5 text-left transition-colors hover:bg-surface">
        <span className="inline-flex h-8 w-8 flex-none items-center justify-center rounded-full bg-[#eef0f3] text-[12px] font-semibold text-navy">{user.initials}</span>
        <span className="min-w-0 flex-1">
          <span className="block truncate text-[13.5px] font-medium leading-tight">{user.name}</span>
          <span className="block truncate text-[12px] text-faint">{user.email}</span>
        </span>
        <Icon name="more" size={16} className="text-faint" />
      </button>
      {open && (
        <>
          <button type="button" aria-label="Close" className="fixed inset-0 z-40 cursor-default" onClick={() => setOpen(false)} />
          <div className="rise absolute bottom-[calc(100%+6px)] left-0 z-50 w-60 rounded-xl border border-line bg-white p-1.5 text-navy shadow-[var(--shadow-pop)]">
            <div className="px-3 py-2">
              <div className="truncate text-[13.5px] font-medium">{user.name}</div>
              <div className="truncate text-[12px] text-muted">{user.email}</div>
            </div>
            <div className="my-1 h-px bg-line" />
            <MenuLink href="/settings" icon="user" onClick={() => setOpen(false)}>Profile and settings</MenuLink>
            <MenuLink href="/settings/team" icon="team" onClick={() => setOpen(false)}>Members</MenuLink>
            <MenuLink href="/settings/branding" icon="layout" onClick={() => setOpen(false)}>Branding and menu</MenuLink>
            <div className="my-1 h-px bg-line" />
            <form action="/auth/signout" method="post">
              <button type="submit" className="flex h-9 w-full items-center gap-2.5 rounded-lg px-3 text-[13.5px] text-navy hover:bg-surface">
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
  const [open, setOpen] = useState(false);
  const alerts = useAlerts(user.permissions.includes("inbox.send") || user.permissions.includes("ai.manage"), user.workspaceId);

  return (
    <header className="sticky top-0 z-30 flex h-14 items-center gap-2 border-b border-line bg-white/90 px-3 backdrop-blur-md sm:px-6">
      <button type="button" onClick={onMenu} aria-label="Open menu" className="inline-flex h-9 w-9 items-center justify-center rounded-lg text-navy hover:bg-surface lg:hidden">
        <Icon name="menu" size={19} />
      </button>

      <form
        role="search"
        onSubmit={(e) => {
          e.preventDefault();
          router.push(`/contacts${q.trim() ? `?q=${encodeURIComponent(q.trim())}` : ""}`);
        }}
        className="hidden h-9 min-w-0 max-w-[340px] flex-1 items-center gap-2 rounded-lg border border-line bg-white px-2.5 transition-colors focus-within:border-line-strong sm:flex"
      >
        <Icon name="search" size={15} className="text-faint" />
        <label className="sr-only" htmlFor="global-search">Search contacts</label>
        <input id="global-search" type="search" value={q} onChange={(e) => setQ(e.target.value)} placeholder="Search contacts" className="min-w-0 flex-1 bg-transparent text-[13.5px] text-navy outline-none placeholder:text-faint" />
      </form>

      <div className="ml-auto flex items-center gap-1.5">
        <button type="button" onClick={onCommand} aria-label="Search" className="inline-flex h-9 w-9 items-center justify-center rounded-lg text-muted hover:bg-surface hover:text-navy sm:hidden">
          <Icon name="search" size={18} />
        </button>
        {user.permissions.includes("calls.make") && <PhoneButton />}
        <button type="button" onClick={onCommand} className="btn-ghost inline-flex h-9 items-center gap-2 rounded-lg px-3 text-[13px] font-medium">
          <Icon name="spark" size={15} className="text-brand" />
          <span className="hidden sm:inline">Ask AI</span>
        </button>
        <div className="relative lg:hidden">
          <button type="button" onClick={() => setOpen((o) => !o)} aria-expanded={open} aria-label="Notifications" className="relative inline-flex h-9 w-9 items-center justify-center rounded-lg border border-line bg-white text-[#667085] hover:text-navy">
            <Icon name="bell" size={16} />
            {alerts.length > 0 && <span className="absolute -right-1 -top-1 inline-flex h-[17px] min-w-[17px] items-center justify-center rounded-full bg-navy px-1 text-[10px] font-semibold text-white ring-2 ring-white">{alerts.length}</span>}
          </button>
          {open && (
            <Popover onClose={() => setOpen(false)} width="w-[320px]">
              <AlertList alerts={alerts} onPick={() => setOpen(false)} />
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

function WorkspaceSwitcher({ user }: { user: ShellUser }) {
  const [open, setOpen] = useState(false);
  const [creating, setCreating] = useState(false);

  return (
    <div className="relative">
      <button type="button" onClick={() => setOpen((o) => !o)} aria-expanded={open} title={user.workspace} className="flex w-full items-center gap-2.5 rounded-lg p-1.5 text-left transition-colors hover:bg-surface">
        <span className="relative inline-flex h-8 w-8 flex-none items-center justify-center overflow-hidden rounded-lg bg-brand text-[13px] font-semibold text-[var(--color-on-brand,#ffffff)]">
          {user.logo ? (
            // eslint-disable-next-line @next/next/no-img-element
            <img src={user.logo} alt="" className="h-full w-full bg-white object-contain p-0.5" />
          ) : (
            user.workspace.charAt(0).toUpperCase()
          )}
          {user.invites.length > 0 && <span className="absolute -right-0.5 -top-0.5 h-2.5 w-2.5 rounded-full border-2 border-white bg-bad" />}
        </span>
        <span className="min-w-0 flex-1">
          <span className="block truncate text-[14px] font-semibold leading-tight">{user.workspace}</span>
          <span className="block text-[12px] capitalize text-faint">{user.role}</span>
        </span>
        <Icon name="chevronsUpDown" size={15} className="text-faint" />
      </button>

      {open && (
        <>
          <button type="button" aria-label="Close" className="fixed inset-0 z-40 cursor-default" onClick={() => setOpen(false)} />
          <div className="rise absolute inset-x-0 top-[calc(100%+6px)] z-50 rounded-xl border border-line bg-white p-1.5 text-navy shadow-[var(--shadow-pop)]">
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
    <main className="mx-auto flex min-h-[60vh] w-full max-w-[520px] flex-col items-center justify-center gap-3 px-6 text-center">
      <span className="inline-flex h-11 w-11 items-center justify-center rounded-lg border border-line bg-white text-muted">
        <Icon name="lock" size={20} />
      </span>
      <h1 className="text-[18px] font-semibold tracking-[-0.015em]">You don&apos;t have access to this</h1>
      <p className="text-[14.5px] text-muted">Ask the workspace owner to give you access in Settings, Members.</p>
      <Link href="/dashboard" className="btn-primary inline-flex h-9 items-center gap-2 rounded-lg px-4 text-[13px] font-semibold">
        <Icon name="home" size={15} /> Go to Home
      </Link>
    </main>
  );
}

/** The phone button in the top bar: opens the floating dialler on any page. */
function PhoneButton() {
  const { openDialler, busy } = usePhone();
  return (
    <button type="button" onClick={() => openDialler()} aria-label="Open the dialler" title="Make a call" className="btn-ghost relative inline-flex h-9 items-center gap-2 rounded-lg px-3 text-[13px] font-medium">
      <Icon name="phone" size={15} className="text-brand" />
      <span className="hidden md:inline">Call</span>
      {busy && <span className="absolute -right-1 -top-1 h-2.5 w-2.5 animate-pulse rounded-full bg-[#18C29C] ring-2 ring-canvas" />}
    </button>
  );
}

