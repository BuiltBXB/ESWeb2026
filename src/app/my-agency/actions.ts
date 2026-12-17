"use server";

import { back, requireMe } from "@/lib/auth";
import { makeSlug } from "@/lib/slug";
import { createClient } from "@/lib/supabase/server";

const str = (f: FormData, k: string) => String(f.get(k) ?? "").trim();
const A = "/my-agency";

async function mine() {
  const me = await requireMe(["agency"], A);
  const supabase = await createClient();
  const { data } = await supabase.rpc("my_agency_profile").maybeSingle<{ id: string }>();
  return { me, supabase, agencyId: data?.id ?? null };
}

export async function createAgency(form: FormData) {
  const { me, supabase, agencyId } = await mine();
  if (agencyId) back(A, "You already have an agency.");
  const name = str(form, "name");
  const abn = str(form, "abn").replace(/\s/g, "");
  if (name.length < 2) back(A, "Enter the agency's name.");
  if (!/^\d{11}$/.test(abn)) back(A, "Enter the 11-digit ABN.");
  const { error } = await supabase.from("agencies").insert({
    owner_id: me.id,
    name: name.slice(0, 80),
    slug: makeSlug(name),
    abn,
    city: str(form, "city"),
    suburb: str(form, "suburb") || null,
    phone: str(form, "phone") || null,
    about_draft: str(form, "about").slice(0, 2000) || null,
  });
  back(A, error ? "Couldn't create the agency. Please try again." : "Agency created. We'll check the ABN and your ID.", error ? "error" : "ok");
}

export async function updateAgency(form: FormData) {
  const { supabase, agencyId } = await mine();
  if (!agencyId) back(A, "Create your agency first.");
  const { error } = await supabase
    .from("agencies")
    .update({ suburb: str(form, "suburb") || null, phone: str(form, "phone") || null, about_draft: str(form, "about").slice(0, 2000) || null })
    .eq("id", agencyId);
  back(A, error ? "Couldn't save." : "Saved. New text shows once it's been checked.", error ? "error" : "ok");
}

export async function createInvite() {
  const { supabase, agencyId } = await mine();
  if (!agencyId) back(A, "Create your agency first.");
  const { error } = await supabase.from("agency_invites").insert({ agency_id: agencyId });
  back(A, error ? "Couldn't create a code." : "New code created. Give it to the companion; they enter it in their dashboard.", error ? "error" : "ok");
}

export async function deleteInvite(form: FormData) {
  const { supabase } = await mine();
  await supabase.from("agency_invites").delete().eq("code", str(form, "code"));
  back(A, "Code deleted.", "ok");
}
