import { createServerClient } from "@supabase/ssr";
import { createClient as createPlainClient } from "@supabase/supabase-js";
import { cookies } from "next/headers";

export const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL ?? "";
export const supabaseAnonKey = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY ?? "";

/** True once the Supabase environment variables are set. Until then the site shows sample data. */
export const isConnected = Boolean(supabaseUrl && supabaseAnonKey);

/** Client that acts as the signed-in visitor (or anonymous). All privacy rules apply. */
export async function createClient() {
  const cookieStore = await cookies();
  return createServerClient(supabaseUrl, supabaseAnonKey, {
    cookies: {
      getAll: () => cookieStore.getAll(),
      setAll: (list) => {
        try {
          list.forEach(({ name, value, options }) => cookieStore.set(name, value, options));
        } catch {
          // Called from a server component: the middleware refreshes the session instead.
        }
      },
    },
  });
}

/**
 * Server-only client used for one job: signing short-lived links to photos that the
 * visitor's own query has already shown to be approved. Never sent to the browser.
 */
export function createSigningClient() {
  const key = process.env.SUPABASE_SERVICE_ROLE_KEY;
  if (!supabaseUrl || !key) return null;
  return createPlainClient(supabaseUrl, key, { auth: { persistSession: false } });
}
