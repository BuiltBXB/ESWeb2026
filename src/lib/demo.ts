// Sample data shown when no Supabase project is connected (local preview only).
import type { Agency, AgencyCard, Companion } from "./types";

const grandRoom = { slug: "the-grand-room", name: "The Grand Room" };
const riverside = { slug: "riverside-companions", name: "Riverside Companions" };

const base = {
  about: null,
  age: null,
  languages: ["English"],
  visits: "Incall and outcall",
  verifiedClientsOnly: true,
  photoUrl: null,
  photoUrls: [],
  availableUntil: null,
  touringFrom: null,
  rates: [],
  tours: [],
};

export const demoCompanions: Companion[] = [
  { ...base, id: "sienna", slug: "sienna", displayName: "Sienna", city: "Brisbane", suburb: "Fortitude Valley", availableNow: true, agency: null },
  { ...base, id: "mia", slug: "mia", displayName: "Mia", city: "Brisbane", suburb: "Brisbane CBD", availableNow: true, agency: riverside },
  { ...base, id: "ava", slug: "ava", displayName: "Ava", city: "Brisbane", suburb: "New Farm", availableNow: false, agency: null, touringFrom: "Sydney" },
  { ...base, id: "jade", slug: "jade", displayName: "Jade", city: "Brisbane", suburb: "South Brisbane", availableNow: true, agency: grandRoom },
  { ...base, id: "leo", slug: "leo", displayName: "Leo", city: "Brisbane", suburb: "Teneriffe", availableNow: false, agency: null },
  { ...base, id: "isla", slug: "isla", displayName: "Isla", city: "Brisbane", suburb: "Spring Hill", availableNow: true, agency: null },
  { ...base, id: "chloe", slug: "chloe", displayName: "Chloe", city: "Brisbane", suburb: "South Brisbane", availableNow: false, agency: grandRoom },
  { ...base, id: "ruby", slug: "ruby", displayName: "Ruby", city: "Gold Coast", suburb: "Surfers Paradise", availableNow: true, agency: null },
];

export const demoAgencies: (AgencyCard & { about: string | null; phone: string | null })[] = [
  { slug: "riverside-companions", name: "Riverside Companions", city: "Brisbane", suburb: "Brisbane CBD", about: null, phone: null },
  { slug: "the-grand-room", name: "The Grand Room", city: "Brisbane", suburb: "South Brisbane", about: null, phone: null },
  { slug: "coastline-bookings", name: "Coastline Bookings", city: "Gold Coast", suburb: "Broadbeach", about: null, phone: null },
];

export function demoAgency(slug: string): Agency | null {
  const a = demoAgencies.find((x) => x.slug === slug);
  if (!a) return null;
  return { ...a, companions: demoCompanions.filter((c) => c.agency?.slug === slug) };
}
