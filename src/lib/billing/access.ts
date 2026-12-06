import { PLANS, toPaidPlanKey, type PaidPlanKey } from "./plans";
import { formatDate, type BillingState } from "./status";

/**
 * Tester access: a paid tier for a fixed number of days, from a code, with no
 * payment (migration 0020). Pure — tested in tests/access-grant.test.ts.
 *
 * Laid OVER the billing state rather than written into `subscriptions`: there
 * is no mandate, nothing renews and nothing can be cancelled, and every
 * subscription path (cancel, switch, reconcile, webhook) assumes those exist.
 * Quota, feature gates and the sidebar read `planKey` and need nothing else.
 */
export interface GrantLike {
  tier: string;
  starts_at: string;
  ends_at: string;
}

export function grantIsLive(grant: GrantLike | null | undefined, now: Date = new Date()): boolean {
  return !!grant && toPaidPlanKey(grant.tier) !== null && new Date(grant.ends_at).getTime() > now.getTime();
}

/** The live grant with the most time left, if any. */
export function liveGrant<T extends GrantLike>(grants: T[], now: Date = new Date()): T | null {
  return (
    grants
      .filter((grant) => grantIsLive(grant, now))
      .sort((a, b) => new Date(b.ends_at).getTime() - new Date(a.ends_at).getTime())[0] ?? null
  );
}

/**
 * The billing state with tester access applied. A paying subscriber keeps
 * their own state: their plan is the one that renews and can be cancelled, so
 * it is the one worth showing.
 */
export function applyAccessGrant(
  state: BillingState,
  grant: GrantLike | null | undefined,
  now: Date = new Date(),
): BillingState {
  if (!grant || !grantIsLive(grant, now) || state.isPaid) return state;
  const tier = toPaidPlanKey(grant.tier) as PaidPlanKey;

  return {
    ...state,
    planKey: tier,
    isPaid: true,
    ownedTier: tier,
    currentPeriodEnd: grant.ends_at,
    cancelAtPeriodEnd: true,
    canSubscribe: false,
    canCancel: false,
    headline: `Tester access: ${PLANS[tier].name} until ${formatDate(grant.ends_at)}, free. Nothing to pay and nothing renews.`,
    access: { tier, startsAt: grant.starts_at, endsAt: grant.ends_at },
  };
}
