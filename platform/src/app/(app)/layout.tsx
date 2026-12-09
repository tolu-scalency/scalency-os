import type { Metadata } from "next";
import { AppShell } from "@/components/shell/app-shell";
import { can, getWorkspace, initialsOf, leadsThisWeek, myPendingInvites } from "@/lib/data";
import { PhoneProvider, type PhoneLine } from "@/components/phone/phone-provider";
import { callsLive } from "@/lib/phone/telnyx";
import { createClient } from "@/lib/supabase/server";
import { brandStyle } from "@/lib/branding";
import { fontVariables } from "@/lib/fonts";
import { isPlatformAdmin } from "@/lib/deliver";

// Signed-in screens are private, so keep them out of search engines. The browser tab
// carries the workspace's own business name; Scalency is only the platform's name.
export async function generateMetadata(): Promise<Metadata> {
  const ws = await getWorkspace();
  const name = ws.account.name.trim() || "Your workspace";
  return { title: { default: name, template: `%s · ${name}` }, applicationName: name, robots: { index: false, follow: false } };
}

// Every signed-in screen shares the sidebar and top bar. The page is built on the server
// with its data before it's shown, so screens arrive complete rather than as empty outlines.
export default async function AppLayout({ children }: { children: React.ReactNode }) {
  const ws = await getWorkspace();
  const [leads, invites, test, lines] = await Promise.all([leadsThisWeek(ws.account.id), myPendingInvites(), testInbox(ws.account.id, ws.account.testMode && isPlatformAdmin(ws.userEmail)), phoneLines(ws.account.id)]);
  const name = ws.fullName ?? ws.firstName;
  const look = brandStyle(ws.account.branding);
  return (
    <div className={fontVariables} style={{ ...look, fontFamily: "var(--font-sans)" } as React.CSSProperties}>
    <PhoneProvider canCall={can(ws, "calls.make")} live={callsLive()} lines={lines}>
    <AppShell
      user={{
        name,
        email: ws.userEmail,
        initials: initialsOf(name),
        workspace: ws.account.name,
        workspaceId: ws.account.id,
        role: ws.account.roleName,
        leadsThisWeek: leads,
        workspaces: ws.workspaces,
        invites,
        canCreateWorkspace: ws.workspaces.some((w) => w.role === "owner" || w.role === "admin"),
        permissions: ws.account.permissions,
        testMode: test,
        logo: ws.account.branding.logo,
        hiddenNav: ws.account.branding.hidden,
        menuTone: ws.account.branding.sidebar,
      }}
    >
      {children}
    </AppShell>
    </PhoneProvider>
    </div>
  );
}

/** Where lead messages go while the workspace is in test mode. Only Scalency's own team sees this. */
async function testInbox(accountId: string, on: boolean) {
  if (!on) return null;
  const supabase = await createClient();
  const { data } = await supabase.from("accounts").select("test_email, test_phone").eq("id", accountId).maybeSingle();
  return { email: (data?.test_email as string | null) ?? null, phone: (data?.test_phone as string | null) ?? null };
}

/** The workspace's working numbers, for the browser phone. */
async function phoneLines(accountId: string): Promise<PhoneLine[]> {
  const supabase = await createClient();
  const { data } = await supabase.from("phone_numbers").select("id, number, label, provider, record_calls").eq("account_id", accountId).eq("status", "active").order("created_at");
  return (data ?? []).map((n) => ({ id: n.id as string, number: n.number as string, label: (n.label as string) ?? "", practice: n.provider === "practice", record: n.record_calls !== false }));
}
