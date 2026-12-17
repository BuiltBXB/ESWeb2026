import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { ButtonLink, CompanionTile, Pill, Section } from "@/components/ui";
import { getAgency } from "@/lib/data";

type Params = { slug: string };

export async function generateMetadata({ params }: { params: Promise<Params> }): Promise<Metadata> {
  const a = await getAgency((await params).slug);
  return a ? { title: `${a.name}, agency in ${a.suburb ?? a.city}` } : { title: "Agency not found" };
}

export default async function AgencyPage({ params }: { params: Promise<Params> }) {
  const a = await getAgency((await params).slug);
  if (!a) notFound();
  const initials = a.name.split(" ").filter((w) => w !== "The").slice(0, 2).map((w) => w[0]).join("");

  return (
    <>
      <Section className="flex flex-wrap items-start justify-between gap-10 pb-12 pt-14">
        <div className="flex min-w-0 flex-[1_1_560px] items-center gap-7">
          <div className="flex h-[120px] w-[120px] flex-none items-center justify-center rounded-3xl bg-well font-display text-5xl text-gold">{initials}</div>
          <div>
            <p className="eyebrow">Agency · {a.suburb ?? a.city}</p>
            <h1 className="mt-2.5 font-display text-[64px] font-medium leading-none">{a.name}</h1>
            <div className="mt-4 flex flex-wrap gap-2">
              <Pill>Business verified (ABN)</Pill>
              <Pill>Every companion ID verified</Pill>
            </div>
          </div>
        </div>
        <div className="flex flex-[0_1_340px] flex-col gap-3 rounded-[20px] border border-line bg-panel p-6">
          <ButtonLink href="/requests">Post a request</ButtonLink>
          {a.phone && <ButtonLink href={`tel:${a.phone}`} variant="outline">Call {a.phone}</ButtonLink>}
          <p className="text-xs leading-normal text-faint">Requests need a verified Client Passport. Set them to &ldquo;Agencies only&rdquo; to reach agencies.</p>
        </div>
      </Section>

      {a.about && (
        <Section className="pb-10">
          <p className="max-w-[760px] whitespace-pre-line leading-[1.7] text-soft">{a.about}</p>
        </Section>
      )}

      <Section className="pb-[88px] pt-6">
        <h2 className="mb-6 font-display text-[40px] font-medium">Companions</h2>
        <div className="grid grid-cols-[repeat(auto-fill,minmax(240px,1fr))] gap-5">
          {a.companions.map((c) => <CompanionTile key={c.slug} c={c} />)}
        </div>
        <p className="mt-7 text-[13px] leading-relaxed text-faint">
          Each companion here verified their own ID and agreed to be listed. Agencies can&rsquo;t add anyone who hasn&rsquo;t.
        </p>
      </Section>
    </>
  );
}
