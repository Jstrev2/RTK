/**
 * The account database, loaded only once something asks for it (48 KB).
 * Components on public pages use this one, never "@/lib/supabase-client".
 */
export const lazySupabase = async () => (await import("@/lib/supabase-client")).getSupabaseClient();
