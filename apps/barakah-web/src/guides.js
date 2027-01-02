/**
 * How to use every feature: what it is, why it helps, the steps, and a small animated
 * demo with one picture per step. The website and the iPhone app both read this list.
 * Every name and amount here is made up. {H1} and {H2} become the household's own homes.
 */
import { CHANGE_GUIDES, changesOn } from "./assistant/changes.js";
const TEAL = "#145C5F", SKY = "#2C5C78", NIGHT = "#232B58", SLATE = "#2B3A4A";
const MINT = "#2FB79A", CORAL = "#E0664C", BLUE = "#3D7A9A", GOLD = "#DDA033", VIOLET = "#8C6BB8", INDIGO = "#5B63A8", GREEN = "#5F9A46", GREY = "#6B7FA8";

// What a picture can hold. Each app draws these in its own way.
const top = (title, value = "", note = "", color = TEAL) => ({ kind: "top", title, value, note, color });
const row = (icon, color, title, value = "") => ({ kind: "row", icon, color, title, value });
const field = (title, value) => ({ kind: "field", title, value });
const pick = (items, on = 0) => ({ kind: "pick", items, on });
const btn = (title, color = TEAL) => ({ kind: "button", title, color });
const me = (title) => ({ kind: "me", title });
const it = (title) => ({ kind: "it", title });
const ring = (percent, title, color = MINT) => ({ kind: "ring", percent, title, color });
const bars = (values, color = MINT) => ({ kind: "bars", values, color });
const sw = (title, on = true) => ({ kind: "switch", title, on });
/** A button named differently in the two apps. */
const btns = (web, ios, color = TEAL) => ({ kind: "button", title: web, ios, color });
const code = (title) => ({ kind: "code", title });
const done = (title) => ({ kind: "done", title });
const ask = (title, value, color = MINT) => ({ kind: "ask", title, value, color });
/** Where the finger goes. */
const tap = (block) => ({ ...block, tap: true });
/** A step in words, and its picture. `ios` replaces the words where the two apps differ. */
const step = (web, scene, ios) => ({ web, ios: ios || web, scene });

const ALL = ["owner", "editor", "contributor", "viewer"], EDIT = ["owner", "editor"], FEED = ["owner", "editor", "contributor"], OWNER = ["owner"];
/** `web` and `ios` say where "Try it" goes. A guide without one of them is not shown in that app.
 * `webFor` or `iosFor` narrows who sees it in that app, where the two apps allow different people. */
const GUIDES = [
  // ---- Start here ----
  { id: "dashboard", group: "Start here", for: ALL, icon: "house.fill", color: TEAL, title: "See the year at a glance",
    about: "Family adds up every home: what came in, what went out and what is left. It fills in from Daily by itself.",
    good: ["One number for all your homes", "Nothing to type twice"], web: "dashboard", ios: "dashboard",
    steps: [
      step("Open Family in the bar.", [top("Left this year", "$18,240", "of $64,000 earned"), tap(row("calendar", TEAL, "Family"))]),
      step("Choose All countries, or one country.", [top("Left this year", "$15,900", "{H2}"), tap(pick(["All countries", "{H1}", "{H2}"], 2)), bars([5, 7, 4, 8, 6])]),
      step("Use the arrows at the top to go to another year.", [tap(pick(["‹", "2026", "›"], 1)), top("Left this year", "$15,900", "2025")]),
      step("Click Income, Expenses or Investments to see the transactions behind it.", [ring(62, "Expenses"), tap(row("cart.fill", CORAL, "Expenses", "$21,300")), row("banknote.fill", MINT, "Income", "$64,000")], "Tap Income, Expenses or Investments to see the transactions behind it."),
    ] },
  { id: "years", group: "Start here", for: EDIT, icon: "calendar", color: GOLD, title: "Start or change a year",
    about: "Each year is kept on its own, so old years never change by accident.",
    good: ["A clean start every January", "Compare one year with another"], web: "dashboard", ios: "page/years",
    steps: [
      step("In Family, open the ••• menu at the top.", [top("Family", "2026"), tap(row("dots", GREY, "More actions"))], "Tap your profile button at the top, then Years and countries."),
      step("Choose Add a year.", [row("calendar", GOLD, "2026"), row("calendar", GOLD, "2025"), tap(btns("Add a year", "Add 2027"))], "Tap Add 2027."),
      step("Change year with the arrows below the homes.", [top("Family", "2027"), tap(pick(["‹", "2027", "›"], 1)), done("Your zakat rules are copied")], "Tap a year to show it, or use the arrows below the homes in Family."),
    ] },
  { id: "roles", group: "Start here", for: ALL, icon: "person.2.fill", color: BLUE, title: "Who can do what",
    about: "The Household owner runs it, Editors help with Zakat and investments, a Contributor's Daily counts in Family, and Viewers look.",
    good: ["Nobody changes something by mistake", "Your Daily is yours alone until you share it"], web: "settings/profile", ios: "page/people",
    steps: [
      step("Open Settings, then Profile to see your role.", [top("Settings", "", "Sara, Editor", SLATE), tap(row("person", MINT, "Profile", "Editor"))], "Tap your profile button at the top, then People to see your role."),
      step("Editors can change Zakat and investments added by hand. A Contributor's Daily counts in Family. Viewers only look.", [row("pencil", GOLD, "Editor", "Can change"), row("person", VIOLET, "Contributor", "Daily counts"), row("search", BLUE, "Viewer", "Can look")]),
      step("Need more? Ask the household owner to change your role.", [me("Could I be an Editor?"), it("Done, you can change Zakat now.")]),
    ] },

  { id: "start-household", group: "Start here", for: OWNER, icon: "house.fill", color: MINT, title: "Start a household from an invite",
    about: "A new household starts from a private link the Barakah admin sends. Whoever opens it becomes the Owner.",
    good: ["Other households cannot see yours", "You choose who joins, and what they can do"], web: "settings/recovery", ios: "page/security",
    steps: [
      step("Open the start link from the Barakah admin. It works once, for 7 days.", [top("Start the Rivera household"), field("Your email", "ana@example.com")]),
      step("Use the email it was sent to, and choose a password.", [field("Choose a password", "••••••••"), tap(btn("Start the household"))]),
      step("Then make your recovery key and invite your family.", [tap(row("key", GOLD, "Recovery key")), row("person.2.fill", BLUE, "Invite someone"), done("Your household is ready")]),
    ] },

  // ---- Family ----
  { id: "find-entry", group: "Family", for: ALL, icon: "list", color: BLUE, title: "Look through the year's transactions",
    about: "Every income, expense and investment from Daily, month by month or grouped by category.",
    good: ["Looks just like Daily", "The total for the year at the top"], web: "transactions", ios: "transactions",
    steps: [
      step("Open Transactions in Family, then choose All countries or one home, and the kind.", [top("Transactions", "", "", SKY), pick(["All countries", "{H1}", "{H2}"], 0), tap(pick(["Expenses", "Income", "Invest"], 0))]),
      step("Each month is listed with its transactions, newest first.", [top("December 2026", "$2,140", "", SKY), row("basket.fill", MINT, "Groceries", "$96"), row("fork.knife", BLUE, "Dinner", "$48")]),
      step("Choose By category to see groups and categories, as in Daily. Open one to see its months.", [tap(pick(["By month", "By category"], 1)), row("house.fill", BLUE, "Home", "$30,000"), row("basket.fill", MINT, "Food", "$6,480")]),
      step("Use the arrows at the top to go to another year.", [tap(pick(["‹", "2026", "›"], 1))]),
    ] },
  { id: "change-entry", group: "Family", for: ALL, icon: "pencil", color: GOLD, title: "Change or delete a transaction",
    about: "Fix a wrong amount, or delete something added twice. Change it in Daily and Family follows.",
    good: ["One place to change it", "Activity remembers who changed what"], web: "daily/overview/list", ios: "daily",
    steps: [
      step("Open the transaction in Daily.", [row("basket.fill", MINT, "Groceries", "$96"), tap(btn("Edit"))], "Tap the transaction in Daily."),
      step("Correct it, then save. Family changes by itself.", [field("Amount", "$69"), tap(btn("Save")), done("Updated in Daily and Family")]),
      step("To delete it, choose Delete. An Owner or Editor can do the same to an investment added by hand, in Family under Invest.", [row("basket.fill", MINT, "Groceries", "$96"), tap(btn("Delete", CORAL))], "To delete it, tap Delete at the bottom. An Owner or Editor can do the same to an investment added by hand, in Family under Invest."),
    ] },
  { id: "exchange-rate", group: "Family", for: OWNER, icon: "arrow.left.arrow.right", color: GOLD, title: "Set the year's exchange rates",
    about: "This year follows today's rate until you freeze it. A finished year keeps its own rate, in Family, Daily and Zakat.",
    good: ["The rates used show under every combined total", "Freeze a finished year so it never moves"], web: "settings/rates", ios: "page/rates",
    steps: [
      step("Open Settings, then Currencies and rates.", [top("Settings", "", "", SLATE), tap(row("arrow.left.arrow.right", GREEN, "Currencies and rates"))], "Tap your profile button at the top, then Currencies and rates."),
      step("This year follows today's rate. Type your own to keep it instead.", [field("Indian Rupee", "$1 = ₹86.2")]),
      step("Freeze it when the year is finished.", [tap(btn("Freeze")), done("2025 stays as it is")]),
    ] },
  { id: "activity", group: "Family", for: ALL, icon: "clock", color: BLUE, title: "See who changed what",
    about: "Changes to Family, sign-ins and sharing, newest first. The Owner sees everyone's sign-ins; others see their own.",
    good: ["Filter by money, Daily, sharing, security or settings", "Easy to spot a mistake and fix it"], web: "activity", ios: "page/activity",
    steps: [
      step("Open Activity.", [top("Activity", "", "", SLATE), tap(row("clock", BLUE, "Activity"))], "Tap your profile button at the top, then Activity."),
      step("Each row shows what changed, who did it and when.", [row("banknote.fill", MINT, "Sara added Groceries", "2 min"), row("lock.fill", BLUE, "Omar signed in", "1 hr"), row("hands.sparkles.fill", GOLD, "Barakah admin saw yearly totals", "Today")]),
      step("Choose a kind to see only that.", [tap(pick(["All", "Money", "Security"], 1)), row("banknote.fill", MINT, "Omar changed Rent", "1 hr")]),
      step("Choose Me or Others to see your own changes or everyone else's.", [tap(pick(["Everyone", "Me", "Others"], 1)), row("banknote.fill", MINT, "You added Groceries", "2 min")]),
    ] },
  { id: "reports", group: "Family", for: ALL, icon: "export", color: CORAL, title: "Make a report to print or share",
    about: "Turn the year into a designed PDF with the Dashboard's figures, rates and charts, an Excel file, a CSV or a picture.",
    good: ["Ready for an accountant or a family talk", "Send it with WhatsApp, Messages or email"], web: "settings/backup", ios: "page/exports",
    steps: [
      step("Open Settings, then Reports and backup. The Export arrow in Family opens it too.", [top("Reports and backup", "", "", SLATE), tap(row("doc", CORAL, "PDF report")), row("calendar", GREEN, "Daily")], "Tap your profile button at the top, then Reports and backup."),
      step("Choose PDF, Excel, CSV or a picture. Turn off any part of the PDF you don't need.", [tap(pick(["PDF", "Excel", "CSV"], 0)), sw("Rates and giving", true), sw("Transactions", false)]),
      step("Click Make the PDF. Look at it first, then print, download or share.", [ring(58, "Preview"), tap(btns("Print or save as PDF", "Share"))], "Tap Make the PDF. Look at it first, then share."),
    ] },

  // ---- Zakat ----
  { id: "zakat", group: "Zakat", for: ALL, icon: "moon.stars.fill", color: INDIGO, title: "See what zakat is due",
    about: "Zakat adds up what counts, takes away what you owe, and works out 2.5%.",
    good: ["No calculator needed", "Shows how each number was reached"], web: "zakat", ios: "zakat",
    steps: [
      step("Open Zakat.", [top("Zakat due", "$612", "2.5% of $24,480", NIGHT)]),
      step("See each thing you own and how much of it counts.", [row("banknote.fill", MINT, "Cash", "$14,000"), row("sparkles", GOLD, "Gold", "$8,100"), tap(row("rise", BLUE, "Shares", "$2,380"))]),
      step("See what is left to give. Zakat you record in Daily counts as given.", [top("Left to give", "$212", "$612 due, $400 given so far", NIGHT), row("heart.fill", GREEN, "Given so far", "$400")]),
      step("Switch between dollars and rupees.", [tap(pick(["USD", "INR"], 1)), top("Zakat due", "₹52,020", "", NIGHT)]),
    ] },
  { id: "zakat-mine", group: "Zakat", for: FEED, icon: "banknote.fill", color: MINT, title: "Count your money for zakat",
    about: "From 2027, zakat counts what you have in Daily: banks and cash, investments, and debts, in every country.",
    good: ["Nothing to type again each year", "Your household sees only your totals, never your accounts"], web: "zakat", ios: "zakat",
    steps: [
      step("In Zakat, look at your own figures, then say yes to count them. You can say no at any time. Until someone says yes, zakat counts earlier years.", [row("banknote.fill", MINT, "Banks and cash", "$24,000"), row("rise", BLUE, "Investments", "$9,000"), tap(btn("Count my money", INDIGO))]),
      step("Tap a line to see it by country, and how it was worked out.", [tap(row("house.fill", BLUE, "{H1}", "$18,000")), row("house.fill", GREEN, "{H2}", "$6,000")]),
      step("This year's new money is what came in, less what you spent. It waits until next year, unless your household counts it.", [row("banknote.fill", GREEN, "Came in", "$30,000"), row("cart.fill", CORAL, "Spent", "$22,000"), row("calendar", GOLD, "New this year", "$8,000")]),
      step("Retirement, children's accounts, insurance and gift cards are left out. Turn one on to count it.", [tap(sw("Count my retirement account"))]),
      step("Cards and loans in Daily come off. Type a loan's monthly payment, so the next 12 months are taken off.", [field("Monthly payment", "$250"), row("building.columns.fill", CORAL, "Comes off", "$3,000")]),
    ] },
  { id: "zakat-assets", group: "Zakat", for: EDIT, icon: "plus", color: GOLD, title: "Add what you own or owe",
    about: "Savings, gold, shares, retirement money, property to sell, and debts.",
    good: ["The right share of each thing is counted for you", "Debts bring the amount down"], web: "zakat", ios: "zakat",
    steps: [
      step("In Zakat, click Add something you own.", [top("Zakat", "", "", NIGHT), tap(btn("+ Add something you own", INDIGO))], "In Zakat, tap Add something you own or owe."),
      step("Choose what it is.", [row("banknote.fill", MINT, "Savings"), tap(row("rise", BLUE, "Shares")), row("house.fill", CORAL, "Property to sell")]),
      step("Type the amount and save.", [field("Amount", "$9,500"), field("How much of it counts", "30%"), tap(btn("Save", INDIGO))]),
      step("In a new year, gold and silver come over from last year once your money is counted from Daily. If it is not, choose Copy from last year and tick what you still have.", [tap(btn("Copy from last year", INDIGO)), row("sparkles", GOLD, "Gold, 20 g", "$2,200")]),
      step("For a 401(k), IRA, pension or NPS, add the tax and penalty you would pay to cash it out today.", [field("Tax if cashed out", "22%"), field("Early withdrawal penalty", "10%"), row("building.columns.fill", BLUE, "Counts after tax", "$6,460")]),
    ] },
  { id: "categories", group: "Zakat", for: EDIT, icon: "tag.fill", color: CORAL, title: "Add your own Zakat category",
    about: "For something you own that the list does not have. Categories for income and spending are in Daily tools.",
    good: ["Every kind of wealth has a place", "It stays for the years after"], web: "zakat", ios: "zakat",
    steps: [
      step("In Zakat, click New category.", [top("Zakat", "", "", NIGHT), tap(btn("New category", INDIGO))], "In Zakat, tap Add something you own or owe, and go down to Your own."),
      step("Name it, then click Add category.", [tap(field("Name", "Rare coins")), btn("Add category", INDIGO), done("Rare coins is ready to use")], "Tap Add a category, name it, then tap Add."),
    ] },
  { id: "gold", group: "Zakat", for: EDIT, icon: "sparkles", color: GOLD, title: "Use today's gold and silver price",
    about: "Type the grams and the purity once. Today's price is looked up in your country's money, or you type your own.",
    good: ["No searching for prices", "Works for 24, 22 and 18 karat"], web: "zakat", ios: "zakat",
    steps: [
      step("Add gold or silver.", [tap(row("sparkles", GOLD, "Gold jewellery")), row("sparkles", GREY, "Silver")]),
      step("Type the weight and choose the purity. From 2027, also type what you bought since last Ramadan: it waits a year.", [field("Weight in grams", "48"), field("Bought since last Ramadan", "8 g"), tap(pick(["24K", "22K", "18K"], 1))]),
      step("Today's price is looked up. Choose how much of it counts.", [row("sparkles", GOLD, "48 g of 22K", "$5,480"), done("Price from today"), pick(["100%", "90%", "80%"], 2)], "Today's price is looked up. Tap Count to choose how much of it counts."),
    ] },
  { id: "zakat-rules", group: "Zakat", for: EDIT, icon: "gear", color: VIOLET, title: "Follow your own school's rules",
    about: "Scholars differ on the minimum, its weights, long-term shares, new money and the length of the year. Choose what your family follows.",
    good: ["The answer fits your practice", "Each choice is explained"], web: "zakat", ios: "zakat",
    steps: [
      step("In Zakat, go down to Your rules.", [top("Zakat", "", "", NIGHT), tap(row("gear", VIOLET, "Your rules"))]),
      step("Choose the least amount (nisab), how much of long-term shares counts, and a lunar or solar year.", [tap(pick(["87.48 g of gold", "612.36 g of silver"], 1)), pick(["Lunar year", "Solar year"], 0)]),
      step("Choose the weights: Hanafi (87.48 g gold, 612.36 g silver) or rounded (85 g, 595 g).", [tap(pick(["Hanafi", "Rounded"], 0)), row("sparkles", GOLD, "Least amount", "612.36 g of silver")]),
      step("Choose how investments count, and from 2027 whether this year's new money does. Some scholars leave it out until it has been yours for a year. Many count all you have on your Zakat day.", [tap(pick(["What you put in", "Worth now"], 0)), pick(["Leave new money out", "Count it"], 0), row("calendar", INDIGO, "New this year", "$8,000")]),
      step("The amount due changes at once. Ask a scholar if unsure.", [top("Zakat due", "$640", "Above 612.36 g of silver", NIGHT), done("Rules saved")]),
    ] },

  { id: "zakat-freeze", group: "Zakat", for: OWNER, icon: "snowflake", color: BLUE, title: "Freeze a year's zakat",
    about: "When a year is done, keep its zakat as it is. Nothing in Daily, Family, exchange rates or prices moves it.",
    good: ["Old years stay as you left them", "Family's income and expenses keep working"], web: "zakat", ios: "zakat",
    steps: [
      step("In Zakat, open the year and click Freeze Zakat.", [top("Left to give", "$2", "$612 due, $610 given so far", NIGHT), tap(btn("Freeze Zakat", BLUE))], "In Zakat, open the year and tap Freeze Zakat."),
      step("Look at what was due and given. If a small difference is left, you can count the year as fully given.", [row("moon.stars.fill", INDIGO, "Due", "$612"), row("heart.fill", GREEN, "Given", "$610"), tap(sw("Count as fully given"))]),
      step("Everyone sees that it is frozen, by whom and when. If your records change later, it says so and the figures stay.", [row("snowflake", BLUE, "Frozen on 3 January 2027", "Settled"), done("Zakat for 2026 is frozen")]),
      step("Need to change it? Unfreeze it, and it is worked out again from your records today.", [tap(btn("Unfreeze", BLUE))]),
    ] },
  { id: "zakat-date", group: "Zakat", for: EDIT, icon: "calendar", color: INDIGO, title: "Keep your zakat date",
    about: "Set the day your zakat year ends, on the Islamic or the usual calendar. On iPhone, the reminder follows it.",
    good: ["An Islamic date moves about 11 days earlier each year, worked out for you", "The iPhone reminder arrives on the right day"], web: "zakat", ios: "zakat",
    steps: [
      step("In Zakat, go down to Your zakat date.", [top("Zakat", "", "", NIGHT), tap(row("calendar", INDIGO, "Your zakat date"))]),
      step("Choose the Islamic calendar, then the month and day.", [tap(pick(["Islamic", "Usual"], 0)), field("Month", "Ramadan"), field("Day", "1")]),
      step("See when it falls next.", [row("moon.stars.fill", INDIGO, "1 Ramadan", "8 Feb"), done("Date saved")]),
    ] },

  // ---- Daily ----
  { id: "daily-start", group: "Daily", for: ALL, icon: "wallet.pass.fill", color: BLUE, title: "Set up your Daily",
    about: "Daily is your own private place for everyday money. Start with one wallet.",
    good: ["Only you can see it until you share it", "Ready in under a minute"], web: "daily/wallets", ios: "daily/wallets",
    steps: [
      step("Open Wallets in the bar and choose Add a wallet.", [top("Wallets", "", "Start with a wallet"), tap(btn("Add a wallet"))]),
      step("Name it and type what is in it now.", [field("Name", "Everyday bank"), tap(field("In it today", "$1,200")), pick(["USD", "INR"], 0)]),
      step("Add more, such as cash, savings or a loan.", [row("creditcard.fill", BLUE, "Everyday bank", "$1,200"), row("banknote.fill", GREEN, "Cash", "$60"), row("umbrella.fill", MINT, "Savings", "$3,000")]),
    ] },
  { id: "daily-add", group: "Daily", for: ALL, icon: "plus", color: MINT, title: "Add everyday spending",
    about: "A coffee, a taxi, a salary, or money moved between wallets.",
    good: ["Very fast, with sums on the keypad", "Know what is left at any moment"], web: "daily", ios: "daily/add/expense",
    steps: [
      step("Click the + button.", [top("Left to spend", "$640", "$43 a day"), tap(btn("+"))], "Tap + beside Ask Barakah."),
      step("Choose expense, income or transfer, and type the amount.", [pick(["Expense", "Income", "Transfer"], 0), tap(top("Amount", "$4.50", "12 + 3 works too"))]),
      step("Pick a category and save.", [row("basket.fill", MINT, "Groceries"), tap(row("cup.and.saucer.fill", GOLD, "Coffee")), btn("Save")]),
      step("A later date? Choose Add now to count it today, or Schedule to wait for its day.", [field("Date", "15 January"), tap(pick(["Add now", "Schedule"], 0)), done("Counted in your balance today")]),
    ] },
  { id: "daily-overview", group: "Daily", for: ALL, icon: "chart.bar.fill", color: MINT, title: "See where your month went",
    about: "Overview shows the month day by day against a usual month. Spending shows it by group.",
    good: ["Spot what is creeping up", "See the month's end coming"], web: "daily", ios: "daily",
    steps: [
      step("Open Daily. Overview comes first.", [top("Spent this month", "$1,840", "less than usual by now"), bars([2, 3, 5, 6, 8, 9])]),
      step("Choose Spending, then click a group to open its categories.", [pick(["Overview", "Spending", "Year", "List"], 1), tap(row("cart.fill", BLUE, "Food and drinks", "$416")), row("cup.and.saucer.fill", GOLD, "Coffee", "$34")], "Tap Spending, then tap a group to open its categories."),
      step("Use the arrows to look at other months.", [tap(pick(["Oct", "Nov", "Dec"], 1)), bars([3, 6, 4, 8, 5, 7])]),
    ] },
  { id: "daily-year", group: "Daily", for: ALL, icon: "calendar", color: VIOLET, title: "Compare a category over the year",
    about: "Every category has a page with its yearly total, average and highest month.",
    good: ["See if a habit is growing", "Plan next year from real numbers"], web: "daily/overview/year", ios: "daily",
    steps: [
      step("In Daily, choose Year, then open a category.", [pick(["Overview", "Spending", "Year", "List"], 2), tap(row("basket.fill", MINT, "Groceries", "$308"))]),
      step("See the whole year, month by month.", [top("Groceries, 2026", "$3,620", "$302 a month"), bars([5, 6, 5, 7, 6, 8, 6, 7])]),
      step("Go back a year to compare.", [tap(pick(["2025", "2026"], 0)), top("Groceries, 2025", "$3,180")]),
    ] },
  { id: "daily-saved", group: "Daily", for: ALL, icon: "umbrella.fill", color: GREEN, title: "See what you saved",
    about: "Saved is your income less your spending, for each month and for the whole year.",
    good: ["See which months cost more than they earned", "Compare with the year before"], web: "daily/overview/year", ios: "daily",
    steps: [
      step("In Daily, choose Year, then Saved.", [pick(["Overview", "Spending", "Year", "List"], 2), tap(pick(["Expenses", "Income", "Saved"], 2))], "In Daily, tap Year. Under Whole year by category, choose Saved."),
      step("See the year's total and each month. Below zero means more was spent than earned.", [top("Saved in 2026", "$8,400"), bars([5, 3, 6, 4, 7, 5])]),
      step("Moving money between your own wallets does not change it.", [row("arrow.left.arrow.right", BLUE, "To Rainy day fund", "$300"), done("Saved stays the same")]),
    ] },
  { id: "daily-share", group: "Daily", for: ALL, icon: "person.2.fill", color: MINT, title: "Choose who sees your Daily",
    about: "Share your Daily with the people you choose, or with everyone. Only you see it until you do.",
    good: ["Each person can view, or view and edit", "Keep any wallet private, and stop at any time"], web: "daily/tools", ios: "page/tools",
    steps: [
      step("Open Daily tools, then Sharing.", [top("Daily tools"), tap(row("person.2.fill", MINT, "Sharing", "Only you can see it"))], "Tap your profile button at the top, then Daily tools, then Sharing."),
      step("Choose People I choose and add someone, or choose Everyone. Then pick Can view, or Can view and edit. Viewers can only view.", [pick(["Only me", "People I choose", "Everyone"], 1), row("person", VIOLET, "Omar", "Contributor"), tap(pick(["Can view", "Can view and edit"], 0))]),
      step("Turn on the wallets to keep under Private wallets, then save. To end it later, choose Stop beside a name.", [sw("Rainy day fund"), sw("Everyday bank", false), tap(btn("Save"))]),
      step("To open a Daily someone shared with you, choose their name at the top of Daily.", [tap(pick(["My Daily", "Omar's Daily"], 1))]),
    ] },
  { id: "daily-budget", group: "Daily", for: ALL, icon: "list", color: GOLD, title: "Plan your budget",
    about: "What is left is this month's income minus spending. Transfers do not change it, unless you choose that in Budget settings.",
    good: ["One number to watch: left per day", "Limits for categories if you want them"], web: "daily/budget", ios: "daily/budget",
    steps: [
      step("Open Budget in the bar.", [top("Left this month", "$1,280", "$5,200 in, $3,920 spent"), tap(row("chart.pie.fill", GOLD, "Budget"))]),
      step("See what is left for each day until the month ends.", [top("Left to spend", "$1,280", "$85 a day")]),
      step("If you like, choose Plan, then New section, to set limits.", [field("Section", "Everyday"), tap(field("Groceries", "$420")), ring(73, "Groceries")]),
    ] },
  { id: "giving-goal", group: "Daily", for: ALL, icon: "heart.fill", color: GREEN, title: "Set a monthly giving goal",
    about: "Choose how much sadaqah to give each month and watch it fill. Giving more is never overspending.",
    good: ["See what is left to give this month", "Works in dollars or rupees"], web: "daily/budget", ios: "daily/budget",
    steps: [
      step("In Budget, click Set a monthly giving goal.", [top("Left to spend", "$640", "$43 a day"), tap(btn("Set a monthly giving goal", GREEN))], "In Budget, tap Set a monthly giving goal."),
      step("Type the amount for the month.", [tap(field("Each month", "$200")), btn("Save", GREEN)]),
      step("Watch it fill as you give to Charity.", [ring(45, "$90 given of $200", GREEN), row("heart.fill", GREEN, "Charity", "$110 to go")]),
    ] },
  { id: "receipts", group: "Daily", for: ALL, icon: "doc.text.fill", color: GREEN, title: "Keep a receipt with a donation",
    about: "Add a photo or PDF to an expense, such as the tax receipt for a gift. Only you can see it, and it is stored encrypted.",
    good: ["Everything for tax time in one place", "Large photos are made smaller for you"], web: "daily/overview/list", ios: "daily",
    steps: [
      step("Open a saved expense in Daily.", [tap(row("heart.fill", GREEN, "Charity", "$90.20"))]),
      step("Under Receipts, click Add a receipt and choose a photo or PDF.", [tap(btn("+ Add a receipt", GREEN)), row("doc.text.fill", GREEN, "Masjid receipt.pdf", "220 KB")], "Under Receipts, tap Add a receipt, then Choose a photo or Choose a file."),
      step("Click it any time to see it again.", [tap(row("doc.text.fill", GREEN, "Masjid receipt.jpg")), done("Receipt added")], "Tap it any time to see it again."),
    ] },
  { id: "daily-wallets", group: "Daily", for: ALL, icon: "creditcard.fill", color: BLUE, title: "Know your balances",
    about: "Wallets groups every account by kind: spending, cash, savings, investments, retirement, children, debt and other.",
    good: ["All your money on one page", "Choose what counts in net worth"], web: "daily/wallets", ios: "daily/wallets",
    steps: [
      step("Open Wallets in the bar.", [top("Net worth", "$14,300"), row("creditcard.fill", BLUE, "Everyday bank", "$2,140"), row("chart.line.uptrend.xyaxis", INDIGO, "Retirement", "$9,800")]),
      step("Open a wallet and choose Edit to change its type, or whether it counts in net worth.", [tap(row("umbrella.fill", MINT, "Rainy day fund", "$3,800")), pick(["Savings", "Investments", "Retirement"], 0), sw("Count in net worth")]),
      step("For a brokerage, type how much of it is cash.", [field("Cash in it", "$2,000"), done("Invested now $4,000 · Cash, not invested $2,000")]),
      step("Move money with a transfer. Between two currencies, use today’s rate or type your own.", [pick(["Expense", "Income", "Transfer"], 2), field("From", "Everyday bank"), tap(field("To", "Rainy day fund"))]),
    ] },
  { id: "daily-invest", group: "Daily", for: ALL, icon: "chart.line.uptrend.xyaxis", color: INDIGO, title: "See how your investments are doing",
    about: "Each investment, retirement and children wallet shows what you put in, what it is worth now, and the gain or loss.",
    good: ["Your gain or loss at a glance", "Cash and investments kept apart"], web: "daily/wallets", ios: "daily/wallets",
    steps: [
      step("Open an investment wallet and choose Add what you put in. Count everything you moved in, less what you took out.", [row("chart.line.uptrend.xyaxis", INDIGO, "Brokerage", "$9,000"), tap(btn("Add what you put in")), field("You put in so far", "$8,500")]),
      step("When its worth changes, choose Update value. Type what it is worth now, and how much of that is cash.", [tap(btn("Update value")), field("Worth now", "$9,000"), field("Cash in it", "$2,000")]),
      step("The wallet shows what is invested, its gain or loss, and the cash apart. Money you move in later is added by itself.", [row("chart.line.uptrend.xyaxis", INDIGO, "Invested now", "$7,000"), row("creditcard.fill", BLUE, "Cash, not invested", "$2,000"), done("Gain $500 (7.7%)")]),
    ] },
  { id: "daily-everything", group: "Daily", for: ALL, icon: "wallet.pass.fill", color: GOLD, title: "See everything you have, in any currency",
    about: "Net worth leaves out wallets such as retirement. Show everything adds them, and the money sign shows all countries in another currency.",
    good: ["Your whole picture in one number", "Dollars or rupees, your choice"], web: "daily/wallets", ios: "daily/wallets",
    steps: [
      step("Click Show everything to add the wallets left out of net worth, such as retirement. Click Show net worth to go back.", [tap(btn("Show everything, $9,800 more")), top("Everything", "$24,100", "Net worth $14,300")],
        "Tap Show everything to add the wallets left out of net worth, such as retirement. Tap Show net worth to go back."),
      step("With all countries together, click the money sign at the top right to see the totals in another currency. The rates are at the bottom of Daily and Budget.", [top("All countries", "$14,300"), tap(btn("$")), top("All countries", "₹12,27,000")],
        "With all countries together, tap the money sign at the top right to see the totals in another currency. The rates are at the bottom of the page."),
    ] },
  { id: "year-invest", group: "Family", for: FEED, icon: "chart.line.uptrend.xyaxis", color: VIOLET, title: "Choose what you invested",
    about: "Say once how each kind of investment counts in Family, such as a 529 plan for the whole year. It then keeps itself up to date.",
    good: ["Cash that only waits can stay out", "Show what you invested, or today’s worth"], web: "transactions/invest", ios: "transactions/invest",
    steps: [
      step("Open Transactions in Family, choose the home, then Invest.", [top("Transactions", "", "", SKY), pick(["{H1}", "{H2}"], 0), tap(pick(["Expenses", "Income", "Invest"], 2))]),
      step("Under How your investments count, choose a kind. Count everything you moved in, or only what’s invested, without waiting cash. The household owner and Editors can also pick transactions by hand.", [tap(row("chart.line.uptrend.xyaxis", VIOLET, "529 plan", "$8,500")), pick(["Everything I moved in", "Only what’s invested"], 1)]),
      step("If a figure in Family changes, you see it before and after. Nothing is saved until you say yes.", [row("calendar", SKY, "Before", "$8,500"), row("calendar", VIOLET, "After", "$7,000"), tap(btn("Yes, change it"))]),
      step("Choose Today’s worth to show what a kind is worth now. Everyone in Family sees its total, never your wallets. Yearly totals still use what you invested.", [tap(pick(["What I invested", "Today’s worth"], 1)), row("chart.line.uptrend.xyaxis", VIOLET, "529 plan", "$9,000"), done("Gain $500")]),
    ] },
  { id: "daily-repeat", group: "Daily", for: ALL, icon: "repeat", color: CORAL, title: "Let bills add themselves",
    about: "Rent, subscriptions and salary are added on the right day.",
    good: ["Nothing to remember", "Coming up shows what is due next"], web: "daily", ios: "daily",
    steps: [
      step("When you add a transaction, choose Repeat.", [field("Amount", "$15.99"), tap(field("Repeat", "Every month"))]),
      step("It now appears under Coming up.", [row("tv.fill", CORAL, "Films", "28 Dec"), row("house.fill", GOLD, "Rent", "2 Jan")]),
      step("Change or stop it in Daily tools, then Repeating.", [tap(row("repeat", CORAL, "Repeating", "3")), btn("Stop", CORAL)], "Tap your profile button at the top, then Daily tools, then Repeating, to change or stop it."),
    ] },
  { id: "daily-categories", group: "Daily", for: ALL, icon: "tag.fill", color: VIOLET, title: "Make Daily your own",
    about: "Change categories, groups and icons, what new transactions start with, and the colours of your pages.",
    good: ["Matches how you think about money", "Hide what you never use"], web: "daily/tools", ios: "page/tools",
    steps: [
      step("Open Daily tools.", [top("Daily tools"), tap(row("tag.fill", VIOLET, "Categories")), row("gear", GREY, "Settings")], "Tap your profile button at the top, then Daily tools."),
      step("Add a category, or change one. If Family had categories of its own, one tap adds them here.", [field("Name", "Swimming"), tap(pick(["🏊", "⚽️", "🎨"], 0)), btn("Save")]),
      step("Set your usual choices in Settings.", [tap(sw("Show cents")), field("New transactions start with", "Coffee")]),
      step("Under Page colours, choose a page. Pick a colour for its top, and let the rest match or give it its own. Only you see them.", [tap(pick(["Overview", "Family", "Zakat"], 1)), sw("Match the top")]),
    ] },
  { id: "daily-export", group: "Daily", for: ALL, icon: "export", color: CORAL, title: "Save or share your Daily",
    about: "A designed PDF or picture with the same cards as the Dashboard, or Excel or CSV that Barakah can import again, for any dates.",
    good: ["Savings, expense, investment and giving rates", "You choose what goes in: transactions, wallets, net worth"], web: "daily/tools", ios: "page/tools",
    steps: [
      step("Open Daily tools, then Export.", [tap(row("export", CORAL, "Export")), row("import", BLUE, "Import")], "Tap your profile button at the top, then Daily tools, then Export."),
      step("Choose the kind, the dates and what to include. Wallets and net worth are off until you turn them on.", [tap(pick(["PDF", "Picture", "Excel"], 0)), pick(["Month", "Year", "Days"], 0), sw("Transactions", true), sw("Net worth", false)]),
      step("Click Make the PDF. Look at it first, then print, download or share.", [ring(46, "December"), tap(btns("Print or save as PDF", "Share"))], "Tap Make the PDF. Look at it first, then share."),
    ] },
  { id: "daily-import", group: "Daily", for: ALL, icon: "import", color: GREEN, title: "Bring in a file",
    about: "Import the CSV or Excel file Barakah exported, or one from another money app, your bank or a spreadsheet. Its wallets come too.",
    good: ["Keep your history", "Check everything before it is added"], web: "daily/tools", ios: "page/tools",
    steps: [
      step("Export from Barakah as CSV or Excel, and choose Everything. Or make a file with Date and Amount, and if you have them, Type, Wallet and Category.", [row("doc.text.fill", GREY, "Date, Type, Amount, Wallet, Category"), done("Import explains every column and has a sample file")]),
      step("Open Daily tools, then Import, and choose the file.", [tap(row("import", GREEN, "Import"))], "Tap your profile button at the top, then Daily tools, then Import."),
      step("Check what will be added and the wallets it sets up.", [top("Will be added", "214", "Wallets set up: 3"), row("basket.fill", MINT, "Groceries", "$62"), row("fuelpump.fill", BLUE, "Fuel", "$40")]),
      step("Removing or replacing an earlier import asks for your password first.", [tap(sw("Replace earlier imports")), btn("Import"), done("What you typed in stays")], "Removing or replacing an earlier import asks for Face ID or your passcode first."),
    ] },

  // ---- Assistant ----
  { id: "ask", group: "Assistant", for: ALL, icon: "chat", color: TEAL, title: "Ask a question",
    about: "Ask in your own words and get the numbers, often with a chart or a diagram.",
    good: ["Faster than looking it up", "Works in many languages"], web: "assistant", ios: "assistant",
    steps: [
      step("Open the assistant.", [top("What would you like to know?"), tap(row("chat", TEAL, "Assistant"))]),
      step("Type a question.", [me("What did we spend on food this year?"), it("Food came to $4,210, 19% of everything.")]),
      step("Ask what to do next, such as where you could spend less. Say yes to see each transaction.", [me("Analyse my last 3 months and show where I can save"), it("Restaurants went up by $120 a month."), ring(74, "Spent")]),
    ] },
  { id: "plan-ahead", group: "Assistant", for: ALL, icon: "chart.bar.fill", color: GOLD, title: "Plan ahead and save more",
    about: "Ask what next month or next year may cost, for a budget, or how to reach a goal.",
    good: ["Worked out from your own past months", "Says how sure it is, and never guesses growth"], web: "assistant", ios: "assistant",
    steps: [
      step("Ask how you are doing.", [me("How am I doing with my money?"), it("You keep 24% of what comes in."), ring(24, "Kept")]),
      step("Give it a goal and a date. It says what to put aside, and whether that fits.", [me("I want to save 12000 for Hajj in 2 years"), it("Put aside $500 a month. This fits.")]),
      step("Ask for a budget. Check the card, then confirm to save it in your Daily.", [me("Create a budget from my last 6 months"), ask("Save this budget", "$2,450"), tap(btn("Confirm"))]),
    ],
    off: { steps: [
      step("Ask how you are doing.", [me("How am I doing with my money?"), it("You keep 24% of what comes in."), ring(24, "Kept")]),
      step("Give it a goal and a date. It says what to put aside, and whether that fits.", [me("I want to save 12000 for Hajj in 2 years"), it("Put aside $500 a month. This fits.")]),
      step("Ask for a budget, then set it under Budget in your Daily.", [me("Create a budget from my last 6 months"), it("$2,450 a month would fit.")]),
    ] } },
  { id: "assistant-ledger", group: "Assistant", for: EDIT, icon: "sparkles", color: MINT, title: "Tell it what to add",
    about: "Say what to add, change or delete in Family, such as an investment. It shows a card first.",
    good: ["Nothing is saved until you confirm", "Green, amber or red shows how careful to be"], web: "assistant", ios: "assistant",
    steps: [
      step("Say it in a sentence, such as an investment.", [me("Add an investment of 48 dollars in gold")]),
      step("Check the card. You can still change it.", [ask("Add transaction", "$48.00"), tap(btn("Change", GREY))], "Check the card. Tap Change to correct it."),
      step("Confirm.", [ask("Add transaction", "$48.00"), tap(btn("Confirm")), done("Saved")], "Tap Confirm. Face ID checks that it's you."),
      step("Deleting is high risk: the whole assistant turns red until you answer.", [ask("Delete transaction", "$48.00", "#A8261C"), tap(btn("Cancel", GREY)), done("Nothing was deleted")]),
    ] },
  { id: "assistant-daily", group: "Assistant", for: ALL, icon: "book.fill", color: BLUE, title: "Let it look after your Daily",
    about: "Add, change, move or delete your own Daily transactions by asking.",
    good: ["What you type about your Daily is worked out by Barakah itself", "Works for viewers too, on their own Daily"], web: "assistant", ios: "assistant",
    steps: [
      step("Say it in a sentence. A new transaction goes to your Daily.", [me("Add 12 dollars for pizza yesterday")]),
      step("Check the card and confirm.", [ask("Add to your Daily", "$12.00"), row("fork.knife", BLUE, "Restaurants", "Yesterday"), tap(btn("Confirm"))]),
      step("Ask for more: “Delete the pizza from yesterday”.", [me("What is left in my Daily budget?"), it("$640 left, or $43 a day.")]),
    ] },
  { id: "talk", group: "Assistant", for: ALL, icon: "mic", color: CORAL, title: "Ask aloud, or have a live call",
    about: "Talk instead of typing. What you say, and the short answer with its amounts, go to Grok's voice service, made by xAI.",
    good: ["Hands stay free", "Changes still wait for your confirmation"], web: "assistant", ios: "assistant",
    off: { good: ["Hands stay free", "The same answers as typing"] },
    steps: [
      step("In the assistant, click Talk.", [top("What would you like to know?"), tap(btn("Talk"))], "In the assistant, tap Ask aloud or Talk live. The waves move while it listens."),
      step("Push to talk: hold, speak, let go.", [tap(btns("Hold to talk", "Ask aloud", CORAL)), me("How much zakat is due?")], "Ask aloud: speak, then tap Send. Tap to stop the answer."),
      step("For a live call, choose Live call and press the round button. Then just talk. To stop an answer, tap it or just start talking.", [row("pulse", MINT, "Live call", "0:42"), it("Zakat due is $612."), btn("End", CORAL)], "Talk live: just talk. Answers are said aloud and their charts show on the call. Tap to stop one, or just start talking. It carries on in the Dynamic Island if you leave the app."),
    ] },
  { id: "understand", group: "Assistant", for: ALL, icon: "sparkles", color: VIOLET, title: "Let the assistant understand you better",
    about: "An AI service reads most of what you ask, to understand it better. It is off until you turn it on.",
    good: ["Say it in your own words", "Your transactions, balances and answers are not sent by this"], web: "settings/understand", ios: "page/understand",
    steps: [
      step("Open Settings, then Understand me better.", [top("Settings", "", "", SLATE), tap(row("sparkles", VIOLET, "Understand me better"))], "Tap your profile button at the top, then Understand me better."),
      step("Read what is sent and what is hidden first.", [row("chat", BLUE, "What is sent"), row("shield", MINT, "What is hidden first"), row("lock.fill", CORAL, "What this never sends")]),
      step("Turn it on at the bottom. It is only for you.", [tap(sw("Understand me better")), done("Turned on for you")]),
      step("Turn it off here at any time. If the notice changes, you are asked again.", [tap(sw("Understand me better", false))]),
    ] },
  { id: "ask-person", group: "Assistant", for: ["editor", "contributor", "viewer"], icon: "person", color: GOLD, title: "Ask the household owner for help",
    about: "When the assistant is not enough, start a chat with the Owner.",
    good: ["A real person answers", "The Owner is told straight away"], web: "assistant", ios: "assistant",
    steps: [
      step("In the assistant, choose Ask the household owner.", [it("I can't change that for you."), tap(btn("Ask the household owner"))], "In the assistant, tap the person at the top."),
      step("Write your question and send it.", [me("Could you check March's rent?"), row("clock", GREY, "Waiting for the owner")]),
      step("The answer comes in the same chat.", [me("Could you check March's rent?"), it("Fixed it, thank you!")]),
    ] },

  // ---- Safety ----
  { id: "two-step", group: "Safety", for: ALL, icon: "lock.fill", color: BLUE, title: "Protect your sign-in with a code",
    about: "An authenticator app gives a new code every 30 seconds, asked for with your password.",
    good: ["A stolen password is not enough", "iPhone fills in the code for you"], web: "settings/security", ios: "page/security",
    steps: [
      step("Open Settings, then Sign-in and security.", [top("Sign-in and security", "", "", SLATE), tap(btn("Turn on authenticator"))], "Tap your profile button at the top, then Sign-in and security."),
      step("Scan the picture with Passwords or another app.", [row("iphone", GREY, "Point your camera here"), tap(btn("Add to Passwords"))], "Tap Add to Passwords."),
      step("Type the code it shows, and keep your backup codes.", [tap(code("482 913")), done("Your sign-in is protected")]),
    ] },
  { id: "passkeys", group: "Safety", for: ALL, icon: "person.badge.key", color: VIOLET, title: "Sign in with a passkey",
    about: "Use your face, fingerprint or screen lock to sign in, with no password or code to type.",
    good: ["Nothing to remember or type", "A fake site can't use it"], web: "settings/security/passkeys", ios: "page/security",
    steps: [
      step("Open Settings, Sign-in and security, then Passkeys. Click Add a passkey.", [top("Sign-in and security", "", "", SLATE), tap(btn("Add a passkey"))], "Tap your profile button at the top, then Sign-in and security, then Passkeys. Tap Add a passkey."),
      step("Name it, and type your password. Then your device asks for your face, fingerprint or screen lock.", [field("Name", "Sara's iPhone"), tap(field("Your password", "••••••••")), btn("Continue")]),
      step("Next time, choose Sign in with a passkey.", [tap(btn("Sign in with a passkey", VIOLET)), done("You're in")], "Next time, tap Sign in with a passkey. On a new phone, sign in with your password once first."),
      step("If you lose a device, remove its passkey here.", [row("person.badge.key", VIOLET, "Old phone"), tap(btn("Remove", CORAL))]),
    ] },
  { id: "recovery", group: "Safety", for: ALL, icon: "key", color: CORAL, title: "Get back in if you lose your phone",
    about: "Backup codes let you in without your authenticator.",
    good: ["A way in when your phone is gone", "New codes any time you want them"], web: "settings/recovery", ios: "page/security",
    steps: [
      step("Once your authenticator is on, open Settings, then If you lose access. Click Make new backup codes.", [top("If you lose access", "", "", SLATE), tap(btn("Make new backup codes"))], "Once your authenticator is on, tap your profile button at the top, then Sign-in and security. Tap Make new backup codes."),
      step("Copy them or save them as a file, and keep them in a password manager.", [code("4F7K-92QD"), code("M3XA-7P1C"), tap(btns("Save as a file", "Save somewhere safe"))], "Tap Save somewhere safe, and keep them in a password manager."),
      step("Each code works once.", [field("Code", "4F7K-92QD"), done("You're in")]),
    ] },
  { id: "devices", group: "Safety", for: ALL, icon: "iphone", color: GREY, title: "Sign out a lost device",
    about: "End every sign-in at once, or change your password.",
    good: ["A lost phone can't open your family's money", "Takes a few seconds"], web: "settings/security/devices", ios: "page/security",
    steps: [
      step("Open Settings, Sign-in and security, then Devices.", [top("Sign-in and security", "", "", SLATE), tap(pick(["Passkeys", "Password", "Devices"], 2))], "Tap your profile button at the top, then Sign-in and security."),
      step("Choose Sign out all devices.", [tap(btn("Sign out all devices", CORAL)), done("Every device is signed out")], "Tap Sign out of every device."),
      step("Sign in again on the ones you still have.", [field("Email", "sara@example.com"), tap(btn("Sign in"))]),
    ] },
  { id: "backup", group: "Safety", for: EDIT, icon: "export", color: GOLD, title: "Export everything, and bring it back",
    about: "Every year and your Daily in one locked Excel file, and one Import for any file Barakah makes. Receipt photos stay with your account.",
    good: ["Opens in Excel or Numbers with your password", "You tick what comes back in"], web: "settings/backup", ios: "page/exports",
    steps: [
      step("Open Settings, then Reports and backup. Choose Export everything.", [top("Reports and backup", "", "", SLATE), tap(row("lock.fill", GOLD, "Export everything"))], "Tap your profile button at the top, then Reports and backup, then Export everything."),
      step("Keep Locked Excel, and choose a password. Write it down.", [pick(["Locked Excel", "Locked Barakah file", "Excel, not locked"], 0), tap(field("Password for this file", "••••••••••")), btn("Export")]),
      step("To bring it back, click Import a file, type the password, and tick what to bring in.", [row("lock.fill", GOLD, "Barakah locked.xlsx"), tap(btn("Bring in"))], "To bring it back, tap Import a file, type the password, and tick what to bring in."),
    ] },
  { id: "photo", group: "Safety", for: ALL, icon: "person", color: MINT, title: "Add your photo",
    about: "Your photo shows next to what you add, so the family knows who it was.",
    good: ["Easier to see who did what", "Change it or remove it any time"], web: "settings/profile", ios: "page/people",
    steps: [
      step("Open Settings, then Profile.", [top("Profile", "", "", SLATE), tap(row("person", MINT, "Your photo"))], "Tap your profile button at the top, then People, and tap your photo."),
      step("Click Upload photo and choose one. It is cut to fit for you.", [ring(100, "Sara"), tap(btns("Upload photo", "Save"))], "Choose a photo and move it into place."),
    ] },
  { id: "alerts", group: "Safety", for: ALL, icon: "bell", color: VIOLET, title: "Get told about changes",
    about: "Get told when someone changes Family. On iPhone, set your own reminders too.",
    good: ["Hear about changes without looking", "Amounts stay hidden on the lock screen"], web: "settings/alerts", ios: "more",
    steps: [
      step("Open Settings, then Notifications.", [top("Notifications", "", "", SLATE), tap(btns("Turn on notifications", "Notifications on this phone"))], "Tap your profile button at the top and go down to Notifications on this phone."),
      step("Allow them when your browser asks.", [ask("Allow notifications?", "Barakah", VIOLET), tap(btn("Allow"))], "Choose what to be reminded of, and when."),
      step("You will hear about changes, even with the page closed.", [row("bell", VIOLET, "Omar added an expense", "now")], "You will hear about changes and your own reminders."),
    ] },
  { id: "look", group: "Safety", for: ALL, icon: "gear", color: GREY, title: "Choose light or dark",
    about: "Set the look that is easier on your eyes.",
    good: ["Comfortable at night", "Starts the same as your device"], web: "settings/device", ios: "more",
    steps: [
      step("Open Settings, then Appearance.", [top("Appearance", "", "", SLATE), tap(pick(["Light", "Dark"], 1))], "Tap your profile button at the top, then Appearance."),
      step("The whole app changes at once.", [top("Left this year", "$18,240", "", "#0C2B2D"), done("Dark is on")]),
    ] },

  // ---- On your iPhone, or in the browser ----
  { id: "install", group: "On your devices", for: ALL, icon: "import", color: TEAL, title: "Put Barakah on your Home Screen",
    about: "The website can work like an app on any phone, tablet or computer.",
    good: ["Opens with one tap", "No app store needed"], web: "settings/device",
    steps: [
      step("Open Settings, then Appearance, and use the Install button.", [top("Appearance", "", "", SLATE), tap(btn("Install Barakah"))]),
      step("Confirm. On iPhone use Share, then Add to Home Screen.", [ask("Install Barakah?", "App", TEAL), tap(btn("Install"))]),
      step("Open it from its icon.", [tap(row("house.fill", TEAL, "Barakah"))]),
    ] },
  { id: "faceid", group: "On your devices", for: ALL, icon: "lock.fill", color: BLUE, title: "Lock the app with Face ID",
    about: "Barakah asks for your face, fingerprint or passcode when it opens.",
    good: ["Private even if someone holds your phone", "Also checks you before the assistant saves a change"], ios: "more",
    off: { good: ["Private even if someone holds your phone", "Opens with a look"] },
    steps: [
      step("Tap your profile button at the top.", [top("More", "", "Sara", SLATE), sw("Lock with Face ID", false)]),
      step("Turn on Lock with Face ID.", [tap(sw("Lock with Face ID"))]),
      step("Next time, just look at your phone.", [row("lock.fill", BLUE, "Barakah is locked"), done("Welcome back")]),
    ] },
  { id: "widgets", group: "On your devices", for: ALL, icon: "grid", color: GOLD, title: "Add Barakah widgets",
    about: "Widgets for Daily, Wallets, Family this year, Homes, Zakat and Ask Barakah, and one that opens Daily's form.",
    good: ["Know your number without opening the app", "Daily's form is one tap away"], ios: "more",
    steps: [
      step("Hold an empty place on your Home Screen, then tap Edit.", [tap(btn("Edit", BLUE)), row("grid", GOLD, "Add Widget")]),
      step("Search for Barakah and choose one.", [field("Search", "Barakah"), tap(top("Left to spend", "$640", "$43 a day"))]),
      step("To see amounts, tap your profile button at the top and turn on Show amounts in widgets.", [tap(sw("Show amounts in widgets"))]),
      step("On the Add to Daily widget, tap Expense, Income or Transfer. Daily's form opens; fill it in and tap Save.", [pick(["Expense", "Income", "Transfer"], 0), done("Daily's form opens")]),
    ] },
  { id: "siri", group: "On your devices", for: ALL, icon: "mic", color: VIOLET, title: "Use Siri",
    about: "Ask what is left, add spending or start the assistant with your voice.",
    good: ["No need to open the app", "Asks before it saves"], ios: "more",
    steps: [
      step("Tap your profile button at the top and turn on Use with Siri.", [tap(sw("Use with Siri"))]),
      step("Say “What is left to spend in Barakah”.", [me("What is left to spend in Barakah?"), it("You have $640 left.")]),
      step("Say “Add to Daily in Barakah” to add something.", [me("Add to Daily in Barakah"), it("Is it an expense or income?")]),
    ] },
  { id: "island", group: "On your devices", for: ALL, icon: "pulse", color: CORAL, title: "Keep talking outside the app",
    about: "A live call stays in the Dynamic Island while you use other apps.",
    good: ["Look something up during a call", "End, mute or cancel from the island"], ios: "assistant",
    steps: [
      step("Start Talk live in the assistant.", [top("What would you like to know?"), tap(btn("Talk live"))]),
      step("Swipe up to leave the app. The call carries on.", [row("pulse", MINT, "Barakah", "0:42")]),
      step("When a change waits for your OK, hold the island and tap Confirm. Barakah opens and Face ID checks it is you.", [ask("Waiting for your OK", "", CORAL), tap(btn("Confirm")), btn("Cancel", BLUE)]),
    ] },

  // ---- Manage household ----
  { id: "owner-overview", group: "Manage household", for: OWNER, icon: "grid", color: MINT, title: "See what needs you",
    about: "Manage household starts with what waits for you, most urgent first.",
    good: ["Nothing important is missed", "Each one opens the page that settles it"], web: "owner/overview",
    steps: [
      step("Open Manage household.", [top("Manage household", "", "2 things need you"), tap(row("key", TEAL, "Manage household"))]),
      step("Click one to deal with it.", [tap(row("person.2.fill", BLUE, "1 person asks to join")), row("chat", GOLD, "1 message waits")]),
    ] },
  { id: "invite", group: "Manage household", for: OWNER, icon: "person.2.fill", color: BLUE, title: "Invite someone",
    about: "Send a private link so a family member can choose their own password.",
    good: ["You never handle their password", "You choose what they can do"], web: "owner/people/invites", ios: "page/people",
    steps: [
      step("Open Manage household, People, then Invites.", [top("People"), tap(pick(["Members", "Requests", "Invites"], 2))], "Tap your profile button at the top, then People, then Invite someone."),
      step("Type their email and choose Contributor, Editor or Viewer. Each one shows what it can do.", [field("Email", "omar@example.com"), tap(pick(["Contributor", "Editor", "Viewer"], 0))], "Type their email and tap the role that fits. Each one shows what it can do."),
      step("Send it. The link works once and runs out.", [tap(btns("Send invite email", "Send")), done("Invite sent to Omar")], "Tap Send. If the email can't go out, share the link yourself."),
    ] },
  { id: "manage-people", group: "Manage household", for: OWNER, icon: "person", color: VIOLET, title: "Change what people can do",
    about: "Make someone an Editor or Viewer, sign out their devices, or take them out of the household.",
    good: ["Right access for each person", "Sign out someone's devices at once"], web: "owner/people/members", ios: "page/people",
    steps: [
      step("Open Manage household, then People.", [top("People"), tap(row("person", VIOLET, "Omar", "Viewer"))], "Tap your profile button at the top, then People, and tap ••• beside a person."),
      step("Choose a role and save it.", [tap(pick(["Contributor", "Editor", "Viewer"], 1)), btns("Save role", "Save")], "Choose Make Contributor, Make Editor or Make Viewer, then confirm."),
      step("You can also sign out their devices, or remove them from the household.", [row("person", VIOLET, "Omar", "Editor"), tap(btns("Sign out devices", "Sign out their devices")), btns("Remove", "Remove from the household", CORAL)], "The same menu signs out their devices, or removes them from the household."),
    ] },
  { id: "secure-share", group: "Manage household", for: OWNER, icon: "send", color: VIOLET, title: "Share a file securely",
    about: "Send a locked link that only the person you name can open, with a code to their email.",
    good: ["The file is locked before it leaves your device", "Nobody else can open the link, even if it is passed on"], web: "settings/backup", ios: "page/exports",
    steps: [
      step("Make a report, then choose Share securely.", [row("doc", GREY, "Barakah 2026.pdf"), tap(btn("Share securely"))]),
      step("Add their email and how long it lasts.", [field("Email address", "accountant@example.com"), tap(pick(["1 day", "7 days", "30 days"], 1))]),
      step("They open the link and type a code we email them.", [tap(code("604 218")), done("Opened")]),
    ] },
  { id: "shared-files", group: "Manage household", for: OWNER, icon: "lock.fill", color: CORAL, title: "See or stop what you shared",
    about: "Every file you sent, who may open it, and whether they did.",
    good: ["Know that it arrived", "Stop a link the moment it is no longer needed"], web: "owner/shares", ios: "page/shares",
    steps: [
      step("Open Manage household, then Shared files.", [top("Shared files"), row("lock.fill", VIOLET, "Barakah 2026.pdf", "Opened")], "Tap your profile button at the top, then Shared files."),
      step("Choose Stop sharing. The link ends at once.", [row("lock.fill", VIOLET, "Barakah 2026.pdf"), tap(btn("Stop sharing", CORAL)), done("Stopped")]),
    ] },
  { id: "app-owner-help", group: "Manage household", for: ALL, icon: "hands.sparkles.fill", color: GOLD, title: "Let the Barakah admin help you",
    about: "Need help? Choose what the Barakah admin may see, whether they may change it, and for how long. They can ask, but only you can say yes.",
    good: ["Your Daily is yours to give. Only the Household owner gives Family and Zakat", "It ends by itself or when you stop it, and Activity lists what they opened"], web: "settings/apphelp", ownerWeb: "owner/apphelp", ios: "page/appOwner",
    steps: [
      step("Open Settings, then Barakah admin. Choose Give access beside what you want help with.", [top("Barakah admin"), row("calendar", VIOLET, "Your Daily", "Closed"), tap(btn("Give access"))], "Tap your profile button at the top, then Barakah admin. Choose Give access under what you want help with."),
      step("Choose View only, or View and edit. Then choose for how long, and Allow.", [pick(["View only", "View and edit"], 0), tap(pick(["1 hour", "24 hours", "7 days"], 1)), done("On until tomorrow")]),
      step("A banner shows while it is on. Choose Stop to end it at once.", [row("hands.sparkles.fill", GOLD, "The Barakah admin can look at your Daily"), tap(btn("Stop", CORAL))]),
    ] },
  { id: "messages", group: "Manage household", for: OWNER, icon: "chat", color: GOLD, title: "Answer your family's messages",
    about: "When someone asks for a person, their chat arrives here.",
    good: ["Help without leaving the app", "Close or delete a chat when it is done"], web: "owner/messages", ios: "page/chats",
    steps: [
      step("Open Manage household, then Chats with you.", [top("Chats with you"), tap(row("chat", GOLD, "Sara", "New"))], "Tap your profile button at the top, then Chats with you."),
      step("Write your answer and send it.", [it("Could you check March's rent?"), me("Fixed it, thank you!"), tap(btn("Send"))]),
      step("Close the chat when it is settled.", [tap(btn("Close chat", GREY)), done("Closed")]),
    ] },
  { id: "assistant-controls", group: "Manage household", for: OWNER, icon: "sparkles", color: CORAL, title: "Choose who uses the assistant",
    about: "Choose what each role in your family may do with the assistant. The Barakah admin sets its features and limits.",
    good: ["Choose who may ask questions", "Make an exception for one person"], web: "owner/assistant", ios: "page/assistant",
    steps: [
      step("Open Manage household, then Assistant access.", [top("Assistant access"), tap(pick(["People", "Options"], 0))], "Tap your profile button at the top, then Assistant access."),
      step("Set what each role may do.", [sw("Ask questions"), sw("Ask the household owner", false)]),
      step("Save.", [tap(btn("Save")), done("Everyone gets the new settings")]),
    ] },
  { id: "owner-emails", group: "Manage household", for: OWNER, icon: "shield", color: CORAL, title: "Get an email when you are needed",
    about: "An email when someone asks for you, reaches a limit, or a change could not be saved.",
    good: ["Hear about it without opening the app", "Choose which ones you get"], web: "owner/safety",
    steps: [
      step("Open Manage household, then Alerts.", [top("Alerts"), tap(row("shield", CORAL, "Alerts"))]),
      step("Choose which emails you want.", [sw("Someone asks for me"), sw("Someone reaches a limit"), sw("A change could not be saved", false)]),
      step("Save.", [tap(btn("Save")), done("Saved")]),
    ] },
  { id: "health", group: "Manage household", for: OWNER, icon: "lock.fill", color: CORAL, title: "Check sign-in activity",
    about: "See wrong passwords, codes and passkeys on your household's accounts.",
    good: ["Spot someone guessing a password", "Only your own household"], web: "owner/safety/sign-ins", ios: "page/signins",
    steps: [
      step("Open Manage household, then Alerts, then Sign-in activity.", [top("Alerts"), tap(pick(["Emails", "Sign-in activity"], 1))], "Tap your profile button at the top, then Sign-in activity."),
      step("Look at failed sign-ins.", [row("lock.fill", CORAL, "Failed sign-in", "3 hr ago")]),
    ] },
  { id: "recovery-key", group: "Manage household", for: OWNER, icon: "key", color: GOLD, title: "Make the household's recovery key",
    about: "One key that can open the encrypted data if the server ever loses its own.",
    good: ["The last safety net for years of records", "Kept only by you"], web: "settings/recovery", ios: "page/security",
    steps: [
      step("Open Settings, then If you lose access.", [top("If you lose access", "", "", SLATE), tap(row("key", GOLD, "Recovery key"))], "Tap your profile button at the top, then Sign-in and security, then Recovery key."),
      step("Choose Make the key, then prove it's you.", [field("Password", "••••••••"), tap(btn("Make the key"))]),
      step("Write it on paper. It is shown only once.", [code("Q7ZP-4MKA-…"), tap(btn("I saved it")), done("Your data has a way back")]),
    ] },
];

/** @param {"web" | "ios"} app @param {string} role @param {string[]} [homes] The household's home names, for the pictures. Only what this person can use in this app. */
export function guidesFor(app, role, homes = []) {
  const [h1 = "USA", h2 = homes.length === 1 ? "" : "India"] = homes.filter(Boolean);
  const named = (text) => (typeof text === "string" ? text.replaceAll("{H1}", h1).replaceAll("{H2}", h2 || h1) : text);
  const items = (block) => (block.items ? { ...block, items: [...new Set(block.items.map(named))] } : block);
  const off = !changesOn();
  return GUIDES.filter((g) => !(off && CHANGE_GUIDES.has(g.id))).map((g) => (off && g.off ? { ...g, ...g.off, steps: g.off.steps || g.steps } : g)).filter((g) => g[app] && (g[`${app}For`] || g.for).includes(role)).map((g) => ({
    id: g.id, group: g.group, icon: g.icon, color: g.color, title: g.title, about: g.about, good: g.good, open: (app === "web" && role === "owner" && g.ownerWeb) || g[app],
    steps: g.steps.map((s) => ({
      words: s[app],
      scene: s.scene.map(({ ios, ...block }) => items(Object.fromEntries(Object.entries(app === "ios" && ios ? { ...block, title: ios } : block).map(([k, v]) => [k, named(v)])))),
    })),
  }));
}

/** Guides whose title, words, benefits or steps hold every word that was typed. */
export function findGuides(guides, typed) {
  const words = String(typed || "").toLowerCase().split(/\s+/).filter(Boolean);
  if (!words.length) return guides;
  return guides.filter((g) => {
    const text = [g.title, g.about, g.group, ...g.good, ...g.steps.map((s) => s.words)].join(" ").toLowerCase();
    return words.every((w) => text.includes(w));
  });
}
