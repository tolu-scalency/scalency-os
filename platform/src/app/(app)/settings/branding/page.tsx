import type { Metadata } from "next";
import { can, getWorkspace } from "@/lib/data";
import { BrandingForm } from "./form";

export const metadata: Metadata = { title: "Branding" };

export default async function BrandingPage() {
  const ws = await getWorkspace();
  return <BrandingForm initial={ws.account.branding} name={ws.account.name} canEdit={can(ws, "settings.manage")} />;
}
