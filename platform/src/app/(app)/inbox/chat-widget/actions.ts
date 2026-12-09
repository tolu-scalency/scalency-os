"use server";

import { refresh } from "next/cache";
import { createClient } from "@/lib/supabase/server";
import { can, getWorkspace } from "@/lib/data";
import { text, type ActionResult } from "@/lib/forms";

/** Saves the website chat bubble's settings (making the widget the first time). */
export async function saveWidget(_prev: ActionResult, fd: FormData): Promise<ActionResult> {
  const ws = await getWorkspace();
  if (!can(ws, "settings.manage")) return { error: "Only the owner or an admin can change the chat widget." };
  const colour = text(fd, "colour", 7);
  const row = {
    enabled: fd.get("enabled") === "on",
    title: text(fd, "title", 60) || "Chat with us",
    greeting: text(fd, "greeting", 300) || "Hi! How can we help today?",
    colour: /^#[0-9a-f]{6}$/i.test(colour) ? colour : null,
    position: text(fd, "position", 5) === "left" ? "left" : "right",
    ask_details: fd.get("ask_details") === "on",
    ai_reply: fd.get("ai_reply") === "on",
    updated_at: new Date().toISOString(),
  };
  const supabase = await createClient();
  const { data: existing } = await supabase.from("chat_widgets").select("id").eq("account_id", ws.account.id).maybeSingle();
  const { error } = existing ? await supabase.from("chat_widgets").update(row).eq("id", existing.id) : await supabase.from("chat_widgets").insert({ account_id: ws.account.id, ...row });
  if (error) return { error: "We couldn't save the chat widget." };
  refresh();
  return { ok: "Saved. Changes show on your website straight away." };
}
