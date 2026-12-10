"use client";

import { useState } from "react";

/** Asks for a free audit call when no booking calendar is set: the request lands in Scalency as a contact. */
export function AuditForm() {
  const [state, setState] = useState<"idle" | "sending" | "done">("idle");
  const [error, setError] = useState<string | null>(null);

  async function send(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const fd = new FormData(e.currentTarget);
    setState("sending");
    setError(null);
    const res = await fetch("/api/site/lead", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ kind: "audit", ...Object.fromEntries(fd.entries()) }),
    }).catch(() => null);
    const data = (await res?.json().catch(() => ({}))) as { error?: string };
    if (!res?.ok) {
      setState("idle");
      return setError(data?.error ?? "That didn't send. Please call us instead.");
    }
    setState("done");
  }

  if (state === "done")
    return (
      <div className="uk-form uk-done" role="status">
        <strong>Thanks, we&apos;ve got your request.</strong>
        <p>We&apos;ll be in touch within one working day to book your free 30-minute audit call.</p>
      </div>
    );

  return (
    <form className="uk-form" onSubmit={send}>
      <div className="uk-row">
        <label>
          Your name
          <input name="name" required maxLength={120} autoComplete="name" />
        </label>
        <label>
          Business name
          <input name="company" maxLength={120} autoComplete="organization" />
        </label>
      </div>
      <div className="uk-row">
        <label>
          Email
          <input name="email" type="email" required maxLength={200} autoComplete="email" />
        </label>
        <label>
          Phone
          <input name="phone" type="tel" maxLength={30} autoComplete="tel" />
        </label>
      </div>
      <label>
        What&apos;s holding the business back right now? (optional)
        <textarea name="message" rows={3} maxLength={2000} />
      </label>
      <input name="website" tabIndex={-1} autoComplete="off" aria-hidden="true" className="uk-hp" />
      {error && <p className="uk-err">{error}</p>}
      <button type="submit" className="uk-btn" disabled={state === "sending"}>
        {state === "sending" ? "Sending…" : "Request my free audit"}
      </button>
      <p className="uk-small">Free, no obligation. We only use your details to arrange the call.</p>
    </form>
  );
}
