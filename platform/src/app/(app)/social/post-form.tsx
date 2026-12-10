import { ActionForm, SubmitButton } from "@/components/action-form";
import { Field } from "@/components/kit";
import { savePost } from "../marketing-actions";

const NETS = [
  { id: "facebook", label: "Facebook" },
  { id: "instagram", label: "Instagram" },
  { id: "linkedin", label: "LinkedIn" },
  { id: "tiktok", label: "TikTok" },
  { id: "google", label: "Google Business" },
];

/** New post: write it or describe it for the AI, pick where, then post now, schedule or save. */
export function PostForm({ only }: { only?: string[] }) {
  const nets = only ? NETS.filter((n) => only.includes(n.id)) : NETS;
  return (
    <ActionForm action={savePost} resetOnOk className="card flex flex-col gap-3 p-4">
      <div className="flex flex-wrap gap-3 text-[13.5px]">
        {nets.map((n) => (
          <label key={n.id} className="flex items-center gap-1.5">
            <input type="checkbox" name="networks" value={n.id} defaultChecked={nets.length === 1 || n.id === "facebook"} /> {n.label}
          </label>
        ))}
      </div>
      <Field label="Post" hint="Leave empty and describe it below to let the AI write it.">
        <textarea name="body" rows={4} className="field" />
      </Field>
      <div className="grid gap-3 sm:grid-cols-2">
        <Field label="Or describe it for the AI">
          <input name="brief" placeholder="Christmas opening hours and a reminder to book early" className="field" />
        </Field>
        <Field label="Image link (needed for Instagram)">
          <input name="image_url" placeholder="https://…/photo.jpg" className="field" />
        </Field>
      </div>
      <div className="flex flex-wrap items-end gap-2">
        <Field label="Schedule (UK time)">
          <input type="datetime-local" name="at" className="field" />
        </Field>
        <SubmitButton variant="ghost" name="do" value="schedule" icon="clock">
          Schedule
        </SubmitButton>
        <SubmitButton variant="ghost" name="do" value="draft">
          Save draft
        </SubmitButton>
        <SubmitButton name="do" value="now" icon="send" pendingText="Posting…">
          Post now
        </SubmitButton>
      </div>
    </ActionForm>
  );
}
