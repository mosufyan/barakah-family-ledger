/** Small helpers so counts and roles read the same everywhere. */

/** plural(1, "transaction") → "1 transaction"; plural(3, "transaction") → "3 transactions". */
export const plural = (n, one, many = `${one}s`) => `${Number(n).toLocaleString("en-US")} ${Number(n) === 1 ? one : many}`;

/** "owner" → "Owner", "editor" → "Editor", "viewer" → "Viewer". */
export const roleWord = (role) => {
  const r = String(role || "").trim().toLowerCase();
  return r ? r[0].toUpperCase() + r.slice(1) : "";
};

/** How an invite stands, in plain words. */
export const inviteStatusWord = (status) =>
  ({ pending: "Waiting", revoked: "Withdrawn", expired: "Expired", accepted: "Joined", used: "Joined" })[String(status || "").toLowerCase()] || roleWord(status);

/** The first letter in capitals: "expense added" → "Expense added". */
export const sentence = (words) => {
  const s = String(words || "");
  return s ? s[0].toUpperCase() + s.slice(1) : s;
};
