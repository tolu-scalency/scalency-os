import type { Metadata } from "next";
import { Page, PageHeader } from "@/components/ui";
import { SetupNote } from "@/components/kit";
import { getWorkspace } from "@/lib/data";
import { createClient } from "@/lib/supabase/server";
import { PostForm } from "./post-form";
import { PostList } from "./post-list";

export const metadata: Metadata = { title: "Social planner" };

export default async function Social() {
  const ws = await getWorkspace();
  const supabase = await createClient();
  const { data } = await supabase.from("social_posts").select("*").eq("account_id", ws.account.id).order("scheduled_at", { ascending: false, nullsFirst: true }).order("created_at", { ascending: false }).limit(100);
  return (
    <Page>
      <PageHeader title="Social planner" subtitle="Write posts, let the AI write the captions, and schedule them. Facebook and Instagram post by themselves once connected; LinkedIn, TikTok and Google arrive in your tasks, ready to paste." />
      <SetupNote>Facebook and Instagram use the same connection as the inbox (Settings, Channels). Instagram posts need an image link.</SetupNote>
      <PostForm />
      <PostList posts={(data ?? []).filter((p) => !(p.networks as string[]).every((n) => n === "google"))} />
    </Page>
  );
}
