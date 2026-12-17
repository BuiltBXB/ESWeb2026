import "server-only";
import { redirect } from "next/navigation";
import { createClient, isConnected } from "./supabase/server";

export type Role = "client" | "companion" | "agency" | "admin";

export type Me = {
  id: string;
  email: string | null;
  role: Role;
  nickname: string;
  homeCity: "Brisbane" | "Gold Coast";
  idStatus: "pending" | "approved" | "rejected";
  isSuspended: boolean;
};

/** The signed-in person, or null. */
export async function getMe(): Promise<Me | null> {
  if (!isConnected) return null;
  const supabase = await createClient();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) return null;
  const { data } = await supabase
    .from("accounts")
    .select("role, nickname, home_city, id_status, is_suspended")
    .eq("id", user.id)
    .maybeSingle();
  if (!data) return null;
  return {
    id: user.id,
    email: user.email ?? null,
    role: data.role,
    nickname: data.nickname,
    homeCity: data.home_city,
    idStatus: data.id_status,
    isSuspended: data.is_suspended,
  };
}

/** Signed-in person with one of the given roles, or a redirect to sign in / their own area. */
export async function requireMe(roles: Role[], next: string): Promise<Me> {
  const me = await getMe();
  if (!me) redirect(`/sign-in?next=${encodeURIComponent(next)}`);
  if (!roles.includes(me.role)) redirect(homeFor(me.role));
  return me;
}

export function homeFor(role: Role) {
  return { client: "/requests", companion: "/dashboard", agency: "/my-agency", admin: "/admin" }[role];
}

/** Redirect back to a page with a message shown at the top of it. */
export function back(path: string, message: string, kind: "error" | "ok" = "error"): never {
  const sep = path.includes("?") ? "&" : "?";
  redirect(`${path}${sep}${kind}=${encodeURIComponent(message)}`);
}
