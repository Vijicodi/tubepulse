import { describe, expect, it } from "vitest";
import { applyAccessGrant, grantIsLive, liveGrant } from "@/lib/billing/access";
import { FREE_STATE, type BillingState } from "@/lib/billing/status";

const NOW = new Date("2026-12-10T00:00:00.000Z");
const day = 24 * 60 * 60 * 1000;
const grant = (over: Partial<{ tier: string; starts_at: string; ends_at: string }> = {}) => ({
  tier: "studio",
  starts_at: new Date(NOW.getTime() - 2 * day).toISOString(),
  ends_at: new Date(NOW.getTime() + 12 * day).toISOString(),
  ...over,
});
const paying: BillingState = { ...FREE_STATE, planKey: "creator", isPaid: true, ownedTier: "creator", subscribedTier: "creator" };

describe("grantIsLive", () => {
  it("is live until it ends", () => {
    expect(grantIsLive(grant(), NOW)).toBe(true);
    expect(grantIsLive(grant({ ends_at: new Date(NOW.getTime() - 1).toISOString() }), NOW)).toBe(false);
  });
  it("refuses a tier that does not exist rather than granting something", () => {
    expect(grantIsLive(grant({ tier: "free" }), NOW)).toBe(false);
    expect(grantIsLive(grant({ tier: "platinum" }), NOW)).toBe(false);
  });
});

describe("liveGrant", () => {
  it("picks the live grant with the most time left", () => {
    const short = grant({ ends_at: new Date(NOW.getTime() + 3 * day).toISOString() });
    const long = grant();
    const ended = grant({ ends_at: new Date(NOW.getTime() - day).toISOString() });
    expect(liveGrant([short, ended, long], NOW)).toBe(long);
    expect(liveGrant([ended], NOW)).toBeNull();
  });
});

describe("applyAccessGrant", () => {
  it("makes a free account Studio with nothing to pay, cancel or switch", () => {
    const state = applyAccessGrant(FREE_STATE, grant(), NOW);
    expect(state.planKey).toBe("studio");
    expect(state.isPaid).toBe(true);
    expect(state.canCancel).toBe(false);
    expect(state.canSubscribe).toBe(false);
    expect(state.cancelAtPeriodEnd).toBe(true);
    expect(state.access).toEqual({ tier: "studio", startsAt: grant().starts_at, endsAt: grant().ends_at });
    expect(state.headline).toMatch(/Tester access: Studio until/);
  });
  it("drops back to free the moment it ends", () => {
    const ended = grant({ ends_at: new Date(NOW.getTime() - 1).toISOString() });
    expect(applyAccessGrant(FREE_STATE, ended, NOW)).toBe(FREE_STATE);
  });
  it("never overrides someone who is paying", () => {
    expect(applyAccessGrant(paying, grant(), NOW)).toBe(paying);
  });
});
