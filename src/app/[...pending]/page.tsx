import { notFound } from "next/navigation";
import { ButtonLink, Section } from "@/components/ui";

// Screens from the approved prototype that are built in the next steps.
// Anything not listed here is a normal 404.
const NEXT_UP: Record<string, string> = {
  safety: "Safety",
  terms: "Terms",
  privacy: "Privacy",
};

export default async function Pending({ params }: { params: Promise<{ pending: string[] }> }) {
  const key = (await params).pending.join("/");
  const name = NEXT_UP[key];
  if (!name) notFound();
  return (
    <Section className="py-32">
      <p className="eyebrow mb-4">Being built</p>
      <h1 className="font-display text-[56px] font-medium leading-none">{name}</h1>
      <p className="mt-5 max-w-[520px] text-muted">This page&rsquo;s wording will be written with legal advice before launch.</p>
      <div className="mt-8"><ButtonLink href="/">Back to browsing</ButtonLink></div>
    </Section>
  );
}
