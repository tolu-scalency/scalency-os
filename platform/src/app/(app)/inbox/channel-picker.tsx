"use client";

import { useState } from "react";

/** Email or text, with the matching fields, inside the composer box. */
export function ChannelPicker() {
  const [channel, setChannel] = useState<"email" | "sms">("email");
  return (
    <>
      <div className="flex items-center gap-1">
        {(["email", "sms"] as const).map((c) => (
          <label key={c} className={`cursor-pointer rounded-[8px] px-2.5 py-1 text-[12.5px] font-medium ${channel === c ? "bg-[#f0f1f4] text-navy" : "text-muted hover:text-navy"}`}>
            <input type="radio" name="channel" value={c} checked={channel === c} onChange={() => setChannel(c)} className="sr-only" />
            {c === "email" ? "Email" : "Text"}
          </label>
        ))}
      </div>
      {channel === "email" && <input name="subject" placeholder="Subject" aria-label="Subject" className="border-b border-line bg-transparent px-1.5 pb-2 text-[13.5px] outline-none placeholder:text-faint" />}
      <textarea name="body" rows={3} required aria-label="Message" maxLength={channel === "sms" ? 640 : 5000} placeholder={channel === "email" ? "Write an email…" : "Write a text…"} className="resize-none bg-transparent px-1.5 text-[13.5px] leading-relaxed outline-none placeholder:text-faint" />
    </>
  );
}
