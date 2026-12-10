import { LinkTabs } from "@/components/kit";

export function OutboundTabs({ active }: { active: string }) {
  return (
    <LinkTabs
      active={active}
      tabs={[
        { href: "/outbound", label: "Lead finder" },
        { href: "/outbound/sequences", label: "Cold email" },
        { href: "/outbound/mailboxes", label: "Mailboxes" },
        { href: "/outbound/videos", label: "Video links" },
        { href: "/outbound/upwork", label: "Upwork" },
      ]}
    />
  );
}
