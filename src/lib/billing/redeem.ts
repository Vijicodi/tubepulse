"use server";

import { createServerClient, getUser } from "@/lib/supabase/server";

export type RedeemResult =
  | { ok: true; tier: string; endsAt: string }
  | { ok: false; reason: string }
  | null;

/**
 * Redeem a tester code for the signed-in user.
 *
 * All the rules (code exists and is on, not expired, under its cap, not used
 * by this person before) live in the database function, under one row lock,
 * so two people cannot both take the last spot. This action only relays.
 */
export async function redeemCode(_previous: RedeemResult, formData: FormData): Promise<RedeemResult> {
  const code = String(formData.get("code") ?? "").trim().toUpperCase();
  if (!/^[A-Z0-9]{3,40}$/.test(code)) {
    return { ok: false, reason: "Codes are letters and numbers only. Check it and try again." };
  }
  if (!(await getUser())) return { ok: false, reason: "Sign in first, then use the code." };

  const supabase = await createServerClient();
  const { data, error } = await supabase.rpc("redeem_access_code", { p_code: code });
  if (error || !data) {
    console.error("[redeem]", error);
    return { ok: false, reason: "Codes are not switched on yet. Try again in a little while." };
  }
  if (!data.ok || !data.tier || !data.ends_at) {
    return { ok: false, reason: data.reason ?? "That code did not work." };
  }

  // No revalidatePath here: it re-rendered /redeem itself, which then saw the
  // new access and replaced the "You're in" card (with its first steps) by
  // "You already have Studio". Every workspace page is dynamic, so the next
  // click reads the new plan anyway.
  return { ok: true, tier: data.tier, endsAt: data.ends_at };
}
