import Link from "next/link";

/** Switches the Inbox between your own contacts' messages and the AI setter's conversations. */
export function InboxTabs({ view }: { view: "contacts" | "ai" }) {
  const tab = (on: boolean) => `flex-1 rounded-[8px] px-3 py-1.5 text-center text-[12.5px] font-medium transition-colors ${on ? "bg-white text-navy shadow-[var(--shadow-raise)]" : "text-muted hover:text-navy"}`;
  return (
    <nav aria-label="Inbox view" className="flex gap-1 rounded-[10px] bg-[#f2f3f5] p-1">
      <Link href="/inbox" aria-current={view === "contacts" ? "page" : undefined} className={tab(view === "contacts")}>
        Emails and texts
      </Link>
      <Link href="/inbox?view=ai" aria-current={view === "ai" ? "page" : undefined} className={tab(view === "ai")}>
        AI setter
      </Link>
    </nav>
  );
}
