import Link from "next/link";
import { ButtonLink, CompanionTile, Section } from "@/components/ui";
import { listAgencies, listCompanions } from "@/lib/data";
import { CITIES, type City, type ShowFilter } from "@/lib/types";

type Search = { city?: string; show?: string; now?: string };

export default async function Home({ searchParams }: { searchParams: Promise<Search> }) {
  const sp = await searchParams;
  const city: City = CITIES.includes(sp.city as City) ? (sp.city as City) : "Brisbane";
  const show: ShowFilter = sp.show === "independents" || sp.show === "agencies" ? sp.show : "all";
  const nowOnly = sp.now === "1";

  const [companions, agencies] = await Promise.all([listCompanions(city, show, nowOnly), listAgencies()]);

  const field = "h-12 rounded-xl border border-line-strong bg-ink px-3.5 text-[15px] text-cream";
  const label = "flex flex-1 basis-[200px] flex-col gap-2 text-xs uppercase tracking-[0.08em] text-muted";

  return (
    <>
      <Section className="pb-[72px] pt-16 sm:pt-24">
        <p className="eyebrow mb-5">Brisbane &amp; Gold Coast</p>
        <h1 className="max-w-[820px] font-display text-5xl font-medium leading-[1.02] sm:text-[76px]">
          Verified companions. Verified clients. Introductions both ways.
        </h1>
        <p className="mt-7 max-w-[600px] text-lg leading-relaxed text-muted">
          Browse independents and agencies, or post a private request and let verified companions come to you.
        </p>

        <form method="get" className="mt-11 flex flex-wrap items-end gap-3 rounded-[20px] border border-line bg-panel p-5">
          <label className={label}>
            City
            <select name="city" defaultValue={city} className={field}>
              {CITIES.map((c) => <option key={c}>{c}</option>)}
            </select>
          </label>
          <label className={label}>
            Show
            <select name="show" defaultValue={show} className={field}>
              <option value="all">Independents and agencies</option>
              <option value="independents">Independents only</option>
              <option value="agencies">Agencies only</option>
            </select>
          </label>
          <label className="flex h-12 items-center gap-2.5 rounded-xl border border-line-strong px-4 text-[15px]">
            <input type="checkbox" name="now" value="1" defaultChecked={nowOnly} className="h-[18px] w-[18px] accent-gold" />
            Available now
          </label>
          <button type="submit" className="h-12 rounded-xl bg-gold px-7 text-[15px] font-semibold text-ink hover:bg-gold-light">
            Search
          </button>
        </form>
      </Section>

      <Section className="pb-[88px]">
        <div className="mb-7 flex flex-wrap items-baseline justify-between gap-3">
          <h2 className="font-display text-[40px] font-medium">
            {nowOnly ? "Available now" : "Companions"} in {city}
          </h2>
          <span className="text-sm text-muted">{companions.length} shown</span>
        </div>
        {companions.length === 0 ? (
          <p className="rounded-[18px] border border-line bg-panel p-8 text-muted">
            No one matches those filters right now. Try turning off &ldquo;Available now&rdquo;, or post a request and let companions find you.
          </p>
        ) : (
          <div className="grid grid-cols-[repeat(auto-fill,minmax(260px,1fr))] gap-6">
            {companions.map((c) => <CompanionTile key={c.slug} c={c} />)}
          </div>
        )}
      </Section>

      <section className="border-y border-line bg-panel">
        <div className="mx-auto grid max-w-[1200px] grid-cols-[repeat(auto-fit,minmax(320px,1fr))] gap-12 px-5 py-[88px] sm:px-8">
          <div>
            <p className="eyebrow mb-3.5">Two ways to connect</p>
            <h2 className="font-display text-5xl font-medium leading-[1.05]">Browse, or be found.</h2>
            <p className="mt-5 leading-[1.7] text-muted">
              Your Client Passport is private. Companions see a verified badge and your request, never your name or ID.
              They choose who to reach out to.
            </p>
            <div className="mt-7"><ButtonLink href="/passport">Create your passport</ButtonLink></div>
          </div>
          <ol className="flex flex-col gap-4">
            {[
              ["Verify once, privately", "Confirm your ID with us. Only a badge is ever shown."],
              ["Post a request", "City, date, time and the kind of booking. No budgets, no bidding."],
              ["Companions reach out", "Accept the ones you like and chat in private. You can only message after they do."],
            ].map(([title, body], i) => (
              <li key={title} className="rounded-2xl border border-line-strong p-6">
                <p className="mb-1.5 text-[13px] text-gold">0{i + 1}</p>
                <p className="mb-1.5 text-lg font-semibold">{title}</p>
                <p className="text-[15px] leading-relaxed text-muted">{body}</p>
              </li>
            ))}
          </ol>
        </div>
      </section>

      <Section className="py-[88px]">
        <div className="mb-7 flex flex-wrap items-baseline justify-between gap-3">
          <h2 className="font-display text-[40px] font-medium">Agencies</h2>
          <Link href="/agencies" className="text-sm text-gold hover:text-gold-light">All agencies</Link>
        </div>
        <div className="grid grid-cols-[repeat(auto-fit,minmax(260px,1fr))] gap-6">
          {agencies.slice(0, 3).map((a) => (
            <Link key={a.slug} href={`/agencies/${a.slug}`}
              className="flex items-center gap-4 rounded-2xl border border-line bg-panel p-[22px] hover:border-edge">
              <span className="flex h-14 w-14 flex-none items-center justify-center rounded-xl bg-well font-display text-[22px] text-gold">
                {a.name.split(" ").filter((w) => w !== "The").slice(0, 2).map((w) => w[0]).join("")}
              </span>
              <span className="flex flex-col gap-1">
                <span className="text-[17px] font-semibold">{a.name}</span>
                <span className="text-sm text-muted">{a.suburb ?? a.city} · Agency</span>
              </span>
            </Link>
          ))}
        </div>
      </Section>

      <Section className="pb-[88px]">
        <div className="flex flex-wrap items-center justify-between gap-6 rounded-3xl border border-gold p-10">
          <div>
            <h2 className="font-display text-4xl font-medium">Advertise as an independent or agency</h2>
            <p className="mt-2.5 text-muted">Verified profiles, touring pages and access to the request board.</p>
          </div>
          <ButtonLink href="/advertise">Start advertising</ButtonLink>
        </div>
      </Section>
    </>
  );
}
