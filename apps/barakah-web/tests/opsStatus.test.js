import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import {
  HTTP_5XX_STREAK,
  DB_DOWN_STREAK,
  getOwnerOpsStatus,
  listOwnerSecurityEvents,
  noteDbDown,
  noteHttpFailure,
  noteUptimeProbe,
} from "../lib/opsStatus.js";
import { recordSecurityEvent } from "../lib/securityEvents.js";
import * as observability from "../lib/observability.js";


describe("ops status and streak alerts", () => {
  let alertSpy;

  beforeEach(() => {
    alertSpy = vi.spyOn(observability, "alertFailure").mockResolvedValue(undefined);
  });

  afterEach(() => {
    vi.restoreAllMocks();
  });

  it("pages only after a short 5xx streak", async () => {
    for (let i = 0; i < HTTP_5XX_STREAK - 1; i += 1) {
      await noteHttpFailure({ status: 500, path: "/api/ledger" });
    }
    expect(alertSpy).not.toHaveBeenCalled();

    await noteHttpFailure({ status: 500, path: "/api/ledger" });
    expect(alertSpy).toHaveBeenCalledTimes(1);
    expect(alertSpy.mock.calls[0][0].message).toMatch(/server keeps failing/i);
  });

  it("pages after repeated database-down responses", async () => {
    for (let i = 0; i < DB_DOWN_STREAK - 1; i += 1) {
      await noteDbDown();
    }
    expect(alertSpy).not.toHaveBeenCalled();

    await noteDbDown();
    expect(alertSpy).toHaveBeenCalledTimes(1);
    expect(alertSpy.mock.calls[0][0].message).toMatch(/database/i);
  });

  it("lists recent security events without subject hashes", async () => {
    await recordSecurityEvent({
      kind: "login_failed",
      subject: "hidden@example.test",
    });
    const events = await listOwnerSecurityEvents();
    expect(events.length).toBeGreaterThan(0);
    expect(events[0].kind).toBe("login_failed");
    expect(events[0].createdAt).toBeTruthy();
    expect(JSON.stringify(events)).not.toMatch(/subject/i);
    expect(JSON.stringify(events)).not.toMatch(/hidden@example\.test/);
  });

  it("returns owner status with probe marks and configured alert hooks", async () => {
    await noteUptimeProbe();
    const status = await getOwnerOpsStatus();
    expect(status.lastUptimeProbe).toBeTruthy();
    expect(typeof status.sentryConfigured).toBe("boolean");
    expect(typeof status.slackConfigured).toBe("boolean");
    expect(status).not.toHaveProperty("sentryDsn");
    expect(Array.isArray(status.securityEvents)).toBe(true);
  });

});
