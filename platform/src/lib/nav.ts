import type { IconName } from "@/components/icon";
import type { Permission } from "@/lib/permissions";

// The whole product as a map. Each menu area opens to its pages. Live pages link
// straight to their screen; pages still being built ("soon") open a preview at /soon/<slug>.

export type NavLink = { label: string; href: string; soon?: boolean; hint?: string };
export type NavGroup = { key: string; label: string; icon: IconName; href: string; soon?: boolean; links?: NavLink[]; section?: string };

export type SoonPage = { slug: string; title: string; tagline: string; icon: IconName; bullets: string[]; group: string };

const S = (slug: string) => `/soon/${slug}`;

export const SOON_PAGES: SoonPage[] = [
  // Home
  { slug: "morning-brief", group: "home", icon: "home", title: "Morning brief", tagline: "What the AI did overnight and what needs you today.", bullets: ["Leads answered and calls booked", "Decisions waiting for you", "One click to act"] },
  { slug: "ai-tasks", group: "home", icon: "tasks", title: "AI task list", tagline: "Tasks split into what the AI can do and what only you can do.", bullets: ["Reviewed overnight", "\"Do it\" button for AI tasks", "Everything logged"] },
  { slug: "roadmap", group: "home", icon: "activity", title: "Business roadmap", tagline: "Your plan to the revenue goal, with live progress.", bullets: ["Goals and milestones", "Progress from real numbers", "Weekly check-in"] },
  // Inbox
  { slug: "chat-widget", group: "inbox", icon: "inbox", title: "Website chat", tagline: "A chat bubble for any website, answered by your AI setter.", bullets: ["Chats land in the inbox", "Collects name and phone", "AI replies day and night"] },
  { slug: "social-dms", group: "inbox", icon: "share", title: "Instagram and Facebook", tagline: "Instagram and Facebook messages in the inbox.", bullets: ["Reply without leaving Scalency", "The AI answers new enquiries", "Leads created automatically"] },
  { slug: "whatsapp", group: "inbox", icon: "inbox", title: "WhatsApp", tagline: "WhatsApp conversations next to email and texts.", bullets: ["One thread per person", "Templates for first messages", "Needs Meta approval"] },
  { slug: "tickets", group: "inbox", icon: "check", title: "Tickets", tagline: "Support requests with an owner and a status.", bullets: ["From email and chat", "Assign and track", "Reply templates"] },
  { slug: "comments", group: "inbox", icon: "at", title: "Comments", tagline: "YouTube, Instagram and TikTok comments in one place.", bullets: ["Reply from Scalency", "AI suggested replies", "Leads from comments"] },
  // Phone
  { slug: "power-dialer", group: "phone", icon: "phone", title: "Power dialer", tagline: "Call through a list with one click.", bullets: ["Next call starts when you're ready", "Outcome and notes after each call", "Every call recorded and logged"] },
  { slug: "call-reporting", group: "phone", icon: "chart", title: "Call reports", tagline: "Calls made, answered, missed and booked.", bullets: ["By person and number", "AI call scores", "Busiest times"] },
  // AI
  { slug: "ai-agents", group: "ai", icon: "zap", title: "AI agents", tagline: "Jobs the AI runs for you, written in plain English.", bullets: ["\"Every Monday, chase unpaid invoices\"", "Runs on a schedule or when something happens", "Every action logged"] },
  { slug: "meeting-recorder", group: "ai", icon: "video", title: "Meeting recorder", tagline: "Records calls and meetings, then writes notes and tasks.", bullets: ["Transcripts", "Summaries on the contact", "One-click tasks"] },
  { slug: "call-coaching", group: "ai", icon: "mic", title: "Call coaching", tagline: "Every sales call scored, with 3 things to improve.", bullets: ["Opener, questions, objections, next step", "Scores over time", "Best calls to learn from"] },
  { slug: "dictation", group: "ai", icon: "mic", title: "Voice typing", tagline: "Speak instead of typing, anywhere in Scalency.", bullets: ["Works in every text box", "Tidies up as you speak", "Any accent"] },
  // Contacts and sales
  { slug: "smart-lists", group: "contacts", icon: "filter", title: "Smart lists", tagline: "Saved filters that update themselves.", bullets: ["Filter by tags, fields and activity", "Bulk email, text or tag", "Share lists with the team"] },
  { slug: "import", group: "contacts", icon: "upload", title: "Import contacts", tagline: "Bring contacts from a spreadsheet or another CRM.", bullets: ["AI matches the columns", "Skips duplicates", "Tags and stages come too"] },
  { slug: "call-log", group: "contacts", icon: "phone", title: "Sales call log", tagline: "Every sales call and its outcome.", bullets: ["Close rate and show rate", "By person", "Linked to the deal"] },
  { slug: "playbook", group: "contacts", icon: "book", title: "Sales playbook", tagline: "Scripts, questions and objection answers for the team.", bullets: ["Discovery questions", "Pricing rules", "Objection handling"] },
  // Marketing
  { slug: "email-campaigns", group: "marketing", icon: "mail", title: "Email campaigns", tagline: "Send newsletters and offers to a list or tag.", bullets: ["Email builder", "AI writes the email", "Opens, clicks and unsubscribes"] },
  { slug: "sms-campaigns", group: "marketing", icon: "phone", title: "Text campaigns", tagline: "Bulk texts with opt-out handled.", bullets: ["Send to a tag or list", "Quiet hours respected", "Replies land in the inbox"] },
  { slug: "social-planner", group: "marketing", icon: "share", title: "Social planner", tagline: "Plan, write and schedule posts.", bullets: ["Instagram, Facebook, LinkedIn, TikTok", "Calendar view", "AI writes the captions"] },
  { slug: "ads", group: "marketing", icon: "megaphone", title: "Ads", tagline: "Meta ads: spend, leads and cost per booked call.", bullets: ["AI ad copy", "Audience ideas", "Which ads bring sales"] },
  { slug: "reviews", group: "marketing", icon: "star", title: "Reviews", tagline: "Google and Facebook reviews in one place.", bullets: ["Reply from Scalency", "AI suggested replies", "Alerts for bad reviews"] },
  { slug: "google-business", group: "marketing", icon: "globe", title: "Google Business Profile", tagline: "Posts, calls and reviews from Google.", bullets: ["Post updates", "See calls and searches", "Reply to reviews"] },
  { slug: "surveys", group: "marketing", icon: "form", title: "Quizzes and surveys", tagline: "Quizzes that score and tag leads.", bullets: ["Logic based on answers", "Results pages", "Answers saved to fields"] },
  { slug: "webinars", group: "marketing", icon: "video", title: "Events and webinars", tagline: "Sign-up pages, reminders and replays.", bullets: ["Sign-up pages", "Reminder sequences", "Replay follow-ups"] },
  { slug: "affiliates", group: "marketing", icon: "team", title: "Referrals", tagline: "Clients and partners who refer customers.", bullets: ["Referral links", "Rewards tracking", "Partner portal"] },
  { slug: "trigger-links", group: "marketing", icon: "link", title: "Trigger links", tagline: "Links that tag people and start workflows when clicked.", bullets: ["Track who clicked", "Start follow-ups", "Use in any message"] },
  // Outbound
  { slug: "lead-finder", group: "outbound", icon: "search", title: "Lead finder", tagline: "Businesses by niche and area, found every week.", bullets: ["Google, Companies House and directories", "About 100 per niche and area", "Straight into your contacts"] },
  { slug: "lead-research", group: "outbound", icon: "eye", title: "Lead research", tagline: "The AI visits each website and scores the fit out of 100.", bullets: ["Issues it can fix", "Decision maker and contact details", "Sources recorded"] },
  { slug: "cold-email", group: "outbound", icon: "send", title: "Cold email", tagline: "A personal email for each lead, written by the AI.", bullets: ["Emails 1 to 3 per lead", "Replies read and answered", "Positive replies booked"] },
  { slug: "mailboxes", group: "outbound", icon: "mail", title: "Mailboxes", tagline: "Sending mailboxes, warmed up and rotated.", bullets: ["Warm-up", "Daily limits", "Health checks"] },
  { slug: "upwork", group: "outbound", icon: "file", title: "Upwork jobs", tagline: "Matching jobs found, proposals drafted by the AI.", bullets: ["Filters by skill and budget", "AI drafts the proposal", "You review and send"] },
  // Sites and content
  { slug: "blogs", group: "sites", icon: "edit", title: "Blog and SEO", tagline: "AI-written posts and location pages on your site.", bullets: ["Weekly posts", "City and area pages", "Your own domain"] },
  { slug: "link-in-bio", group: "sites", icon: "link", title: "Link in bio", tagline: "One simple page for your social profiles.", bullets: ["Your links and booking page", "Click tracking", "Your brand"] },
  { slug: "content-board", group: "sites", icon: "columns", title: "Content board", tagline: "Every piece of content, from idea to posted.", bullets: ["Ideas from your calls", "Scripts and teleprompter", "Ready-to-film cards"] },
  { slug: "recorder", group: "sites", icon: "video", title: "Recorder", tagline: "Record your screen and camera in the browser.", bullets: ["Share with a link", "AI step-by-step guides", "Viewer alerts"] },
  { slug: "video-review", group: "sites", icon: "play", title: "Video review", tagline: "Review edits and ask for changes at a timestamp.", bullets: ["Comments on the timeline", "Versions", "Approve in one click"] },
  // Payments
  { slug: "invoices", group: "payments", icon: "card", title: "Invoices", tagline: "Send invoices and get paid online.", bullets: ["Card and bank payments", "Automatic reminders", "Recurring invoices"] },
  { slug: "products", group: "payments", icon: "tag", title: "Products", tagline: "Your services and prices in one place.", bullets: ["One-off and recurring prices", "Use in invoices and pages", "Tax settings"] },
  { slug: "subscriptions", group: "payments", icon: "refresh", title: "Subscriptions", tagline: "Retainers and memberships billed automatically.", bullets: ["Monthly or yearly billing", "Failed payment follow-ups", "Pause or cancel"] },
  { slug: "payment-links", group: "payments", icon: "link", title: "Payment links", tagline: "Share a link, get paid.", bullets: ["No website needed", "Text-to-pay", "Payments start workflows"] },
  { slug: "transactions", group: "payments", icon: "pound", title: "Transactions", tagline: "Every payment and refund.", bullets: ["Filter by date and status", "Refunds in one click", "Export for accounts"] },
  // Clients
  { slug: "client-portal", group: "clients", icon: "user", title: "Client portal", tagline: "Clients log in to see bookings, invoices, files and messages.", bullets: ["Your brand", "Files and updates", "Messages with your team"] },
  { slug: "projects", group: "clients", icon: "columns", title: "Projects and tasks", tagline: "Client work after the sale, on a board.", bullets: ["Tasks, owners and due dates", "Templates per service", "Client can see progress"] },
  { slug: "approvals", group: "clients", icon: "checkCircle", title: "Approval queue", tagline: "Everything the AI builds, waiting for a yes.", bullets: ["Approve or ask for changes in plain words", "Pages, emails, workflows, ads", "One reviewer"] },
  { slug: "results-report", group: "clients", icon: "chart", title: "Client results report", tagline: "A monthly report per client.", bullets: ["Leads, bookings and revenue", "Hours and money saved", "Sent automatically"] },
  { slug: "courses", group: "clients", icon: "book", title: "Courses and training", tagline: "Courses for customers or training for a client's team.", bullets: ["Lessons, videos and quizzes", "Paid or free access", "Progress tracking"] },
  { slug: "communities", group: "clients", icon: "team", title: "Community", tagline: "A members' space for your customers.", bullets: ["Groups and posts", "Events", "Paid memberships"] },
  // Automations
  { slug: "snapshots", group: "automation", icon: "copy", title: "Templates", tagline: "Save a whole setup and load it into a new workspace in one click.", bullets: ["Pipelines, workflows, pages and AI", "Industry templates", "Share with clients"] },
  // Reports
  { slug: "attribution", group: "reporting", icon: "activity", title: "Attribution", tagline: "The source and click path of every booking.", bullets: ["Ad, page and form", "First and last touch", "Revenue by source"] },
  { slug: "team-performance", group: "reporting", icon: "team", title: "Team performance", tagline: "Calls, replies, bookings and sales per person.", bullets: ["Daily and weekly", "Targets", "Leaderboard"] },
  { slug: "appointment-report", group: "reporting", icon: "calendar", title: "Appointment report", tagline: "Bookings, shows and no-shows.", bullets: ["Show rate by calendar", "By team member", "Trends over time"] },
  // Settings
  { slug: "hiring", group: "settings", icon: "team", title: "Hiring", tagline: "Roles, applicants and interview booking.", bullets: ["Job posts", "One-click shortlist", "Interview booking link"] },
  { slug: "white-label", group: "settings", icon: "layout", title: "White label", tagline: "Your own logo and domain for your clients.", bullets: ["Custom domain", "Your brand everywhere", "Client logins"] },
  { slug: "rebilling", group: "settings", icon: "pound", title: "Rebilling", tagline: "Charge clients for calls, texts and AI, with a markup.", bullets: ["Usage per client", "Your markup", "Automatic invoices"] },
];

export function soonPage(slug: string) {
  return SOON_PAGES.find((p) => p.slug === slug);
}

const soonLinks = (group: string): NavLink[] => SOON_PAGES.filter((p) => p.group === group).map((p) => ({ label: p.title, href: S(p.slug), soon: true }));

// The main menu: 13 areas, each opening to its pages. New features go inside an area, never as a
// new top-level item, so the menu stays short.
export const NAV: NavGroup[] = [
  { key: "home", label: "Home", icon: "home", href: "/dashboard", links: [{ label: "Dashboard", href: "/dashboard" }, { label: "Tasks", href: "/tasks" }, ...soonLinks("home")] },
  {
    key: "inbox",
    label: "Inbox",
    icon: "inbox",
    href: "/inbox",
    links: [{ label: "Conversations", href: "/inbox" }, { label: "Team chat", href: "/chat" }, ...soonLinks("inbox")],
  },
  {
    key: "phone",
    label: "Phone",
    icon: "phone",
    href: "/phone",
    links: [{ label: "Calls and dialler", href: "/phone" }, { label: "Phone numbers", href: "/phone/numbers" }, ...soonLinks("phone")],
  },
  {
    key: "ai",
    label: "AI",
    icon: "spark",
    href: "/agents",
    links: [
      { label: "AI setter", href: "/agents" },
      { label: "Command centre", href: "/command-centre" },
      { label: "Setter console", href: "/setter-console" },
      { label: "Knowledge", href: "/ai/knowledge" },
      { label: "Journeys", href: "/ai/journey" },
      { label: "Voice AI", href: "/ai/voice" },
      { label: "Show-up", href: "/ai/showup" },
      { label: "Reviews and rebooking", href: "/ai/retention" },
      { label: "Reactivation", href: "/ai/reactivate" },
      { label: "Test lab", href: "/qa" },
      { label: "Guardrails log", href: "/guardrails" },
      { label: "Usage", href: "/usage" },
      ...soonLinks("ai"),
    ],
  },
  {
    key: "contacts",
    section: "Sales",
    label: "Contacts and sales",
    icon: "users",
    href: "/contacts",
    links: [
      { label: "Contacts", href: "/contacts" },
      { label: "Pipeline", href: "/pipeline" },
      { label: "Opportunities", href: "/pipeline?view=list" },
      { label: "Notes", href: "/notes" },
      { label: "Companies", href: "/companies", soon: true },
      { label: "Proposals", href: "/contracts", soon: true },
      { label: "Client onboarding", href: "/onboarding", soon: true },
      ...soonLinks("contacts"),
    ],
  },
  {
    key: "calendar",
    label: "Calendar",
    icon: "calendar",
    href: "/calendar",
    links: [
      { label: "Schedule", href: "/calendar" },
      { label: "Calendars", href: "/calendar/booking-pages" },
      { label: "Availability", href: "/calendar/availability" },
      { label: "Connections", href: "/calendar/connections" },
    ],
  },
  { key: "payments", label: "Payments", icon: "card", href: S("invoices"), links: soonLinks("payments") },
  {
    key: "marketing",
    section: "Growth",
    label: "Marketing",
    icon: "megaphone",
    href: "/creative-studio",
    links: [{ label: "Creative studio", href: "/creative-studio" }, { label: "AI opportunity audit", href: "/audit" }, ...soonLinks("marketing")],
  },
  { key: "outbound", label: "Outbound", icon: "send", href: S("lead-finder"), links: soonLinks("outbound") },
  {
    key: "sites",
    label: "Sites and content",
    icon: "globe",
    href: "/funnels",
    links: [
      { label: "Websites", href: "/funnels?kind=website" },
      { label: "Funnels and pages", href: "/funnels" },
      { label: "Forms", href: "/forms" },
      { label: "Domains", href: "/domains" },
      { label: "QR codes", href: "/qr-codes" },
      ...soonLinks("sites"),
    ],
  },
  { key: "clients", label: "Clients", icon: "building", href: S("client-portal"), links: [{ label: "Results", href: "/ai-results" }, ...soonLinks("clients")] },
  {
    key: "automation",
    section: "Run",
    label: "Automations",
    icon: "zap",
    href: "/workflows",
    links: [{ label: "Workflows", href: "/workflows" }, { label: "Set up with AI", href: "/ai-builder" }, ...soonLinks("automation")],
  },
  { key: "reporting", label: "Reports", icon: "chart", href: "/revenue", links: [{ label: "Revenue", href: "/revenue" }, { label: "AI results", href: "/ai-results" }, ...soonLinks("reporting")] },
];

export const SETTINGS_NAV: NavGroup = {
  key: "settings",
  label: "Settings",
  icon: "settings",
  href: "/settings",
  links: [
    { label: "General", href: "/settings" },
    { label: "Pipeline", href: "/settings/pipeline" },
    { label: "Members", href: "/settings/team" },
    { label: "Roles and access", href: "/settings/roles" },
    { label: "Custom fields", href: "/settings/fields" },
    { label: "Email sending", href: "/settings/email" },
    { label: "Integrations and health", href: "/settings/integrations" },
    { label: "Branding and menu", href: "/settings/branding" },
    { label: "Billing", href: "/settings/billing", soon: true },
    { label: "Notifications", href: "/settings/notifications", soon: true },
    ...soonLinks("settings"),
  ],
};

/** Which group the current page belongs to. */
export function activeGroup(pathname: string) {
  let best: { key: string; len: number } | null = null;
  for (const g of [...NAV, SETTINGS_NAV]) {
    for (const href of [g.href, ...(g.links ?? []).map((l) => l.href)]) {
      if ((pathname === href || pathname.startsWith(href + "/")) && (!best || href.length > best.len)) best = { key: g.key, len: href.length };
    }
  }
  return best?.key;
}

export function activeLink(pathname: string, links: NavLink[]) {
  return links
    .map((l) => l.href)
    .filter((h) => pathname === h || pathname.startsWith(h + "/"))
    .sort((a, b) => b.length - a.length)[0];
}

// ---------------------------------------------------------------------------
// Access: people only see the parts of the product they're allowed to use.
// ---------------------------------------------------------------------------

/** Access a whole menu group needs. Groups not listed are open to everyone in the workspace. */
const GROUP_PERM: Record<string, Permission> = {
  payments: "payments.manage",
  marketing: "marketing.manage",
  outbound: "marketing.manage",
  sites: "sites.manage",
  ai: "ai.manage",
  reporting: "reporting.view",
  settings: "settings.manage",
};

/** Access a single page needs. */
export const PAGE_PERM: Record<string, Permission> = {
  "/workflows": "workflows.manage",
  "/calendar/booking-pages": "calendars.manage",
  "/ai-builder": "settings.manage",
  "/forms": "sites.manage",
  "/funnels": "sites.manage",
  "/domains": "sites.manage",
  "/setter-console": "inbox.send",
  "/command-centre": "inbox.send",
  "/ai": "ai.manage",
  "/usage": "ai.manage",
  "/qa": "ai.manage",
  "/guardrails": "ai.manage",
  "/revenue": "reporting.view",
  "/qr-codes": "sites.manage",
  "/campaigns": "marketing.manage",
  "/agents": "ai.manage",
  "/reports": "reporting.view",
  "/settings": "settings.manage",
  "/settings/pipeline": "pipeline.manage",
  "/settings/team": "team.manage",
  "/settings/roles": "team.manage",
  "/settings/fields": "settings.manage",
  "/settings/email": "settings.manage",
  "/settings/integrations": "settings.manage",
  "/settings/billing": "settings.manage",
  "/settings/notifications": "settings.manage",
  "/phone": "calls.make",
  "/soon/import": "contacts.import",
};

/** The access needed for a path, if any (the longest matching page wins). */
export function permForPath(path: string): Permission | undefined {
  const pathname = path.split("?")[0];
  const match = Object.keys(PAGE_PERM)
    .filter((h) => pathname === h || pathname.startsWith(h + "/"))
    .sort((a, b) => b.length - a.length)[0];
  if (match) return PAGE_PERM[match];
  const soon = pathname.startsWith("/soon/") ? SOON_PAGES.find((p) => `/soon/${p.slug}` === pathname)?.group : undefined;
  return soon ? GROUP_PERM[soon] : undefined;
}

/** The menu as this person should see it. */
export function navFor(perms: readonly string[]) {
  const has = (p?: Permission) => !p || perms.includes(p);
  const filter = (g: NavGroup): NavGroup | null => {
    if (!has(GROUP_PERM[g.key])) return null;
    if (!g.links) return has(PAGE_PERM[g.href]) ? g : null;
    const links = g.links.filter((l) => has(PAGE_PERM[l.href]) && has(permForPath(l.href)));
    if (!links.length) return null;
    const href = links.some((l) => l.href === g.href) ? g.href : links[0].href;
    return { ...g, href, links };
  };
  return {
    nav: NAV.map(filter).filter((g): g is NavGroup => Boolean(g)),
    settings: filter(SETTINGS_NAV),
  };
}
