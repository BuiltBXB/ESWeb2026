"use server";

import { revalidatePath } from "next/cache";
import { back, requireMe } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";

const str = (f: FormData, k: string) => String(f.get(k) ?? "").trim();

export async function sendMessage(form: FormData) {
  const me = await requireMe(["client", "companion"], "/messages");
  const id = str(form, "conversation");
  const body = str(form, "body");
  if (!body) back(`/messages/${id}`, "Write a message first.");
  const supabase = await createClient();
  const { error } = await supabase.from("messages").insert({ conversation_id: id, sender_id: me.id, body: body.slice(0, 2000) });
  if (error) back(`/messages/${id}`, "This chat is closed. It may have expired, or one of you has blocked the other.");
  revalidatePath(`/messages/${id}`);
}

export async function blockPartner(form: FormData) {
  await requireMe(["client", "companion"], "/messages");
  const id = str(form, "conversation");
  const supabase = await createClient();
  const { error } = await supabase.rpc("block_conversation_partner", { p_conversation: id });
  back(`/messages/${id}`, error ? error.message : "Blocked. They can no longer message you or see your requests.", error ? "error" : "ok");
}

export async function vouch(form: FormData) {
  await requireMe(["companion"], "/messages");
  const id = str(form, "conversation");
  const supabase = await createClient();
  const { error } = await supabase.rpc("vouch_for_client", { p_conversation: id });
  back(`/messages/${id}`, error ? error.message : "Thanks. Other companions will see this client has a reference.", error ? "error" : "ok");
}
