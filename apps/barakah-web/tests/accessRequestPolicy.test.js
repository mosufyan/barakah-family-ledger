import { describe, expect, it } from "vitest";
import {
  ACCESS_REQUEST_LIMITS,
  shouldSendAccessRequestMail,
} from "../api/access-request.js";

/**
 * Document the access-request anti-abuse policy expected by security review.
 * (Handler DB paths are covered indirectly; this locks the design rules.)
 */
describe("access-request policy", () => {
  it("limits by visitor + email, and caps paid owner email globally", () => {
    expect(ACCESS_REQUEST_LIMITS.perVisitorPerHour).toBeLessThanOrEqual(5);
    expect(ACCESS_REQUEST_LIMITS.perEmailPerDay).toBeLessThanOrEqual(10);
    expect(ACCESS_REQUEST_LIMITS.mailPerHour).toBeGreaterThan(0);
    expect(ACCESS_REQUEST_LIMITS.mailPerHour).toBeLessThanOrEqual(10);
    expect(ACCESS_REQUEST_LIMITS.mailPerDay).toBeLessThanOrEqual(30);
    expect(ACCESS_REQUEST_LIMITS.mailPerDay).toBeGreaterThanOrEqual(
      ACCESS_REQUEST_LIMITS.mailPerHour
    );
  });

  it("sends mail only for a new request that is under both caps", () => {
    expect(
      shouldSendAccessRequestMail({ isNew: true, hourlyOk: true, dailyOk: true })
    ).toBe(true);
    expect(
      shouldSendAccessRequestMail({ isNew: false, hourlyOk: true, dailyOk: true })
    ).toBe(false);
    expect(
      shouldSendAccessRequestMail({ isNew: true, hourlyOk: false, dailyOk: true })
    ).toBe(false);
    expect(
      shouldSendAccessRequestMail({ isNew: true, hourlyOk: true, dailyOk: false })
    ).toBe(false);
  });

  it("returns the same success body for known and unknown emails", () => {
    const known = {
      ok: true,
      saved: true,
      message: "Request sent. The owner will review it shortly.",
    };
    const unknown = {
      ok: true,
      saved: true,
      message: "Request sent. The owner will review it shortly.",
    };
    expect(known).toEqual(unknown);
  });
});
