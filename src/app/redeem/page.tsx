import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";
import { Aurora } from "@/components/brand/aurora";
import { BrandWordmark } from "@/components/brand/logo";
import { RedeemForm } from "@/components/billing/redeem-form";
import { getBillingState } from "@/lib/billing/store";
import { formatDate } from "@/lib/billing/status";
import { PLANS } from "@/lib/billing/plans";
import { getUser } from "@/lib/supabase/server";

export const metadata: Metadata = {
  title: "Tester access — TubePulse",
  description: "Unlock TubePulse with a tester code.",
};

/**
 * /redeem?code=AICREW — the one link a tester taps.
 *
 * Signed out: straight to sign-up, carrying this exact URL as `next`, so they
 * land back here with the code filled in (every sign-in path honours `next`).
 * Signed in: one button. Someone who already has access is told so instead of
 * being shown a form that would refuse them.
 */
export default async function RedeemPage({
  searchParams,
}: {
  searchParams: Promise<{ code?: string }>;
}) {
  const { code = "" } = await searchParams;
  const clean = code.trim().toUpperCase().replace(/[^A-Z0-9]/g, "").slice(0, 40);
  const here = `/redeem${clean ? `?code=${clean}` : ""}`;

  if (!(await getUser())) redirect(`/login?mode=signup&next=${encodeURIComponent(here)}`);

  const state = await getBillingState();

  return (
    <main className="relative isolate grid min-h-svh place-items-center overflow-hidden px-5 py-16">
      <Aurora className="opacity-60" />
      <div className="relative w-full max-w-md">
        <Link href="/projects" className="mb-8 inline-block" aria-label="TubePulse">
          <BrandWordmark className="max-h-9 w-auto" sizes="140px" priority />
        </Link>
        <div className="surface-glass rounded-3xl p-7 sm:p-8">
          {state.access || state.isPaid ? (
            <div className="flex flex-col gap-5">
              <h1 className="font-display text-4xl leading-tight">You already have {PLANS[state.planKey].name}.</h1>
              <p className="text-muted-foreground">
                {state.access
                  ? `Your tester access runs until ${formatDate(state.access.endsAt)}.`
                  : "You are on a paid plan, so a tester code would not add anything."}
              </p>
              <Link href="/projects" className="text-foreground underline underline-offset-4">
                Back to your projects
              </Link>
            </div>
          ) : (
            <RedeemForm initialCode={clean} />
          )}
        </div>
      </div>
    </main>
  );
}
