import "server-only";
import { demoAgencies, demoAgency, demoCompanions } from "./demo";
import { createClient, createSigningClient, isConnected } from "./supabase/server";
import type { Agency, AgencyCard, City, Companion, CompanionCard, ShowFilter } from "./types";

type PhotoRow = { storage_path: string; sort: number; status: string };
type CompanionRow = {
  id: string;
  slug: string;
  display_name: string;
  city: City;
  suburb: string | null;
  available_now: boolean;
  available_until: string | null;
  agency: { slug: string; name: string } | null;
  photos: PhotoRow[];
};

const CARD_FIELDS =
  "id, slug, display_name, city, suburb, available_now, available_until, agency:agencies(slug, name), photos(storage_path, sort, status)";

function todayInBrisbane() {
  return new Intl.DateTimeFormat("en-CA", { timeZone: "Australia/Brisbane" }).format(new Date());
}

function isAvailable(row: { available_now: boolean; available_until: string | null }) {
  return row.available_now && (!row.available_until || new Date(row.available_until) > new Date());
}

function approvedPaths(photos: PhotoRow[]) {
  return photos
    .filter((p) => p.status === "approved")
    .sort((a, b) => a.sort - b.sort)
    .map((p) => p.storage_path);
}

/** Turns storage paths into links that work for one hour. Paths come only from rows the visitor is allowed to see. */
async function signPaths(paths: string[]): Promise<Map<string, string>> {
  const out = new Map<string, string>();
  const signer = createSigningClient();
  if (!signer || paths.length === 0) return out;
  const { data } = await signer.storage.from("photos").createSignedUrls(paths, 3600);
  data?.forEach((d) => d.path && d.signedUrl && out.set(d.path, d.signedUrl));
  return out;
}

async function toCards(rows: CompanionRow[], touringFrom: Map<string, string> = new Map()): Promise<CompanionCard[]> {
  const firstPhotos = rows.map((r) => approvedPaths(r.photos)[0]).filter(Boolean) as string[];
  const urls = await signPaths(firstPhotos);
  return rows.map((r) => {
    const first = approvedPaths(r.photos)[0];
    return {
      id: r.id,
      slug: r.slug,
      displayName: r.display_name,
      city: r.city,
      suburb: r.suburb,
      availableNow: isAvailable(r),
      availableUntil: r.available_until,
      agency: r.agency,
      touringFrom: touringFrom.get(r.slug) ?? null,
      photoUrl: first ? urls.get(first) ?? null : null,
    };
  });
}

function applyFilters<T extends CompanionCard>(list: T[], show: ShowFilter, nowOnly: boolean) {
  return list.filter(
    (c) =>
      (show === "all" || (show === "independents" ? !c.agency : !!c.agency)) &&
      (!nowOnly || c.availableNow),
  );
}

/** Companions based in a city, plus anyone touring there today. */
export async function listCompanions(city: City, show: ShowFilter = "all", nowOnly = false): Promise<CompanionCard[]> {
  if (!isConnected) {
    return applyFilters(demoCompanions.filter((c) => c.city === city), show, nowOnly);
  }
  const supabase = await createClient();
  const today = todayInBrisbane();

  const [based, touring] = await Promise.all([
    supabase.from("companions").select(CARD_FIELDS).eq("city", city).order("available_now", { ascending: false }).limit(60),
    supabase
      .from("tours")
      .select(`companion:companions(${CARD_FIELDS})`)
      .eq("city", city)
      .lte("starts_on", today)
      .gte("ends_on", today)
      .limit(30),
  ]);
  if (based.error) throw based.error;

  const rows = (based.data ?? []) as unknown as CompanionRow[];
  const touringRows = ((touring.data ?? []) as unknown as { companion: CompanionRow | null }[])
    .map((t) => t.companion)
    .filter((c): c is CompanionRow => !!c && c.city !== city);
  const from = new Map(touringRows.map((r) => [r.slug, r.city]));

  const cards = await toCards([...touringRows, ...rows], from);
  return applyFilters(cards, show, nowOnly);
}

export async function getCompanion(slug: string): Promise<Companion | null> {
  if (!isConnected) return demoCompanions.find((c) => c.slug === slug) ?? null;
  const supabase = await createClient();
  const { data, error } = await supabase
    .from("companions")
    .select(
      `${CARD_FIELDS}, about_live, age, languages, visits, verified_clients_only,
       rates(label, price_cents, sort), tours(city, starts_on, ends_on)`,
    )
    .eq("slug", slug)
    .maybeSingle();
  if (error) throw error;
  if (!data) return null;

  const row = data as unknown as CompanionRow & {
    about_live: string | null;
    age: number | null;
    languages: string[];
    visits: string | null;
    verified_clients_only: boolean;
    rates: { label: string; price_cents: number; sort: number }[];
    tours: { city: string; starts_on: string; ends_on: string }[];
  };
  const paths = approvedPaths(row.photos);
  const urls = await signPaths(paths);
  const [card] = await toCards([row]);
  const today = todayInBrisbane();

  return {
    ...card,
    photoUrls: paths.map((p) => urls.get(p)).filter((u): u is string => !!u),
    about: row.about_live,
    age: row.age,
    languages: row.languages,
    visits: row.visits,
    verifiedClientsOnly: row.verified_clients_only,
    rates: [...row.rates].sort((a, b) => a.sort - b.sort).map((r) => ({ label: r.label, priceCents: r.price_cents })),
    tours: row.tours
      .filter((t) => t.ends_on >= today)
      .sort((a, b) => a.starts_on.localeCompare(b.starts_on))
      .map((t) => ({ city: t.city, startsOn: t.starts_on, endsOn: t.ends_on })),
  };
}

export async function listAgencies(city?: City): Promise<AgencyCard[]> {
  if (!isConnected) return demoAgencies.filter((a) => !city || a.city === city);
  const supabase = await createClient();
  let q = supabase.from("agencies").select("slug, name, city, suburb").eq("status", "approved").order("name");
  if (city) q = q.eq("city", city);
  const { data, error } = await q;
  if (error) throw error;
  return (data ?? []) as AgencyCard[];
}

export async function getAgency(slug: string): Promise<Agency | null> {
  if (!isConnected) return demoAgency(slug);
  const supabase = await createClient();
  const { data, error } = await supabase
    .from("agencies")
    .select(`slug, name, city, suburb, about_live, phone, companions(${CARD_FIELDS})`)
    .eq("slug", slug)
    .eq("status", "approved")
    .maybeSingle();
  if (error) throw error;
  if (!data) return null;
  const row = data as unknown as AgencyCard & { about_live: string | null; phone: string | null; companions: CompanionRow[] };
  const companions = await toCards(row.companions.map((c) => ({ ...c, agency: { slug: row.slug, name: row.name } })));
  return { slug: row.slug, name: row.name, city: row.city, suburb: row.suburb, about: row.about_live, phone: row.phone, companions };
}
