export type City = "Brisbane" | "Gold Coast";

export const CITIES: City[] = ["Brisbane", "Gold Coast"];

export type CompanionCard = {
  id: string;
  slug: string;
  displayName: string;
  city: City;
  suburb: string | null;
  availableNow: boolean;
  availableUntil: string | null;
  agency: { slug: string; name: string } | null;
  touringFrom: string | null;
  photoUrl: string | null;
};

export type Companion = CompanionCard & {
  about: string | null;
  age: number | null;
  languages: string[];
  visits: string | null;
  verifiedClientsOnly: boolean;
  photoUrls: string[];
  rates: { label: string; priceCents: number }[];
  tours: { city: string; startsOn: string; endsOn: string }[];
};

export type AgencyCard = {
  slug: string;
  name: string;
  city: City;
  suburb: string | null;
};

export type Agency = AgencyCard & {
  about: string | null;
  phone: string | null;
  companions: CompanionCard[];
};

export type ShowFilter = "all" | "independents" | "agencies";
