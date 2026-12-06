"use client";

import Link from "next/link";
import { useEffect, useLayoutEffect, useRef, useState } from "react";
import { Icon } from "@/components/icon";
import { activeGroup, activeLink, type NavGroup } from "@/lib/nav";

// The menu. Open: groups unfold underneath like a tree, with the page you're on raised.
// Folded to icons: resting on an icon opens a small card with that area's pages.

type Tone = { dark: boolean; tone?: "colour" | "light" | "dark" };

function itemClass(on: boolean, dark: boolean, tone: Tone["tone"] = dark ? "dark" : "light") {
  if (tone === "colour") return on ? "border-transparent bg-white font-semibold text-navy shadow-[0_6px_16px_-8px_rgba(0,0,0,0.35)]" : "border-transparent text-white/80 hover:bg-white/10 hover:text-white";
  if (dark) return on ? "border-transparent bg-white/10 font-semibold text-white" : "border-transparent text-white/70 hover:bg-white/[0.06] hover:text-white";
  return on ? "border-line bg-white font-semibold text-navy shadow-[var(--shadow-raise)]" : "border-transparent text-[#3d4655] hover:bg-[#f0f1f4] hover:text-navy";
}

export function NavList({ pathname, collapsed, mobile, groups, dark, tone = dark ? "dark" : "light" }: { pathname: string; collapsed: boolean; mobile: boolean; groups: NavGroup[] } & Tone) {
  const current = activeGroup(pathname);
  const [open, setOpen] = useState<Set<string>>(() => new Set(current ? [current] : []));

  // Moving to another area opens its group (the others stay as they were).
  useEffect(() => {
    if (!current) return;
    // eslint-disable-next-line react-hooks/set-state-in-effect
    setOpen((o) => (o.has(current) ? o : new Set(o).add(current)));
  }, [current]);

  if (collapsed && !mobile) return <Rail pathname={pathname} groups={groups} dark={dark} tone={tone} />;

  function toggle(key: string) {
    setOpen((o) => {
      const n = new Set(o);
      if (n.has(key)) n.delete(key);
      else n.add(key);
      return n;
    });
  }

  return (
    <div className="quiet-scroll min-h-0 flex-1 overflow-y-auto px-3 pb-3">
      <ul className="flex flex-col gap-0.5">
        {groups.map((g, i) => {
          const hasLinks = Boolean(g.links && g.links.length > 1);
          const inHere = g.key === current;
          const isOpen = hasLinks && open.has(g.key);
          const label = i === 0 ? "Overview" : g.section;
          return (
            <li key={g.key}>
              {label && <div className={`px-2.5 pb-1.5 text-[11px] font-medium uppercase tracking-[0.06em] ${i === 0 ? "pt-1" : "pt-4"} ${tone === "colour" ? "text-white/55" : dark ? "text-white/40" : "text-faint"}`}>{label}</div>}
              {hasLinks ? (
                <button
                  type="button"
                  onClick={() => toggle(g.key)}
                  aria-expanded={isOpen}
                  className={`nav-item flex h-9 w-full items-center gap-2.5 rounded-[10px] border border-transparent px-2.5 text-left text-[13.5px] ${dark ? (inHere ? "font-semibold text-white" : `${tone === "colour" ? "text-white/80 hover:bg-white/10" : "text-white/70 hover:bg-white/[0.06]"} hover:text-white`) : inHere ? "font-semibold text-navy" : "text-[#3d4655] hover:bg-[#f0f1f4] hover:text-navy"}`}
                >
                  <Icon name={g.icon} size={17} strokeWidth={1.7} className={inHere ? (tone === "dark" ? "text-turquoise" : tone === "colour" && !g.links ? "text-brand" : tone === "colour" ? "text-white" : "text-brand") : dark ? "" : "text-[#667085]"} />
                  <span className="min-w-0 flex-1 truncate">{g.label}</span>
                  <Icon name="chevronDown" size={15} className={`transition-transform duration-200 ${isOpen ? "rotate-180" : ""} ${dark ? "text-white/40" : "text-faint"}`} />
                </button>
              ) : (
                <Link
                  href={g.href}
                  aria-current={inHere ? "page" : undefined}
                  className={`nav-item flex h-9 items-center gap-2.5 rounded-[10px] border px-2.5 text-[13.5px] ${itemClass(inHere, dark, tone)}`}
                >
                  <Icon name={g.icon} size={17} strokeWidth={1.7} className={inHere ? (tone === "dark" ? "text-turquoise" : tone === "colour" && !g.links ? "text-brand" : tone === "colour" ? "text-white" : "text-brand") : dark ? "" : "text-[#667085]"} />
                  <span className="min-w-0 flex-1 truncate">{g.label}</span>
                  {g.soon && <Soon dark={dark} />}
                </Link>
              )}
              {isOpen && g.links && <Tree pathname={pathname} links={g.links} dark={dark} tone={tone} />}
            </li>
          );
        })}
      </ul>
    </div>
  );
}

function Soon({ dark }: { dark: boolean }) {
  return <span className={`rounded-md px-1.5 py-px text-[10px] font-medium ${dark ? "bg-white/10 text-white/60" : "bg-[#f0f1f4] text-faint"}`}>Soon</span>;
}

/** A group's pages, joined to it by thin curved lines. */
function Tree({ pathname, links, dark, tone, onPick }: { pathname: string; links: NonNullable<NavGroup["links"]>; dark: boolean; tone?: Tone["tone"]; onPick?: () => void }) {
  const on = activeLink(pathname, links);
  const line = tone === "colour" ? "before:border-white/25 after:bg-white/25" : dark ? "before:border-white/15 after:bg-white/15" : "before:border-[#d9dde3] after:bg-[#d9dde3]";
  return (
    <ul className="rise relative mb-1 ml-[19px] mt-0.5 flex flex-col gap-0.5 pl-[14px]">
      {links.map((l, i) => (
        <li
          key={l.href}
          className={`relative before:absolute before:-left-[14px] before:top-0 before:h-[18px] before:w-[10px] before:rounded-bl-[7px] before:border-b before:border-l before:content-[''] ${i < links.length - 1 ? "after:absolute after:-left-[14px] after:top-0 after:h-full after:w-px after:content-['']" : ""} ${line}`}
        >
          <Link
            href={l.href}
            onClick={onPick}
            aria-current={on === l.href ? "page" : undefined}
            className={`nav-item flex h-8 items-center gap-2 rounded-[9px] border px-2.5 text-[13px] ${itemClass(on === l.href, dark, tone)}`}
          >
            <span className="min-w-0 flex-1 truncate">{l.label}</span>
            {on === l.href && <span aria-hidden className={`h-1.5 w-1.5 rounded-full ${tone === "dark" ? "bg-turquoise" : "bg-brand"}`} />}
            {l.soon && <Soon dark={dark} />}
          </Link>
        </li>
      ))}
    </ul>
  );
}

/** The folded menu: icons only, with a card of pages beside the one under the pointer. */
function Rail({ pathname, groups, dark, tone }: { pathname: string; groups: NavGroup[]; dark: boolean; tone?: Tone["tone"] }) {
  const current = activeGroup(pathname);
  const [hover, setHover] = useState<{ key: string; itemTop: number; itemBottom: number; left: number } | null>(null);
  const closeTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const panel = useRef<HTMLDivElement>(null);

  useLayoutEffect(() => {
    const el = panel.current;
    if (!el || !hover) return;
    const h = el.offsetHeight;
    let top = hover.itemTop - 8;
    if (top + h > window.innerHeight - 8) top = Math.max(8, Math.min(hover.itemBottom + 8, window.innerHeight - 8) - h);
    el.style.top = `${top}px`;
  }, [hover]);

  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect
    setHover(null);
  }, [pathname]);

  function show(key: string, el: HTMLElement) {
    if (closeTimer.current) clearTimeout(closeTimer.current);
    const r = el.getBoundingClientRect();
    const nav = el.closest("nav")?.getBoundingClientRect();
    setHover({ key, itemTop: r.top, itemBottom: r.bottom, left: (nav?.right ?? r.right) + 8 });
  }
  function closeSoon() {
    if (closeTimer.current) clearTimeout(closeTimer.current);
    closeTimer.current = setTimeout(() => setHover(null), 260);
  }

  const g = hover ? groups.find((x) => x.key === hover.key) : null;

  return (
    <div className="quiet-scroll min-h-0 flex-1 overflow-y-auto px-3 pb-3">
      <ul className="flex flex-col items-center gap-1">
        {groups.map((x, i) => {
          const on = x.key === current;
          return (
            <li key={x.key} className="w-full">
              {i > 0 && x.section && <div className={`mx-auto my-2 h-px w-6 ${dark ? "bg-white/10" : "bg-line"}`} />}
              <Link
                href={x.href}
                aria-label={x.label}
                aria-current={on ? "page" : undefined}
                onMouseEnter={(e) => show(x.key, e.currentTarget)}
                onMouseLeave={closeSoon}
                onFocus={(e) => show(x.key, e.currentTarget)}
                className={`nav-item mx-auto flex h-10 w-10 items-center justify-center rounded-[11px] border ${itemClass(on, dark, tone)} ${on ? (tone === "dark" ? "text-turquoise" : "text-brand") : ""}`}
              >
                <Icon name={x.icon} size={18} strokeWidth={1.7} />
              </Link>
            </li>
          );
        })}
      </ul>
      {g && hover && (
        <div
          ref={panel}
          role="menu"
          aria-label={`${g.label} pages`}
          onMouseEnter={() => closeTimer.current && clearTimeout(closeTimer.current)}
          onMouseLeave={closeSoon}
          style={{ left: hover.left - 8, top: hover.itemTop - 8 }}
          className="flyout fixed z-[60] pl-2"
        >
          <div className="w-[236px] rounded-2xl border border-line bg-[#fbfbfc] p-2 text-navy shadow-[var(--shadow-pop)]">
            <div className="px-2.5 pb-1.5 pt-1 text-[11px] font-medium uppercase tracking-[0.06em] text-faint">{g.label}</div>
            {g.links && g.links.length > 1 ? (
              <Tree pathname={pathname} links={g.links} dark={false} onPick={() => setHover(null)} />
            ) : (
              <Link href={g.href} onClick={() => setHover(null)} className={`nav-item flex h-8 items-center rounded-[9px] border px-2.5 text-[13px] ${itemClass(g.key === current, false)}`}>
                Open {g.label}
              </Link>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
