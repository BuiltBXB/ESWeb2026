"use server";

import { redirect } from "next/navigation";
import { back, requireMe } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";

const str = (f: FormData, k: string) => String(f.get(k) ?? "").trim();
const TYPES = ["Dinner date", "One hour", "Two hours", "Overnight", "Event companion"];

export async function postRequest(form: FormData) {
  const me = await requireMe(["client"], "/requests");
  if (me.idStatus !== "approved") back("/requests", "Your passport needs to be verified before you can post.");
  const bookingType = str(form, "booking_type");
  const date = str(form, "request_date");
  const timeWindow = str(form, "time_window");
  if (!TYPES.includes(bookingType)) back("/requests", "Choose a type of booking.");
  if (!/^\d{4}-\d{2}-\d{2}$/.test(date)) back("/requests", "Choose a date.");
  if (timeWindow.length < 2) back("/requests", "Add a time, for example 7pm to 10pm.");

  const supabase = await createClient();
  const { error } = await supabase.from("requests").insert({
    client_id: me.id,
    booking_type: bookingType,
    city: str(form, "city"),
    area: str(form, "area") || null,
    request_date: date,
    time_window: timeWindow.slice(0, 40),
    open_to: str(form, "open_to") || "all",
    note_draft: str(form, "note").slice(0, 280) || null,
  });
  if (error) back("/requests", "Couldn't post that. Check the date is today or later.");
  back("/requests", "Posted. Companions can see it now; your note shows once it's been checked.", "ok");
}

export async function closeRequest(form: FormData) {
  await requireMe(["client"], "/requests");
  const supabase = await createClient();
  await supabase.from("requests").update({ status: "closed" }).eq("id", str(form, "id"));
  back("/requests", "Request closed.", "ok");
}

export async function respondToInterest(form: FormData) {
  await requireMe(["client"], "/requests");
  const accept = str(form, "accept") === "1";
  const supabase = await createClient();
  const { data, error } = await supabase.rpc("respond_to_interest", { p_interest: str(form, "id"), p_accept: accept });
  if (error) back("/requests", error.message);
  if (accept && data) redirect(`/messages/${data}`);
  back("/requests", "Declined.", "ok");
}

export async function sendInterest(form: FormData) {
  const me = await requireMe(["companion"], "/board");
  const city = str(form, "city") || "Brisbane";
  const to = `/board?city=${encodeURIComponent(city)}`;
  if (me.idStatus !== "approved") back(to, "Your ID needs to be verified first.");
  const supabase = await createClient();
  const { error } = await supabase.rpc("send_interest", { p_request: str(form, "id") });
  if (error) back(to, error.message);
  back(to, "Interest sent. You'll see a chat appear if they accept.", "ok");
}
