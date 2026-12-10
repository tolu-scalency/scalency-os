import { ActionForm, IconSubmit, SubmitButton } from "@/components/action-form";
import { EmptyState } from "@/components/states";
import { StatusPill, fmtDate } from "@/components/kit";
import { postAction } from "../marketing-actions";

type Post = { id: string; networks: string[]; body: string; image_url: string | null; status: string; scheduled_at: string | null; posted_at: string | null; results: Record<string, string> };
const NAME: Record<string, string> = { facebook: "Facebook", instagram: "Instagram", linkedin: "LinkedIn", tiktok: "TikTok", google: "Google" };

export function PostList({ posts }: { posts: Post[] }) {
  if (!posts.length) return <EmptyState icon="share" title="Nothing planned yet">Write a post above, or describe it and let the AI write it.</EmptyState>;
  return (
    <div className="flex flex-col gap-3">
      {posts.map((p) => (
        <div key={p.id} className="card flex gap-4 p-4">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          {p.image_url && <img src={p.image_url} alt="" className="h-20 w-20 flex-none rounded-lg object-cover" />}
          <div className="min-w-0 flex-1">
            <div className="flex flex-wrap items-center gap-2 text-[12.5px] text-muted">
              <StatusPill status={p.status} />
              {p.networks.map((n) => NAME[n] ?? n).join(", ")}
              <span>· {p.status === "scheduled" ? `for ${fmtDate(p.scheduled_at, true)}` : fmtDate(p.posted_at ?? p.scheduled_at, true)}</span>
            </div>
            <p className="mt-1.5 line-clamp-4 whitespace-pre-line text-[13.5px]">{p.body}</p>
            {Object.keys(p.results ?? {}).length > 0 && (
              <div className="mt-1.5 text-[12px] text-muted">
                {Object.entries(p.results).map(([k, v]) => (
                  <span key={k} className="mr-3">
                    {NAME[k] ?? k}: {v === "task" ? "added to your tasks to post by hand" : v}
                  </span>
                ))}
              </div>
            )}
          </div>
          <div className="flex flex-none flex-col items-end gap-1">
            {p.status !== "posted" && (
              <ActionForm action={postAction}>
                <input type="hidden" name="id" value={p.id} />
                <SubmitButton variant="ghost" pendingText="…">
                  Post now
                </SubmitButton>
              </ActionForm>
            )}
            <ActionForm action={postAction}>
              <input type="hidden" name="id" value={p.id} />
              <input type="hidden" name="do" value="delete" />
              <IconSubmit icon="trash" label="Delete" className="text-muted hover:bg-bad-bg hover:text-bad" />
            </ActionForm>
          </div>
        </div>
      ))}
    </div>
  );
}
