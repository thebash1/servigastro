import { createClient, type SupabaseClient } from "@supabase/supabase-js";
import { env, hasSupabaseConfig } from "@/core/config/env";
import { getSingleton } from "@/core/patterns/singleton";

/**
 * Returns the server-side Supabase admin client (service role when available)
 * via Singleton Pattern, or `null` cleanly when Supabase env vars are not set.
 */
export function getSupabaseAdminClient(): SupabaseClient | null {
  if (!hasSupabaseConfig()) {
    return null;
  }

  const key = env.supabaseServiceKey || env.supabaseAnonKey;
  if (!env.supabaseUrl || !key) {
    return null;
  }

  return getSingleton<SupabaseClient>("supabaseAdminClient", () =>
    createClient(env.supabaseUrl, key, {
      auth: {
        persistSession: false,
        autoRefreshToken: false,
      },
    })
  );
}

/**
 * Returns the public (anon key) Supabase client via Singleton Pattern,
 * or `null` cleanly when Supabase public env vars are not configured.
 */
export function getSupabasePublicClient(): SupabaseClient | null {
  if (!hasSupabaseConfig() || !env.supabaseAnonKey) {
    return null;
  }

  return getSingleton<SupabaseClient>("supabasePublicClient", () =>
    createClient(env.supabaseUrl, env.supabaseAnonKey, {
      auth: {
        persistSession: false,
      },
    })
  );
}
