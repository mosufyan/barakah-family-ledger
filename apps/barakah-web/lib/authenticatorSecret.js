/**
 * Authenticator secrets as they are stored. Each is encrypted with TOTP_ENCRYPTION_KEY
 * (lib/totpCrypto.js), and that text can be sealed once more as every other record is, with a
 * post-quantum key and for one person only: a secret copied to someone else's row does not open.
 *
 * The second lock is added only once it is switched on (lib/sealing.js), and to a secret from
 * before only when a right code has just been given, so nobody is locked out by it.
 */
import { openText } from "./dataCrypto.js";
import { insideHousehold, sql } from "./db.js";
import { placeFor } from "./households.js";
import { isSealedText, sealsRest } from "./sealing.js";
import { decryptTotpSecret, encryptTotpSecret, isEncryptedTotpSecret } from "./totpCrypto.js";
import { recoveryKey, sealedAppText } from "./vault.js";
import { sealText } from "./dataCrypto.js";

export const CONSOLE_PLACE = "totp:console";
export const memberPlace = (member) => placeFor(member.household_id, `totp:${member.id}`);

const looksSealed = (stored) => String(stored || "").startsWith("pq1:");
/** The stored text without the second lock: what TOTP_ENCRYPTION_KEY opens. Throws when it is another person's. */
export const innerSecret = (place, stored) => (looksSealed(stored) ? String(openText(place, stored)) : String(stored || ""));
/** The secret itself. */
export const readSecret = (place, stored) => decryptTotpSecret(innerSecret(place, stored));

const lock = async (place, inner, home) =>
  home ? sealText(place, inner, await recoveryKey(home)) : sealedAppText(place, inner);

/** What to store for a new secret. `home` is the member's household; the console has none. */
export async function secretToStore(place, secret, home = null) {
  const inner = encryptTotpSecret(secret);
  return (await sealsRest()) ? lock(place, inner, home) : inner;
}

/** Adds the second lock to one stored secret. Whatever goes wrong, the old one stays as it was. */
async function reseal({ place, stored, home, save }) {
  try {
    if (!stored || isSealedText(stored) || !(await sealsRest())) return false;
    const secret = readSecret(place, stored);
    const inner = isEncryptedTotpSecret(stored) ? stored : encryptTotpSecret(secret);
    const next = await lock(place, inner, home);
    if (!secret || readSecret(place, next) !== secret) return false;
    // Only over the text that was read: a new authenticator set up meanwhile is never overwritten.
    return (await save(next)).length > 0;
  } catch {
    return false;
  }
}

/** After a right code from this member's authenticator. */
export const resealMember = (member) => reseal({
  place: memberPlace(member), stored: member.totp_secret, home: member.household_id,
  save: (next) => insideHousehold(member.household_id, () => sql(
    `update household_members set totp_secret = $1, updated_at = now() where id = $2 and household_id = $3 and totp_secret = $4 returning id`,
    [next, member.id, member.household_id, member.totp_secret]
  )),
});

/** After a right code for the console. @param {"totp_secret" | "console_totp_secret"} column */
export const resealConsole = (row, column) => reseal({
  place: CONSOLE_PLACE, stored: row[column], home: null,
  save: (next) => sql(`update app_owners set ${column === "console_totp_secret" ? column : "totp_secret"} = $1 where id = 1 and ${column === "console_totp_secret" ? column : "totp_secret"} = $2 returning id`, [next, row[column]]),
});
