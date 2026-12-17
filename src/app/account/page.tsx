import { redirect } from "next/navigation";
import { getMe, homeFor } from "@/lib/auth";

export default async function Account() {
  const me = await getMe();
  redirect(me ? homeFor(me.role) : "/sign-in");
}
