import "server-only";

// One way to ask Claude from the app's server. Needs ANTHROPIC_API_KEY in Netlify. Optional:
// ANTHROPIC_MODEL (the main model) and ANTHROPIC_FAST_MODEL (quick jobs like drafting a reply).
// With a tool, Claude must answer by filling in the tool's input, so the result is always structured.

export function aiReady() {
  return Boolean(process.env.ANTHROPIC_API_KEY);
}

export const AI_OFF = "The AI isn't switched on yet. Add an Anthropic API key in Netlify (ANTHROPIC_API_KEY).";

type Msg = { role: "user" | "assistant"; content: string };
type Tool = { name: string; description: string; input_schema: Record<string, unknown> };

export async function claude(o: { system: string; messages: Msg[]; maxTokens?: number; fast?: boolean; tool?: Tool }): Promise<{ text?: string; input?: Record<string, unknown>; error?: string }> {
  const key = process.env.ANTHROPIC_API_KEY;
  if (!key) return { error: AI_OFF };
  const model = (o.fast ? process.env.ANTHROPIC_FAST_MODEL : null) || process.env.ANTHROPIC_MODEL || (o.fast ? "claude-haiku-5-5" : "claude-sonnet-5-5");
  try {
    const res = await fetch("https://api.anthropic.com/v1/messages", {
      method: "POST",
      headers: { "x-api-key": key, "anthropic-version": "2023-06-01", "content-type": "application/json" },
      body: JSON.stringify({
        model,
        max_tokens: o.maxTokens ?? 1200,
        system: o.system,
        messages: o.messages,
        ...(o.tool ? { tools: [o.tool], tool_choice: { type: "tool", name: o.tool.name } } : {}),
      }),
      cache: "no-store",
      signal: AbortSignal.timeout(60_000),
    });
    if (!res.ok) return { error: "The AI couldn't answer just now. Please try again in a moment." };
    const data = (await res.json()) as { content?: { type: string; text?: string; input?: Record<string, unknown> }[] };
    const used = data.content?.find((c) => c.type === "tool_use");
    if (o.tool) return used?.input ? { input: used.input } : { error: "The AI didn't return an answer. Try again." };
    const text = data.content?.filter((c) => c.type === "text").map((c) => c.text).join("\n").trim();
    return text ? { text } : { error: "No answer came back. Try rephrasing." };
  } catch {
    return { error: "The AI couldn't be reached. Please try again." };
  }
}
