import type { Metadata } from "next";
import { Page, PageHeader } from "@/components/ui";
import { can, getWorkspace, listAllStages, listCustomFields } from "@/lib/data";
import { aiReady } from "@/lib/ai";
import { Importer } from "./importer";

export const metadata: Metadata = { title: "Import contacts" };

// Contacts, Import: bring contacts in from a spreadsheet or another CRM's export.
export default async function ImportPage() {
  const ws = await getWorkspace();
  const [fields, stages] = await Promise.all([listCustomFields(ws.account.id), listAllStages(ws.account.id)]);
  return (
    <Page>
      <PageHeader title="Import contacts" subtitle="Upload a CSV file from a spreadsheet, GoHighLevel, HubSpot or any other CRM. The AI matches the columns, you check them, and people you already have aren't added twice." />
      {can(ws, "contacts.edit") ? (
        <Importer fields={fields.map((f) => ({ key: f.key, label: f.label }))} stages={stages.map((s) => ({ id: s.id, name: s.name }))} ai={aiReady()} />
      ) : (
        <p className="card p-6 text-[13.5px] text-muted">Ask the workspace owner for access to add contacts.</p>
      )}
    </Page>
  );
}
