import type { Metadata } from "next";

// Public pages a workspace shares with its clients and leads: invoices, payment links, proposals,
// onboarding, link in bio, quizzes, webinar sign-ups, blog posts and tracked videos.
export const metadata: Metadata = { applicationName: null };

export default function PublicLayout({ children }: { children: React.ReactNode }) {
  return children;
}
