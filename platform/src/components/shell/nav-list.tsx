"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { Icon } from "@/components/icon";
import { activeGroup, activeLink, type NavGroup, type NavLink } from "@/lib/nav";

// The menu: favourites first, then each area opening underneath like a tree. The tree lines and
// the page you're on take the workspace's colour, so they always match the brand.

const FAV_KEY = "scalency.favourites";
type Fav = { href: string; label: string };

function readFavs(): Fav[] {
  try {
    const v = JSON.parse(localStorage.getItem(FAV_KEY) ?? "[]");
    return Array.isArray(v) ? v.filter((f) => f && typeof f.href === "string" && typeof f.label === "string").slice(0, 12) : [];
  } catch {
    return [];
  }
}

export function NavList({ pathname, groups, settings }: { pathname: string; groups: NavGroup[]; settings: NavGroup | null }) {
  const current = activeGroup(pathname);
  const [open, setOpen] = useState<Set<string>>(() => new Set(current ? [current] : []));
  const [favs, setFavs] = useState<Fav[]>([]);

  // Favourites live in this browser.
  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect
    setFavs(readFavs());
  }, []);

  // Moving to another area opens its group (the others stay as they were).
  useEffect(() => {
    if (!current) return;
    // eslint-disable-next-line react-hooks/set-state-in-effect
    setOpen((o) => (o.has(current) ? o : new Set(o).add(current)));
  }, [current]);

  function toggle(key: string) {
    setOpen((o) => {
      const n = new Set(o);
      if (n.has(key)) n.delete(key);
      else n.add(key);
      return n;
    });
  }

  function toggleFav(l: Fav) {
    setFavs((f) => {
      const next = f.some((x) => x.href === l.href) ? f.filter((x) => x.href !== l.href) : [...f, { href: l.href, label: l.label }].slice(0, 12);
      try {
        localStorage.setItem(FAV_KEY, JSON.stringify(next));
      } catch {}
      return next;
    });
  }
  const isFav = (href: string) => favs.some((f) => f.href === href);
  const allLinks = [...groups, ...(settings ? [settings] : [])].flatMap((g) => (g.links ?? [{ label: g.label, href: g.href }]).map((l) => ({ ...l, icon: g.icon })));
  const favLinks = favs.map((f) => allLinks.find((l) => l.href === f.href)).filter((l): l is NavLink & { icon: NavGroup["icon"] } => Boolean(l));
  const here = activeLink(pathname, allLinks);

  return (
    <div className="quiet-scroll min-h-0 flex-1 overflow-y-auto px-3 pb-3">
      {favLinks.length > 0 && (
        <div className="pb-2">
          <SectionLabel>Favourites</SectionLabel>
          <ul className="flex flex-col gap-px">
            {favLinks.map((l) => (
              <li key={l.href} className="group/item relative">
                <Link href={l.href} aria-current={here === l.href ? "page" : undefined} className={`nav-item flex h-8 items-center gap-2.5 rounded-lg px-2 pr-8 text-[13.5px] ${here === l.href ? "bg-[#f2f4f7] font-medium text-navy" : "text-[#344054] hover:bg-[#f5f6f8] hover:text-navy"}`}>
                  <Icon name={l.icon} size={16} strokeWidth={1.7} className={here === l.href ? "text-brand" : "text-[#667085]"} />
                  <span className="min-w-0 flex-1 truncate">{l.label}</span>
                </Link>
                <Star on onClick={() => toggleFav(l)} />
              </li>
            ))}
          </ul>
        </div>
      )}

      <ul className="flex flex-col gap-px">
        {groups.map((g, i) => {
          const links = g.links ?? [];
          const hasLinks = links.length > 1;
          const inHere = g.key === current;
          const isOpen = hasLinks && open.has(g.key);
          return (
            <li key={g.key}>
              {g.section && i > 0 && <SectionLabel>{g.section}</SectionLabel>}
              {hasLinks ? (
                <button
                  type="button"
                  onClick={() => toggle(g.key)}
                  aria-expanded={isOpen}
                  className={`nav-item flex h-8 w-full items-center gap-2.5 rounded-lg px-2 text-left text-[13.5px] ${inHere ? "font-medium text-navy" : "text-[#344054] hover:bg-[#f5f6f8] hover:text-navy"}`}
                >
                  <Icon name={g.icon} size={16} strokeWidth={1.7} className={inHere ? "text-brand" : "text-[#667085]"} />
                  <span className="min-w-0 flex-1 truncate">{g.label}</span>
                  <Icon name="chevronDown" size={14} className={`text-faint transition-transform duration-200 ${isOpen ? "rotate-180" : ""}`} />
                </button>
              ) : (
                <div className="group/item relative">
                  <Link href={g.href} aria-current={inHere ? "page" : undefined} className={`nav-item flex h-8 items-center gap-2.5 rounded-lg px-2 pr-8 text-[13.5px] ${inHere ? "bg-[#f2f4f7] font-medium text-navy" : "text-[#344054] hover:bg-[#f5f6f8] hover:text-navy"}`}>
                    <Icon name={g.icon} size={16} strokeWidth={1.7} className={inHere ? "text-brand" : "text-[#667085]"} />
                    <span className="min-w-0 flex-1 truncate">{g.label}</span>
                  </Link>
                  <Star on={isFav(g.href)} onClick={() => toggleFav({ href: g.href, label: g.label })} />
                </div>
              )}
              {isOpen && <Tree pathname={pathname} links={links} isFav={isFav} onFav={toggleFav} />}
            </li>
          );
        })}
      </ul>
    </div>
  );
}

function SectionLabel({ children }: { children: React.ReactNode }) {
  return <div className="px-2 pb-1 pt-4 text-[12px] font-medium text-faint">{children}</div>;
}

/** Mark a page as a favourite: shows on hover, and stays shown once starred. */
function Star({ on, onClick }: { on: boolean; onClick: () => void }) {
  return (
    <button
      type="button"
      onClick={onClick}
      aria-label={on ? "Remove from favourites" : "Add to favourites"}
      title={on ? "Remove from favourites" : "Add to favourites"}
      className={`absolute right-1 top-1/2 inline-flex h-6 w-6 -translate-y-1/2 items-center justify-center rounded-md transition-opacity hover:bg-white ${on ? "text-[#e9a23b] opacity-100" : "text-faint opacity-0 focus-visible:opacity-100 group-hover/item:opacity-100"}`}
    >
      <svg width="14" height="14" viewBox="0 0 24 24" fill={on ? "currentColor" : "none"} stroke="currentColor" strokeWidth="1.8" strokeLinejoin="round" aria-hidden>
        <path d="m12 3 2.7 5.6 6.1.9-4.4 4.3 1 6.1L12 17l-5.4 2.9 1-6.1-4.4-4.3 6.1-.9L12 3Z" />
      </svg>
    </button>
  );
}

/** A group's pages, joined to it by thin curved lines in a tint of the workspace colour. */
function Tree({ pathname, links, isFav, onFav }: { pathname: string; links: NavLink[]; isFav: (href: string) => boolean; onFav: (l: Fav) => void }) {
  const on = activeLink(pathname, links);
  return (
    <ul className="rise relative mb-1 ml-[17px] mt-px flex flex-col gap-px pl-[15px]">
      {links.map((l, i) => {
        const here = on === l.href;
        return (
          <li key={l.href} className={`tree-item group/item relative ${here ? "is-here" : ""} ${i === links.length - 1 ? "is-last" : ""}`}>
            <Link
              href={l.href}
              aria-current={here ? "page" : undefined}
              className={`nav-item flex h-8 items-center gap-2 rounded-lg px-2 pr-8 text-[13px] ${here ? "bg-chip font-medium text-brand-dark" : "text-[#475467] hover:bg-[#f5f6f8] hover:text-navy"}`}
            >
              <span className="min-w-0 flex-1 truncate">{l.label}</span>
              {l.soon && <span className="rounded px-1.5 py-px text-[10.5px] font-medium text-faint ring-1 ring-line">Soon</span>}
            </Link>
            <Star on={isFav(l.href)} onClick={() => onFav({ href: l.href, label: l.label })} />
          </li>
        );
      })}
    </ul>
  );
}
