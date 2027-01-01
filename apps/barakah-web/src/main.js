import { maybeTriggerSentryTest } from "./sentry.js";
import "@fontsource/sora/400.css";
import "@fontsource/sora/500.css";
import "@fontsource/sora/600.css";
import "@fontsource/sora/700.css";
import "@fontsource/newsreader/500.css";
import "@fontsource/newsreader/600.css";
import "@fontsource/ibm-plex-mono/400.css";
import "@fontsource/ibm-plex-mono/500.css";
import "./style.css";
import "./roleView.css";
import "./daily/daily.css";
import { icon } from "./daily/icons.js";
import { categorySections, compareWords, lineSymbol, lineTitle, looseWords, monthSections, yearCompare } from "./yearList.js";
import { facts, shareStrip, yearBars, yearFacts, yearKey } from "./daily/yearChart.js";
import { dashboardFigures, pastRatesNote, ratesOf, totalFigures } from "./figures.js";
import { activityList } from "./activity.js";
import { activityHtml, bigFigure, dashboardHtml, homeSwitch, moonHtml, offerClearing, pageTop, pills, togetherName, yearRatesHtml, YEAR_HERE } from "./pages.js";
import { currencyOf, flagOf, MONEY } from "./countries.js";
import { EVERY, fromWhere, linesTogether } from "./together.js";
import { currenciesOf, fixedRates, homeName, homesOf, inHome, isHome, kindFor, kindParts, listOfKind, MOST_HOMES, listFor, rateIn, setListFor, setTargetFor, yearsWith } from "./homes.js";
import { addPickedInvestments as addPicked, investCandidates, investChosen, investMonths, pickedNote, setInvestSource as setSource } from "./yearInvest.js";
import { today as todayDay } from "./daily/day.js";
import "./settings/settings.css";
import "./pages.css";
import "./passkeys/passkeys.css";
import { askForPasskey, offerPasskeys, stopOffering } from "./passkeys/device.js";
import { deviceProblem, passkeysHere } from "./passkeys/problems.js";
import { firstGuide, markSeen, offerHtml } from "./guide/first.js";
maybeTriggerSentryTest();
import { copiedBefore } from "./daily/copied.js";
import { applyDailySend, fromDaily, planDailySends, waitingSends } from "./daily/send.js";
// Charts load on their own, after the page is up: most screens never draw one.
let Chart = null;
const chartReady = import("chart.js/auto").then((m) => (Chart = m.default));
import {
  canEdit,
  clearOwnerUnlock,
  hashOwnerPin,
  logoutOwner,
  markOwnerUnlocked,
  ownerSessionStatus,
  touchOwnerSession,
} from "./auth.js";
import { APP_BRAND_SHORT, brandMarkHtml } from "./brand.js";
import { avatarHtml, fileToAvatarDataUrl } from "./avatarUi.js";
import { applyDataCss } from "./domCss.js";
import { escapeAttr, escapeHtml } from "./escapeHtml.js";
import {
  categoriesForKind,
  categoryMeta,
  guessCategoryForKind,
  parseCustomCategoryForm,
} from "./categories.js";
import { homeMetrics, moneyIn, showIn, sum, usd, yearMetrics } from "./calc.js";
import { daysBetween, today } from "./daily/day.js";
import { MONTHS, badge } from "./daily/views.js";
import { askDaily, confirmDaily } from "./daily/forms.js";
import { HOW, mountFeatures, showPart } from "./landingFeatures.js";
import {
  defaultZakatCategories,
  normalizeZakatRules,
  lastNPriorYearIds,
  lastToLastPriorYearIds,
  resolveZakatPriorYearIds,
  resolveZakatSheet,
  AFTER_TAX,
  ISLAMIC_MONTHS,
  NISAB_STANDARDS,
  islamicName,
  nextZakatDue,
  nisabGrams,
  zakatPenalty,
  zakatTax,
  ZAKAT_GROUPS,
  ZAKAT_LUMP_INVEST,
  zakatCategory,
  zakatCounts,
  zakatAlwaysListed, zakatFillsItself,
} from "./zakat.js";
import {
  adjustedRateFromPercent,
  fetchMetalRatePerGram,
  GOLD_KARATS,
  isMetalZakatCategory,
  LIVE_RATE_PERCENT_PRESETS,
  metalCalculatedAmount,
  metalFinalAmount,
  normalizeGoldKarat,
  percentOfLiveRate,
  rateForKarat,
  zakatMetal,
} from "./metals.js";
import { defaultFxForYear, fetchUsdInrRate, fetchUsdInrRateForYear, finishedYearRate } from "./fx.js";
import {
  moneyAllocation,
  wealthMix,
  yearOverYear,
  homeColor,
} from "./insights.js";
import {
  defaultBringSourceYearId,
  priorYearsWithLines,
} from "./bringFromPrior.js";
import {
  applyTxnLinePatch,
  yearAfter,
  copyTxnLines,
  filterNewTxnLines,
  formatTxnDate,
  normalizeState,
  nowTimestamp,
  parseTxnAddForm,
  pushAudit,
  txnDateTitle,
  validateAmount,
} from "./model.js";
import {
  buildCsvExport,
  buildExcelSheets,
  buildSheetPreviewHtml,
  downloadBlob,
} from "./exportFormats.js";
import { printReport } from "./pdfReport.js";
const workbook = () => import("./workbook.js");
import {
  drawShareCard,
  buildPdfHtml,
  loadPdfDocumentIntoFrame,
  normalizePdfSections,
  PDF_ACCENTS,
  PDF_DENSITY_OPTIONS,
  PDF_PRESETS,
  PDF_SECTION_KEYS,
} from "./report.js";
import { linkFieldLabels } from "./fieldLabels.js";
import { inviteStatusWord, plural, roleWord, sentence } from "./words.js";
import { hideLoading, showConnectionProblem, showLoading } from "./loading.js";
import { clearSavedState, loadState as loadRaw, saveState, uid } from "./seed.js";
import {
  bootstrapTokenFromUrl,
  clearAuthParamsFromUrl,
  clearBootstrapFromUrl,
  clearInviteFromUrl,
  clearOpenAccessFromUrl,
  clearResetFromUrl,
  clearReviewFromUrl,
  cloudBootstrap,
  cloudBootstrapStart,
  cloudCreateInvite,
  cloudDecideAccessRequest,
  cloudDeleteInvite,
  cloudForgotPassword,
  cloudGetInvite,
  cloudListAccessRequests,
  cloudListInvites,
  cloudClearAvatar,
  cloudActivity,
  cloudListMembers,
  cloudLoadLedger,
  cloudLogin,
  cloudRates,
  cloudLogout,
  cloudLogoutAll,
  cloudSmartAnswers,
  cloudMe,
  cloudChangePassword,
  cloudMfaDisable,
  cloudMfaEnable,
  cloudMfaSetup,
  cloudMfaVerify,
  cloudPasskeySignIn,
  cloudProviders,
  cloudRegister,
  cloudRemoveMember,
  cloudAccessChallenge,
  cloudOpsStatus,
  cloudGetAssistantPolicy,
  cloudSaveAssistantPolicy,
  cloudGetAssistantStatus,
  cloudAssistantAsk,
  cloudAssistantDraftConfirm,
  cloudAssistantDraftCancel,
  cloudAssistantDraftPropose,
  cloudAssistantLiveEscalate,
  cloudAssistantLivePoll,
  cloudAssistantLiveMessage,
  cloudAssistantVoiceTurn,
  cloudAssistantVoiceS2sSession,
  cloudAssistantVoiceS2sLocale,
  cloudAssistantVoiceS2sEndSession,
  cloudAssistantVoiceS2sTool,
  cloudAssistantVoiceS2sLog,
  cloudOwnerLiveSessions,
  cloudRecovery,
  cloudOwnerLiveReply,
  cloudOwnerLiveClose,
  cloudOwnerLiveDelete,
  cloudRequestAccess,
  cloudResetPassword,
  cloudRevokeInvite,
  cloudRevokeMemberSessions,
  cloudSaveLedger,
  cloudSetAvatar,
  cloudSetMemberRole,
  cloudValidateBootstrap,
  cloudValidateReset,
  inviteTokenFromUrl,
  openPageFromUrl,
  resetTokenFromUrl,
  startTokenFromUrl,
  clearStartFromUrl,
  cloudCheckStart,
  cloudDaily,
} from "./cloud.js";
import { HELP_ACTIONS, appHelpAction, appHelpBannerHtml, appHelpState, mountAppHelp, openPausedPage, openStartPage } from "./appHelp/ui.js";
import { mergeLedger } from "./ledgerMerge.js";
import { DEFAULT_ASSISTANT_POLICY, siteLockdownBanner } from "../lib/assistant/policy.js";
import {
  assistantPolicyPatchFromDom,
  renderAssistantSiteControls,
  syncAssistantOverrideCapsUi,
} from "./assistant/siteControlsUi.js";
import { understandOffer } from "./assistant/understandOffer.js";
import { mountAssistantWidget, unmountAssistantWidget } from "./assistant/widget.js";
import {
  forgetOwnerLiveInbox,
  mountOwnerLiveInbox,
  renderOwnerLiveInboxPanel,
} from "./assistant/ownerChatUi.js";
import { renderLandingPage } from "./landing.js";
import { givenRole, roleChangeNote, ROLES } from "./roles.js";
import { limitsHtml, roleCardHtml, roleOptionsHtml, rolePickerHtml, rolesHtml, rulesHtml } from "./roleView.js";
import { isInstalledPwa } from "./pwaMode.js";
import { mountTurnstile, readTurnstileToken } from "./turnstileUi.js";
import { enhanceAppMotion, enhanceLandingMotion, enhanceSheetMotion } from "./lpMotion.js";
import {
  getPwaInstallState,
  handlePwaInstallClick,
  initPwaInstall,
  onPwaInstallChange,
  renderInstallCardHtml,
} from "./pwaInstall.js";
import { initPushCard, renderPushCard, resumePush, stopPush } from "./pushNotifications.js";
import { readShareLink } from "./share/crypto.js";
import { FAILED_SIGN_INS, needsOwner, overviewHtml, spaceHtml } from "./settings/pages.js";
import { getTheme, initTheme, themeToggleHtml, toggleTheme } from "./theme.js";
import { watchModals } from "./modalFocus.js";

/** The country on the screen, for the assistant, or "" for all of them. Daily itself loads only when it is opened. */
function shownCountry() {
  if (tab === "transactions") return txnCountry === EVERY ? "" : txnCountry;
  try {
    return tab === "daily" ? localStorage.getItem("family-ledger-daily-country") || "" : "";
  } catch {
    return "";
  }
}

initTheme();
watchModals({ root: document.getElementById("app") });
// The message area exists from the start, so screen readers hear the very first message too.
if (!document.querySelector(".toast")) {
  const region = document.createElement("div");
  region.className = "toast";
  region.setAttribute("role", "status");
  region.setAttribute("aria-live", "polite");
  document.body.appendChild(region);
}
initPwaInstall();
onPwaInstallChange(() => {
  // Never resurrect the in-app shell after household sign-out.
  if (cloudAvailable && !householdMember) return;
  if (tab === "settings" && document.querySelector("[data-pwa-card]")) {
    render();
  }
});

// An alert was tapped while the app was already open.
navigator.serviceWorker?.addEventListener("message", async (event) => {
  if (event.data?.type !== "open-alert" || !householdMember) return;
  if (!(await flushCloudSave())) {
    toast("Your last change is not saved yet. Open Activity once it is.", 4000);
    return;
  }
  // Loading afresh also brings in what the other person changed.
  window.location.assign(event.data.open ? `./?open=${event.data.open}` : "./");
});

let state = normalizeState(loadRaw());
let tab = "dashboard";
/** The part of Daily that is open, and the yearly page that Year goes back to. */
let dailyPlace = "overview";
let dailyFresh = false;
/** The part of a Daily page a guide asked for, used once. */
let dailyPart = "";
let yearPage = "dashboard";
const YEAR_PAGES = ["dashboard", "transactions"];
/** Set on this device once someone has a wallet in Daily, so Barakah opens there. */
const usesDaily = (member) => `barakah-daily-${member.id}`;
const firstPage = (member) => {
  try {
    return localStorage.getItem(usesDaily(member)) === "1" ? "daily" : "dashboard";
  } catch {
    return "dashboard";
  }
};
/** Last tab we scrolled into view — avoid re-animating on unrelated re-renders. */
let charts = [];
/** @type {IntersectionObserver[]} */
let chartObservers = [];
/** Applied search filter (updated on Enter / clear). */
let searchQuery = "";
/** Text currently typed in the search box (may differ until Enter). */
let searchDraft = "";
/** @type {{ pos: number } | null} Restore search caret after full re-render. */
let pendingSearchFocus = null;
let categoryFilter = "all";
/** The country whose lists Transactions shows. */
let txnCountry = "IN";
/** Zakat display currency (household sheet — not country-split). */
let zakatCurrency = "USD";
/** Unified Transactions type filter. */
let txnType = "expense"; // "expense" | "income" | "invest" | "fixed"
let txnView = "month"; // "month" | "category": the Year list a section a month, or grouped like Daily
/** Your own Daily, read when a home chooses its investments, to pick transfers and spot later changes. */
let investBook = { book: null, at: 0, busy: false, failed: false };
let investOffer = [];
let fxBusy = false;
/** Accordion open state (kept for any remaining panel toggles). */
const PANEL_GROUPS = {
  transactions: ["expenses", "income"],
};
/** @type {Record<string, boolean>} */
const panelOpen = {
  expenses: true,
  income: true,
};

function setPanelOpen(id, open = true) {
  if (!(id in panelOpen)) return;
  panelOpen[id] = Boolean(open);
}

function togglePanel(id) {
  if (!(id in panelOpen)) return;
  panelOpen[id] = !panelOpen[id];
}

function panelsAllOpen(group) {
  const keys = PANEL_GROUPS[group] || [];
  return keys.length > 0 && keys.every((k) => panelOpen[k]);
}

function setPanelGroup(group, open) {
  (PANEL_GROUPS[group] || []).forEach((k) => {
    panelOpen[k] = Boolean(open);
  });
}

function panelKindToId(kind) {
  return { expense: "expenses", income: "income" }[kindParts(kind)?.type] || null;
}

/** Map country + type dropdowns → ledger kind used by modals/lists. */
const activeTxnKind = (country = oneCountry(), type = txnType) => kindFor(country, type) || kindFor(country, "expense");
/** The country a new line goes in: the household's first while every country is on show. */
const oneCountry = () => (txnCountry === EVERY ? homesOf(state)[0] : txnCountry);

/** The currency someone chose to see, kept in this browser as the iPhone app keeps it. */
const savedCurrency = (what) => {
  try { return localStorage.getItem(`family-ledger-${what}`) || ""; } catch { return ""; }
};
function saveCurrency(what, value) {
  try { localStorage.setItem(`family-ledger-${what}`, value); } catch { /* Private browsing: it lasts until the page is closed. */ }
}
/** A country or a currency that is on show may have been taken away, here or on another device. */
function keepChoices() {
  const [homes, money] = [homesOf(state), currenciesOf(state)];
  if (homes.length < 2 ? txnCountry !== homes[0] : txnCountry !== EVERY && !homes.includes(txnCountry)) txnCountry = homes[0];
  if (dashHome !== "both" && (homes.length < 2 || !homes.includes(dashHome))) dashHome = "both";
  dashCurrency = [savedCurrency("dash-currency"), dashCurrency].find((code) => money.includes(code)) || "USD";
  zakatCurrency = [savedCurrency("zakat-currency"), zakatCurrency].find((code) => money.includes(code)) || "USD";
}
/** India came first in the footer and in the table of years, and still does. */
const indiaFirst = () => [...homesOf(state)].sort((a, b) => (b === "IN") - (a === "IN"));
/** The country a new thing in this currency most likely belongs to. */
const homeWith = (currency) => homesOf(state).find((x) => currencyOf(x) === currency) || homesOf(state)[0];

/** A country's own money, and the one shown beside it: dollars, or for dollars the household's other money. */
function moneyPair(country, year = activeYear()) {
  const own = currencyOf(country);
  const abroad = own !== "USD" ? own : currenciesOf(state).find((x) => x !== "USD");
  const other = own !== "USD" ? "USD" : abroad;
  const rate = abroad ? rateIn(year, abroad) : 1;
  const inOther = (n) => (own === "USD" ? n * rate : Number((n / rate).toFixed(2)));
  return {
    own, other, abroad, say: moneyIn(own),
    beside: (n) => (other ? moneyIn(other)(Math.round(inOther(n))) : ""),
    at: abroad ? `at ${MONEY.get(abroad).symbol}${rate} to $1` : "",
  };
}

/** The same for every country together, in the money chosen at the top. */
function togetherPair(year) {
  const other = dashCurrency === "USD" ? currenciesOf(state).find((x) => x !== "USD") : "USD";
  const abroad = dashCurrency === "USD" ? other : dashCurrency;
  return {
    own: dashCurrency, other, abroad, say: moneyIn(dashCurrency),
    beside: (n) => (other ? moneyIn(other)(Math.round((n / rateIn(year, dashCurrency)) * rateIn(year, other))) : ""),
    at: abroad ? `at ${MONEY.get(abroad).symbol}${rateIn(year, abroad)} to $1` : "",
  };
}

function txnTypeLabel(type = txnType) {
  if (type === "income") return "Income";
  if (type === "invest") return "Investments";
  if (type === "fixed") return "Fixed expenses";
  return "Expenses";
}
/**
 * Bring-from-prior sheet state.
 * @type {{ sourceYearId: string, selectedIds: Set<string>, includeAmounts: boolean } | null}
 */
let bringSheet = null;

/** Dashboard display currency for all amounts/charts. */
let dashCurrency = "USD";
/** "both" is every country together. */
let dashHome = "both";
/** Shared household cloud (null = local-only / API unavailable). */
let cloudAvailable = false;
/** @type {{id:string,email:string,name:string,role:string,canEdit:boolean,isOwner:boolean}|null} */
let householdMember = null;
/** Activity's filters, and what the server last sent: sign-ins, security and sharing. */
let activityKindPick = "all";
let activityWho = "all";
let activityFeed = { events: [], at: 0, busy: false, failed: false };
/** @type {""|"login"|"register"|"bootstrap"|"forgot"|"reset"|"home"|"request"} */
let authScreen = "";
let inviteInfo = null;
let householdMembers = [];
let householdInvites = [];
let householdAccessRequests = [];
/** @type {import("../lib/assistant/policy.js").AssistantPolicy | null} */
let assistantPolicy = null;
/** Changed in the Owner console but not saved. Kept while moving between its pages. */
let assistantDraft = null;
/** What the Barakah admin allows this household: features, the most for each limit, and languages. */
let assistantAllowed = null;
/** Which page of Settings and of the Owner console is open. */
let settingsAt = {};
let ownerAt = {};
/** What the overview asks the server for: chats that wait, and the recovery key. */
let ownerNews = null;
let ownerNewsAt = 0;
let assistantPolicyLoading = false;
/** @type {(() => void) | null} */
let ownerLiveInboxTeardown = null;
let assistantPolicyLoadStarted = false;
/** Household-wide incident / maintenance banner (from Site Controls). */
let siteLockdown = siteLockdownBanner(DEFAULT_ASSISTANT_POLICY);
let cloudBusy = false;
/** @type {Record<string, unknown> | null} */
let opsStatus = null;
let opsStatusLoading = false;
let opsStatusLoadedAt = 0;
let cloudProvidersState = { google: false, apple: false, password: true };
let turnstileState = { enabled: false, siteKey: "" };
let pendingMfaToken = "";
let mfaSetupSecret = "";
let mfaSetupQr = "";
let mfaRecoveryCodes = null;
let landingAuthError = "";
let landingAuthNotice = "";
/** Keep email filled after a failed sign-in / forgot attempt (password never echoed). */
let authEmailDraft = "";
/** Draft fields so auth re-renders do not wipe Request access / login inputs. */
let authDraft = { firstName: "", lastName: "", email: "", reason: "" };
let authFieldErrors = null;
/** Last known cloud ledger updatedAt for optimistic concurrency. */
let ledgerUpdatedAt = null;
/** Serialize overlapping cloud saves. */
let cloudSaveChain = Promise.resolve();
let cloudSaveSeq = 0;
let inviteToken = "";
/** What the household should know about the Barakah admin: help with money, or a handover. */
let appHelp = { help: null, handover: null };
let pausedShown = false;
let resetToken = "";
let resetInfo = null;
/** Page an alert or email link asked for, until someone is signed in. */
let openPagePending = "";
let householdNeedsBootstrap = false;
let bootstrapToken = "";
let bootstrapEmail = "";
let bootstrapRequiresEmailProof = true;
/** @type {{challengeId:string,prompt:string,csrf:string,expiresAt?:string}|null} */
let accessChallenge = null;
let accessChallengeLoading = false;

const usdToDash = (amountUsd, year) => Number(showIn(dashCurrency, year).value(amountUsd).toFixed(2));
const dashTick = (v) => moneyIn(dashCurrency)(v);
// Family totals are shown in whole units, like Daily's totals.
const fmtDashFromUsd = (amountUsd, year) => dashTick(Math.round(usdToDash(amountUsd, year)));
const dashUnit = () => MONEY.get(dashCurrency).symbol.trim();

/** @type {{ok:boolean,name?:string,email?:string,expired?:boolean,reason?:string}|null} */
let cursorSession = null;
let authModalReason = ""; // "" | "login" | "expired" | "cursor"

const app = document.querySelector("#app");
/** Read-only when household role is viewer, or local owner PIN is locked. */
const viewer = () => {
  if (householdMember) return !householdMember.canEdit;
  return !canEdit(state);
};

/** Owners can create custom category labels for Transactions. */
function canManageCategories() {
  if (viewer()) return false;
  if (householdMember) return Boolean(householdMember.isOwner);
  return true;
}

function catsFor(kind) {
  return categoriesForKind(kind, state.customCategories);
}

/** Investment types that fit a home: no NPS or PPF for the USA, no 401(k) or IRA for India. Insurance is not an investment. */
const NOT_IN = { US: ["nps", "ppf", "pf", "hdfc-sanchay-plus"], IN: ["401k", "ira", "roth-ira", "hsa", "529-plan"] };
const NOT_INVESTING = ["term-insurance", "health-insurance", "critical-illness"];
function investTypesFor(kind, country, keep) {
  const skip = new Set([...(NOT_IN[country] || []), ...NOT_INVESTING]);
  return catsFor(kind).filter((c) => c.id === keep || !skip.has(c.id));
}

function roleLabel() {
  if (householdMember) {
    if (householdMember.role === "owner") return "Household owner";
    if (householdMember.role === "editor") return viewer() ? "Editor · locked" : "Editor";
    return ROLES[householdMember.role]?.name || "Viewer";
  }
  return viewer() ? (state.role === "owner" ? "Owner · locked" : "Viewer") : "Owner";
}

function ensureOwnerSessionFresh() {
  if (householdMember) return householdMember.canEdit;
  if (!state.ownerPassHash) return true;
  if (state.role !== "owner") return true;
  const status = ownerSessionStatus(state.ownerPassHash);
  if (status === "ok") {
    touchOwnerSession(state.ownerPassHash);
    return true;
  }
  if (status === "expired_absolute" || status === "expired_idle") {
    clearOwnerUnlock();
    state.role = "viewer";
    saveState(state);
    openAuthModal("expired");
    return false;
  }
  return canEdit(state);
}

function toast(msg, ms = 3200) {
  let el = document.querySelector(".toast");
  if (!el) {
    el = document.createElement("div");
    el.className = "toast";
    el.setAttribute("role", "status");
    document.body.appendChild(el);
  }
  el.textContent = msg;
  el.classList.add("show");
  clearTimeout(toast._t);
  toast._t = setTimeout(() => el.classList.remove("show"), ms);
}

/** True while an edit has not reached the shared household yet. */
let cloudSavePending = false;
/** Counts edits, so a save that finishes only clears the edits it carried, never one made while it was on its way. */
let edits = 0;

/** The shared version this page's edits started from. */
let sharedLedger = "";
function rememberShared() {
  sharedLedger = JSON.stringify(state);
}

/**
 * Puts a newer shared version in place of the one on this page. Who is signed in and the year being
 * looked at stay this device's own: someone else opening 2025 must not send an open form's Save there.
 */
function takeIn(next) {
  const { role, ownerPassHash, activeYear: looking } = state;
  state = next;
  Object.assign(state, { role, ownerPassHash });
  if (state.years[looking]) state.activeYear = looking;
  Object.values(state.years || {}).forEach((year) => syncFxDerived(year));
}

/**
 * Save to the shared household. When someone else saved first, this page's edits
 * go on top of their version, so nobody's change is lost.
 * @returns {Promise<boolean>} true when their changes came in too
 */
async function saveShared() {
  for (let tries = 0; ; tries += 1) {
    const sent = JSON.stringify(state);
    const carried = edits;
    try {
      const result = await cloudSaveLedger(state, { expectedUpdatedAt: ledgerUpdatedAt });
      if (result?.updatedAt) ledgerUpdatedAt = result.updatedAt;
      sharedLedger = sent;
      if (carried === edits) cloudSavePending = false;
      saveFails = 0;
      toldUnsaved = false;
      return tries > 0;
    } catch (err) {
      if (err?.status !== 409 || !err?.data?.ledger || !sharedLedger || tries > 8) throw err;
      const theirs = normalizeState(err.data.ledger);
      takeIn(normalizeState(mergeLedger(JSON.parse(sharedLedger), state, theirs)));
      sharedLedger = JSON.stringify(theirs);
      ledgerUpdatedAt = err.data.updatedAt || null;
      saveState(state);
      // A short, random wait, so devices that clashed do not clash again.
      await new Promise((done) => setTimeout(done, 40 + Math.random() * 120 * (tries + 1)));
    }
  }
}

/** Something typed or open that drawing the page again would throw away. */
function inTheMiddle() {
  // The assistant stays as it is when the page is drawn again, so it doesn't count.
  const open = [...document.querySelectorAll('[aria-modal="true"], dialog[open]')];
  if (open.some((el) => !el.closest("[data-assistant-panel]") && el.checkVisibility())) return true;
  const at = document.activeElement;
  if (at?.matches?.("input, textarea, select") && app.contains(at)) return true;
  return [...app.querySelectorAll('input:not([type="checkbox"], [type="radio"], [type="file"]), textarea')].some(
    (el) => el.value !== el.defaultValue
  );
}

/** Brings in what was saved on another device while this page was open. */
let catchingUp = false;
/** Today's rates as last seen: they can move while nobody changes anything. */
let ratesSeen = "";
async function catchUp() {
  const busy = () =>
    !householdMember || !ledgerUpdatedAt || cloudSavePending || document.visibilityState !== "visible" || inTheMiddle();
  if (catchingUp || busy()) return;
  catchingUp = true;
  const before = ledgerUpdatedAt;
  try {
    const { ledger, updatedAt, rates = "" } = await cloudLoadLedger();
    const moved = rates !== ratesSeen;
    ratesSeen = rates;
    if (!updatedAt || (updatedAt === before && !moved) || ledgerUpdatedAt !== before || busy()) return;
    takeIn(normalizeState(ledger));
    ledgerUpdatedAt = updatedAt;
    rememberShared();
    saveState(state);
    render();
  } catch {
    // No connection just now. The next round tries again.
  } finally {
    catchingUp = false;
  }
}

/** Push a waiting edit now. Resolves false when it could not be saved. */
async function flushCloudSave() {
  clearTimeout(persist._cloud);
  await cloudSaveChain.catch(() => {});
  if (!cloudSavePending || !householdMember?.canEdit) return true;
  try {
    await saveShared();
    return true;
  } catch {
    // Whoever asked says so; it is still sent again like any other.
    saveFails ||= 1;
    queueSave(1000 * SAVE_AGAIN[0]);
    return false;
  }
}

function persist(message) {
  if (!viewer() && !householdMember) touchOwnerSession(state.ownerPassHash);
  state.lastSavedAt = new Date().toISOString();
  if (message) pushAudit(state, message);
  saveState(state);
  if (householdMember?.canEdit) {
    cloudSavePending = true;
    edits += 1;
    queueSave(400);
  }
}

/** Seconds to wait before a save that failed is tried again; the last one repeats. */
const SAVE_AGAIN = [5, 15, 30, 60];
let saveFails = 0;
/** The person was told that something is not saved yet. Said once, not at every try. */
let toldUnsaved = false;

/** Sends what is waiting after a pause. A save the server could not take is tried again until it goes through. */
function queueSave(wait) {
  clearTimeout(persist._cloud);
  persist._cloud = setTimeout(() => {
    const seq = ++cloudSaveSeq;
    cloudSaveChain = cloudSaveChain
      .catch(() => {})
      .then(async () => {
        if (seq !== cloudSaveSeq || !cloudSavePending || !householdMember?.canEdit) return;
        try {
          const late = toldUnsaved;
          const merged = await saveShared();
          if (late && !merged) toast("Saved");
          if (merged) {
            if (!inTheMiddle()) render();
            toast("Saved, together with a change someone else just made");
          }
        } catch (err) {
          if (err?.status === 409 && err?.data?.ledger) {
            cloudSavePending = false;
            state = normalizeState(err.data.ledger);
            ledgerUpdatedAt = err.data.updatedAt || null;
            rememberShared();
            saveState(state);
            render();
            toast("Many changes were saved at the same moment, so your last change was not saved. Please make it again.");
            return;
          }
          // Refused for what it says, not for the connection: sending the same again would not help.
          if (err?.status >= 400 && err.status < 500 && ![408, 429].includes(err.status)) {
            const why = err.status === 401 ? "Your sign-in ended, so your last change was not saved. Sign in, then make it again." : `Not saved. ${err.message || "Please try again."}`;
            return void toast(why, 8000);
          }
          if (!toldUnsaved) toast("Not saved yet. Keep this page open: it is sent again by itself.", 6000);
          queueSave(1000 * SAVE_AGAIN[Math.min(saveFails, SAVE_AGAIN.length - 1)]);
          toldUnsaved = true;
          saveFails += 1;
        }
      });
  }, wait);
}

// The connection is back, or someone looks at the page again: no need to wait for the next try.
const saveNow = () => { if (saveFails && cloudSavePending) queueSave(0); };
window.addEventListener("online", saveNow);
// The browser asks before it closes a page with something still unsaved.
window.addEventListener("beforeunload", (event) => {
  if (cloudSavePending && householdMember?.canEdit) event.preventDefault();
});

function yearList() {
  return Object.keys(state.years).sort();
}

/** Years strictly before `yearId`, oldest → newest. */
function priorYearsForZakat(yearId) {
  const current = Number(String(yearId || "").slice(0, 4));
  if (!Number.isFinite(current)) return [];
  return yearList()
    .filter((id) => {
      const y = Number(String(id).slice(0, 4));
      return Number.isFinite(y) && y < current;
    })
    .map((id) => state.years[id])
    .filter(Boolean);
}

/**
 * Prior years selected for this Zakat year (cash + invest share one list).
 * null saved → all available; [] → none.
 */
function selectedPriorYearsForZakat(year) {
  const available = priorYearsForZakat(year?.id);
  const availableIds = available.map((y) => String(y.id));
  const selectedIds = resolveZakatPriorYearIds(year?.zakatPriorYearIds, availableIds);
  const selectedSet = new Set(selectedIds);
  return {
    available,
    availableIds,
    selectedIds,
    selectedYears: available.filter((y) => selectedSet.has(String(y.id))),
  };
}

function setZakatPriorYearIds(year, ids) {
  if (!year) return;
  if (ids == null) {
    year.zakatPriorYearIds = null;
    return;
  }
  year.zakatPriorYearIds = (Array.isArray(ids) ? ids : []).map(String);
}

/** Latest prior calendar year that exists in the ledger (for invest auto-fill fallback). */
function latestPriorYear(yearId) {
  const list = priorYearsForZakat(yearId);
  return list.length ? list[list.length - 1] : null;
}

function activeYear() {
  if (!state.years[state.activeYear]) state.activeYear = yearList().at(-1);
  return state.years[state.activeYear];
}

function destroyCharts() {
  charts.forEach((c) => c.destroy());
  charts = [];
  chartObservers.forEach((io) => io.disconnect());
  chartObservers = [];
}

function prefersChartMotion() {
  return !window.matchMedia("(prefers-reduced-motion: reduce)").matches;
}

/** Mount a Chart.js instance when its card scrolls into view. */
function mountChartWhenVisible(canvas, factory) {
  if (!canvas) return;
  const host = canvas.closest(".panel-card") || canvas.parentElement || canvas;
  const run = () => {
    if (canvas.dataset.chartMounted === "1") return;
    canvas.dataset.chartMounted = "1";
    try {
      const chart = factory();
      if (chart) charts.push(chart);
    } catch {
      // Ignore canvas mount races during fast tab switches.
    }
  };
  if (!prefersChartMotion() || !("IntersectionObserver" in window)) {
    run();
    return;
  }
  const io = new IntersectionObserver(
    (entries) => {
      for (const entry of entries) {
        if (!entry.isIntersecting) continue;
        run();
        io.disconnect();
      }
    },
    { threshold: 0.22, rootMargin: "60px 0px 60px 0px" }
  );
  chartObservers.push(io);
  io.observe(host);
  // If already on-screen (top of dashboard), animate immediately.
  requestAnimationFrame(() => {
    const r = host.getBoundingClientRect();
    const vh = window.innerHeight || 0;
    if (r.top < vh * 0.92 && r.bottom > 40) run();
  });
}

function currentCalendarYearId() {
  return String(new Date().getFullYear());
}

/** Live FX fetch is only for the current calendar year and future years. */
function canFetchLiveFx(yearId) {
  const y = Number(yearId);
  const now = Number(currentCalendarYearId());
  return Number.isFinite(y) && y >= now;
}

function inrToUsd(amountInr, fx) {
  const rate = Number(fx) || 1;
  return Number(((Number(amountInr) || 0) / rate).toFixed(2));
}

function applyDerivedSavings(year) {
  if (!year?.summary) return;
  const m = yearMetrics(year);
  year.summary.totalSavings = m.savings;
  year.summary.netSavingsExInvest = m.net;
  year.summary.usaSavingsWithoutIndiaZakat = m.usaSavings;
  year.summary.indiaSavings = m.indiaSavings;
}

function syncIndiaTotals(year) {
  const m = yearMetrics(year);
  year.summary.indiaExpensesInr = Number(m.indiaInr.toFixed(2));
  year.summary.indiaExpensesUsd = Number(m.indiaUsd.toFixed(2));
  year.summary.indiaIncomeInr = Number(m.incomeInr.toFixed(2));
  year.summary.indiaIncomeUsd = Number(m.incomeUsd.toFixed(2));
  year.usaItems = year.usaItems || [];
  year.usaIncome = year.usaIncome || [];
  year.indiaInvestItems = year.indiaInvestItems || [];
  year.usaInvestItems = year.usaInvestItems || [];
  // Year-totals spend / income always follow Transaction-tab lines.
  year.summary.usaExpenses = Number(m.usa.toFixed(2));
  year.summary.usaIncomeUsd = Number(m.usaIncomeUsd.toFixed(2));
  // Year-totals investments always follow Investment-tab line totals.
  year.summary.indiaInvestInr = Number(sum(year.indiaInvestItems).toFixed(2));
  year.summary.usaInvest = Number(sum(year.usaInvestItems).toFixed(2));
  applyDerivedSavings(year);
}

/** Convert INR summary fields → USD using that year's FX. Does not touch other years. */
function syncFxDerived(year) {
  if (!year?.summary) return;
  syncIndiaTotals(year);
  const fx = Number(year.summary.fxRate) || 1;
  year.summary.indiaInvestUsd = inrToUsd(year.summary.indiaInvestInr, fx);
  applyDerivedSavings(year);
}

function refreshDerivedSummaryInputs(year) {
  if (!year?.summary) return;
  const map = {
    indiaInvestInr: year.summary.indiaInvestInr,
    indiaInvestUsd: year.summary.indiaInvestUsd,
    usaInvest: year.summary.usaInvest,
    totalSavings: year.summary.totalSavings,
    netSavingsExInvest: year.summary.netSavingsExInvest,
  };
  for (const [key, val] of Object.entries(map)) {
    const el = document.querySelector(`[data-summary="${key}"]`);
    if (el) el.value = val;
  }
}

async function addYear() {
  if (viewer()) return toast("Viewers can look but not change things");
  const next = (yearList().map(Number).at(-1) || new Date().getFullYear()) + 1;
  const y = await askDaily({
    title: "Add a year", words: "Fixed costs and your zakat rules are copied from the latest year. Everything else starts empty.", label: "Year", value: String(next), yes: "Add year",
    inputmode: "numeric", maxlength: 4, check: (typed) => (/^\d{4}$/.test(typed) && Number(typed) >= 2000 && Number(typed) <= 2100 ? "" : "Enter a year from 2000 to 2100, such as 2027."),
  });
  if (!y) return;
  if (state.years[y]) {
    state.activeYear = y;
    persist();
    render();
    return toast(`${y} already exists`);
  }
  const prev = state.years[yearList().at(-1)];
  // Fixed lines are copied from the previous year; invest targets start blank.
  const nextYear = yearAfter(y, prev);
  state.years[y] = nextYear;
  state.activeYear = y;
  tab = "transactions";
  persist(`Added year ${y}`);
  toast(`${y} added · fixed costs copied from ${prev?.id || "the earlier year"}`);
  render();
  // A finished year whose own rate is not in the app: look it up. Nothing about the household is sent.
  if (canFetchLiveFx(y) || finishedYearRate(y) !== null) return;
  const started = nextYear.summary.fxRate;
  try {
    const { rate, asOf } = await fetchUsdInrRateForYear(y);
    const now = state.years[y];
    if (!String(asOf).startsWith(y) || now?.summary?.fxRate !== started || now.fxFrozen) return;
    now.summary.fxRate = rate;
    syncFxDerived(now);
    persist(`Looked up the exchange rate of ${y}`);
    render();
  } catch {
    if (currenciesOf(state).includes("INR")) toast(`Could not look up the rate of ${y}. You can type it on the Year page.`);
  }
}

async function deleteYear() {
  if (householdMember && !householdMember.isOwner) return toast("Only the Owner can delete a year");
  if (viewer()) return toast("Viewers can look but not change things");
  const y = state.activeYear;
  if (yearList().length <= 1) return toast("Keep at least one year");
  if (!(await confirmDaily({ title: `Delete ${y}?`, words: `Everything in ${y} is deleted for the whole family. This can't be undone. If anyone's Daily has transactions in ${y}, the year comes back with their totals, but without its fixed costs and Zakat.`, yes: `Delete ${y}` }))) return;
  delete state.years[y];
  state.activeYear = yearList().at(-1);
  persist(`Deleted year ${y}`);
  toast(`${y} deleted`);
  render();
}

async function resetSeed() {
  if (viewer()) return toast("Viewers can look but not change things");
  if (householdMember && !householdMember.isOwner) return toast("Only the Owner can start over");
  const shared = Boolean(householdMember?.canEdit);
  const typed = await askDaily({
    title: "Start over?", label: "Type RESET", yes: "Start over", danger: true,
    words: shared ? "This clears everything in Family for the whole household and starts over. It can't be undone." : "This clears everything kept in this browser and starts over. It can't be undone.",
    check: (text) => (text === "RESET" ? "" : "Type RESET in capital letters to confirm."),
  });
  if (typed !== "RESET") return;
  clearSavedState();
  state = normalizeState(loadRaw());
  tab = "dashboard";
  persist("Family data cleared");
  toast("Family data cleared");
  render();
}

async function exportPdf(opts = {}) {
  const years = yearList();
  years.forEach((y) => syncIndiaTotals(state.years[y]));
  const currency = MONEY.has(opts.currency) ? opts.currency : "USD";
  const pdfOpts = {
    ...opts,
    currency,
    scope: opts.scope || "latest",
    yearId: opts.yearId || state.activeYear,
    fromYear: opts.fromYear,
    toYear: opts.toYear,
    yearA: opts.yearA,
    yearB: opts.yearB,
    theme: opts.theme || getTheme(),
  };
  if (!(await printReport(buildPdfHtml(state, pdfOpts)))) {
    toast("This browser could not open its print window. Try Excel or a photo.");
    return;
  }
  toast("Choose Save as PDF in the print window");
}

function exportCsv() {
  const year = activeYear();
  syncIndiaTotals(year);
  const csv = buildCsvExport(state, year.id);
  downloadBlob(csv, `barakah-${year.label}.csv`, "text/csv;charset=utf-8");
  toast("Saved to your downloads");
}

function exportExcel(yearId = state.activeYear) {
  const year = state.years[yearId] || activeYear();
  syncIndiaTotals(year);
  void workbook().then(({ makeWorkbook, XLSX }) => downloadBlob(makeWorkbook(buildExcelSheets(state, year.id)), `barakah-${year.label}.xlsx`, XLSX));
  toast("Saved to your downloads");
}

async function canvasToPngFile(mode, currency = "USD") {
  const year = activeYear();
  syncIndiaTotals(year);
  if (document.fonts?.ready) await document.fonts.ready;
  const canvas = document.createElement("canvas");
  drawShareCard(canvas, state, year.id, mode, currency);
  // PNG keeps the card text sharp. JPEG compression was softening the small labels.
  const blob = await new Promise((res) => canvas.toBlob(res, "image/png"));
  if (!blob) return null;
  const unit = currency.toLowerCase();
  const name = `barakah-${year.label}-${mode}-${unit}.png`;
  return {
    blob,
    file: new File([blob], name, { type: "image/png" }),
    url: URL.createObjectURL(blob),
    name,
    currency,
  };
}

async function exportPhotoCard(mode = "summary", currency = dashCurrency) {
  const pack = await canvasToPngFile(mode, currency);
  if (!pack) return toast("Could not build photo card");
  downloadBlob(pack.blob, pack.name, pack.blob.type || "image/jpeg");
  URL.revokeObjectURL(pack.url);
  toast("Saved to your downloads");
}

/** The chosen export as a file, or null for the PDF, which only the print window can make. */
async function exportFile(kind, currency) {
  const year = activeYear();
  syncIndiaTotals(year);
  if (kind === "csv") {
    return new File([buildCsvExport(state, year.id)], `barakah-${year.label}.csv`, { type: "text/csv" });
  }
  if (kind === "excel") {
    const { makeWorkbook, XLSX } = await workbook();
    return new File([makeWorkbook(buildExcelSheets(state, year.id))], `barakah-${year.label}.xlsx`, { type: XLSX });
  }
  if (kind !== "card-summary" && kind !== "card-full") return null;
  const pack = await canvasToPngFile(kind === "card-full" ? "full" : "summary", currency);
  if (pack) URL.revokeObjectURL(pack.url);
  return pack?.file || null;
}

/** Locks the chosen export on this device and shares it with people by email address. */
async function shareSecurely(kind, currency, pdfOpts) {
  const { openShareSheet } = await import("./share/ui.js");
  const year = activeYear();
  const title = { pdf: "Report", csv: "CSV file", excel: "Excel file" }[kind] || "Picture";
  openShareSheet({
    title: `${title} ${year.label}`,
    theme: getTheme(),
    makeFile: async () => {
      if (kind !== "pdf") return exportFile(kind, currency);
      Object.values(state.years).forEach(syncIndiaTotals);
      return new File([buildPdfHtml(state, pdfOpts)], `Barakah ${year.label}.html`, { type: "text/html" });
    },
  });
}

/** Not every browser passes files on, and some refuse certain kinds. */
function canShareExport(kind) {
  const sample = {
    csv: ["a.csv", "text/csv"],
    excel: ["a.xlsx", "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet"],
    "card-summary": ["a.png", "image/png"],
    "card-full": ["a.png", "image/png"],
  }[kind];
  if (!sample || !navigator.share || !navigator.canShare) return false;
  return navigator.canShare({ files: [new File(["x"], sample[0], { type: sample[1] })] });
}

/** Opens the device's own share window, which lists every installed app that takes the file. */
async function shareExport(kind, currency) {
  try {
    const file = await exportFile(kind, currency);
    if (!file) return toast("Could not make the file to share");
    await navigator.share({ files: [file], title: file.name });
  } catch (err) {
    if (err?.name !== "AbortError") toast("Could not share. Download it and send it from there.");
  }
}

function exportChipGroup(name, legend, options, checkedValue) {
  const chips = options
    .map(([value, label, hint, swatch]) => {
      const color = typeof swatch === "string" && /^#[0-9a-fA-F]{3,8}$/.test(swatch) ? swatch : "";
      return `
      <label class="export-chip ${color ? "export-chip-swatched" : ""} ${
        checkedValue === value ? "is-active" : ""
      }" ${color ? `data-css="--chip-swatch:${escapeAttr(color)}"` : ""}>
        <input type="radio" name="${escapeAttr(name)}" value="${escapeAttr(value)}" ${
          checkedValue === value ? "checked" : ""
        } />
        ${color ? `<span class="export-chip-swatch" aria-hidden="true"></span>` : ""}
        <span class="export-chip-label">${escapeHtml(label)}</span>
        ${hint ? `<span class="export-chip-hint">${escapeHtml(hint)}</span>` : ""}
      </label>`;
    })
    .join("");
  return `
    <fieldset class="export-fieldset export-fieldset-chips">
      <legend>${escapeHtml(legend)}</legend>
      <div class="export-chip-row export-chip-row--scroll scroll-chips">${chips}</div>
    </fieldset>`;
}

function readExportPdfOpts(sheet, latest) {
  const currency = sheet.querySelector('input[name="export-currency"]:checked')?.value || "USD";
  const scope = sheet.querySelector('input[name="pdf-scope"]:checked')?.value || "latest";
  const theme = sheet.querySelector('input[name="pdf-theme"]:checked')?.value || "light";
  const density = sheet.querySelector('input[name="pdf-density"]:checked')?.value || "executive";
  const accent = sheet.querySelector('input[name="pdf-accent"]:checked')?.value || "teal";
  const sections = {};
  sheet.querySelectorAll("[data-pdf-section]").forEach((el) => {
    sections[el.dataset.pdfSection] = el.checked;
  });
  const pickedYear = sheet.querySelector("[data-pdf-year]")?.value;
  return {
    currency,
    scope,
    yearId: pickedYear || latest,
    fromYear: sheet.querySelector("[data-pdf-from]")?.value,
    toYear: sheet.querySelector("[data-pdf-to]")?.value,
    yearA: sheet.querySelector("[data-pdf-a]")?.value,
    yearB: sheet.querySelector("[data-pdf-b]")?.value,
    theme,
    density,
    accent,
    sections: normalizePdfSections(sections),
  };
}

function openExportMenu() {
  document.querySelector(".share-sheet.export-sheet")?.remove();
  const years = yearList();
  const latest = years[years.length - 1] || state.activeYear;
  const prev = years.length > 1 ? years[years.length - 2] : years[0] || latest;
  const oneYearDefault = years.includes(String(state.activeYear))
    ? String(state.activeYear)
    : String(latest);
  const yearOpts = years
    .map((y) => `<option value="${escapeAttr(y)}">${escapeHtml(y)}</option>`)
    .join("");
  const oneYearOpts = years
    .map(
      (y) =>
        `<option value="${escapeAttr(y)}" ${
          String(y) === oneYearDefault ? "selected" : ""
        }>${escapeHtml(y)}</option>`
    )
    .join("");
  const themeDefault = getTheme() === "dark" ? "dark" : "light";
  const presetButtons = Object.entries(PDF_PRESETS)
    .map(
      ([id, preset]) => `
      <button type="button" class="export-preset" data-pdf-preset="${escapeAttr(id)}">
        <strong>${escapeHtml(preset.label)}</strong>
        <span>${escapeHtml(preset.hint)}</span>
      </button>`
    )
    .join("");
  const sectionToggles = PDF_SECTION_KEYS.map(
    ([id, label]) => `
    <label class="export-section-toggle">
      <input type="checkbox" data-pdf-section="${escapeAttr(id)}" checked />
      <span>${escapeHtml(label)}</span>
    </label>`
  ).join("");

  const sheet = document.createElement("div");
  sheet.className = "share-sheet export-sheet";
  sheet.innerHTML = `
    <div class="share-card export-panel share-card-panel export-studio export-studio-wide" data-export-studio>
      <div class="export-mobile-bar">
        <div class="export-mobile-bar-copy">
          <p class="eyebrow">Export studio</p>
          <strong data-export-mobile-title>Live preview</strong>
        </div>
        <div class="export-mobile-bar-actions">
          <button type="button" class="ghost export-controls-toggle" data-export-controls-toggle aria-expanded="false">
            Controls
          </button>
          <button type="button" class="ghost export-close-x" data-share-close aria-label="Close">✕</button>
        </div>
      </div>
      <div class="export-studio-layout">
        <div class="share-card-body export-studio-controls" data-export-controls>
          <div class="export-studio-head">
            <div>
              <p class="eyebrow">Export studio</p>
              <h3>Customize &amp; generate</h3>
              <p class="muted">Choose years, look, and sections — then preview before you print or download.</p>
            </div>
            <button type="button" class="ghost export-close-x export-close-desktop" data-share-close aria-label="Close">✕</button>
          </div>

          ${exportChipGroup(
            "export-currency",
            "Currency",
            currenciesOf(state).map((code) => [code, `${code} (${MONEY.get(code).symbol.trim()})`, code === "USD" ? (homesOf(state).includes("US") ? "US books" : "US dollars") : `${homeName(homeWith(code))} books`]),
            dashCurrency
          )}

          ${exportChipGroup(
            "export-format",
            "Format",
            [
              ["pdf", "PDF report", "Print-ready"],
              ["csv", "CSV", "Spreadsheet"],
              ["excel", "Excel", "Workbook"],
              ["card-summary", "Photo · Summary", "Share card"],
              ["card-full", "Photo · Full", "Full card"],
            ],
            "pdf"
          )}

          <div class="export-pdf-options" data-pdf-options>
            <fieldset class="export-fieldset">
              <legend>Layout presets</legend>
              <div class="export-preset-row">${presetButtons}</div>
            </fieldset>

            ${exportChipGroup(
              "pdf-scope",
              "PDF years",
              [
                ["latest", "One year", "Pick a year"],
                ["all", "All years", "Full history"],
                ["range", "Year range", "From → to"],
                ["compare", "Compare", "Two years"],
              ],
              "latest"
            )}
            <div class="export-year-pickers" data-scope-panel="latest">
              <label>Year <select data-pdf-year aria-label="PDF single year">${oneYearOpts}</select></label>
            </div>
            <div class="export-year-pickers" data-scope-panel="range" hidden>
              <label>From <select data-pdf-from>${yearOpts}</select></label>
              <label>To <select data-pdf-to>${yearOpts}</select></label>
            </div>
            <div class="export-year-pickers" data-scope-panel="compare" hidden>
              <label>Year A <select data-pdf-a>${yearOpts}</select></label>
              <label>Year B <select data-pdf-b>${yearOpts}</select></label>
            </div>

            ${exportChipGroup(
              "pdf-theme",
              "PDF theme",
              [
                ["light", "Light paper", "Ink-friendly"],
                ["dark", "Dark", "Screen-matched"],
              ],
              themeDefault
            )}

            ${exportChipGroup("pdf-density", "Print density", PDF_DENSITY_OPTIONS, "executive")}

            ${exportChipGroup(
              "pdf-accent",
              "Accent",
              [
                ["teal", "Teal", "Barakah", PDF_ACCENTS.teal.accent],
                ["coral", "Coral", "Warm", PDF_ACCENTS.coral.accent],
                ["gold", "Gold", "Heritage", PDF_ACCENTS.gold.accent],
                ["slate", "Slate", "Calm blue", PDF_ACCENTS.slate.accent],
              ],
              "teal"
            )}

            <details class="export-customize" data-export-customize open>
              <summary>Customize sections</summary>
              <div class="export-section-list">${sectionToggles}</div>
            </details>
          </div>
        </div>

        <div class="export-studio-preview" data-preview-pane>
          <div class="export-preview-toolbar">
            <p class="eyebrow" data-preview-title>Live PDF preview</p>
            <button type="button" class="ghost" data-preview-refresh>Refresh</button>
          </div>
          <div class="export-pdf-frame-wrap" data-preview-pdf>
            <iframe class="export-pdf-frame" title="PDF preview" sandbox="allow-same-origin" referrerpolicy="no-referrer" data-pdf-frame></iframe>
          </div>
          <div class="export-photo-frame-wrap" data-preview-photo hidden>
            <img class="export-preview-img" alt="Photo card preview" data-photo-frame hidden />
          </div>
          <div class="export-sheet-frame-wrap" data-preview-sheet hidden>
            <div class="export-sheet-preview" data-sheet-frame></div>
          </div>
        </div>
      </div>
      <div class="share-card-actions">
        <div class="row export-actions">
          <button type="button" class="primary" data-export-go data-shine>Generate / Print PDF</button>
          ${householdMember?.isOwner ? `<button type="button" class="ghost" data-export-secure>Share securely…</button>` : ""}
          <button type="button" class="ghost" data-export-share hidden>Share with an app…</button>
          <button type="button" class="ghost" data-share-close>Close</button>
        </div>
      </div>
    </div>`;
  applyDataCss(sheet);
  document.body.appendChild(sheet);
  enhanceSheetMotion(sheet);

  const fromSel = sheet.querySelector("[data-pdf-from]");
  const toSel = sheet.querySelector("[data-pdf-to]");
  const aSel = sheet.querySelector("[data-pdf-a]");
  const bSel = sheet.querySelector("[data-pdf-b]");
  if (fromSel) fromSel.value = years[0] || latest;
  if (toSel) toSel.value = latest;
  if (aSel) aSel.value = prev || latest;
  if (bSel) bSel.value = latest;

  const syncChipActive = () => {
    sheet.querySelectorAll(".export-chip").forEach((chip) => {
      const input = chip.querySelector("input");
      chip.classList.toggle("is-active", Boolean(input?.checked));
    });
  };

  let previewUrl = "";
  let previewTimer = 0;
  const previewTitle = sheet.querySelector("[data-preview-title]");
  const previewPdf = sheet.querySelector("[data-preview-pdf]");
  const previewPhoto = sheet.querySelector("[data-preview-photo]");
  const previewSheet = sheet.querySelector("[data-preview-sheet]");
  const pdfFrame = sheet.querySelector("[data-pdf-frame]");
  const photoFrame = sheet.querySelector("[data-photo-frame]");
  const sheetFrame = sheet.querySelector("[data-sheet-frame]");
  const goBtn = sheet.querySelector("[data-export-go]");
  const shareBtn = sheet.querySelector("[data-export-share]");

  const applyPreset = (id) => {
    const preset = PDF_PRESETS[id];
    if (!preset) return;
    sheet.querySelectorAll("[data-pdf-section]").forEach((el) => {
      el.checked = Boolean(preset.sections[el.dataset.pdfSection]);
    });
    const densityInput = sheet.querySelector(`input[name="pdf-density"][value="${preset.density}"]`);
    if (densityInput) densityInput.checked = true;
    sheet.querySelectorAll("[data-pdf-preset]").forEach((btn) => {
      btn.classList.toggle("is-active", btn.dataset.pdfPreset === id);
    });
    syncChipActive();
  };
  applyPreset("executive");

  const formatMeta = (format) => {
    if (format === "csv") return { title: "Live CSV preview", action: "Download CSV" };
    if (format === "excel") return { title: "Live Excel preview", action: "Download Excel" };
    if (format === "card-summary") return { title: "Live photo preview", action: "Download summary card" };
    if (format === "card-full") return { title: "Live photo preview", action: "Download full card" };
    return { title: "Live PDF preview", action: "Generate / Print PDF" };
  };

  const refreshPdfPreview = () => {
    if (!pdfFrame) return;
    years.forEach((y) => syncIndiaTotals(state.years[y]));
    // Parent CSP blocks <style> in srcdoc — mount markup then apply CSS via CSSOM.
    void loadPdfDocumentIntoFrame(
      pdfFrame,
      state,
      readExportPdfOpts(sheet, latest)
    );
  };

  const refreshPhotoPreview = async () => {
    const format = sheet.querySelector('input[name="export-format"]:checked')?.value;
    const currency = sheet.querySelector('input[name="export-currency"]:checked')?.value || "USD";
    if (!photoFrame || (format !== "card-summary" && format !== "card-full")) return;
    const pack = await canvasToPngFile(format === "card-full" ? "full" : "summary", currency);
    if (!pack) return;
    if (previewUrl) URL.revokeObjectURL(previewUrl);
    previewUrl = pack.url;
    photoFrame.src = previewUrl;
    // Firefox and Safari read the picture after this, so an empty frame would show first.
    if (await photoFrame.decode().then(() => true, () => false)) photoFrame.hidden = false;
  };

  const refreshSheetPreview = () => {
    const format = sheet.querySelector('input[name="export-format"]:checked')?.value;
    if (!sheetFrame || (format !== "csv" && format !== "excel")) return;
    const year = activeYear();
    syncIndiaTotals(year);
    sheetFrame.innerHTML = buildSheetPreviewHtml(state, year.id, format === "excel" ? "excel" : "csv");
  };

  const refreshActivePreview = () => {
    const format = sheet.querySelector('input[name="export-format"]:checked')?.value || "pdf";
    if (format === "pdf") refreshPdfPreview();
    else if (format === "csv" || format === "excel") refreshSheetPreview();
    else void refreshPhotoPreview();
  };

  const studio = sheet.querySelector("[data-export-studio]");
  const controlsToggle = sheet.querySelector("[data-export-controls-toggle]");
  const mobileTitle = sheet.querySelector("[data-export-mobile-title]");

  const setControlsOpen = (open) => {
    studio?.classList.toggle("is-controls-open", open);
    if (controlsToggle) {
      controlsToggle.setAttribute("aria-expanded", open ? "true" : "false");
      controlsToggle.textContent = open ? "Preview" : "Controls";
    }
    if (mobileTitle) {
      const format = sheet.querySelector('input[name="export-format"]:checked')?.value || "pdf";
      mobileTitle.textContent = open ? "Format & options" : formatMeta(format).title;
    }
  };

  const syncPanels = () => {
    const format = sheet.querySelector('input[name="export-format"]:checked')?.value || "pdf";
    const scope = sheet.querySelector('input[name="pdf-scope"]:checked')?.value;
    const pdfOpts = sheet.querySelector("[data-pdf-options]");
    const isPdf = format === "pdf";
    const isCard = format === "card-summary" || format === "card-full";
    const isSheet = format === "csv" || format === "excel";
    const meta = formatMeta(format);
    if (pdfOpts) pdfOpts.hidden = !isPdf;
    if (previewPdf) previewPdf.hidden = !isPdf;
    if (previewPhoto) previewPhoto.hidden = !isCard;
    if (previewSheet) previewSheet.hidden = !isSheet;
    if (previewTitle) previewTitle.textContent = meta.title;
    if (goBtn) goBtn.textContent = meta.action;
    if (shareBtn) shareBtn.hidden = !canShareExport(format);
    if (mobileTitle && !studio?.classList.contains("is-controls-open")) {
      mobileTitle.textContent = meta.title;
    }
    sheet.querySelectorAll("[data-scope-panel]").forEach((el) => {
      el.hidden = el.dataset.scopePanel !== scope || !isPdf;
    });
    syncChipActive();
    window.clearTimeout(previewTimer);
    previewTimer = window.setTimeout(refreshActivePreview, 120);
  };
  sheet.addEventListener("change", (ev) => {
    syncPanels();
    // After picking a format/option on mobile, return to the live preview.
    if (
      studio &&
      window.matchMedia("(max-width: 1023px)").matches &&
      ev.target instanceof HTMLInputElement &&
      (ev.target.name === "export-format" || ev.target.name === "export-currency")
    ) {
      setControlsOpen(false);
    }
  });
  sheet.addEventListener("click", (ev) => {
    const toggleBtn = ev.target.closest("[data-export-controls-toggle]");
    if (toggleBtn) {
      const openingControls = !studio?.classList.contains("is-controls-open");
      setControlsOpen(openingControls);
      // iframe srcdoc often stays blank if it was painted while display:none —
      // refresh when returning to the live preview pane.
      if (!openingControls) {
        window.clearTimeout(previewTimer);
        previewTimer = window.setTimeout(refreshActivePreview, 40);
      }
      return;
    }
    const presetBtn = ev.target.closest("[data-pdf-preset]");
    if (presetBtn) {
      applyPreset(presetBtn.dataset.pdfPreset);
      syncPanels();
      return;
    }
    if (ev.target.matches("[data-preview-refresh]")) {
      refreshActivePreview();
    }
  });
  // Phones: open Controls first so format/options aren't hidden behind the preview.
  setControlsOpen(window.matchMedia("(max-width: 1023px)").matches);
  syncPanels();

  sheet.addEventListener("click", async (ev) => {
    if (ev.target.matches("[data-share-close]") || ev.target === sheet) {
      window.clearTimeout(previewTimer);
      if (previewUrl) URL.revokeObjectURL(previewUrl);
      sheet.remove();
      return;
    }
    if (ev.target.matches("[data-export-share]")) {
      await shareExport(
        sheet.querySelector('input[name="export-format"]:checked')?.value,
        sheet.querySelector('input[name="export-currency"]:checked')?.value || "USD"
      );
      return;
    }
    if (ev.target.matches("[data-export-secure]")) {
      await shareSecurely(
        sheet.querySelector('input[name="export-format"]:checked')?.value || "pdf",
        sheet.querySelector('input[name="export-currency"]:checked')?.value || "USD",
        readExportPdfOpts(sheet, latest)
      );
      return;
    }
    if (!ev.target.matches("[data-export-go]")) return;
    const kind = sheet.querySelector('input[name="export-format"]:checked')?.value || "pdf";
    const currency = sheet.querySelector('input[name="export-currency"]:checked')?.value || "USD";
    const pdfOpts = readExportPdfOpts(sheet, latest);
    window.clearTimeout(previewTimer);
    if (previewUrl) URL.revokeObjectURL(previewUrl);
    sheet.remove();
    if (kind === "pdf") exportPdf(pdfOpts);
    if (kind === "csv") exportCsv();
    if (kind === "excel") exportExcel();
    if (kind === "card-summary") await exportPhotoCard("summary", currency);
    if (kind === "card-full") await exportPhotoCard("full", currency);
  });
}

function openAuthModal(reason = "login") {
  authModalReason = reason;
  renderAuthModal();
}

function closeAuthModal() {
  authModalReason = "";
  const el = document.querySelector("[data-auth-modal]");
  if (el) el.remove();
}

/** The words for one list, such as the USA's income. */
function lineWords(kind) {
  const { country, type } = kindParts(kind) || { country: "IN", type: "expense" };
  const [name, place, sign] = [homeName(country), inHome(country), MONEY.get(currencyOf(country)).symbol.trim()];
  const words = (noun, blurbAdd, blurbEdit, more = {}) => ({
    titleAdd: `Add ${noun}`, titleEdit: `Edit ${noun}`, deleteTitle: `Delete ${noun}?`, submitAdd: `Add ${noun}`, submitEdit: "Save changes",
    blurbAdd, blurbEdit, defaultCategory: "other", currency: currencyOf(country), country, amountHint: `Amount in ${sign}`, eyebrow: `${name} transactions`, ...more,
  });
  return {
    expense: () => words("expense", `Saved to ${place} for this year.`, "Change the description, category or amount."),
    income: () => words("income", `Salary, refunds and anything else that came in from ${place} this year.`, "Change this income.", { defaultCategory: "income" }),
    invest: () => words("investment", `Money you invested in ${place}, in ${sign}.`, "Change this investment.", { eyebrow: "Investments" }),
    // Fixed costs in the USA are kept by the year, and everywhere else by the month.
    fixed: () => words(`${name} fixed cost`, country === "US" ? `Yearly membership or dues in ${sign}.` : `Monthly recurring fee in ${sign} (Wi‑Fi, rent, subscriptions).`, `Change this ${country === "US" ? "yearly" : "monthly"} cost.`,
      { submitAdd: "Add fixed cost", defaultCategory: "fixed", amountHint: `${country === "US" ? "Yearly" : "Monthly"} amount in ${sign}`, eyebrow: "Fixed costs" }),
  }[type]();
}
/** How a change to a list is written down: "USA expense", or for the first home only "expense". */
function lineName(kind, year) {
  const { country, type } = kindParts(kind);
  const what = { expense: "expense", income: "income", invest: "investment", fixed: "fixed cost" }[type];
  const plain = country === homesOf(state)[0] && (type === "expense" || type === "income");
  return `${plain ? "" : `${homeName(country)} `}${what}${type === "fixed" ? ` (${year.id})` : ""}`;
}

const txnListForKind = (kind, year = activeYear()) => listOfKind(year, kind);

function bringCandidatesForActive() {
  const year = activeYear();
  const kind = activeTxnKind();
  return priorYearsWithLines(state.years, year.id, kind, txnListForKind);
}

function closeBringFromPriorSheet() {
  bringSheet = null;
  document.getElementById("bring-from-prior-host")?.remove();
}

function openBringFromPriorSheet() {
  if (viewer()) {
    openAuthModal("login");
    return toast("Sign in to make changes");
  }
  const candidates = bringCandidatesForActive();
  const sourceYearId = defaultBringSourceYearId(candidates);
  if (!sourceYearId) return toast("Nothing to bring from an earlier year");
  const kind = activeTxnKind();
  const sourceYear = state.years[sourceYearId];
  const sourceList = txnListForKind(kind, sourceYear) || [];
  const targetList = txnListForKind(kind) || [];
  const { importable } = filterNewTxnLines(sourceList, targetList);
  bringSheet = {
    sourceYearId,
    selectedIds: new Set(importable.map((r) => String(r.id))),
    includeAmounts: false,
  };
  renderBringFromPriorSheet();
}

function renderBringFromPriorSheet() {
  if (!bringSheet) return;
  const year = activeYear();
  const kind = activeTxnKind();
  const candidates = bringCandidatesForActive();
  if (!candidates.length) {
    closeBringFromPriorSheet();
    return toast("Nothing to bring from an earlier year");
  }
  let sourceYearId = bringSheet.sourceYearId;
  if (!candidates.some((c) => c.id === sourceYearId)) {
    sourceYearId = defaultBringSourceYearId(candidates);
    bringSheet.sourceYearId = sourceYearId;
  }
  const sourceYear = state.years[sourceYearId];
  const sourceList = txnListForKind(kind, sourceYear) || [];
  const targetList = txnListForKind(kind) || [];
  const { importable } = filterNewTxnLines(sourceList, targetList);
  const importableIds = new Set(importable.map((r) => String(r.id)));
  const money = moneyIn(currencyOf(txnCountry));
  const countryLabel = homeName(txnCountry);
  const typeLabel = txnTypeLabel();
  const selectedCount = [...bringSheet.selectedIds].filter((id) =>
    importableIds.has(id)
  ).length;

  let host = document.getElementById("bring-from-prior-host");
  if (!host) {
    host = document.createElement("div");
    host.id = "bring-from-prior-host";
    host.className = "txn-modal-host bring-from-prior-modal";
    host.dataset.bringFromPrior = "1";
    document.body.appendChild(host);
  }

  const rows = sourceList
    .map((row) => {
      const id = String(row.id);
      const already = !importableIds.has(id);
      const checked =
        !already && bringSheet.selectedIds.has(id) ? "checked" : "";
      const disabledAttr = already ? "disabled" : "";
      const muted = already ? "is-muted" : "";
      return `<label class="bring-line ${muted}">
        <input type="checkbox" data-action="bring-line-toggle" data-line-id="${escapeAttr(id)}" ${checked} ${disabledAttr} />
        <span class="bring-line-copy">
          <strong>${escapeHtml(row.label || "Untitled")}</strong>
          <span class="muted">${escapeHtml(row.category || "other")}${
            already ? ` · already in ${escapeHtml(year.id)}` : ""
          }</span>
        </span>
        <span class="bring-line-amt num">${money(Number(row.amount) || 0)}</span>
      </label>`;
    })
    .join("");

  host.innerHTML = `
    <div class="auth-backdrop" data-action="bring-from-prior-dismiss"></div>
    <div class="auth-card txn-add-card bring-from-prior-card" role="dialog" aria-modal="true" aria-labelledby="bring-from-prior-title">
      <p class="eyebrow">${escapeHtml(countryLabel)} · ${escapeHtml(typeLabel)}</p>
      <h3 id="bring-from-prior-title">Bring from an earlier year</h3>
      <p class="muted">Choose the transactions to add to ${escapeHtml(year.label)}. Amounts stay 0 unless you include them.</p>
      <label class="field">
        <span>From year</span>
        <select data-action="bring-source-year" aria-label="From year">
          ${candidates
            .map(
              (c) =>
                `<option value="${escapeAttr(c.id)}" ${
                  c.id === sourceYearId ? "selected" : ""
                }>${escapeHtml(c.label || c.id)}</option>`
            )
            .join("")}
        </select>
      </label>
      <div class="bring-presets" role="group" aria-label="Selection presets">
        <button type="button" class="ghost" data-action="bring-select-all">All</button>
        <button type="button" class="ghost" data-action="bring-select-none">None</button>
      </div>
      <div class="bring-line-list" role="group" aria-label="Transactions from the earlier year">
        ${rows || `<p class="muted">No transactions in ${escapeHtml(sourceYearId)}.</p>`}
      </div>
      <label class="bring-amounts-toggle">
        <input type="checkbox" data-action="bring-include-amounts" ${
          bringSheet.includeAmounts ? "checked" : ""
        } />
        <span>Copy the amounts too</span>
      </label>
      <div class="auth-actions">
        <button type="button" class="ghost" data-action="bring-from-prior-dismiss">Cancel</button>
        <button type="button" class="primary" data-action="bring-from-prior-confirm" ${
          selectedCount ? "" : "disabled"
        }>Bring ${plural(selectedCount, "transaction")}</button>
      </div>
    </div>
  `;
  applyDataCss(host);

  // Bind on the host — modal sits outside #app.
  if (!host.dataset.bound) {
    host.dataset.bound = "1";
    host.addEventListener("click", (e) => {
      const el = e.target.closest("[data-action]");
      if (!el || !host.contains(el)) return;
      const action = el.dataset.action;
      if (action === "bring-from-prior-dismiss") {
        e.preventDefault();
        closeBringFromPriorSheet();
        return;
      }
      if (action === "bring-from-prior-confirm") {
        e.preventDefault();
        confirmBringFromPrior();
        return;
      }
      if (action === "bring-select-all") {
        e.preventDefault();
        if (!bringSheet) return;
        const k = activeTxnKind();
        const src = state.years[bringSheet.sourceYearId];
        const list = txnListForKind(k, src) || [];
        const target = txnListForKind(k) || [];
        const { importable } = filterNewTxnLines(list, target);
        bringSheet.selectedIds = new Set(importable.map((r) => String(r.id)));
        renderBringFromPriorSheet();
        return;
      }
      if (action === "bring-select-none") {
        e.preventDefault();
        if (!bringSheet) return;
        bringSheet.selectedIds = new Set();
        renderBringFromPriorSheet();
      }
    });
    host.addEventListener("change", (e) => {
      const t = e.target;
      if (!(t instanceof HTMLElement)) return;
      const action = t.dataset.action;
      if (!bringSheet) return;
      if (action === "bring-source-year") {
        bringSheet.sourceYearId = t.value;
        const k = activeTxnKind();
        const src = state.years[bringSheet.sourceYearId];
        const list = txnListForKind(k, src) || [];
        const target = txnListForKind(k) || [];
        const { importable } = filterNewTxnLines(list, target);
        bringSheet.selectedIds = new Set(importable.map((r) => String(r.id)));
        renderBringFromPriorSheet();
        return;
      }
      if (action === "bring-include-amounts") {
        bringSheet.includeAmounts = Boolean(t.checked);
        return;
      }
      if (action === "bring-line-toggle") {
        const id = String(t.dataset.lineId || "");
        if (!id) return;
        if (t.checked) bringSheet.selectedIds.add(id);
        else bringSheet.selectedIds.delete(id);
        renderBringFromPriorSheet();
      }
    });
  }
}

function confirmBringFromPrior() {
  if (!bringSheet || viewer()) return;
  const kind = activeTxnKind();
  const sourceYear = state.years[bringSheet.sourceYearId];
  if (!sourceYear) return;
  const sourceList = txnListForKind(kind, sourceYear) || [];
  const targetList = txnListForKind(kind);
  if (!targetList) return;
  const checked = sourceList.filter((r) =>
    bringSheet.selectedIds.has(String(r.id))
  );
  const { importable, skipped } = filterNewTxnLines(checked, targetList);
  const clones = copyTxnLines(importable, {
    includeAmounts: bringSheet.includeAmounts,
  });
  targetList.push(...clones);
  const countryLabel = homeName(txnCountry);
  const typeLabel = txnTypeLabel().toLowerCase();
  const srcId = bringSheet.sourceYearId;
  persist(
    `Brought ${clones.length} ${countryLabel} ${typeLabel} from ${srcId}`
  );
  let msg = `${plural(clones.length, "transaction")} added from ${srcId}`;
  if (skipped) msg += ` · ${plural(skipped, "copy", "copies")} skipped`;
  toast(msg);
  closeBringFromPriorSheet();
  render();
}

function findTxnItem(kind, id) {
  const list = txnListForKind(kind);
  return list?.find((x) => x.id === id) || null;
}

function closeTxnAddModal() {
  document.querySelector("[data-txn-add-modal]")?.remove();
}

function closeTxnDeleteModal() {
  document.querySelector("[data-txn-delete-modal]")?.remove();
}

function closeCategoryModal() {
  document.querySelector("[data-category-add-modal]")?.remove();
}

function closeZakatAssetModal() {
  document.querySelector("[data-zakat-asset-modal]")?.remove();
}

function closeZakatDeleteModal() {
  document.querySelector("[data-zakat-delete-modal]")?.remove();
}

function closeTxnModals() {
  closeTxnAddModal();
  closeTxnDeleteModal();
  closeCategoryModal();
  closeZakatAssetModal();
  closeZakatDeleteModal();
}

/** Owner modal: pick transaction type + type a new category name. */
function openAddCategoryModal() {
  if (!canManageCategories()) {
    openAuthModal("login");
    toast(viewer() ? "Sign in to make changes" : "Only the Owner can add categories");
    return;
  }
  closeTxnModals();
  const defaultType =
    tab === "zakat"
      ? "zakat"
      : txnType === "income" || txnType === "invest" || txnType === "fixed"
        ? txnType
        : "expense";
  const host = document.createElement("div");
  host.dataset.categoryAddModal = "1";
  host.className = "txn-modal-host";
  host.innerHTML = `
    <div class="auth-backdrop" data-action="category-add-dismiss"></div>
    <div class="auth-card txn-add-card" role="dialog" aria-modal="true" aria-labelledby="category-add-title">
      <p class="eyebrow">Categories</p>
      <h2 id="category-add-title">Add category</h2>
      <p class="muted">Choose the type, then enter a category name. It appears in that type’s list (A–Z).</p>
      <form class="auth-form txn-add-form" data-category-add-form>
        <label class="field">
          <span>Category type</span>
          <select data-category-add="type" required>
            <option value="expense" ${defaultType === "expense" ? "selected" : ""}>Expenses</option>
            <option value="income" ${defaultType === "income" ? "selected" : ""}>Income</option>
            <option value="invest" ${defaultType === "invest" ? "selected" : ""}>Investments</option>
            <option value="fixed" ${defaultType === "fixed" ? "selected" : ""}>Fixed expenses</option>
            <option value="zakat" ${defaultType === "zakat" ? "selected" : ""}>Zakat assets</option>
          </select>
        </label>
        <label class="field">
          <span>Category name</span>
          <input data-category-add="label" type="text" maxlength="80" placeholder="e.g. Pet care" required autofocus autocomplete="off" />
        </label>
        <p class="banner warn-banner txn-add-error" data-category-add-error hidden></p>
        <div class="auth-actions">
          <button type="submit" class="primary">Add category</button>
          <button type="button" data-action="category-add-dismiss">Cancel</button>
        </div>
      </form>
    </div>
  `;
  applyDataCss(host);
  document.body.appendChild(host);

  const typeSelect = host.querySelector('[data-category-add="type"]');
  const labelInput = host.querySelector('[data-category-add="label"]');
  const errEl = host.querySelector("[data-category-add-error]");
  const showFormError = (msg) => {
    errEl.hidden = false;
    errEl.textContent = msg;
    errEl.removeAttribute("hidden");
  };
  const clearFormError = () => {
    errEl.textContent = "";
    errEl.hidden = true;
    errEl.setAttribute("hidden", "");
  };
  clearFormError();

  host.addEventListener("click", (e) => {
    if (e.target.closest("[data-action='category-add-dismiss']")) {
      e.preventDefault();
      closeCategoryModal();
    }
  });

  host.querySelector("form").addEventListener("submit", (e) => {
    e.preventDefault();
    clearFormError();
    if (!canManageCategories()) {
      showFormError("Only owners can add categories");
      return;
    }
    const parsed = parseCustomCategoryForm({
      type: typeSelect.value,
      label: labelInput.value,
      customCategories: state.customCategories,
    });
    if (!parsed.ok) {
      showFormError(parsed.error);
      labelInput.focus();
      return;
    }
    state.customCategories = state.customCategories || {
      expense: [],
      income: [],
      invest: [],
      fixed: [],
      zakat: [],
    };
    if (!Array.isArray(state.customCategories.zakat)) state.customCategories.zakat = [];
    state.customCategories[parsed.bucket] = [
      ...(state.customCategories[parsed.bucket] || []),
      parsed.category,
    ];
    persist(`Added category: ${parsed.category.label}`);
    closeCategoryModal();
    toast(`Category “${parsed.category.label}” added`);
    render();
  });

  labelInput.focus();
}

function zakatAssetsList(year) {
  if (!Array.isArray(year.zakatAssets)) year.zakatAssets = [];
  return year.zakatAssets;
}

function findZakatAsset(year, { id = "", category = "" } = {}) {
  const list = zakatAssetsList(year);
  if (id) {
    const byId = list.find((r) => r.id === id);
    if (byId) return byId;
  }
  if (category) return list.find((r) => r.category === category) || null;
  return null;
}

function upsertZakatAsset(year, patch) {
  const list = zakatAssetsList(year);
  const category = String(patch.category || "").trim();
  if (!category) return null;
  const currency = MONEY.has(patch.currency) ? patch.currency : "USD";
  const country = isHome(patch.country) ? patch.country : "US";
  let idx = -1;
  // Only the same row is replaced: someone can own two kinds of gold.
  if (patch.id) idx = list.findIndex((r) => r.id === patch.id);
  const grams = Number(patch.grams);
  const liveRate = Number(patch.liveRatePerGram);
  const adjRaw = patch.adjustedRatePerGram;
  const adjNum = Number(adjRaw);
  const pctRaw = Number(patch.adjustPercent);
  const karat =
    zakatMetal(category) === "gold" ? normalizeGoldKarat(patch.karat || "24") : "";
  const next = {
    id: patch.id || (idx >= 0 ? list[idx].id : uid()),
    category,
    label: String(patch.label || "").trim(),
    amount: Number(patch.amount) || 0,
    currency,
    country,
    notes: String(patch.notes || "").trim(),
    manual: true,
    grams: Number.isFinite(grams) && grams > 0 ? grams : 0,
    liveRatePerGram: Number.isFinite(liveRate) && liveRate > 0 ? liveRate : 0,
    adjustedRatePerGram:
      adjRaw === null ||
      adjRaw === undefined ||
      adjRaw === "" ||
      !Number.isFinite(adjNum)
        ? null
        : adjNum,
    adjustPercent:
      Number.isFinite(pctRaw) && pctRaw >= 0 && pctRaw <= 100 ? pctRaw : null,
    karat,
    counts: zakatCounts(patch.counts),
    // New from today: 401(k), IRA and crypto have their own rows, so this one leaves them out.
    ...(idx < 0 && category === ZAKAT_LUMP_INVEST.id ? { apart: true } : {}),
  };
  const tax = AFTER_TAX.has(category) ? zakatTax(patch.taxPct) : null;
  const penalty = AFTER_TAX.has(category) ? zakatPenalty(patch.penaltyPct) : null;
  if (idx >= 0) list[idx] = { ...list[idx], ...next };
  else list.push(next);
  const saved = list[idx >= 0 ? idx : list.length - 1];
  for (const [key, value] of [["taxPct", tax], ["penaltyPct", penalty]]) {
    if (value === null) delete saved[key];
    else saved[key] = value;
  }
  return saved;
}

function clearZakatAsset(year, { id = "", category = "" } = {}) {
  year.zakatAssets = (year.zakatAssets || []).filter((r) => {
    if (id) return r.id !== id;
    return r.category !== category;
  });
}

/** @param {{ item?: object, row?: object } | undefined} opts */
function openZakatAssetModal(opts = {}) {
  if (viewer()) {
    openAuthModal("login");
    toast("Sign in to make changes");
    return;
  }
  closeTxnModals();
  closeZakatDeleteModal();
  const year = activeYear();
  const existing =
    opts.item ||
    (opts.row?.id || opts.row?.category
      ? findZakatAsset(year, { id: opts.row.id, category: opts.row.category })
      : null);
  const editing = Boolean(existing?.id || opts.row);
  const seed = existing || {
    category: opts.row?.category || "gold",
    label: opts.row?.label || "",
    amount: opts.row ? Number(opts.row.amount) || 0 : 0,
    // A filled-in value is worked out in the currency on show.
    currency: (opts.row?.manual && opts.row.currency) || zakatCurrency,
    country: opts.row?.country || homeWith(zakatCurrency),
    notes: opts.row?.manual ? String(opts.row.notes || "") : "",
    grams: opts.row?.grams || 0,
    liveRatePerGram: opts.row?.liveRatePerGram || 0,
    adjustedRatePerGram: opts.row?.adjustedRatePerGram ?? null,
    adjustPercent: opts.row?.adjustPercent ?? null,
    karat: opts.row?.karat || "24",
  };
  const customs = state.customCategories?.zakat || [];
  const cats = [...defaultZakatCategories(), ZAKAT_LUMP_INVEST, ...customs];
  const seen = new Set();
  const options = cats.filter((c) => {
    if (!c?.id || seen.has(c.id)) return false;
    seen.add(c.id);
    return true;
  });
  if (seed.category && !options.some((c) => c.id === seed.category)) {
    options.unshift({
      id: seed.category,
      label: seed.label || seed.category,
    });
  }
  const cur = MONEY.has(seed.currency) ? seed.currency : "USD";
  const cty = isHome(seed.country) ? seed.country : homeWith(cur);
  const seedKarat = normalizeGoldKarat(seed.karat || "24");
  const seedLive = Number(seed.liveRatePerGram) || 0;
  const seedAdj =
    seed.adjustedRatePerGram === null || seed.adjustedRatePerGram === undefined
      ? ""
      : String(seed.adjustedRatePerGram);
  let seedPct = seed.adjustPercent;
  if (
    (seedPct === null || seedPct === undefined) &&
    seedLive > 0 &&
    seedAdj !== ""
  ) {
    seedPct = percentOfLiveRate(seedLive, seedAdj);
  }
  const pctPreset =
    seedPct !== null &&
    seedPct !== undefined &&
    LIVE_RATE_PERCENT_PRESETS.some((p) => Math.abs(p - Number(seedPct)) < 0.01)
      ? String(Math.round(Number(seedPct)))
      : seedAdj !== ""
        ? "custom"
        : "";
  const karatOptions = GOLD_KARATS.map(
    (k) =>
      `<option value="${escapeAttr(k.id)}" ${k.id === seedKarat ? "selected" : ""}>${escapeHtml(k.label)}</option>`
  ).join("");
  const pctOptions = [
    `<option value="" ${pctPreset === "" ? "selected" : ""}>Use the rate as it is</option>`,
    ...LIVE_RATE_PERCENT_PRESETS.map(
      (p) =>
        `<option value="${p}" ${pctPreset === String(p) ? "selected" : ""}>${p}% of the rate</option>`
    ),
    `<option value="custom" ${pctPreset === "custom" ? "selected" : ""}>Custom rate…</option>`,
  ].join("");

  const host = document.createElement("div");
  host.dataset.zakatAssetModal = "1";
  if (existing?.id) host.dataset.zakatEditId = existing.id;
  if (seedLive > 0) {
    // Back-compute 24K so karat changes stay consistent when editing.
    const purity =
      GOLD_KARATS.find((g) => g.id === seedKarat)?.purity || 1;
    host.dataset.rate24k = String(Number((seedLive / purity).toFixed(4)));
  }
  host.className = "txn-modal-host";
  host.innerHTML = `
    <div class="auth-backdrop" data-action="zakat-asset-dismiss"></div>
    <div class="auth-card txn-add-card zakat-asset-card" role="dialog" aria-modal="true" aria-labelledby="zakat-asset-title">
      <p class="eyebrow">Household · Zakat</p>
      <h2 id="zakat-asset-title">${editing ? "Edit asset" : "Add asset"}</h2>
      <p class="muted zakat-asset-lead">${
        editing
          ? "Update this zakatable asset."
          : "Something you own that zakat is due on. Gold and silver are worked out by weight."
      }</p>
      <form class="auth-form txn-add-form" data-zakat-asset-form>
        <div class="zakat-asset-basics">
          <label class="field">
            <span>Category</span>
            <select data-zakat-asset="category" required>
              ${[...ZAKAT_GROUPS, { id: "", label: "Your own" }]
                .map((g) => {
                  const inGroup = options.filter((c) => (zakatCategory(c.id)?.group || (c.id === ZAKAT_LUMP_INVEST.id ? "invest" : "")) === g.id);
                  return inGroup.length
                    ? `<optgroup label="${escapeAttr(g.label)}">${inGroup
                        .map((c) => `<option value="${escapeAttr(c.id)}" ${c.id === seed.category ? "selected" : ""}>${escapeHtml(c.label)}</option>`)
                        .join("")}</optgroup>`
                    : "";
                })
                .join("")}
            </select>
          </label>
          <label class="field">
            <span>Currency</span>
            <select data-zakat-asset="currency" required>
              ${[...new Set([...currenciesOf(state), cur])].map((code) => `<option value="${code}" ${code === cur ? "selected" : ""}>${code}</option>`).join("")}
            </select>
          </label>
          <label class="field">
            <span>Country</span>
            <select data-zakat-asset="country" required>
              ${[...new Set([...homesOf(state), cty])].map((code) => `<option value="${code}" ${code === cty ? "selected" : ""}>${escapeHtml(homeName(code))}</option>`).join("")}
            </select>
          </label>
        </div>

        <p class="muted zakat-rule" data-zakat-rule></p>
        <div class="zakat-metal-calc" data-zakat-metal-calc hidden>
          <p class="zakat-metal-calc-label">Worked out by weight</p>
          <div class="zakat-metal-stack">
            <label class="field zakat-metal-karat" data-zakat-karat-field>
              <span>Karat</span>
              <select data-zakat-asset="karat" aria-label="Gold karat">
                ${karatOptions}
              </select>
            </label>
            <div class="field zakat-metal-rate">
              <span>Rate per gram <em class="field-hint" data-zakat-rate-age>${seedLive > 0 ? "as saved" : ""}</em></span>
              <input data-zakat-asset="live-rate" type="number" inputmode="decimal" step="0.0001" min="0" value="${seedLive || ""}" readonly aria-label="Rate per gram" />
              <button type="button" class="ghost zakat-metal-fetch" data-action="zakat-fetch-metal">Look up today’s price</button>
              <p class="field-hint-text" data-zakat-rate-hint></p>
            </div>
            <div class="zakat-metal-pair">
              <label class="field">
                <span>Total grams</span>
                <input data-zakat-asset="grams" type="number" inputmode="decimal" step="0.01" min="0" value="${Number(seed.grams) || ""}" />
              </label>
              <label class="field is-derived">
                <span>Calculated amount</span>
                <input data-zakat-asset="calc-amount" type="text" readonly tabindex="-1" />
                <p class="field-hint-text">Grams × rate</p>
              </label>
            </div>
            <div class="zakat-metal-pair">
              <label class="field">
                <span>Adjust the rate <em class="field-hint">optional</em></span>
                <select data-zakat-asset="adjust-pct" aria-label="Percent of the rate">
                  ${pctOptions}
                </select>
              </label>
              <label class="field">
                <span>Adjusted rate / gram</span>
                <input data-zakat-asset="adjust-rate" type="number" inputmode="decimal" step="0.0001" min="0" value="${escapeAttr(seedAdj)}" ${pctPreset && pctPreset !== "custom" ? "readonly" : ""} />
                <p class="field-hint-text">A part of the rate, or your own</p>
              </label>
            </div>
            <label class="field is-derived zakat-metal-final">
              <span>Final value</span>
              <input data-zakat-asset="final-amount" type="text" readonly tabindex="-1" />
              <p class="field-hint-text">Saved amount · grams × rate</p>
            </label>
          </div>
        </div>

        <label class="field" data-zakat-plain-amount>
          <span>Value</span>
          <input data-zakat-asset="amount" type="number" inputmode="decimal" step="0.01" min="0" value="${Number(seed.amount) || 0}" required />
        </label>
        <label class="field" data-zakat-counts-field>
          <span>How much of it counts</span>
          <select data-zakat-asset="counts"></select>
        </label>
        <fieldset class="zakat-cash-out" data-zakat-cash-out hidden>
          <legend>If you cashed it out today</legend>
          <p class="muted">Many scholars count only what you would keep. Fill these in to count the value after tax and the penalty; leave them empty to use the share above.</p>
          <div class="zakat-metal-pair">
            <label class="field"><span>Tax (%)</span>
              <input data-zakat-asset="tax" type="number" inputmode="decimal" step="0.1" min="0" max="60" value="${escapeAttr(seed.taxPct ?? "")}" placeholder="e.g. 22" /></label>
            <label class="field"><span>Early-withdrawal penalty (%)</span>
              <input data-zakat-asset="penalty" type="number" inputmode="decimal" step="0.1" min="0" max="50" value="${escapeAttr(seed.penaltyPct ?? "")}" placeholder="e.g. 10" /></label>
          </div>
          <p class="field-hint-text" data-zakat-cash-out-note></p>
        </fieldset>
        <label class="field">
          <span>Notes <em class="field-hint">optional</em></span>
          <input data-zakat-asset="notes" type="text" maxlength="200" placeholder="Optional" value="${escapeAttr(seed.notes || "")}" autocomplete="off" />
        </label>
        <div class="auth-actions">
          <button type="submit" class="primary">${editing ? "Save changes" : "Save"}</button>
          <button type="button" data-action="zakat-asset-dismiss">Cancel</button>
        </div>
      </form>
    </div>
  `;
  applyDataCss(host);
  document.body.appendChild(host);

  const categorySelect = host.querySelector('[data-zakat-asset="category"]');
  const currencySelect = host.querySelector('[data-zakat-asset="currency"]');
  const countrySelect = host.querySelector('[data-zakat-asset="country"]');
  const karatSelect = host.querySelector('[data-zakat-asset="karat"]');
  const liveRateInput = host.querySelector('[data-zakat-asset="live-rate"]');
  const gramsInput = host.querySelector('[data-zakat-asset="grams"]');
  const calcAmountInput = host.querySelector('[data-zakat-asset="calc-amount"]');
  const adjustPctSelect = host.querySelector('[data-zakat-asset="adjust-pct"]');
  const adjustRateInput = host.querySelector('[data-zakat-asset="adjust-rate"]');
  const finalAmountInput = host.querySelector('[data-zakat-asset="final-amount"]');
  const plainAmountWrap = host.querySelector("[data-zakat-plain-amount]");
  const plainAmountInput = host.querySelector('[data-zakat-asset="amount"]');
  const metalCalc = host.querySelector("[data-zakat-metal-calc]");
  const karatField = host.querySelector("[data-zakat-karat-field]");
  const rateHint = host.querySelector("[data-zakat-rate-hint]");
  const rateAge = host.querySelector("[data-zakat-rate-age]");
  const fetchBtn = host.querySelector("[data-action='zakat-fetch-metal']");

  const moneyLabel = (n, currency) => {
    const v = Number(n) || 0;
    return moneyIn(currency)(v);
  };

  const syncCurrencyCountry = () => {
    const [currency, country] = [currencySelect.value, countrySelect.value];
    const home = homeWith(currency);
    // A currency none of the household's countries use leaves the country as it is.
    if (currencyOf(country) !== currency && currencyOf(home) === currency) countrySelect.value = home;
  };

  const applyAdjustFromPercent = () => {
    const live = Number(liveRateInput.value) || 0;
    const pctVal = adjustPctSelect.value;
    if (!pctVal) {
      adjustRateInput.value = "";
      adjustRateInput.readOnly = true;
      return;
    }
    if (pctVal === "custom") {
      adjustRateInput.readOnly = false;
      return;
    }
    if (live <= 0) {
      adjustRateInput.value = "";
      adjustRateInput.readOnly = true;
      return;
    }
    const next = adjustedRateFromPercent(live, pctVal);
    adjustRateInput.value = next === null ? "" : String(next);
    adjustRateInput.readOnly = true;
  };

  /** Gold saved with a value and no weight keeps that value until grams are typed. */
  const unweighed = isMetalZakatCategory(seed.category) && !(Number(seed.grams) > 0) ? Number(seed.amount) || 0 : 0;

  const refreshMetalMath = () => {
    const currency = currencySelect.value;
    const live = Number(liveRateInput.value) || 0;
    const grams = Number(gramsInput.value) || 0;
    const adjRaw = adjustRateInput.value.trim();
    const calc = metalCalculatedAmount({ grams, liveRatePerGram: live });
    const final = metalFinalAmount({
      grams,
      liveRatePerGram: live,
      adjustedRatePerGram: adjRaw === "" ? null : adjRaw,
    });
    calcAmountInput.value = moneyLabel(calc, currency);
    finalAmountInput.value = moneyLabel(grams > 0 ? final : unweighed, currency);
    const unit = MONEY.get(currency).symbol.trim();
    const karat =
      zakatMetal(categorySelect.value) === "gold"
        ? `${normalizeGoldKarat(karatSelect.value)}K · `
        : "";
    rateHint.textContent = live
      ? `${karat}${unit} / gram`
      : `Look up today’s price in ${unit} a gram`;
  };

  const countsSelect = host.querySelector('[data-zakat-asset="counts"]');
  const taxInput = host.querySelector('[data-zakat-asset="tax"]');
  const penaltyInput = host.querySelector('[data-zakat-asset="penalty"]');
  const syncCashOut = () => {
    const [tax, penalty] = [zakatTax(taxInput.value), zakatPenalty(penaltyInput.value)];
    const on = AFTER_TAX.has(categorySelect.value) && (tax !== null || penalty !== null);
    countsSelect.disabled = on;
    host.querySelector("[data-zakat-cash-out-note]").textContent = on ? `${Math.max(0, Math.round((100 - (tax || 0) - (penalty || 0)) * 100) / 100)}% of the value counts.` : "";
  };
  taxInput.addEventListener("input", syncCashOut);
  penaltyInput.addEventListener("input", syncCashOut);
  const syncRule = () => {
    const known = zakatCategory(categorySelect.value);
    host.querySelector("[data-zakat-rule]").textContent = known?.rule || "";
    host.querySelector("[data-zakat-counts-field]").hidden = Boolean(known?.owed || known?.rate);
    host.querySelector("[data-zakat-cash-out]").hidden = !AFTER_TAX.has(categorySelect.value);
    syncCashOut();
    const own = categorySelect.value === seed.category ? zakatCounts(seed.counts) : null;
    const usual = known?.longTerm ? normalizeZakatRules(year.zakatRules)?.longTerm ?? 100 : 100;
    const choices = [...new Set([100, 75, 50, 30, 25, 0, ...(own === null ? [] : [own])])].sort((a, b) => b - a);
    countsSelect.innerHTML =
      `<option value="">${known?.longTerm ? `Your rule for long-term shares (${usual}%)` : "All of it"}</option>` +
      choices.map((n) => `<option value="${n}" ${n === own ? "selected" : ""}>${n === 0 ? "None of it" : `${n}%`}</option>`).join("");
  };

  const syncMetalMode = () => {
    syncRule();
    const metal = isMetalZakatCategory(categorySelect.value);
    metalCalc.hidden = !metal;
    plainAmountWrap.hidden = metal;
    plainAmountInput.required = !metal;
    karatField.hidden = zakatMetal(categorySelect.value) !== "gold";
    if (metal) refreshMetalMath();
  };

  const applyKaratToLive = () => {
    const rate24 = Number(host.dataset.rate24k) || 0;
    if (rate24 <= 0 || zakatMetal(categorySelect.value) !== "gold") return;
    liveRateInput.value = String(rateForKarat(rate24, karatSelect.value));
    applyAdjustFromPercent();
    refreshMetalMath();
  };

  /** What the price in the form is for. Another metal or currency needs its own. */
  let pricedFor = "";
  let looking = false;
  let lookUps = 0;
  const priceKey = () => `${zakatMetal(categorySelect.value)} ${currencySelect.value}`;
  const dropOldPrice = () => {
    if (pricedFor === priceKey()) return;
    const had = Number(liveRateInput.value) > 0;
    pricedFor = priceKey();
    host.dataset.rate24k = "";
    rateAge.textContent = "";
    liveRateInput.value = "";
    if (adjustPctSelect.value === "custom") adjustPctSelect.value = "";
    applyAdjustFromPercent();
    if ((had || looking) && isMetalZakatCategory(categorySelect.value)) void lookUpPrice();
  };
  pricedFor = priceKey();

  currencySelect.addEventListener("change", () => {
    syncCurrencyCountry();
    dropOldPrice();
    refreshMetalMath();
  });
  countrySelect.addEventListener("change", () => {
    currencySelect.value = currencyOf(countrySelect.value);
    dropOldPrice();
    refreshMetalMath();
  });
  categorySelect.addEventListener("change", () => {
    dropOldPrice();
    syncMetalMode();
  });
  karatSelect.addEventListener("change", applyKaratToLive);
  gramsInput.addEventListener("input", refreshMetalMath);
  adjustPctSelect.addEventListener("change", () => {
    applyAdjustFromPercent();
    refreshMetalMath();
  });
  adjustRateInput.addEventListener("input", () => {
    if (adjustPctSelect.value !== "custom") adjustPctSelect.value = "custom";
    adjustRateInput.readOnly = false;
    refreshMetalMath();
  });

  async function lookUpPrice() {
    const metal = zakatMetal(categorySelect.value);
    if (!metal) return;
    const mine = ++lookUps;
    looking = true;
    const currency = currencySelect.value;
    const karat = normalizeGoldKarat(karatSelect.value);
    fetchBtn.disabled = true;
    fetchBtn.textContent = "Fetching…";
    try {
      const quote = await fetchMetalRatePerGram({
        metal,
        currency,
        perDollar: rateIn(year, currency),
        karat: metal === "gold" ? karat : "24",
      });
      // Something else was chosen meanwhile, and its own price is on the way.
      if (mine !== lookUps) return;
      rateAge.textContent = "today";
      host.dataset.rate24k = String(quote.ratePerGram24k);
      liveRateInput.value = String(metal === "gold" ? rateForKarat(quote.ratePerGram24k, karatSelect.value) : quote.ratePerGram);
      applyAdjustFromPercent();
      refreshMetalMath();
      toast(
        metal === "gold"
          ? `Gold ${karat}K · ${currency} ${quote.ratePerGram}/g`
          : `Silver · ${currency} ${quote.ratePerGram}/g`
      );
    } catch (err) {
      if (mine !== lookUps) return;
      console.error("Metal rate fetch failed", err);
      toast(err?.message || "Could not look up today’s price. Try again.");
    } finally {
      if (mine === lookUps) {
        looking = false;
        fetchBtn.disabled = false;
        fetchBtn.textContent = "Look up today’s price";
      }
    }
  }
  fetchBtn.addEventListener("click", (e) => {
    e.preventDefault();
    e.stopPropagation();
    return lookUpPrice();
  });

  host.addEventListener("click", (e) => {
    if (e.target.closest("[data-action='zakat-asset-dismiss']")) {
      e.preventDefault();
      host.remove();
    }
  });

  host.querySelector("form").addEventListener("submit", (e) => {
    e.preventDefault();
    const category = categorySelect.value;
    const currency = currencySelect.value;
    const country = countrySelect.value;
    const notes = host.querySelector('[data-zakat-asset="notes"]').value;
    const label = options.find((c) => c.id === category)?.label || category;
    const metal = isMetalZakatCategory(category);
    const grams = Number(gramsInput.value) || 0;
    const live = Number(liveRateInput.value) || 0;
    const adjRaw = adjustRateInput.value.trim();
    const pctVal = adjustPctSelect.value;
    if (metal && grams > 0 && !(live > 0) && !(Number(adjRaw) > 0)) return toast("Look up today’s price first, or type your own rate per gram.");
    const amount = metal
      ? grams > 0
        ? metalFinalAmount({
            grams,
            liveRatePerGram: live,
            adjustedRatePerGram: adjRaw === "" ? null : adjRaw,
          })
        : unweighed
      : Number(plainAmountInput.value) || 0;
    const karat = zakatMetal(category) === "gold" ? normalizeGoldKarat(karatSelect.value) : "";
    let adjustPercent = null;
    if (pctVal && pctVal !== "custom") adjustPercent = Number(pctVal);
    else if (pctVal === "custom" && live > 0 && adjRaw !== "") {
      adjustPercent = percentOfLiveRate(live, adjRaw);
    }
    upsertZakatAsset(activeYear(), {
      id: existing?.id || host.dataset.zakatEditId || undefined,
      category,
      label,
      amount,
      currency,
      country,
      notes,
      grams: metal ? grams : 0,
      liveRatePerGram: metal ? live : 0,
      adjustedRatePerGram: metal && adjRaw !== "" ? Number(adjRaw) : null,
      adjustPercent: metal ? adjustPercent : null,
      karat,
      counts: countsSelect.value === "" ? null : Number(countsSelect.value),
      taxPct: taxInput.value.trim() === "" ? null : taxInput.value,
      penaltyPct: penaltyInput.value.trim() === "" ? null : penaltyInput.value,
    });
    persist(`Zakat ${label}: ${amount} ${currency}`);
    host.remove();
    toast(editing ? `Updated ${label}` : `Saved ${label}`);
    render();
  });

  syncMetalMode();
  applyAdjustFromPercent();
  refreshMetalMath();
  if (isMetalZakatCategory(categorySelect.value)) {
    gramsInput.focus();
  } else {
    plainAmountInput.focus();
    if (editing) plainAmountInput.select();
  }
}

/** Another row of the same kind, so deleting this one brings no filled-in value back. */
const zakatHasTwin = (year, row) => Boolean(row?.id) && zakatAssetsList(year).some((r) => r.category === row.category && r.id !== row.id);

function openZakatDeleteModal(row) {
  if (!row?.category) return;
  if (viewer()) {
    openAuthModal("login");
    toast("Sign in to make changes");
    return;
  }
  closeTxnModals();
  closeZakatDeleteModal();
  const year = activeYear();
  const stored = findZakatAsset(year, { id: row.id, category: row.category });
  const host = document.createElement("div");
  host.dataset.zakatDeleteModal = "1";
  host.dataset.zakatDeleteCategory = row.category;
  if (stored?.id) host.dataset.zakatDeleteId = stored.id;
  host.className = "txn-modal-host";
  const label = row.label || stored?.label || row.category;
  const clearsToZero = zakatFillsItself(row.category) && !zakatHasTwin(year, stored);
  const isMetal = isMetalZakatCategory(row.category);
  host.innerHTML = `
    <div class="auth-backdrop" data-action="zakat-delete-dismiss"></div>
    <div class="auth-card txn-add-card" role="dialog" aria-modal="true" aria-labelledby="zakat-delete-title">
      <p class="eyebrow">Household · Zakat</p>
      <h2 id="zakat-delete-title">Delete asset</h2>
      <p class="muted">${
        isMetal && clearsToZero
          ? `This clears <strong>${escapeHtml(label)}</strong> to zero. You type in gold and silver yourself.`
          : clearsToZero
            ? `This clears <strong>${escapeHtml(label)}</strong> to zero. Choose “Use auto” later to fill it from earlier years again.`
            : `This deletes <strong>${escapeHtml(label)}</strong> from Zakat. You can’t undo this.`
      }</p>
      <div class="auth-actions stack-mt-16">
        <button type="button" class="primary danger" data-action="zakat-delete-confirm">Delete</button>
        <button type="button" data-action="zakat-delete-dismiss">Cancel</button>
      </div>
    </div>
  `;
  applyDataCss(host);
  document.body.appendChild(host);
  host.addEventListener("click", (e) => {
    if (e.target.closest("[data-action='zakat-delete-confirm']")) {
      e.preventDefault();
      confirmZakatDelete(row, stored);
      return;
    }
    if (e.target.closest("[data-action='zakat-delete-dismiss']")) {
      e.preventDefault();
      closeZakatDeleteModal();
    }
  });
  host.querySelector("[data-action='zakat-delete-confirm']")?.focus();
}

function confirmZakatDelete(row, stored) {
  if (viewer()) {
    closeZakatDeleteModal();
    toast("Sign in to make changes");
    return;
  }
  const year = activeYear();
  const label = row?.label || stored?.label || row?.category || "asset";
  const category = row?.category;
  if (!category) {
    closeZakatDeleteModal();
    return;
  }
  // Built-in / auto categories: write a zero override so delete sticks
  // (clearing would restore prior-year auto-fill and look like delete failed).
  // Pure custom extras: remove the row entirely.
  if (zakatFillsItself(category) && !zakatHasTwin(year, stored)) {
    upsertZakatAsset(year, {
      id: stored?.id,
      category,
      label: row.label || stored?.label || category,
      amount: 0,
      currency:
        stored?.currency || zakatCurrency,
      country: stored?.country || homeWith(zakatCurrency),
      notes: "Cleared",
    });
    persist(`Cleared zakat ${label}`);
    toast(`Cleared ${label}`);
  } else {
    clearZakatAsset(year, { id: stored?.id, category });
    persist(`Deleted zakat ${label}`);
    toast(`Deleted ${label}`);
  }
  closeZakatDeleteModal();
  render();
}

/** Looks up the metal the nisab is measured in. Nothing about the household is sent. */
const nisabAsked = new Set();
async function priceNisab(year) {
  const metal = normalizeZakatRules(year.zakatRules)?.nisab;
  if (!metal) return;
  nisabAsked.add(`${year.id} ${metal}`);
  try {
    const { ratePerGram } = await fetchMetalRatePerGram({ metal, currency: "USD" });
    // The ledger may have been read again meanwhile, or the choice changed.
    const now = state.years[year.id];
    const rules = normalizeZakatRules(now?.zakatRules);
    if (rules?.nisab !== metal) return;
    now.zakatRules = { ...rules, pricePerGram: ratePerGram, pricedOn: new Date().toISOString().slice(0, 10) };
    persist(`Zakat ${now.id}: looked up today’s nisab price`);
    render();
  } catch {
    toast("Could not look up today's price. Try again in a moment.");
  }
}

function renderZakat(year) {
  const { available, availableIds, selectedIds, selectedYears } =
    selectedPriorYearsForZakat(year);
  const previousYear =
    selectedYears.length > 0
      ? selectedYears[selectedYears.length - 1]
      : latestPriorYear(year.id);
  const customs = state.customCategories?.zakat || [];
  const display = zakatCurrency;
  const sheet = resolveZakatSheet({
    year,
    previousYear,
    priorYears: selectedYears,
    customCategories: customs,
    displayCurrency: display,
    homes: homesOf(state),
  });
  const disabled = viewer() ? "disabled" : "";
  const money = moneyIn(display);
  const unit = MONEY.get(display).symbol.trim();
  const selectedSet = new Set(selectedIds);
  const isAllSelected =
    availableIds.length > 0 && availableIds.every((id) => selectedSet.has(id));
  const priorLabel = !availableIds.length
    ? "n/a"
    : !selectedIds.length
      ? "none selected"
      : isAllSelected && selectedIds.length > 1
        ? `all earlier years (${selectedIds.length})`
        : selectedIds.map((id) => escapeHtml(id)).join(", ");
  const categoryBtn = canManageCategories()
    ? `<button type="button" data-action="add-category">New category</button>`
    : "";
  const priorPicker =
    available.length === 0
      ? `<p class="muted zakat-prior-empty">Add earlier years to Family to choose which ones count towards cash and investments.</p>`
      : `<div class="zakat-prior-picker" role="group" aria-label="Earlier years that count">
          <div class="zakat-prior-picker-head">
            <div>
              <h2>Earlier years that count</h2>
              <p class="muted zakat-prior-picker-hint">What was left over and invested in these years is added for you. Gold and silver are only what you enter.</p>
            </div>
            <div class="zakat-prior-presets">
              <button type="button" class="ghost" data-action="zakat-prior-all" ${disabled}>All</button>
              <button type="button" class="ghost" data-action="zakat-prior-last2" ${disabled} ${availableIds.length < 1 ? "disabled" : ""}>Last 2</button>
              <button type="button" class="ghost" data-action="zakat-prior-last-to-last" ${disabled} ${availableIds.length < 2 ? "disabled" : ""} title="Every earlier year except the one just before (for 2026: 2024; for 2027: 2024 and 2025)">Last to last</button>
              <button type="button" class="ghost" data-action="zakat-prior-clear" ${disabled}>Clear</button>
            </div>
          </div>
          <div class="zakat-prior-checks">
            ${available
              .map((y) => {
                const id = String(y.id);
                const checked = selectedSet.has(id) ? "checked" : "";
                return `<label class="zakat-prior-check">
                  <input type="checkbox" data-action="zakat-prior-toggle" data-year-id="${escapeAttr(id)}" ${checked} ${disabled} />
                  <span>${escapeHtml(y.label || id)}</span>
                </label>`;
              })
              .join("")}
          </div>
        </div>`;
  // Everything someone could own is in the form; the table shows what they have.
  const shown = sheet.rows.filter((r) => r.manual || r.amountUsd || zakatAlwaysListed(r.category));
  const rules = sheet.rules || normalizeZakatRules({});
  // A new year keeps the choice of nisab but not last year's price: look it up once, after this page is drawn.
  if (rules.nisab && !rules.pricePerGram && !viewer() && canFetchLiveFx(year.id)) {
    queueMicrotask(() => nisabAsked.has(`${year.id} ${rules.nisab}`) || priceNisab(year));
  }
  const rate = `${Number((sheet.rate * 100).toFixed(3))}%`;
  const next = rules.due ? nextZakatDue(rules.due, today()) : null;
  const daysTo = next ? daysBetween(today(), next.on) : 0;
  const dueNote = next
    ? `Next: ${next.islamic ? `${escapeHtml(islamicName(next.islamic))}, ` : ""}${escapeHtml(new Date(`${next.on}T12:00:00Z`).toLocaleDateString(undefined, { day: "numeric", month: "long", year: "numeric", timeZone: "UTC" }))}, ${daysTo === 0 ? "today" : daysTo === 1 ? "tomorrow" : `in ${daysTo} days`}.`
    : "The day each year you add up what you own. An Islamic date comes about 11 days earlier each year.";
  const pick = (name, value, options, label = "") =>
    `<select data-action="zakat-rule" data-rule="${name}" ${disabled}${label ? ` aria-label="${escapeHtml(label)}"` : ""}>${options
      .map(([id, label]) => `<option value="${id}" ${String(value) === String(id) ? "selected" : ""}>${escapeHtml(label)}</option>`)
      .join("")}</select>`;
  const rulesHtml = `
    <section class="d-panel zakat-rules" aria-labelledby="zakat-rules-title">
      <h2 id="zakat-rules-title">Your rules</h2>
      <p class="muted">Scholars differ on these. Choose what your scholar teaches. Every figure below follows it.</p>
      <div class="zakat-rules-grid">
        <label class="field"><span>Least amount (nisab)</span>
          ${pick("nisab", rules.nisab, [["", "Not checked"], ["silver", `Value of ${nisabGrams(rules).silver} g of silver`], ["gold", `Value of ${nisabGrams(rules).gold} g of gold`]])}
          <small class="muted">${rules.nisab ? (sheet.nisabUsd ? `${money(sheet.nisab)}, priced ${escapeHtml(rules.pricedOn)}. <button type="button" class="linkish" data-action="zakat-nisab-price" ${disabled}>Look up again</button>` : `<button type="button" class="linkish" data-action="zakat-nisab-price" ${disabled}>Look up the price</button>`) : "Below this, no zakat is due on wealth."}</small></label>
        <label class="field"><span>Long-term shares and funds</span>
          ${pick("longTerm", rules.longTerm, [...new Set([100, 50, 30, 25, rules.longTerm])].sort((a, b) => b - a).map((n) => [n, n === 100 ? "Count all of the value" : `Count ${n}% of the value`]))}
          <small class="muted">For shares you keep for years. About a quarter is a common estimate.</small></label>
        <label class="field"><span>Weights for the nisab</span>
          ${pick("standard", rules.standard, Object.keys(NISAB_STANDARDS).map((id) => [id, id === "hanafi" ? "Hanafi" : "Rounded"]))}
          <small class="muted">${NISAB_STANDARDS[rules.standard === "rounded" ? "rounded" : "hanafi"].gold} g of gold, ${NISAB_STANDARDS[rules.standard === "rounded" ? "rounded" : "hanafi"].silver} g of silver. The Hanafi school weighs the old coins a little heavier.</small></label>
        <label class="field"><span>Your zakat year</span>
          ${pick("solar", rules.solar ? "1" : "", [["", "Lunar year, 2.5%"], ["1", "Solar year, 2.577%"]])}
          <small class="muted">A solar year is 11 days longer, so its share is a little larger.</small></label>
        <div class="field zakat-due-field"><span id="zakat-due-label">Your zakat date</span>
          <div class="zakat-due-pick" role="group" aria-labelledby="zakat-due-label">
            ${pick("dueCalendar", rules.due?.calendar || "", [["", "Not set"], ["islamic", "Islamic calendar"], ["gregorian", "Usual calendar"]], "Calendar for your zakat date")}
            ${rules.due ? pick("dueMonth", rules.due.month, (rules.due.calendar === "islamic" ? ISLAMIC_MONTHS : MONTHS).map((name, i) => [i + 1, name]), "Month of your zakat date") : ""}
            ${rules.due ? pick("dueDay", rules.due.day, Array.from({ length: rules.due.calendar === "islamic" ? 30 : 31 }, (_, i) => [i + 1, String(i + 1)]), "Day of your zakat date") : ""}
          </div>
          <small class="muted">${dueNote}</small></div>
      </div>
    </section>`;
  const rowsHtml = shown
    .map((r) => {
      const actions = disabled
        ? `<span class="txn-table-locked muted">View only</span>`
        : `<div class="txn-table-actions">
            <button type="button" class="txn-table-btn" data-action="zakat-edit" data-category="${escapeAttr(r.category)}" data-id="${escapeAttr(r.id || "")}">Edit</button>
            <button type="button" class="txn-table-btn txn-table-btn-danger" data-action="zakat-delete" data-category="${escapeAttr(r.category)}" data-id="${escapeAttr(r.id || "")}">Delete</button>
          </div>`;
      return `
      <tr class="zakat-row ${r.manual ? "is-manual" : ""}" data-zakat-category="${escapeAttr(r.category)}" data-id="${escapeAttr(r.id || "")}">
        <td>
          <div class="txn-table-desc">
            ${badge(lineSymbol(null, r.category), r.color || "#4F7CA8")}
            <span class="txn-table-label">${escapeHtml(r.label)}${r.country ? ` <span class="zakat-country-chip">${escapeHtml(homeName(r.country))}</span>` : ""}</span>
          </div>
        </td>
        <td class="zakat-notes">
          <span>${escapeHtml(r.notes || "")}</span>
          ${r.rate ? `<span class="zakat-counted">${Math.round(r.rate * 100)}% is due on this</span>` : r.counts !== 100 ? `<span class="zakat-counted">${r.counts}% counts, ${money(r.counted)}</span>` : ""}
          ${
            r.manual && zakatFillsItself(r.category) && !isMetalZakatCategory(r.category)
              ? `<button type="button" class="linkish" data-action="zakat-reset-row" data-category="${escapeAttr(r.category)}" data-id="${escapeAttr(r.id || "")}" ${disabled}>Use auto</button>`
              : ""
          }
        </td>
        <td class="num txn-table-num is-primary">${r.owed ? "−" : ""}${money(r.amount)}</td>
        <td class="txn-table-ops">${actions}</td>
      </tr>`;
    })
    .join("");

  return `
    <div class="b-page">
      ${pageTop({
        ...topOptions({ action: "zakat-currency", now: display, all: currenciesOf(state) }),
        look: "zakat",
        title: "Zakat",
        body: `${moonHtml(sheet.paidUsd > 0 ? bigFigure(`Left to give for ${escapeHtml(year.label)}`, money(sheet.left)) : bigFigure(`To give for ${escapeHtml(year.label)}`, money(sheet.due)), sheet.dueUsd > 0 || sheet.due > 0)}
          ${sheet.paidUsd > 0 ? `<p class="d-hero-note zakat-paid">${money(sheet.due)} due, ${money(sheet.paid)} given so far${sheet.leftUsd === 0 ? ". All given." : "."}</p>` : ""}
          <p class="d-hero-note">${sheet.belowNisab ? `Your wealth is below the nisab of ${money(sheet.nisab)}, so none is due on it.${sheet.landDueUsd ? ` ${money(sheet.due)} is due on land and finds.` : ""}` : `${rate} of ${money(sheet.total)}${sheet.landDueUsd ? ", and land and finds" : ""}, for a ${rules.solar ? "solar" : "lunar"} year.`}</p>
          <div class="d-pills"><button type="button" class="is-main" data-action="add-zakat-asset" ${disabled}>${icon("plus")}Add something you own</button>${categoryBtn}</div>`,
      })}
      <div class="b-split">
      <div class="b-side">
      ${rulesHtml}
      <section class="d-panel">${priorPicker}
        <div class="d-pair"><span>Left over in ${priorLabel}</span><strong>${money(sheet.prevNetExInvest)}</strong></div>
        <div class="d-pair"><span>Invested in ${priorLabel}</span><strong>${money(sheet.investTotal)}</strong></div>
      </section>
      </div>


      <section class="d-panel txn-panel">
        <h2>What counts</h2>
        <div class="txn-table-wrap zakat-table-wrap">
          <table class="txn-table zakat-table">
            <thead>
              <tr>
                <th>Category</th>
                <th>Notes</th>
                <th class="num">Value (${unit})</th>
                <th class="txn-table-ops-head"><span class="sr-only">Actions</span></th>
              </tr>
            </thead>
            <tbody>
              ${
                rowsHtml ||
                `<tr><td colspan="4"><div class="empty"><h3>No assets yet</h3></div></td></tr>`
              }
            </tbody>
            <tfoot>
              ${sheet.debtsUsd ? `<tr><td colspan="2">What you own that counts</td><td class="num">${money(sheet.own)}</td><td></td></tr><tr><td colspan="2">Taken off for what you owe</td><td class="num">−${money(sheet.debts)}</td><td></td></tr>` : ""}
              <tr>
                <td colspan="2"><strong>All that counts</strong></td>
                <td class="num"><strong>${money(sheet.total)}</strong></td>
                <td></td>
              </tr>
              <tr class="zakat-due-row">
                <td colspan="2"><strong>Due this year${sheet.belowNisab ? "" : ` at ${rate}`}</strong></td>
                <td class="num"><strong>${money(sheet.due)}</strong></td>
                <td></td>
              </tr>
              ${sheet.paidUsd > 0 ? `<tr><td colspan="2">Given so far, from your zakat transactions</td><td class="num">−${money(sheet.paid)}</td><td></td></tr>
              <tr class="zakat-left-row"><td colspan="2"><strong>Left to give</strong></td><td class="num"><strong>${money(sheet.left)}</strong></td><td></td></tr>` : ""}
            </tfoot>
          </table>
        </div>
      </section>
      </div>
    </div>
  `;
}

/** @param {string} kind @param {{ item?: object } | undefined} opts */
function openTxnAddModal(kind, opts = {}) {
  if (!kindParts(kind)) return;
  const meta = lineWords(kind);
  if (viewer()) {
    openAuthModal("login");
    toast("Sign in to make changes");
    return;
  }

  const editing = Boolean(opts.item?.id);
  const existing = editing ? opts.item : null;
  closeTxnModals();
  const year = activeYear();
  const pair = moneyPair(meta.country, year);
  const investing = kindParts(kind).type === "invest";
  const catOptions = investing ? investTypesFor(kind, meta.country, existing?.category) : catsFor(kind);
  const allowedIds = new Set(catOptions.map((c) => c.id));
  const selectedCategory = allowedIds.has(existing?.category)
    ? existing.category
    : investing && allowedIds.has("stocks")
      ? "stocks"
      : allowedIds.has(meta.defaultCategory)
        ? meta.defaultCategory
        : catOptions[0]?.id;
  // A home that chooses its investments: each line has its month, and can repeat every month.
  const monthly = kindParts(kind).type === "invest" && investChosen(state, meta.country);
  const [thisYear, thisMonth] = todayDay().split("-").map(Number);
  const yearNo = Number(year.id);
  const lastMonth = investMonths(year.id, todayDay(), 1, true).at(-1);
  const shownMonth = /^\d{4}-\d{2}$/.test(existing?.period || "") ? Number(existing.period.slice(5)) : Math.min(yearNo === thisYear ? thisMonth : 1, 12);
  const host = document.createElement("div");
  host.dataset.txnAddModal = kind;
  host.className = "txn-modal-host";
  if (editing) host.dataset.txnEditId = existing.id;
  host.innerHTML = `
    <div class="auth-backdrop" data-action="txn-add-dismiss"></div>
    <div class="auth-card txn-add-card" role="dialog" aria-modal="true" aria-labelledby="txn-add-title">
      <p class="eyebrow">${meta.eyebrow}</p>
      <h2 id="txn-add-title">${editing ? meta.titleEdit : meta.titleAdd}</h2>
      <p class="muted">${editing ? meta.blurbEdit : meta.blurbAdd}</p>
      <form class="auth-form txn-add-form" data-txn-add-form="${kind}">
        <label class="field">
          <span>Description${investing ? " (optional)" : ""}</span>
          <input data-txn-add="label" type="text" maxlength="160" placeholder="${investing ? "For example: Robinhood monthly" : "What was this for?"}" value="${escapeAttr(existing?.label || "")}" ${investing ? "" : "required"} autofocus autocomplete="off" />
        </label>
        ${investing ? `<div class="field"><span id="txn-type-label">Type</span>
          <div class="txn-chips" role="radiogroup" aria-labelledby="txn-type-label">${catOptions
            .map((c) => `<button type="button" role="radio" class="txn-chip" data-pick-category="${escapeAttr(c.id)}" aria-checked="${c.id === selectedCategory}">${badge(lineSymbol(null, c.id), c.color || "#4A7FB5")}<span>${escapeHtml(c.label)}</span></button>`)
            .join("")}</div></div>` : ""}
        <label class="field" ${investing ? "hidden" : ""}>
          <span>Category</span>
          <select data-txn-add="category">
            ${catOptions
              .map(
                (c) =>
                  `<option value="${escapeAttr(c.id)}" ${c.id === selectedCategory ? "selected" : ""}>${escapeHtml(c.label)}</option>`
              )
              .join("")}
          </select>
        </label>
        <label class="field">
          <span>${meta.amountHint}</span>
          <input data-txn-add="amount" type="number" inputmode="decimal" step="0.01" min="0" placeholder="0" value="${existing ? escapeAttr(String(Number(existing.amount) || 0)) : ""}" required />
          <span class="field-hint" data-txn-add-fx></span>
        </label>
        ${monthly ? `<label class="field">
          <span>Month</span>
          <select data-txn-add="month">${MONTHS.map((name, i) => `<option value="${i + 1}" ${i + 1 === shownMonth ? "selected" : ""}>${escapeHtml(name)} ${escapeHtml(year.label)}</option>`).join("")}</select>
        </label>
        ${editing ? "" : `<label class="check-row"><input type="checkbox" data-txn-add="repeat" /> <span>Every month from then to ${escapeHtml(MONTHS[lastMonth - 1])}</span></label>`}` : ""}
        ${
          monthly ? "" : editing
            ? `<p class="field-hint txn-add-dates" title="${escapeAttr(txnDateTitle(existing))}">Date ${escapeHtml(formatTxnDate(existing.createdAt))} · Last edit ${escapeHtml(formatTxnDate(existing.updatedAt || existing.createdAt))}</p>`
            : `<p class="field-hint txn-add-dates">Dated today. Editing later keeps this date.</p>`
        }
        <p class="banner warn-banner txn-add-error" data-txn-add-error hidden></p>
        <div class="auth-actions">
          <button type="submit" class="primary">${editing ? meta.submitEdit : meta.submitAdd}</button>
          <button type="button" data-action="txn-add-dismiss">Cancel</button>
          ${editing && !fromDaily(existing) ? `<button type="button" class="is-danger txn-add-delete" data-action="txn-delete" data-kind="${escapeAttr(kind)}" data-id="${escapeAttr(existing.id)}">Delete</button>` : ""}
        </div>
      </form>
    </div>
  `;
  applyDataCss(host);
  document.body.appendChild(host);

  const labelInput = host.querySelector('[data-txn-add="label"]');
  const categorySelect = host.querySelector('[data-txn-add="category"]');
  const amountInput = host.querySelector('[data-txn-add="amount"]');
  const fxHint = host.querySelector("[data-txn-add-fx]");
  const errEl = host.querySelector("[data-txn-add-error]");
  let categoryTouched = editing;

  const showFormError = (msg) => {
    errEl.hidden = false;
    errEl.textContent = msg;
    errEl.removeAttribute("hidden");
  };
  const clearFormError = () => {
    errEl.textContent = "";
    errEl.hidden = true;
    errEl.setAttribute("hidden", "");
  };
  clearFormError();

  const updateFxHint = () => {
    const amt = Number(amountInput.value);
    const some = Number.isFinite(amt) && amt > 0;
    fxHint.textContent = !pair.other ? "" : some ? `≈ ${pair.beside(amt)} ${pair.at}` : pair.at.replace("at", "At");
  };
  updateFxHint();
  amountInput.addEventListener("input", updateFxHint);

  labelInput.addEventListener("blur", () => {
    if (categoryTouched) return;
    const guessed = guessCategoryForKind(labelInput.value, kind);
    if (guessed && allowedIds.has(guessed)) categorySelect.value = guessed;
  });
  categorySelect.addEventListener("change", () => {
    categoryTouched = true;
  });
  // Investment types are chips, like Daily's categories; the hidden list keeps the chosen one.
  host.querySelectorAll("[data-pick-category]").forEach((chip) =>
    chip.addEventListener("click", () => {
      categoryTouched = true;
      categorySelect.value = chip.dataset.pickCategory;
      host.querySelectorAll("[data-pick-category]").forEach((c) => c.setAttribute("aria-checked", String(c === chip)));
    })
  );

  host.querySelector("form").addEventListener("submit", (e) => {
    e.preventDefault();
    clearFormError();
    // An investment without words is called by its type.
    const typed = labelInput.value.trim() || (investing ? catOptions.find((c) => c.id === categorySelect.value)?.label || "Investment" : "");
    const parsed = parseTxnAddForm({
      label: typed,
      category: categorySelect.value,
      amount: amountInput.value,
      kind,
      customCategories: state.customCategories,
    });
    if (!parsed.ok) {
      showFormError(parsed.error);
      (parsed.error.includes("description") ? labelInput : amountInput).focus();
      return;
    }

    if (editing) {
      const list = txnListForKind(kind);
      const prev = list?.find((x) => x.id === existing.id) || null;
      if (!prev) {
        toast("That transaction isn’t there any more");
        closeTxnAddModal();
        return;
      }
      const stamp = nowTimestamp();
      // Patch only this id. Keep createdAt so the table Date column does not move on edit.
      const patched = applyTxnLinePatch(list, existing.id, {
        ...parsed.item,
        ...(monthly ? { period: `${year.id}-${String(host.querySelector('[data-txn-add="month"]').value).padStart(2, "0")}` } : {}),
        createdAt: prev.createdAt || stamp,
        updatedAt: stamp,
      });
      if (!patched) {
        toast("That transaction isn’t there any more");
        closeTxnAddModal();
        return;
      }
      const panelId = panelKindToId(kind);
      if (panelId) setPanelOpen(panelId, true);
      persist(`Updated ${parsed.item.label}`);
      closeTxnAddModal();
      render();
      requestAnimationFrame(() => {
        document.querySelector(`[data-id="${CSS.escape(existing.id)}"]`)?.scrollIntoView({
          behavior: prefersChartMotion() ? "smooth" : "auto",
          block: "nearest",
        });
      });
      toast("Saved changes");
      return;
    }

    const stamp = nowTimestamp();
    const months = !monthly ? [null] : investMonths(year.id, todayDay(), host.querySelector('[data-txn-add="month"]').value, host.querySelector('[data-txn-add="repeat"]')?.checked);
    const made = months.map((m) => ({ id: uid(), ...parsed.item, ...(m ? { period: `${year.id}-${String(m).padStart(2, "0")}` } : {}), createdAt: stamp, updatedAt: stamp }));
    const item = made[0];
    // The year as it is now. A save that met someone else's change while this form was open has put a new
    // ledger in place of the one the form opened on, and a line pushed onto the old one would be lost.
    const yearNow = state.years[year.id];
    if (!yearNow) return toast(`${year.id} was deleted on another device, so this was not added`);
    txnListForKind(kind, yearNow).push(...made);
    const panelId = panelKindToId(kind);
    if (panelId) setPanelOpen(panelId, true);
    persist(`Added ${lineName(kind, yearNow)}: ${item.label}`);

    closeTxnAddModal();
    render();
    requestAnimationFrame(() => {
      document.querySelector(`[data-id="${CSS.escape(item.id)}"]`)?.scrollIntoView({
        behavior: prefersChartMotion() ? "smooth" : "auto",
        block: "nearest",
      });
    });
    toast(`${sentence(meta.submitAdd.replace(/^Add /, ""))} added`);
  });

  labelInput.focus();
  if (editing) labelInput.select();
}

function openTxnDeleteModal(kind, item) {
  if (!kindParts(kind) || !item) return;
  const meta = lineWords(kind);
  if (viewer()) {
    openAuthModal("login");
    toast("Sign in to make changes");
    return;
  }

  closeTxnModals();
  const host = document.createElement("div");
  host.dataset.txnDeleteModal = kind;
  host.dataset.txnDeleteId = item.id;
  host.className = "txn-modal-host";
  host.innerHTML = `
    <div class="auth-backdrop" data-txn-delete-dismiss></div>
    <div class="auth-card txn-add-card" role="dialog" aria-modal="true" aria-labelledby="txn-delete-title">
      <p class="eyebrow">${meta.eyebrow}</p>
      <h2 id="txn-delete-title">${meta.deleteTitle}</h2>
      <p class="muted">This deletes <strong>${escapeHtml(item.label || "this transaction")}</strong> from Family. You can’t undo this.${fromDaily(item) ? " It came from Daily, so change it there. If Daily keeps Family up to date, it will come back." : ""}</p>
      <div class="auth-actions stack-mt-16">
        <button type="button" class="primary danger" data-txn-delete-confirm>Delete</button>
        <button type="button" data-txn-delete-dismiss>Cancel</button>
      </div>
    </div>
  `;
  applyDataCss(host);
  document.body.appendChild(host);

  // Bind on the host so dismiss/confirm work even when the modal sits outside #app.
  host.addEventListener("click", (e) => {
    if (e.target.closest("[data-txn-delete-confirm]")) {
      e.preventDefault();
      e.stopPropagation();
      confirmTxnDelete(kind, item.id);
      return;
    }
    if (e.target.closest("[data-txn-delete-dismiss]")) {
      e.preventDefault();
      e.stopPropagation();
      closeTxnDeleteModal();
    }
  });
  host.querySelector("[data-txn-delete-confirm]")?.focus();
}

function confirmTxnDelete(kind, id) {
  if (viewer()) {
    closeTxnDeleteModal();
    toast("Sign in to make changes");
    return;
  }
  const year = activeYear();
  const item = findTxnItem(kind, id);
  if (!item) {
    closeTxnDeleteModal();
    toast("That transaction isn’t there any more");
    return;
  }
  const { country, type } = kindParts(kind);
  setListFor(year, country, type, txnListForKind(kind, year).filter((x) => x.id !== id));
  persist(`Deleted ${lineName(kind, year)}: ${item.label}`);
  closeTxnDeleteModal();
  render();
  toast("Deleted");
}

function renderAuthModal() {
  if (!authModalReason) {
    closeAuthModal();
    return;
  }
  let host = document.querySelector("[data-auth-modal]");
  if (!host) {
    host = document.createElement("div");
    host.dataset.authModal = "1";
    document.body.appendChild(host);
  }
  const isCursor = authModalReason === "cursor";
  const isExpired = authModalReason === "expired";
  const needsCreate = !state.ownerPassHash && !isCursor;
  const title = isCursor
    ? "Sign-in expired"
    : isExpired
      ? "Session expired"
      : needsCreate
        ? "Create owner PIN"
        : "Sign in as Owner";
  const blurb = isCursor
    ? "Your session ended. Sign in again to keep using Barakah privately."
    : isExpired
      ? "Your owner unlock timed out. Enter your PIN to continue editing."
      : needsCreate
        ? "Set a PIN (min 4 characters) to unlock editing on this device."
        : "Enter your owner PIN to unlock editing.";

  host.innerHTML = `
    <div class="auth-backdrop" data-action="auth-dismiss"></div>
    <div class="auth-card" role="dialog" aria-modal="true" aria-labelledby="auth-title">
      <p class="eyebrow">${isCursor ? "Cursor access" : "Owner access"}</p>
      <h2 id="auth-title">${title}</h2>
      <p class="muted">${blurb}</p>
      ${
        isCursor
          ? `<div class="auth-actions">
              <button type="button" class="primary" data-action="cursor-relogin">Sign in again</button>
              <button type="button" data-action="auth-dismiss">Dismiss</button>
            </div>`
          : `<form class="auth-form" data-action="auth-submit">
              <label class="field">
                <span>${needsCreate ? "New PIN" : "Owner PIN"}</span>
                <input data-auth-pin type="password" autocomplete="${needsCreate ? "new-password" : "current-password"}" minlength="4" placeholder="At least 4 characters" required autofocus />
              </label>
              <div class="auth-actions">
                <button type="submit" class="primary">${needsCreate ? "Save and unlock" : "Sign in"}</button>
                <button type="button" data-action="auth-dismiss">Cancel</button>
              </div>
            </form>`
      }
    </div>
  `;
  applyDataCss(host);

  const form = host.querySelector("form");
  if (form) {
    form.addEventListener("submit", async (e) => {
      e.preventDefault();
      const input = host.querySelector("[data-auth-pin]");
      const pin = input?.value || "";
      try {
        const hash = await hashOwnerPin(pin);
        if (needsCreate) {
          state.ownerPassHash = hash;
          state.role = "owner";
          markOwnerUnlocked(hash);
          persist("Set the Owner PIN and signed in");
          toast("Owner unlocked · PIN saved");
        } else {
          if (hash !== state.ownerPassHash) {
            toast("Incorrect PIN");
            input?.focus();
            return;
          }
          state.role = "owner";
          markOwnerUnlocked(hash);
          persist("Signed in as Owner");
          toast("Signed in as Owner");
        }
        closeAuthModal();
        render();
      } catch (err) {
        toast(err.message || "Could not sign in. Try again.");
      }
    });
  }
}

function unlockOwnerMode() {
  if (canEdit(state)) {
    toast("Already unlocked as Owner");
    return;
  }
  openAuthModal(state.ownerPassHash ? "login" : "login");
}

let signingOut = false;

async function doLogout() {
  if (householdMember) {
    if (signingOut) return;
    signingOut = true;
    showLoading("Signing you out…");
    try {
      const saved = await flushCloudSave();
      if (
        !saved &&
        !(await confirmDaily({ title: "Sign out anyway?", words: "Your last change could not be saved. Signing out now loses it.", yes: "Sign out" }))
      ) {
        return;
      }
      await cloudLogout();
    } catch (err) {
      // 401 = the session had already ended. Anything else means it is still
      // active, so never claim the person is signed out.
      if (err?.status !== 401) {
        toast("Could not sign out. Check your connection and try again.", 4000);
        return;
      }
    } finally {
      signingOut = false;
      hideLoading();
    }
    // Shared devices: do not leave the household's finances or its alerts behind.
    stopPush();
    clearSavedState();
    state = normalizeState(loadRaw());
    ledgerUpdatedAt = null;
    cloudSavePending = false;
    householdMember = null;
    activityFeed = { events: [], at: 0, busy: false, failed: false };
    householdMembers = [];
    householdInvites = [];
    householdAccessRequests = [];
    resetAssistantPolicyState();
    unmountAssistantWidget();
    void dailyPage?.then(({ forgetDaily }) => forgetDaily());
    mfaSetupSecret = "";
    mfaSetupQr = "";
    mfaRecoveryCodes = null;
    pendingMfaToken = "";
    authScreen = "home";
    landingAuthError = "";
    landingAuthNotice = "";
    tab = "dashboard";
    // Clear any leftover local PIN unlock so a later render() cannot
    // reopen the in-app shell as device Owner on Settings.
    logoutOwner(state);
    closeAuthModal();
    toast("Signed out");
    renderAuthGate();
    return;
  }
  // Offline / local-device mode only.
  logoutOwner(state);
  persist("Signed out · changes locked");
  toast("Signed out. You can look, but sign in with your PIN to make changes.", 3200);
  if (cloudAvailable) {
    authScreen = "home";
    renderAuthGate();
    return;
  }
  render();
  openAuthModal("login");
}

function readBrowserCookie(name) {
  try {
    const parts = String(document.cookie || "").split(";");
    for (const part of parts) {
      const i = part.indexOf("=");
      if (i === -1) continue;
      const key = part.slice(0, i).trim();
      // The live site names its cookies with the __Host- prefix.
      if (key === name || key === `__Host-${name}`) return decodeURIComponent(part.slice(i + 1).trim());
    }
  } catch {
    // ignore
  }
  return "";
}

async function ensureAccessChallenge() {
  if (accessChallengeLoading) return;
  accessChallengeLoading = true;
  try {
    const ch = await cloudAccessChallenge();
    // CSRF token lives in a readable cookie — never echoed in the JSON body.
    accessChallenge = {
      challengeId: ch.challengeId,
      prompt: ch.prompt || "",
      botCheck: ch.botCheck || "math",
      csrf: readBrowserCookie("fl_access_csrf"),
      expiresAt: ch.expiresAt,
    };
  } catch {
    accessChallenge = null;
  } finally {
    accessChallengeLoading = false;
  }
}

let lastLandingScreen = "";

function renderAuthGate() {
  destroyCharts();
  // Signed out of a household, by choice or because the session ran out: no copy of the family's
  // figures stays in this browser for the next person who opens it.
  if (cloudAvailable) clearSavedState();
  const installed = isInstalledPwa();
  // Installed home-screen app: never dump users on the long marketing “book” page.
  let screen = authScreen || "home";
  if (installed && screen === "home") screen = "login";
  app.innerHTML = renderLandingPage({
    screen,
    providers: cloudProvidersState,
    inviteInfo,
    inviteToken,
    resetToken,
    resetInfo,
    authError: landingAuthError,
    authNotice: landingAuthNotice,
    needsBootstrap: householdNeedsBootstrap,
    busy: cloudBusy,
    accessChallenge,
    bootstrapToken,
    bootstrapEmail,
    bootstrapRequiresEmailProof,
    turnstile: turnstileState,
    mfaToken: pendingMfaToken,
    installedApp: installed,
    passkeys: passkeysHere(),
    authEmail: authEmailDraft || authDraft.email || "",
    authDraft,
    fieldErrors: authFieldErrors,
  });
  applyDataCss(app);
  mountFeatures(app);
  // A new screen starts at its top, not where the last one was scrolled to.
  if (screen !== lastLandingScreen) window.scrollTo(0, 0);
  lastLandingScreen = screen;
  // The browser may suggest a passkey in the email box, on the sign-in page only.
  if (screen !== "login") stopOffering();
  else if (!cloudBusy) void offerPasskeys((answer) => signInWithPasskey(answer));
  requestAnimationFrame(() => {
    enhanceLandingMotion(app);
    const coarse = window.matchMedia?.("(pointer: coarse)")?.matches;
    if (authScreen === "request" && !coarse) {
      const first = app.querySelector('[data-lp-form="request"] input[name="firstName"]');
      first?.focus?.({ preventScroll: true });
    }
    if (authScreen === "mfa") {
      app.querySelector('[data-lp-form="mfa"] input[name="code"]')?.focus?.({ preventScroll: true });
    }
    mountAuthTurnstiles();
    const errEl =
      app.querySelector(".lp-field-error") ||
      app.querySelector(".lp-banner[role='alert']") ||
      app.querySelector(".lp-auth-card");
    if ((landingAuthError || authFieldErrors) && errEl?.scrollIntoView) {
      errEl.scrollIntoView({ behavior: prefersChartMotion() ? "smooth" : "auto", block: "nearest" });
    }
  });
  // Load the CSRF challenge only when the request popup is open.
  if (authScreen === "request" && !accessChallenge && !accessChallengeLoading) {
    ensureAccessChallenge().then(() => {
      if (!householdMember && authScreen === "request") {
        renderAuthGate();
      }
    });
  }
}

async function mountAuthTurnstiles() {
  // The form is covered while busy; a new check would only flash behind the ring.
  if (cloudBusy || !turnstileState.enabled || !turnstileState.siteKey) return;
  const slots = app.querySelectorAll("[data-turnstile-slot]");
  for (const el of slots) {
    const key = el.getAttribute("data-sitekey") || turnstileState.siteKey;
    try {
      await mountTurnstile(el, key, { theme: getTheme() === "dark" ? "dark" : "light" });
    } catch {
      // Widget optional until secrets exist; form will fail server-side if required.
    }
  }
}

function resetAssistantPolicyState() {
  forgetOwnerLiveInbox();
  assistantPolicy = null;
  assistantDraft = null;
  assistantAllowed = null;
  ownerNews = null;
  ownerNewsAt = 0;
  settingsAt = {};
  ownerAt = {};
  assistantPolicyLoading = false;
  assistantPolicyLoadStarted = false;
  siteLockdown = siteLockdownBanner(DEFAULT_ASSISTANT_POLICY);
}

function applySiteLockdownFromPolicy(policy) {
  siteLockdown = siteLockdownBanner(policy || DEFAULT_ASSISTANT_POLICY);
}

function renderSiteLockdownBanner() {
  if (!siteLockdown?.active || !householdMember) return "";
  const kind = siteLockdown.kind === "incident" ? "incident" : "maintenance";
  return `<div class="banner site-lockdown-banner site-lockdown-banner--${kind}" role="status" data-site-lockdown="1">
    <div>
      <strong>${escapeHtml(siteLockdown.label || "Lockdown")}</strong>
      <p class="stack-mt-4">${escapeHtml(siteLockdown.message || "")}</p>
    </div>
    <span class="site-lockdown-pill">${escapeHtml(siteLockdown.label || kind)}</span>
  </div>`;
}

async function refreshSiteLockdown({ quiet = true } = {}) {
  if (!householdMember) {
    siteLockdown = siteLockdownBanner(DEFAULT_ASSISTANT_POLICY);
    return;
  }
  try {
    const status = await cloudGetAssistantStatus();
    if (status?.lockdown) {
      siteLockdown = {
        active: Boolean(status.lockdown.active),
        kind: status.lockdown.kind || null,
        label: status.lockdown.label || "",
        message: status.lockdown.message || "",
        incidentMode: Boolean(status.lockdown.incidentMode),
        maintenanceMode: Boolean(status.lockdown.maintenanceMode),
      };
    } else if (status?.flags) {
      applySiteLockdownFromPolicy(status.flags);
    }
  } catch (err) {
    if (!quiet) toast(err?.message || "Could not load lockdown status");
  }
}

async function reloadLedger() {
  let loaded, before;
  // Something saved while this was loading makes it out of date, so it is asked for again.
  for (let tries = 0; tries < 3; tries += 1) {
    before = ledgerUpdatedAt;
    loaded = await cloudLoadLedger();
    if (ledgerUpdatedAt === before) break;
  }
  if (ledgerUpdatedAt !== before) return;
  const theirs = normalizeState(loaded.ledger);
  if (cloudSavePending && sharedLedger) {
    // An edit made while this was loading goes on top of what came, and is saved after.
    takeIn(normalizeState(mergeLedger(JSON.parse(sharedLedger), state, theirs)));
    sharedLedger = JSON.stringify(theirs);
    if (loaded.updatedAt) ledgerUpdatedAt = loaded.updatedAt;
    saveState(state);
    return;
  }
  state = theirs;
  if (loaded.updatedAt) ledgerUpdatedAt = loaded.updatedAt;
  Object.values(state.years || {}).forEach((year) => syncFxDerived(year));
  rememberShared();
}

function syncAssistantWidgetMount() {
  if (!householdMember) {
    unmountAssistantWidget();
    return;
  }
  // The assistant reads the saved ledger, so an edit made a moment ago is saved before it looks.
  const saveWaiting = async () => {
    // Could not be saved just now: put it back in the queue rather than lose it.
    if (!(await flushCloudSave())) persist();
  };
  const afterSaving = (call) => async (...args) => {
    await saveWaiting();
    return call(...args);
  };
  mountAssistantWidget({
    // Their own picture beside what they ask, as in the iPhone app.
    me: () => avatarHtml(householdMember, { labelled: false }),
    getStatus: cloudGetAssistantStatus,
    understand: understandOffer({ member: householdMember.id, load: cloudSmartAnswers, open: () => { goFromGuide("settings/understand"); app.querySelector(".s-title")?.focus({ preventScroll: true }); } }),
    // On Daily, “add 5 dollars for coffee” means their own Daily.
    ask: afterSaving((given) => cloudAssistantAsk({ ...given, place: tab, country: shownCountry() })),
    confirmDraft: async (opts) => {
      await saveWaiting();
      try {
        return await cloudAssistantDraftConfirm({ ...opts, country: shownCountry(), expectedUpdatedAt: ledgerUpdatedAt });
      } catch (err) {
        if (err?.status !== 409) throw err;
        // Someone else saved first. Show the latest, or every retry would fail too.
        await reloadLedger();
        render();
        throw new Error(
          "Someone else just saved a change. Check the card, then tap Confirm again.",
          { cause: err }
        );
      }
    },
    proposeDraft: cloudAssistantDraftPropose,
    onLedgerUpdated: async (res) => {
      if (!res?.ok) return;
      if (res.daily) {
        void dailyPage?.then(({ refreshDaily }) => refreshDaily());
        if (res.barakah) void takeFilled();
        return;
      }
      if (res.download) {
        const { content, filename, mimeType, format, yearId } = res.download;
        if (format === "pdf") await exportPdf({ yearId });
        else if (format === "excel") exportExcel(yearId);
        else downloadBlob(content, filename, mimeType);
        return;
      }
      if (!res.updatedAt) {
        // People changed, not the ledger.
        await refreshHouseholdMeta();
        render();
        return;
      }
      // The page is up to date only once the new ledger is here: said earlier, the next edit would write over what the assistant saved.
      if (!householdMember?.canEdit) {
        render();
        return;
      }
      try {
        await reloadLedger();
        render();
      } catch {
        render();
      }
    },
    cancelDraft: (opts) => cloudAssistantDraftCancel({ ...opts, country: shownCountry() }),
    escalateLive: cloudAssistantLiveEscalate,
    pollLive: cloudAssistantLivePoll,
    messageLive: cloudAssistantLiveMessage,
    voiceTurn: afterSaving((given) => cloudAssistantVoiceTurn({ ...given, place: tab, country: shownCountry() })),
    voiceS2sSession: cloudAssistantVoiceS2sSession,
    voiceS2sLocale: cloudAssistantVoiceS2sLocale,
    voiceS2sEndSession: cloudAssistantVoiceS2sEndSession,
    voiceS2sTool: afterSaving((given) => cloudAssistantVoiceS2sTool({ ...given, place: tab, country: shownCountry() })),
    voiceS2sLog: cloudAssistantVoiceS2sLog,
    escapeHtml,
    escapeAttr,
    getTheme,
  });
}

function syncOwnerLiveInboxMount() {
  if (ownerLiveInboxTeardown) {
    ownerLiveInboxTeardown();
    ownerLiveInboxTeardown = null;
  }
  // Two redraws in one frame both end up here, and the page must keep only one inbox.
  app.querySelectorAll("[data-owner-live-inbox]").forEach((el) => el.remove());
  if (!householdMember?.isOwner || tab !== "owner") return;
  const enabled = inboxOn();
  const place = app.querySelector("[data-inbox-here]");
  if (!place) return;
  const view = {
    escapeHtml,
    escapeAttr,
    enabled,
    getMember: (id) => householdMembers.find((m) => m.id === id),
    renderAvatar: (member) => avatarHtml(member, { size: "sm", labelled: false }),
  };
  const wrap = document.createElement("div");
  wrap.innerHTML = renderOwnerLiveInboxPanel({ ...view, loading: true });
  const host = wrap.firstElementChild;
  place.append(host);
  ownerLiveInboxTeardown = mountOwnerLiveInbox({
    ...view,
    host,
    fetchSessions: cloudOwnerLiveSessions,
    fetchThread: (sessionId, afterId) => cloudOwnerLiveSessions({ sessionId, afterId }),
    reply: cloudOwnerLiveReply,
    close: cloudOwnerLiveClose,
    remove: cloudOwnerLiveDelete,
  });
}

function ensureAssistantPolicyLoaded() {
  if (!householdMember?.isOwner || assistantPolicyLoadStarted) return;
  assistantPolicyLoadStarted = true;
  assistantPolicyLoading = true;
  cloudGetAssistantPolicy()
    .then((res) => {
      assistantPolicy = res.policy || { ...DEFAULT_ASSISTANT_POLICY };
      assistantAllowed = res.allowed || null;
    })
    .catch((err) => {
      assistantPolicy = { ...DEFAULT_ASSISTANT_POLICY };
      toast(err?.message || "Could not load assistant policy");
    })
    .finally(() => {
      assistantPolicyLoading = false;
      render();
    });
}

async function refreshAssistantPolicy({ quiet = false } = {}) {
  if (!householdMember?.isOwner) return;
  assistantPolicyLoading = true;
  render();
  try {
    const res = await cloudGetAssistantPolicy();
    assistantPolicy = res.policy || { ...DEFAULT_ASSISTANT_POLICY };
    assistantAllowed = res.allowed || null;
    if (!quiet) toast("Back to what is saved");
  } catch (err) {
    if (!quiet) toast(err?.message || "Could not load assistant policy");
  } finally {
    assistantPolicyLoading = false;
    render();
  }
}

/** A change to some of the assistant's rules, laid over the rest. */
function mergePolicy(rules, change) {
  if (!change) return rules;
  const next = { ...rules, ...change };
  for (const key of ["roleDefaults", "memberOverrides"]) if (change[key]) next[key] = { ...rules?.[key], ...change[key] };
  return next;
}

function renderAssistantSiteControlsCard(part) {
  if (!householdMember?.isOwner) return "";
  if (assistantPolicyLoading && !assistantPolicy) {
    return `<div class="card section panel-card"><p class="muted">Loading…</p></div>`;
  }
  if (!assistantPolicy) return "";
  return renderAssistantSiteControls(mergePolicy(assistantPolicy, assistantDraft), householdMembers, {
    part,
    unsaved: Boolean(assistantDraft),
    allowed: assistantAllowed,
    escapeHtml,
    escapeAttr,
    cloudBusy,
  });
}

async function refreshHouseholdMeta() {
  if (!householdMember) return;
  try {
    const [members, invites, accessReqs] = await Promise.all([
      cloudListMembers(),
      householdMember.isOwner ? cloudListInvites() : Promise.resolve({ invites: [] }),
      householdMember.isOwner
        ? cloudListAccessRequests().catch(() => ({ requests: [] }))
        : Promise.resolve({ requests: [] }),
    ]);
    householdMembers = members.members || [];
    householdInvites = invites.invites || [];
    householdAccessRequests = accessReqs.requests || [];
    const self = householdMembers.find((m) => m.id === householdMember.id);
    if (self && householdMember) {
      householdMember = {
        ...householdMember,
        name: self.name || householdMember.name,
        avatarData: self.avatarData ?? null,
      };
    }
  } catch {
    // ignore
  }
}

/** The Barakah admin's help and any handover, for the banner. */
function refreshAppHelp() {
  const who = householdMember?.id;
  void appHelpState().then((next) => {
    if (!householdMember || householdMember.id !== who) return;
    const changed = JSON.stringify(next) !== JSON.stringify(appHelp);
    appHelp = next;
    if (changed && !inTheMiddle()) render();
  });
}

/** In place of the app while the household or this person is paused. */
function showPaused(reason) {
  if (pausedShown) return;
  pausedShown = true;
  hideLoading();
  openPausedPage(app, { reason, signOut: async () => { await cloudLogout().catch(() => {}); location.reload(); } });
}

async function enterAppFromCloud(member, { ledger, updatedAt = null, greet = false } = {}) {
  householdMember = member;
  refreshAppHelp();
  authScreen = "";
  // Signed in, the app is at its own address, so signing out later does not reload into the public page.
  if (location.pathname === HOW) history.replaceState(null, "", "/");
  landingAuthError = "";
  bootstrapToken = "";
  bootstrapEmail = "";
  cursorSession = { ok: true, optional: true };
  if (authModalReason === "cursor") closeAuthModal();
  clearInviteFromUrl();
  clearBootstrapFromUrl();
  clearAuthParamsFromUrl();
  clearReviewFromUrl();
  // Always adopt the cloud document (even empty years) so local seed cannot clobber shared state.
  if (ledger && typeof ledger === "object") {
    state = normalizeState(ledger);
  }
  if (updatedAt) ledgerUpdatedAt = updatedAt;
  state.role = member.canEdit ? "owner" : "viewer";
  Object.values(state.years || {}).forEach((year) => syncFxDerived(year));
  rememberShared();
  const openPage = openPagePending;
  settingsAt = member.mfaSetupRequired ? { page: "security", part: "authenticator" } : {};
  ownerAt = openPage === "chat" ? { page: "messages" } : openPage === "access" ? { page: "people", part: "requests" } : {};
  tab = member.mfaSetupRequired
    ? "settings"
    : openPage === "activity"
      ? "activity"
      : openPage && member.isOwner
        ? "owner"
        : firstPage(member);
  if (openPage) {
    openPagePending = "";
    clearOpenAccessFromUrl();
  }
  if (member.isOwner) {
    ensureAssistantPolicyLoaded();
  } else {
    await refreshSiteLockdown({ quiet: true });
  }
  render();
  syncAssistantWidgetMount();
  resumePush().then(repaintPushCard);
  // Member lists only show in Settings and the header photo: open the ledger first.
  const photoBefore = member.avatarData ?? null;
  refreshHouseholdMeta().then(() => {
    if (!householdMember) return;
    const photoChanged = (householdMember.avatarData ?? null) !== photoBefore;
    const typing = document.activeElement?.matches?.("input, textarea, select");
    if ((tab === "settings" || tab === "owner" || photoChanged) && !typing) render();
  });
  // Only right after signing in, never on every launch.
  if (greet) toast(`Signed in as ${member.name || member.email} · ${roleWord(member.role)}`);
}

async function bootCloud() {
  const shared = readShareLink(location.hash);
  if (shared) {
    const { openSharedPage } = await import("./share/ui.js");
    openSharedPage(app, shared, getTheme());
    return;
  }
  landingAuthError = "";
  landingAuthNotice = "";
  inviteToken = inviteTokenFromUrl();
  const startToken = startTokenFromUrl();
  if (startToken) clearStartFromUrl();
  resetToken = resetTokenFromUrl();
  bootstrapToken = bootstrapTokenFromUrl();
  // Strip secrets from the address bar as soon as they are in memory.
  if (inviteToken) clearInviteFromUrl();
  if (resetToken) clearResetFromUrl();
  if (bootstrapToken) clearBootstrapFromUrl();
  openPagePending = openPageFromUrl();
  clearReviewFromUrl();
  try {
    const [providers, me] = await Promise.all([cloudProviders(), cloudMe()]);
    cloudAvailable = true;
    cloudProvidersState = providers.providers || cloudProvidersState;
    {
      // Prefer turnstileSiteKey; keep legacy turnstile.{enabled,siteKey} if an older build responds.
      const siteKey = String(
        providers.turnstileSiteKey || providers.turnstile?.siteKey || ""
      );
      turnstileState = {
        enabled: Boolean(siteKey || providers.turnstile?.enabled),
        siteKey,
      };
    }
    // Only show Create household while the shared household has no owner yet.
    householdNeedsBootstrap = Boolean(providers.needsBootstrap);
    bootstrapRequiresEmailProof = providers.bootstrapRequiresEmailProof !== false;

    if (resetToken) {
      authScreen = "reset";
      try {
        resetInfo = await cloudValidateReset(resetToken);
      } catch (err) {
        resetInfo = null;
        resetToken = "";
        clearResetFromUrl();
        landingAuthError =
          err.message && !/token required/i.test(err.message)
            ? err.message
            : "Reset link is invalid or expired. Request a new one.";
        authScreen = "forgot";
      }
      renderAuthGate();
      return;
    }

    if (me.authenticated && me.member && me.household?.paused) {
      showPaused(me.household.paused);
      return;
    }
    if (startToken && !me.authenticated) {
      try {
        const start = await cloudCheckStart(startToken);
        hideLoading();
        openStartPage(app, { token: startToken, householdName: start.householdName, done: () => location.reload() });
      } catch (err) {
        landingAuthError = err.message || "This start link no longer works. Ask for a new one.";
        authScreen = "home";
        renderAuthGate();
      }
      return;
    }
    if (me.authenticated && me.member) {
      if (me.member.mfaSetupRequired || me.mfaSetupRequired) {
        await enterAppFromCloud(me.member, { ledger: null, updatedAt: null });
        return;
      }
      try {
        await openHousehold(me.member);
      } finally {
        hideLoading();
      }
      return;
    }

    if (bootstrapToken) {
      authScreen = "bootstrap";
      try {
        const check = await cloudValidateBootstrap(bootstrapToken);
        bootstrapEmail = check.email || "";
        householdNeedsBootstrap = true;
        landingAuthNotice = "Set your owner password to finish household setup.";
      } catch (err) {
        bootstrapToken = "";
        bootstrapEmail = "";
        clearBootstrapFromUrl();
        landingAuthError = err.message || "Setup link is invalid or expired";
        // Stay on bootstrap so the owner can request a fresh emailed setup link
        // (providers.needsBootstrap is always false to avoid empty-household enumeration).
        authScreen = "bootstrap";
      }
      renderAuthGate();
      return;
    }

    if (inviteToken) {
      authScreen = "register";
      try {
        const inv = await cloudGetInvite(inviteToken);
        inviteInfo = inv.invite;
      } catch (err) {
        inviteInfo = null;
        landingAuthError = err.message || "Invite is invalid or expired";
        authScreen = "home";
      }
      renderAuthGate();
      return;
    }

    if (openPagePending === "access") {
      authScreen = "login";
      landingAuthNotice =
        "Sign in as the household owner to review access requests under Settings → Household access.";
      renderAuthGate();
      return;
    }

    // Browser: marketing home, or "How it works" at its own address. Installed PWA: jump straight to Sign in.
    authScreen = isInstalledPwa() ? "login" : location.pathname === HOW ? "features" : "home";
    renderAuthGate();
    if (authScreen === "features") showPart();
  } catch (err) {
    // The household server answered, so this is a hiccup, not a device-only
    // install. Opening the local copy here would hide shared data and take
    // edits that never reach the household.
    if (cloudAvailable || err?.status === 429 || err?.status >= 500) {
      if (err?.status === 401) {
        authScreen = "login";
        renderAuthGate();
      } else {
        showConnectionProblem(app);
      }
      return;
    }
    cloudAvailable = false;
    // Local / offline fallback — existing device PIN mode.
    ensureOwnerSessionFresh();
    render();
  }
}

async function handleLandingAction(action, part = "") {
  // "How it works" has its own address; every other screen before sign-in lives at the front door.
  if (action === "features") {
    history.pushState(null, "", `${HOW}${part ? `#${part}` : ""}`);
    authScreen = "features";
    landingAuthError = "";
    landingAuthNotice = "";
    renderAuthGate();
    showPart(part);
    return;
  }
  if (location.pathname === HOW) history.pushState(null, "", "/");
  if (action === "home") {
    // In the installed app, “home” means the sign-in gate — not the marketing landing.
    authScreen = isInstalledPwa() ? "login" : "home";
    landingAuthError = "";
    landingAuthNotice = "";
    renderAuthGate();
    return;
  }
  if (action === "request") {
    authScreen = "request";
    landingAuthError = "";
    landingAuthNotice = "";
    if (!accessChallenge) await ensureAccessChallenge();
    renderAuthGate();
    return;
  }
  if (action === "login") {
    authScreen = "login";
    pendingMfaToken = "";
    landingAuthError = "";
    landingAuthNotice = "";
    renderAuthGate();
    // Someone using the keyboard lands in the form, not back at the top of the page.
    app.querySelector('form input[type="email"], form input[name="email"]')?.focus();
    return;
  }
  if (action === "passkey") {
    await signInWithPasskey();
    return;
  }
  if (action === "forgot") {
    authScreen = "forgot";
    landingAuthError = "";
    landingAuthNotice = "";
    renderAuthGate();
    return;
  }
  if (action === "bootstrap") {
    authScreen = "bootstrap";
    landingAuthError = "";
    landingAuthNotice = "";
    renderAuthGate();
  }
}


function validateLandingFields(kind, data) {
  const errors = {};
  const email = String(data.get("email") || "").trim();
  const emailOk = /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email);
  if (kind === "request") {
    if (!String(data.get("firstName") || "").trim()) errors.firstName = "Enter your first name";
    if (!String(data.get("lastName") || "").trim()) errors.lastName = "Enter your last name";
    if (!emailOk) errors.email = "Enter a valid email";
    const reason = String(data.get("reason") || "").trim();
    if (reason.length < 10) errors.reason = "Tell us a bit more (at least 10 characters)";
  }
  if (kind === "login" || kind === "forgot") {
    if (!emailOk) errors.email = "Enter a valid email";
  }
  if (kind === "login") {
    const password = String(data.get("password") || "");
    // Signing in never says what a password must look like: only whether one was typed.
    if (!password) errors.password = "Enter your password";
  }
  return errors;
}

const LANDING_WAIT_TEXT = {
  login: "Signing you in…",
  mfa: "Checking your code…",
  request: "Sending your request…",
  forgot: "Sending your reset link…",
  reset: "Saving your new password…",
  register: "Creating your account…",
  "bootstrap-start": "Sending your setup link…",
  bootstrap: "Creating your household…",
};

/** Load the shared ledger and open the app (after any successful sign-in). */
async function openHousehold(member, fallbackLedger = null, { greet = false } = {}) {
  stopOffering();
  showLoading("Opening your family’s money…");
  if (member?.mfaSetupRequired) {
    await enterAppFromCloud(member, { ledger: fallbackLedger, updatedAt: null });
    return;
  }
  let loaded;
  try {
    loaded = await cloudLoadLedger();
  } catch (reason) {
    if (reason?.status === 423) {
      showPaused(reason.message);
      return;
    }
    if (reason?.data?.code !== "data_locked") throw reason;
    const { openLockedPage } = await import("./recovery/ui.js");
    hideLoading();
    openLockedPage(app, {
      isOwner: Boolean(member?.isOwner),
      retry: async () => {
        await cloudLoadLedger();
        await openHousehold(member, fallbackLedger);
      },
    });
    return;
  }
  await enterAppFromCloud(member, {
    ledger: loaded.ledger || fallbackLedger,
    updatedAt: loaded.updatedAt,
    greet,
  });
}

/** From the button, or with the answer to a passkey the browser suggested. Closing the device's window says nothing. */
async function signInWithPasskey(picked = null) {
  if (cloudBusy || householdMember) return;
  cloudBusy = true;
  landingAuthError = "";
  authFieldErrors = null;
  try {
    const answer = picked || (await askForPasskey());
    if (!answer) return;
    showLoading(LANDING_WAIT_TEXT.login);
    const { member } = await cloudPasskeySignIn(answer);
    authEmailDraft = "";
    await openHousehold(member, null, { greet: true });
  } catch (reason) {
    landingAuthError = deviceProblem(reason);
  } finally {
    cloudBusy = false;
    hideLoading();
    if (!householdMember) renderAuthGate();
  }
}

async function handleLandingForm(form) {
  if (cloudBusy) return;
  const kind = form.dataset.lpForm;
  const data = new FormData(form);
  // Capture Turnstile from the live form *before* the busy re-render replaces the DOM.
  // Re-painting first wiped the widget and could send a stale/empty token.
  const turnstileSlot =
    kind === "request" ? "access" : kind === "login" ? "login" : kind === "forgot" ? "forgot" : kind === "bootstrap-start" ? "bootstrap" : "";
  const turnstileEl = turnstileSlot
    ? form.querySelector(`[data-turnstile-slot='${turnstileSlot}']`)
    : null;
  const turnstileToken = turnstileEl ? readTurnstileToken(turnstileEl) : "";
  if (kind === "login" || kind === "forgot" || kind === "request") {
    authEmailDraft = String(data.get("email") || "").trim();
  }
  if (kind === "request") {
    authDraft = {
      firstName: String(data.get("firstName") || "").trim(),
      lastName: String(data.get("lastName") || "").trim(),
      email: String(data.get("email") || "").trim(),
      reason: String(data.get("reason") || "").trim(),
    };
  }
  const fieldErrors = validateLandingFields(kind, data);
  if (Object.keys(fieldErrors).length) {
    authFieldErrors = fieldErrors;
    landingAuthError = "";
    renderAuthGate();
    return;
  }
  authFieldErrors = null;
  if ((kind === "login" || kind === "forgot" || kind === "request" || kind === "bootstrap-start") && turnstileState.enabled && !turnstileToken) {
    landingAuthError = "Complete the human verification and try again.";
    renderAuthGate();
    return;
  }
  cloudBusy = true;
  renderAuthGate();
  showLoading(LANDING_WAIT_TEXT[kind] || "Please wait…");
  try {
    if (kind === "request") {
      if (!accessChallenge?.challengeId || !accessChallenge?.csrf) {
        await ensureAccessChallenge();
        if (!accessChallenge?.challengeId) throw new Error("Security check unavailable. Refresh and try again.");
      }
      const result = await cloudRequestAccess({
        firstName: data.get("firstName"),
        lastName: data.get("lastName"),
        email: data.get("email"),
        reason: data.get("reason"),
        challengeId: data.get("challengeId") || accessChallenge.challengeId,
        challengeAnswer: turnstileState.enabled ? "turnstile" : data.get("challengeAnswer"),
        csrf: data.get("csrf") || accessChallenge.csrf,
        website: data.get("website"),
        turnstileToken,
      });
      toast(result.message || "Request submitted");
      accessChallenge = null;
      authScreen = "home";
      landingAuthError = "";
      authEmailDraft = "";
      authDraft = { firstName: "", lastName: "", email: "", reason: "" };
      await ensureAccessChallenge();
      renderAuthGate();
      return;
    }
    if (kind === "login") {
      const result = await cloudLogin({
        email: data.get("email"),
        password: data.get("password"),
        turnstileToken,
      });
      if (result.mfaRequired) {
        pendingMfaToken = result.mfaToken || "";
        authScreen = "mfa";
        landingAuthError = "";
        // MFA panel already explains the code — skip the duplicate top banner.
        landingAuthNotice = "";
        // Leave render to finally so the MFA button is not stuck on "Verifying…".
        return;
      }
      authEmailDraft = "";
      await openHousehold(result.member, null, { greet: true });
      return;
    }
    if (kind === "mfa") {
      const result = await cloudMfaVerify({
        mfaToken: data.get("mfaToken") || pendingMfaToken,
        code: data.get("code"),
      });
      pendingMfaToken = "";
      await openHousehold(result.member, null, { greet: true });
      return;
    }
    if (kind === "forgot") {
      const result = await cloudForgotPassword({
        email: data.get("email"),
        turnstileToken,
      });
      landingAuthError = "";
      landingAuthNotice = result.message || "If that email is registered, we sent a reset link.";
      authScreen = "login";
      toast("Check your email for a reset link");
      renderAuthGate();
      return;
    }
    if (kind === "reset") {
      const password = String(data.get("password") || "");
      const confirm = String(data.get("passwordConfirm") || "");
      if (password !== confirm) {
        throw new Error("Passwords do not match");
      }
      const result = await cloudResetPassword({
        token: data.get("token") || resetToken,
        password,
      });
      clearResetFromUrl();
      resetToken = "";
      resetInfo = null;
      if (result.mfaRequired) {
        pendingMfaToken = result.mfaToken || "";
        authScreen = "mfa";
        landingAuthError = "";
        landingAuthNotice = result.message || "";
        toast("Password updated — enter your authenticator code");
        return;
      }
      await openHousehold(result.member, null, { greet: true });
      toast(result.message || "Password updated");
      return;
    }
    if (kind === "register") {
      const result = await cloudRegister({
        email: data.get("email"),
        password: data.get("password"),
        name: data.get("name"),
        inviteToken: data.get("inviteToken") || inviteToken,
      });
      cloudBusy = false;
      await openHousehold(result.member, null, { greet: true });
      return;
    }
    if (kind === "bootstrap-start") {
      const result = await cloudBootstrapStart({ turnstileToken });
      landingAuthError = "";
      landingAuthNotice =
        result.message ||
        "If household setup is available, we emailed a one-time link to the owner address on file.";
      toast("Check the owner inbox for the setup link");
      authScreen = "home";
      renderAuthGate();
      return;
    }
    if (kind === "bootstrap") {
      const result = await cloudBootstrap({
        email: data.get("email"),
        password: data.get("password"),
        name: data.get("name"),
        token: data.get("token") || bootstrapToken,
        ledger: state,
      });
      cloudBusy = false;
      householdNeedsBootstrap = false;
      await openHousehold(result.member, state, { greet: true });
      return;
    }
  } catch (err) {
    landingAuthError = err.message || "Something went wrong";
    if (kind === "request") {
      accessChallenge = null;
      await ensureAccessChallenge();
    }
    renderAuthGate();
  } finally {
    cloudBusy = false;
    hideLoading();
    // Re-paint the landing/MFA form after busy clears. Without this, the
    // submit button can stay on "Verifying…" / "Signing in…" forever when we
    // switch to MFA (or when verify fails) because the last paint happened
    // while cloudBusy was still true.
    if (!householdMember) {
      renderAuthGate();
    }
  }
}

function cursorRelogin() {
  const url = new URL(window.location.href);
  url.searchParams.set("reauth", String(Date.now()));
  window.location.assign(url.toString());
}

async function refreshCursorSession() {
  // Household sign-in is email and password; the platform identity check is optional.
  // Never interrupt signed-in (or landing) household users with a Cursor re-login modal.
  if (householdMember || cloudAvailable) {
    cursorSession = { ok: true, optional: true };
    if (authModalReason === "cursor") closeAuthModal();
    return cursorSession;
  }
  try {
    const res = await fetch("./api/session", {
      method: "GET",
      credentials: "same-origin",
      headers: { accept: "application/json" },
      cache: "no-store",
    });
    if (res.status === 401 || res.status === 403) {
      const body = await res.json().catch(() => ({}));
      cursorSession = { ok: false, expired: true, reason: body.reason || "unauthenticated" };
      // Local / private-device mode only — open the Cursor modal there.
      if (!householdMember && !cloudAvailable && authModalReason !== "cursor") {
        openAuthModal("cursor");
      }
      return cursorSession;
    }
    if (!res.ok) {
      // Route may be unavailable on pure static/local preview — ignore quietly.
      cursorSession = { ok: true, name: "", optional: true };
      return cursorSession;
    }
    const data = await res.json();
    cursorSession = {
      ok: true,
      name: data.name || "",
      email: data.email || "",
      kind: data.kind,
    };
    if (authModalReason === "cursor") closeAuthModal();
    return cursorSession;
  } catch {
    cursorSession = { ok: true, optional: true };
    return cursorSession;
  }
}

async function setOwnerPin() {
  if (state.ownerPassHash && !canEdit(state)) {
    return toast("Unlock Owner first to change the PIN");
  }
  const input = document.querySelector("[data-owner-pin]");
  const pin = input?.value || "";
  try {
    const hash = await hashOwnerPin(pin);
    if (state.ownerPassHash) {
      const current = await askDaily({ title: "Change the owner PIN", words: "Enter the current PIN to confirm the change.", label: "Current PIN", yes: "Continue", type: "password" });
      if (current == null) return;
      const currentHash = await hashOwnerPin(current);
      if (currentHash !== state.ownerPassHash) {
        toast("Current PIN incorrect");
        return;
      }
    }
    state.ownerPassHash = hash;
    state.role = "owner";
    markOwnerUnlocked(hash);
    if (input) input.value = "";
    persist("Changed the Owner PIN");
    toast("Owner PIN saved");
    render();
  } catch (err) {
    toast(err.message || "Could not save PIN");
  }
}

/** Only the household owner sets, freezes or frees a year's exchange rates. The server holds to it too. */
const setsRates = () => !viewer() && (!householdMember || householdMember.isOwner);

function setFxFrozen(frozen) {
  if (!setsRates()) return toast("Only the household owner can freeze or change a year’s exchange rate");
  const year = activeYear();
  if (!year) return;
  const next = Boolean(frozen);
  if (Boolean(year.fxFrozen) === next) {
    toast(next ? "The exchange rate is already fixed" : "The exchange rate is already free to change");
    return;
  }
  year.fxFrozen = next;
  persist(next ? `Fixed the exchange rate for ${year.id}` : `Let the exchange rate for ${year.id} change again`);
  toast(next ? `Exchange rate fixed for ${year.id}. It won’t change until you unfix it.` : `Exchange rate for ${year.id} can change again`);
  render();
  // Free again, it goes straight back to today's rate.
  if (!next && canFetchLiveFx(year.id)) void fetchLiveFx();
}

/** The year whose rate is being typed. */
let rateTyped = "";

async function fetchLiveFx() {
  if (!setsRates()) return toast("Only the household owner can freeze or change a year’s exchange rate");
  if (fxBusy) return;
  const yid = String(state.activeYear);
  let year = state.years[yid];
  if (!year) {
    return toast(`Add year ${yid} first`);
  }
  if (year.fxFrozen) {
    return toast("The exchange rate is fixed. Unfix it to look up today’s rate.");
  }
  if (!canFetchLiveFx(yid)) {
    return toast("Today’s rate can only be looked up for this year and later years");
  }
  fxBusy = true;
  render();
  const others = currenciesOf(state).filter((x) => x !== "USD" && x !== "INR");
  toast("Looking up today’s rates…");
  // While waiting, someone else's change can put a new ledger in place: write to the year as it is then.
  const yearNow = () => {
    year = state.years[yid];
    if (!year || year.fxFrozen) throw new Error("The year changed while looking");
  };
  try {
    if (others.length) {
      const { rates } = await cloudRates();
      if (!rates) throw new Error("No rates");
      yearNow();
      year.rates = { ...year.rates, ...Object.fromEntries(others.filter((x) => rates[x]).map((x) => [x, Number(rates[x].toPrecision(6))])) };
      if (!currenciesOf(state).includes("INR")) {
        persist(`Looked up today’s exchange rates for ${yid}`);
        toast(`Today's rates are in ${yid}`);
        return;
      }
    }
    const { rate, source, asOf, requested } = await fetchUsdInrRate();
    yearNow();
    year.summary.fxRate = rate;
    syncFxDerived(year);
    state.lastFxFetch = {
      rate,
      source,
      asOf,
      requested: requested || "latest",
      at: new Date().toISOString(),
      yearId: yid,
    };
    persist(`Exchange rate ${yid}: $1 = ₹${rate} (today’s rate, from ${source})`);
    const asOfNote = asOf ? ` · as of ${asOf}` : "";
    toast(`Exchange rate for ${yid}: $1 = ₹${rate}${asOfNote}`);
  } catch {
    toast("Could not look up the exchange rate. Try again.");
  } finally {
    // Clear busy *before* the next paint — previously render() ran while
    // fxBusy was still true, then finally cleared it with no re-render.
    fxBusy = false;
    render();
  }
}

function exportBackup() {
  if (viewer()) return toast("Viewers can’t save a backup");
  void import("./recovery/everything.js").then(({ saveEverything }) =>
    saveEverything({ state, signedIn: Boolean(householdMember), done: (words) => toast(words) })
  );
}

/** Puts a restored or imported ledger in place, for everyone in the household. */
async function replaceLedger(ledger) {
  const { role, ownerPassHash } = state;
  state = normalizeState(ledger);
  Object.assign(state, { role, ownerPassHash });
  persist("Restored backup");
  if (householdMember && !(await flushCloudSave())) throw new Error("The backup is on this device but could not be saved to the household yet. Try again.");
}

/** Daily's own Export or Import, opened from Settings. */
async function openDailyFromSettings(name, file = null) {
  const member = householdMember;
  if (!member) return toast("Daily needs you to be signed in.");
  if (name === "import" && (!member.canEdit || viewer())) return toast("Sign in to make changes");
  try {
    dailyPage ||= import("./daily/ui.js");
    const { openDailyForm } = await dailyPage;
    await openDailyForm(dailyOptions(member), name, file);
  } catch (error) {
    toast(error?.message || "Daily could not be opened. Try again.");
  }
}

/** One Import for every file: a Barakah backup, a Barakah Excel file, or transactions for Daily. */
function importBackup(file) {
  if (viewer()) return toast("Viewers can’t restore a backup");
  const kind = file.name.toLowerCase().split(".").pop();
  if (kind === "xlsx") {
    return void import("./recovery/everything.js").then(({ importExcel }) =>
      importExcel(file, {
        state: () => state,
        signedIn: Boolean(householdMember),
        replaceLedger,
        toDaily: (csv) => void openDailyFromSettings("import", csv),
        done: (words) => {
          toast(words);
          render();
        },
      }).catch((error) => toast(error?.message || "Barakah could not read this file."))
    );
  }
  if (kind !== "json") return void openDailyFromSettings("import", file);
  void import("./recovery/ui.js").then(({ restoreBackup }) =>
    restoreBackup(file, {
      signedIn: Boolean(householdMember),
      replaceLedger,
      done: () => {
        toast("Backup restored");
        render();
      },
    })
  );
}

const guideOptions = () => ({ role: householdMember.role, homes: homesOf(state).map(homeName), go: goFromGuide });

/** "Try it" in a guide: opens the page it is about, such as "transactions" or "settings/security". */
function goFromGuide(place) {
  if (place === "assistant") {
    document.querySelector('[data-assistant-fab="1"][aria-expanded="false"]')?.click();
    return;
  }
  const [to, page, part] = place.split("/");
  // "daily/overview/list" is the List inside Daily; "transactions/fixed" is the Fixed tab of Family's transactions.
  if (to === "daily") [dailyPlace, dailyFresh, dailyPart] = [page || "overview", true, part || ""];
  if (to === "transactions" && page) txnType = ["income", "invest", "fixed"].includes(page) ? page : "expense";
  if (to === "settings") settingsAt = { page, part };
  if (to === "owner") ownerAt = { page, part };
  tab = to;
  render();
  window.scrollTo({ top: 0 });
}

function openGuideFor(page) {
  if (!householdMember) return;
  markSeen(householdMember.id, page);
  const id = firstGuide(page, householdMember.canEdit);
  void import("./guide/ui.js").then(({ openGuide }) => openGuide(id, guideOptions()));
}
document.addEventListener("barakah:guide", (event) => openGuideFor(event.detail));

function showOnboarding() {
  if (state.onboardingDone) return;
  if (document.querySelector(".share-sheet .onboard")) return;
  const modal = document.createElement("div");
  modal.className = "share-sheet";
  modal.innerHTML = `
    <div class="share-card onboard" role="dialog" aria-modal="true" aria-labelledby="onboard-title">
      <h3 id="onboard-title">Welcome to Barakah</h3>
      <ol class="steps">
        <li><strong>Family</strong> holds your family’s money for every home, year by year.</li>
        <li><strong>Zakat</strong> works itself out from it.</li>
        ${householdMember ? "<li><strong>Daily</strong> is your own private place for everyday money.</li>" : ""}
      </ol>
      <p class="muted">${
        householdMember
          ? "Changes save for the whole household. To keep a file copy, go to Settings › Reports and backup."
          : "Everything saves by itself on this device. To keep a file copy, go to Settings › Reports and backup."
      }</p>
      <div class="row">
        <button type="button" class="primary" data-onboard-done>${
          householdMember && !householdMember.canEdit ? "Open dashboard" : "Start"
        }</button>
        ${householdMember ? '<button type="button" data-onboard-guide>Show me around</button>' : ""}
      </div>
    </div>`;
  document.body.appendChild(modal);
  const start = modal.querySelector("[data-onboard-done]");
  modal.querySelector("[data-onboard-guide]")?.addEventListener("click", () => {
    start.click();
    openGuideFor("dashboard");
  });
  start.onclick = () => {
    state.onboardingDone = true;
    persist("Finished the welcome");
    document.querySelectorAll(".share-sheet .onboard").forEach((card) => {
      card.closest(".share-sheet")?.remove();
    });
  };
}


/** What every page's top needs: the years to choose from, and who may change them. */
const topOptions = (money = null) => ({ years: yearList(), year: state.activeYear, locked: viewer(), money });

function renderDashboard(year) {
  const m = yearMetrics(year);
  syncIndiaTotals(year);
  const unit = dashUnit();
  const homes = homesOf(state);
  const earning = indiaFirst();
  const yoy = yearOverYear(state, year.id) || {};
  const compare = yearList().map((y) => ({ y, ...yearMetrics(state.years[y]) }));
  const years = `
    <section class="d-panel">
      <h2>Compare the years</h2>
      <div class="table-wrap year-compare-wrap">
        <table class="year-compare-table">
          <thead><tr><th>Year</th>${earning.map((x) => `<th class="num">${escapeHtml(homeName(x))} income</th>`).join("")}<th class="num">Zakat</th><th class="num">Sadaqah</th><th class="num">Mosque</th><th class="num">Fitrah</th><th class="num">Donations</th><th class="num">Savings</th><th class="num">Investments</th><th class="num">Net savings</th></tr></thead>
          <tbody>
            ${compare
              .map(
                (c) => `<tr>
              <td data-label="Year">${escapeHtml(c.y)}</td>
              ${earning.map((x) => `<td class="num" data-label="${escapeAttr(homeName(x))} income">${fmtDashFromUsd(homeMetrics(c, x).incomeUsd, state.years[c.y])}</td>`).join("")}
              <td class="num" data-label="Zakat">${fmtDashFromUsd(c.zakatUsd, state.years[c.y])}</td>
              <td class="num" data-label="Sadaqah">${fmtDashFromUsd(c.sadaqahUsd, state.years[c.y])}</td>
              <td class="num" data-label="Mosque">${fmtDashFromUsd(c.mosqueUsd, state.years[c.y])}</td>
              <td class="num" data-label="Fitrah">${fmtDashFromUsd(c.fitrahUsd, state.years[c.y])}</td>
              <td class="num" data-label="Donations">${fmtDashFromUsd(c.donationsUsd, state.years[c.y])}</td>
              <td class="num" data-label="Savings">${fmtDashFromUsd(c.savings, state.years[c.y])}</td>
              <td class="num" data-label="Investments">${fmtDashFromUsd(c.investPool, state.years[c.y])}</td>
              <td class="num" data-label="Net savings">${fmtDashFromUsd(c.net, state.years[c.y])}</td>
            </tr>`
              )
              .join("")}
          </tbody>
        </table>
      </div>
    </section>`;
  const gift = (id, label, amount, pct) => ({ id, label, value: fmtDashFromUsd(amount, year), change: Number.isFinite(pct) ? pct : null, upIsGood: true });
  // With every country on show there is room for one: India, or another where more was spent.
  const most = homes.reduce((a, b) => (b !== "US" && homeMetrics(m, b).expenseUsd > homeMetrics(m, a).expenseUsd ? b : a), homes.includes("IN") ? "IN" : homes[0]);
  const listed = dashHome === "both" ? most : dashHome;
  return dashboardHtml({
    rates: yearRates(year),
    top: topOptions({ action: "dash-currency", now: dashCurrency, all: currenciesOf(state) }),
    figures: dashboardFigures(state, year.id, dashCurrency),
    home: dashHome,
    unit,
    years,
    giving: [
      gift("zakat", "Zakat", m.zakatUsd, yoy.zakatPct),
      gift("sadaqah", "Sadaqah", m.sadaqahUsd, yoy.sadaqahPct),
      gift("mosque", "Mosque", m.mosqueUsd, yoy.mosquePct),
      gift("fitrah", "Fitrah", m.fitrahUsd, yoy.fitrahPct),
      gift("donations", "Donations", m.donationsUsd, yoy.donationsPct),
    ],
    listed,
    has: { alloc: moneyAllocation(year).length > 0, wealth: wealthMix(year).length > 0, spend: m.spendPool > 0 },
  });
}

function clearTxnSearch() {
  searchQuery = "";
  searchDraft = "";
}

function applyTxnSearch(raw, { focus = false } = {}) {
  const next = String(raw ?? "").trim();
  searchDraft = String(raw ?? "");
  if (searchQuery === next) {
    if (focus) {
      pendingSearchFocus = { pos: searchDraft.length };
      const input = app.querySelector('[data-action="search"]');
      if (input) {
        input.focus();
        try {
          input.setSelectionRange(searchDraft.length, searchDraft.length);
        } catch {
          /* ignore */
        }
      }
    }
    return;
  }
  searchQuery = next;
  if (focus) pendingSearchFocus = { pos: searchDraft.length };
  render();
}

function filteredItems(items) {
  const q = searchQuery.trim().toLowerCase();
  return items.filter((item) => {
    if (categoryFilter !== "all" && item.category !== categoryFilter) return false;
    if (!q) return true;
    return `${item.label} ${item.category}`.toLowerCase().includes(q);
  });
}

/** The groups and categories someone opened, so the list stays as it was after a change. */
const openParts = new Set();
document.addEventListener("toggle", (event) => {
  const key = event.target.dataset?.yOpen;
  if (key) openParts[event.target.open ? "add" : "delete"](key);
}, true);
const partOpen = (key) => `data-y-open="${escapeAttr(key)}" ${openParts.has(key) ? "open" : ""}`;

/** A line kept in Family, as in Daily: click it to edit it, and Delete is in its form. */
function changeRow(kind, id, title, body) {
  return `<button type="button" class="d-row y-row" data-action="txn-edit" data-kind="${escapeAttr(kind)}" data-id="${escapeAttr(id)}" aria-label="Edit ${escapeAttr(title)}">${body}</button>`;
}

/** This year beside the one before, as in Daily's Year: by month, or line by line where nothing has a month. */
function yearDashboard(items, linesOf, year, say) {
  const id = Number(year.label || year.id);
  const earlier = linesOf(String(id - 1));
  if (!Number.isInteger(id) || (!items.length && !earlier.length)) return "";
  const today = new Date();
  const c = yearCompare(items, earlier, { year: id, thisYear: today.getFullYear(), thisMonth: today.getMonth() + 1 });
  const words = (x) => say(Math.round(x));
  const compared = `<p class="y-compare">${escapeHtml(compareWords(c, id, words))}</p>`;
  if (c.monthly) {
    const loose = looseWords(c, id, words);
    return `<div class="y-dash">${compared}${yearBars(c, id, words)}${yearFacts(c, c.unfinished, words)}${loose ? `<p class="y-loose">${escapeHtml(loose)}</p>` : ""}</div>`;
  }
  const both = c.totalBefore !== 0;
  const top = Math.max(1, ...c.parts.flatMap((p) => [p.now, p.before]));
  const bar = (value, look) => `<i ${value > 0 ? "" : "hidden "}class="${look}" data-css="--share:${(Math.max(0, value / top) * 100).toFixed(1)}%"></i>`;
  const line = (p) => `<li><span>${escapeHtml(p.name)}</span><b>${words(p.now)}${both ? `<small>${words(p.before)} in ${id - 1}</small>` : ""}</b>${bar(p.now, "")}${both ? bar(p.before, "is-before") : ""}</li>`;
  return `<div class="y-dash">${compared}<ul class="y-pairs">${c.parts.map(line).join("")}</ul>${yearKey(id, both)}${both ? facts([
    ["calendar", "gold", String(id), "", words(c.total)], ["calendar", "violet", String(id - 1), "", words(c.totalBefore)],
    [c.gap < 0 ? "down" : c.gap > 0 ? "up" : "equal", "mint", "Change", "", `${c.gap > 0 ? "+" : ""}${words(c.gap)}`],
  ]) : ""}</div>`;
}

/** The year's lines grouped as in Daily's breakdown: a group, its categories, and each category's months. */
function groupsHtml(items, kind, { sign, look, pair, disabled }) {
  const typed = (item) => {
    const cat = categoryMeta(item.kind || kind, item.category, lineWords(kind).defaultCategory, state.customCategories);
    return { name: cat.label, color: cat.color || "" };
  };
  const money = (amount) => `<span class="d-amount ${look}">${sign}${pair.say(amount)}</span>`;
  const percent = (share) => `${Math.round(share * 100)}%`;
  const open = new Map(disabled ? [] : items.filter((item) => !fromDaily(item)).map((item) => [item.id, item.kind || kind]));
  const flags = new Map(items.filter((item) => item.home).map((item) => [item.id, `${flagOf(item.home)} `]));
  const one = (r, name, title) => {
    const line = `<span class="d-row-words"><span>${flags.get(r.id) || ""}${escapeHtml(name)}</span></span><span class="d-row-end">${money(r.amount)}</span>`;
    return open.has(r.id) ? changeRow(open.get(r.id), r.id, `${title}, ${name}`, line) : `<div class="d-row is-still">${line}</div>`;
  };
  const groups = categorySections(items, typed);
  return `<div class="y-strip">${shareStrip(groups.map((g) => ({ amount: g.total, color: g.tint })))}</div><div class="y-groups">${groups.map((g) => `<details class="d-panel y-group" ${partOpen(`${kind}/${g.name}`)}>
    <summary class="d-row is-tall"><span class="y-dot" data-css="--tint:${escapeAttr(g.tint)}" aria-hidden="true"></span><span class="d-row-words"><span class="d-between"><span>${escapeHtml(g.name)}</span>${money(g.total)}</span><span class="d-meter" data-css="--share:${Math.max(2, g.share * 100).toFixed(1)}%;--tint:${escapeAttr(g.tint)}"></span><small>${percent(g.share)} of the year</small></span></summary>
    <div class="d-rows">${g.cats.map((c) => {
      const alone = !c.rows.length && c.typed.length === 1;
      const line = `${badge(c.symbol, g.tint)}<span class="d-row-words"><span>${escapeHtml(c.name)}</span><small>${alone ? "Added in Family" : plural(c.rows.length + c.typed.length, "transaction")}</small></span><span class="d-row-end">${money(c.total)}</span>`;
      if (alone) return open.has(c.typed[0].id) ? changeRow(open.get(c.typed[0].id), c.typed[0].id, c.name, line) : `<div class="d-row is-still">${line}</div>`;
      return `<details class="y-cat" ${partOpen(`${kind}/${g.name}/${c.name}`)}>
      <summary class="d-row">${line}</summary>
      <div class="d-rows y-months">${c.rows.map((r) => one(r, r.name, c.name)).join("")}${c.typed.map((r) => one(r, "Added in Family", c.name)).join("")}</div>
    </details>`;
    }).join("")}</div>
  </details>`).join("")}</div>`;
}

function txnTable(items, { kind, disabled, emptyHtml = "", pair = moneyPair(kindParts(kind).country) }) {
  const meta = lineWords(kind);
  if (!items.length) return emptyHtml;
  // The same look as Daily: a section a month, newest first; a round icon, a name and the amount.
  const { type } = kindParts(kind);
  const sign = type === "income" ? "+" : type === "expense" ? "−" : "";
  const look = type === "income" || type === "expense" ? `is-${type}` : "is-transfer";
  const money = (amount) => `<span class="d-amount ${look}">${sign}${pair.say(Number(amount) || 0)}</span>`;
  const row = (item) => {
    const cat = categoryMeta(item.kind || kind, item.category, meta.defaultCategory, state.customCategories);
    const daily = fromDaily(item);
    const title = lineTitle(item);
    const changed = item.source ? pickedNote(item, investBook.book) : "";
    // The second line never repeats the first.
    const kindWord = cat.label !== title ? cat.label : "";
    const there = item.home && moneyIn(currencyOf(item.home))(item.ownAmount) + (type === "fixed" && item.home !== "US" ? " a month" : "");
    const detail = item.home ? `${flagOf(item.home)} ${fromWhere(item, currencyOf(item.home) === pair.own && item.ownAmount === item.amount ? "" : there)}` : daily ? kindWord || "From Daily" : item.source ? [kindWord, changed || "Picked from Daily"].filter(Boolean).join(" · ") : kindWord;
    const beside = pair.other && !item.home ? `<small>${pair.beside(Number(item.amount) || 0)}</small>` : "";
    const body = `${badge(lineSymbol(item, cat.id), cat.color || "#6B7FA8")}<span class="d-row-words"><span>${escapeHtml(title)}</span>${detail ? `<small>${escapeHtml(detail)}</small>` : ""}</span><span class="d-row-end">${money(item.amount)}${beside}</span>`;
    if (daily || disabled) return `<div class="d-row is-still" data-id="${escapeAttr(item.id)}">${body}</div>`;
    return changeRow(item.kind || kind, item.id, title, body);
  };
  if (txnView === "category") return groupsHtml(items, kind, { sign, look, pair, disabled });
  return `<div class="d-days y-days">${monthSections(items).map((part) => `<section class="d-day">${part.name ? `<header><h3>${escapeHtml(part.name)}</h3><span>${sign}${pair.say(part.total)}</span></header>` : ""}<div class="d-panel d-rows">${part.rows.map(row).join("")}</div></section>`).join("")}</div>`;
}

/* ---------- Investments a home chooses in Year ---------- */

let investLoading = null;
async function loadInvestBook(force = false) {
  if (investLoading) return investLoading;
  if (!force && investBook.at) return;
  investBook = { ...investBook, busy: true };
  investLoading = (async () => {
    try {
      const got = await cloudDaily();
      investBook = { book: got?.book || null, at: Date.now(), busy: false, failed: false };
    } catch {
      investBook = { book: null, at: Date.now(), busy: false, failed: true };
    }
    investLoading = null;
    render();
  })();
  return investLoading;
}

function investDialog(title, body) {
  closeTxnModals();
  closeInvestDialog();
  const host = document.createElement("div");
  host.className = "txn-modal-host";
  host.dataset.investModal = "1";
  host.innerHTML = `<div class="auth-backdrop" data-action="invest-close"></div>
    <div class="auth-card txn-add-card invest-card" role="dialog" aria-modal="true" aria-labelledby="invest-title"><h2 id="invest-title">${escapeHtml(title)}</h2>${body}</div>`;
  applyDataCss(host);
  // It sits outside the app, so its buttons answer here.
  host.addEventListener("click", (e) => {
    const el = e.target.closest("[data-action]");
    if (el) investAction(el.dataset.action, el);
  });
  host.addEventListener("keydown", (e) => {
    if (e.key === "Escape") closeInvestDialog();
  });
  document.body.appendChild(host);
  return host;
}
/** The Invest tab's own actions, from the page or from its dialog. True when one was handled. */
function investAction(action, el) {
  if (action === "invest-source") return askInvestSource(txnCountry, el.dataset.value), true;
  if (action === "invest-source-confirm") return setInvestSource(el.dataset.home, el.dataset.value === "chosen"), true;
  if (action === "invest-close") return closeInvestDialog(), true;
  if (action === "invest-pick") return openInvestPick(), true;
  if (action === "invest-pick-add") return addPickedInvestments(), true;
  return false;
}
function closeInvestDialog() {
  document.querySelector("[data-invest-modal]")?.remove();
}

/** Switching a home between investments worked out by Daily and investments chosen in Year. */
function askInvestSource(country, value) {
  const chosen = value === "chosen";
  if (viewer() || chosen === investChosen(state, country)) return;
  const sent = Object.values(state.years).reduce((n, y) => n + listFor(y, country, "invest").filter(fromDaily).length, 0);
  const place = escapeHtml(inHome(country));
  const body = chosen
    ? `<p class="muted">Daily stops working out investments in ${place} from money moved into investment wallets.${sent ? ` The ${plural(sent, "transaction")} it worked out ${sent === 1 ? "is" : "are"} deleted, in every year.` : ""} Any you added before come back. Then add what you invested, or pick the transfers from Daily that were investments.</p>`
    : `<p class="muted">Daily works out investments in ${place} again, from money moved into investment wallets. Investments you added step aside.</p>`;
  const host = investDialog(chosen ? `Choose investments in ${inHome(country)} yourself?` : `Let Daily work out investments in ${inHome(country)}?`,
    `${body}<div class="auth-actions"><button type="button" class="primary" data-action="invest-source-confirm" data-home="${escapeAttr(country)}" data-value="${chosen ? "chosen" : "daily"}">${chosen ? "Choose them myself" : "Use Daily"}</button><button type="button" data-action="invest-close">Cancel</button></div>`);
  host.querySelector(".primary")?.focus();
}

function setInvestSource(country, chosen) {
  if (viewer() || !homesOf(state).includes(country)) return;
  setSource(state, country, chosen, { listFor, setListFor, fromDaily });
  persist(chosen ? `${homeName(country)} investments are now chosen in Family` : `${homeName(country)} investments come from Daily again`);
  closeInvestDialog();
  render();
  toast(chosen ? "Investments are now yours to choose" : "Daily is filling investments in again");
  if (!chosen && householdMember) void refillFromDaily();
}

/** Reading Daily puts its totals into Family again, so the old figures do not stay until its next change. */
async function refillFromDaily() {
  try {
    // Could not be saved just now: back in the queue, rather than waiting for the next change.
    if (!(await flushCloudSave())) return persist();
    if ((await cloudDaily()).barakah) await takeFilled();
  } catch {
    // The next visit to Daily fills them in.
  }
}

/** Transfers from your Daily into investment wallets this year: tick the ones that were investments. */
async function openInvestPick() {
  if (viewer()) return;
  if (!investBook.book) await loadInvestBook(!investBook.at || investBook.failed);
  if (investBook.failed) return toast("Your Daily could not be loaded. Try again.");
  const year = activeYear();
  const kind = kindFor(txnCountry, "invest");
  const pair = moneyPair(txnCountry, year);
  // Someone with no Daily yet has nothing to pick, and is told so.
  investOffer = !investBook.book ? [] : investCandidates(investBook.book, txnCountry, String(year.id), todayDay(), txnListForKind(kind, year) || []);
  const fresh = investOffer.filter((x) => !x.added).length;
  const rows = investOffer.map((c) => `<label class="d-row invest-pick-row ${c.added ? "is-added" : ""}">
      <input type="checkbox" data-invest-pick="${escapeAttr(c.id)}" ${c.added ? "checked disabled" : ""} />
      <span class="d-row-words"><span>${escapeHtml(c.to)}</span><small>${escapeHtml(formatTxnDate(c.date))} · from ${escapeHtml(c.from)}${c.added ? " · added" : ""}</small></span>
      <span class="d-row-end"><span class="d-amount">${pair.say(c.amount)}</span></span>
    </label>`).join("");
  const body = investOffer.length
    ? `<p class="muted">Money moved in ${escapeHtml(year.label)} into your investment, retirement and children wallets in ${escapeHtml(inHome(txnCountry))}. Tick only what was invested, not cash left waiting. You can change an amount after.</p>
      <div class="d-rows invest-pick-list">${rows}</div>
      <div class="auth-actions"><button type="button" class="primary" data-action="invest-pick-add" ${fresh ? "" : "disabled"}>Add ticked</button><button type="button" data-action="invest-close">Cancel</button></div>`
    : `<p class="muted">Your Daily has no money moved into investment wallets in ${escapeHtml(inHome(txnCountry))} in ${escapeHtml(year.label)}.</p><div class="auth-actions"><button type="button" data-action="invest-close">Close</button></div>`;
  investDialog(`Pick from Daily · ${year.label}`, body);
}

function addPickedInvestments() {
  const ticked = [...document.querySelectorAll("[data-invest-pick]:checked:not(:disabled)")].map((el) => el.dataset.investPick);
  const year = activeYear();
  const kind = kindFor(txnCountry, "invest");
  const added = addPicked(txnListForKind(kind, year), investOffer, ticked, { allowed: new Set(catsFor(kind).map((c) => c.id)), stamp: nowTimestamp() });
  if (!added) return toast("Tick at least one");
  persist(`Picked ${plural(added, "investment")} from Daily for ${homeName(txnCountry)} ${year.label}`);
  closeInvestDialog();
  render();
  toast(`${plural(added, "investment")} added`);
}

function renderTransactions(year) {
  const kind = activeTxnKind();
  const every = txnCountry === EVERY;
  // Every country together is shown in the money chosen at the top, each year at its own rate.
  const pair = every ? togetherPair(year) : moneyPair(txnCountry, year);
  const { say } = pair;
  const countryLabel = every ? togetherName() : homeName(txnCountry);
  const typeLabel = txnTypeLabel();
  const linesOf = (id) => (every ? linesTogether(state, id, txnType, dashCurrency) : txnListForKind(kind, state.years[id]) || []);
  const rawList = every ? linesOf(String(year.id)) : txnListForKind(kind, year) || [];
  const items = filteredItems(rawList);
  const disabled = viewer() ? "disabled" : "";
  const total = sum(rawList);
  const totalPrimary = say(total);
  const listFiltered = items.length !== rawList.length;
  const totalAlt = pair.other ? `≈ ${pair.beside(total)} ${pair.at}` : "";
  const addLabel =
    txnType === "income"
      ? "+ Income"
      : txnType === "invest"
        ? "+ Investment"
        : txnType === "fixed"
          ? "+ Fixed cost"
          : "+ Expense";
  const categoryBtn = canManageCategories()
    ? `<button type="button" data-action="add-category">New category</button>`
    : "";
  const bringCandidates = bringCandidatesForActive();
  const bringDefaultId = defaultBringSourceYearId(bringCandidates);
  const bringBtn =
    !disabled && bringDefaultId && !every && txnType === "fixed"
      ? `<button type="button" data-action="bring-from-prior">Bring from ${escapeHtml(bringDefaultId)}</button>`
      : "";


  let footerLabel = `${escapeHtml(countryLabel)} ${typeLabel.toLowerCase()} in ${escapeHtml(year.label)}`;
  let footerValue = (!total ? "" : txnType === "income" ? "+" : txnType === "expense" ? "−" : "") + totalPrimary;
  let footerMeta = totalAlt;
  const extraBefore = "";

  if (every) {
    footerLabel = `${txnType === "fixed" ? "Fixed costs a year" : typeLabel} in all countries, ${escapeHtml(year.label)}`;
  } else if (txnType === "fixed" && txnCountry === "US") {
    footerLabel = `Fixed costs a year in ${inHome(txnCountry)}`;
    footerValue = usd(total);
    footerMeta = `${usd(total / 12)} a month`;
  } else if (txnType === "fixed") {
    footerLabel = `Fixed costs a month in ${inHome(txnCountry)}`;
    footerMeta = `${say(total * 12)} a year${pair.other ? `, ≈ ${pair.beside(total * 12)}` : ""}`;
  }
  // Investments a home chooses itself: typed, or picked from Daily's transfers.
  const chosenHere = txnType === "invest" && !every && investChosen(state, txnCountry);
  if (chosenHere && householdMember && !investBook.busy && investBook.at === 0) void loadInvestBook();
  const investSource = txnType === "invest" && !every && !disabled
    ? `<div class="y-view">${pills("invest-source", { daily: "From Daily", chosen: "Chosen by you" }, chosenHere ? "chosen" : "daily", "Where these investments come from")}</div>`
    : "";

  return `
    <div class="b-page">
      ${pageTop({
        ...topOptions(every ? { action: "dash-currency", now: dashCurrency, all: currenciesOf(state) } : undefined),
        look: "transactions",
        title: "Transactions",
        body: `${homeSwitch("txn-country", homesOf(state), txnCountry, togetherName())}
          ${pills("txn-type", { expense: "Expenses", income: "Income", invest: "Invest", fixed: "Fixed" }, txnType, "What to list")}${YEAR_HERE}
          ${bigFigure(footerLabel, footerValue, footerMeta)}
          ${yearDashboard(rawList, linesOf, year, say)}
          ${txnType === "fixed"
            ? `<div class="d-pills">${(every ? homesOf(state) : [txnCountry]).map((home) => `<button type="button" class="is-main" data-action="add-txn" data-home="${escapeAttr(home)}" ${disabled}>${icon("plus")}Add ${addLabel.replace("+ ", "").toLowerCase()}${every ? ` ${escapeHtml(inHome(home) === homeName(home) ? `in ${homeName(home)}` : `in ${inHome(home)}`)}` : ""}</button>`).join("")}${bringBtn}${categoryBtn}</div>`
            : chosenHere
              ? `<p class="txn-from-daily">You choose these: add what you invested, or pick the transfers from Daily that were investments.</p>
                <div class="d-pills txn-invest-actions"><button type="button" class="is-main" data-action="add-txn" ${disabled}>${icon("plus")}Add investment</button><button type="button" data-action="invest-pick" ${disabled}>${icon("import")}Pick from Daily</button></div>`
              : `<p class="txn-from-daily">These come from Daily by themselves, month by month. To add or change one, use Daily.</p>`}`,
      })}
      ${extraBefore ? `<section class="d-panel txn-panel">${extraBefore}</section>` : ""}
        ${investSource}
        ${items.length ? `<div class="y-view">${pills("txn-view", { month: "By month", category: "By category" }, txnView, "How to list")}</div>` : ""}
        ${txnTable(items, {
          kind,
          pair,
          disabled: Boolean(disabled),
          emptyHtml: listFiltered
            ? `<div class="d-nothing">${icon("search")}<strong>Nothing matches</strong><p>Try other words, or choose All categories.</p></div>`
            : txnType === "fixed"
              ? `<div class="d-nothing">${icon("list")}<strong>No ${escapeHtml(typeLabel.toLowerCase())} yet</strong><p>Add the first one for ${escapeHtml(countryLabel)}${bringBtn ? ", or bring last year’s list" : ""}.</p></div>`
              : chosenHere
                ? `<div class="d-nothing">${icon("list")}<strong>No investments yet for ${escapeHtml(year.label)}</strong><p>Add what you invested in ${escapeHtml(countryLabel)}, or pick it from Daily.</p></div>`
              : `<div class="d-nothing">${icon("list")}<strong>Nothing in Daily for ${escapeHtml(year.label)}</strong><p>As soon as Daily has ${escapeHtml(typeLabel.toLowerCase())} in ${escapeHtml(every ? "any country" : inHome(txnCountry))}, it shows here.</p></div>`,
        })}
    </div>
  `;
}

/** The year's exchange rates, set on the Year page. */
function yearRates(year) {
  const disabled = setsRates() ? "" : "disabled";
  const yid = String(year.id || year.label);
  const liveFxAllowed = canFetchLiveFx(yid);
  const fxFrozen = Boolean(year.fxFrozen);
  const note = disabled
    ? liveFxAllowed && !fxFrozen
      ? `Follows today’s rate until the household owner freezes it. Every total in ${escapeHtml(yid)} uses it.`
      : `${escapeHtml(yid)} keeps this rate in Family, Daily and Zakat. Only the household owner can change it.`
    : fxFrozen
    ? `Frozen for ${escapeHtml(yid)}.${liveFxAllowed ? " Unfreeze it to follow today’s rate." : " Unfreeze it to change it."}`
    : liveFxAllowed
      ? `Follows today’s rate until you freeze it or type your own. Every total in ${escapeHtml(yid)} uses it.`
      : pastRatesNote(escapeHtml(yid), ratesOf(state, year));
  return yearRatesHtml({
    year: yid,
    rates: totalFigures(state, year.id).rates,
    note,
    locked: Boolean(disabled || fxFrozen),
    buttons: disabled ? "" : `<button type="button" data-action="fetch-fx" ${disabled || fxBusy || !liveFxAllowed || fxFrozen ? "disabled" : ""}>${fxBusy ? "Looking it up…" : "Get today’s rate"}</button>
      <button type="button" data-action="${fxFrozen ? "unfreeze-fx" : "freeze-fx"}" ${disabled}>${fxFrozen ? "Unfreeze" : "Freeze the rate"}</button>`,
  });
}


async function loadActivity(force = false) {
  if (!householdMember || activityFeed.busy || (!force && Date.now() - activityFeed.at < 30_000)) return;
  activityFeed.busy = true;
  try {
    const got = await cloudActivity();
    activityFeed = { events: Array.isArray(got?.events) ? got.events : [], at: Date.now(), busy: false, failed: false };
  } catch {
    activityFeed = { ...activityFeed, at: Date.now(), busy: false, failed: true };
  }
  if (tab === "activity") render();
}

function renderActivity() {
  void loadActivity();
  const given = { audit: state.audit || [], server: householdMember ? activityFeed.events : [], role: householdMember?.role || "", me: householdMember?.id || "" };
  return activityHtml({
    top: topOptions(),
    all: activityList({ ...given, who: activityWho }),
    kind: activityKindPick,
    who: householdMember ? activityWho : "",
    failed: Boolean(householdMember) && activityFeed.failed,
  });
}

const SECURITY_EVENT_LABELS = {
  login_failed: "Failed sign-in",
  mfa_failed: "Wrong authenticator code",
  passkey_failed: "Passkey that did not match",
  password_failed: "Wrong password while signed in",
  passkey_added: "Passkey added",
  passkey_removed: "Passkey removed",
  mfa_reset_by_owner: "Authenticator reset by the owner",
  recovery_key_made: "Recovery key made",
  recovery_key_used: "Recovery key used",
  recovery_key_failed: "Wrong recovery key",
  grant_given: "Barakah admin given access",
  family_view_given: "Barakah admin may look at Family",
  family_edit_given: "Barakah admin may change Family",
  daily_view_given: "Barakah admin may look at a Daily",
  daily_edit_given: "Barakah admin may change a Daily",
  family_access_stopped: "Barakah admin access to Family ended",
  daily_access_stopped: "Barakah admin access to a Daily ended",
  grant_stopped: "Barakah admin access ended",
};

function formatOpsTime(value) {
  if (!value) return "Not yet";
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return "Not yet";
  return date.toLocaleString();
}

/** This household's sign-in activity, for its owner. How the whole app is doing is the Barakah admin's. */
function renderOpsStatusCard() {
  if (opsStatusLoading && !opsStatus) return `<p class="muted">Loading…</p>`;
  if (!opsStatus || opsStatus.error) return `<p class="muted">Sign-in activity is unavailable right now.</p>`;
  const events = Array.isArray(opsStatus.securityEvents) ? opsStatus.securityEvents : [];
  const rows = events.length
    ? events.map((evt) => `<div class="ops-event-row"><strong>${escapeHtml(SECURITY_EVENT_LABELS[evt.kind] || "Security event")}</strong>
        <span class="muted">${escapeHtml(formatOpsTime(evt.createdAt))}</span></div>`).join("")
    : `<p class="muted">Nothing in the last 7 days.</p>`;
  return `<h3>Sign-in activity</h3>
    <p class="muted">Wrong passwords and codes, recovery keys and Barakah admin access on your household's accounts in the last 7 days. Email addresses are never shown.</p>
    <div class="ops-event-list stack-mt-10">${rows}</div>
    <div class="row stack-mt-10"><button type="button" data-action="refresh-ops-status" ${opsStatusLoading ? "disabled" : ""}>Refresh</button></div>`;
}

function ensureOpsStatusLoaded({ force = false } = {}) {
  if (!householdMember?.isOwner || opsStatusLoading) return;
  if (!force && opsStatus && Date.now() - opsStatusLoadedAt < 15_000) return;
  opsStatusLoading = true;
  cloudOpsStatus()
    .then((data) => {
      opsStatus = data;
      opsStatusLoadedAt = Date.now();
    })
    .catch(() => {
      opsStatus = { error: true };
      opsStatusLoadedAt = Date.now();
    })
    .finally(() => {
      opsStatusLoading = false;
      const typing = document.activeElement?.matches?.("input, textarea, select");
      if (tab === "owner" && householdMember?.isOwner && !typing) render();
    });
}

function membersHtml() {
  const isOwner = householdMember.isOwner;
  const members = householdMembers.length
    ? householdMembers
        .map((m) => {
          const isSelf = m.id === householdMember.id;
          const isOwnerRow = m.role === "owner";
          const toolbar =
            isOwner && !isOwnerRow
              ? `<div class="people-card-toolbar">
                  <label class="people-role-field">
                    <span class="people-role-label">Role</span>
                    <span class="select-wrap people-role-wrap">
                      <select class="people-role-select" data-member-role="${escapeAttr(m.id)}" aria-label="Role for ${escapeAttr(m.email)}">
                        ${roleOptionsHtml(m.role)}
                      </select>
                    </span>
                  </label>
                  <div class="people-card-toolbar-actions">
                    <button type="button" class="ghost" data-action="set-member-role" data-id="${escapeAttr(m.id)}" ${cloudBusy ? "disabled" : ""}>Save role</button>
                    <button type="button" class="ghost" data-action="revoke-member-sessions" data-id="${escapeAttr(m.id)}" ${cloudBusy ? "disabled" : ""}>Sign out devices</button>
                    ${m.mfaEnabled ? `<button type="button" class="ghost" data-action="reset-member-mfa" data-id="${escapeAttr(m.id)}" ${cloudBusy ? "disabled" : ""}>Reset authenticator</button>` : ""}
                    <button type="button" class="ghost danger-text" data-action="remove-member" data-id="${escapeAttr(m.id)}" ${cloudBusy ? "disabled" : ""}>Remove</button>
                  </div>
                </div>`
              : isOwner && isOwnerRow
                ? `<div class="people-card-toolbar">
                    <button type="button" class="ghost" data-action="revoke-member-sessions" data-id="${escapeAttr(m.id)}" ${cloudBusy ? "disabled" : ""} title="Sign out other devices">Sign out other devices</button>
                  </div>`
                : isSelf
                  ? `<div class="people-card-toolbar"><span class="muted people-card-you">You</span></div>`
                  : `<div class="people-card-toolbar"><span class="muted">—</span></div>`;
          return `<article class="people-card" data-motion-reveal>
            <div class="people-card-identity">
              ${avatarHtml({ ...m, role: m.role }, { size: "md", className: "avatar--settings" })}
              <div class="people-card-copy">
                <strong>${escapeHtml(m.name || "—")}</strong>
                <span class="muted people-card-email" title="${escapeAttr(m.email)}">${escapeHtml(m.email)}</span>
                <span class="chip">${escapeHtml(roleWord(m.role))}</span>
              </div>
            </div>
            ${toolbar}
          </article>`;
        })
        .join("")
    : `<p class="muted people-empty">No members loaded</p>`;
  return `<div class="card section panel-card"><div class="people-list">${members}</div></div>
    <div class="card section panel-card"><h3>What each role can do</h3><div class="stack-mt-10">${rolesHtml()}</div></div>
    <div class="card section panel-card"><h3>Rules and limits</h3><div class="stack-mt-10">${rulesHtml()}${limitsHtml()}</div></div>`;
}

function requestsHtml() {
  const accessRequests = householdAccessRequests.length
    ? householdAccessRequests
        .map(
          (req) => `<article class="people-card people-card-request" data-motion-reveal>
            <div class="people-card-main">
              <strong>${escapeHtml(`${req.firstName || ""} ${req.lastName || ""}`.trim() || "—")}</strong>
              <span class="muted people-card-email" title="${escapeAttr(req.email)}">${escapeHtml(req.email)}</span>
              <p class="muted people-reason">${escapeHtml(req.reason || "")}</p>
              <span class="muted">${req.createdAt ? escapeHtml(new Date(req.createdAt).toLocaleString()) : "—"}</span>
            </div>
            <div class="people-card-actions people-card-actions-stack">
              <label class="people-role-field">
                <span class="people-role-label">Access</span>
                <span class="select-wrap people-role-wrap">
                  <select class="people-role-select" data-access-role="${escapeAttr(req.id)}" aria-label="Access level for ${escapeAttr(req.email)}">
                    ${roleOptionsHtml()}
                  </select>
                </span>
              </label>
              <button type="button" class="primary" data-action="approve-access" data-id="${escapeAttr(req.id)}" ${cloudBusy ? "disabled" : ""}>Approve</button>
              <button type="button" class="ghost" data-action="deny-access" data-id="${escapeAttr(req.id)}" ${cloudBusy ? "disabled" : ""}>Deny</button>
            </div>
          </article>`
        )
        .join("")
    : `<p class="muted people-empty">No pending access requests</p>`;

  return `<div class="card section panel-card"><p class="muted">Approving someone emails them a link to register.</p><div class="people-list stack-mt-10">${accessRequests}</div></div>`;
}

function invitesHtml() {
  const invites = householdInvites.length
    ? householdInvites
        .map(
          (inv) => `<article class="people-card" data-motion-reveal>
            <div class="people-card-main">
              <strong class="people-card-email" title="${escapeAttr(inv.email)}">${escapeHtml(inv.email)}</strong>
              <span class="chip">${escapeHtml(roleWord(inv.role))}</span>
              <span class="muted">${escapeHtml(inviteStatusWord(inv.status))}</span>
            </div>
            <div class="people-card-actions">${
              inv.status === "pending"
                ? `<button type="button" class="ghost" data-action="revoke-invite" data-id="${escapeAttr(inv.id)}">Withdraw invite</button>`
                : inv.status === "revoked" || inv.status === "expired"
                  ? `<button type="button" class="ghost danger-text" data-action="delete-invite" data-id="${escapeAttr(inv.id)}">Delete</button>`
                  : "—"
            }</div>
          </article>`
        )
        .join("")
    : `<p class="muted people-empty">No invites yet</p>`;

  return `<div class="card section panel-card"><h3>Invite family</h3>
              <p class="muted">They get an email with a link to join, and a picture of what their role can do. You can change the role later.</p>
              <div class="fields-grid">
                <div class="field"><label for="invite-email">Email</label><input id="invite-email" data-invite-email type="email" placeholder="family@email.com" autocomplete="email" /></div>
                <div class="field"><label for="invite-name">Name (optional)</label><input id="invite-name" data-invite-name type="text" placeholder="Maryam" /></div>
              </div>
              <div class="stack-mt-10" data-invite-role>${rolePickerHtml("invite-role")}</div>
              <div class="row stack-mt-10">
                <button type="button" class="primary" data-action="create-invite" ${cloudBusy ? "disabled" : ""}>Send invite email</button>
                <button type="button" data-action="refresh-household">Refresh</button>
              </div>
              </div><div class="card section panel-card"><h3>Sent invites</h3><div class="people-list stack-mt-10">${invites}</div></div>`;
}

function profileHtml() {
  const m = householdMembers.find((x) => x.id === householdMember.id) || householdMember;
  return `<div class="card section panel-card"><article class="people-card"><div class="people-card-identity">
      ${avatarHtml({ ...m, role: householdMember.role }, { size: "md", className: "avatar--settings" })}
      <div class="people-card-copy"><strong>${escapeHtml(m.name || "—")}</strong><span class="muted people-card-email">${escapeHtml(m.email)}</span><span class="chip">${escapeHtml(roleWord(householdMember.role))}</span></div></div>
      <div class="people-card-photo">
                <label class="pill pill-file">${m.avatarData ? "Change photo" : "Upload photo"}<input hidden type="file" accept="image/jpeg,image/png,image/webp,image/gif" data-action="avatar-upload" ${cloudBusy ? "disabled" : ""} /></label>
                ${
                  m.avatarData
                    ? `<button type="button" class="ghost" data-action="avatar-clear" ${cloudBusy ? "disabled" : ""}>Remove photo</button>`
                    : `<span class="muted avatar-hint">Default uses your initials</span>`
                }
              </div></article></div>
    <div class="card section panel-card"><h3>What you can do</h3><div class="stack-mt-10">${roleCardHtml(householdMember.role)}</div><p class="muted stack-mt-10">${
      householdMember.isOwner ? "You own this household. You can change everything, and Manage household is yours alone."
        : householdMember.canEdit ? "You can add, change and delete transactions. Only the Owner can invite people or change the assistant."
          : householdMember.role === "contributor" ? "Everything in your Daily counts in Family. Ask the household owner if you need to change Family itself."
            : "Your own Daily is just for you. It isn't counted in Family. Ask the household owner if it should be."
    } Your Daily is private to you.</p><div class="row stack-mt-10"><button type="button" data-action="logout">Sign out</button></div></div>`;
}

function authenticatorHtml() {
  const mfaOn = Boolean(householdMember.mfaEnabled);
  return `<div class="card section panel-card">
      <h3>Authenticator</h3>
      <p class="muted">Asks for a code from your phone as well as your password, so a stolen password is not enough.</p>
      ${
        householdMember.mfaSetupRequired
          ? `<p class="muted"><strong>The Owner needs the authenticator.</strong> Turn it on before opening Family. Keep the backup codes in a password manager or somewhere safe.</p>`
          : ""
      }
      <p class="muted">Status: <strong>${mfaOn ? "Authenticator on" : "Authenticator off"}</strong></p>
      ${
        mfaRecoveryCodes?.length
          ? `<div class="field stack-mt-10"><label>Backup codes (save these now)</label><textarea readonly rows="4">${escapeHtml(mfaRecoveryCodes.join("\n"))}</textarea></div>`
          : ""
      }
      ${
        mfaSetupSecret
          ? `<div class="mfa-setup stack-mt-12">
              ${
                mfaSetupQr
                  ? `<div class="mfa-qr">
                      <img class="mfa-qr-img" src="${escapeAttr(mfaSetupQr)}" width="220" height="220" alt="Scan this QR code with your authenticator app" />
                      <p class="muted mfa-qr-hint">Scan with Google Authenticator, 1Password, Authy or any authenticator app</p>
                    </div>`
                  : ""
              }
              <div class="fields-grid">
                <div class="field"><label>Setup key <span class="muted">(to type it in yourself)</span></label><input readonly value="${escapeAttr(mfaSetupSecret)}" /></div>
                <div class="field"><label>Confirm code</label><input data-mfa-enable-code inputmode="numeric" maxlength="8" placeholder="123456" autocomplete="one-time-code" /></div>
              </div>
              <div class="row stack-mt-10">
                <button type="button" class="primary" data-action="mfa-enable" ${cloudBusy ? "disabled" : ""}>Turn on authenticator</button>
                <button type="button" class="ghost" data-action="mfa-cancel-setup" ${cloudBusy ? "disabled" : ""}>Cancel</button>
              </div>
            </div>`
          : `<div class="row stack-mt-10">
              ${
                mfaOn
                  ? householdMember.isOwner
                    ? ""
                    : `<button type="button" class="ghost" data-action="mfa-disable-prompt" ${cloudBusy ? "disabled" : ""}>Turn off authenticator</button>`
                  : `<button type="button" class="primary" data-action="mfa-setup-prompt" ${cloudBusy ? "disabled" : ""}>Turn on authenticator</button>`
              }
            </div>`
      }
      ${
        mfaOn && !mfaSetupSecret
          ? `<div class="fields-grid stack-mt-10" data-mfa-disable-form hidden>
              <div class="field"><label>Password</label><input data-mfa-disable-password type="password" autocomplete="current-password" /></div>
              <div class="field"><label>Authenticator or backup code</label><input data-mfa-disable-code inputmode="text" maxlength="40" autocomplete="one-time-code" autocapitalize="off" spellcheck="false" /></div>
            </div>
            <div class="row stack-mt-10" data-mfa-disable-actions hidden>
              <button type="button" class="ghost danger-text" data-action="mfa-disable" ${cloudBusy ? "disabled" : ""}>Turn off authenticator</button>
            </div>`
          : !mfaOn && !mfaSetupSecret
            ? `<div class="fields-grid stack-mt-10" data-mfa-setup-form ${householdMember.mfaSetupRequired ? "" : "hidden"}>
              <div class="field"><label>Confirm your password</label><input data-mfa-setup-password type="password" autocomplete="current-password" /></div>
            </div>
            <div class="row stack-mt-10" data-mfa-setup-actions ${householdMember.mfaSetupRequired ? "" : "hidden"}>
              <button type="button" class="primary" data-action="mfa-setup" ${cloudBusy ? "disabled" : ""}>Continue</button>
            </div>`
            : ""
      }
    </div>`;
}

function passkeysHtml() {
  return `<div class="card section panel-card"><h3>Passkeys</h3><p class="muted">Sign in with your face, fingerprint or screen lock, with no password or code to type. A passkey works only on Barakah’s own site and app.</p><div class="stack-mt-10" data-passkeys></div></div>`;
}

function passwordHtml() {
  const mfaOn = Boolean(householdMember.mfaEnabled);
  return `<div class="card section panel-card"><h3>Change your password</h3><p class="muted">Your other devices are signed out when it changes.</p><div class="fields-grid stack-mt-10">
        <div class="field"><label>Current password</label><input data-change-password-current type="password" autocomplete="current-password" /></div>
        <div class="field"><label>New password</label><input data-change-password-next type="password" autocomplete="new-password" /></div>
        ${
          mfaOn
            ? `<div class="field"><label>Authenticator or backup code</label><input data-change-password-code inputmode="text" maxlength="40" autocomplete="one-time-code" /></div>`
            : ""
        }
      </div>
      <div class="row stack-mt-10">
        <button type="button" class="primary" data-action="change-password" ${cloudBusy ? "disabled" : ""}>Change password</button>
      </div>
    </div>`;
}

function devicesHtml() {
  return `<div class="card section panel-card"><h3>Lost a phone or laptop?</h3><p class="muted">You stay signed in for 7 days on each device. This signs you out everywhere, here too. Then change your password. Passkeys keep working: remove the one on a lost device under Passkeys.</p>
    <div class="row stack-mt-10"><button type="button" class="danger" data-action="logout-all" ${cloudBusy ? "disabled" : ""}>Sign out all devices</button></div></div>`;
}

function backupHtml() {
  return `<div class="card section panel-card">
      <h3>Export</h3>
      <p class="muted">${householdMember ? "Everything saves to your household by itself. Export makes a copy to keep, print or open in a spreadsheet." : "Make a copy to keep, print or open in a spreadsheet."}</p>
      <div class="row stack-mt-10">
        <button type="button" class="primary" data-action="backup" ${viewer() ? "disabled" : ""}>Everything</button>
        <button type="button" data-action="export-menu">A year</button>
        ${householdMember ? '<button type="button" data-action="export-daily">Daily</button>' : ""}
      </div>
      <p class="muted stack-mt-10">Everything is a locked Excel file at first: it opens with the password you choose, and Barakah can bring it back.</p>
    </div>
    <div class="card section panel-card">
      <h3>Import</h3>
      <p class="muted">Bring back a file Barakah made, or transactions from a bank or another app. You see what is in it, and choose, before anything changes.</p>
      <div class="row stack-mt-10">
        <label class="pill pill-file${viewer() ? " is-disabled" : ""}"${viewer() ? ' aria-disabled="true"' : ""}>Choose a file<input hidden type="file" accept=".xlsx,.json,.csv,.tsv,.txt,application/json,text/csv,text/plain,application/vnd.openxmlformats-officedocument.spreadsheetml.sheet" data-action="restore" ${viewer() ? "disabled" : ""} /></label>
      </div>
    </div>`;
}

/** Only for the version without accounts, where a PIN on this device is the lock. */
function ownerPinHtml() {
  const locked = Boolean(state.ownerPassHash);
  const editing = !viewer();
  const cursorLabel = cursorSession?.ok
    ? cursorSession.name
      ? `Signed in as ${cursorSession.name}${cursorSession.email ? ` · ${cursorSession.email}` : ""}`
      : "Session active"
    : cursorSession?.expired
      ? "Sign-in expired"
      : "Session check unavailable on this device";
  return `<div class="card section panel-card">
      <div class="card-head"><div><h2>Owner PIN</h2><p class="muted">Signing out locks changes. You are signed out after a while without use, or after 4 hours. Then sign in again with your PIN.</p></div></div>
      <div class="session-box">
        <div class="fx-label">Sign-in</div>
        <div class="fx-value">${escapeHtml(cursorLabel)}</div>
        <div class="row stack-mt-10">
          <button type="button" data-action="cursor-relogin">Sign in again</button>
          <button type="button" data-action="refresh-session">Refresh session</button>
        </div>
      </div>
      <div class="field stack-mt-14">
        <label>${locked ? "Change owner PIN" : "Set owner PIN (required to unlock edits)"}</label>
        <div class="fx-controls">
          <input data-owner-pin type="password" autocomplete="new-password" minlength="4" placeholder="At least 4 characters" ${editing || !locked ? "" : "disabled"} />
          <button type="button" class="primary" data-action="set-owner-pin" ${editing || !locked ? "" : "disabled"}>
            ${locked ? "Update PIN" : "Save PIN"}
          </button>
        </div>
        <p class="muted fx-meta">${locked ? "Your PIN is kept scrambled on this device. Changes stay unlocked until you sign out, close the tab, stop using it for a while, or 4 hours pass." : "Set a PIN so Viewers can’t switch to Owner without it."}</p>
      </div>
    </div>`;
}

const inboxOn = () => Boolean(assistantPolicy?.enableLiveReplyInbox && assistantPolicy?.enableAssistant);

function ownerNeeds() {
  return needsOwner({
    requests: householdAccessRequests.length, waiting: ownerNews?.waiting || 0,
    ops: opsStatus?.error ? null : opsStatus, recovery: ownerNews?.recovery, mfa: householdMember.mfaEnabled, codesLeft: householdMember.recoveryCodesLeft || 0,
    unprotected: householdMembers.filter((m) => !m.mfaEnabled && m.role !== "owner").map((m) => m.name || m.email),
  });
}

function ensureOwnerNews() {
  if (!householdMember?.isOwner || Date.now() - ownerNewsAt < 30_000) return;
  ownerNewsAt = Date.now();
  const owner = householdMember.id;
  Promise.all([cloudOwnerLiveSessions().catch(() => null), cloudRecovery().catch(() => null)]).then(([chats, recovery]) => {
    if (householdMember?.id !== owner) return;
    ownerNews = { waiting: (chats?.sessions || []).filter((x) => x.status === "open" && x.lastSender !== "owner").length, recovery };
    if (tab === "owner" && !inTheMiddle()) render();
  });
}

function renderSettingsSpace(space) {
  if (!householdMember) return `<div class="s-space is-open"><div class="s-page">${cloudAvailable ? "" : ownerPinHtml()}${backupHtml()}${renderInstallCardHtml(escapeHtml)}</div></div>`;
  const wanted = space === "owner" ? ownerAt : settingsAt;
  const { role, name, email } = householdMember;
  const members = householdMembers.length;
  const pages = space === "owner" ? {
    overview: () => overviewHtml({
      needs: ownerNeeds(), ready: Boolean(ownerNews && opsStatus),
      facts: [["People", String(members || "—")], ["Invites waiting", String(householdInvites.filter((x) => x.status === "pending").length)], ["Assistant", !assistantPolicy ? "—" : assistantPolicy.enableAssistant ? "On" : "Off"],
        ["Failed sign-ins, 7 days", !opsStatus || opsStatus.error ? "—" : String((opsStatus.securityEvents || []).filter((x) => FAILED_SIGN_INS.includes(x.kind)).length)], ["Recovery key", !ownerNews?.recovery ? "—" : ownerNews.recovery.ready ? "Made" : "Not made"], ["Stored data", "Encrypted"]],
    }),
    messages: () => (assistantPolicy ? "<div data-inbox-here></div>" : '<div class="card section panel-card"><p class="muted">Loading…</p></div>'),
    people: (part) => ({ members: membersHtml, requests: requestsHtml, invites: invitesHtml })[part](),
    shares: () => '<div class="card section panel-card"><p class="muted">Each file is locked on your device first, so only the people you chose can read it.</p><div class="stack-mt-10" data-shares><p class="muted">Loading…</p></div></div>',
    apphelp: () => '<div data-app-help><p class="muted">Loading…</p></div>',
    assistant: (part) => renderAssistantSiteControlsCard(part),
    safety: (part) => (part === "sign-ins" ? `<div class="card section panel-card" data-ops-status="1">${renderOpsStatusCard()}</div>` : renderAssistantSiteControlsCard("emails")),
  } : {
    profile: profileHtml, security: (part) => ({ authenticator: authenticatorHtml, passkeys: passkeysHtml, password: passwordHtml, devices: devicesHtml })[part](),
    recovery: () => '<div class="card section panel-card"><p class="muted">Set these up now, while you can still sign in.</p><div class="stack-mt-10" data-recovery></div></div>',
    understand: () => '<div class="u-page" data-understand></div>', guides: () => "<div data-guides></div>", people: membersHtml, apphelp: () => '<div data-app-help><p class="muted">Loading…</p></div>', backup: backupHtml, alerts: () => renderPushCard(Boolean(householdMember.isOwner), escapeHtml),
    device: () => `<div class="card section panel-card"><h3>Look</h3><p class="muted">Light or dark, on this device.</p><div class="row stack-mt-10">${themeToggleHtml()}</div></div>${renderInstallCardHtml(escapeHtml)}`,
  };
  return spaceHtml({
    space, role, wanted, person: `${name || email}, ${role}`, body: (page, part) => pages[page](part),
    counts: space === "owner" ? { people: householdAccessRequests.length, "people.requests": householdAccessRequests.length, messages: ownerNews?.waiting || 0 } : {},
  });
}

function mountCharts(year) {
  if (!Chart) {
    void chartReady.then(() => mountCharts(year)).catch(() => {});
    return;
  }
  destroyCharts();
  const m = yearMetrics(year);
  const homes = homesOf(state);
  const unit = dashUnit();
  const alloc = moneyAllocation(year);
  const wealth = wealthMix(year);
  // Chart words are drawn in pixels, so they follow the page's own size.
  Chart.defaults.font.size = 0.75 * parseFloat(getComputedStyle(document.documentElement).fontSize);
  const darkCharts = getTheme() === "dark";
  const chartInk = darkCharts ? "#c5d4d8" : "#5c7278";
  const chartGrid = darkCharts ? "rgba(232,240,238,0.08)" : "rgba(20,36,40,0.06)";
  const motionOn = prefersChartMotion();
  const chartCommon = {
    responsive: true,
    maintainAspectRatio: false,
    animation: motionOn
      ? {
          duration: 1100,
          easing: "easeOutQuart",
          delay: (ctx) =>
            ctx.type === "data" ? ctx.dataIndex * 60 + (ctx.datasetIndex || 0) * 110 : 0,
        }
      : false,
    color: chartInk,
    plugins: {
      legend: { labels: { color: chartInk, boxWidth: 12, padding: 12 } },
    },
  };
  const doughnutAnim = motionOn
    ? { animateRotate: true, animateScale: true, duration: 1250, easing: "easeOutCubic" }
    : false;
  const axisGrid = { color: chartGrid };
  const axisTicks = { color: chartInk, callback: dashTick };

  const spend = document.getElementById("spendChart");
  const allocEl = document.getElementById("allocChart");
  const wealthEl = document.getElementById("wealthChart");
  const yoy = document.getElementById("yoyChart");
  const trend = document.getElementById("trendChart");

  mountChartWhenVisible(spend, () =>
    new Chart(spend, {
      type: "doughnut",
      data: {
        labels: homes.map(homeName),
        datasets: [
          {
            data: homes.map((x) => usdToDash(homeMetrics(m, x).expenseUsd, year)),
            backgroundColor: homes.map((x) => homeColor(state, x)),
            borderWidth: 0,
            hoverOffset: 6,
          },
        ],
      },
      options: {
        ...chartCommon,
        animation: doughnutAnim,
        cutout: "58%",
        plugins: { legend: { position: "bottom", labels: { color: chartInk, boxWidth: 12, padding: 14 } } },
      },
    })
  );

  if (alloc.length) {
    mountChartWhenVisible(allocEl, () =>
      new Chart(allocEl, {
        type: "doughnut",
        data: {
          labels: alloc.map((a) => a.label),
          datasets: [
            {
              data: alloc.map((a) => usdToDash(a.amount, year)),
              backgroundColor: alloc.map((a) => a.color),
              borderWidth: 0,
              hoverOffset: 6,
            },
          ],
        },
        options: {
          ...chartCommon,
          animation: doughnutAnim,
          cutout: "58%",
          plugins: { legend: { position: "bottom", labels: { color: chartInk, boxWidth: 12, padding: 14 } } },
        },
      })
    );
  }

  if (wealth.length) {
    mountChartWhenVisible(wealthEl, () =>
      new Chart(wealthEl, {
        type: "doughnut",
        data: {
          labels: wealth.map((w) => w.label),
          datasets: [
            {
              data: wealth.map((w) => usdToDash(w.amount, year)),
              backgroundColor: wealth.map((w) => w.color),
              borderWidth: 0,
              hoverOffset: 6,
            },
          ],
        },
        options: {
          ...chartCommon,
          animation: doughnutAnim,
          cutout: "55%",
          plugins: { legend: { position: "bottom", labels: { color: chartInk, boxWidth: 12, padding: 12 } } },
        },
      })
    );
  }

  mountChartWhenVisible(yoy, () => {
    const years = yearList();
    const metrics = years.map((y) => ({ ...yearMetrics(state.years[y]), year: state.years[y] }));
    return new Chart(yoy, {
      type: "bar",
      data: {
        labels: years,
        datasets: [
          {
            label: `Expenses ${unit}`,
            data: metrics.map((x) =>
              usdToDash(x.spendPool, x.year)
            ),
            backgroundColor: "#E0664C",
            borderRadius: 6,
          },
          {
            label: `Savings ${unit}`,
            data: metrics.map((x) => usdToDash(x.savings, x.year)),
            backgroundColor: "#2FB79A",
            borderRadius: 6,
          },
        ],
      },
      options: {
        ...chartCommon,
        plugins: { legend: { position: "bottom", labels: { color: chartInk, boxWidth: 12, padding: 10 } } },
        scales: {
          y: { beginAtZero: true, grid: axisGrid, ticks: axisTicks },
          x: { grid: { display: false }, ticks: { color: chartInk } },
        },
      },
    });
  });

  mountChartWhenVisible(trend, () => {
    const years = yearList();
    const metrics = years.map((y) => ({ ...yearMetrics(state.years[y]), year: state.years[y] }));
    return new Chart(trend, {
      type: "line",
      data: {
        labels: years,
        datasets: [
          {
            label: `Savings ${unit}`,
            data: metrics.map((x) => usdToDash(x.savings, x.year)),
            borderColor: "#2FB79A",
            backgroundColor: "rgba(47,183,154,0.2)",
            fill: true,
            tension: 0.35,
            pointRadius: 4,
            pointBackgroundColor: "#2FB79A",
          },
          {
            label: `Investments ${unit}`,
            data: metrics.map((x) => usdToDash(x.investPool, x.year)),
            borderColor: "#7B5CC4",
            backgroundColor: "rgba(123,92,196,0.12)",
            fill: true,
            tension: 0.35,
            pointRadius: 4,
            pointBackgroundColor: "#7B5CC4",
          },
          {
            label: `Net savings ${unit}`,
            data: metrics.map((x) => usdToDash(x.net, x.year)),
            borderColor: "#3d7a9a",
            backgroundColor: "transparent",
            tension: 0.35,
            borderDash: [6, 4],
            pointRadius: 4,
            pointBackgroundColor: "#3d7a9a",
          },
        ],
      },
      options: {
        ...chartCommon,
        plugins: { legend: { position: "bottom", labels: { color: chartInk, boxWidth: 12, padding: 10 } } },
        scales: {
          y: { beginAtZero: true, grid: axisGrid, ticks: axisTicks },
          x: { grid: { display: false }, ticks: { color: chartInk } },
        },
      },
    });
  });
}
let dailyPage = null;
/** What Daily needs from the household's ledger: its exchange rate, and a way to send totals into it. */
function dailyOptions(member) {
  const whole = (asks) => asks.map((ask) => ({ ...ask, member: member.id, owner: Boolean(member.isOwner) }));
  return {
    member, toast, canEdit: Boolean(member.canEdit) && !viewer(), place: dailyPlace,
    started(has) {
      try {
        if (has) localStorage.setItem(usesDaily(member), "1");
        else localStorage.removeItem(usesDaily(member));
      } catch {
        // Private browsing. Barakah opens on Year.
      }
    },
    rate: () => Number((state.years[String(new Date().getFullYear())] || activeYear())?.summary?.fxRate) || 0,
    years: () => fixedRates(state, new Date().getFullYear()),
    plan: (asks) => planDailySends(state, whole(asks)),
    waiting: (asks) => waitingSends(state, whole(asks)),
    copied: (ids, country, year) => copiedBefore(state, ids, country, year),
    // Saving Daily also changed the totals in Barakah.
    filled: () => void takeFilled(),
    async send(asks) {
      const done = applyDailySend(state, { asks: whole(asks) });
      if (!done.ok) throw new Error(done.message);
      persist();
      if (!(await flushCloudSave())) throw new Error("The server did not answer, so this may not be saved yet. Close this and look at Transactions before you send it again.");
      toast(done.message, 5000);
    },
  };
}

async function takeFilled() {
  try {
    // A change still waiting here is merged with the new totals when it is saved.
    if (!cloudSavePending) await reloadLedger();
    else if (!(await flushCloudSave())) return persist();
    if (!inTheMiddle()) render();
  } catch {
    // The next visit loads it.
  }
}
/** "Bring in from Daily" on Transactions. */
async function openBringFromDaily() {
  const member = householdMember;
  if (!member?.canEdit || viewer()) return toast("Sign in to make changes");
  try {
    dailyPage ||= import("./daily/ui.js");
    const { bringFromDaily } = await dailyPage;
    const given = dailyOptions(member);
    await bringFromDaily({ ...given, async send(asks) {
      await given.send(asks);
      render();
    } }, { country: oneCountry(), year: Number(state.activeYear) });
  } catch (error) {
    toast(error?.message || "Daily could not be opened. Try again.");
  }
}

/** The household's countries, from the same list as in Daily. */
async function openChooseHomes() {
  if (viewer()) return toast("Sign in to make changes");
  const before = homesOf(state);
  try {
    const { chooseCountries } = await import("./daily/forms.js");
    chooseCountries({
      chosen: before, most: MOST_HOMES,
      intro: "Choose every country your family earns, spends or invests in. Each one gets its own lists in its own currency.",
      note: "A country stays while it has transactions or an investment target.",
      detail: (code) => { const years = yearsWith(state, code); return years.length ? `used in ${years.join(", ")}` : ""; },
      locked: (code) => yearsWith(state, code).length > 0,
      async save(list) {
        const added = list.filter((x) => !before.includes(x));
        state.homes = list;
        persist(`Countries: ${homesOf(state).map(homeName).join(", ")}`);
        if (added.length) txnCountry = added[0];
        keepChoices();
        render();
        if (added.length) await rateNewHomes(added);
      },
    });
  } catch (error) {
    toast(error?.message || "The list could not be opened. Try again.");
  }
}
/** A new country starts with today's rate in this year and later ones. Earlier years are typed on Total. */
async function rateNewHomes(added) {
  const money = [...new Set(added.map(currencyOf))].filter((x) => x !== "USD" && x !== "INR");
  if (!money.length || !cloudAvailable) return;
  const rates = (await cloudRates().catch(() => null))?.rates;
  if (!rates) return;
  for (const [id, year] of Object.entries(state.years)) {
    if (!canFetchLiveFx(id) || year.fxFrozen) continue;
    for (const code of money) if (rates[code] && !year.rates?.[code]) year.rates = { ...year.rates, [code]: Number(rates[code].toPrecision(6)) };
  }
  persist("Added exchange rates for the new countries");
  render();
}

/** A redraw can come from something loading, so an open menu and the keyboard's place are put back after it. */
function keepPlace() {
  const at = app.contains(document.activeElement) ? document.activeElement : null;
  const data = at ? Object.entries(at.dataset).filter(([, value]) => value.length < 80) : [];
  const same = (el) => data.every(([name, value]) => el.dataset[name] === value);
  const find = !at ? null
    : at.id ? () => document.getElementById(at.id)
      : data.length ? () => [...app.querySelectorAll(at.localName)].find((el) => el.dataset.tab === at.dataset.tab && same(el))
        : at.classList.contains("s-title") ? () => app.querySelector(".s-title") : null;
  const more = app.querySelector(".b-more")?.getAttribute("aria-expanded") === "true";
  const menu = Boolean(app.querySelector(".b-menu[open]"));
  return () => {
    if (more) app.querySelector(".b-more")?.setAttribute("aria-expanded", "true");
    if (menu) app.querySelector(".b-menu")?.setAttribute("open", "");
    if (!at || document.activeElement !== document.body) return;
    find?.()?.focus({ preventScroll: true });
    if (at.closest(".tabs-rest") && document.activeElement === document.body) app.querySelector(".b-more")?.focus({ preventScroll: true });
  };
}

function render() {
  offerClearing(!householdMember || householdMember.isOwner);
  // Cloud household auth is the primary path. After sign-out (or before
  // sign-in), never paint the local Owner PIN / Settings shell.
  if (cloudAvailable && !householdMember) {
    if (!authScreen) authScreen = "home";
    renderAuthGate();
    return;
  }

  const year = activeYear();
  keepChoices();
  syncIndiaTotals(year);
  // Legacy Fixed / Investments tabs fold into Transactions.
  if (tab === "fixed" || tab === "investments") {
    txnType = tab === "investments" ? "invest" : "fixed";
    tab = "transactions";
  }
  if (
    !["dashboard", "transactions", "daily", "summary", "zakat", "activity", "settings", "owner"].includes(tab) ||
    (tab === "daily" && !householdMember) ||
    (tab === "owner" && !householdMember?.isOwner)
  ) {
    tab = "dashboard";
  }

  if (YEAR_PAGES.includes(tab)) yearPage = tab;
  const tabs = [
    // Each member has their own Daily, kept on the server, so it needs a signed-in member.
    ...(householdMember ? [["daily", "Daily", "chart.bar.fill", "overview"], ["daily", "Budget", "chart.pie.fill", "budget"], ["daily", "Wallets", "creditcard.fill", "wallets"]] : []),
    [yearPage, "Family", "calendar"],
    ...(householdMember ? [["daily", "Daily tools", "wrench.adjustable.fill", "tools"]] : []),
    ["zakat", "Zakat", "moon.stars.fill"],
    ["activity", "Activity", "clock"],
    ["settings", "Settings", "gear"],
    ...(householdMember?.isOwner ? [["owner", "Manage household", "key"]] : []),
  ];
  // These stay in the bar on every screen. Smaller screens keep the others under More.
  const mainTabs = householdMember ? 4 : 1;
  const isOpen = ([id, , , place]) => tab === id && (!place || place === dailyPlace);
  const tabButton = ([id, label, picture, place]) =>
    `<button type="button" class="pill ${isOpen([id, label, picture, place]) ? "active" : ""}" data-tab="${id}" ${place ? `data-place="${place}"` : ""} ${isOpen([id, label, picture, place]) ? 'aria-current="page"' : ""}>${icon(picture)}<span>${label}</span></button>`;

  let body = "";
  if (householdMember?.mfaSetupRequired) {
    tab = "settings";
    settingsAt = { page: "security", part: "authenticator" };
  }
  // Totals moved into Year and Daily; an old link opens the Year page.
  if (tab === "summary") tab = "dashboard";
  if (tab === "dashboard") body = renderDashboard(year);
  if (tab === "transactions") body = renderTransactions(year);
  if (tab === "daily") body = '<div class="daily" data-daily></div>';
  if (tab === "zakat") body = renderZakat(year);
  if (tab === "activity") body = renderActivity();
  if (tab === "settings") body = renderSettingsSpace("settings");
  if (tab === "owner") {
    ensureAssistantPolicyLoaded();
    ensureOpsStatusLoaded();
    ensureOwnerNews();
    body = renderSettingsSpace("owner");
  }

  const putBack = keepPlace();
  app.innerHTML = `
    <div class="app-surface">
    <div class="app-aurora" aria-hidden="true"></div>
    <div class="app-grid" aria-hidden="true"></div>
    <header class="chrome-sticky app-bar">
      <div class="brand-row">
        ${brandMarkHtml({ className: "brand-mark-shell", size: 40 })}
        <span class="b-brand">${escapeHtml(APP_BRAND_SHORT)}</span>
      </div>
      <nav class="tabs" aria-label="Sections">
        ${tabs.slice(0, mainTabs).map(tabButton).join("")}
        <button type="button" class="pill b-more ${tabs.slice(mainTabs).some(isOpen) ? "active" : ""}" data-action="tabs-more" aria-expanded="false" aria-controls="tabs-rest">${icon("dots")}<span>More</span></button>
        <div class="tabs-rest" id="tabs-rest">
          ${tabs.slice(mainTabs).map(tabButton).join("")}
          ${householdMember ? `<button type="button" class="pill b-help" data-action="settings-go" data-space="settings" data-page="guides" data-part="">${icon("book.fill")}<span>How to use</span></button>` : ""}
          <div class="shell-meta">
          ${themeToggleHtml({ compact: true })}
          ${
            cursorSession?.ok && cursorSession.name
              ? `<span class="meta-chip" title="${escapeAttr(cursorSession.email || "")}">${escapeHtml(cursorSession.name)}</span>`
              : ""
          }
          ${
            householdMember
              ? `<div class="account-cluster" role="group" aria-label="Account">
                  <button type="button" class="account-cluster-action" data-action="logout" title="Sign out of household">Sign out</button>
                  <span class="account-cluster-divider" aria-hidden="true"></span>
                  <button type="button" class="avatar-chip" data-action="open-profile" aria-label="${escapeAttr(`${householdMember.name || householdMember.email} · ${roleLabel()}`)}" title="${escapeAttr(roleLabel())}">${avatarHtml(householdMember, { size: "md", className: "avatar--header", labelled: false })}</button>
                </div>`
              : `${
                  viewer()
                    ? `<button type="button" class="meta-chip meta-action" data-action="role-owner" title="Sign in with the Owner PIN">Sign in</button>`
                    : `<button type="button" class="meta-chip meta-action" data-action="logout" title="Lock changes on this device">Sign out</button>`
                }<span class="meta-chip role-chip">${escapeHtml(roleLabel())}</span>`
          }
          </div>
        </div>
      </nav>
      ${householdMember ? `<div class="b-ask" role="group" aria-label="Assistant"><button type="button" data-action="open-assistant" aria-label="Ask Barakah">${icon("chat")}<span>Ask Barakah</span></button><button type="button" class="b-ask-talk" data-action="open-talk" aria-label="Talk to the assistant" title="Talk">${icon("mic")}</button></div>` : ""}
    </header>

    <main class="main-anim">
      ${renderSiteLockdownBanner()}
      ${householdMember ? appHelpBannerHtml({ ...appHelp, isOwner: Boolean(householdMember.isOwner) }) : ""}
      ${
        householdMember && viewer()
          ? `<div class="banner viewer-banner" role="status">
              <div><strong>Viewer · look only</strong><p class="muted stack-mt-4">You can look and export. Ask the household owner if you need to make changes.</p></div>
              <button type="button" class="primary" data-action="logout">Sign out</button>
            </div>`
          : !householdMember && viewer()
            ? `<div class="banner viewer-banner" role="status">
              <div><strong>Signed out · look only</strong><p class="muted stack-mt-4">Changes are locked on this device. Sign in with the Owner PIN to change Family.</p></div>
              <button type="button" class="primary" data-action="role-owner">Sign in</button>
            </div>`
          : ""
      }
      ${householdMember && state.onboardingDone ? offerHtml({ page: tab, member: householdMember.id, canEdit: Boolean(householdMember.canEdit) }) : ""}
      ${body}
    </main>
    <footer class="app-footer">
      <p class="footer-note">${!householdMember ? "Saved on this device" : tab === "daily" ? "Saved to your own Daily" : "Saved to your shared household"}</p>
    </footer>
    </div>
  `;

  applyDataCss(app);
  linkFieldLabels(app);
  if (tab === "dashboard") mountCharts(year);
  if (pendingSearchFocus) {
    const input = app.querySelector('[data-action="search"]');
    if (input) {
      input.focus();
      const pos = Number.isFinite(pendingSearchFocus.pos)
        ? pendingSearchFocus.pos
        : input.value.length;
      try {
        input.setSelectionRange(pos, pos);
      } catch {
        /* type=search may reject selection in some browsers */
      }
    }
    pendingSearchFocus = null;
  }
  putBack();
  requestAnimationFrame(() => {
    enhanceAppMotion(app);
    syncOwnerLiveInboxMount();
    showOnboarding();
  });
  if (bringSheet) renderBringFromPriorSheet();
  const shares = app.querySelector("[data-shares]");
  if (shares) void import("./share/ui.js").then(({ mountShares }) => mountShares(shares));
  const guides = app.querySelector("[data-guides]");
  if (guides) void import("./guide/ui.js").then(({ mountGuides }) => mountGuides(guides, guideOptions()));
  const daily = app.querySelector("[data-daily]");
  if (daily) {
    dailyPage ||= import("./daily/ui.js");
    const member = householdMember;
    dailyPage
      .then(({ mountDaily }) => {
        // The profile may have been refreshed meanwhile, which makes a new object for the same person.
        if (!daily.isConnected || householdMember?.id !== member.id) return;
        mountDaily(daily, { ...dailyOptions(householdMember), fresh: dailyFresh, part: dailyPart });
        [dailyFresh, dailyPart] = [false, ""];
      })
      .catch(() => {
        dailyPage = null;
        daily.innerHTML = '<p class="card section">Daily could not be opened. Check your connection, then choose Daily again.</p>';
      });
  }
  const appHelpPage = app.querySelector("[data-app-help]");
  if (appHelpPage && householdMember) {
    void mountAppHelp(appHelpPage, { isOwner: Boolean(householdMember.isOwner), hasCode: Boolean(householdMember.mfaEnabled), changed: async () => refreshAppHelp() });
  }
  const passkeys = app.querySelector("[data-passkeys]");
  if (passkeys && householdMember) {
    const member = householdMember;
    void import("./passkeys/ui.js").then(({ mountPasskeys }) => mountPasskeys(passkeys, { member, done: toast }));
  }
  const understand = app.querySelector("[data-understand]");
  if (understand && householdMember) {
    const member = householdMember;
    void import("./settings/understand.js").then(({ mountUnderstand }) => mountUnderstand(understand, { member, done: toast }));
  }
  const recovery = app.querySelector("[data-recovery]");
  if (recovery && householdMember) {
    const member = householdMember;
    void import("./recovery/ui.js").then(({ mountRecovery }) => mountRecovery(recovery, { member, changed: render }));
  }
}

// Paused by the Barakah admin while signed in: say so at once, whatever was being done.
window.addEventListener("barakah:paused", (event) => {
  if (householdMember) showPaused(event.detail);
});

const repaintPushCard = initPushCard(app, {
  isOwner: () => Boolean(householdMember?.isOwner),
  escapeHtml,
});

/** Pill switches change what is on show, and nothing that is saved. */
function chooseView(what, value) {
  // Only a home the household has, or all of them.
  const home = [EVERY, ...homesOf(state)].find((known) => known === value) ?? EVERY;
  if (what === "dash-home") dashHome = home;
  if (what === "dash-currency") dashCurrency = value;
  if (what === "zakat-currency") zakatCurrency = value;
  if (what.endsWith("-currency")) saveCurrency(what, value);
  if (what === "txn-country") txnCountry = home;
  if (what === "txn-type") txnType = ["income", "invest", "fixed"].includes(value) ? value : "expense";
  if (what === "txn-view") txnView = value === "category" ? "category" : "month";
  if (what === "activity-kind") activityKindPick = value;
  if (what === "activity-who") activityWho = ["me", "others"].includes(value) ? value : "all";
  if (what.startsWith("txn-")) {
    clearTxnSearch();
    categoryFilter = "all";
  }
  keepChoices();
  render();
  (app.querySelector(`[data-action="${what}"][data-value="${value}"]`) || app.querySelector(`[data-action="${what}"]`))?.focus({ preventScroll: true });
}

/** More and the page menu close when something else is chosen, or with Escape. */
function closeMenus(except = null) {
  const more = app.querySelector(".b-more");
  if (more && !except?.closest(".b-more, .tabs-rest")) more.setAttribute("aria-expanded", "false");
  const menu = app.querySelector(".b-menu[open]");
  if (menu && !except?.closest(".b-menu > summary")) menu.open = false;
}
document.addEventListener("click", (e) => closeMenus(e.target));
document.addEventListener("keydown", (e) => {
  if (e.key === "Escape") closeMenus();
});

/** On a phone the assistant's bar draws in while someone scrolls down, and opens again on the way up. */
let scrolled = 0;
window.addEventListener("scroll", () => {
  if (Math.abs(scrollY - scrolled) < 12) return;
  document.documentElement.classList.toggle("is-reading", scrollY > scrolled && scrollY > 80);
  scrolled = scrollY;
}, { passive: true });

app.addEventListener("click", (e) => {
  const tabBtn = e.target.closest("[data-tab]");
  if (tabBtn) {
    closeMenus();
    const next = tabBtn.dataset.tab;
    if (tabBtn.dataset.place) [dailyPlace, dailyFresh] = [tabBtn.dataset.place, true];
    if (next !== tab) {
      clearTxnSearch();
      categoryFilter = "all";
    }
    tab = next;
    render();
    if (tabBtn.dataset.place) window.scrollTo({ top: 0 });
    return;
  }
  const actionEl = e.target.closest("[data-action]");
  if (!actionEl) return;
  const action = actionEl.dataset.action;
  if (action === "toggle-theme") return;

  if (action === "tabs-more") {
    const open = actionEl.getAttribute("aria-expanded") !== "true";
    actionEl.setAttribute("aria-expanded", String(open));
    return;
  }
  if (action === "guide-offer" || action === "guide-skip") {
    const { page } = actionEl.dataset;
    actionEl.closest(".g-offer").remove();
    if (action === "guide-offer") openGuideFor(page);
    else markSeen(householdMember.id, page);
    return;
  }
  if (action === "open-assistant" || action === "open-talk") {
    document.querySelector('[data-assistant-fab="1"]')?.click();
    if (action === "open-talk") document.querySelector('.assistant-widget-panel:not([hidden]) [data-assistant-talk="1"][aria-pressed="false"]')?.click();
    return;
  }
  if (action.startsWith("invest-") && investAction(action, actionEl)) return;
  if (actionEl.dataset.value && ["dash-home", "dash-currency", "zakat-currency", "txn-country", "txn-type", "txn-view", "activity-kind", "activity-who"].includes(action)) {
    chooseView(action, actionEl.dataset.value);
    return;
  }
  if (action === "open-entries") {
    txnCountry = actionEl.dataset.home;
    tab = "transactions";
    chooseView("txn-type", actionEl.dataset.type);
    window.scrollTo(0, 0);
    return;
  }
  if (action === "add-year") void addYear();
  if (action === "choose-homes") return void openChooseHomes();
  if (action === "bring-from-daily") return void openBringFromDaily();
  if (action === "bring-from-prior") {
    openBringFromPriorSheet();
    return;
  }
  if (action === "delete-year") deleteYear();
  if (action === "reset") void resetSeed();
  if (action === "year-step") {
    const list = yearList();
    const next = list[list.indexOf(String(state.activeYear)) + Number(actionEl.dataset.step)];
    if (next) {
      closeTxnModals();
      state.activeYear = next;
      persist(`Opened ${next}`);
      render();
    }
    return;
  }
  if (action === "export-menu") openExportMenu();
  if (action === "export-pdf") exportPdf();
  if (action === "fetch-fx") fetchLiveFx();
  if (action === "freeze-fx") setFxFrozen(true);
  if (action === "unfreeze-fx") setFxFrozen(false);
  if (action === "export-daily") return void openDailyFromSettings("export");
  if (action === "backup") {
    exportBackup();
    return;
  }
  if (action === "pwa-install") {
    handlePwaInstallClick().then((result) => {
      if (result === "installed") toast("Barakah installed");
      else if (getPwaInstallState().isInstalled) render();
    });
    return;
  }
  if (action === "role-owner") {
    unlockOwnerMode();
    return;
  }
  if (HELP_ACTIONS.includes(action)) {
    void appHelpAction(action, { help: appHelp.help, hasCode: Boolean(householdMember?.mfaEnabled), changed: async () => refreshAppHelp() }).catch((err) => toast(err.message || "Could not stop it"));
    return;
  }
  if (action === "logout" || action === "role-viewer") {
    doLogout();
    return;
  }
  if (action === "settings-go") {
    const { space, page, part } = actionEl.dataset;
    const wanted = { page, part };
    tab = space;
    if (space === "owner") ownerAt = wanted;
    else settingsAt = wanted;
    const samePage = !page || actionEl.closest(".s-tabs");
    render();
    if (!samePage || !page) window.scrollTo({ top: 0 });
    // The button that was pressed is gone, so a keyboard or reader goes on from the new page.
    const next = samePage && page ? app.querySelector('.s-tabs [aria-pressed="true"]') : app.querySelector(".s-title");
    next?.focus({ preventScroll: true });
    return;
  }
  if (action === "open-profile") {
    settingsAt = { page: "profile" };
    tab = "settings";
    render();
    return;
  }
  if (action === "avatar-clear") {
    if (!householdMember) return;
    cloudBusy = true;
    render();
    cloudClearAvatar()
      .then(async (res) => {
        if (res.member) householdMember = { ...householdMember, ...res.member };
        await refreshHouseholdMeta();
        toast(res.message || "Profile photo removed");
        render();
      })
      .catch((err) => toast(err.message || "Could not remove photo"))
      .finally(() => {
        cloudBusy = false;
        render();
      });
    return;
  }
  if (action === "cursor-relogin") {
    cursorRelogin();
    return;
  }
  if (action === "refresh-session") {
    refreshCursorSession().then(() => {
      toast(cursorSession?.expired ? "Session expired — sign in again" : "Session refreshed");
      render();
    });
    return;
  }
  if (action === "auth-dismiss") {
    closeAuthModal();
    return;
  }
  if (action === "set-owner-pin") {
    setOwnerPin();
    return;
  }
  if (
    viewer() &&
    [
      "add-txn",
      "add-category",
      "add-zakat-asset",
      "zakat-edit",
      "zakat-delete",
      "zakat-delete-confirm",
      "zakat-reset-row",
      "zakat-prior-all",
      "zakat-prior-last2",
      "zakat-prior-last-to-last",
      "zakat-prior-clear",
      "zakat-prior-toggle",
      "bring-from-prior",
      "add-item",
      "add-income",
      "add-india-fixed",
      "add-usa-fixed",
      "add-invest",
      "txn-edit",
      "txn-delete",
      "txn-delete-confirm",
      "remove-item",
      "remove-income",
      "remove-india-fixed",
      "remove-usa-fixed",
    ].includes(action)
  ) {
    openAuthModal("login");
    return toast("Sign in to make changes");
  }
  if (action === "add-category") {
    openAddCategoryModal();
    return;
  }
  if (action === "add-zakat-asset") {
    openZakatAssetModal();
    return;
  }
  if (action === "zakat-nisab-price") {
    if (viewer()) return toast("Sign in to make changes");
    priceNisab(activeYear());
    return;
  }
  if (action === "zakat-prior-all") {
    const year = activeYear();
    setZakatPriorYearIds(year, null);
    persist(`Zakat ${year.id}: counts every earlier year`);
    render();
    return;
  }
  if (action === "zakat-prior-last2") {
    const year = activeYear();
    const { availableIds } = selectedPriorYearsForZakat(year);
    setZakatPriorYearIds(year, lastNPriorYearIds(availableIds, 2));
    persist(`Zakat ${year.id}: counts the last 2 earlier years`);
    render();
    return;
  }
  if (action === "zakat-prior-last-to-last") {
    const year = activeYear();
    const { availableIds } = selectedPriorYearsForZakat(year);
    setZakatPriorYearIds(year, lastToLastPriorYearIds(availableIds));
    persist(`Zakat ${year.id}: counts earlier years except the one just before`);
    render();
    return;
  }
  if (action === "zakat-prior-clear") {
    const year = activeYear();
    setZakatPriorYearIds(year, []);
    persist(`Zakat ${year.id}: counts no earlier years`);
    render();
    return;
  }
  if (action === "zakat-edit") {
    const category = actionEl.dataset.category;
    const id = actionEl.dataset.id || "";
    const year = activeYear();
    const { selectedYears } = selectedPriorYearsForZakat(year);
    const previousYear = selectedYears.length
      ? selectedYears[selectedYears.length - 1]
      : latestPriorYear(year.id);
    const sheet = resolveZakatSheet({
      year,
      previousYear,
      priorYears: selectedYears,
      customCategories: state.customCategories?.zakat || [],
      displayCurrency: zakatCurrency,
      homes: homesOf(state),
    });
    const row = sheet.rows.find((r) => (id && r.id === id)) || sheet.rows.find((r) => r.category === category) || { category, id };
    openZakatAssetModal({ row, item: findZakatAsset(year, { id, category }) });
    return;
  }
  if (action === "zakat-delete") {
    const category = actionEl.dataset.category;
    const id = actionEl.dataset.id || "";
    const year = activeYear();
    const { selectedYears } = selectedPriorYearsForZakat(year);
    const previousYear = selectedYears.length
      ? selectedYears[selectedYears.length - 1]
      : latestPriorYear(year.id);
    const sheet = resolveZakatSheet({
      year,
      previousYear,
      priorYears: selectedYears,
      customCategories: state.customCategories?.zakat || [],
      displayCurrency: zakatCurrency,
      homes: homesOf(state),
    });
    const row = sheet.rows.find((r) => (id && r.id === id)) || sheet.rows.find((r) => r.category === category) || { category, id };
    openZakatDeleteModal(row);
    return;
  }
  if (action === "zakat-reset-row") {
    const category = actionEl.dataset.category;
    const id = actionEl.dataset.id || "";
    if (!category && !id) return;
    // Gold/silver have no invest auto-fill — ignore restore.
    if (isMetalZakatCategory(category)) return;
    clearZakatAsset(activeYear(), { id, category });
    persist(`Zakat ${category || id}: filled in by itself again`);
    render();
    return;
  }
  if (
    action === "add-txn" ||
    action === "add-item" ||
    action === "add-income" ||
    action === "add-india-fixed" ||
    action === "add-usa-fixed" ||
    action === "add-invest"
  ) {
    if (action === "add-income") txnType = "income";
    else if (action === "add-invest") txnType = "invest";
    else if (action === "add-india-fixed" || action === "add-usa-fixed") txnType = "fixed";
    else if (action === "add-item") txnType = "expense";
    openTxnAddModal(activeTxnKind(actionEl.dataset.home || oneCountry()));
    return;
  }
  if (action === "txn-add-dismiss") {
    closeTxnAddModal();
    return;
  }
  if (action === "txn-edit") {
    const kind = actionEl.dataset.kind;
    const id = actionEl.dataset.id;
    const item = findTxnItem(kind, id);
    if (!item) return toast("That transaction isn’t there any more");
    openTxnAddModal(kind, { item });
    return;
  }
  if (action === "txn-delete") {
    const kind = actionEl.dataset.kind;
    const id = actionEl.dataset.id;
    const item = findTxnItem(kind, id);
    if (!item) return toast("That transaction isn’t there any more");
    openTxnDeleteModal(kind, item);
    return;
  }
  if (action === "txn-delete-dismiss") {
    closeTxnDeleteModal();
    return;
  }
  if (action === "txn-delete-confirm") {
    confirmTxnDelete(actionEl.dataset.kind, actionEl.dataset.id);
    return;
  }
  if (action === "panel-toggle") {
    const panel = actionEl.dataset.panel;
    if (panel && panel in panelOpen) {
      togglePanel(panel);
      render();
    }
    return;
  }
  if (action === "panels-toggle-all") {
    const group = actionEl.dataset.panelGroup;
    if (PANEL_GROUPS[group]) {
      setPanelGroup(group, !panelsAllOpen(group));
      render();
    }
    return;
  }
});

function onFieldChange(e) {
  const t = e.target;
  if (t.dataset.action === "year") {
    closeTxnModals();
    state.activeYear = t.value;
    persist(`Opened ${t.value}`);
    render();
    return;
  }
  if (t.dataset.action === "dash-home" || t.dataset.action === "txn-country") {
    chooseView(t.dataset.action, t.value);
    return;
  }
  if (t.dataset.action === "category-filter") {
    categoryFilter = t.value;
    render();
    return;
  }
  if (t.dataset.action === "zakat-rule") {
    if (viewer()) {
      openAuthModal("login");
      toast("Sign in to make changes");
      render();
      return;
    }
    const year = activeYear();
    const rules = { ...normalizeZakatRules(year.zakatRules || {}) };
    const { rule } = t.dataset;
    if (rule === "nisab") Object.assign(rules, { nisab: t.value, pricePerGram: 0, pricedOn: "" });
    if (rule === "longTerm") rules.longTerm = Number(t.value);
    if (rule === "solar") rules.solar = t.value === "1";
    if (rule === "standard") rules.standard = t.value;
    if (rule === "dueCalendar") rules.due = t.value ? { calendar: t.value, month: rules.due?.calendar === t.value ? rules.due.month : t.value === "islamic" ? 9 : 1, day: rules.due?.calendar === t.value ? rules.due.day : 1 } : null;
    if (rule === "dueMonth" && rules.due) rules.due = { ...rules.due, month: Number(t.value), day: Math.min(rules.due.day, rules.due.calendar === "islamic" ? 30 : new Date(Date.UTC(2024, Number(t.value), 0)).getUTCDate()) };
    if (rule === "dueDay" && rules.due) rules.due = { ...rules.due, day: Number(t.value) };
    year.zakatRules = normalizeZakatRules(rules);
    persist(`Zakat ${year.id}: rules changed`);
    render();
    if (rule === "nisab" && t.value) priceNisab(year);
    return;
  }
  if (t.dataset.action === "zakat-prior-toggle") {
    if (viewer()) {
      openAuthModal("login");
      toast("Sign in to make changes");
      t.checked = !t.checked;
      return;
    }
    const year = activeYear();
    const { availableIds, selectedIds } = selectedPriorYearsForZakat(year);
    const id = String(t.dataset.yearId || "");
    if (!id || !availableIds.includes(id)) return;
    const next = new Set(selectedIds);
    if (t.checked) next.add(id);
    else next.delete(id);
    const ordered = availableIds.filter((y) => next.has(y));
    // If every available year is checked, store null (= all, including future adds).
    setZakatPriorYearIds(
      year,
      ordered.length === availableIds.length ? null : ordered
    );
    persist(`Zakat ${year.id}: counts earlier years ${ordered.join(", ") || "none"}`);
    render();
    return;
  }
  if (t.dataset.action === "restore" && t.files?.[0]) {
    if (viewer()) {
      t.value = "";
      toast("Viewers can’t restore a backup");
      return;
    }
    const file = t.files[0];
    t.value = "";
    importBackup(file);
    return;
  }
  if (t.dataset.action === "avatar-upload" && t.files?.[0]) {
    const file = t.files[0];
    t.value = "";
    if (!householdMember) return;
    cloudBusy = true;
    render();
    fileToAvatarDataUrl(file)
      .then((dataUrl) => {
        if (!dataUrl) throw new Error("Use a JPEG or WebP photo under 96 KB after resize");
        return cloudSetAvatar(dataUrl);
      })
      .then(async (res) => {
        if (res.member) householdMember = { ...householdMember, ...res.member };
        await refreshHouseholdMeta();
        toast(res.message || "Profile photo updated");
        render();
      })
      .catch((err) => toast(err.message || "Could not upload photo"))
      .finally(() => {
        cloudBusy = false;
        render();
      });
    return;
  }
  if (viewer()) return;
  const row = t.closest(".line-item, .txn-row");
  if (row && t.dataset.field === "category") {
    const id = row.dataset.id;
    const year = activeYear();
    const list = row.dataset.fixed
      ? row.dataset.fixed === "india"
        ? year.indiaFixed || (year.indiaFixed = [])
        : year.usaFixed || (year.usaFixed = [])
      : row.parentElement?.id === "income"
        ? year.income
        : year.items;
    const item = list.find((x) => x.id === id);
    if (item) {
      item.category = t.value;
      persist(`Set category for ${item.label}`);
    }
  }
}
app.addEventListener("change", onFieldChange);

// The page may be redrawn while the file picker is open. The choice then arrives at a
// field that is no longer on the page, where the listener above cannot hear it.
app.addEventListener("click", (e) => {
  const field = e.target;
  if (!field.matches?.('input[type="file"]')) return;
  field.addEventListener("change", (event) => field.isConnected || onFieldChange(event), { once: true });
});

app.addEventListener("input", (e) => {
  const t = e.target;
  if (t.dataset.action === "search") {
    searchDraft = t.value;
    clearTimeout(applyTxnSearch._t);
    applyTxnSearch._t = setTimeout(() => applyTxnSearch(searchDraft, { focus: true }), 180);
    return;
  }
  if (viewer()) return;
  const year = activeYear();
  if (t.dataset.action === "monthly-invest") {
    setTargetFor(year, t.dataset.home, Number(t.value) || 0);
    persist(`Changed the monthly investment target in ${homeName(t.dataset.home)} · ${year.id}`);
    return;
  }
  if (t.dataset.rate) {
    if (t.disabled || year.fxFrozen || !setsRates()) return;
    const rate = Number(t.value);
    // Without a rate, money in this currency would vanish from every total.
    if (!Number.isFinite(rate) || rate <= 0) return;
    year.rates = { ...year.rates, [t.dataset.rate]: rate };
    rateTyped = year.id;
    persist(`Updated the ${t.dataset.rate} rate`);
    return;
  }
  if (t.dataset.summary) {
    const key = t.dataset.summary;
    if (t.readOnly || t.disabled) return;
    if (key === "fxRate" && !setsRates()) return;
    if (key === "fxRate" && year.fxFrozen) {
      toast("The exchange rate is fixed. Unfix it to change it.");
      return;
    }
    const val = Number(t.value) || 0;
    // Without a rate, rupees would count as dollars. The field shows the old one again when it is left.
    if (key === "fxRate" && !(val > 0)) return;
    const err = validateAmount(val);
    if (err && val !== 0) toast(err);
    year.summary[key] = val;
    if (key === "fxRate") {
      if (val > 0) rateTyped = year.id;
      syncFxDerived(year);
      // Keep derived USD / savings inputs in sync without a full re-render on every keystroke.
      refreshDerivedSummaryInputs(year);
    }
    persist(key === "fxRate" ? `Changed the ${year.id} exchange rate to ${val}` : `Changed a ${year.id} total to ${val}`);
    return;
  }
  const row = t.closest(".line-item, .txn-row");
  if (!row || !t.dataset.field || t.dataset.field === "category") return;
  const id = row.dataset.id;
  const field = t.dataset.field;
  let list = year.items;
  if (row.dataset.fixed === "india") {
    list = year.indiaFixed || (year.indiaFixed = []);
  } else if (row.dataset.fixed === "usa") {
    list = year.usaFixed || (year.usaFixed = []);
  }
  else if (row.parentElement?.id === "income") list = year.income || [];
  const item = list.find((x) => x.id === id);
  if (!item) return;
  if (field === "amount") {
    const val = Number(t.value) || 0;
    const err = validateAmount(val);
    if (err) toast(err);
    const prev = item.amount;
    item.amount = val;
    if (prev !== val) persist(`Changed ${item.label}: ${prev} → ${val}`);
  } else {
    item.label = t.value;
    persist(`Renamed a transaction to ${t.value}`);
  }
});

app.addEventListener(
  "blur",
  (e) => {
    if (
      e.target.matches(
        "[data-field='amount'], [data-summary], [data-rate], [data-action='monthly-invest']"
      )
    ) {
      // This year follows today's rate, so one that was typed is frozen once it is finished.
      const typed = state.years[rateTyped];
      if (typed && canFetchLiveFx(rateTyped) && !typed.fxFrozen) {
        typed.fxFrozen = true;
        persist(`Fixed the exchange rate for ${typed.id}`);
        toast(`Your rate is kept for ${typed.id}. Unfreeze it to follow today’s rate again.`);
      }
      rateTyped = "";
      if (["transactions", "dashboard"].includes(tab)) render();
    }
  },
  true
);

{
  // One-time: pin each known year to its 15 Nov USD→INR default when still on old seed rates.
  if (!state.fxNov15Anchored) {
    let changed = false;
    for (const [yid, year] of Object.entries(state.years || {})) {
      const next = defaultFxForYear(yid);
      const cur = Number(year?.summary?.fxRate);
      const looksLegacy =
        !Number.isFinite(cur) ||
        cur === 90 ||
        cur === 95 ||
        cur === 95.15 ||
        (yid === "2026" && Math.abs(cur - 95.15) < 0.001);
      if (looksLegacy && Number.isFinite(next) && next > 0 && cur !== next) {
        year.summary.fxRate = next;
        changed = true;
      }
      syncFxDerived(year);
    }
    state.fxNov15Anchored = true;
    if (changed) persist("Set exchange rates to the 15 November rates");
  } else {
    Object.values(state.years || {}).forEach((year) => syncFxDerived(year));
  }
}

app.addEventListener("keydown", (e) => {
  const t = e.target;
  if (t?.dataset?.action !== "search") return;
  if (e.key !== "Enter") return;
  e.preventDefault();
  applyTxnSearch(t.value, { focus: true });
});

/** type=search fires this on Enter and when the clear (×) control is used. */
app.addEventListener("search", (e) => {
  const t = e.target;
  if (t?.dataset?.action !== "search") return;
  applyTxnSearch(t.value, { focus: true });
});

document.addEventListener("keydown", (e) => {
  if (e.key !== "Escape") return;
  if (document.querySelector("[data-txn-delete-modal]")) {
    closeTxnDeleteModal();
    return;
  }
  if (document.querySelector("[data-category-add-modal]")) {
    closeCategoryModal();
    return;
  }
  if (document.querySelector("[data-txn-add-modal]")) {
    closeTxnAddModal();
    return;
  }
  if (authModalReason) {
    closeAuthModal();
    return;
  }
  const onboard = document.querySelector(".share-sheet .onboard [data-onboard-done]");
  if (onboard instanceof HTMLElement) {
    onboard.click();
    return;
  }
  const pwaGuide = document.querySelector("[data-pwa-guide]");
  if (pwaGuide) {
    pwaGuide.remove();
    return;
  }
  if (!householdMember && authScreen === "request") {
    handleLandingAction("home");
  }
});

document.addEventListener("visibilitychange", () => {
  if (document.visibilityState !== "visible") return;
  saveNow();
  void catchUp();
  ensureOwnerSessionFresh();
  refreshCursorSession().then(() => {
    if (tab === "settings" || cursorSession?.expired) render();
  });
});

document.addEventListener("click", (e) => {
  const themeBtn = e.target.closest('[data-action="toggle-theme"]');
  if (themeBtn) {
    e.preventDefault();
    const fieldSnap = [...app.querySelectorAll("input, textarea, select")].map((el) => ({
      checked: el instanceof HTMLInputElement && (el.type === "checkbox" || el.type === "radio") ? el.checked : null,
      value: el instanceof HTMLInputElement && el.type === "file" ? null : el.value,
    }));
    toggleTheme();
    render();
    [...app.querySelectorAll("input, textarea, select")].forEach((el, i) => {
      const snap = fieldSnap[i];
      if (!snap) return;
      if (snap.checked != null && el instanceof HTMLInputElement) el.checked = snap.checked;
      else if (snap.value != null) el.value = snap.value;
    });
    return;
  }

  const how = e.target.closest("[data-lp-how]");
  if (how) {
    // A plain click stays in this page; a new tab or window opens the address itself.
    if (e.metaKey || e.ctrlKey || e.shiftKey || e.button) return;
    e.preventDefault();
    handleLandingAction("features", how.dataset.lpHow);
    return;
  }

  const lp = e.target.closest("[data-lp]");
  if (lp) {
    e.preventDefault();
    handleLandingAction(lp.dataset.lp);
    return;
  }

  const actionEl = e.target.closest("[data-action]");
  if (!actionEl) return;
  const action = actionEl.dataset.action;
  if (action === "auth-dismiss") {
    closeAuthModal();
    return;
  }
  if (action === "txn-add-dismiss") {
    closeTxnAddModal();
    return;
  }
  // Delete from inside the edit form: it asks first, like Delete in the list.
  if (action === "txn-delete" && actionEl.closest("[data-txn-add-modal]")) {
    const item = findTxnItem(actionEl.dataset.kind, actionEl.dataset.id);
    if (!item) return void toast("Someone else deleted this transaction a moment ago");
    openTxnDeleteModal(actionEl.dataset.kind, item);
    return;
  }
  if (action === "txn-delete-dismiss") {
    closeTxnDeleteModal();
    return;
  }
  if (action === "txn-delete-confirm") {
    if (viewer()) {
      openAuthModal("login");
      return toast("Sign in to make changes");
    }
    confirmTxnDelete(actionEl.dataset.kind, actionEl.dataset.id);
    return;
  }
  if (action === "cursor-relogin") {
    cursorRelogin();
    return;
  }
  if (action === "approve-access" || action === "deny-access") {
    if (!householdMember?.isOwner) return;
    const id = actionEl.dataset.id;
    if (!id) return;
    const roleSel = [...document.querySelectorAll("[data-access-role]")].find(
      (el) => el.getAttribute("data-access-role") === id
    );
    const role = roleSel?.value || "viewer";
    cloudBusy = true;
    render();
    cloudDecideAccessRequest({
      id,
      action: action === "deny-access" ? "deny" : "approve",
      role,
    })
      .then(async (res) => {
        if (res.warning) toast(res.warning, Math.min(16000, 5000 + String(res.warning).length * 40));
        else toast(res.message || (action === "deny-access" ? "Request denied" : "Approved"));
        await refreshHouseholdMeta();
        render();
      })
      .catch((err) => toast(err.message || "Could not update access request"))
      .finally(() => {
        cloudBusy = false;
        render();
      });
    return;
  }
  if (action === "set-member-role") {
    if (!householdMember?.isOwner) return;
    const id = actionEl.dataset.id;
    if (!id) return;
    const roleSel = [...document.querySelectorAll("[data-member-role]")].find(
      (el) => el.getAttribute("data-member-role") === id
    );
    const role = roleSel?.value || "viewer";
    const them = householdMembers.find((x) => x.id === id);
    if (!them || them.role === role) return;
    const who = them.name || them.email;
    void confirmDaily({ title: `Make ${who} ${ROLES[role].a}?`, words: `${ROLES[role].about} ${roleChangeNote(them.role, role, who)} They will need to sign in again.`.replace("  ", " "), yes: `Make ${ROLES[role].name}` }).then((yes) => {
    if (!yes) return;
    cloudBusy = true;
    render();
    return cloudSetMemberRole({ id, role })
      .then(async (res) => {
        toast(res.message || "Role updated");
        await refreshHouseholdMeta();
        render();
      })
      .catch((err) => toast(err.message || "Could not update role"))
      .finally(() => {
        cloudBusy = false;
        render();
      });
    });
    return;
  }
  if (action === "revoke-member-sessions") {
    if (!householdMember?.isOwner) return;
    const id = actionEl.dataset.id;
    if (!id) return;
    cloudBusy = true;
    render();
    cloudRevokeMemberSessions(id)
      .then(async (res) => {
        toast(res.message || "Signed out of their devices");
        await refreshHouseholdMeta();
        render();
      })
      .catch((err) => toast(err.message || "Could not sign them out. Try again."))
      .finally(() => {
        cloudBusy = false;
        render();
      });
    return;
  }
  if (action === "remove-member") {
    if (!householdMember?.isOwner) return;
    const id = actionEl.dataset.id;
    if (!id) return;
    void confirmDaily({ title: "Remove this person?", words: "They lose access to the household straight away. Their own Daily and its receipts are deleted for good. The totals it sent to Family stay.", yes: "Remove" }).then((yes) => {
      if (!yes) return;
      cloudBusy = true;
      render();
      return cloudRemoveMember(id)
      .then(async (res) => {
        toast(res.message || "Member removed");
        await refreshHouseholdMeta();
        render();
      })
      .catch((err) => toast(err.message || "Could not remove member"))
      .finally(() => {
        cloudBusy = false;
        render();
      });
    });
    return;
  }
  if (action === "reset-member-mfa") {
    const person = householdMembers.find((m) => m.id === actionEl.dataset.id);
    if (!householdMember?.isOwner || !person) return;
    void import("./recovery/ui.js").then(({ resetAuthenticator }) =>
      resetAuthenticator({
        id: person.id,
        name: person.name || person.email,
        hasCode: householdMember.mfaEnabled,
        done: async (message) => {
          toast(message);
          await refreshHouseholdMeta().catch(() => {});
          render();
        },
      })
    );
    return;
  }
  if (action === "logout-all") {
    if (!householdMember) return;
    void confirmDaily({ title: "Sign out everywhere?", words: "Every phone and browser signed in to this account is signed out, this one too.", yes: "Sign out everywhere" }).then((yes) => {
    if (!yes) return;
    cloudBusy = true;
    render();
    return cloudLogoutAll()
      .then(() => {
        stopPush();
        clearSavedState();
        state = normalizeState(loadRaw());
        ledgerUpdatedAt = null;
        cloudSavePending = false;
        householdMember = null;
        activityFeed = { events: [], at: 0, busy: false, failed: false };
        householdMembers = [];
        householdInvites = [];
        householdAccessRequests = [];
        resetAssistantPolicyState();
        unmountAssistantWidget();
        void dailyPage?.then(({ forgetDaily }) => forgetDaily());
        mfaSetupSecret = "";
        mfaSetupQr = "";
        mfaRecoveryCodes = null;
        pendingMfaToken = "";
        authScreen = "home";
        landingAuthError = "";
        landingAuthNotice = "";
        tab = "dashboard";
        logoutOwner(state);
        closeAuthModal();
        cloudBusy = false;
        toast("Signed out of all devices");
        renderAuthGate();
      })
      .catch((err) => {
        toast(err.message || "Could not sign out all devices");
        cloudBusy = false;
        render();
      });
    });
    return;
  }
  if (action === "mfa-setup-prompt") {
    document.querySelector("[data-mfa-setup-form]")?.removeAttribute("hidden");
    document.querySelector("[data-mfa-setup-actions]")?.removeAttribute("hidden");
    document.querySelector("[data-mfa-setup-password]")?.focus();
    return;
  }
  if (action === "change-password") {
    if (!householdMember) return;
    const currentPassword = document.querySelector("[data-change-password-current]")?.value || "";
    const newPassword = document.querySelector("[data-change-password-next]")?.value || "";
    const code = document.querySelector("[data-change-password-code]")?.value || "";
    cloudBusy = true;
    render();
    cloudChangePassword({ currentPassword, newPassword, code })
      .then((res) => {
        if (res.member) householdMember = { ...householdMember, ...res.member };
        toast(res.message || "Password updated");
      })
      .catch((err) => toast(err.message || "Could not change password"))
      .finally(() => {
        cloudBusy = false;
        render();
      });
    return;
  }
  if (action === "mfa-setup") {
    if (!householdMember) return;
    const password = document.querySelector("[data-mfa-setup-password]")?.value || "";
    cloudBusy = true;
    render();
    cloudMfaSetup({ password })
      .then((res) => {
        mfaSetupSecret = res.secret || "";
        const qr = String(res.qrDataUrl || "");
        mfaSetupQr = /^data:image\/png;base64,[A-Za-z0-9+/=]+$/.test(qr) ? qr : "";
        mfaRecoveryCodes = null;
        toast(res.message || "Scan the QR code with your authenticator app");
      })
      .catch((err) => toast(err.message || "Could not start setting up the authenticator. Try again."))
      .finally(() => {
        cloudBusy = false;
        render();
      });
    return;
  }
  if (action === "mfa-cancel-setup") {
    mfaSetupSecret = "";
    mfaSetupQr = "";
    render();
    return;
  }
  if (action === "mfa-enable") {
    if (!householdMember || !mfaSetupSecret) return;
    const code = document.querySelector("[data-mfa-enable-code]")?.value || "";
    cloudBusy = true;
    render();
    cloudMfaEnable({ secret: mfaSetupSecret, code })
      .then((res) => {
        mfaSetupSecret = "";
        mfaSetupQr = "";
        mfaRecoveryCodes = res.recoveryCodes || [];
        if (householdMember) {
          householdMember.mfaEnabled = true;
          householdMember.mfaSetupRequired = false;
        }
        toast(res.message || "Authenticator enabled");
        if (householdMember) {
          openHousehold(householdMember).catch((err) => toast(err.message || "Could not open Family. Try again."));
        }
      })
      .catch((err) => toast(err.message || "Could not turn on the authenticator. Try again."))
      .finally(() => {
        cloudBusy = false;
        render();
      });
    return;
  }
  if (action === "mfa-disable-prompt") {
    document.querySelector("[data-mfa-disable-form]")?.removeAttribute("hidden");
    document.querySelector("[data-mfa-disable-actions]")?.removeAttribute("hidden");
    return;
  }
  if (action === "mfa-disable") {
    if (!householdMember) return;
    const password = document.querySelector("[data-mfa-disable-password]")?.value || "";
    const code = document.querySelector("[data-mfa-disable-code]")?.value || "";
    cloudBusy = true;
    render();
    cloudMfaDisable({ password, code })
      .then((res) => {
        if (householdMember) householdMember.mfaEnabled = false;
        mfaRecoveryCodes = null;
        toast(res.message || "Authenticator disabled");
      })
      .catch((err) => toast(err.message || "Could not turn off the authenticator. Try again."))
      .finally(() => {
        cloudBusy = false;
        render();
      });
    return;
  }
  if (action === "create-invite") {
    if (!householdMember?.isOwner) return;
    const email = document.querySelector("[data-invite-email]")?.value || "";
    const name = document.querySelector("[data-invite-name]")?.value || "";
    const role = givenRole(document.querySelector("[data-invite-role] input:checked")?.value) || "viewer";
    cloudBusy = true;
    cloudCreateInvite({ email, role, name })
      .then(async (res) => {
        const link = res.invite?.link || "";
        if (link) {
          try {
            await navigator.clipboard.writeText(link);
          } catch {
            /* clipboard optional; email is primary */
          }
        }
        if (res.emailed) {
          toast("Invite email sent");
        } else if (res.warning) {
          toast(res.warning, Math.min(16000, 5000 + res.warning.length * 40));
        } else {
          toast(link ? "Invite created — link copied" : "Invite created");
        }
        await refreshHouseholdMeta();
        render();
      })
      .catch((err) => toast(err.message || "Could not create invite"))
      .finally(() => {
        cloudBusy = false;
      });
    return;
  }
  if (action === "revoke-invite") {
    const id = actionEl.dataset.id;
    if (!id) return;
    cloudRevokeInvite(id)
      .then(async () => {
        toast("Invite withdrawn");
        await refreshHouseholdMeta();
        render();
      })
      .catch((err) => toast(err.message || "Could not withdraw the invite. Try again."));
    return;
  }
  if (action === "delete-invite") {
    const id = actionEl.dataset.id;
    if (!id) return;
    cloudDeleteInvite(id)
      .then(async () => {
        toast("Invite deleted");
        await refreshHouseholdMeta();
        render();
      })
      .catch((err) => toast(err.message || "Could not delete"));
    return;
  }
  if (action === "refresh-household") {
    refreshHouseholdMeta().then(() => render());
  }
  if (action === "refresh-ops-status") {
    if (!householdMember?.isOwner) return;
    ensureOpsStatusLoaded({ force: true });
    render();
    return;
  }
  if (action === "assistant-policy-save") {
    if (!householdMember?.isOwner || cloudBusy) return;
    const panel = document.querySelector('[data-assistant-site-controls="1"]');
    if (!panel) return;
    const patch = mergePolicy(assistantDraft || {}, assistantPolicyPatchFromDom(panel));
    assistantDraft = patch;
    cloudBusy = true;
    render();
    cloudSaveAssistantPolicy(patch)
      .then((res) => {
        assistantPolicy = res.policy || assistantPolicy;
        assistantDraft = null;
        assistantAllowed = res.allowed || assistantAllowed;
        syncAssistantWidgetMount();
        toast("Saved for everyone");
      })
      .catch((err) => toast(err?.message || "Could not save. Your changes are still here."))
      .finally(() => {
        cloudBusy = false;
        render();
      });
    return;
  }
  if (action === "assistant-policy-reload") {
    if (!householdMember?.isOwner || cloudBusy) return;
    assistantDraft = null;
    refreshAssistantPolicy();
    return;
  }
});

document.addEventListener("change", (e) => {
  const rules = e.target.closest?.('[data-assistant-site-controls="1"]');
  if (rules && !e.target.closest('[data-assistant-override-member="1"]')) {
    if (e.target.closest("[data-assistant-override-cap]")) rules.setAttribute("data-assistant-overrides-touched", "1");
    assistantDraft = mergePolicy(assistantDraft || {}, assistantPolicyPatchFromDom(rules));
    const other = rules.querySelector("[data-chat-other]");
    if (other) other.textContent = assistantDraft.chatProvider === "claude" ? "Grok" : "Claude";
    const note = document.querySelector("[data-assistant-unsaved]");
    if (note) note.textContent = "Not saved yet";
    // Save and Undo show only once there is something to save.
    document.querySelector("[data-assistant-save]")?.removeAttribute("hidden");
  }
  const overrideCap = e.target.closest?.("[data-assistant-override-cap]");
  const sel = e.target.closest?.('[data-assistant-override-member="1"]');
  if (!overrideCap && !sel) return;
  const panel = e.target.closest?.('[data-assistant-site-controls="1"]');
  if (!panel) return;
  if (overrideCap || sel) {
    panel.setAttribute("data-assistant-overrides-touched", "1");
  }
  if (sel && assistantPolicy) {
    syncAssistantOverrideCapsUi(panel, mergePolicy(assistantPolicy, assistantDraft), householdMembers);
  }
});

document.addEventListener("submit", (e) => {
  const form = e.target.closest("[data-lp-form]");
  if (!form) return;
  e.preventDefault();
  handleLandingForm(form);
});

setInterval(() => {
  if (householdMember || cloudAvailable) return;
  if (!ensureOwnerSessionFresh()) return;
  if (canEdit(state)) touchOwnerSession(state.ownerPassHash);
}, 60_000);

setInterval(() => {
  if (householdMember) return;
  if (cloudAvailable) return;
  refreshCursorSession().then(() => {
    if (cursorSession?.expired) render();
  });
}, 3 * 60_000);

setInterval(() => void catchUp(), 30_000);

// Back and Forward between the front door and "How it works", before sign-in.
window.addEventListener("popstate", () => {
  if (householdMember || !cloudAvailable || isInstalledPwa()) return;
  const screen = location.pathname === HOW ? "features" : "home";
  if (screen === "features" ? authScreen !== "features" : authScreen === "features") {
    authScreen = screen;
    landingAuthError = "";
    landingAuthNotice = "";
    renderAuthGate();
  }
  if (screen === "features") showPart();
});

// A link opened in a tab that already shows the app does not load the page again.
window.addEventListener("hashchange", () => {
  if (readShareLink(location.hash)) location.reload();
});

bootCloud().finally(() => {
  clearAuthParamsFromUrl();
});
