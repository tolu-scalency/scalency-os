import { Page, PageHeader } from "@/components/ui";
import { SettingsTabs } from "./tabs";

// Settings has its own menu down the side; each settings page fills the space beside it.
export default function SettingsLayout({ children }: { children: React.ReactNode }) {
  return (
    <Page>
      <PageHeader title="Settings" subtitle="Your workspace, team, data and connections." />
      <div className="grid items-start gap-6 lg:grid-cols-[232px_minmax(0,1fr)] lg:gap-8">
        <SettingsTabs />
        <div className="flex min-w-0 flex-col gap-6">{children}</div>
      </div>
    </Page>
  );
}
