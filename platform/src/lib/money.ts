// Money helpers that work in the browser and on the server. Amounts are stored in pence (or cents).

export type LineItem = { name: string; qty: number; price_pence: number };

const SYMBOL: Record<string, string> = { GBP: "£", USD: "$", EUR: "€", CAD: "CA$", AUD: "A$", NGN: "₦" };
export const CURRENCIES = Object.keys(SYMBOL);

export function money(pence: number, currency = "GBP") {
  const v = (pence || 0) / 100;
  return `${SYMBOL[currency] ?? ""}${v.toLocaleString("en-GB", { minimumFractionDigits: v % 1 ? 2 : 0, maximumFractionDigits: 2 })}`;
}

/** Turns "1,250.50" or "£99" into pence. Returns null when it isn't a price. */
export function toPence(raw: string): number | null {
  const clean = String(raw ?? "").replace(/[£$€₦,\s]|CA|A(?=\$)/g, "");
  if (!/^\d+(\.\d{1,2})?$/.test(clean)) return null;
  return Math.round(Number(clean) * 100);
}

/** Cleans line items sent from a form and works out the total. */
export function cleanItems(raw: unknown): { items: LineItem[]; total: number } {
  const list = Array.isArray(raw) ? raw : [];
  const items: LineItem[] = [];
  for (const r of list.slice(0, 50)) {
    const o = (r ?? {}) as Record<string, unknown>;
    const name = String(o.name ?? "").trim().slice(0, 200);
    const qty = Math.max(0, Math.min(10000, Number(o.qty) || 0));
    const price = typeof o.price_pence === "number" ? Math.round(o.price_pence) : toPence(String(o.price ?? ""));
    if (!name || !qty || price === null || price < 0) continue;
    items.push({ name, qty, price_pence: Math.min(price, 100000000) });
  }
  return { items, total: items.reduce((s, i) => s + Math.round(i.qty * i.price_pence), 0) };
}

export function slugify(s: string, max = 60) {
  return s
    .toLowerCase()
    .normalize("NFKD")
    .replace(/[^a-z0-9\s-]/g, "")
    .trim()
    .replace(/[\s-]+/g, "-")
    .slice(0, max)
    .replace(/^-+|-+$/g, "");
}

export function appUrl() {
  return (process.env.NEXT_PUBLIC_APP_URL || "https://os.scalency.us").replace(/\/$/, "");
}

// Times typed into the app are UK times (Europe/London), whatever the server's clock says.
function londonOffsetMs(utcMs: number) {
  const p = Object.fromEntries(new Intl.DateTimeFormat("en-GB", { timeZone: "Europe/London", hourCycle: "h23", year: "numeric", month: "2-digit", day: "2-digit", hour: "2-digit", minute: "2-digit", second: "2-digit" }).formatToParts(new Date(utcMs)).map((x) => [x.type, x.value]));
  return Date.UTC(+p.year, +p.month - 1, +p.day, +p.hour, +p.minute, +p.second) - utcMs;
}

/** "2026-12-14T09:30" in UK time → ISO in UTC. */
export function londonToUtc(local: string) {
  const guess = Date.parse(`${local}:00Z`);
  return new Date(guess - londonOffsetMs(guess)).toISOString();
}

/** ISO → "2026-12-14T09:30" in UK time, for <input type="datetime-local">. */
export function utcToLondon(iso: string | null | undefined) {
  if (!iso) return "";
  const ms = Date.parse(iso);
  return new Date(ms + londonOffsetMs(ms)).toISOString().slice(0, 16);
}

/** The time now, and a date some days from today (helpers, so pages stay simple). */
export const nowMs = () => Date.now();
export const dateFromToday = (days: number) => new Date(Date.now() + days * 86400000).toISOString().slice(0, 10);
