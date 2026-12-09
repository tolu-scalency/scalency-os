import type { Metadata } from "next";
import { headers } from "next/headers";
import { ActionForm, SubmitButton } from "@/components/action-form";
import { CopyLink } from "../../calendar/booking-pages/copy-link";
import { Page, PageHeader } from "@/components/ui";
import { can, getWorkspace } from "@/lib/data";
import { createClient } from "@/lib/supabase/server";
import { saveWidget } from "./actions";

export const metadata: Metadata = { title: "Website chat" };

// Inbox, Website chat: the chat bubble for any website. Chats land in the inbox, and the AI setter
// answers them when it's switched on.
export default async function ChatWidgetPage() {
  const ws = await getWorkspace();
  const supabase = await createClient();
  const { data: w } = await supabase.from("chat_widgets").select("public_key, enabled, title, greeting, colour, position, ask_details, ai_reply").eq("account_id", ws.account.id).maybeSingle();
  const { data: agent } = await supabase.from("setter_agents").select("id, status").eq("account_id", ws.account.id).eq("engine", "scalency").neq("status", "off").limit(1).maybeSingle();
  const h = await headers();
  const origin = `${h.get("x-forwarded-proto") ?? "https"}://${h.get("x-forwarded-host") ?? h.get("host") ?? "os.scalency.us"}`;
  const manage = can(ws, "settings.manage");
  const code = w ? `<script src="${origin}/widget/${w.public_key}" async></script>` : "";
  const field = "field w-full px-3 text-[13.5px]";
  const label = "mb-1.5 block text-[12.5px] font-medium text-navy";

  return (
    <Page>
      <PageHeader title="Website chat" subtitle="A chat bubble for your website. Chats land in your inbox, and your AI setter can answer them day and night." />
      <div className="grid items-start gap-5 lg:grid-cols-[minmax(0,1fr)_360px]">
        <ActionForm action={saveWidget} className="card flex flex-col gap-5 p-5">
          <fieldset disabled={!manage} className="flex flex-col gap-5">
            <label className="flex items-center justify-between gap-4">
              <span>
                <span className="block text-[14px] font-semibold">Show the chat bubble</span>
                <span className="block text-[12.5px] text-muted">Turn it off to hide it on your website without removing the code.</span>
              </span>
              <input type="checkbox" name="enabled" defaultChecked={w?.enabled ?? true} className="h-4 w-4" />
            </label>
            <div className="grid gap-4 sm:grid-cols-2">
              <div>
                <label htmlFor="title" className={label}>Title</label>
                <input id="title" name="title" maxLength={60} defaultValue={w?.title ?? "Chat with us"} className={field} />
              </div>
              <div>
                <label htmlFor="colour" className={label}>Colour</label>
                <div className="flex items-center gap-2">
                  <input id="colour" name="colour" type="color" defaultValue={w?.colour ?? "#0465C7"} className="h-9 w-12 cursor-pointer rounded-lg border border-line bg-white p-1" />
                  <span className="text-[12.5px] text-muted">Leave as it is to use your brand colour.</span>
                </div>
              </div>
            </div>
            <div>
              <label htmlFor="greeting" className={label}>First message</label>
              <textarea id="greeting" name="greeting" rows={2} maxLength={300} defaultValue={w?.greeting ?? "Hi! How can we help today?"} className="field w-full px-3 py-2 text-[13.5px]" />
            </div>
            <div>
              <span className={label}>Corner</span>
              <div className="flex gap-4 text-[13.5px]">
                {(["right", "left"] as const).map((p) => (
                  <label key={p} className="flex items-center gap-2">
                    <input type="radio" name="position" value={p} defaultChecked={(w?.position ?? "right") === p} />
                    Bottom {p}
                  </label>
                ))}
              </div>
            </div>
            <label className="flex items-start gap-2.5 text-[13.5px]">
              <input type="checkbox" name="ask_details" defaultChecked={w?.ask_details ?? true} className="mt-0.5 h-4 w-4" />
              <span>
                Ask for their name and email or phone with the first message
                <span className="block text-[12.5px] text-muted">So you can follow up if they leave the page.</span>
              </span>
            </label>
            <label className="flex items-start gap-2.5 text-[13.5px]">
              <input type="checkbox" name="ai_reply" defaultChecked={w?.ai_reply ?? true} className="mt-0.5 h-4 w-4" />
              <span>
                Let the AI setter answer new chats
                <span className="block text-[12.5px] text-muted">{agent ? "It replies within a minute, and steps back when someone from your team replies." : "Your AI setter is off. Switch it on under AI, AI setter, and it will answer chats too."}</span>
              </span>
            </label>
          </fieldset>
          {manage && (
            <div className="flex justify-end">
              <SubmitButton>{w ? "Save" : "Create the chat widget"}</SubmitButton>
            </div>
          )}
        </ActionForm>

        <aside className="card flex flex-col gap-3 p-5">
          <h2 className="text-[15px] font-semibold">Add it to your website</h2>
          {w ? (
            <>
              <p className="text-[13px] text-muted">Paste this just before <code className="rounded bg-surface px-1">&lt;/body&gt;</code> on every page, or in your site builder&apos;s custom code box.</p>
              <pre className="overflow-x-auto whitespace-pre-wrap break-all rounded-lg border border-line bg-surface p-3 font-mono text-[12px] text-navy">{code}</pre>
              <CopyLink link={code} label="Copy the code" />
              <a href={`/webchat/${w.public_key}`} target="_blank" rel="noreferrer" className="text-[13px] font-medium text-brand hover:underline">
                Try the chat window
              </a>
            </>
          ) : (
            <p className="text-[13px] text-muted">Save the settings first, and your code appears here.</p>
          )}
        </aside>
      </div>
    </Page>
  );
}
