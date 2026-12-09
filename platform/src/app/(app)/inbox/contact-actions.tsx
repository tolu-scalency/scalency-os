"use client";

import Link from "next/link";
import { Icon, type IconName } from "@/components/icon";
import { usePhone } from "@/components/phone/phone-provider";

/** Call, email, text or WhatsApp the person you're talking to, from the top of the chat. */
export function ContactActions({ contactId, name, phone, email, base }: { contactId: string; name: string; phone: string | null; email: string | null; base: string }) {
  const { canCall, openDialler } = usePhone();
  const btn = "inline-flex h-9 w-9 items-center justify-center rounded-lg border border-line bg-white text-[#475467] transition-colors hover:border-line-strong hover:text-navy";
  const go = (ch: string, icon: IconName, label: string) => (
    <Link href={`${base}&ch=${ch}`} scroll={false} aria-label={label} title={label} className={btn}>
      <Icon name={icon} size={16} />
    </Link>
  );
  return (
    <div className="flex items-center gap-1.5">
      {phone && canCall && (
        <button type="button" onClick={() => openDialler({ to: phone, contactId, name })} aria-label={`Call ${name}`} title={`Call ${name}`} className={btn}>
          <Icon name="phone" size={16} />
        </button>
      )}
      {email && go("email", "mail", "Send an email")}
      {phone && go("sms", "sms", "Send a text")}
      {phone && go("whatsapp", "whatsapp", "Send a WhatsApp")}
    </div>
  );
}
