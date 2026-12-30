import { BlockList, isIP } from "node:net";

/**
 * Cloudflare's own addresses, from https://www.cloudflare.com/ips (checked December 2026). They
 * change very rarely. A new one missing here only means its visitors are counted together again.
 */
const RANGES = [
  "173.245.48.0/20", "103.21.244.0/22", "103.22.200.0/22", "103.31.4.0/22", "141.101.64.0/18",
  "108.162.192.0/18", "190.93.240.0/20", "188.114.96.0/20", "197.234.240.0/22", "198.41.128.0/17",
  "162.158.0.0/15", "104.16.0.0/13", "104.24.0.0/14", "172.64.0.0/13", "131.0.72.0/22",
  "2400:cb00::/32", "2606:4700::/32", "2803:f800::/32", "2405:b500::/32", "2405:8100::/32",
  "2a06:98c0::/29", "2c0f:f248::/32",
];
const family = (ip) => (isIP(ip) === 6 ? "ipv6" : "ipv4");
const cloudflare = new BlockList();
for (const range of RANGES) {
  const [ip, bits] = range.split("/");
  cloudflare.addSubnet(ip, Number(bits), family(ip));
}

/**
 * The person behind a request that Cloudflare passed on. `CF-Connecting-IP` is believed only when
 * the request really came from Cloudflare: anyone can send that header straight to Cloud Run.
 * @param {string} sender the address Google saw, which the caller cannot choose
 * @param {Request} request
 */
export function behindCloudflare(sender, request) {
  if (!isIP(sender) || !cloudflare.check(sender, family(sender))) return sender;
  const visitor = String(request.headers.get("cf-connecting-ip") || "").trim();
  return isIP(visitor) ? visitor : sender;
}
