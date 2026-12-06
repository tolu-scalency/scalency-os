import { adminClient } from "@/lib/admin";
import { getWorkspace } from "@/lib/data";
import { createClient } from "@/lib/supabase/server";

// Plays a call recording. The call is read as the signed-in person (so only their own
// workspace's calls), then a link valid for 10 minutes is handed to the audio player.
export async function GET(_req: Request, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  if (!/^[0-9a-f-]{36}$/i.test(id)) return new Response("Not found", { status: 404 });
  const ws = await getWorkspace().catch(() => null);
  if (!ws) return new Response("Sign in", { status: 401 });
  const supabase = await createClient();
  const { data: call } = await supabase.from("calls").select("recording_path").eq("id", id).eq("account_id", ws.account.id).maybeSingle();
  if (!call?.recording_path) return new Response("Not found", { status: 404 });
  const admin = adminClient();
  if (!admin) return new Response("Not set up", { status: 503 });
  const { data } = await admin.storage.from("call-recordings").createSignedUrl(call.recording_path as string, 600);
  if (!data?.signedUrl) return new Response("Not found", { status: 404 });
  return new Response(null, { status: 302, headers: { location: data.signedUrl, "cache-control": "private, no-store" } });
}
