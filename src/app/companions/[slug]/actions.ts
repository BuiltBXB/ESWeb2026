"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { getMe } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";

/** Save a companion, or ask to be told when they tour near you. Clients only. */
export async function toggleList(form: FormData) {
  const slug = String(form.get("slug") ?? "");
  const id = String(form.get("id") ?? "");
  const list = form.get("list") === "follow" ? "tour_follows" : "saves";
  const me = await getMe();
  if (!me) redirect(`/sign-in?next=${encodeURIComponent(`/companions/${slug}`)}`);
  if (me.role !== "client") redirect(`/companions/${slug}`);
  const supabase = await createClient();
  if (form.get("on") === "1") {
    await supabase.from(list).delete().eq("client_id", me.id).eq("companion_id", id);
  } else {
    await supabase.from(list).insert({ client_id: me.id, companion_id: id });
  }
  revalidatePath(`/companions/${slug}`);
}
