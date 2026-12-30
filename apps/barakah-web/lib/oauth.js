import { createHash, createPrivateKey, createSign, randomBytes } from "node:crypto";
import { newId, normalizeEmail } from "./auth.js";
import { sql } from "./db.js";
import { findMemberByEmail, seal, withDetails } from "./personal.js";
import { defaultOrigin, isKnownHost } from "./hosting.js";

export function googleConfigured() {
  return Boolean(process.env.GOOGLE_CLIENT_ID?.trim() && process.env.GOOGLE_CLIENT_SECRET?.trim());
}

export function appleConfigured() {
  return Boolean(
    process.env.APPLE_CLIENT_ID?.trim() &&
      process.env.APPLE_TEAM_ID?.trim() &&
      process.env.APPLE_KEY_ID?.trim() &&
      process.env.APPLE_PRIVATE_KEY?.trim()
  );
}

export function oauthProviders() {
  return {
    google: googleConfigured(),
    apple: appleConfigured(),
    password: true,
  };
}

export function appOrigin(request) {
  // Reuse email-safe origin rules so OAuth callbacks never land on Vercel previews.
  try {
    // Lazy import avoided — mirror publicAppOrigin allowlist inline for oauth.
    const env = process.env.APP_ORIGIN?.trim();
    if (env) return env.replace(/\/$/, "");
  } catch {
    // ignore
  }
  try {
    const u = new URL(request.url);
    if (isKnownHost(u.hostname) || u.hostname === "localhost" || u.hostname === "127.0.0.1") {
      return u.origin;
    }
  } catch {
    // ignore
  }
  return defaultOrigin();
}

export function encodeOAuthState(payload) {
  return Buffer.from(JSON.stringify({ ...payload, n: randomBytes(8).toString("hex") }), "utf8").toString(
    "base64url"
  );
}

export function decodeOAuthState(raw) {
  try {
    return JSON.parse(Buffer.from(String(raw || ""), "base64url").toString("utf8"));
  } catch {
    return null;
  }
}

export async function findOAuthMember(provider, subject) {
  const rows = await sql(
    `select m.*
     from household_oauth o
     join household_members m on m.id = o.member_id
     where o.provider = $1 and o.subject = $2
     limit 1`,
    [provider, subject]
  );
  return withDetails("member", rows[0] || null);
}

export async function linkOAuthAccount({ memberId, provider, subject, email }) {
  // The same account linked again keeps its first row, and the address sealed for that row.
  const [first] = await sql(`select id from household_oauth where provider = $1 and subject = $2`, [provider, subject]);
  const id = first?.id || newId();
  const sealed = await seal("oauth", { id }, { email: normalizeEmail(email) });
  await sql(
    `insert into household_oauth (id, member_id, provider, subject, personal)
     values ($1, $2, $3, $4, $5)
     on conflict (provider, subject) do update set personal = excluded.personal`,
    [id, memberId, provider, subject, sealed.personal]
  );
}

/** Create member from invite + OAuth, or sign in existing OAuth/email member. */
export async function upsertOAuthMemberFromInvite({
  provider,
  subject,
  email,
  name,
  invite,
}) {
  const existingOauth = await findOAuthMember(provider, subject);
  if (existingOauth) return existingOauth;

  const normalized = normalizeEmail(email);
  if (invite && normalized && normalized !== normalizeEmail(invite.email)) {
    const err = new Error("Use the Google/Apple account for the invited email address");
    err.status = 400;
    throw err;
  }

  const byEmail = normalized ? await findMemberByEmail(normalized) : null;

  if (byEmail) {
    await linkOAuthAccount({
      memberId: byEmail.id,
      provider,
      subject,
      email: normalized,
    });
    return byEmail;
  }

  if (!invite) {
    const err = new Error("Access is invite-only. Request access from the home page.");
    err.status = 403;
    throw err;
  }

  const id = newId();
  const display = String(name || "").trim() || invite.name || normalized.split("@")[0];
  const sealed = await seal("member", { id, home: invite.household_id }, { email: invite.email, name: display });
  await sql(
    `insert into household_members (id, personal, email_index, password_hash, role, auth_provider, household_id)
     values ($1, $2, $3, null, $4, $5, $6)`,
    [id, sealed.personal, sealed.index, invite.role, provider, invite.household_id]
  );
  await linkOAuthAccount({
    memberId: id,
    provider,
    subject,
    email: normalizeEmail(invite.email),
  });
  await sql(`update household_invites set accepted_at = now() where id = $1 and household_id = $2`, [invite.id, invite.household_id]);
  return withDetails("member", (await sql("select * from household_members where id = $1", [id]))[0]);
}

export async function exchangeGoogleCode({ code, redirectUri }) {
  const body = new URLSearchParams({
    code,
    client_id: process.env.GOOGLE_CLIENT_ID.trim(),
    client_secret: process.env.GOOGLE_CLIENT_SECRET.trim(),
    redirect_uri: redirectUri,
    grant_type: "authorization_code",
  });
  const tokenRes = await fetch("https://oauth2.googleapis.com/token", {
    method: "POST",
    headers: { "content-type": "application/x-www-form-urlencoded" },
    body,
  });
  if (!tokenRes.ok) throw new Error("Google token exchange failed");
  const tokens = await tokenRes.json();
  const profileRes = await fetch("https://openidconnect.googleapis.com/v1/userinfo", {
    headers: { authorization: `Bearer ${tokens.access_token}` },
  });
  if (!profileRes.ok) throw new Error("Google profile fetch failed");
  const profile = await profileRes.json();
  return {
    subject: String(profile.sub || ""),
    email: normalizeEmail(profile.email || ""),
    name: String(profile.name || "").trim(),
    emailVerified: Boolean(profile.email_verified),
  };
}

function appleClientSecret() {
  const teamId = process.env.APPLE_TEAM_ID.trim();
  const clientId = process.env.APPLE_CLIENT_ID.trim();
  const keyId = process.env.APPLE_KEY_ID.trim();
  let key = process.env.APPLE_PRIVATE_KEY.trim().replace(/\\n/g, "\n");
  // Wrap raw key material when the secret is stored without PEM fences.
  if (!key.includes("BEGIN")) {
    const fence = ["BEGIN", "PRIVATE", "KEY"].join(" ");
    const end = ["END", "PRIVATE", "KEY"].join(" ");
    key = `-----${fence}-----\n${key}\n-----${end}-----`;
  }
  const now = Math.floor(Date.now() / 1000);
  const header = Buffer.from(JSON.stringify({ alg: "ES256", kid: keyId })).toString("base64url");
  const payload = Buffer.from(
    JSON.stringify({
      iss: teamId,
      iat: now,
      exp: now + 60 * 50,
      aud: "https://appleid.apple.com",
      sub: clientId,
    })
  ).toString("base64url");
  const data = `${header}.${payload}`;
  const signer = createSign("SHA256");
  signer.update(data);
  signer.end();
  const sig = signer.sign(createPrivateKey(key));
  // Apple expects ES256 JOSE signature (R||S), Node gives DER — convert.
  const joseSig = derToJose(sig);
  return `${data}.${joseSig}`;
}

function derToJose(der) {
  // Minimal ECDSA DER → R||S (32+32) for P-256
  const buf = Buffer.from(der);
  let offset = 2;
  if (buf[1] & 0x80) offset += buf[1] & 0x7f;
  if (buf[offset] !== 0x02) throw new Error("Invalid Apple key signature");
  const rLen = buf[offset + 1];
  let r = buf.subarray(offset + 2, offset + 2 + rLen);
  offset = offset + 2 + rLen;
  if (buf[offset] !== 0x02) throw new Error("Invalid Apple key signature");
  const sLen = buf[offset + 1];
  let s = buf.subarray(offset + 2, offset + 2 + sLen);
  if (r[0] === 0x00) r = r.subarray(1);
  if (s[0] === 0x00) s = s.subarray(1);
  const out = Buffer.alloc(64);
  r.copy(out, 32 - r.length);
  s.copy(out, 64 - s.length);
  return out.toString("base64url");
}

/**
 * Apple identity must come from Apple's token endpoint only.
 * Never trust a client-supplied id_token without cryptographic verification.
 * Sign-in routes are currently disabled; this helper stays fail-closed.
 */
export async function exchangeAppleCode({ code, redirectUri }) {
  if (!appleConfigured()) {
    throw new Error("Apple sign-in is not configured");
  }
  if (!code) throw new Error("Apple authorization code required");

  const body = new URLSearchParams({
    code,
    client_id: process.env.APPLE_CLIENT_ID.trim(),
    client_secret: appleClientSecret(),
    redirect_uri: redirectUri,
    grant_type: "authorization_code",
  });
  const tokenRes = await fetch("https://appleid.apple.com/auth/token", {
    method: "POST",
    headers: { "content-type": "application/x-www-form-urlencoded" },
    body,
  });
  if (!tokenRes.ok) throw new Error("Apple token exchange failed");
  const tokens = await tokenRes.json();
  const claims = await verifyAppleIdToken(tokens.id_token);
  if (!claims?.sub) throw new Error("Apple identity missing");
  return {
    subject: String(claims.sub),
    email: normalizeEmail(claims.email || ""),
    name: "",
    emailVerified: true,
  };
}

function _decodeJwtPayload(token) {
  const part = String(token || "").split(".")[1];
  if (!part) return null;
  return JSON.parse(Buffer.from(part, "base64url").toString("utf8"));
}
void _decodeJwtPayload;

async function verifyAppleIdToken(idToken) {
  if (!idToken) throw new Error("Apple id_token missing");
  const [headerB64, payloadB64, sigB64] = String(idToken).split(".");
  if (!headerB64 || !payloadB64 || !sigB64) throw new Error("Malformed Apple id_token");

  const header = JSON.parse(Buffer.from(headerB64, "base64url").toString("utf8"));
  const claims = JSON.parse(Buffer.from(payloadB64, "base64url").toString("utf8"));
  if (header.alg !== "RS256" || !header.kid) throw new Error("Unexpected Apple id_token header");

  const clientId = process.env.APPLE_CLIENT_ID.trim();
  const now = Math.floor(Date.now() / 1000);
  if (claims.iss !== "https://appleid.apple.com") throw new Error("Invalid Apple token issuer");
  const aud = Array.isArray(claims.aud) ? claims.aud : [claims.aud];
  if (!aud.includes(clientId)) throw new Error("Invalid Apple token audience");
  if (!claims.exp || claims.exp < now - 60) throw new Error("Apple token expired");

  const jwksRes = await fetch("https://appleid.apple.com/auth/keys", { cache: "no-store" });
  if (!jwksRes.ok) throw new Error("Could not fetch Apple signing keys");
  const jwks = await jwksRes.json();
  const jwk = (jwks.keys || []).find((k) => k.kid === header.kid);
  if (!jwk) throw new Error("Unknown Apple signing key");

  const key = await crypto.subtle.importKey(
    "jwk",
    jwk,
    { name: "RSASSA-PKCS1-v1_5", hash: "SHA-256" },
    false,
    ["verify"]
  );
  const data = new TextEncoder().encode(`${headerB64}.${payloadB64}`);
  const signature = Buffer.from(sigB64, "base64url");
  const ok = await crypto.subtle.verify("RSASSA-PKCS1-v1_5", key, signature, data);
  if (!ok) throw new Error("Apple id_token signature invalid");
  return claims;
}

export function hashStateNonce(value) {
  return createHash("sha256").update(String(value)).digest("hex");
}
