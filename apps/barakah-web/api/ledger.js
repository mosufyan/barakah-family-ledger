import { requireMember } from "../lib/auth.js";
import { rejectCrossOrigin } from "../lib/csrf.js";
import { failed } from "../lib/dataCrypto.js";
import { error, json, readJson, JSON_BODY_MAX_LEDGER_BYTES, rateLimited } from "../lib/http.js";
import {
  LEDGER_MAX_BYTES,
  keepHomes,
  ledgerPayloadBytes,
  prepareLedgerForCloud,
  sanitizeLedgerForCloud,
  tooManyLines,
} from "../lib/ledgerCloud.js";
import { readLedgerRow, writeLedger } from "../lib/ledgerStore.js";
import { alertLedgerChange } from "../lib/pushEvents.js";
import { takeToken } from "../lib/rateLimit.js";
import { applyCookies } from "../lib/responseHeaders.js";
import { wrapApi } from "../lib/apiRoute.js";
import { ratesMark } from "../lib/yearRates.js";

async function getHandler(request) {
  let rlCookie = "";
  try {
    const auth = await requireMember(request);
    if (auth.error) return error(auth.error.status, auth.error.message);

    // Cap authenticated scrapes / AI agents that hammer the full ledger JSON.
    const limit = await takeToken(request, {
      label: "ledger-get",
      max: 60,
      windowMs: 60 * 1000,
      extra: auth.member.id,
    });
    if (limit.setCookie) rlCookie = limit.setCookie;
    if (!limit.ok) {
      return applyCookies(
        rateLimited(limit.retryAfterSec),
        rlCookie
      );
    }

    const row = await readLedgerRow();
    const ledger = sanitizeLedgerForCloud(row.payload || {});
    return applyCookies(
      json({
        ok: true,
        ledger,
        rates: ratesMark(ledger),
        updatedAt: row.updated_at,
        updatedBy: row.updated_by,
        member: {
          id: auth.member.id,
          email: auth.member.email,
          name: auth.member.name,
          role: auth.member.role,
          canEdit: auth.member.role === "owner" || auth.member.role === "editor",
        },
      }),
      rlCookie
    );
  } catch (reason) {
    return applyCookies(failed(reason, "Could not load your family's books. Try again."), rlCookie);
  }
}

async function putHandler(request) {
  let rlCookie = "";
  try {
    const cross = rejectCrossOrigin(request);
    if (cross) return cross;
    const auth = await requireMember(request, { roles: ["owner", "editor"] });
    if (auth.error) return error(auth.error.status, auth.error.message);

    const limit = await takeToken(request, {
      label: "ledger-put",
      max: 60,
      windowMs: 60 * 1000,
      extra: auth.member.id,
    });
    if (limit.setCookie) rlCookie = limit.setCookie;
    if (!limit.ok) {
      return applyCookies(
        rateLimited(limit.retryAfterSec),
        rlCookie
      );
    }

    const body = await readJson(request, { maxBytes: JSON_BODY_MAX_LEDGER_BYTES });
    if (!body || typeof body.ledger !== "object" || body.ledger == null || Array.isArray(body.ledger)) {
      return applyCookies(error(400, "Something went wrong sending that. Try again."), rlCookie);
    }

    if (tooManyLines(body.ledger)) {
      return applyCookies(error(413, "One list has more lines than a year can hold. Export a backup and remove old lines first."), rlCookie);
    }

    const before = (await readLedgerRow()).payload;
    // Deleting a year, or starting over, clears it for the whole household: that is the Owner's to do.
    const gone = Object.keys(before?.years || {}).filter((id) => !body.ledger.years || !(id in body.ledger.years));
    if (gone.length && auth.member.role !== "owner") {
      return applyCookies(error(403, "Only the Owner can delete a year."), rlCookie);
    }
    const ledger = prepareLedgerForCloud(keepHomes(before, body.ledger));
    const bytes = ledgerPayloadBytes(ledger);
    if (bytes > LEDGER_MAX_BYTES) {
      return applyCookies(
        error(413, "Your family's books are too big to save. Delete some old years, or save a backup first."),
        rlCookie
      );
    }

    const expectedRaw = body.expectedUpdatedAt;
    const expectedUpdatedAt =
      expectedRaw == null || expectedRaw === ""
        ? null
        : String(expectedRaw);
    if (!expectedUpdatedAt) {
      return applyCookies(
        error(400, "Something went wrong saving that. Reload the page and try again."),
        rlCookie
      );
    }

    const conflict = async () => {
      const current = await readLedgerRow();
      return applyCookies(
        json(
          {
            ok: false,
            error: "Someone else just saved a change. Try again.",
            conflict: true,
            ledger: sanitizeLedgerForCloud(current.payload || {}),
            updatedAt: current.updated_at,
            updatedBy: current.updated_by,
          },
          409
        ),
        rlCookie
      );
    };

    if (expectedUpdatedAt && Number.isNaN(Date.parse(expectedUpdatedAt))) return conflict();

    const saved = await writeLedger({
      ledger,
      memberId: auth.member.id,
      baseUpdatedAt: expectedUpdatedAt,
    });
    if (!saved) return conflict();
    await alertLedgerChange({ member: auth.member, before, after: ledger });
    return applyCookies(json({ ok: true, updatedAt: saved.updatedAt }), rlCookie);
  } catch (reason) {
    return applyCookies(failed(reason, "Could not save that change. Try again."), rlCookie);
  }
}

export const GET = wrapApi(getHandler, { route: "/api/ledger" });
export const PUT = wrapApi(putHandler, { route: "/api/ledger" });
