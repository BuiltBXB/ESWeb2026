"use server";

import { back, requireMe } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";

const str = (f: FormData, k: string) => String(f.get(k) ?? "").trim();

async function run(tab: string, fn: string, args: Record<string, unknown>, done: string) {
  await requireMe(["admin"], "/admin");
  const supabase = await createClient();
  const { error } = await supabase.rpc(fn, args);
  back(`/admin?tab=${tab}`, error ? error.message : done, error ? "error" : "ok");
}

const yes = (f: FormData) => str(f, "approve") === "1";

export async function reviewId(f: FormData) {
  await run("ids", "review_id_check", { p_check: str(f, "id"), p_approve: yes(f) }, yes(f) ? "ID approved." : "ID rejected.");
}
export async function reviewPhoto(f: FormData) {
  await run("photos", "review_photo", { p_photo: str(f, "id"), p_approve: yes(f) }, yes(f) ? "Photo approved." : "Photo rejected.");
}
export async function reviewText(f: FormData) {
  await run("text", "review_text", { p_kind: str(f, "kind"), p_id: str(f, "id"), p_approve: yes(f) }, yes(f) ? "Text approved." : "Text rejected.");
}
export async function reviewAgency(f: FormData) {
  await run("agencies", "review_agency", { p_agency: str(f, "id"), p_approve: yes(f) }, yes(f) ? "Agency approved." : "Agency rejected.");
}
export async function handleReport(f: FormData) {
  await run("reports", "handle_report", { p_report: str(f, "id"), p_actioned: str(f, "actioned") === "1" }, "Report closed.");
}
export async function setSuspended(f: FormData) {
  const suspend = str(f, "suspend") === "1";
  await run(str(f, "tab") || "reports", "set_suspended", { p_account: str(f, "account"), p_suspended: suspend }, suspend ? "Account suspended." : "Suspension lifted.");
}
