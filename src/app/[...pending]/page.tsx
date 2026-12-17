import { notFound } from "next/navigation";
import { ButtonLink, Section } from "@/components/ui";

// Screens from the approved prototype that are built in the next steps.
// Anything not listed here is a normal 404.
const NEXT_UP: Record<string, string> = {
  "sign-in": "Sign in",
  passport: "Client Passport sign-up",
  requests: "Request board",
  "requests/new": "Post a request",
  "messages/new": "Messages",
  advertise: "Advertise with us",
  dashboard: "Companion dashboard",
  admin: "Admin moderation",
  safety: "Safety",
  terms: "Terms",
  privacy: "Privacy",
  report: "Report a profile",
};

export default async function Pending({ params }: { params: Promise<{ pending: string[] }> }) {
  const key = (await params).pending.join("/");
  const name = NEXT_UP[key];
  if (!name) notFound();
  return (
    <Section className="py-32">
      <p className="eyebrow mb-4">Being built</p>
      <h1 className="font-display text-[56px] font-medium leading-none">{name}</h1>
      <p className="mt-5 max-w-[520px] text-muted">This screen is designed and is being built next.</p>
      <div className="mt-8"><ButtonLink href="/">Back to browsing</ButtonLink></div>
    </Section>
  );
}
