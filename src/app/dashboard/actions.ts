"use server";

import { back, requireMe } from "@/lib/auth";
import { makeSlug } from "@/lib/slug";
import { createClient } from "@/lib/supabase/server";

const str = (f: FormData, k: string) => String(f.get(k) ?? "").trim();
const D = "/dashboard";

async function mine() {
  const me = await requireMe(["companion"], D);
  const supabase = await createClient();
  const { data } = await supabase.rpc("my_companion_profile").maybeSingle<{ id: string }>();
  return { me, supabase, companionId: data?.id ?? null };
}

export async function createProfile(form: FormData) {
  const { me, supabase, companionId } = await mine();
  if (companionId) back(D, "You already have a profile.");
  const name = str(form, "display_name");
  if (name.length < 2 || name.length > 40) back(D, "Your display name must be 2 to 40 characters.");
  const age = Number(str(form, "age"));
  if (!Number.isInteger(age) || age < 18 || age > 99) back(D, "Enter your age (18 or over).");
  const { error } = await supabase.from("companions").insert({
    account_id: me.id,
    display_name: name,
    slug: makeSlug(name),
    city: str(form, "city"),
    suburb: str(form, "suburb") || null,
    about_draft: str(form, "about").slice(0, 2000) || null,
    age,
    visits: str(form, "visits") || null,
  });
  back(D, error ? "Couldn't create your profile. Please try again." : "Profile created. Next: photos, rates and your ID check.", error ? "error" : "ok");
}

export async function updateProfile(form: FormData) {
  const { supabase, companionId } = await mine();
  if (!companionId) back(D, "Create your profile first.");
  const languages = str(form, "languages").split(",").map((s) => s.trim()).filter(Boolean).slice(0, 8);
  const { error } = await supabase
    .from("companions")
    .update({
      suburb: str(form, "suburb") || null,
      about_draft: str(form, "about").slice(0, 2000) || null,
      languages: languages.length ? languages : ["English"],
      visits: str(form, "visits") || null,
      verified_clients_only: form.get("verified_clients_only") === "on",
    })
    .eq("id", companionId);
  back(D, error ? "Couldn't save your changes." : "Saved. New profile text shows once it's been checked.", error ? "error" : "ok");
}

export async function setAvailability(form: FormData) {
  const { supabase, companionId } = await mine();
  if (!companionId) back(D, "Create your profile first.");
  const hours = Number(str(form, "hours"));
  const on = hours > 0;
  await supabase
    .from("companions")
    .update({ available_now: on, available_until: on ? new Date(Date.now() + hours * 3600_000).toISOString() : null })
    .eq("id", companionId);
  back(D, on ? `You're showing as available for ${hours} hours.` : "You're no longer showing as available.", "ok");
}

export async function setPublished(form: FormData) {
  const { supabase, companionId } = await mine();
  if (!companionId) back(D, "Create your profile first.");
  const publish = str(form, "publish") === "1";
  await supabase.from("companions").update({ is_published: publish }).eq("id", companionId);
  back(D, publish ? "Published. Your profile is live once your ID is verified." : "Hidden. Your profile is no longer on the site.", "ok");
}

const PHOTO_TYPES = ["image/jpeg", "image/png", "image/webp", "image/heic", "image/heif"];

export async function uploadPhotos(form: FormData) {
  const { me, supabase, companionId } = await mine();
  if (!companionId) back(D, "Create your profile first.");
  const files = form.getAll("photos").filter((f): f is File => f instanceof File && f.size > 0).slice(0, 10);
  if (files.length === 0) back(D, "Choose at least one photo.");
  const { count } = await supabase.from("photos").select("id", { count: "exact", head: true }).eq("companion_id", companionId);
  if ((count ?? 0) + files.length > 20) back(D, "You can have up to 20 photos.");
  let sort = count ?? 0;
  for (const f of files) {
    if (!PHOTO_TYPES.includes(f.type)) back(D, "Photos must be JPG, PNG, WEBP or HEIC.");
    if (f.size > 10 * 1024 * 1024) back(D, "Each photo must be under 10 MB.");
    const path = `${me.id}/${Date.now()}-${Math.random().toString(36).slice(2, 8)}.${f.type.split("/")[1].replace("jpeg", "jpg")}`;
    const up = await supabase.storage.from("photos").upload(path, f, { contentType: f.type });
    if (up.error) back(D, "Upload failed. Please try again.");
    await supabase.from("photos").insert({ companion_id: companionId, storage_path: path, sort: sort++ });
  }
  back(D, `${files.length} photo${files.length > 1 ? "s" : ""} uploaded. They show once they've been checked.`, "ok");
}

export async function deletePhoto(form: FormData) {
  const { supabase, companionId } = await mine();
  const id = str(form, "id");
  const { data } = await supabase.from("photos").select("storage_path").eq("id", id).eq("companion_id", companionId ?? "").maybeSingle();
  if (data) {
    await supabase.from("photos").delete().eq("id", id);
    await supabase.storage.from("photos").remove([data.storage_path]);
  }
  back(D, "Photo removed.", "ok");
}

export async function addRate(form: FormData) {
  const { supabase, companionId } = await mine();
  if (!companionId) back(D, "Create your profile first.");
  const dollars = Number(str(form, "price").replace(/[$,\s]/g, ""));
  const label = str(form, "label");
  if (label.length < 2 || !Number.isFinite(dollars) || dollars <= 0) back(D, "Add a name and a price for the rate.");
  const { error } = await supabase.from("rates").insert({ companion_id: companionId, label: label.slice(0, 40), price_cents: Math.round(dollars * 100) });
  back(D, error ? "Couldn't add that rate." : "Rate added.", error ? "error" : "ok");
}

export async function deleteRate(form: FormData) {
  const { supabase } = await mine();
  await supabase.from("rates").delete().eq("id", str(form, "id"));
  back(D, "Rate removed.", "ok");
}

export async function addTour(form: FormData) {
  const { supabase, companionId } = await mine();
  if (!companionId) back(D, "Create your profile first.");
  const { error } = await supabase.from("tours").insert({
    companion_id: companionId,
    city: str(form, "city").slice(0, 60),
    starts_on: str(form, "starts_on"),
    ends_on: str(form, "ends_on"),
  });
  back(D, error ? "Check the city and that the end date is after the start." : "Tour added.", error ? "error" : "ok");
}

export async function deleteTour(form: FormData) {
  const { supabase } = await mine();
  await supabase.from("tours").delete().eq("id", str(form, "id"));
  back(D, "Tour removed.", "ok");
}

export async function joinAgency(form: FormData) {
  const { supabase } = await mine();
  const { error } = await supabase.rpc("join_agency", { p_code: str(form, "code").toLowerCase() });
  back(D, error ? "That code isn't valid or has already been used." : "You've joined the agency.", error ? "error" : "ok");
}

export async function leaveAgency() {
  const { supabase } = await mine();
  await supabase.rpc("leave_agency");
  back(D, "You've left the agency. You're now listed as independent.", "ok");
}
