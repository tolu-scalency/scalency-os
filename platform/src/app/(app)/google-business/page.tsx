import type { Metadata } from "next";
import { Page, PageHeader } from "@/components/ui";
import { SetupNote } from "@/components/kit";
import { ReviewReply } from "@/components/review-reply";
import { getWorkspace } from "@/lib/data";
import { createClient } from "@/lib/supabase/server";
import { draftReviewReply } from "../marketing-actions";
import { PostForm } from "../social/post-form";
import { PostList } from "../social/post-list";

export const metadata: Metadata = { title: "Google Business Profile" };

export default async function GoogleBusiness() {
  const ws = await getWorkspace();
  const supabase = await createClient();
  const { data } = await supabase.from("social_posts").select("*").eq("account_id", ws.account.id).contains("networks", ["google"]).order("created_at", { ascending: false }).limit(50);
  return (
    <Page>
      <PageHeader title="Google Business Profile" subtitle="Plan weekly Google updates and reply to reviews with the AI. Regular posts and replies help you show up in local search." />
      <SetupNote>Google only lets approved apps post to Business Profiles. Until Scalency&apos;s access is approved, scheduled Google posts and replies are added to your tasks to paste into Google yourself.</SetupNote>
      <div className="grid gap-5 lg:grid-cols-2">
        <div className="flex flex-col gap-3">
          <h2 className="text-[15px] font-semibold">Google updates</h2>
          <PostForm only={["google"]} />
        </div>
        <div className="flex flex-col gap-3">
          <h2 className="text-[15px] font-semibold">Reply to a review</h2>
          <div className="card p-4">
            <ReviewReply action={draftReviewReply} />
          </div>
        </div>
      </div>
      <PostList posts={data ?? []} />
    </Page>
  );
}
