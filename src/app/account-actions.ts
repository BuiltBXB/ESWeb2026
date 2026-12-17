"use server";

import { headers } from "next/headers";
import { redirect } from "next/navigation";
import { back, getMe, homeFor } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";

const str = (f: FormData, k: string) => String(f.get(k) ?? "").trim();

function safeNext(next: string) {
  return next.startsWith("/") && !next.startsWith("//") ? next : "";
}

export async function signIn(form: FormData) {
  const next = safeNext(str(form, "next"));
  const supabase = await createClient();
  const { error } = await supabase.auth.signInWithPassword({ email: str(form, "email"), password: str(form, "password") });
  if (error) back(`/sign-in${next ? `?next=${encodeURIComponent(next)}` : ""}`, "That email and password don't match. Check them and try again.");
  const me = await getMe();
  redirect(next || (me ? homeFor(me.role) : "/"));
}

/** One sign-up for everyone. Role is client (passport), companion or agency (advertise). */
export async function signUp(form: FormData) {
  const role = str(form, "role");
  const from = role === "client" ? "/passport" : "/advertise";
  if (!["client", "companion", "agency"].includes(role)) back(from, "Choose an account type.");
  if (form.get("adult") !== "on") back(from, "You must be 18 or over and agree to the terms.");
  const nickname = str(form, "nickname");
  if (nickname.length < 2 || nickname.length > 30) back(from, "Your name on the site must be 2 to 30 characters.");
  const password = str(form, "password");
  if (password.length < 10) back(from, "Use a password of at least 10 characters.");

  const origin = (await headers()).get("origin") ?? process.env.NEXT_PUBLIC_SITE_URL ?? "";
  const supabase = await createClient();
  const { data, error } = await supabase.auth.signUp({
    email: str(form, "email"),
    password,
    options: {
      data: { role, nickname, home_city: str(form, "city") || "Brisbane" },
      emailRedirectTo: `${origin}/auth/callback?next=${role === "client" ? "/passport" : role === "agency" ? "/my-agency" : "/dashboard"}`,
    },
  });
  if (error) back(from, error.message);
  if (data.session) redirect(homeFor(role as "client"));
  back(from, "Check your email and click the link to confirm your account.", "ok");
}

export async function signOut() {
  const supabase = await createClient();
  await supabase.auth.signOut();
  redirect("/");
}

const ALLOWED = ["image/jpeg", "image/png", "image/heic", "image/heif", "image/webp", "application/pdf"];
const MAX_BYTES = 10 * 1024 * 1024;

function ext(file: File) {
  const fromName = file.name.split(".").pop()?.toLowerCase();
  return fromName && /^[a-z0-9]{2,5}$/.test(fromName) ? fromName : "jpg";
}

/** Uploads an ID document and selfie into the private bucket and queues them for review. */
export async function submitIdCheck(form: FormData) {
  const from = safeNext(str(form, "from")) || "/passport";
  const me = await getMe();
  if (!me) redirect(`/sign-in?next=${encodeURIComponent(from)}`);
  const doc = form.get("document");
  const selfie = form.get("selfie");
  if (!(doc instanceof File) || !(selfie instanceof File) || doc.size === 0 || selfie.size === 0) {
    back(from, "Add both a photo of your ID and a selfie.");
  }
  for (const f of [doc, selfie] as File[]) {
    if (!ALLOWED.includes(f.type)) back(from, "Photos must be JPG, PNG, HEIC or WEBP (or a PDF for the ID).");
    if (f.size > MAX_BYTES) back(from, "Each file must be under 10 MB.");
  }

  const supabase = await createClient();
  const stamp = Date.now();
  const docPath = `${me.id}/${stamp}-id.${ext(doc as File)}`;
  const selfiePath = `${me.id}/${stamp}-selfie.${ext(selfie as File)}`;
  const up1 = await supabase.storage.from("id-documents").upload(docPath, doc as File, { contentType: (doc as File).type });
  const up2 = await supabase.storage.from("id-documents").upload(selfiePath, selfie as File, { contentType: (selfie as File).type });
  if (up1.error || up2.error) back(from, "Upload failed. Please try again.");

  const { error } = await supabase.from("id_checks").insert({ account_id: me.id, document_path: docPath, selfie_path: selfiePath });
  if (error) back(from, "Something went wrong saving your check. Please try again.");
  back(from, "Thanks. Your ID is with our team for checking.", "ok");
}

export async function updateAccount(form: FormData) {
  const me = await getMe();
  if (!me) redirect("/sign-in");
  const supabase = await createClient();
  const { error } = await supabase
    .from("accounts")
    .update({ nickname: str(form, "nickname"), home_city: str(form, "city") })
    .eq("id", me.id);
  back(homeFor(me.role), error ? "Couldn't save. Names must be 2 to 30 characters." : "Saved.", error ? "error" : "ok");
}

/** Signed-in user reports a profile, agency, request or message. */
export async function submitReport(form: FormData) {
  const me = await getMe();
  const targetType = str(form, "type");
  const targetId = str(form, "id");
  const from = `/report?type=${encodeURIComponent(targetType)}&id=${encodeURIComponent(targetId)}`;
  if (!me) redirect(`/sign-in?next=${encodeURIComponent(from)}`);
  const reason = str(form, "reason");
  if (reason.length < 3) back(from, "Tell us briefly what's wrong.");
  const supabase = await createClient();
  const { error } = await supabase.from("reports").insert({ reporter_id: me.id, target_type: targetType, target_id: targetId, reason });
  if (error) back(from, "Couldn't send the report. Please try again.");
  back("/report", "Thanks. Our team will look at this.", "ok");
}
