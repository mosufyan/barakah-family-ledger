/**
 * What the iPhone app asks of /passkey-app.html, and what goes back.
 *
 * The app keeps the server's one-time token and puts only the question after the # of the address, which
 * browsers do not send to any server. The page hands the device's signed answer back to the app. The server
 * takes an answer only together with its token, once, within five minutes, so another app that catches an
 * answer meant for Barakah can do nothing with it.
 *
 * Anyone can open this page with a question of their own, so:
 * - It never signs the question itself, only `onAppPage(question)`. That fits no ordinary question of the
 *   website, and the server makes questions for the app only on a phone the app has signed in on before.
 * - It makes a passkey only for a request the server itself wrote, marked so nobody else can write one.
 *   Otherwise a link could replace somebody's passkey with a useless one (lib/passkeys.js).
 */
export const APP_ANSWER = "familyledger://passkey#";

const CODE = /^[A-Za-z0-9_-]{1,1400}$/;
const isCode = (value) => typeof value === "string" && CODE.test(value);

const MARK = /^[a-f0-9]{64}$/;

const bytesOf = (text) => Uint8Array.from(atob(text.replaceAll("-", "+").replaceAll("_", "/")), (c) => c.charCodeAt(0));
export const packed = (value) => btoa(Array.from(new TextEncoder().encode(JSON.stringify(value)), (b) => String.fromCharCode(b)).join("")).replaceAll("+", "-").replaceAll("/", "_").replaceAll("=", "");

function unpacked(text) {
  try {
    const value = JSON.parse(new TextDecoder("utf-8", { fatal: true }).decode(bytesOf(text)));
    return value && typeof value === "object" ? value : null;
  } catch {
    return null;
  }
}

/**
 * Reads the question. Only the parts that change are taken from it: the site is always this one, and the
 * check of the person is always asked for, whatever the address says.
 * @returns {{ adding: boolean, account: string, options: object, written?: { asked: string, mark: string } } | null}
 *   `written` must be checked with the server before anything is asked of the person
 */
export function readRequest(hash, site) {
  const sent = unpacked(String(hash || "").replace(/^#/, ""));
  const adding = sent?.do === "add";
  if (adding && (typeof sent.mark !== "string" || !MARK.test(sent.mark))) return null;
  const asked = adding ? unpacked(sent.asked) : sent;
  if (!asked || !isCode(asked.challenge)) return null;
  const timeout = 5 * 60 * 1000;
  if (sent.do === "sign-in") return { adding: false, account: "", options: { challenge: asked.challenge, rpId: site, allowCredentials: [], userVerification: "required", timeout } };
  if (!adding || !isCode(asked.person) || typeof asked.name !== "string" || !asked.name || asked.name.length > 320) return null;
  const known = Array.isArray(asked.known) ? asked.known.filter(isCode).slice(0, 20) : [];
  return {
    adding: true,
    account: asked.name,
    written: { asked: sent.asked, mark: sent.mark },
    options: {
      challenge: asked.challenge,
      rp: { id: site, name: "Barakah" },
      user: { id: asked.person, name: asked.name, displayName: asked.name },
      pubKeyCredParams: [-7, -257, -8].map((alg) => ({ type: "public-key", alg })),
      excludeCredentials: known.map((id) => ({ id, type: "public-key" })),
      authenticatorSelection: { residentKey: "required", requireResidentKey: true, userVerification: "required" },
      attestation: "none",
      timeout,
    },
  };
}

/** What is signed in place of the question. lib/passkeys.js works out the same. */
export async function onAppPage(challenge) {
  const hash = new Uint8Array(await crypto.subtle.digest("SHA-256", new TextEncoder().encode(`barakah-app-passkey:${challenge}`)));
  return btoa(String.fromCharCode(...hash)).replaceAll("+", "-").replaceAll("/", "_").replaceAll("=", "");
}

/** The address that takes the answer to the app: only what the server reads, to keep it short. */
export function answerAddress({ id, rawId, type, response, clientExtensionResults }) {
  const parts = {};
  for (const part of ["clientDataJSON", "attestationObject", "transports", "authenticatorData", "signature", "userHandle"]) {
    // When adding, the attestation already holds the authenticator's data.
    if (response[part] !== undefined && !(part === "authenticatorData" && response.attestationObject)) parts[part] = response[part];
  }
  const rk = clientExtensionResults?.credProps?.rk;
  return APP_ANSWER + packed({ id, rawId, type, response: parts, clientExtensionResults: rk === undefined ? {} : { credProps: { rk } } });
}
