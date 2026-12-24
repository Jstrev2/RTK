"use client";

import { lazySupabase } from "@/lib/lazy-supabase";

/**
 * A signed-in runner's saved things, one row each in saved_items:
 * "shoe" (item_id = shoe id), "mix" (item_id = digest of the mix link,
 * metadata = the mix) and "race-plan" (item_id = the plan's link).
 * Row-level security keeps every row to its owner.
 */
export type SavedRow = {
  item_id: string;
  label: string | null;
  metadata: Record<string, unknown> | null;
  created_at: string;
};

/**
 * Row-level security answers a request without a valid sign-in with "no rows",
 * not with an error, so an expired sign-in looks like an empty account or a
 * finished removal. Only believe an answer while this person is signed in.
 */
const signedInAs = async (supabase: NonNullable<Awaited<ReturnType<typeof lazySupabase>>>, userId: string) =>
  (await supabase.auth.getSession()).data.session?.user.id === userId;

/** Newest first, or null when the account can't be reached. */
export async function listSaved(userId: string, type: string): Promise<SavedRow[] | null> {
  const supabase = await lazySupabase();
  if (!supabase) return null;
  const { data, error } = await supabase
    .from("saved_items")
    .select("item_id,label,metadata,created_at")
    .eq("user_id", userId)
    .eq("item_type", type)
    .order("created_at", { ascending: false });
  return error || !(await signedInAs(supabase, userId)) ? null : ((data ?? []) as SavedRow[]);
}

/** Adds the item, or renames it if it's already saved. */
export async function putSaved(
  userId: string,
  type: string,
  itemId: string,
  label: string,
  metadata?: Record<string, unknown>
): Promise<boolean> {
  const supabase = await lazySupabase();
  if (!supabase) return false;
  const { error } = await supabase
    .from("saved_items")
    .upsert(
      { user_id: userId, item_type: type, item_id: itemId, label, metadata: metadata ?? null },
      { onConflict: "user_id,item_type,item_id" }
    );
  return !error;
}

/** Removes the item. False when the account didn't take the removal. */
export async function dropSaved(userId: string, type: string, itemId: string): Promise<boolean> {
  const supabase = await lazySupabase();
  if (!supabase || !(await signedInAs(supabase, userId))) return false;
  const { error } = await supabase
    .from("saved_items")
    .delete()
    .eq("user_id", userId)
    .eq("item_type", type)
    .eq("item_id", itemId);
  return !error;
}

/** A short, stable id for a long link (mix links can run to thousands of characters). */
export async function linkId(link: string): Promise<string> {
  const bytes = new Uint8Array(await crypto.subtle.digest("SHA-256", new TextEncoder().encode(link)));
  return Array.from(bytes.slice(0, 16), (b) => b.toString(16).padStart(2, "0")).join("");
}
