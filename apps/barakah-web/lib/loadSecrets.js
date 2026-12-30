/**
 * On Cloud Run every secret arrives as one JSON object in BARAKAH_SECRETS (one Secret Manager
 * entry keeps the site inside the free allowance). This spreads it into process.env before any
 * other module reads its settings, then removes the bundle so nothing else can print it whole.
 * Load it first: `node --import ./lib/loadSecrets.js server.js`.
 */

const NAME = /^[A-Z][A-Z0-9_]{0,63}$/;

/**
 * @param {Record<string, string | undefined>} env
 * @returns {string[]} the names it set
 */
export function spreadSecrets(env) {
  const raw = env.BARAKAH_SECRETS;
  delete env.BARAKAH_SECRETS;
  if (!raw) return [];
  let bundle;
  try {
    bundle = JSON.parse(raw);
  } catch {
    throw new Error("BARAKAH_SECRETS is not valid JSON");
  }
  if (!bundle || typeof bundle !== "object" || Array.isArray(bundle)) {
    throw new Error("BARAKAH_SECRETS must be a JSON object");
  }
  const set = [];
  for (const [name, value] of Object.entries(bundle)) {
    if (!NAME.test(name) || typeof value !== "string" || value === "") continue;
    // A value set directly on the service wins over the bundle.
    if (env[name] !== undefined && env[name] !== "") continue;
    env[name] = value;
    set.push(name);
  }
  return set;
}

spreadSecrets(process.env);
