export const revalidate = 60;

import Link from "next/link";
import { Section } from "@/components/ui";
import { listAgencies } from "@/lib/data";

export const metadata = { title: "Agencies" };

export default async function AgenciesPage() {
  const agencies = await listAgencies();
  return (
    <Section className="pb-[88px] pt-14">
      <p className="eyebrow mb-3">Brisbane &amp; Gold Coast</p>
      <h1 className="mb-10 font-display text-[56px] font-medium leading-none">Agencies</h1>
      <div className="grid grid-cols-[repeat(auto-fit,minmax(280px,1fr))] gap-6">
        {agencies.map((a) => (
          <Link key={a.slug} href={`/agencies/${a.slug}`} className="rounded-2xl border border-line bg-panel p-6 hover:border-edge">
            <span className="block font-display text-[28px] font-semibold">{a.name}</span>
            <span className="text-sm text-muted">{a.suburb ? `${a.suburb}, ` : ""}{a.city}</span>
          </Link>
        ))}
      </div>
    </Section>
  );
}
