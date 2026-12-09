import type { Metadata } from "next";
import Link from "next/link";
import { headers } from "next/headers";
import { ActionForm, SubmitButton } from "@/components/action-form";
import { Icon, type IconName } from "@/components/icon";
import { adminClient } from "@/lib/admin";
import { metaReady } from "@/lib/channels";
import { can, getWorkspace } from "@/lib/data";
import { connectChannel } from "./actions";
import { Disconnect } from "./disconnect";

export const metadata: Metadata = { title: "Channels" };

const KINDS: { kind: "whatsapp" | "messenger" | "instagram"; name: string; icon: IconName; idLabel: string; how: string }[] = [
  { kind: "whatsapp", name: "WhatsApp", icon: "whatsapp", idLabel: "Phone number ID", how: "In Meta for Developers: your app, WhatsApp, API Setup. Copy the phone number ID and a permanent access token (from a system user in Business Settings)." },
  { kind: "messenger", name: "Facebook Messenger", icon: "chat", idLabel: "Facebook page ID", how: "Your page's ID (Page settings, About), and a page access token with the pages_messaging permission." },
  { kind: "instagram", name: "Instagram", icon: "camera", idLabel: "Instagram account ID", how: "Your Instagram professional account's ID and an access token with instagram_business_manage_messages (Instagram API with Instagram Login)." },
];

// Settings, Channels: connect WhatsApp, Messenger and Instagram so their messages arrive in the inbox
// and the AI setter can answer them. Website chat has its own page under Inbox.
export default async function ChannelsPage() {
  const ws = await getWorkspace();
  const admin = adminClient();
  const { data } = admin ? await admin.from("channel_connections").select("id, kind, external_id, label, status, last_error").eq("account_id", ws.account.id).order("created_at") : { data: [] };
  const conns = (data ?? []) as { id: string; kind: string; external_id: string; label: string; status: string; last_error: string | null }[];
  const manage = can(ws, "settings.manage");
  const h = await headers();
  const origin = `${h.get("x-forwarded-proto") ?? "https"}://${h.get("x-forwarded-host") ?? h.get("host") ?? "os.scalency.us"}`;

  return (
    <div className="flex flex-col gap-5">
      <div>
        <h2 className="text-[16px] font-semibold">Channels</h2>
        <p className="text-[13.5px] text-muted">Messages from these channels arrive in your inbox, in the same thread as the person&apos;s emails and texts. Your AI setter answers them when it&apos;s on.</p>
      </div>

      {!metaReady() && (
        <div className="rounded-xl border border-[#f5d48a] bg-[#fff7e0] px-4 py-3 text-[13px] text-[#7a5200]">
          Scalency&apos;s Meta app isn&apos;t set up yet, so messages can&apos;t arrive. Scalency&apos;s team adds META_APP_SECRET and META_VERIFY_TOKEN in Netlify and points the Meta app&apos;s webhook to <code className="font-mono">{origin}/api/inbound/meta</code>. You can still connect your channels now.
        </div>
      )}

      <Link href="/inbox/chat-widget" className="card flex items-center gap-3 p-4 hover:border-line-strong">
        <span className="grid h-9 w-9 place-items-center rounded-lg border border-line text-[#475467]"><Icon name="chat" size={16} /></span>
        <span className="min-w-0 flex-1">
          <span className="block text-[14px] font-semibold">Website chat</span>
          <span className="block text-[12.5px] text-muted">A chat bubble for your website, answered by your AI setter.</span>
        </span>
        <Icon name="arrowRight" size={15} className="text-faint" />
      </Link>

      {KINDS.map((k) => {
        const mine = conns.filter((c) => c.kind === k.kind);
        return (
          <section key={k.kind} className="card p-5">
            <div className="flex items-start gap-3">
              <span className="grid h-9 w-9 flex-none place-items-center rounded-lg border border-line text-[#475467]"><Icon name={k.icon} size={16} /></span>
              <div className="min-w-0 flex-1">
                <h3 className="text-[14px] font-semibold">{k.name}</h3>
                <p className="text-[12.5px] text-muted">{k.how}</p>
              </div>
            </div>
            {mine.length > 0 && (
              <ul className="mt-4 flex flex-col gap-2">
                {mine.map((c) => (
                  <li key={c.id} className="flex items-center gap-3 rounded-lg border border-line px-3 py-2">
                    <span className={`h-2 w-2 rounded-full ${c.status === "connected" ? "bg-ok" : "bg-bad"}`} />
                    <span className="min-w-0 flex-1 text-[13px]">
                      <span className="font-medium">{c.label || c.external_id}</span>
                      {c.status !== "connected" && c.last_error && <span className="block text-[12px] text-bad">{c.last_error}</span>}
                    </span>
                    {manage && <Disconnect id={c.id} name={k.name} />}
                  </li>
                ))}
              </ul>
            )}
            {manage && (
              <ActionForm action={connectChannel} resetOnOk className="mt-4 grid gap-3 border-t border-line pt-4 sm:grid-cols-[1fr_1.4fr_auto] sm:items-end">
                <input type="hidden" name="kind" value={k.kind} />
                <label className="text-[12.5px] font-medium">
                  {k.idLabel}
                  <input name="external_id" inputMode="numeric" autoComplete="off" className="field mt-1.5 w-full px-3 text-[13.5px] font-normal" />
                </label>
                <label className="text-[12.5px] font-medium">
                  Access token
                  <input name="token" type="password" autoComplete="off" className="field mt-1.5 w-full px-3 text-[13.5px] font-normal" />
                </label>
                <SubmitButton>{mine.length ? "Connect another" : "Connect"}</SubmitButton>
              </ActionForm>
            )}
          </section>
        );
      })}
    </div>
  );
}
