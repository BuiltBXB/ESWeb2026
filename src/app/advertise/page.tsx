import Link from "next/link";
import { redirect } from "next/navigation";
import { Card, NotConnected, Notice, PageTitle, type SP } from "@/components/forms";
import { SignUpForm } from "@/components/sign-up-form";
import { Section } from "@/components/ui";
import { getMe, homeFor } from "@/lib/auth";
import { isConnected } from "@/lib/supabase/server";

export const metadata = { title: "Advertise with us" };

const points = [
  ["Verified, and seen as verified", "Every advertiser's ID is checked, so clients trust what they see."],
  ["The request board", "See requests from ID-checked clients, with references from other companions, and choose who to reach out to."],
  ["Touring pages", "Announce tours and clients who follow you in that city are told."],
  ["Agencies welcome", "One agency account and a roster page. Each companion joins with their own verified profile."],
];

export default async function Advertise({ searchParams }: { searchParams: SP }) {
  if (!isConnected) return <NotConnected />;
  const sp = await searchParams;
  const me = await getMe();
  if (me) redirect(homeFor(me.role));

  return (
    <Section className="flex flex-wrap items-start gap-14 pb-24 pt-14">
      <div className="min-w-0 flex-[1_1_380px]">
        <PageTitle eyebrow="Advertise" title="Independents and agencies" />
        <div className="flex flex-col gap-4">
          {points.map(([t, b]) => (
            <div key={t} className="rounded-2xl border border-line-strong p-5">
              <p className="mb-1.5 text-lg font-semibold">{t}</p>
              <p className="text-[15px] leading-relaxed text-muted">{b}</p>
            </div>
          ))}
        </div>
      </div>
      <div className="flex min-w-0 flex-[1_1_480px] flex-col gap-5">
        <Notice error={sp.error} ok={sp.ok} />
        <Card>
          <h2 className="mb-5 font-display text-[34px] font-medium">Create your advertiser account</h2>
          <SignUpForm kind="advertiser" />
          <p className="mt-5 text-sm text-muted">Already advertising? <Link href="/sign-in" className="text-gold">Sign in</Link></p>
        </Card>
      </div>
    </Section>
  );
}
