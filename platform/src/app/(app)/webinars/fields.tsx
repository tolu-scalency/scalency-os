import { Field } from "@/components/kit";
import { utcToLondon } from "@/lib/money";

type W = { title?: string; description?: string | null; host_name?: string | null; starts_at?: string; duration_minutes?: number; join_url?: string | null; replay_url?: string | null; tag_on_register?: string | null; reminders?: boolean };

export function WebinarFields({ w }: { w?: W }) {
  return (
    <>
      <div className="grid gap-3 sm:grid-cols-2">
        <Field label="Title">
          <input name="title" required defaultValue={w?.title ?? ""} placeholder="How to never miss a lead again" className="field" />
        </Field>
        <Field label="Host">
          <input name="host_name" defaultValue={w?.host_name ?? ""} className="field" />
        </Field>
      </div>
      <Field label="What people will learn">
        <textarea name="description" rows={4} defaultValue={w?.description ?? ""} className="field" />
      </Field>
      <div className="grid gap-3 sm:grid-cols-3">
        <Field label="Starts (UK time)">
          <input type="datetime-local" name="starts_at" required defaultValue={utcToLondon(w?.starts_at)} className="field" />
        </Field>
        <Field label="Length (minutes)">
          <input type="number" name="duration_minutes" min={10} max={600} defaultValue={w?.duration_minutes ?? 60} className="field" />
        </Field>
        <Field label="Tag people who sign up" hint="Starts any workflow for this tag.">
          <input name="tag_on_register" defaultValue={w?.tag_on_register ?? "Webinar registered"} className="field" />
        </Field>
      </div>
      <div className="grid gap-3 sm:grid-cols-2">
        <Field label="Join link (Zoom, Google Meet, YouTube Live…)">
          <input name="join_url" defaultValue={w?.join_url ?? ""} placeholder="https://" className="field" />
        </Field>
        <Field label="Replay link (add after the event)" hint="Emailed to everyone who signed up once it's added.">
          <input name="replay_url" defaultValue={w?.replay_url ?? ""} placeholder="https://" className="field" />
        </Field>
      </div>
      <label className="flex items-center gap-2 text-[13.5px]">
        <input type="hidden" name="reminders" value="off" />
        <input type="checkbox" name="reminders" value="on" defaultChecked={w?.reminders ?? true} /> Email a confirmation, a reminder the day before and an hour before
      </label>
    </>
  );
}
