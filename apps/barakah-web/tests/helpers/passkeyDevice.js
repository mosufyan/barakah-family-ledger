/**
 * A made-up phone that keeps passkeys: it makes real key pairs and real signatures, as a device does,
 * so the server's checks run on real answers. Every part can be bent to try what must be refused.
 */
import { createHash, createSign, generateKeyPairSync, randomBytes } from "node:crypto";
import { isoCBOR } from "@simplewebauthn/server/helpers";

const sha256 = (value) => createHash("sha256").update(value).digest();
const b64 = (bytes) => Buffer.from(bytes).toString("base64url");
const FLAGS = { present: 1, verified: 4, canSync: 8, synced: 16, hasKey: 64 };

function clientData(type, challenge, origin, extra = {}) {
  return Buffer.from(JSON.stringify({ type, challenge, origin, crossOrigin: false, ...extra }));
}

function authData({ rpID, verified = true, present = true, counter, key = null }) {
  const flags = (present ? FLAGS.present : 0) | (verified ? FLAGS.verified : 0) | FLAGS.canSync | FLAGS.synced | (key ? FLAGS.hasKey : 0);
  const count = Buffer.alloc(4);
  count.writeUInt32BE(counter);
  return Buffer.concat([sha256(rpID), Buffer.from([flags]), count, ...(key ? [key] : [])]);
}

/** @returns a passkey for `options` (what the server asked), and the answer to send back */
export function makePasskey(options, { origin, rpID = options.rp.id, verified = true, counter = 0, id = randomBytes(20), challenge = options.challenge, type = "webauthn.create", ...extra } = {}) {
  const { publicKey, privateKey } = generateKeyPairSync("ec", { namedCurve: "P-256" });
  const { x, y } = publicKey.export({ format: "jwk" });
  const cose = isoCBOR.encode(new Map([[1, 2], [3, -7], [-1, 1], [-2, new Uint8Array(Buffer.from(x, "base64url"))], [-3, new Uint8Array(Buffer.from(y, "base64url"))]]));
  const size = Buffer.alloc(2);
  size.writeUInt16BE(id.length);
  const data = authData({ rpID, verified, counter, key: Buffer.concat([Buffer.alloc(16), size, id, Buffer.from(cose)]) });
  const attestation = isoCBOR.encode(new Map([["fmt", "none"], ["attStmt", new Map()], ["authData", new Uint8Array(data)]]));
  return {
    passkey: { id: b64(id), privateKey, userHandle: options.user.id, counter },
    answer: {
      id: b64(id), rawId: b64(id), type: "public-key", clientExtensionResults: {}, authenticatorAttachment: "platform",
      response: { clientDataJSON: b64(clientData(type, challenge, origin, extra.client)), attestationObject: b64(attestation), transports: ["internal", "hybrid", "made-up"] },
    },
  };
}

/** The answer a device gives when it signs in with one of its passkeys. */
export function usePasskey(passkey, options, { origin, rpID = options.rpId, verified = true, present = true, counter = passkey.counter, challenge = options.challenge, type = "webauthn.get", userHandle = passkey.userHandle, privateKey = passkey.privateKey, id = passkey.id, client } = {}) {
  const said = clientData(type, challenge, origin, client);
  const data = authData({ rpID, verified, present, counter });
  const signature = createSign("SHA256").update(Buffer.concat([data, sha256(said)])).sign(privateKey);
  return {
    id, rawId: id, type: "public-key", clientExtensionResults: {}, authenticatorAttachment: "platform",
    response: { clientDataJSON: b64(said), authenticatorData: b64(data), signature: b64(signature), ...(userHandle ? { userHandle } : {}) },
  };
}
