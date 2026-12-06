import type { Metadata } from "next";
import { AuthShell } from "@/components/auth-shell";
import { SignupForm } from "./signup-form";

export const metadata: Metadata = { title: "Create your account" };

// The homepage's "Get started" form sends its name and email here, so they arrive filled in.
export default async function SignupPage({ searchParams }: { searchParams: Promise<{ name?: string; email?: string }> }) {
  const sp = await searchParams;
  const name = typeof sp.name === "string" ? sp.name.slice(0, 120) : "";
  const email = typeof sp.email === "string" && /^[^\s@]{1,64}@[^\s@]{1,190}$/.test(sp.email) ? sp.email : "";
  return (
    <AuthShell title="Create your account" subtitle="Set up your Scalency workspace in a few minutes.">
      <SignupForm name={name} email={email} />
    </AuthShell>
  );
}
