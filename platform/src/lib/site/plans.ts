// The plans on the pricing page. Prices are left empty until Tolu confirms them: an empty price
// shows "Talk to us" instead of a number. Fill in monthly (and yearly, per month) in pounds to show prices.

export type Plan = { key: string; name: string; blurb: string; monthly: number | null; yearly: number | null; popular?: boolean; cta: string; features: string[] };

export const PLANS: Plan[] = [
  {
    key: "starter",
    name: "Starter",
    blurb: "For a business getting its leads in one place.",
    monthly: null,
    yearly: null,
    cta: "Get started",
    features: ["CRM, pipeline and contacts", "Shared inbox for email and texts", "Calendar and booking pages", "Forms and funnels", "Workflows and follow-ups", "Test mode before going live"],
  },
  {
    key: "growth",
    name: "Growth",
    blurb: "For teams who want every lead answered in seconds.",
    monthly: null,
    yearly: null,
    popular: true,
    cta: "Get started",
    features: ["Everything in Starter", "AI setter that replies and books", "Business phone, calls and recordings", "1 phone number and 300 call minutes", "AI follow-ups and reactivation", "Reporting on leads and bookings"],
  },
  {
    key: "agency",
    name: "Agency",
    blurb: "For agencies running Scalency for their clients.",
    monthly: null,
    yearly: null,
    cta: "Talk to us",
    features: ["Everything in Growth", "A workspace for each client", "Your own logo, colours and menu", "Roles and access for your team", "Priority help with setup", "Volume pricing for numbers and minutes"],
  },
];

export const ADD_ONS: [string, string][] = [
  ["Extra phone number", "Ask us"],
  ["Extra call minutes", "Ask us"],
  ["AI voice calls", "Ask us"],
  ["Texts", "Ask us"],
];

export const hasPrices = PLANS.some((p) => p.monthly !== null);
