import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { ButtonLink, Pill, Section, VerifiedIcon, formatDateRange, formatPrice } from "@/components/ui";
import { getMe } from "@/lib/auth";
import { getCompanion } from "@/lib/data";
import { createClient, isConnected } from "@/lib/supabase/server";
import { toggleList } from "./actions";

type Params = { slug: string };

export async function generateMetadata({ params }: { params: Promise<Params> }): Promise<Metadata> {
  const c = await getCompanion((await params).slug);
  if (!c) return { title: "Profile not found" };
  return {
    title: `${c.displayName}, ${c.agency ? c.agency.name : "independent"} in ${c.suburb ?? c.city}`,
    description: `${c.displayName} is an ID-verified ${c.agency ? "companion with " + c.agency.name : "independent companion"} in ${c.suburb ?? c.city}, ${c.city}.`,
  };
}

export default async function CompanionPage({ params }: { params: Promise<Params> }) {
  const c = await getCompanion((await params).slug);
  if (!c) notFound();

  const me = await getMe();
  let saved = false;
  let following = false;
  if (isConnected && me?.role === "client") {
    const supabase = await createClient();
    const [s, f] = await Promise.all([
      supabase.from("saves").select("companion_id").eq("client_id", me.id).eq("companion_id", c.id).maybeSingle(),
      supabase.from("tour_follows").select("companion_id").eq("client_id", me.id).eq("companion_id", c.id).maybeSingle(),
    ]);
    saved = !!s.data;
    following = !!f.data;
  }
  const toggle = (list: "save" | "follow", on: boolean, label: string) => (
    <form action={toggleList}>
      <input type="hidden" name="slug" value={c.slug} />
      <input type="hidden" name="id" value={c.id} />
      <input type="hidden" name="list" value={list} />
      <input type="hidden" name="on" value={on ? "1" : "0"} />
      <button type="submit" className={`min-h-12 rounded-full border px-5 text-[15px] ${on ? "border-gold text-gold-light" : "border-edge hover:border-gold"}`}>{label}</button>
    </form>
  );
  const status = c.touringFrom ? `Touring from ${c.touringFrom}` : c.availableNow ? "Available now" : null;
  const h2 = "mb-3 font-display text-[30px] font-medium";

  return (
    <>
      <Section className="pt-7 text-[13px] text-faint">
        <Link href={`/?city=${encodeURIComponent(c.city)}`} className="text-muted hover:text-cream">{c.city}</Link>
        {" / "}{c.agency ? "Agencies" : "Independents"}{" / "}{c.displayName}
      </Section>

      <Section className="flex flex-wrap gap-12 pb-16 pt-6">
        <div className="flex min-w-0 flex-[1_1_520px] flex-col gap-3">
          <div className="relative flex aspect-[4/5] items-center justify-center overflow-hidden rounded-[20px] bg-well text-[13px] uppercase tracking-[0.1em] text-[#a79ca4]">
            {c.photoUrls[0] ? (
              // eslint-disable-next-line @next/next/no-img-element
              <img src={c.photoUrls[0]} alt={c.displayName} className="absolute inset-0 h-full w-full object-cover" />
            ) : "Main photo"}
          </div>
          {c.photoUrls.length > 1 && (
            <div className="grid grid-cols-4 gap-3">
              {c.photoUrls.slice(1, 9).map((u, i) => (
                // eslint-disable-next-line @next/next/no-img-element
                <img key={u} src={u} alt={`${c.displayName}, photo ${i + 2}`} className="aspect-square w-full rounded-xl object-cover" />
              ))}
            </div>
          )}
        </div>

        <div className="flex min-w-0 flex-[1_1_440px] flex-col gap-7">
          <div>
            {status && <span className="inline-block rounded-full bg-well px-3 py-1.5 text-xs tracking-[0.06em] text-gold-light">{status}</span>}
            <h1 className="mt-4 font-display text-[72px] font-medium leading-none">{c.displayName}</h1>
            <p className="mt-2.5 text-muted">
              {c.agency ? <>With <Link href={`/agencies/${c.agency.slug}`} className="text-gold hover:text-gold-light">{c.agency.name}</Link></> : "Independent"}
              {" · "}{c.suburb ? `${c.suburb}, ${c.city}` : c.city}
            </p>
            <div className="mt-4 flex flex-wrap gap-2">
              <Pill><VerifiedIcon size={15} />ID verified</Pill>
              {c.verifiedClientsOnly && <Pill>Sees verified clients only</Pill>}
            </div>
          </div>

          <div className="flex flex-wrap gap-3">
            <ButtonLink href="/requests">Post a request</ButtonLink>
            {toggle("save", saved, saved ? "Saved" : "Save")}
            {toggle("follow", following, following ? "Following tours" : "Tell me when they tour")}
          </div>

          <div className="border-t border-line pt-6">
            <h2 className={h2}>About</h2>
            <p className="whitespace-pre-line leading-[1.7] text-soft">{c.about ?? "Profile text coming soon."}</p>
          </div>

          <dl className="grid grid-cols-3 gap-4 border-t border-line pt-6">
            {[
              ["Age", c.age ?? "Not given"],
              ["Languages", c.languages.join(", ")],
              ["Visits", c.visits ?? "Ask"],
            ].map(([k, v]) => (
              <div key={k as string}>
                <dt className="text-xs uppercase tracking-[0.08em] text-faint">{k}</dt>
                <dd className="mt-1.5">{v}</dd>
              </div>
            ))}
          </dl>

          {c.rates.length > 0 && (
            <div className="border-t border-line pt-6">
              <h2 className={h2}>Rates</h2>
              {c.rates.map((r) => (
                <div key={r.label} className="flex justify-between border-b border-line py-3.5">
                  <span className="text-soft">{r.label}</span><span>{formatPrice(r.priceCents)}</span>
                </div>
              ))}
            </div>
          )}

          {c.tours.length > 0 && (
            <div className="border-t border-line pt-6">
              <h2 className={h2}>Touring</h2>
              {c.tours.map((t) => (
                <div key={t.city + t.startsOn} className="flex justify-between border-b border-line py-3.5">
                  <span>{t.city}</span><span className="text-muted">{formatDateRange(t.startsOn, t.endsOn)}</span>
                </div>
              ))}
            </div>
          )}

          <Link href={`/report?type=companion&id=${c.id}`} className="text-[13px] text-faint hover:text-muted">Report this profile</Link>
        </div>
      </Section>
    </>
  );
}
