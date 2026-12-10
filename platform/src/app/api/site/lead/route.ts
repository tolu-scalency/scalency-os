import { adminClient } from "@/lib/admin";

// Website sign-ups (newsletter), demo requests and free audit requests (scalency.co.uk). They go into Scalency's own workspace as
// contacts, tagged so the team can follow up. Set SITE_LEADS_ACCOUNT_ID in Netlify to the
// workspace that should receive them.

const seen = new Map<string, number[]>();
function tooMany(ip: string) {
  const now = Date.now();
  const hits = (seen.get(ip) ?? []).filter((t) => now - t < 10 * 60_000);
  hits.push(now);
  seen.set(ip, hits);
  return hits.length > 8;
}

const json = (status: number, body: unknown) => Response.json(body, { status });

export async function POST(req: Request) {
  let body: Record<string, unknown>;
  try {
    body = await req.json();
  } catch {
    return json(400, { error: "Please try again." });
  }
  // A hidden field people never fill in: bots do.
  if (typeof body.website === "string" && body.website.trim()) return json(200, { ok: true });

  const ip = (req.headers.get("x-forwarded-for") ?? "").split(",")[0].trim() || "unknown";
  if (tooMany(ip)) return json(429, { error: "Too many tries. Please wait a few minutes." });

  const kind = body.kind === "demo" ? "demo" : body.kind === "audit" ? "audit" : "newsletter";
  const email = String(body.email ?? "").trim().toLowerCase();
  if (!/^[^\s@]{1,64}@[^\s@]{1,190}\.[^\s@]{2,}$/.test(email)) return json(422, { error: "Please enter a valid email." });
  const name = String(body.name ?? "").trim().slice(0, 120);
  const company = String(body.company ?? "").trim().slice(0, 120);
  const message = String(body.message ?? "").trim().slice(0, 2000);
  if (kind !== "newsletter" && !name) return json(422, { error: "Please add your name." });
  const phoneIn = String(body.phone ?? "").replace(/[^\d+]/g, "");
  const phone = phoneIn.startsWith("+") ? phoneIn : phoneIn.startsWith("0") ? `+44${phoneIn.slice(1)}` : phoneIn ? `+${phoneIn}` : "";
  const goodPhone = /^\+[1-9][0-9]{6,14}$/.test(phone) ? phone : null;

  const account = process.env.SITE_LEADS_ACCOUNT_ID;
  const admin = adminClient();
  if (!account || !admin) return json(503, { error: "This form isn't switched on yet. Please email us instead." });

  const [first, ...rest] = name.split(/\s+/);
  const { data: found } = await admin.from("contacts").select("id").eq("account_id", account).ilike("email", email.replace(/[%_\\]/g, "\\$&")).maybeSingle();
  let contactId = (found?.id as string) ?? null;
  if (!contactId) {
    const { data, error } = await admin
      .from("contacts")
      .insert({ account_id: account, first_name: first || null, last_name: rest.join(" ") || null, email, phone: goodPhone, source: kind === "demo" ? "Website: demo request" : kind === "audit" ? "scalency.co.uk: free audit" : "Website: newsletter", custom: company ? { company } : {} })
      .select("id")
      .single();
    if (error || !data) return json(500, { error: "We couldn't save that. Please try again." });
    contactId = data.id as string;
  }

  const tagName = kind === "demo" ? "Demo request" : kind === "audit" ? "Audit request" : "Newsletter";
  let { data: tag } = await admin.from("tags").select("id").eq("account_id", account).eq("name", tagName).maybeSingle();
  if (!tag) ({ data: tag } = await admin.from("tags").insert({ account_id: account, name: tagName }).select("id").single());
  if (tag) await admin.from("contact_tags").upsert({ account_id: account, contact_id: contactId, tag_id: tag.id }, { onConflict: "contact_id,tag_id", ignoreDuplicates: true });

  await admin.from("activity").insert({
    account_id: account,
    contact_id: contactId,
    type: "note",
    summary:
      kind === "newsletter"
        ? "Signed up for news on the website"
        : `${kind === "audit" ? "Asked for a free audit call on scalency.co.uk" : "Asked for a demo on the website"}${company ? ` (${company})` : ""}${goodPhone ? `, phone ${goodPhone}` : ""}${message ? `: ${message.slice(0, 300)}` : ""}`,
  });
  return json(200, { ok: true });
}
