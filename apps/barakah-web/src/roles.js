/**
 * What each person in a household can do, in one place. The server holds to these rules, and the invite, its email,
 * the join page, People, the guides and the iPhone app all say them from here.
 */

/** @typedef {"owner" | "editor" | "contributor" | "viewer"} Role */

export const ROLES = {
  owner: {
    name: "Household owner", a: "the Household owner", icon: "👑", symbol: "crown.fill", color: "#A97418",
    short: "Runs the household",
    about: "Does everything in Family and Zakat, and alone looks after people, roles, exchange rates and deleting a year.",
  },
  editor: {
    name: "Editor", a: "an Editor", icon: "✏️", symbol: "pencil", color: "#4A7FB5",
    short: "Helps run the family's money",
    about: "Keeps their own Daily, which counts in Family, and can change Zakat, categories and the investments added by hand.",
  },
  contributor: {
    name: "Contributor", a: "a Contributor", icon: "🤝", symbol: "person.fill.checkmark", color: "#7A5BB5",
    short: "Their money is part of the family's",
    about: "Keeps their own Daily, which counts in Family. Can look at Family and Zakat, but not change them.",
  },
  viewer: {
    name: "Viewer", a: "a Viewer", icon: "👀", symbol: "eye.fill", color: "#2F8F83",
    short: "Only needs to see the numbers",
    about: "Can look at Family and Zakat. Their own Daily is only for them and is not counted in Family.",
  },
};
export const ROLE_IDS = /** @type {Role[]} */ (Object.keys(ROLES));
/** The roles an owner can give, in the order they are offered. The first is the one already chosen. */
export const GIVEN_ROLES = /** @type {Role[]} */ (["contributor", "editor", "viewer"]);

export const isRole = (role) => Object.hasOwn(ROLES, String(role));
/** The role someone asked to give, or null when it is not one that can be given. */
export const givenRole = (role) => (GIVEN_ROLES.includes(role) ? role : null);

/** May change Zakat, categories and the investments added by hand. */
export const editsFamily = (role) => role === "owner" || role === "editor";
/** Their Daily counts in Family. */
export const feedsFamily = (role) => editsFamily(role) || role === "contributor";
/** May be let into somebody's Daily to change it, when that person chooses so. A Viewer only ever looks. */
export const mayEditShared = (role) => feedsFamily(role);

/** What a role can do, for the picture of it: true, false, or a few words. */
export const ROLE_CHART = [
  { id: "own", icon: "📒", symbol: "book.fill", title: "Keep their own Daily", can: () => true },
  { id: "feeds", icon: "💰", symbol: "plus.circle.fill", title: "Their Daily counts in Family", can: feedsFamily },
  { id: "look", icon: "🏠", symbol: "house.fill", title: "See Family and Zakat", can: () => true },
  { id: "change", icon: "✏️", symbol: "pencil", title: "Change Zakat, categories and investments", can: editsFamily },
  { id: "share", icon: "💌", symbol: "link", title: "Share their own Daily", can: () => true },
  { id: "shared", icon: "📝", symbol: "square.and.pencil", title: "Change a Daily shared with them", can: mayEditShared },
  { id: "manage", icon: "🗝️", symbol: "person.2.fill", title: "Manage people, rates and years", can: (role) => role === "owner" },
];
/** One role's picture: each line, and whether it can. */
export const roleChart = (role) => ROLE_CHART.map(({ can, ...line }) => ({ ...line, can: can(role) }));

/** Said before someone's role is changed, when their Daily starts or stops counting in Family. */
export function roleChangeNote(from, to, name) {
  if (feedsFamily(from) === feedsFamily(to)) return "";
  return feedsFamily(to)
    ? `${name}'s Daily will start counting in Family, with everything already in it.`
    : `${name}'s Daily will stop counting in Family. What it added before is taken out of Family; their own Daily stays as it is.`;
}
