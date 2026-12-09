"use server";

import { createClient } from "@/lib/supabase/server";
import { aiReady, claude } from "@/lib/ai";
import { can, getWorkspace, listAllStages, listCustomFields } from "@/lib/data";

// Importing contacts from a spreadsheet or another CRM (GHL, HubSpot, Pipedrive and so on).
// The AI matches the file's columns to Scalency's fields; the person checks the match, then rows
// are added in batches. People already in Scalency (same email or phone) aren't added twice.

export type Target = "skip" | "first_name" | "last_name" | "full_name" | "email" | "phone" | "source" | "tags" | `custom:${string}`;

const GUESS: [RegExp, Target][] = [
  [/^(first[ _-]?name|first|given[ _-]?name|forename)$/i, "first_name"],
  [/^(last[ _-]?name|last|surname|family[ _-]?name)$/i, "last_name"],
  [/^(name|full[ _-]?name|contact[ _-]?name|contact)$/i, "full_name"],
  [/e-?mail/i, "email"],
  [/phone|mobile|cell|tel|whatsapp/i, "phone"],
  [/^(source|lead[ _-]?source|utm[ _-]?source|origin)$/i, "source"],
  [/^tags?$|labels?/i, "tags"],
];

/** Suggests where each column goes. Uses the AI when it's on, and simple name matching otherwise. */
export async function mapColumns(headers: string[], sample: string[][]): Promise<{ map: Target[]; by: "ai" | "names" }> {
  const ws = await getWorkspace();
  const fields = await listCustomFields(ws.account.id);
  const allowed = ["skip", "first_name", "last_name", "full_name", "email", "phone", "source", "tags", ...fields.map((f) => `custom:${f.key}`)];
  const byNames = headers.map((h) => {
    const t = GUESS.find(([re]) => re.test(h.trim()))?.[1];
    if (t) return t;
    const f = fields.find((f) => f.label.toLowerCase() === h.trim().toLowerCase() || f.key === h.trim().toLowerCase());
    return (f ? `custom:${f.key}` : "skip") as Target;
  });
  if (!aiReady()) return { map: byNames, by: "names" };
  const r = await claude({
    fast: true,
    maxTokens: 1200,
    system: "You match spreadsheet columns to CRM fields. Pick 'skip' for anything that doesn't fit. Use 'full_name' only when there are no separate first and last name columns. A column of several labels separated by commas is 'tags'.",
    messages: [
      {
        role: "user",
        content: `CRM fields: ${allowed.join(", ")} (custom fields: ${fields.map((f) => `custom:${f.key} = ${f.label}`).join("; ") || "none"}).\n\nColumns and sample values:\n${headers.map((h, i) => `${i}. "${h}": ${sample.map((row) => JSON.stringify(row[i] ?? "")).slice(0, 4).join(", ")}`).join("\n")}`,
      },
    ],
    tool: { name: "mapping", description: "One CRM field per column, in column order.", input_schema: { type: "object", properties: { fields: { type: "array", items: { type: "string", enum: allowed } } }, required: ["fields"] } },
  });
  const out = (r.input?.fields as string[] | undefined) ?? [];
  if (out.length !== headers.length) return { map: byNames, by: "names" };
  return { map: out.map((t) => (allowed.includes(t) ? t : "skip") as Target), by: "ai" };
}

type Options = { tag: string; source: string; stageId: string | null; countryCode: string };
type Person = { first_name?: string; last_name?: string; full_name?: string; email?: string; phone?: string; source?: string; tags?: string; custom?: Record<string, string> };

function phoneOf(raw: string | undefined, cc: string) {
  if (!raw) return null;
  let p = raw.replace(/[^\d+]/g, "");
  if (p.startsWith("00")) p = `+${p.slice(2)}`;
  if (!p.startsWith("+")) p = `+${cc.replace(/\D/g, "")}${p.replace(/^0+/, "")}`;
  return /^\+[1-9][0-9]{6,14}$/.test(p) ? p : null;
}

/** Adds one batch of up to 500 people. Returns how many were added, already there, or skipped. */
export async function importBatch(rows: Person[], o: Options): Promise<{ added: number; existing: number; skipped: number; error?: string }> {
  const ws = await getWorkspace();
  if (!can(ws, "contacts.edit")) return { added: 0, existing: 0, skipped: rows.length, error: "You don't have access to add contacts." };
  const supabase = await createClient();
  const batch = rows.slice(0, 500);

  const clean = batch.map((r) => {
    let first = (r.first_name ?? "").trim();
    let last = (r.last_name ?? "").trim();
    if (!first && !last && r.full_name) {
      const parts = r.full_name.trim().split(/\s+/);
      first = parts[0] ?? "";
      last = parts.slice(1).join(" ");
    }
    const emailRaw = (r.email ?? "").trim().toLowerCase();
    const email = /^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(emailRaw) ? emailRaw.slice(0, 200) : null;
    const phone = phoneOf(r.phone, o.countryCode || "44");
    const tags = [o.tag, ...(r.tags ?? "").split(/[,;|]/)].map((t) => t.trim().slice(0, 60)).filter(Boolean);
    return { first: first.slice(0, 80) || null, last: last.slice(0, 80) || null, email, phone, source: (r.source ?? "").trim().slice(0, 100) || o.source || "Import", custom: r.custom ?? {}, tags };
  });
  const usable = clean.filter((c) => c.email || c.phone || c.first);
  const skipped = clean.length - usable.length;

  // Who's already here, by email or phone.
  const emails = [...new Set(usable.map((c) => c.email).filter(Boolean))] as string[];
  const phones = [...new Set(usable.map((c) => c.phone).filter(Boolean))] as string[];
  const [{ data: byEmail }, { data: byPhone }] = await Promise.all([
    emails.length ? supabase.from("contacts").select("id, email").eq("account_id", ws.account.id).in("email", emails) : Promise.resolve({ data: [] as { id: string; email: string }[] }),
    phones.length ? supabase.from("contacts").select("id, phone").eq("account_id", ws.account.id).in("phone", phones) : Promise.resolve({ data: [] as { id: string; phone: string }[] }),
  ]);
  const known = new Map<string, string>();
  for (const c of byEmail ?? []) known.set(`e:${c.email}`, c.id);
  for (const c of byPhone ?? []) known.set(`p:${c.phone}`, c.id);

  const ids: { id: string; tags: string[]; name: string; isNew: boolean }[] = [];
  const fresh = usable.filter((c) => !((c.email && known.has(`e:${c.email}`)) || (c.phone && known.has(`p:${c.phone}`))));
  for (const c of usable) {
    const id = (c.email && known.get(`e:${c.email}`)) || (c.phone && known.get(`p:${c.phone}`));
    if (id) ids.push({ id, tags: c.tags, name: [c.first, c.last].filter(Boolean).join(" "), isNew: false });
  }
  // The same person twice in the file: keep the first.
  const seen = new Set<string>();
  const toAdd = fresh.filter((c) => {
    const k = c.email ? `e:${c.email}` : c.phone ? `p:${c.phone}` : `n:${c.first}${c.last}`;
    if (seen.has(k)) return false;
    seen.add(k);
    return true;
  });
  if (toAdd.length) {
    const { data, error } = await supabase
      .from("contacts")
      .insert(toAdd.map((c) => ({ account_id: ws.account.id, first_name: c.first, last_name: c.last, email: c.email, phone: c.phone, source: c.source, custom: c.custom })))
      .select("id");
    if (error || !data) return { added: 0, existing: ids.length, skipped: skipped + toAdd.length, error: "Some rows couldn't be added. Check the emails and phone numbers in this part of the file." };
    data.forEach((d, i) => ids.push({ id: d.id as string, tags: toAdd[i].tags, name: [toAdd[i].first, toAdd[i].last].filter(Boolean).join(" ") || toAdd[i].email || toAdd[i].phone || "Contact", isNew: true }));
  }

  // Tags.
  const tagNames = [...new Set(ids.flatMap((x) => x.tags))];
  if (tagNames.length) {
    await supabase.from("tags").upsert(tagNames.map((name) => ({ account_id: ws.account.id, name })), { onConflict: "account_id,name", ignoreDuplicates: true });
    const { data: tagRows } = await supabase.from("tags").select("id, name").eq("account_id", ws.account.id).in("name", tagNames);
    const tagId = new Map((tagRows ?? []).map((t) => [t.name as string, t.id as string]));
    const links = ids.flatMap((x) => x.tags.map((t) => ({ account_id: ws.account.id, contact_id: x.id, tag_id: tagId.get(t)! }))).filter((l) => l.tag_id);
    if (links.length) await supabase.from("contact_tags").upsert(links, { onConflict: "contact_id,tag_id", ignoreDuplicates: true });
  }

  // A pipeline stage for new people.
  if (o.stageId) {
    const stage = (await listAllStages(ws.account.id)).find((s) => s.id === o.stageId);
    const added = ids.filter((x) => x.isNew);
    if (stage && added.length) await supabase.from("opportunities").insert(added.map((x) => ({ account_id: ws.account.id, contact_id: x.id, pipeline_id: stage.pipelineId, stage_id: stage.id, name: x.name || "Contact", source: o.source || "Import" })));
  }

  return { added: ids.filter((x) => x.isNew).length, existing: ids.filter((x) => !x.isNew).length, skipped };
}
