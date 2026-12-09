"use client";

import { useTransition } from "react";
import { ask } from "@/components/confirm";
import { notify } from "@/components/toast";
import { disconnectChannel } from "./actions";

export function Disconnect({ id, name }: { id: string; name: string }) {
  const [busy, start] = useTransition();
  return (
    <button
      type="button"
      disabled={busy}
      onClick={async () => {
        if (!(await ask({ title: `Disconnect ${name}?`, text: "New messages stop arriving and replies can't be sent. Past messages stay in the inbox.", confirm: "Disconnect" }))) return;
        start(async () => {
          const r = await disconnectChannel(id);
          if (r.error) notify(r.error, "bad");
        });
      }}
      className="text-[12.5px] font-medium text-bad hover:underline disabled:opacity-60"
    >
      Disconnect
    </button>
  );
}
