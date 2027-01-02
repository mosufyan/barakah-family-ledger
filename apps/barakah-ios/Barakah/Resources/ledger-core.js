// Made by apps/barakah-web/scripts/build-ios-core.mjs. Do not edit.
(() => {
  // src/countries.js
  var COUNTRY_LINES = `
AF|Afghanistan|AFN
AX|Åland Islands|EUR
AL|Albania|ALL
DZ|Algeria|DZD
AS|American Samoa|USD
AD|Andorra|EUR
AO|Angola|AOA
AI|Anguilla|XCD
AG|Antigua & Barbuda|XCD
AR|Argentina|ARS
AM|Armenia|AMD
AW|Aruba|AWG
AC|Ascension Island|SHP
AU|Australia|AUD
AT|Austria|EUR
AZ|Azerbaijan|AZN
BS|Bahamas|BSD
BH|Bahrain|BHD
BD|Bangladesh|BDT
BB|Barbados|BBD
BY|Belarus|BYN
BE|Belgium|EUR
BZ|Belize|BZD
BJ|Benin|XOF
BM|Bermuda|BMD
BT|Bhutan|BTN
BO|Bolivia|BOB
BA|Bosnia & Herzegovina|BAM
BW|Botswana|BWP
BV|Bouvet Island|NOK
BR|Brazil|BRL
VG|British Virgin Islands|USD
BN|Brunei|BND
BG|Bulgaria|EUR
BF|Burkina Faso|XOF
BI|Burundi|BIF
KH|Cambodia|KHR
CM|Cameroon|XAF
CA|Canada|CAD
IC|Canary Islands|EUR
CV|Cape Verde|CVE
BQ|Caribbean Netherlands|USD
KY|Cayman Islands|KYD
CF|Central African Republic|XAF
EA|Ceuta & Melilla|EUR
TD|Chad|XAF
IO|Chagos Archipelago|USD
CL|Chile|CLP
CN|China mainland|CNY
CX|Christmas Island|AUD
CC|Cocos (Keeling) Islands|AUD
CO|Colombia|COP
KM|Comoros|KMF
CG|Congo - Brazzaville|XAF
CD|Congo - Kinshasa|CDF
CK|Cook Islands|NZD
CR|Costa Rica|CRC
CI|Côte d’Ivoire|XOF
HR|Croatia|EUR
CU|Cuba|CUP
CW|Curaçao|XCG
CY|Cyprus|EUR
CZ|Czechia|CZK
DK|Denmark|DKK
DG|Diego Garcia|USD
DJ|Djibouti|DJF
DM|Dominica|XCD
DO|Dominican Republic|DOP
EC|Ecuador|USD
EG|Egypt|EGP
SV|El Salvador|USD
GQ|Equatorial Guinea|XAF
ER|Eritrea|ERN
EE|Estonia|EUR
SZ|Eswatini|SZL
ET|Ethiopia|ETB
FK|Falkland Islands|FKP
FO|Faroe Islands|DKK
FJ|Fiji|FJD
FI|Finland|EUR
FR|France|EUR
GF|French Guiana|EUR
PF|French Polynesia|XPF
TF|French Southern Territories|EUR
GA|Gabon|XAF
GM|Gambia|GMD
GE|Georgia|GEL
DE|Germany|EUR
GH|Ghana|GHS
GI|Gibraltar|GIP
GR|Greece|EUR
GL|Greenland|DKK
GD|Grenada|XCD
GP|Guadeloupe|EUR
GU|Guam|USD
GT|Guatemala|GTQ
GG|Guernsey|GBP
GN|Guinea|GNF
GW|Guinea-Bissau|XOF
GY|Guyana|GYD
HT|Haiti|HTG
HM|Heard & McDonald Islands|AUD
HN|Honduras|HNL
HK|Hong Kong|HKD
HU|Hungary|HUF
IS|Iceland|ISK
IN|India|INR
ID|Indonesia|IDR
IR|Iran|IRR
IQ|Iraq|IQD
IE|Ireland|EUR
IM|Isle of Man|GBP
IL|Israel|ILS
IT|Italy|EUR
JM|Jamaica|JMD
JP|Japan|JPY
JE|Jersey|GBP
JO|Jordan|JOD
KZ|Kazakhstan|KZT
KE|Kenya|KES
KI|Kiribati|AUD
XK|Kosovo|EUR
KW|Kuwait|KWD
KG|Kyrgyzstan|KGS
LA|Laos|LAK
LV|Latvia|EUR
LB|Lebanon|LBP
LS|Lesotho|ZAR
LR|Liberia|LRD
LY|Libya|LYD
LI|Liechtenstein|CHF
LT|Lithuania|EUR
LU|Luxembourg|EUR
MO|Macao|MOP
MG|Madagascar|MGA
MW|Malawi|MWK
MY|Malaysia|MYR
MV|Maldives|MVR
ML|Mali|XOF
MT|Malta|EUR
MH|Marshall Islands|USD
MQ|Martinique|EUR
MR|Mauritania|MRU
MU|Mauritius|MUR
YT|Mayotte|EUR
MX|Mexico|MXN
FM|Micronesia|USD
MD|Moldova|MDL
MC|Monaco|EUR
MN|Mongolia|MNT
ME|Montenegro|EUR
MS|Montserrat|XCD
MA|Morocco|MAD
MZ|Mozambique|MZN
MM|Myanmar (Burma)|MMK
NA|Namibia|NAD
NR|Nauru|AUD
NP|Nepal|NPR
NL|Netherlands|EUR
NC|New Caledonia|XPF
NZ|New Zealand|NZD
NI|Nicaragua|NIO
NE|Niger|XOF
NG|Nigeria|NGN
NU|Niue|NZD
NF|Norfolk Island|AUD
MK|North Macedonia|MKD
MP|Northern Mariana Islands|USD
NO|Norway|NOK
OM|Oman|OMR
PK|Pakistan|PKR
PW|Palau|USD
PS|Palestinian Territories|ILS
PA|Panama|PAB
PG|Papua New Guinea|PGK
PY|Paraguay|PYG
PE|Peru|PEN
PH|Philippines|PHP
PN|Pitcairn Islands|NZD
PL|Poland|PLN
PT|Portugal|EUR
PR|Puerto Rico|USD
QA|Qatar|QAR
RE|Réunion|EUR
RO|Romania|RON
RU|Russia|RUB
RW|Rwanda|RWF
WS|Samoa|WST
SM|San Marino|EUR
ST|São Tomé & Príncipe|STN
SA|Saudi Arabia|SAR
SN|Senegal|XOF
RS|Serbia|RSD
SC|Seychelles|SCR
SL|Sierra Leone|SLE
SG|Singapore|SGD
SX|Sint Maarten|XCG
SK|Slovakia|EUR
SI|Slovenia|EUR
GS|So. Georgia & So. Sandwich Isl.|GBP
SB|Solomon Islands|SBD
SO|Somalia|SOS
ZA|South Africa|ZAR
KR|South Korea|KRW
SS|South Sudan|SSP
ES|Spain|EUR
LK|Sri Lanka|LKR
BL|St. Barthélemy|EUR
SH|St. Helena|SHP
KN|St. Kitts & Nevis|XCD
LC|St. Lucia|XCD
MF|St. Martin|EUR
PM|St. Pierre & Miquelon|EUR
VC|St. Vincent & Grenadines|XCD
SD|Sudan|SDG
SR|Suriname|SRD
SJ|Svalbard & Jan Mayen|NOK
SE|Sweden|SEK
CH|Switzerland|CHF
SY|Syria|SYP
TW|Taiwan|TWD
TJ|Tajikistan|TJS
TZ|Tanzania|TZS
TH|Thailand|THB
TL|Timor-Leste|USD
TG|Togo|XOF
TK|Tokelau|NZD
TO|Tonga|TOP
TT|Trinidad & Tobago|TTD
TA|Tristan da Cunha|GBP
TN|Tunisia|TND
TR|Türkiye|TRY
TM|Turkmenistan|TMT
TC|Turks & Caicos Islands|USD
TV|Tuvalu|AUD
UM|U.S. Outlying Islands|USD
VI|U.S. Virgin Islands|USD
UG|Uganda|UGX
UA|Ukraine|UAH
AE|United Arab Emirates|AED|UAE
GB|United Kingdom|GBP|UK
US|United States|USD|USA
UY|Uruguay|UYU
UZ|Uzbekistan|UZS
VU|Vanuatu|VUV
VA|Vatican City|EUR
VE|Venezuela|VES
VN|Vietnam|VND
WF|Wallis & Futuna|XPF
EH|Western Sahara|MAD
YE|Yemen|YER
ZM|Zambia|ZMW
ZW|Zimbabwe|ZWG`;
  var MONEY_LINES = `
AED|United Arab Emirates Dirham|AED_|2|3.672|AE
AFN|Afghan Afghani|AFN_|0|66.99|AF
ALL|Albanian Lek|ALL_|0|83.66|AL
AMD|Armenian Dram|AMD_|2|358.3|AM
AOA|Angolan Kwanza|AOA_|2|922.6|AO
ARS|Argentine Peso|ARS_|2|1623|AR
AUD|Australian Dollar|A$|2|1.547|AU
AWG|Aruban Florin|AWG_|2|1.79|AW
AZN|Azerbaijani Manat|AZN_|2|1.703|AZ
BAM|Bosnia-Herzegovina Convertible Mark|BAM_|2|1.831|BA
BBD|Barbadian Dollar|BBD_|2|2|BB
BDT|Bangladeshi Taka|BDT_|2|125|BD
BHD|Bahraini Dinar|BHD_|3|0.376|BH
BIF|Burundian Franc|BIF_|0|3012|BI
BMD|Bermudan Dollar|BMD_|2|1|BM
BND|Brunei Dollar|BND_|2|1.302|BN
BOB|Bolivian Boliviano|BOB_|2|11.82|BO
BRL|Brazilian Real|R$|2|5.677|BR
BSD|Bahamian Dollar|BSD_|2|1|BS
BTN|Bhutanese Ngultrum|BTN_|2|92.6|BT
BWP|Botswanan Pula|BWP_|2|14.44|BW
BYN|Belarusian Ruble|BYN_|2|3.05|BY
BZD|Belize Dollar|BZD_|2|2|BZ
CAD|Canadian Dollar|CA$|2|1.442|CA
CDF|Congolese Franc|CDF_|2|2304|CD
CHF|Swiss Franc|CHF_|2|0.8684|CH
CLP|Chilean Peso|CLP_|0|1015|CL
CNY|Chinese Yuan|CN¥|2|6.708|CN
COP|Colombian Peso|COP_|2|3459|CO
CRC|Costa Rican Colón|CRC_|2|442.9|CR
CUP|Cuban Peso|CUP_|2|24|CU
CVE|Cape Verdean Escudo|CVE_|2|103.2|CV
CZK|Czech Koruna|CZK_|2|22.94|CZ
DJF|Djiboutian Franc|DJF_|0|177.7|DJ
DKK|Danish Krone|DKK_|2|6.99|DK
DOP|Dominican Peso|DOP_|2|61.46|DO
DZD|Algerian Dinar|DZD_|2|140.3|DZ
EGP|Egyptian Pound|EGP_|2|54.09|EG
ERN|Eritrean Nakfa|ERN_|2|15|ER
ETB|Ethiopian Birr|ETB_|2|161.9|ET
EUR|Euro|€|2|0.9361|DE
FJD|Fijian Dollar|FJD_|2|2.351|FJ
FKP|Falkland Islands Pound|FKP_|2|0.7823|FK
GBP|British Pound|£|2|0.7823|GB
GEL|Georgian Lari|GEL_|2|2.589|GE
GHS|Ghanaian Cedi|GHS_|2|11.9|GH
GIP|Gibraltar Pound|GIP_|2|0.7823|GI
GMD|Gambian Dalasi|GMD_|2|74.8|GM
GNF|Guinean Franc|GNF_|0|8877|GN
GTQ|Guatemalan Quetzal|GTQ_|2|7.668|GT
GYD|Guyanaese Dollar|GYD_|2|209.7|GY
HKD|Hong Kong Dollar|HK$|2|7.835|HK
HNL|Honduran Lempira|HNL_|2|26.92|HN
HTG|Haitian Gourde|HTG_|2|131.2|HT
HUF|Hungarian Forint|HUF_|2|342.4|HU
IDR|Indonesian Rupiah|IDR_|2|18430|ID
ILS|Israeli New Shekel|₪|2|3.319|IL
INR|Indian Rupee|₹|2|92.59|IN
IQD|Iraqi Dinar|IQD_|0|1513|IQ
IRR|Iranian Rial|IRR_|0|1753000|IR
ISK|Icelandic Króna|ISK_|0|127.5|IS
JMD|Jamaican Dollar|JMD_|2|159.1|JM
JOD|Jordanian Dinar|JOD_|3|0.709|JO
JPY|Japanese Yen|¥|0|161.6|JP
KES|Kenyan Shilling|KES_|2|130.4|KE
KGS|Kyrgystani Som|KGS_|2|87.48|KG
KHR|Cambodian Riel|KHR_|2|4080|KH
KMF|Comorian Franc|KMF_|0|460.5|KM
KRW|South Korean Won|₩|0|1342|KR
KWD|Kuwaiti Dinar|KWD_|3|0.312|KW
KYD|Cayman Islands Dollar|KYD_|2|0.8333|KY
KZT|Kazakhstani Tenge|KZT_|2|464.3|KZ
LAK|Laotian Kip|LAK_|0|22510|LA
LBP|Lebanese Pound|LBP_|0|89500|LB
LKR|Sri Lankan Rupee|LKR_|2|333|LK
LRD|Liberian Dollar|LRD_|2|162.1|LR
LYD|Libyan Dinar|LYD_|3|6.526|LY
MAD|Moroccan Dirham|MAD_|2|10.35|MA
MDL|Moldovan Leu|MDL_|2|18.69|MD
MGA|Malagasy Ariary|MGA_|0|4627|MG
MKD|Macedonian Denar|MKD_|2|57.43|MK
MMK|Myanmar Kyat|MMK_|0|2102|MM
MNT|Mongolian Tugrik|MNT_|2|3623|MN
MOP|Macanese Pataca|MOP_|2|8.07|MO
MRU|Mauritanian Ouguiya|MRU_|2|40.99|MR
MUR|Mauritian Rupee|MUR_|2|47.16|MU
MVR|Maldivian Rufiyaa|MVR_|2|15.45|MV
MWK|Malawian Kwacha|MWK_|2|1736|MW
MXN|Mexican Peso|MX$|2|20.1|MX
MYR|Malaysian Ringgit|MYR_|2|4.186|MY
MZN|Mozambican Metical|MZN_|2|63.83|MZ
NAD|Namibian Dollar|NAD_|2|17.75|NA
NGN|Nigerian Naira|NGN_|2|1384|NG
NIO|Nicaraguan Córdoba|NIO_|2|36.85|NI
NOK|Norwegian Krone|NOK_|2|9.985|NO
NPR|Nepalese Rupee|NPR_|2|148.2|NP
NZD|New Zealand Dollar|NZ$|2|1.867|NZ
OMR|Omani Rial|OMR_|3|0.3845|OM
PAB|Panamanian Balboa|PAB_|2|1|PA
PEN|Peruvian Sol|PEN_|2|3.478|PE
PGK|Papua New Guinean Kina|PGK_|2|4.565|PG
PHP|Philippine Peso|₱|2|64.15|PH
PKR|Pakistani Rupee|PKR_|2|276.7|PK
PLN|Polish Zloty|PLN_|2|4.151|PL
PYG|Paraguayan Guarani|PYG_|0|6256|PY
QAR|Qatari Riyal|QAR_|2|3.64|QA
RON|Romanian Leu|RON_|2|4.997|RO
RSD|Serbian Dinar|RSD_|0|110.1|RS
RUB|Russian Ruble|RUB_|2|83|RU
RWF|Rwandan Franc|RWF_|0|1479|RW
SAR|Saudi Riyal|SAR_|2|3.75|SA
SBD|Solomon Islands Dollar|SBD_|2|8.227|SB
SCR|Seychellois Rupee|SCR_|2|14.61|SC
SDG|Sudanese Pound|SDG_|2|458.7|SD
SEK|Swedish Krona|SEK_|2|10.53|SE
SGD|Singapore Dollar|SGD_|2|1.302|SG
SHP|St. Helena Pound|SHP_|2|0.7823|AC
SLE|Sierra Leonean Leone|SLE_|2|22.98|SL
SOS|Somali Shilling|SOS_|0|571.3|SO
SRD|Surinamese Dollar|SRD_|2|37.54|SR
SSP|South Sudanese Pound|SSP_|2|6188|SS
STN|São Tomé & Príncipe Dobra|STN_|2|22.93|ST
SYP|Syrian Pound|SYP_|0|121.7|SY
SZL|Swazi Lilangeni|SZL_|2|17.75|SZ
THB|Thai Baht|THB_|2|34.24|TH
TJS|Tajikistani Somoni|TJS_|2|9.275|TJ
TMT|Turkmenistani Manat|TMT_|2|3.5|TM
TND|Tunisian Dinar|TND_|3|3.122|TN
TOP|Tongan Paʻanga|TOP_|2|2.434|TO
TRY|Turkish Lira|TRY_|2|51.39|TR
TTD|Trinidad & Tobago Dollar|TTD_|2|6.797|TT
TWD|New Taiwan Dollar|NT$|2|33.11|TW
TZS|Tanzanian Shilling|TZS_|2|2762|TZ
UAH|Ukrainian Hryvnia|UAH_|2|45.31|UA
UGX|Ugandan Shilling|UGX_|0|4227|UG
USD|US Dollar|$|2|1|US
UYU|Uruguayan Peso|UYU_|2|41.79|UY
UZS|Uzbekistani Som|UZS_|2|12320|UZ
VES|Venezuelan Bolívar|VES_|2|947.4|VE
VND|Vietnamese Dong|₫|0|26060|VN
VUV|Vanuatu Vatu|VUV_|0|123.7|VU
WST|Samoan Tala|WST_|2|2.835|WS
XAF|Central African CFA Franc|XAF_|0|614|CM
XCD|East Caribbean Dollar|EC$|2|2.7|AG
XCG|Caribbean guilder|Cg.|2|1.79|CW
XOF|West African CFA Franc|F_CFA_|0|614|SN
XPF|CFP Franc|XPF_|0|111.7|PF
YER|Yemeni Rial|YER_|0|236.9|YE
ZAR|South African Rand|ZAR_|2|17.75|ZA
ZMW|Zambian Kwacha|ZMW_|2|22.06|ZM
ZWG|Zimbabwean Gold|ZWG_|2|26.35|ZW`;
  var rows = (text3) => text3.trim().split("\n").map((line) => line.split("|"));
  var COUNTRIES = new Map(rows(COUNTRY_LINES).map(([code2, name, currency, short2]) => [code2, { code: code2, name, currency, short: short2 || name }]));
  var MONEY = new Map(rows(MONEY_LINES).map(([code2, name, symbol, digits, about, home]) => [code2, { code: code2, name, symbol: symbol.replaceAll("_", " "), digits: Number(digits), about: Number(about), home }]));
  var countryName = (code2) => COUNTRIES.get(code2)?.short ?? code2;
  var currencyOf = (code2) => COUNTRIES.get(code2)?.currency ?? "USD";
  var homeOf = (currency) => MONEY.get(currency)?.home ?? "US";
  var digitsOf = (currency) => MONEY.get(currency)?.digits ?? 2;
  var flagOf = (code2) => String.fromCodePoint(...[...String(code2)].map((letter) => 127397 + letter.charCodeAt(0)));

  // src/limits.js
  var LIMITS = {
    /** People in one household, with open invites. */
    people: 100,
    /** Countries one household's Family can have. */
    countries: 12,
    /** In one person's Daily. */
    transactions: 2e4,
    wallets: 200,
    categories: 500,
    repeats: 300,
    /** Receipt photos and PDFs. */
    receiptsEach: 5,
    receiptsPerson: 300,
    receiptsHousehold: 3e3,
    receiptBytes: 14e5,
    /** Lines in one of Family's lists for one year: one for each person, month and category. */
    familyLines: 6e4,
    /** The size of a save, as text. A full Daily of 20,000 transactions is under 4 MB. */
    dailyBytes: 6e6,
    familyBytes: 24e6
  };
  var many = (n) => n.toLocaleString("en-US");
  var LIMIT_LINES = [
    { icon: "🧑‍🤝‍🧑", symbol: "person.2.fill", color: "#3D7A9A", title: `${many(LIMITS.people)} people`, detail: "in one household" },
    { icon: "🌍", symbol: "globe", color: "#2FB79A", title: `${LIMITS.countries} countries`, detail: "in one household" },
    { icon: "🧾", symbol: "list.bullet.rectangle.fill", color: "#DDA033", title: `${many(LIMITS.transactions)} transactions`, detail: "in each person's Daily" },
    { icon: "👛", symbol: "creditcard.fill", color: "#8C6BB8", title: `${LIMITS.wallets} wallets`, detail: "in each person's Daily" },
    { icon: "📸", symbol: "paperclip", color: "#E0664C", title: `${LIMITS.receiptsPerson} receipts`, detail: `for each person, ${LIMITS.receiptsEach} on one transaction` }
  ];
  var RULE_LINES = [
    { icon: "🔒", symbol: "lock.fill", color: "#5B63A8", title: "Your Daily is yours", detail: "Nobody else sees it until you share it." },
    { icon: "👑", symbol: "crown.fill", color: "#A97418", title: "One household owner", detail: "Only they invite people, change roles and set exchange rates." },
    { icon: "📤", symbol: "square.and.arrow.up", color: "#E0664C", title: "If you are taken out", detail: "Your own Daily and its receipts are deleted for good, so export them first." }
  ];

  // src/homes.js
  var LIST_TYPES = ["expense", "income", "invest", "fixed"];
  var FIRST = {
    US: { name: "USA", target: "monthlyInvestUsd", expense: ["usa-expense", "usaItems"], income: ["usa-income", "usaIncome"], invest: ["usa-invest", "usaInvestItems"], fixed: ["usa-fixed", "usaFixed"] },
    IN: { name: "India", target: "monthlyInvestInr", expense: ["expense", "items"], income: ["income", "income"], invest: ["india-invest", "indiaInvestItems"], fixed: ["india-fixed", "indiaFixed"] }
  };
  var KINDS = new Map(Object.entries(FIRST).flatMap(([country, lists]) => LIST_TYPES.map((type) => [lists[type][0], { country, type }])));
  var HOMES = Object.keys(FIRST);
  var MOST_HOMES = LIMITS.countries;
  var isFirst = (country) => Object.hasOwn(FIRST, country);
  var isHome = (country) => COUNTRIES.has(country);
  var homeName = (country) => isFirst(country) ? FIRST[country].name : countryName(country);
  var inHome = (country) => /^(US|GB|AE|NL|PH|MV|BS|GM|KM|SC|SB|MH|CF|DO|CZ)$/.test(country) ? `the ${homeName(country)}` : homeName(country);
  function kindFor(country, type) {
    if (!LIST_TYPES.includes(type) || !isHome(country)) return void 0;
    return isFirst(country) ? FIRST[country][type][0] : `${country.toLowerCase()}-${type}`;
  }
  function kindParts(kind) {
    if (KINDS.has(kind)) return KINDS.get(kind);
    const [, letters, type] = /^([a-z]{2})-(expense|income|invest|fixed)$/.exec(String(kind)) || [];
    const country = letters?.toUpperCase();
    return country && isHome(country) && !isFirst(country) ? { country, type } : null;
  }
  function listFor(year, country, type) {
    if (!kindFor(country, type)) return [];
    return (isFirst(country) ? year[FIRST[country][type][1]] : year.more?.[country]?.[type]) || [];
  }
  function setListFor(year, country, type, list) {
    if (!kindFor(country, type)) return;
    if (isFirst(country)) year[FIRST[country][type][1]] = list;
    else openHome(year, country)[type] = list;
  }
  function listOfKind(year, kind) {
    const parts2 = kindParts(kind);
    if (!parts2) return null;
    const list = listFor(year, parts2.country, parts2.type);
    setListFor(year, parts2.country, parts2.type, list);
    return list;
  }
  var emptyHome = () => ({ expense: [], income: [], invest: [], fixed: [], monthlyInvest: 0 });
  function openHome(year, country) {
    year.more ||= {};
    return year.more[country] ||= emptyHome();
  }
  var targetFor = (year, country) => Number(isFirst(country) ? year[FIRST[country].target] : year.more?.[country]?.monthlyInvest) || 0;
  function setTargetFor(year, country, amount3) {
    if (isFirst(country)) year[FIRST[country].target] = amount3;
    else openHome(year, country).monthlyInvest = amount3;
  }
  function rateIn(year, currency) {
    if (currency === "USD") return 1;
    if (currency === "INR") return Number(year?.summary?.fxRate) || 1;
    return Number(year?.rates?.[currency]) || MONEY.get(currency)?.about || 1;
  }
  var rateFor = (year, country) => rateIn(year, currencyOf(country));
  var rateSaid = (code2, rate) => `${MONEY.get(code2)?.symbol.trim() ?? ""}${rate.toLocaleString("en-US", { maximumFractionDigits: rate < 10 ? 4 : 2 })} ${code2}`;
  function fixedRates(state2, thisYear) {
    const mine = new Set(currenciesOf(state2));
    const out = {};
    for (const [id, year] of Object.entries(state2?.years || {})) {
      if (!/^\d{4}$/.test(id) || Number(id) > thisYear) continue;
      const given = Object.entries({ ...year?.rates, INR: year?.summary?.fxRate }).map(([code2, rate]) => [code2, Number(rate)]).filter(([code2, rate]) => code2 !== "USD" && mine.has(code2) && Number.isFinite(rate) && rate > 0);
      if (given.length) out[id] = Object.fromEntries(given);
    }
    return out;
  }
  var moreIn = (year) => Object.keys(year?.more || {});
  var used = (year, country) => LIST_TYPES.some((type) => listFor(year, country, type).length) || targetFor(year, country) > 0;
  var yearsWith = (state2, country) => Object.keys(state2?.years || {}).filter((id) => used(state2.years[id], country));
  function homesOf(state2) {
    const chosen = Array.isArray(state2?.homes) ? state2.homes.filter(isHome) : [];
    const found = [...HOMES, ...Object.values(state2?.years || {}).flatMap(moreIn)].filter((code2) => yearsWith(state2, code2).length);
    return [.../* @__PURE__ */ new Set([...chosen.length ? chosen : HOMES, ...found])];
  }
  function placesOf(state2) {
    const all = homesOf(state2);
    const [usa, india] = [all.includes("US"), all.includes("IN")];
    return { usa, india, both: usa && india, more: all.filter((x) => !isFirst(x)) };
  }
  var knownRate = (year, country) => currencyOf(country) === "USD" || Number(year?.rates?.[currencyOf(country)]) > 0 || moreIn(year).includes(country) ? rateFor(year, country) : null;
  var fourDecimals = (rate) => String(Number(rate.toFixed(4)));
  var ratesSaid = (state2, year, words2 = fourDecimals) => (placesOf(state2).both ? ["INR"] : currenciesOf(state2).filter((code2) => code2 === "INR" || homesOf(state2).some((x) => code2 !== "USD" && currencyOf(x) === code2 && knownRate(year, x)))).map((code2) => `${MONEY.get(code2).symbol}${words2(rateIn(year, code2))} for $1`);
  var currenciesOf = (state2) => {
    const all = [...new Set(homesOf(state2).map(currencyOf))];
    return all.includes("USD") ? all : [...all, "USD"];
  };

  // src/together.js
  function linesTogether(state2, yearId, type, currency) {
    const year = state2.years?.[yearId];
    if (!year) return [];
    return homesOf(state2).flatMap((home) => {
      const kind = kindFor(home, type);
      const times = type === "fixed" && home !== "US" ? 12 : 1;
      const rate = rateIn(year, currency) / rateFor(year, home);
      return (listFor(year, home, type) || []).map((item) => {
        const ownAmount = Number(item.amount) || 0;
        return { ...item, kind, home, ownAmount, amount: Number((ownAmount * times * rate).toFixed(2)) };
      });
    });
  }
  var fromWhere = (line, say2) => `${homeName(line.home)}${say2 ? `, ${say2}` : ""}`;

  // src/daily/icons.js
  var o = (x, y, r) => `M${x - r} ${y}a${r} ${r} 0 1 0 ${2 * r} 0a${r} ${r} 0 1 0 ${-2 * r} 0`;
  var box = (x, y, w, h, r = 2) => `M${x + r} ${y}h${w - 2 * r}a${r} ${r} 0 0 1 ${r} ${r}v${h - 2 * r}a${r} ${r} 0 0 1 ${-r} ${r}h${2 * r - w}a${r} ${r} 0 0 1 ${-r} ${-r}v${2 * r - h}a${r} ${r} 0 0 1 ${r} ${-r}`;
  var CARD = box(3, 5, 18, 14, 3);
  var CAR = `M4 16v-4l2-5a2 2 0 0 1 2-1h8a2 2 0 0 1 2 1l2 5v4M3 12h18M3 16h18v2h-3v-2M6 16v2H3v-2M7 14h.01M17 14h.01`;
  var PLANE = "M10 14 3 11l1-1 7 1 5-5c1-1 3-2 4-1s0 3-1 4l-5 5 1 7-1 1-3-7-3 3v2l-1 1-1-3-3-1 1-1h2z";
  var PATHS = {
    "creditcard.fill": `${CARD}M3 10h18M7 15h3`,
    "banknote.fill": `${box(2, 6, 20, 12)}${o(12, 12, 2.5)}M6 12h.01M18 12h.01`,
    "building.columns.fill": "M3 9l9-5 9 5zM3 20h18M6 9v8M10 9v8M14 9v8M18 9v8M4 17h16",
    "wallet.pass.fill": "M19 8V6a2 2 0 0 0-2-2H5a2 2 0 0 0 0 4h14a2 2 0 0 1 2 2v8a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V6M17 14h.01",
    "chart.line.uptrend.xyaxis": "M4 4v16h16M7 15l4-4 3 3 6-7M16 7h4v4",
    "chart.pie.fill": "M12 3a9 9 0 1 0 9 9h-9zM16 3.5A9 9 0 0 1 20.5 8H16z",
    "chart.bar.fill": "M5 20v-7M12 20V4M19 20v-10M3 20h18",
    percent: `M19 5 5 19${o(7, 7, 2.5)}${o(17, 17, 2.5)}`,
    "house.fill": "M3 11l9-8 9 8M5 9.500V20h14V9.500M10 20v-6h4v6",
    "bolt.fill": "M13 2 4 14h7l-1 8 9-12h-7z",
    "drop.fill": "M12 3s7 7 7 12a7 7 0 0 1-14 0c0-5 7-12 7-12z",
    "flame.fill": "M12 3c1 4 6 6 6 11a6 6 0 0 1-12 0c0-2 1-4 2-5 0 2 1 3 2 3 1-3 0-6 2-9z",
    wifi: "M2 9a15 15 0 0 1 20 0M5 13a10 10 0 0 1 14 0M8.500 16.500a5 5 0 0 1 7 0M12 20h.01",
    iphone: `${box(7, 2, 10, 20)}M11 18h2`,
    "tv.fill": `${box(3, 5, 18, 12)}M8 21h8`,
    "wrench.adjustable.fill": "M14 7a5 5 0 0 1 6-4l-3 3 1 2 2 1 3-3a5 5 0 0 1-7 6l-8 8a2 2 0 0 1-3-3l8-8a5 5 0 0 1 1-2z",
    "hammer.fill": "M14 6l-9 9a2 2 0 0 0 3 3l9-9M12 4c3-2 6-1 8 1l1 3-3 3-6-6z",
    "shippingbox.fill": "M3 7l9-4 9 4v10l-9 4-9-4zM3 7l9 4 9-4M12 11v10M7.500 5l9 4",
    "umbrella.fill": "M12 3a9 9 0 0 1 9 9H3a9 9 0 0 1 9-9zM12 12v7a2 2 0 0 1-4 0",
    "bed.double.fill": "M3 19v-6h18v6M3 17h18M5 13V7a2 2 0 0 1 2-2h10a2 2 0 0 1 2 2v6M8 13v-2h8v2",
    "basket.fill": "M3 10h18l-2 10H5zM8 10l3-6M16 10l-3-6M9 14v3M12 14v3M15 14v3",
    "cart.fill": `M2 4h3l3 11h10l3-8H6${o(9, 19, 1.5)}${o(17, 19, 1.5)}`,
    "bag.fill": "M5 8h14l1 13H4zM9 8V6a3 3 0 0 1 6 0v2",
    "fork.knife": "M7 3v18M4 3v5a3 3 0 0 0 6 0V3M17 21v-7h-3c0-6 1-10 3-11z",
    "cup.and.saucer.fill": "M4 8h13v5a5 5 0 0 1-5 5H9a5 5 0 0 1-5-5zM17 9h1a2.500 2.500 0 0 1 0 5h-1M4 21h13M8 3v2M12 3v2",
    "birthday.cake.fill": "M4 20v-7a2 2 0 0 1 2-2h12a2 2 0 0 1 2 2v7M3 20h18M4 15c2 2 3 2 4 0 1 2 3 2 4 0 1 2 3 2 4 0 1 2 2 2 4 0M8 11V8M12 11V8M16 11V8M8 5h.01M12 5h.01M16 5h.01",
    "carrot.fill": "M14 10c2 3-2 8-10 11C7 13 11 9 14 10zM14 10l2-6M14 10l6-2M14 10l5-5M9 14l2 2",
    "takeoutbag.and.cup.and.straw.fill": "M3 8h9l1 13H2zM5 8V5h5v3M15 11h7l-1 10h-5zM18 11l1-7h2",
    "car.fill": CAR,
    "car.side.fill": `M3 16v-3l3-1 3-5h6l3 5 3 1v3h-2M5 16H3M9 16h6M12 7v5M6 12h12${o(7, 16, 2)}${o(17, 16, 2)}`,
    "fuelpump.fill": "M4 21V5a2 2 0 0 1 2-2h6a2 2 0 0 1 2 2v16M3 21h12M4 10h10M14 13h2a1 1 0 0 1 1 1v3a2 2 0 0 0 4 0V9l-3-3",
    "tram.fill": `${box(5, 5, 14, 13, 3)}M9 2h6M12 2v3M5 12h14M8 15h.01M16 15h.01M8 18l-2 4M16 18l2 4`,
    "bus.fill": `${box(4, 3, 16, 15, 3)}M4 11h16M7 18v3M17 18v3M8 15h.01M16 15h.01`,
    bicycle: `${o(6, 16, 4)}${o(18, 16, 4)}M6 16l4-8h5l3 8M10 8l3 8h-7M9 8h2M15 8l1-3h2`,
    airplane: PLANE,
    parkingsign: `${box(4, 3, 16, 18, 4)}M10 17V7h3a3 3 0 0 1 0 6h-3`,
    "suitcase.fill": `${box(3, 7, 18, 13)}M9 7V5a2 2 0 0 1 2-2h2a2 2 0 0 1 2 2v2M8 7v13M16 7v13`,
    "beach.umbrella.fill": "M4 12a9 9 0 0 1 14-6zM11 9l5 9M3 21c3-3 14-3 18 0",
    "map.fill": "M3 6l6-3 6 3 6-3v15l-6 3-6-3-6 3zM9 3v15M15 6v15",
    "tshirt.fill": "M8 3l-6 4 2 4 3-1v11h10V10l3 1 2-4-6-4a4 4 0 0 1-8 0z",
    scissors: `${o(6, 6, 3)}${o(6, 18, 3)}M8 8l12 12M8 16 20 4`,
    "cross.case.fill": `${box(3, 7, 18, 13)}M9 7V4h6v3M12 10v7M8.500 13.500h7`,
    "pills.fill": "M4 13l7-7a4 4 0 0 1 6 6l-7 7a4 4 0 0 1-6-6zM8 9l6 6",
    stethoscope: `M5 3H4v6a5 5 0 0 0 10 0V3h-1M9 14v2a5 5 0 0 0 10 0v-3${o(19, 11, 2)}`,
    "figure.run": `${o(15, 4, 2)}M6 11l3-3 5 1-2 5 4 3-1 5M12 14l-2 3-5 1M14 9l2 3h4`,
    "dumbbell.fill": "M7 7v10M4 9v6M17 7v10M20 9v6M7 12h10",
    "figure.and.child.holdinghands": `${o(8, 5, 2)}${o(17, 10, 1.5)}M8 9v6M5 14l1-5h4l3 5 4 0M6 21l2-6 2 6M17 13v4M15.500 21l1.500-4 1.500 4M17 14l3 3`,
    "pawprint.fill": `${o(6, 11, 1.8)}${o(9.5, 6, 1.8)}${o(14.5, 6, 1.8)}${o(18, 11, 1.8)}M12 12c-3 0-5 3-5 5s2 3 5 2c3 1 5 0 5-2s-2-5-5-5z`,
    "leaf.fill": "M5 19C3 9 10 4 20 4c1 10-4 17-13 15M4 21c2-6 6-9 11-11",
    "book.fill": "M12 6C9 4 6 4 3 5v14c3-1 6-1 9 1 3-2 6-2 9-1V5c-3-1-6-1-9 1zM12 6v14",
    "graduationcap.fill": "M2 9l10-5 10 5-10 5zM6 11v5c3 3 9 3 12 0v-5M22 9v6",
    "briefcase.fill": `${box(3, 7, 18, 13)}M9 7V5a2 2 0 0 1 2-2h2a2 2 0 0 1 2 2v2M3 12c6 3 12 3 18 0M12 13v2`,
    laptopcomputer: `${box(4, 5, 16, 11)}M2 19h20`,
    "gamecontroller.fill": "M7 7h10a5 5 0 0 1 5 5c0 4-1 6-3 6s-2-3-4-3H9c-2 0-2 3-4 3s-3-2-3-6a5 5 0 0 1 5-5zM8 10v3M6.500 11.500h3M15 11h.01M17.500 12.500h.01",
    "popcorn.fill": "M5 10l2 11h10l2-11zM10 10l1 11M14 10l-1 11M5 10a3 3 0 0 1 2-5 4 4 0 0 1 7-1 3 3 0 0 1 4 2 3 3 0 0 1 1 4",
    "music.note": `${o(7, 18, 3)}${o(18, 16, 3)}M10 18V6l11-2v12`,
    "camera.fill": `${box(2, 7, 20, 13, 3)}M8 7l1-3h6l1 3${o(12, 13, 4)}`,
    "paintpalette.fill": "M12 3a9 9 0 1 0 0 18c2 0 2-2 1-3s0-3 2-3h3a3 3 0 0 0 3-3c0-5-4-9-9-9zM7.500 11h.01M10 7h.01M15 7h.01M17.500 11h.01",
    "play.rectangle.fill": `${box(3, 5, 18, 14, 3)}M10 9l5 3-5 3z`,
    "gift.fill": "M4 11h16v10H4zM3 7h18v4H3zM12 7v14M12 7C8 7 7 3 9 3s3 4 3 4 1-4 3-4 1 4-3 4z",
    "heart.fill": "M12 20C5 15 3 12 3 9a4.500 4.500 0 0 1 9-1.500A4.500 4.500 0 0 1 21 9c0 3-2 6-9 11z",
    "moon.stars.fill": "M20 14A8 8 0 1 1 10 4a7 7 0 0 0 10 10zM17 4v4M15 6h4",
    "hands.sparkles.fill": "M10 21l-5-4-2-6 2-1 3 4V6a1.500 1.500 0 0 1 3 0v6M14 21l5-4 2-6-2-1-3 4V6a1.500 1.500 0 0 0-3 0v6",
    "star.fill": "M12 3l2.700 5.800 6.300.7-4.700 4.300 1.300 6.200L12 17l-5.600 3 1.300-6.200L3 9.500l6.300-.7z",
    "tag.fill": "M3 4v7l9 10 9-9L11 3H4a1 1 0 0 0-1 1zM7.500 7.500h.01",
    "arrow.left.arrow.right": "M4 8h16M16 4l4 4-4 4M20 16H4M8 12l-4 4 4 4",
    "arrow.down.circle.fill": `${o(12, 12, 9)}M12 7v10M8 13l4 4 4-4`,
    "arrow.uturn.backward": "M8 5 3 10l5 5M3 10h11a6 6 0 0 1 0 11h-3",
    snowflake: "M12 2v20M3.300 7l17.400 10M20.700 7 3.300 17M9 3.500l3 3 3-3M9 20.500l3-3 3 3M3.500 11l4-1.500-.700-4M20.500 11l-4-1.500.700-4M3.500 13l4 1.500-.700 4M20.500 13l-4 1.500.700 4",
    "lock.fill": `${box(5, 11, 14, 10)}M8 11V7a4 4 0 0 1 8 0v4`,
    "doc.text.fill": "M6 2h8l5 5v15H6zM14 2v5h5M9 13h7M9 17h7",
    "phone.fill": "M5 3h4l2 5-3 2a12 12 0 0 0 6 6l2-3 5 2v4a2 2 0 0 1-2 2C11 21 3 13 3 5a2 2 0 0 1 2-2z",
    "envelope.fill": `${box(3, 5, 18, 14)}M3 7l9 7 9-7`,
    "person.2.fill": `${o(9, 8, 3.5)}M2 21a7 7 0 0 1 14 0M16 4.500a3.500 3.500 0 0 1 0 7M18 14a7 7 0 0 1 4 7`,
    // The rest are the page's own.
    dots: "M5 12h.01M12 12h.01M19 12h.01",
    clock: `${o(12, 12, 9)}M12 7v5l4 2`,
    equal: "M5 9h14M5 15h14",
    pencil: "M4 20l1-5L16 4l4 4L9 19z",
    rise: "M6 18 18 6M9 6h9v9",
    fall: "M6 6l12 12M18 9v9H9",
    doc: "M6 3h8l5 5v13H6zM14 3v5h5M9 13h7M9 17h7",
    mic: `${box(9, 3, 6, 11, 3)}M5 11a7 7 0 0 0 14 0M12 18v3M9 21h6`,
    list: `${box(3, 4, 18, 16, 3)}M7 9h10M7 15h10`,
    "person.badge.key": `${o(9, 7, 4)}M2 21a7 7 0 0 1 11-5.700${o(18, 13, 3)}M18 16v6M18 19.500h2.500`,
    person: `${o(12, 8, 4)}M4 21a8 8 0 0 1 16 0`,
    key: `${o(7.5, 15.5, 4.5)}M11 12l9-9M16 7l3 3`,
    bell: "M6 16V11a6 6 0 0 1 12 0v5l2 2H4zM10 21h4",
    chat: "M4 4h16v12h-9l-5 4v-4H4zM8 9h8M8 12h5",
    shield: "M12 3l8 3v6c0 5-4 8-8 9-4-1-8-4-8-9V6zM9 12l2 2 4-4",
    pulse: "M3 12h4l3-8 4 16 3-8h4",
    arrowUp: "M12 20V4M5 11l7-7 7 7",
    arrowDown: "M12 4v16M5 13l7 7 7-7",
    plus: "M12 5v14M5 12h14",
    minus: "M5 12h14",
    close: "M6 6l12 12M18 6 6 18",
    check: "M4 12l5 5L20 6",
    left: "M15 5l-7 7 7 7",
    right: "M9 5l7 7-7 7",
    down: "M5 9l7 7 7-7",
    up: "M5 15l7-7 7 7",
    search: `${o(11, 11, 7)}M16 16l5 5`,
    gear: `${o(12, 12, 3)}M12 2v3M12 19v3M2 12h3M19 12h3M5 5l2 2M17 17l2 2M19 5l-2 2M7 17l-2 2`,
    repeat: "M4 11V9a3 3 0 0 1 3-3h13M17 3l3 3-3 3M20 13v2a3 3 0 0 1-3 3H4M7 21l-3-3 3-3",
    grid: `${box(3, 3, 7, 7)}${box(14, 3, 7, 7)}${box(3, 14, 7, 7)}${box(14, 14, 7, 7)}`,
    import: "M12 3v12M7 10l5 5 5-5M4 17v4h16v-4",
    export: "M12 15V3M7 8l5-5 5 5M4 17v4h16v-4",
    send: "M21 3 10 14M21 3l-7 18-4-7-7-4z",
    photo: `${box(3, 5, 18, 14, 3)}${o(8.5, 10, 1.5)}M4 18l5-4 3 2 4-4 5 4`,
    photos: `${box(2, 7, 16, 13, 3)}${o(7, 12, 1.5)}M3 19l4-3 3 1 3-3 4 3M7 3h12a3 3 0 0 1 3 3v10`,
    table: `${box(3, 4, 18, 16, 3)}M3 10h18M3 15h18M10 4v16`,
    sparkles: "M10 4l2 6 6 2-6 2-2 6-2-6-6-2 6-2zM19 3v4M17 5h4",
    calendar: `${box(3, 5, 18, 16, 3)}M3 10h18M8 3v4M16 3v4`,
    alert: "M12 8v5M12 16.500h.01M12 3 2 20h20z"
  };
  var ICONS = Object.keys(PATHS).slice(0, Object.keys(PATHS).indexOf("person.2.fill"));
  var iconPath = (name) => PATHS[name] || PATHS["tag.fill"];

  // src/metals.js
  var GOLD_KARATS = [
    { id: "24", label: "24 karat", purity: 24 / 24 },
    { id: "22", label: "22 karat", purity: 22 / 24 },
    { id: "18", label: "18 karat", purity: 18 / 24 }
  ];
  function num(v) {
    const x = Number(v);
    return Number.isFinite(x) ? x : 0;
  }
  function zakatMetal(categoryId = "") {
    return /^(gold|silver)(-jewelry)?$/.exec(String(categoryId || "").toLowerCase().trim())?.[1] || "";
  }
  function isMetalZakatCategory(categoryId = "") {
    return Boolean(zakatMetal(categoryId));
  }
  function normalizeGoldKarat(karat = "24") {
    const id = String(karat || "24").replace(/k$/i, "").trim();
    if (id === "22" || id === "18") return id;
    return "24";
  }
  function metalExtras(row2, category = row2?.category) {
    const grams = num(row2?.grams), fresh = Math.min(grams, num(row2?.newGrams));
    return zakatMetal(category) ? { ...row2?.ownPrice === true ? { ownPrice: true } : {}, ...fresh > 0 ? { newGrams: fresh } : {} } : {};
  }
  function rateForKarat(rate24kPerGram, karat = "24") {
    const base = num(rate24kPerGram);
    const k = normalizeGoldKarat(karat);
    const purity = GOLD_KARATS.find((g) => g.id === k)?.purity ?? 1;
    return Number((base * purity).toFixed(4));
  }
  function metalFinalAmount({
    grams = 0,
    liveRatePerGram = 0,
    adjustedRatePerGram = null
  } = {}) {
    const g = num(grams);
    const live = num(liveRatePerGram);
    const adjRaw = adjustedRatePerGram;
    const hasAdjust = adjRaw !== null && adjRaw !== void 0 && adjRaw !== "" && Number.isFinite(Number(adjRaw));
    const rate = hasAdjust ? num(adjRaw) : live;
    return Number((g * rate).toFixed(2));
  }
  function adjustedRateFromPercent(liveRatePerGram, percent2) {
    if (percent2 === null || percent2 === void 0 || percent2 === "") return null;
    const p = Number(percent2);
    if (!Number.isFinite(p) || p < 0) return null;
    return Number((num(liveRatePerGram) * (p / 100)).toFixed(4));
  }
  function percentOfLiveRate(liveRatePerGram, adjustedRatePerGram) {
    const live = num(liveRatePerGram);
    const adj = num(adjustedRatePerGram);
    if (live <= 0 || adj < 0) return null;
    return Number((adj / live * 100).toFixed(2));
  }

  // src/calc.js
  var sum = (items = []) => items.reduce((s, i) => s + (Number(i.amount) || 0), 0);
  var signed = (symbol, n, locale, digits = 2) => {
    const one = 10 ** digits;
    const value = Math.round(Number(n || 0) * one) / one || 0;
    const body = Math.abs(value).toLocaleString(locale, {
      minimumFractionDigits: value % 1 ? digits : 0,
      maximumFractionDigits: digits
    });
    return `${value < 0 && /[1-9]/.test(body) ? "-" : ""}${symbol}${body}`;
  };
  var inr = (n) => signed("₹", n, "en-IN");
  var usd = (n) => signed("$", n, "en-US");
  function moneyIn(currency) {
    if (currency === "INR") return inr;
    const { symbol = "$" } = MONEY.get(currency) || {};
    return (n) => signed(symbol, n, "en-US", digitsOf(currency));
  }
  function showIn(currency, year) {
    const money = moneyIn(currency);
    const rate = rateIn(year, currency);
    const value = (amountUsd) => (Number(amountUsd) || 0) * rate;
    return {
      value,
      usd: (amountUsd) => money(value(amountUsd)),
      /** An amount written in a country's own money. */
      from: (country, amount3) => currencyOf(country) === currency ? money(Number(amount3) || 0) : money((Number(amount3) || 0) / rateFor(year, country) * rate),
      /** The same, in whole units, for totals and cards. */
      whole: (country, amount3) => money(Math.round(currencyOf(country) === currency ? Number(amount3) || 0 : (Number(amount3) || 0) / rateFor(year, country) * rate))
    };
  }
  var pct = (part2, whole2) => !whole2 ? "0%" : (part2 / whole2 * 100).toFixed(1) + "%";
  var num2 = (v) => {
    const x = Number(v);
    return Number.isFinite(x) ? x : 0;
  };
  function deriveSavings({
    indiaExpensesUsd = 0,
    indiaIncomeUsd = 0,
    usaExpensesUsd = 0,
    usaIncomeUsd = 0,
    indiaInvestUsd = 0,
    usaInvest = 0,
    moreSaved = 0,
    moreInvested = 0
  } = {}) {
    const totalSavings = Number(
      (num2(indiaIncomeUsd) - num2(indiaExpensesUsd) + num2(usaIncomeUsd) - num2(usaExpensesUsd) + num2(moreSaved)).toFixed(2)
    );
    const netSavingsExInvest = Number(
      (totalSavings - num2(indiaInvestUsd) - num2(usaInvest) - num2(moreInvested)).toFixed(2)
    );
    return { totalSavings, netSavingsExInvest };
  }
  function txnBalance(expenses, income) {
    const exp = num2(expenses);
    const inc = num2(income);
    const signed3 = Number((exp - inc).toFixed(2));
    if (signed3 > 0) {
      return { kind: "expense", amount: signed3, expenses: exp, income: inc, signed: signed3 };
    }
    if (signed3 < 0) {
      return {
        kind: "income",
        amount: Number((-signed3).toFixed(2)),
        expenses: exp,
        income: inc,
        signed: signed3
      };
    }
    return { kind: "balanced", amount: 0, expenses: exp, income: inc, signed: 0 };
  }
  var SADAQAH = /\bsada?[qk]h?ah?/;
  var ZAKAT = /zaka+[th]/;
  var FITRAH = /\bfith?rah?/;
  var MOSQUE = /mosque|masjid/;
  var CLEAR_GIVING = new RegExp(`${[SADAQAH, ZAKAT, FITRAH, MOSQUE].map((x) => x.source).join("|")}|donation|donate|^charity(?:,|$)`);
  var GIVING_GROUP = /giving|gives|charit|donat|zakat|sada?q|religio|faith|islam|deen|mosque|masjid/i;
  var ALL_GIVING = /\bgiving\b|charit|donation|zakat|\bsada?q/i;
  function resolveGivingCategory(item) {
    const cat = String(item?.category || "").toLowerCase().trim();
    const label = String(item?.label || "").toLowerCase();
    const group = String(item?.group || "");
    if (cat === "zakat" || /^zakat($|-|_)/.test(cat)) return "zakat";
    if (cat === "fitrah" || /^(fitrah|fitra|fithra)($|-|_)/.test(cat)) return "fitrah";
    if (cat === "mosque" || /^(mosque|masjid|maask|mask)($|-|_)/.test(cat)) return "mosque";
    if (cat === "sadaqah" || /^(sadaqah|sadaqa|sadqa)($|-|_)/.test(cat)) return "sadaqah";
    if (cat === "donations" || /^(donation|donations|donate|charity)($|-|_)/.test(cat))
      return "donations";
    const inGiving = ALL_GIVING.test(group) && !/gift/i.test(group);
    const own = cat.replace(/^custom-/, "").replaceAll("-", " ");
    const weak = !cat || cat === "other" || CLEAR_GIVING.test(own) || /\bmask\b|maask|charity/.test(own);
    if (!inGiving && (!weak || group && !GIVING_GROUP.test(group) && !CLEAR_GIVING.test(label))) return null;
    if (ZAKAT.test(label)) return "zakat";
    if (FITRAH.test(label)) return "fitrah";
    if (/mosque|masjid|maask|\bmask\b/.test(label)) return "mosque";
    if (SADAQAH.test(label)) return "sadaqah";
    if (/donation|donate|charity|nonprofit|\bngo\b/.test(label)) return "donations";
    return inGiving ? "donations" : null;
  }
  var GIVING = ["zakat", "sadaqah", "mosque", "fitrah", "donations"];
  function moreHomes(year) {
    return moreIn(year).map((country) => {
      const rate = rateFor(year, country);
      const [expense, income, invest] = ["expense", "income", "invest"].map((type) => sum(listFor(year, country, type)));
      const [expenseUsd, incomeUsd] = [expense / rate, income / rate];
      return {
        country,
        rate,
        expense,
        income,
        invest,
        expenseUsd,
        incomeUsd,
        investUsd: invest / rate,
        savings: Number((Number(incomeUsd.toFixed(2)) - Number(expenseUsd.toFixed(2))).toFixed(2)),
        txn: txnBalance(expense, income),
        giving: Object.fromEntries(GIVING.map((id) => [id, sum(listFor(year, country, "expense").filter((x) => resolveGivingCategory(x) === id))]))
      };
    });
  }
  function yearMetrics(year) {
    const indiaInr = sum(year.items);
    const fx = Number(year.summary?.fxRate) || 1;
    const indiaUsd = indiaInr / fx;
    const incomeInr = sum(year.income);
    const incomeUsd = incomeInr / fx;
    const usaItemsUsd = sum(year.usaItems);
    const usaIncomeFromLines = sum(year.usaIncome);
    const indiaInvestInrFromLines = sum(year.indiaInvestItems);
    const usaInvestFromLines = sum(year.usaInvestItems);
    const usa = usaItemsUsd;
    const usaIncomeUsd = usaIncomeFromLines;
    const indiaInvestInr = indiaInvestInrFromLines;
    const indiaInvestUsd = indiaInvestInr / fx;
    const usaInvest = usaInvestFromLines;
    const indiaUsdRounded = Number(indiaUsd.toFixed(2));
    const indiaIncomeUsdRounded = Number(incomeUsd.toFixed(2));
    const givingCat = (list, id) => sum((list || []).filter((i) => resolveGivingCategory(i) === id));
    const zakatInr = givingCat(year.items, "zakat");
    const sadaqahInr = givingCat(year.items, "sadaqah");
    const mosqueInr = givingCat(year.items, "mosque");
    const fitrahInr = givingCat(year.items, "fitrah");
    const donationsInr = givingCat(year.items, "donations");
    const zakatUsa = givingCat(year.usaItems, "zakat");
    const sadaqahUsa = givingCat(year.usaItems, "sadaqah");
    const mosqueUsa = givingCat(year.usaItems, "mosque");
    const fitrahUsa = givingCat(year.usaItems, "fitrah");
    const donationsUsa = givingCat(year.usaItems, "donations");
    const more = moreHomes(year);
    const also = (start, amount3) => more.reduce((total2, home) => total2 + amount3(home), start);
    const given = (id, start) => also(start, (home) => home.giving[id] / home.rate);
    const zakatUsd = given("zakat", zakatInr / fx + zakatUsa);
    const sadaqahUsd = given("sadaqah", sadaqahInr / fx + sadaqahUsa);
    const mosqueUsd = given("mosque", mosqueInr / fx + mosqueUsa);
    const fitrahUsd = given("fitrah", fitrahInr / fx + fitrahUsa);
    const donationsUsd = given("donations", donationsInr / fx + donationsUsa);
    const spendPool = also(usa + indiaUsd, (home) => home.expenseUsd);
    const incomePool = also(incomeUsd + usaIncomeUsd, (home) => home.incomeUsd);
    const investPool = also(indiaInvestUsd + usaInvest, (home) => home.investUsd);
    const { totalSavings, netSavingsExInvest } = deriveSavings({
      indiaExpensesUsd: indiaUsdRounded,
      indiaIncomeUsd: indiaIncomeUsdRounded,
      usaExpensesUsd: usa,
      usaIncomeUsd,
      indiaInvestUsd,
      usaInvest,
      moreSaved: also(0, (home) => home.savings),
      moreInvested: also(0, (home) => home.investUsd)
    });
    const indiaTxn = txnBalance(indiaInr, incomeInr);
    const usaTxn = txnBalance(usa, usaIncomeUsd);
    const indiaSavings = Number((indiaIncomeUsdRounded - indiaUsdRounded).toFixed(2));
    const usaSavings = Number((usaIncomeUsd - usa).toFixed(2));
    return {
      indiaInr,
      indiaUsd,
      incomeInr,
      incomeUsd,
      usaItemsUsd,
      usaIncomeUsd,
      spendPool,
      incomePool,
      investPool,
      more,
      usa,
      zakatUsd,
      zakatInr,
      zakatUsa,
      sadaqahInr,
      sadaqahUsa,
      sadaqahUsd,
      mosqueInr,
      mosqueUsa,
      mosqueUsd,
      fitrahInr,
      fitrahUsa,
      fitrahUsd,
      donationsInr,
      donationsUsa,
      donationsUsd,
      givingUsd: zakatUsd + sadaqahUsd + mosqueUsd + fitrahUsd + donationsUsd,
      savings: totalSavings,
      usaSavings,
      indiaSavings,
      indiaInvestInr,
      indiaInvestUsd,
      usaInvest,
      indiaTxn,
      usaTxn,
      fx,
      net: netSavingsExInvest
    };
  }
  function homeMetrics(m, country) {
    if (country === "US") {
      return { country, rate: 1, expense: m.usa, income: m.usaIncomeUsd, invest: m.usaInvest, expenseUsd: m.usa, incomeUsd: m.usaIncomeUsd, investUsd: m.usaInvest, savings: m.usaSavings, savedUsd: m.usaSavings, txn: m.usaTxn, giving: Object.fromEntries(GIVING.map((id) => [id, m[`${id}Usa`]])) };
    }
    if (country === "IN") {
      return { country, rate: m.fx, expense: m.indiaInr, income: m.incomeInr, invest: m.indiaInvestInr, expenseUsd: m.indiaUsd, incomeUsd: m.incomeUsd, investUsd: m.indiaInvestUsd, savings: m.indiaSavings, savedUsd: (m.incomeInr - m.indiaInr) / (m.fx || 1), txn: m.indiaTxn, giving: Object.fromEntries(GIVING.map((id) => [id, m[`${id}Inr`]])) };
    }
    const home = m.more.find((x) => x.country === country);
    if (home) return { ...home, savedUsd: (home.income - home.expense) / home.rate };
    return { country, rate: 1, expense: 0, income: 0, invest: 0, expenseUsd: 0, incomeUsd: 0, investUsd: 0, savings: 0, savedUsd: 0, txn: txnBalance(0, 0), giving: Object.fromEntries(GIVING.map((id) => [id, 0])) };
  }

  // src/words.js
  var plural = (n, one, many2 = `${one}s`) => `${Number(n).toLocaleString("en-US")} ${Number(n) === 1 ? one : many2}`;

  // src/zakat.js
  var ZAKAT_RATE = 0.025;
  var ZAKAT_RATE_SOLAR = 0.02577;
  var NISAB_STANDARDS = {
    hanafi: { gold: 87.48, silver: 612.36, name: "Hanafi weights" },
    rounded: { gold: 85, silver: 595, name: "Rounded weights" }
  };
  var nisabGrams = (rules) => NISAB_STANDARDS[rules?.standard === "rounded" ? "rounded" : "hanafi"];
  var NISAB_GRAMS = { gold: NISAB_STANDARDS.hanafi.gold, silver: NISAB_STANDARDS.hanafi.silver };
  var AFTER_TAX = /* @__PURE__ */ new Set(["401k", "ira", "pension", "nps"]);
  var share = (value, most) => {
    if (value === null || value === void 0 || value === "") return null;
    const n = Number(value);
    return Number.isFinite(n) && n >= 0 && n <= most ? Math.round(n * 100) / 100 : null;
  };
  var zakatTax = (value) => share(value, 60);
  var zakatPenalty = (value) => share(value, 50);
  function normalizeZakatDue(raw) {
    if (!raw || typeof raw !== "object") return null;
    const calendar = raw.calendar === "gregorian" ? "gregorian" : raw.calendar === "islamic" ? "islamic" : "";
    const month = Number(raw.month);
    const day = Number(raw.day);
    if (!calendar || !Number.isInteger(month) || month < 1 || month > 12 || !Number.isInteger(day) || day < 1) return null;
    if (day > (calendar === "islamic" ? 30 : [31, 29, 31, 30, 31, 30, 31, 31, 30, 31, 30, 31][month - 1])) return null;
    return { calendar, month, day };
  }
  var ISLAMIC_MONTHS = ["Muharram", "Safar", "Rabi al-Awwal", "Rabi al-Thani", "Jumada al-Ula", "Jumada al-Thani", "Rajab", "Shaban", "Ramadan", "Shawwal", "Dhu al-Qadah", "Dhu al-Hijjah"];
  var ISO = /^(\d{4})-(\d{2})-(\d{2})$/;
  var utc = (iso) => {
    const [, y, m, d] = ISO.exec(iso) || [];
    return y ? new Date(Date.UTC(Number(y), Number(m) - 1, Number(d))) : null;
  };
  var isoOf = (date) => date.toISOString().slice(0, 10);
  var islamicParts = null;
  function islamicDay(date) {
    try {
      islamicParts ??= new Intl.DateTimeFormat("en-u-ca-islamic-umalqura", { timeZone: "UTC", year: "numeric", month: "numeric", day: "numeric" });
      const parts2 = Object.fromEntries(islamicParts.formatToParts(date).map((p) => [p.type, p.value]));
      const month = Number(parts2.month);
      const day = Number(parts2.day);
      const year = Number(String(parts2.year || parts2.relatedYear || "").replace(/\D/g, ""));
      return month && day ? { year, month, day } : null;
    } catch {
      return null;
    }
  }
  function nextZakatDue(due, today2) {
    const rule = normalizeZakatDue(due);
    const start = utc(today2);
    if (!rule || !start) return null;
    if (rule.calendar === "gregorian") {
      for (const add of [0, 1, 2]) {
        const year = start.getUTCFullYear() + add;
        const last = new Date(Date.UTC(year, rule.month, 0)).getUTCDate();
        const day = new Date(Date.UTC(year, rule.month - 1, Math.min(rule.day, last)));
        if (day >= start) return { on: isoOf(day), islamic: null };
      }
      return null;
    }
    let candidate = null;
    let passed = false;
    for (let i = 0; i < 400; i++) {
      const day = new Date(start.getTime() + i * 864e5);
      const h = islamicDay(day);
      if (!h) return null;
      if (i === 0 && h.month === rule.month && h.day > rule.day) passed = true;
      if (passed) {
        if (h.month !== rule.month) passed = false;
        continue;
      }
      if (h.month !== rule.month) {
        if (candidate) return candidate;
        continue;
      }
      candidate = { on: isoOf(day), islamic: { year: h.year, month: h.month, day: h.day } };
      if (h.day >= rule.day) return candidate;
    }
    return candidate;
  }
  var islamicName = (h) => h ? `${h.day} ${ISLAMIC_MONTHS[h.month - 1]} ${h.year}` : "";
  var ZAKAT_GROUPS = [
    { id: "money", label: "Money" },
    { id: "metal", label: "Gold and silver" },
    { id: "invest", label: "Investments" },
    { id: "retire", label: "Retirement" },
    { id: "business", label: "Business" },
    { id: "property", label: "Property" },
    { id: "owed", label: "Owed to you" },
    { id: "land", label: "Land and finds" },
    { id: "debt", label: "What you owe" }
  ];
  var LONG_TERM = "Held for years: only the part the companies hold in cash, stock and money due counts, often about a quarter. Bought to sell soon: all of it counts.";
  var ZAKAT_CATEGORIES = [
    { id: "gold", group: "metal", label: "Gold", color: "#c4a35a", icon: "🪙", rule: "Bars, coins and anything kept as gold." },
    { id: "silver", group: "metal", label: "Silver", color: "#6B7FA8", icon: "⚪", rule: "Bars, coins, cutlery and anything kept as silver." },
    { id: "cash", group: "money", label: "Cash (savings account)", color: "#2f6b4f", icon: "💵", rule: "What is in your accounts on your zakat date. Leave out interest and give it away." },
    { id: "stocks", group: "invest", longTerm: true, label: "Stocks", color: "#1f5f78", icon: "📈", rule: LONG_TERM },
    { id: "mutual-funds", group: "invest", longTerm: true, label: "Mutual funds", color: "#2f6b4f", icon: "📊", rule: LONG_TERM },
    { id: "bonds", group: "invest", label: "Bonds", color: "#4a6fa5", icon: "🏛️", rule: "The money you put in counts in full. Give the interest away." },
    { id: "nps", group: "retire", longTerm: true, label: "NPS", color: "#165456", icon: "🧓", rule: "What you chose to pay in counts each year. " + LONG_TERM },
    { id: "ppf", group: "retire", label: "PPF", color: "#1a5f78", icon: "🐷", rule: "You choose to pay in, so it counts every year." },
    { id: "pf", group: "retire", label: "PF", color: "#3d7a9a", icon: "💼", rule: "The part your employer must take counts once you receive it. Enter only what you chose to add." },
    { id: "cash-home", group: "money", label: "Cash at home", color: "#3f7d5c", icon: "👛", rule: "Notes and coins you keep, in any currency." },
    { id: "deposits", group: "money", label: "Fixed deposits (FD, CD)", color: "#2f7d6b", icon: "🔒", rule: "The money you put in counts, not the interest. Give the interest away." },
    { id: "wallets", group: "money", label: "Payment apps and gift cards", color: "#4a7d8c", icon: "📱", rule: "Balances in PayPal, Venmo, Paytm and the like." },
    { id: "gold-jewelry", group: "metal", label: "Gold jewelry", color: "#b8923f", icon: "💍", rule: "The Hanafi school counts all of it. Other schools leave out jewelry that is worn. Weigh the gold, not the stones." },
    { id: "silver-jewelry", group: "metal", label: "Silver jewelry", color: "#7A8FC4", icon: "📿", rule: "The Hanafi school counts all of it. Other schools leave out jewelry that is worn." },
    { id: "crypto", group: "invest", label: "Crypto", color: "#5b63a8", icon: "🔗", rule: "The market value on your zakat date. Scholars differ on whether crypto may be owned." },
    { id: "sukuk", group: "invest", label: "Sukuk", color: "#4a6f8f", icon: "📜", rule: "The market value, unless the issuer tells you a smaller part counts." },
    { id: "reits", group: "invest", longTerm: true, label: "Property funds (REIT)", color: "#6b7d4a", icon: "🏢", rule: LONG_TERM },
    { id: "stock-awards", group: "invest", longTerm: true, label: "Work shares (RSU, options)", color: "#7a5fa0", icon: "🎟️", rule: "Only shares that are yours and that you may sell. Unvested ones do not count yet." },
    { id: "401k", group: "retire", longTerm: true, label: "401(k) or 403(b)", color: "#24606b", icon: "🏦", rule: "The vested balance. Kept until you retire: enter it all and count the long-term part. Cashing out soon: enter it after tax and penalties and count all of it." },
    { id: "ira", group: "retire", longTerm: true, label: "IRA or Roth IRA", color: "#2f6f83", icon: "🌱", rule: "The same as a 401(k)." },
    { id: "pension", group: "retire", longTerm: true, label: "Pension fund in your name", color: "#4c6f7d", icon: "🏖️", rule: "A pot with a balance in your name counts. A promised salary or state pension does not, until it is paid." },
    { id: "inventory", group: "business", label: "Goods to sell", color: "#b8743f", icon: "📦", rule: "What they would sell for today. Tools, shelves, vehicles and buildings you use do not count." },
    { id: "business-cash", group: "business", label: "Business cash", color: "#3f7d5c", icon: "🏪", rule: "Your part of what the business holds in cash and accounts." },
    { id: "receivables", group: "business", label: "Customers owe you", color: "#a0692f", icon: "🧾", rule: "Unpaid bills you expect to be paid." },
    { id: "property-sale", group: "property", label: "Property bought to resell", color: "#8c5f4a", icon: "🏗️", rule: "Counts at market value if you bought it to sell. Your home, and property you rent out or keep, do not count." },
    { id: "rent-saved", group: "property", label: "Rent you still hold", color: "#7d6b4a", icon: "🔑", rule: "Rent that is still with you on your zakat date, if it is not already in your savings." },
    { id: "loans-given", group: "owed", label: "Money you lent", color: "#4a7d6b", icon: "🤝", rule: "Loans you expect back. Leave out what you doubt will return." },
    { id: "deposits-back", group: "owed", label: "Deposits you get back", color: "#5f7d8c", icon: "🏠", rule: "Scholars differ on rent and other deposits. Enter them if yours count them." },
    { id: "animals-sale", group: "business", label: "Animals kept to sell", color: "#8c7a4a", icon: "🐑", rule: "Their market value. Grazing herds follow their own table: ask a scholar." },
    { id: "crops-rain", group: "land", rate: 0.1, label: "Crops watered by rain", color: "#5f9a46", icon: "🌾", rule: "10% of the harvest, at harvest time. Most schools ask it only above about 653 kg." },
    { id: "crops-watered", group: "land", rate: 0.05, label: "Crops you water", color: "#4a8c5f", icon: "🚿", rule: "5% of the harvest, at harvest time. Most schools ask it only above about 653 kg." },
    { id: "treasure", group: "land", rate: 0.2, label: "Buried treasure found", color: "#c4a35a", icon: "🏺", rule: "20% of what was found, once." },
    { id: "debt-bills", group: "debt", owed: true, label: "Bills due now", color: "#a8503f", icon: "🧾", rule: "Rent, bills and tax already due. Not next month's." },
    { id: "debt-cards", group: "debt", owed: true, label: "Credit cards", color: "#a8453a", icon: "💳", rule: "What you owe today, without interest." },
    { id: "debt-loans", group: "debt", owed: true, label: "Loan payments this year", color: "#9a4a5f", icon: "🏦", rule: "Home, car or study loans: only what is due in the next 12 months, without interest. Some councils do not take these off." },
    { id: "debt-people", group: "debt", owed: true, label: "Owed to people", color: "#8c4a5f", icon: "🙋", rule: "Money you borrowed and will pay back within the year." }
  ];
  var LISTED = /* @__PURE__ */ new Set(["gold", "silver", "cash", "stocks", "mutual-funds", "bonds", "nps", "ppf", "pf", "investments"]);
  var ONCE_OTHER = /* @__PURE__ */ new Set(["401k", "ira", "crypto"]);
  var zakatFillsItself = (id) => LISTED.has(id) || ONCE_OTHER.has(id);
  var zakatAlwaysListed = (id) => LISTED.has(id);
  var zakatCategory = (id) => ZAKAT_CATEGORIES.find((c) => c.id === id) || null;
  function normalizeZakatRules(raw) {
    if (!raw || typeof raw !== "object") return null;
    const price = (v) => Number(v) > 0 && Number(v) < 1e7 ? Number(v) : 0;
    const percent2 = Number(raw.longTerm);
    const due = normalizeZakatDue(raw.due);
    return {
      nisab: raw.nisab === "gold" || raw.nisab === "silver" ? raw.nisab : "",
      /** Which weights the nisab uses: "hanafi" (87.48 g, 612.36 g) or "rounded" (85 g, 595 g). */
      standard: raw.standard === "rounded" ? "rounded" : "hanafi",
      /** US dollars for a gram of the pure metal, on the day it was looked up. */
      pricePerGram: price(raw.pricePerGram),
      pricedOn: /^\d{4}-\d{2}-\d{2}$/.test(raw.pricedOn) ? raw.pricedOn : "",
      solar: raw.solar === true,
      longTerm: raw.longTerm != null && percent2 > 0 && percent2 <= 100 ? percent2 : 100,
      /** What investments from earlier years count as: "invested", also when it is missing, or "worth". */
      ...raw.investBy === "invested" || raw.investBy === "worth" ? { investBy: raw.investBy } : {},
      /** From 2027 on, this year's new money: left "out", also when it is missing, or "count"ed like the rest. */
      ...raw.newMoney === "out" || raw.newMoney === "count" ? { newMoney: raw.newMoney } : {},
      ...due ? { due } : {}
    };
  }
  function zakatCounts(value) {
    if (value === null || value === void 0 || value === "") return null;
    const n = Number(value);
    return Number.isFinite(n) && n >= 0 && n <= 100 ? n : null;
  }
  var ZAKAT_LUMP_INVEST = {
    id: "investments",
    label: "Investments",
    color: "#4F7CA8",
    icon: "💼"
  };
  var INVEST_TO_ZAKAT = {
    stocks: "stocks",
    "mutual-funds": "mutual-funds",
    etf: "mutual-funds",
    bonds: "bonds",
    nps: "nps",
    ppf: "ppf",
    pf: "pf",
    "401k": "401k",
    ira: "ira",
    "roth-ira": "ira",
    crypto: "crypto"
  };
  var INVEST_SKIP_FOR_ZAKAT = /* @__PURE__ */ new Set(["gold", "silver"]);
  function defaultZakatCategories() {
    return ZAKAT_CATEGORIES.map((c) => ({ ...c }));
  }
  function mapInvestCategoryToZakat(categoryId = "") {
    const id = String(categoryId || "").toLowerCase().trim();
    return INVEST_TO_ZAKAT[id] || null;
  }
  function previousYearId(yearId) {
    const n = Number(String(yearId || "").slice(0, 4));
    if (!Number.isFinite(n)) return null;
    return String(n - 1);
  }
  var SKIPS_LAST_FROM = 2027;
  function usualZakatPriorYearIds(availableIds = [], yearId = "") {
    const ids = availableIds.map(String).filter(Boolean);
    return Number(yearId) >= SKIPS_LAST_FROM ? ids.filter((id) => id !== previousYearId(yearId)) : ids;
  }
  function resolveZakatPriorYearIds(savedIds, availableIds = [], yearId = "") {
    const available = (Array.isArray(availableIds) ? availableIds : []).map((id) => String(id)).filter(Boolean);
    if (savedIds == null) return usualZakatPriorYearIds(available, yearId);
    const want = new Set(
      (Array.isArray(savedIds) ? savedIds : []).map((id) => String(id))
    );
    return available.filter((id) => want.has(id));
  }
  function zakatDue(totalUsd, rate = ZAKAT_RATE) {
    const base = Number(totalUsd || 0);
    if (!(base > 0)) return 0;
    return Number((base * rate).toFixed(2));
  }
  function num3(v) {
    const x = Number(v);
    return Number.isFinite(x) ? x : 0;
  }
  function amountToUsd(amount3, currency = "USD", fx = 1) {
    const a = num3(amount3);
    const rate = num3(fx) || 1;
    if (String(currency).toUpperCase() !== "USD") {
      return Number((a / rate).toFixed(2));
    }
    return Number(a.toFixed(2));
  }
  function usdToDisplay(amountUsd, displayCurrency = "USD", fx = 1) {
    const a = num3(amountUsd);
    const rate = num3(fx) || 1;
    if (String(displayCurrency).toUpperCase() !== "USD") {
      return Number((a * rate).toFixed(2));
    }
    return Number(a.toFixed(2));
  }
  function previousYearInvestBreakdown(previousYear, counts = () => true) {
    if (!previousYear) {
      return { byCat: {}, mapped: 0, residual: 0, total: 0, exact: { byCat: {}, total: 0 }, fx: 1 };
    }
    const m = yearMetrics(previousYear);
    const fx = m.fx || 1;
    const byCat = /* @__PURE__ */ Object.create(null);
    const exact = { byCat: /* @__PURE__ */ Object.create(null), total: 0 };
    let mapped = 0;
    let residual = 0;
    const addItem = (item, asUsd, country) => {
      const amount3 = num3(asUsd);
      if (!amount3 || !counts(item, country)) return;
      const rawCat = String(item.category || "").toLowerCase().trim();
      if (INVEST_SKIP_FOR_ZAKAT.has(rawCat)) return;
      const zakatCat = mapInvestCategoryToZakat(item.category);
      exact.total += amount3;
      if (zakatCat) exact.byCat[zakatCat] = (exact.byCat[zakatCat] || 0) + amount3;
      if (zakatCat) {
        byCat[zakatCat] = Number(((byCat[zakatCat] || 0) + amount3).toFixed(2));
        mapped = Number((mapped + amount3).toFixed(2));
      } else {
        residual = Number((residual + amount3).toFixed(2));
      }
    };
    for (const item of previousYear.indiaInvestItems || []) {
      addItem(item, num3(item.amount) / fx, "IN");
    }
    for (const item of previousYear.usaInvestItems || []) {
      addItem(item, item.amount, "US");
    }
    for (const country of moreIn(previousYear)) {
      for (const item of listFor(previousYear, country, "invest")) addItem(item, num3(item.amount) / rateFor(previousYear, country), country);
    }
    return {
      byCat,
      mapped,
      residual,
      total: Number((mapped + residual).toFixed(2)),
      exact,
      fx
    };
  }
  function priorYearsInvestBreakdown(priorYears = [], counts = void 0) {
    const list = Array.isArray(priorYears) ? priorYears.filter(Boolean) : [];
    if (!list.length) {
      return { byCat: {}, mapped: 0, residual: 0, total: 0, fx: 1 };
    }
    const byCat = /* @__PURE__ */ Object.create(null);
    let mapped = 0;
    let residual = 0;
    let fx = 1;
    for (const year of list) {
      const part2 = previousYearInvestBreakdown(year, counts);
      fx = part2.fx || fx;
      for (const [cat, amount3] of Object.entries(part2.byCat || {})) {
        byCat[cat] = Number(((byCat[cat] || 0) + num3(amount3)).toFixed(2));
      }
      mapped = Number((mapped + num3(part2.mapped)).toFixed(2));
      residual = Number((residual + num3(part2.residual)).toFixed(2));
    }
    return {
      byCat,
      mapped,
      residual,
      total: Number((mapped + residual).toFixed(2)),
      fx
    };
  }
  var investKind = (item) => String(item?.category || "other").toLowerCase().trim();
  var memberMark = (id) => String(id || "").replace(/[^A-Za-z0-9]/g, "").slice(0, 12);
  function worthInstead(priorYears, year, investWorth) {
    const lines2 = priorYears.flatMap((y) => [.../* @__PURE__ */ new Set([...HOMES, ...moreIn(y)])].flatMap((country) => listFor(y, country, "invest").filter((item) => num3(item.amount) && !INVEST_SKIP_FOR_ZAKAT.has(investKind(item))).map((item) => ({ item, country, kind: investKind(item) }))));
    const picked = new Set(lines2.filter((x) => x.item.source).map((x) => `${x.country} ${x.kind}`));
    const shown2 = (country, kind) => picked.has(`${country} ${kind}`) ? [] : Object.entries(investWorth?.[country] ?? {}).map(([member, kinds]) => [member, [kinds?.[kind], kinds?.[kind]?.last].find((x) => x && String(x.year) === String(year?.id))]).filter(([, x]) => x && !x.part && Number.isFinite(Number(x.worth)));
    const whose = (item, country) => shown2(country, investKind(item)).find(([member]) => memberMark(member) && String(item.id ?? "").startsWith(`daily-${memberMark(member)}-${country}invest-`));
    const [worth, missing] = [/* @__PURE__ */ new Map(), /* @__PURE__ */ new Map()];
    for (const { item, country, kind } of lines2) {
      const mine = whose(item, country);
      if (mine) worth.set(`${country} ${kind} ${mine[0]}`, { country, kind, amount: Math.max(0, num3(mine[1].worth)) });
      else missing.set(`${country} ${kind}`, { country, kind });
    }
    return { counts: (item, country) => !whose(item, country), worth: [...worth.values()], missing: [...missing.values()] };
  }
  function investPart(list, year) {
    const make = (items) => ({ ...year || {}, summary: year?.summary || {}, indiaInvestItems: [], usaInvestItems: [], more: items });
    const more = {};
    const first = { US: [], IN: [] };
    for (const { country, kind, amount: amount3 } of list) (first[country] || (more[country] ||= { invest: [] }).invest).push({ category: kind, amount: amount3 });
    return { ...make(more), usaInvestItems: first.US, indiaInvestItems: first.IN };
  }
  function zakatSavings(year, people, rateOf = (code2) => code2 === "USD" ? 1 : rateIn(year, code2)) {
    const all = Object.values(people ?? {}).filter((x) => x?.homes && String(x.year) === String(year?.id));
    if (!all.length) return null;
    const by2 = year?.zakatRules?.investBy === "worth" ? "worth" : "put";
    const usd2 = (amount3, country) => amountToUsd(amount3, currencyOf(country), rateOf(currencyOf(country)));
    const tidy = (v) => Number(v.toFixed(2));
    const add = (at2, more2) => {
      for (const [key3, v] of Object.entries(more2)) at2[key3] = typeof v === "number" ? num3(at2[key3]) + v : at2[key3] || v;
    };
    const homes = /* @__PURE__ */ new Map();
    let [cashUsd, newUsd, newInvestUsd, debtsUsd] = [0, 0, 0, 0];
    const invest = /* @__PURE__ */ new Map(), more = /* @__PURE__ */ new Map();
    for (const one of all) {
      let [pot, fresh, put2] = [0, 0, 0];
      for (const [country, home] of Object.entries(one.homes)) {
        if (!homes.has(country)) homes.set(country, { country, currency: currencyOf(country), cash: 0, invest: {}, more: {}, debts: {}, flow: {}, sentOut: 0, sentIn: 0 });
        const at2 = homes.get(country);
        at2.cash += num3(home.cash);
        pot += usd2(num3(home.cash), country);
        cashUsd += usd2(num3(home.cash), country);
        for (const [name, into] of [["invest", invest], ["more", more]]) for (const [kind, x] of Object.entries(home[name] ?? {})) {
          add(at2[name][kind] ??= {}, x);
          const key3 = `${country} ${kind}`;
          if (!into.has(key3)) into.set(key3, { country, currency: currencyOf(country), kind, worth: 0, put: 0, added: 0 });
          add(into.get(key3), x);
          pot += usd2(x[by2], country);
          put2 += usd2(num3(x.added), country);
        }
        for (const [kind, x] of Object.entries(home.debts ?? {})) {
          add(at2.debts[kind] ??= {}, x);
          debtsUsd += usd2(x.off, country);
        }
        if (home.flow) {
          add(at2.flow, home.flow);
          fresh += usd2(home.flow.fresh, country);
        }
      }
      const mine = Math.min(Math.max(0, pot), Math.max(0, fresh));
      newUsd += mine;
      newInvestUsd += Math.min(mine, put2);
    }
    for (const one of all) for (const [country, home] of Object.entries(one.homes)) for (const [to, amount3] of Object.entries(home.sent ?? {})) {
      if (!homes.has(to)) continue;
      homes.get(country).sentOut += amount3;
      homes.get(to).sentIn += usd2(amount3, country) * (currencyOf(to) === "USD" ? 1 : rateOf(currencyOf(to)));
    }
    const latest = all.reduce((a, b) => b.on > a.on ? b : a);
    const list = (map) => [...map.values()].map((x) => ({ ...x, worth: tidy(x.worth), put: tidy(x.put), added: tidy(x.added), counts: tidy(x[by2]) }));
    return {
      from: latest.from,
      to: latest.to,
      day: latest.day,
      on: latest.on,
      by: by2,
      people: all.length,
      part: all.some((x) => x.part),
      cashUsd: tidy(Math.max(0, cashUsd)),
      newUsd: tidy(newUsd),
      newInvestUsd: tidy(newInvestUsd),
      debtsUsd: tidy(debtsUsd),
      homes: [...homes.values()],
      invest: list(invest),
      more: list(more)
    };
  }
  var INCLUDED = { retirement: "Retirement you included", children: "Children’s accounts you included", insurance: "Insurance you included", gift: "Gift cards you included", other: "Other accounts you included" };
  var countryLabel = (code2) => isHome(code2) ? homeName(code2) : "";
  function resolveZakatSheet({
    year,
    previousYear = null,
    priorYears = null,
    overrides = null,
    customCategories = [],
    displayCurrency = "USD",
    displayFx = null,
    homes: chosen = HOMES,
    investWorth = null,
    investedBefore = [],
    zakatMoney = null,
    carried = [],
    live = false
  } = {}) {
    if (year?.zakatFrozen && !live) return frozenZakatSheet(year.zakatFrozen, displayCurrency);
    const known = (code2) => MONEY.has(String(code2 || "").toUpperCase()) ? String(code2).toUpperCase() : "USD";
    const display = known(displayCurrency);
    const counted = Object.values(zakatMoney ?? {}).some((x) => x?.homes && String(x.year) === String(year?.id));
    const priorList = counted ? [] : Array.isArray(priorYears) ? priorYears.filter(Boolean) : previousYear ? [previousYear] : [];
    const prevMetrics = previousYear ? yearMetrics(previousYear) : null;
    const fx = num3(displayFx) || num3(year?.summary?.fxRate) || num3(prevMetrics?.fx) || (priorList[0] ? num3(yearMetrics(priorList[0]).fx) : 0) || 1;
    const rateOf = (code2) => code2 === "USD" || code2 === "INR" ? fx : rateIn(year || previousYear, code2);
    const shownFx = rateOf(display);
    const savings = counted ? zakatSavings(year, zakatMoney, rateOf) : null;
    const show = (amountUsd) => usdToDisplay(amountUsd, display, shownFx);
    const listed2 = [.../* @__PURE__ */ new Set([...HOMES.filter((x) => chosen.includes(x)), ...priorList.flatMap(moreIn)])];
    const homes = listed2.length ? listed2 : chosen;
    const placeNames = homes.map(homeName);
    const together = placeNames.length > 1 ? `${placeNames.slice(0, -1).join(", ")} and ${placeNames.at(-1)}` : placeNames[0] || "";
    const byWorth = !savings && year?.zakatRules?.investBy === "worth" ? worthInstead(priorList, year, investWorth) : null;
    const from = savings ? savings.by === "worth" ? "worth now" : "what was put in" : byWorth?.worth.length ? "today’s worth where it is shown, and what was invested for the rest" : homes.length > 2 ? "investments in every country" : `investments in ${together}`;
    const fromLoose = from;
    const homeFor = (ov) => isHome(ov.country) ? ov.country : "";
    const prevNetExInvestUsd = savings ? savings.cashUsd : Number(priorList.reduce((s, y) => s + num3(yearMetrics(y).net), 0).toFixed(2));
    const prevSavingsUsd = Number(
      priorList.reduce((s, y) => s + num3(yearMetrics(y).savings), 0).toFixed(2)
    );
    const added = savings ? savings.invest.filter((x) => x.counts > 0).map((x) => ({ country: x.country, kind: INVEST_SKIP_FOR_ZAKAT.has(x.kind) ? "other" : x.kind, amount: x.counts })) : [...byWorth?.worth ?? [], ...investedBefore.filter((x) => isHome(x?.country) && num3(x.amount) > 0)];
    const addedYear = added.length ? investPart(added, year) : null;
    const invest = addedYear || byWorth ? joinInvest(priorYearsInvestBreakdown(priorList, byWorth?.counts), previousYearInvestBreakdown(addedYear)) : priorYearsInvestBreakdown(priorList);
    const own = priorList.map((y) => {
      const m = yearMetrics(y), rate2 = display === "INR" ? num3(m.fx) || fx : display === "USD" ? 1 : rateIn(y, display);
      const saved = num3(m.incomePool) - num3(m.spendPool), mapped = previousYearInvestBreakdown(y, byWorth?.counts).exact;
      return { net: saved - num3(m.investPool), savings: saved, invest: mapped, residual: mapped.total - Object.values(mapped.byCat).reduce((t, v) => t + v, 0), show: (usd2) => usd2 * rate2 };
    });
    if (addedYear) {
      const mapped = previousYearInvestBreakdown(addedYear).exact;
      own.push({ net: savings ? prevNetExInvestUsd : 0, savings: 0, invest: mapped, residual: mapped.total - Object.values(mapped.byCat).reduce((t, v) => t + v, 0), show: (usd2) => usd2 * (display === "USD" ? 1 : shownFx) });
    }
    if (savings && !addedYear) own.push({ net: prevNetExInvestUsd, savings: 0, invest: { byCat: {}, total: 0 }, residual: 0, show: (usd2) => usd2 * (display === "USD" ? 1 : shownFx) });
    const shownSum = (pick2) => Number(own.reduce((s, y) => s + y.show(num3(pick2(y))), 0).toFixed(2));
    const hasBreakdown = invest.mapped > 0;
    const overrideList = overrides || year?.zakatAssets || [];
    const manualRows = [];
    for (const o2 of overrideList) {
      if (!o2?.manual || !o2.category) continue;
      manualRows.push(o2);
    }
    const manualsForCategory = (catId) => manualRows.filter((o2) => String(o2.category) === String(catId));
    const hasManualCategory = (catId) => manualsForCategory(catId).length > 0;
    const inTypedLump = manualsForCategory(ZAKAT_LUMP_INVEST.id).some((o2) => !o2.apart);
    const categories = [
      ...defaultZakatCategories(),
      ...Array.isArray(customCategories) ? customCategories : []
    ];
    const seen = /* @__PURE__ */ new Set();
    const uniqueCats = [];
    for (const c of categories) {
      if (!c?.id || seen.has(c.id)) continue;
      seen.add(c.id);
      uniqueCats.push(c);
    }
    const rules = normalizeZakatRules(year?.zakatRules);
    const rows3 = [];
    const pushRow = (row2) => {
      const amountUsd = num3(row2.amountUsd);
      const about = zakatCategory(row2.category);
      const counts = about?.owed || about?.rate ? 100 : row2.counts ?? (about?.longTerm && rules ? rules.longTerm : 100);
      rows3.push({
        ...row2,
        group: about?.group || "invest",
        rule: about?.rule || "",
        owed: Boolean(about?.owed),
        rate: about?.rate || 0,
        counts,
        ownCounts: row2.counts ?? null,
        counted: Number(((row2.shown ?? show(amountUsd)) * counts / 100).toFixed(2)),
        countedUsd: Number((amountUsd * counts / 100).toFixed(2)),
        amountUsd,
        amount: row2.shown ?? show(amountUsd)
      });
    };
    const pushManualRow = (typed, cat) => {
      const ov = savings && rules?.newMoney === "count" && num3(typed.newGrams) > 0 ? { ...typed, amount: metalFinalAmount(typed) } : typed;
      const amountUsd = amountToUsd(ov.amount, known(ov.currency), rateOf(known(ov.currency)));
      const cty = homeFor(ov);
      pushRow({
        category: cat.id,
        label: cat.label,
        color: cat.color,
        icon: cat.icon || "✨",
        amountUsd,
        notes: String(ov.notes || "").trim() || `Manual · ${countryLabel(cty) || "asset"} · ${String(ov.currency || "USD").toUpperCase()}`,
        manual: true,
        auto: false,
        country: cty,
        currency: known(ov.currency),
        ...afterTax(cat.id, ov),
        id: ov.id || null
      });
    };
    function afterTax(id, ov) {
      const tax = AFTER_TAX.has(id) ? zakatTax(ov.taxPct) : null;
      const penalty = AFTER_TAX.has(id) ? zakatPenalty(ov.penaltyPct) : null;
      if (tax === null && penalty === null) return { counts: zakatCounts(ov.counts) };
      return { counts: Math.max(0, Math.round((100 - (tax || 0) - (penalty || 0)) * 100) / 100), taxPct: tax, penaltyPct: penalty };
    }
    for (const cat of uniqueCats) {
      const manuals = manualsForCategory(cat.id);
      if (manuals.length) {
        for (const ov of manuals) pushManualRow(ov, cat);
        if (!savings || cat.group === "metal") continue;
      }
      if (savings && carried.some((x) => x.category === cat.id)) {
        for (const ov of carried.filter((x) => x.category === cat.id)) {
          pushManualRow(ov, cat);
          Object.assign(rows3.at(-1), { manual: false, auto: true, id: ov.id, carried: ov });
        }
        continue;
      }
      let amountUsd = 0;
      let shown2;
      let notes = "Edit to set value";
      if (cat.id === "cash") {
        amountUsd = Math.max(0, prevNetExInvestUsd);
        shown2 = display === "USD" ? void 0 : amountUsd ? Math.max(0, shownSum((y) => y.net)) : 0;
        const priorCount = priorList.length;
        notes = savings ? "Filled in · what is in your accounts" : amountUsd ? priorCount > 1 ? `Filled in · left over after investing, across ${plural(priorCount, "earlier year")}` : `Filled in · left over after investing in ${previousYear?.label || priorList[0]?.label || "the earlier year"}` : priorCount ? "Filled in · nothing was left over after investing in earlier years" : "No earlier year yet";
      } else if (savings && (cat.id === "debt-cards" || cat.id === "debt-loans")) {
        amountUsd = savings.homes.reduce((s, home) => s + amountToUsd(num3(home.debts[cat.id.slice(5)]?.off), home.currency, rateOf(home.currency)), 0);
        notes = "Filled in · from Daily";
      } else if (hasBreakdown && invest.byCat[cat.id] && !(inTypedLump && ONCE_OTHER.has(cat.id))) {
        amountUsd = invest.byCat[cat.id];
        shown2 = display === "USD" ? void 0 : shownSum((y) => y.invest.byCat[cat.id]);
        notes = priorList.length > 1 ? `Filled in · ${from}, across ${plural(priorList.length, "earlier year")}` : `Filled in · ${from}`;
      }
      if (manuals.length && !amountUsd) continue;
      pushRow({
        category: cat.id,
        label: cat.label,
        color: cat.color,
        icon: cat.icon || "✨",
        amountUsd,
        shown: shown2,
        notes,
        manual: false,
        auto: amountUsd > 0,
        country: "",
        currency: "USD",
        id: null
      });
    }
    if (!hasBreakdown && invest.total > 0 && !hasManualCategory(ZAKAT_LUMP_INVEST.id)) {
      pushRow({
        category: ZAKAT_LUMP_INVEST.id,
        label: ZAKAT_LUMP_INVEST.label,
        color: ZAKAT_LUMP_INVEST.color,
        icon: ZAKAT_LUMP_INVEST.icon,
        amountUsd: invest.total,
        shown: display === "USD" ? void 0 : shownSum((y) => y.invest.total),
        notes: priorList.length > 1 ? `Filled in · ${from}, across ${plural(priorList.length, "earlier year")}, not split by type` : `Filled in · ${from}, not split by type`,
        manual: false,
        auto: true,
        country: "",
        currency: "USD",
        id: null
      });
    } else if (hasBreakdown && invest.residual > 0 && !hasManualCategory(ZAKAT_LUMP_INVEST.id)) {
      pushRow({
        category: ZAKAT_LUMP_INVEST.id,
        label: "Other investments",
        color: ZAKAT_LUMP_INVEST.color,
        icon: ZAKAT_LUMP_INVEST.icon,
        amountUsd: invest.residual,
        shown: display === "USD" ? void 0 : shownSum((y) => y.residual),
        notes: priorList.length > 1 ? `Filled in · ${fromLoose} without a category, across ${plural(priorList.length, "earlier year")}` : `Filled in · ${from} without a category`,
        manual: false,
        auto: true,
        country: "",
        currency: "USD",
        id: null
      });
    } else if (hasManualCategory(ZAKAT_LUMP_INVEST.id)) {
      for (const ov of manualsForCategory(ZAKAT_LUMP_INVEST.id)) {
        pushManualRow(ov, ZAKAT_LUMP_INVEST);
      }
    }
    for (const ov of manualRows) {
      const catId = String(ov.category);
      if (seen.has(catId) || catId === ZAKAT_LUMP_INVEST.id) continue;
      const amountUsd = amountToUsd(ov.amount, known(ov.currency), rateOf(known(ov.currency)));
      const cty = homeFor(ov);
      pushRow({
        category: catId,
        label: String(ov.label || catId),
        color: "#4F7CA8",
        icon: "✨",
        amountUsd,
        notes: String(ov.notes || "").trim() || "Manual",
        manual: true,
        auto: false,
        country: cty,
        currency: known(ov.currency),
        id: ov.id || null
      });
    }
    for (const [kind, label] of savings ? Object.entries(INCLUDED) : []) {
      const amountUsd = savings.more.filter((x) => x.kind === kind).reduce((s, x) => s + amountToUsd(x.counts, x.currency, rateOf(x.currency)), 0);
      if (amountUsd > 0) pushRow({ category: `included-${kind}`, label, color: "#5B63A8", icon: "✅", amountUsd, notes: "Filled in · you chose to count it", manual: false, auto: true, country: "", currency: "USD", id: null });
    }
    const add = (list, value) => Number(sum(list.map((r) => ({ amount: value(r) }))).toFixed(2));
    const wealth = rows3.filter((r) => !r.owed && !r.rate);
    const wealthUsd = add(wealth, (r) => r.countedUsd);
    const kindPart = (kind) => (wealth.find((r) => !r.manual && r.category === mapInvestCategoryToZakat(kind))?.counts ?? 100) / 100;
    const addedUsd = savings ? savings.invest.reduce((s, x) => s + amountToUsd(x.added, x.currency, rateOf(x.currency)), 0) : 0;
    const partUsd = savings ? savings.invest.reduce((s, x) => s + amountToUsd(x.added, x.currency, rateOf(x.currency)) * (1 - kindPart(x.kind)), 0) : 0;
    const potUsd = add(wealth.filter((r) => !r.manual && !r.carried), (r) => r.countedUsd);
    const freshUsd = savings ? Number(Math.min(potUsd, Math.max(0, savings.newUsd - (addedUsd ? partUsd * Math.min(1, savings.newInvestUsd / addedUsd) : 0))).toFixed(2)) : 0;
    const newUsd = rules?.newMoney === "count" ? 0 : freshUsd;
    const ownUsd = Number((wealthUsd - newUsd).toFixed(2));
    const debtsUsd = add(rows3.filter((r) => r.owed), (r) => r.amountUsd);
    const totalUsd = debtsUsd ? Number(Math.max(0, ownUsd - debtsUsd).toFixed(2)) : ownUsd;
    const landDueUsd = add(rows3.filter((r) => r.rate), (r) => Number((r.amountUsd * r.rate).toFixed(2)));
    const nisabUsd = rules?.nisab ? Number((nisabGrams(rules)[rules.nisab] * rules.pricePerGram).toFixed(2)) : 0;
    const belowNisab = nisabUsd > 0 && totalUsd < nisabUsd;
    const rate = rules?.solar ? ZAKAT_RATE_SOLAR : ZAKAT_RATE;
    const dueUsd = Number(((belowNisab ? 0 : zakatDue(totalUsd, rate)) + landDueUsd).toFixed(2));
    const ownShown = Number((add(wealth, (r) => r.counted) - show(newUsd)).toFixed(2));
    const debtsShown = add(rows3.filter((r) => r.owed), (r) => r.amount);
    const totalShown = Number(Math.max(0, ownShown - debtsShown).toFixed(2));
    const landShown = add(rows3.filter((r) => r.rate), (r) => Number((r.amount * r.rate).toFixed(2)));
    const dueShown = display === "USD" ? dueUsd : dueUsd === 0 ? 0 : Number(((belowNisab ? 0 : zakatDue(totalShown, rate)) + landShown).toFixed(2));
    const paidExact = year ? num3(yearMetrics(year).zakatUsd) : 0;
    const paidUsd = Number(paidExact.toFixed(2));
    const leftUsd = Number(Math.max(0, dueUsd - paidUsd).toFixed(2));
    return {
      paidUsd,
      leftUsd,
      paid: show(paidExact),
      left: leftUsd === 0 ? 0 : Number(Math.max(0, dueShown - show(paidExact)).toFixed(2)),
      nisabGrams: rules?.nisab ? nisabGrams(rules)[rules.nisab] : 0,
      displayCurrency: display,
      fx: shownFx,
      rows: rows3,
      rules,
      rate,
      ownUsd,
      debtsUsd,
      landDueUsd,
      nisabUsd,
      belowNisab,
      own: ownShown,
      debts: debtsShown,
      nisab: show(nisabUsd),
      totalUsd,
      dueUsd,
      total: totalShown,
      due: dueShown,
      prevNetExInvestUsd,
      prevSavingsUsd,
      prevNetExInvest: shownSum((y) => y.net),
      prevSavings: shownSum((y) => y.savings),
      investTotalUsd: invest.total,
      investTotal: shownSum((y) => y.invest.total),
      overUsd: Number(Math.max(0, paidUsd - dueUsd).toFixed(2)),
      over: dueUsd >= paidUsd ? 0 : Number(Math.max(0, show(paidExact) - dueShown).toFixed(2)),
      /** Investments counted by what was invested, because nobody shows all of what they are worth today. */
      investMissing: byWorth?.missing ?? [],
      /** What each country has and its new money, or null for a year that counts earlier years. `off` is the new money taken off. */
      savings: savings && { ...savings, offUsd: newUsd, off: show(newUsd), freshUsd, fresh: show(freshUsd) },
      frozen: null
    };
  }
  var joinInvest = (a, b) => {
    const byCat = { ...a.byCat };
    for (const [cat, amount3] of Object.entries(b.byCat)) byCat[cat] = Number(((byCat[cat] || 0) + amount3).toFixed(2));
    const [mapped, residual] = [a.mapped + b.mapped, a.residual + b.residual].map((x) => Number(x.toFixed(2)));
    return { byCat, mapped, residual, total: Number((mapped + residual).toFixed(2)), fx: a.fx };
  };
  function frozenZakatSheet(copy, displayCurrency = "USD") {
    const { sums } = copy;
    const people = copy.people ? zakatSavings({ id: copy.forYear, zakatRules: copy.rules }, copy.people, (code2) => copy.rates[code2] || 1) : null;
    const { freshUsd } = copy;
    const currency = Object.hasOwn(copy.money, displayCurrency) ? displayCurrency : "USD";
    const shown2 = copy.money[currency];
    return {
      ...sums,
      ...shown2,
      leftUsd: copy.settled ? 0 : sums.leftUsd,
      left: copy.settled ? 0 : shown2.left,
      displayCurrency: currency,
      rules: copy.rules,
      nisabGrams: copy.rules?.nisab ? nisabGrams(copy.rules)[copy.rules.nisab] : 0,
      rows: copy.rows.map(({ in: inMoney2, ...row2 }) => {
        const [amount3, counted] = inMoney2?.[currency] ?? [row2.amountUsd, row2.countedUsd];
        return { ...row2, rule: zakatCategory(row2.category)?.rule || "", amount: amount3, counted };
      }),
      investMissing: [],
      savings: people ? { ...people, offUsd: copy.offUsd, off: usdToDisplay(copy.offUsd, currency, shown2.fx), freshUsd, fresh: usdToDisplay(freshUsd, currency, shown2.fx) } : null,
      /** What was really apart, also when the year counts as fully given. */
      frozen: { on: copy.on, by: copy.by, settled: copy.settled === true, years: copy.years, payments: copy.payments, currencies: Object.keys(copy.money), apart: Math.max(shown2.left, shown2.over), apartUsd: Math.max(sums.leftUsd, sums.overUsd) }
    };
  }

  // src/categories.js
  var CATEGORIES = [
    { id: "fixed", label: "Fixed / recurring", color: "#165456", icon: "🔁" },
    { id: "family", label: "Family support", color: "#b8893d", icon: "👨‍👩‍👧" },
    { id: "travel", label: "Travel & visa", color: "#2a5f78", icon: "✈️" },
    { id: "health", label: "Health & insurance", color: "#1f6b4f", icon: "🩺" },
    { id: "gold", label: "Gold & jewellery", color: "#c4a35a", icon: "🪙" },
    { id: "shopping", label: "Shopping", color: "#8a5a44", icon: "🛒" },
    { id: "restaurants", label: "Restaurants", color: "#a45c3a", icon: "🍽️" },
    { id: "subscriptions", label: "Subscriptions", color: "#3d7a9a", icon: "📺" },
    { id: "bank-fees", label: "Bank fees", color: "#4F7CA8", icon: "🏦" },
    { id: "cc-annual-fees", label: "Credit card annual fees", color: "#8a5a44", icon: "💳" },
    { id: "itr-filing", label: "ITR returns filing", color: "#4a6fa5", icon: "🧾" },
    { id: "home", label: "Home & utilities", color: "#4F7CA8", icon: "🏠" },
    { id: "education", label: "Education", color: "#4a6fa5", icon: "📚" },
    { id: "zakat", label: "Zakat", color: "#6b4f8a", icon: "🌙" },
    { id: "sadaqah", label: "Sadaqah", color: "#7a5a9a", icon: "🤲" },
    { id: "mosque", label: "Mosque", color: "#8a6ab0", icon: "🕌" },
    { id: "fitrah", label: "Fitrah", color: "#9b7ac4", icon: "🌾" },
    { id: "donations", label: "Donations", color: "#a88bcf", icon: "💝" },
    { id: "income", label: "Income", color: "#2f6b4f", icon: "💵" },
    // The same everyday categories that Daily starts with.
    { id: "rent", label: "Rent", color: "#b9812a", icon: "🏡" },
    { id: "electricity", label: "Electricity", color: "#b9812a", icon: "⚡" },
    { id: "water", label: "Water", color: "#b9812a", icon: "💧" },
    { id: "internet", label: "Internet", color: "#b9812a", icon: "🌐" },
    { id: "phone", label: "Phone", color: "#b9812a", icon: "📱" },
    { id: "utilities", label: "Utilities", color: "#b9812a", icon: "🔧" },
    { id: "insurance", label: "Insurance", color: "#b9812a", icon: "☂️" },
    { id: "repairs", label: "Repairs", color: "#b9812a", icon: "🔨" },
    { id: "supplies", label: "Home supplies", color: "#b9812a", icon: "🧺" },
    { id: "tax", label: "Taxes", color: "#b9812a", icon: "🏛️" },
    { id: "groceries", label: "Groceries", color: "#3f79a6", icon: "🥦" },
    { id: "coffee", label: "Coffee", color: "#3f79a6", icon: "☕" },
    { id: "snacks", label: "Snacks", color: "#3f79a6", icon: "🍪" },
    { id: "fuel", label: "Fuel", color: "#7b5ba6", icon: "⛽" },
    { id: "taxi", label: "Taxi", color: "#7b5ba6", icon: "🚕" },
    { id: "transit", label: "Public transport", color: "#7b5ba6", icon: "🚆" },
    { id: "parking", label: "Parking", color: "#7b5ba6", icon: "🅿️" },
    { id: "flight", label: "Flights", color: "#7b5ba6", icon: "🛫" },
    { id: "car", label: "Car costs", color: "#7b5ba6", icon: "🚗" },
    { id: "clothes", label: "Clothes", color: "#c4553d", icon: "👕" },
    { id: "baby", label: "Baby", color: "#c4553d", icon: "🍼" },
    { id: "haircut", label: "Haircut", color: "#c4553d", icon: "💈" },
    { id: "gifts", label: "Gifts given", color: "#c4553d", icon: "🎁" },
    { id: "cinema", label: "Cinema", color: "#ad4c7d", icon: "🍿" },
    { id: "sports", label: "Sports", color: "#ad4c7d", icon: "🏃" },
    { id: "holidays", label: "Holidays", color: "#ad4c7d", icon: "🏖️" },
    { id: "hobby", label: "Hobbies", color: "#ad4c7d", icon: "🎨" },
    { id: "other", label: "Other", color: "#6B7FA8", icon: "📦" }
  ];
  var INVEST_CATEGORIES = [
    { id: "stocks", label: "Stocks / shares", color: "#1f5f78", icon: "📈" },
    { id: "mutual-funds", label: "Mutual funds", color: "#2f6b4f", icon: "📊" },
    { id: "etf", label: "ETFs", color: "#3d7a9a", icon: "📉" },
    { id: "bonds", label: "Bonds", color: "#4a6fa5", icon: "🏛️" },
    { id: "gold", label: "Gold", color: "#c4a35a", icon: "🪙" },
    { id: "silver", label: "Silver", color: "#6B7FA8", icon: "⚪" },
    { id: "nps", label: "NPS", color: "#165456", icon: "🧓" },
    { id: "ppf", label: "PPF", color: "#1a5f78", icon: "🐷" },
    { id: "pf", label: "PF / EPF", color: "#3d7a9a", icon: "💼" },
    { id: "crypto", label: "Crypto", color: "#8a5a44", icon: "₿" },
    { id: "401k", label: "401(k)", color: "#165456", icon: "🏢" },
    { id: "ira", label: "IRA", color: "#4a6fa5", icon: "🏦" },
    { id: "roth-ira", label: "Roth IRA", color: "#6b4f8a", icon: "💚" },
    { id: "hsa", label: "HSA", color: "#1f6b4f", icon: "🏥" },
    { id: "529-plan", label: "529 plan", color: "#C75F93", icon: "🎓" },
    { id: "health-insurance", label: "Health insurance", color: "#2a7a6a", icon: "🩺" },
    { id: "term-insurance", label: "Term insurance", color: "#3d6b8a", icon: "🛡️" },
    { id: "critical-illness", label: "Critical illness insurance", color: "#8a4f6b", icon: "🩹" },
    {
      id: "hdfc-sanchay-plus",
      label: "HDFC Life Sanchay Plus",
      color: "#1a5f78",
      icon: "📜"
    },
    { id: "other", label: "Other", color: "#4F7CA8", icon: "📦" }
  ];
  var INCOME_CATEGORIES = [
    { id: "salary", label: "Salary", color: "#2f6b4f", icon: "💼" },
    { id: "cashback", label: "Credit card cashback", color: "#3d7a9a", icon: "💳" },
    { id: "gifts", label: "Gifts", color: "#b8893d", icon: "🎁" },
    { id: "bonus", label: "Bonus", color: "#1a6b6e", icon: "⭐" },
    { id: "crypto-profit", label: "Crypto profit", color: "#8a5a44", icon: "₿" },
    { id: "dividends", label: "Dividends", color: "#4a6fa5", icon: "💹" },
    { id: "tax-refund", label: "Income tax refund", color: "#4F7CA8", icon: "🧾" },
    { id: "interest", label: "Interest", color: "#2a7a6a", icon: "🪙" },
    { id: "refund", label: "Refund", color: "#6b7a6a", icon: "↩️" },
    { id: "stocks-profit", label: "Stocks profit", color: "#1f5f78", icon: "📈" },
    { id: "medical-claim", label: "Medical claim refund", color: "#1f6b4f", icon: "🏥" },
    { id: "income", label: "Other income", color: "#2f6b4f", icon: "💵" }
  ];
  var categoryMap = Object.fromEntries(CATEGORIES.map((c) => [c.id, c]));
  var investCategoryMap = Object.fromEntries(INVEST_CATEGORIES.map((c) => [c.id, c]));
  var incomeCategoryMap = Object.fromEntries(INCOME_CATEGORIES.map((c) => [c.id, c]));
  var CUSTOM_CATEGORY_BUCKETS = ["expense", "income", "invest", "fixed", "zakat"];
  var OFFERED_BUCKETS = ["expense", "income", "invest", "zakat"];
  var CUSTOM_PALETTE = [
    "#165456",
    "#b8893d",
    "#2a5f78",
    "#1f6b4f",
    "#c4a35a",
    "#8a5a44",
    "#3d7a9a",
    "#6b4f8a",
    "#a45c3a",
    "#4a6fa5"
  ];
  var CUSTOM_CATEGORY_ICON = "✨";
  function isInvestKind(kind = "") {
    return /^(india|usa|[a-z]{2})-invest$/.test(kind);
  }
  function isIncomeKind(kind = "") {
    return /^((usa|[a-z]{2})-)?income$/.test(kind);
  }
  function kindToCategoryBucket(kind = "expense") {
    if (kind === "zakat") return "zakat";
    if (isInvestKind(kind) || kind === "invest") return "invest";
    if (isIncomeKind(kind) || kind === "income") return "income";
    if (/^((india|usa|[a-z]{2})-)?fixed$/.test(kind)) return "fixed";
    return "expense";
  }
  function builtinCategoriesForKind(kind = "expense") {
    if (kind === "zakat") {
      return [
        { id: "gold", label: "Gold" },
        { id: "silver", label: "Silver" },
        { id: "cash", label: "Cash (savings account)" },
        { id: "stocks", label: "Stocks" },
        { id: "mutual-funds", label: "Mutual funds" },
        { id: "bonds", label: "Bonds" },
        { id: "nps", label: "NPS" },
        { id: "ppf", label: "PPF" },
        { id: "pf", label: "PF" },
        { id: "investments", label: "Investments" }
      ];
    }
    if (isInvestKind(kind) || kind === "invest") return INVEST_CATEGORIES;
    if (isIncomeKind(kind) || kind === "income") return INCOME_CATEGORIES;
    return CATEGORIES.filter((c) => c.id !== "income");
  }
  function emptyCustomCategories() {
    return { expense: [], income: [], invest: [], fixed: [], zakat: [] };
  }
  function slugifyCategoryId(label = "") {
    const base = String(label).trim().toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-+|-+$/g, "").slice(0, 40);
    return base || "custom";
  }
  function sanitizeCategoryIcon(raw) {
    const icon2 = String(raw || "").trim().replace(/[<>&"'`]/g, "").slice(0, 8);
    return icon2 || CUSTOM_CATEGORY_ICON;
  }
  function normalizeCustomCategory(raw = {}, index = 0) {
    const label = String(raw.label || "").trim().slice(0, 80);
    if (!label) return null;
    let id = String(raw.id || "").trim().toLowerCase().replace(/[^a-z0-9_-]/g, "").slice(0, 48);
    if (!id) id = `custom-${slugifyCategoryId(label)}`;
    if (!id.startsWith("custom-")) id = `custom-${id}`;
    const color = CUSTOM_PALETTE[index % CUSTOM_PALETTE.length];
    const icon2 = sanitizeCategoryIcon(raw.icon);
    return {
      id,
      label,
      color: /^#[0-9a-fA-F]{3,8}$/.test(String(raw.color || "")) ? raw.color : color,
      icon: icon2,
      custom: true
    };
  }
  function normalizeCustomCategories(raw) {
    const out = emptyCustomCategories();
    const src = raw && typeof raw === "object" ? raw : {};
    for (const bucket of CUSTOM_CATEGORY_BUCKETS) {
      const list = Array.isArray(src[bucket]) ? src[bucket] : [];
      const seen = /* @__PURE__ */ new Set();
      out[bucket] = list.map((item, i) => normalizeCustomCategory(item, i)).filter(Boolean).filter((c) => {
        if (seen.has(c.id)) return false;
        seen.add(c.id);
        return true;
      }).slice(0, 50);
    }
    return out;
  }
  var byName = new Intl.Collator(void 0, { sensitivity: "base" });
  function sortCategoriesByLabel(list) {
    return [...list].sort((a, b) => byName.compare(String(a.label || ""), String(b.label || "")));
  }
  function categoriesForKind(kind = "expense", customCategories = null) {
    const bucket = kindToCategoryBucket(kind);
    const extras = normalizeCustomCategories(customCategories)[bucket];
    const own = new Set(extras.map((c) => c.label.toLowerCase()));
    const builtins = builtinCategoriesForKind(kind).filter((c) => !own.has(c.label.toLowerCase()));
    if (!extras.length) return sortCategoriesByLabel(builtins);
    const seen = new Set(builtins.map((c) => c.id));
    const merged = [...builtins];
    for (const c of extras) {
      if (seen.has(c.id)) continue;
      seen.add(c.id);
      merged.push(c);
    }
    return sortCategoriesByLabel(merged);
  }
  function categoryMeta(kind, categoryId, fallback = "other", customCategories = null) {
    const list = categoriesForKind(kind, customCategories);
    const found = list.find((c) => c.id === categoryId) || builtinCategoriesForKind(kind).find((c) => c.id === categoryId);
    if (found) return found;
    if (isInvestKind(kind) || kind === "invest") {
      return investCategoryMap[fallback] || investCategoryMap.other;
    }
    if (isIncomeKind(kind) || kind === "income") {
      return incomeCategoryMap.income || incomeCategoryMap[fallback];
    }
    return categoryMap[fallback] || categoryMap.other;
  }
  function parseCustomCategoryForm({ type, label, customCategories = null } = {}) {
    const bucket = CUSTOM_CATEGORY_BUCKETS.includes(type) ? type : "";
    if (!bucket) return { ok: false, error: "Choose a transaction type" };
    const trimmed = String(label || "").trim();
    if (!trimmed) return { ok: false, error: "Enter a category name" };
    if (trimmed.length > 80) return { ok: false, error: "Category name is too long" };
    const builtins = builtinCategoriesForKind(bucket);
    const existing = normalizeCustomCategories(customCategories)[bucket];
    if (bucket === "zakat") builtins.push(...ZAKAT_CATEGORIES);
    const lower = trimmed.toLowerCase();
    if (builtins.some((c) => c.label.toLowerCase() === lower || c.id === lower)) {
      return { ok: false, error: "That category already exists" };
    }
    if (existing.some((c) => c.label.toLowerCase() === lower)) {
      return { ok: false, error: "That category already exists" };
    }
    let id = `custom-${slugifyCategoryId(trimmed)}`;
    const used2 = /* @__PURE__ */ new Set([
      ...builtins.map((c) => c.id),
      ...existing.map((c) => c.id)
    ]);
    if (used2.has(id)) {
      let n = 2;
      while (used2.has(`${id}-${n}`)) n += 1;
      id = `${id}-${n}`;
    }
    const cat = normalizeCustomCategory(
      { id, label: trimmed },
      existing.length
    );
    return { ok: true, error: null, bucket, category: cat };
  }
  var EVERYDAY = [
    [/\bgrocer(y|ies)\b|supermarket|vegetables/, "groceries"],
    [/\brent\b/, "rent"],
    [/electric|power bill/, "electricity"],
    [/water bill/, "water"],
    [/internet|broadband/, "internet"],
    [/phone bill|recharge/, "phone"],
    [/petrol|diesel|\bfuel\b|gas station/, "fuel"],
    [/\btaxi\b|\bcab\b/, "taxi"],
    [/\bmetro\b|\bbus\b|\btrain\b/, "transit"],
    [/\bparking\b/, "parking"],
    [/haircut|\bbarber\b|\bsalon\b/, "haircut"],
    [/\bcinema\b|\bmovies?\b/, "cinema"],
    [/\bclothes\b|\bclothing\b/, "clothes"]
  ];
  function guessCategory(label = "") {
    const t = label.toLowerCase();
    if (/zaka+[th]/.test(t)) return "zakat";
    if (/fitrah|fitra|fithra/.test(t)) return "fitrah";
    if (/mosque|masjid|maask/.test(t)) return "mosque";
    if (/\bsada?[qk]h?ah?|milap|khurbani|kurbani|eidi/.test(t)) return "sadaqah";
    if (/donation|donate|charity|nonprofit|ngo\b/.test(t)) return "donations";
    if (/flight|visa|vfs|roaming|passport|blr|sjc|umra|airtel roaming/.test(t))
      return "travel";
    if (/insurance|health|pureit|hospital|medical/.test(t)) return "health";
    if (/gold|tanishq|jewellery|jewelry/.test(t)) return "gold";
    if (/itr|income\s*tax\s*return|tax\s*filing|returns?\s*filing/.test(t))
      return "itr-filing";
    if (/credit\s*card\s*(annual|yearly)\s*fee|annual\s*(membership|fee)|amex\s*annual|card\s*renewal/.test(t))
      return "cc-annual-fees";
    if (/bank\s*fee|service\s*charge|atm\s*fee|wire\s*fee|neft|imps\s*charge|account\s*fee/.test(t))
      return "bank-fees";
    if (/subscription|netflix|spotify|prime|icloud|youtube\s*premium|disney|hotstar|chatgpt|openai|xai|cursor\s*pro/.test(t))
      return "subscriptions";
    if (/restaurant|dining|cafe|coffee|swiggy|zomato|doordash|uber\s*eats|meal/.test(t))
      return "restaurants";
    if (/amazon|myntra|shopping|lenskart|hobtop|refrigerator|panasonic/.test(t))
      return "shopping";
    if (/fixed|wifi|wi-fi|zerodha|credit card|hdfc|xfinity|costco|robinhood|instacart|uber|amex|rental|mobile/.test(t))
      return "fixed";
    if (/parents|family|baby|mom\b|dad\b|mother|father|grand(ma|pa|mother|father)/.test(t))
      return "family";
    if (/ac service|stabilizer|home|innercircle|sib|stb/.test(t)) return "home";
    if (/ai program|webinar|education/.test(t)) return "education";
    if (/refund|settlement|fnf|income/.test(t)) return "income";
    return EVERYDAY.find(([words2]) => words2.test(t))?.[1] || "other";
  }
  function guessInvestCategory(label = "") {
    const t = label.toLowerCase();
    if (/roth/.test(t)) return "roth-ira";
    if (/401\s*\(?\s*k\)?|401k/.test(t)) return "401k";
    if (/\bira\b/.test(t)) return "ira";
    if (/\bhsa\b/.test(t)) return "hsa";
    if (/\b529\b|college sav/.test(t)) return "529-plan";
    if (/sanchay|hdfc\s*life/.test(t)) return "hdfc-sanchay-plus";
    if (/critical\s*illness|ci\s*insurance/.test(t)) return "critical-illness";
    if (/term\s*(life|insurance|plan)|life\s*term/.test(t)) return "term-insurance";
    if (/health\s*insurance|mediclaim|medical\s*insurance/.test(t)) return "health-insurance";
    if (/bitcoin|btc|eth|crypto|solana|coinbase/.test(t)) return "crypto";
    if (/etf|voo|qqq|spy|index fund/.test(t)) return "etf";
    if (/mutual|sip|elss|nifty|sensex/.test(t)) return "mutual-funds";
    if (/\bbonds?\b|debt\s*fund|gilt/.test(t)) return "bonds";
    if (/\bnps\b|national\s*pension/.test(t)) return "nps";
    if (/\bppf\b|public\s*provident/.test(t)) return "ppf";
    if (/\bepf\b|\bpf\b|provident\s*fund/.test(t)) return "pf";
    if (/silver/.test(t)) return "silver";
    if (/gold|sgb|tanishq/.test(t)) return "gold";
    if (/stock|share|equity|broker|zerodha|robinhood|fidelity/.test(t)) return "stocks";
    return "other";
  }
  function guessIncomeCategory(label = "") {
    const t = label.toLowerCase();
    if (/salary|paycheck|payroll|wages|ctc/.test(t)) return "salary";
    if (/cash\s*back|cashback|amex|reward\s*point/.test(t)) return "cashback";
    if (/gift|eidi|present/.test(t)) return "gifts";
    if (/bonus|incentive|rsu\s*vest|joining\s*bonus/.test(t)) return "bonus";
    if (/crypto|bitcoin|btc|eth|coinbase/.test(t)) return "crypto-profit";
    if (/dividend/.test(t)) return "dividends";
    if (/\binterest\b/.test(t)) return "interest";
    if (/income\s*tax|tax\s*refund|itr\s*refund|tax\s*return/.test(t)) return "tax-refund";
    if (/medical\s*claim|insurance\s*claim|hospital\s*claim|claim\s*refund/.test(t))
      return "medical-claim";
    if (/stock|equity|capital\s*gain|share\s*profit|trading\s*profit/.test(t))
      return "stocks-profit";
    if (/refund|settlement|fnf|reimbursement/.test(t)) return "refund";
    return "income";
  }
  function guessCategoryForKind(label = "", kind = "expense") {
    if (isInvestKind(kind)) return guessInvestCategory(label);
    if (isIncomeKind(kind)) return guessIncomeCategory(label);
    const guessed = guessCategory(label);
    return guessed === "income" ? "other" : guessed;
  }

  // src/pageColors.js
  var GREEN = "#145C5F";
  var COLOR_PAGES = {
    overview: { name: "Overview", top: "overviewColor", rest: "overviewBody", usual: GREEN },
    budget: { name: "Budget", top: "budgetColor", rest: "budgetBody", usual: "#8A5A12" },
    wallets: { name: "Wallets", top: "walletsColor", rest: "walletsBody", usual: "#2C5C78" },
    family: { name: "Family", top: "familyColor", rest: "familyBody", usual: GREEN },
    zakat: { name: "Zakat", top: "zakatColor", rest: "zakatBody", usual: "#232B58" }
  };
  var PAGES = Object.values(COLOR_PAGES);
  var COLOR_KEYS = PAGES.flatMap((p) => [p.top, p.rest]);
  var isHex = (value) => typeof value === "string" && /^#[0-9a-f]{6}$/i.test(value);
  var usualColors = () => Object.fromEntries(PAGES.flatMap((p) => [[p.top, p.usual], [p.rest, ""]]));
  var allColors = (settings) => Object.fromEntries(Object.entries(usualColors()).map(([key3, usual]) => [key3, isHex(settings?.[key3]) ? settings[key3] : usual]));
  function pageColors(settings, page) {
    const all = allColors(settings);
    const { top: top2, rest } = COLOR_PAGES[page];
    return { top: all[top2], rest: all[rest] || all[top2] };
  }
  var parts = (hex) => [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16));
  var hexOf = (rgb) => `#${rgb.map((x) => Math.round(x).toString(16).padStart(2, "0")).join("")}`.toUpperCase();
  var light = (hex) => {
    const [r, g, b] = parts(hex).map((x) => x / 255 <= 0.04045 ? x / 255 / 12.92 : ((x / 255 + 0.055) / 1.055) ** 2.4);
    return 0.2126 * r + 0.7152 * g + 0.0722 * b;
  };
  function contrast(a, b) {
    const [x, y] = [light(a), light(b)];
    return (Math.max(x, y) + 0.05) / (Math.min(x, y) + 0.05);
  }
  var mix = (base, color, share3) => {
    const [a, b] = [parts(base), parts(color)];
    return hexOf(a.map((x, i) => x + (b[i] - x) * share3));
  };
  function darken(color, beside) {
    let now = color.toUpperCase();
    while (contrast(beside, now) < 4.5) now = hexOf(parts(now).map((x) => x * 0.94));
    return now;
  }
  var fillColor = (color) => darken(color, "#FFFFFF");
  function lighter(color, by2) {
    const [r, g, b] = parts(color).map((x) => x / 255);
    const [most, least] = [Math.max(r, g, b), Math.min(r, g, b)];
    const [l, spread] = [(most + least) / 2, most - least];
    const s = spread ? spread / (1 - Math.abs(2 * l - 1)) : 0;
    const hue = !spread ? 0 : most === r ? ((g - b) / spread + 6) % 6 : most === g ? (b - r) / spread + 2 : (r - g) / spread + 4;
    const to = Math.min(1, l + by2);
    const a = s * Math.min(to, 1 - to);
    return hexOf([0, 8, 4].map((n) => {
      const k = (n + hue * 2) % 12;
      return 255 * (to - a * Math.max(-1, Math.min(k - 3, 9 - k, 1)));
    }));
  }
  function lighten(color, ready) {
    let now = color;
    for (let by2 = 0.02; !ready(now) && by2 <= 1; by2 += 0.02) now = lighter(color, by2);
    return now;
  }
  var INK = { light: "#12252A", dark: "#EEF6F4" };
  var CORAL = "#E07A4A";
  var MONEY2 = { light: ["#176B4F", "#B3261E"], dark: ["#7DCEA0", "#FF8F80"] };
  function dayColor(card2, color, figures) {
    let share3 = 0.2;
    while (share3 > 0.02 && figures.some((x) => contrast(mix(card2, color, share3), x) < 4.5)) share3 -= 0.01;
    return mix(card2, color, share3);
  }
  function edge(card2, color) {
    let share3 = 0.62;
    while (share3 < 1 && contrast(mix(card2, color, share3), card2) < 3) share3 += 0.02;
    return mix(card2, color, Math.min(1, share3));
  }
  function shadesOf(rest, dark = false) {
    const fill = fillColor(rest);
    if (!dark) {
      const on = (share4) => mix("#FFFFFF", rest, share4);
      const [paper2, deep] = [on(0.09), on(0.2)];
      const words2 = darken(darken(fill, deep), mix("#FFFFFF", INK.light, 0.12));
      return {
        paper: paper2,
        "paper-deep": deep,
        surface: on(0.05),
        card: "#FFFFFF",
        day: dayColor("#FFFFFF", rest, MONEY2.light),
        line: mix("#FFFFFF", fill, 0.2),
        "line-strong": mix("#FFFFFF", fill, 0.4),
        "field-line": edge("#FFFFFF", fill),
        brand: fill,
        "brand-2": fill,
        "brand-text": words2,
        accent: words2,
        "accent-soft": deep,
        "on-brand": "#FFFFFF",
        muted: darken("#50666C", deep),
        soft: darken("#50656B", deep)
      };
    }
    let share3 = 0.32;
    while (contrast(mix("#12181C", fill, share3), CORAL) < 4.5) share3 -= 0.02;
    const card2 = mix("#12181C", fill, share3);
    const paper = mix("#06090B", fill, 0.16);
    const chosen = mix(card2, INK.dark, 0.12);
    const accent = lighten(fill, (x) => contrast(x, chosen) >= 4.5 && contrast(x, mix(card2, x, 0.2)) >= 4.5);
    let brand = fill;
    for (let by2 = 0.02; contrast(brand, card2) < 2.2 && contrast(lighter(fill, by2), "#FFFFFF") >= 4.5; by2 += 0.02) brand = lighter(fill, by2);
    return {
      paper,
      "paper-deep": mix("#06090B", fill, 0.28),
      surface: mix("#0A0F12", fill, 0.26),
      card: card2,
      day: dayColor(card2, accent, MONEY2.dark),
      line: mix(card2, accent, 0.25),
      "line-strong": mix(card2, accent, 0.42),
      "field-line": edge(card2, accent),
      brand,
      "brand-2": brand,
      "brand-text": accent,
      accent,
      "accent-soft": mix(card2, accent, 0.14),
      "on-brand": "#FFFFFF",
      muted: lighten("#A9BEC3", (x) => contrast(x, card2) >= 4.5),
      soft: lighten("#A6BABF", (x) => contrast(x, card2) >= 4.5)
    };
  }
  var shown = null;
  function paint() {
    const root = document.documentElement;
    const dark = root.getAttribute("data-theme") === "dark";
    const key3 = shown ? `${shown} ${dark}` : "";
    if ((root.dataset.pageColours ?? "") === key3) return;
    for (const [name, value] of Object.entries(shadesOf(shown ?? GREEN, dark))) {
      if (shown) root.style.setProperty(`--pc-${name}`, value);
      else root.style.removeProperty(`--pc-${name}`);
    }
    if (shown) root.dataset.pageColours = key3;
    else delete root.dataset.pageColours;
  }
  if (typeof window !== "undefined") window.addEventListener("fl-theme", paint);

  // src/daily/day.js
  var two = (n) => String(n).padStart(2, "0");
  var makeDay = (year, month, day) => `${String(year).padStart(4, "0")}-${two(month)}-${two(day)}`;
  var partsOf = (day) => day.split("-").map(Number);
  var today = (now = /* @__PURE__ */ new Date()) => makeDay(now.getFullYear(), now.getMonth() + 1, now.getDate());
  var monthLength = (year, month) => new Date(Date.UTC(year, month, 0)).getUTCDate();
  var dateOf = (day) => /* @__PURE__ */ new Date(`${day}T00:00:00Z`);
  var weekday = (day) => dateOf(day).getUTCDay() + 1;
  var addDays = (day, count) => new Date(dateOf(day).getTime() + count * 864e5).toISOString().slice(0, 10);
  var daysBetween = (from, to) => Math.round((dateOf(to) - dateOf(from)) / 864e5);
  function addMonths(day, months, wanted) {
    const [year, month, date] = partsOf(day);
    const count = year * 12 + month - 1 + months;
    const [y, m] = [Math.floor(count / 12), count % 12 + 1];
    return makeDay(y, m, Math.min(wanted ?? date, monthLength(y, m)));
  }
  var periodLength = (period) => daysBetween(period.start, period.end) + 1;
  var inPeriod = (period, day) => day >= period.start && day <= period.end;
  function monthHolding(day, startDay) {
    const [year, month] = partsOf(day);
    const first = makeDay(year, month, Math.min(startDay, monthLength(year, month)));
    const start = day >= first ? first : addMonths(first, -1, startDay);
    return { start, end: addDays(addMonths(start, 1, startDay), -1) };
  }
  var WEEKS = { week: 1, week2: 2, week3: 3, week4: 4 };
  var MONTHS = { month: 1, month2: 2, month3: 3, month4: 4, halfYear: 6, year: 12 };
  var works = (day) => weekday(day) >= 2 && weekday(day) <= 6;
  var monthEnd = (day) => {
    const [y, m] = partsOf(day);
    return makeDay(y, m, monthLength(y, m));
  };
  function nextTime(repeats, day, start) {
    if (WEEKS[repeats]) return addDays(day, WEEKS[repeats] * 7);
    if (MONTHS[repeats]) return addMonths(day, MONTHS[repeats], partsOf(start)[2]);
    if (repeats === "workday") {
      let next = addDays(day, 1);
      while (!works(next)) next = addDays(next, 1);
      return next;
    }
    if (repeats === "monthStart") return addMonths(`${day.slice(0, 7)}-01`, 1);
    if (repeats === "monthEnd") return day < monthEnd(day) ? monthEnd(day) : addMonths(day, 1, 31);
    return addDays(day, 1);
  }

  // src/daily/book.js
  var KINDS2 = { spending: "Spending", cash: "Cash", savings: "Savings", investing: "Investments", retirement: "Retirement", children: "Children", debt: "Debt", other: "Other" };
  var PUT_ASIDE = ["savings", "investing", "retirement", "children"];
  var HOLDS_CASH = ["investing", "retirement", "children"];
  function cashSplit(wallet, balance) {
    if (!HOLDS_CASH.includes(wallet.kind) || !(wallet.cash >= 0)) return null;
    const cash = Math.min(wallet.cash, Math.max(0, balance));
    return { cash, inside: Math.max(0, balance - cash) };
  }
  var TYPES = { expense: "Expense", income: "Income", transfer: "Transfer" };
  var INSIGHTS = { daily: "Daily budget", breakdown: "Budget breakdown", projection: "Projection" };
  var GREY = "#6B7FA8";
  var OLD_GREYS = /* @__PURE__ */ new Set(["#7A868C", "#5B6B6C", "#8A959B", "#8A949A", "#808080"]);
  var lively = (color) => !color || OLD_GREYS.has(color.toUpperCase()) ? GREY : color;
  var INVESTING = new Map(INVEST_CATEGORIES.map((c) => [c.id, c.label]));
  var GUESSES = [
    ["roth-ira", /\broth\b/],
    ["529-plan", /\b529\b|college sav/],
    ["401k", /\b401\s?\(?k/],
    ["ira", /\bira\b/],
    ["hsa", /\bhsa\b/],
    ["crypto", /crypto|bitcoin|\bbtc\b/],
    ["gold", /\bgold\b/],
    ["silver", /\bsilver\b/],
    ["ppf", /\bppf\b/],
    ["pf", /\be?pf\b/],
    ["nps", /\bnps\b/],
    ["mutual-funds", /mutual|\bmf\b|\bsip\b/],
    ["etf", /\betfs?\b/],
    ["bonds", /\bbonds?\b/],
    ["stocks", /stock|share|broker|robinhood|etrade|zerodha|\b[ib]a\b/]
  ];
  var investingGuess = (name) => GUESSES.find(([, words2]) => words2.test(String(name).toLowerCase()))?.[0] ?? "other";
  var whole = (value) => Math.sign(value) * Math.round(Math.abs(value));
  var cents = (value) => whole(value * 100) / 100 || 0;
  var coins = (money, value) => whole(value * 10 ** digitsOf(money)) / 10 ** digitsOf(money) || 0;
  var LAKHS = /* @__PURE__ */ new Set(["INR", "PKR", "BDT", "NPR"]);
  var formats = /* @__PURE__ */ new Map();
  function format(money, digits) {
    const key3 = `${LAKHS.has(money)}${digits}`;
    if (!formats.has(key3)) formats.set(key3, new Intl.NumberFormat(LAKHS.has(money) ? "en-IN" : "en-US", { minimumFractionDigits: digits, maximumFractionDigits: digits }));
    return formats.get(key3);
  }
  var symbolOf = (money) => MONEY.get(money)?.symbol ?? `${money} `;
  function moneyText(money, amount3, decimals = true) {
    const digits = decimals ? digitsOf(money) : 0;
    const shown2 = digits ? coins(money, amount3) : whole(amount3);
    return (shown2 < 0 ? "-" : "") + symbolOf(money) + format(money, digits).format(Math.abs(shown2));
  }
  function shortMoney(money, amount3) {
    const size = Math.abs(amount3);
    const sign = (amount3 < 0 ? "-" : "") + symbolOf(money);
    const cut2 = (value, unit) => sign + value.toFixed(value < 9.95 ? 1 : 0).replace(/\.0$/, "") + unit;
    if (LAKHS.has(money)) {
      if (size >= 9995e3) return cut2(size / 1e7, "Cr");
      if (size >= 99950) return cut2(size / 1e5, "L");
    } else if (size >= 999500) return cut2(size / 1e6, "M");
    return size >= 999.5 ? cut2(size / 1e3, "K") : sign + size.toFixed(0);
  }
  var GROWN = /\b(?:interest|dividends?|profits?|capital gains?|investments?|investing)\b/i;
  var isGrowth = (name) => GROWN.test(name ?? "");
  function shareText(share3) {
    const tenths = whole(Math.abs(share3) * 1e3);
    return tenths ? `${new Intl.NumberFormat("en-US", { maximumFractionDigits: 1 }).format(tenths / 10)}%` : share3 ? "under 0.1%" : "0%";
  }
  var gainWord = (gain) => gain > 0 ? "Gain" : gain < 0 ? "Loss" : "No change";
  var knownText = ({ known, count }) => known < count ? `${known} of ${count} wallets ${known === 1 ? "has" : "have"} what you put in` : "";
  function putInBy(book, entry2, id, arrived) {
    let sum3 = 0;
    if (entry2.type === "transfer") {
      if (entry2.to === id) sum3 += arrived(entry2);
      if (entry2.wallet === id) sum3 -= entry2.amount;
    } else if (entry2.type === "income" && entry2.wallet === id && !isGrowth(categoryOf(book, entry2.category)?.name)) sum3 = entry2.amount;
    return sum3;
  }
  var by = (id) => (item) => item.id === id;
  var walletOf = (book, id) => book.wallets.find(by(id));
  var categoryOf = (book, id) => book.categories.find(by(id));
  var groupOf = (book, categoryId) => {
    const category = categoryOf(book, categoryId);
    return category && book.groups.find(by(category.group));
  };
  var titleOf = (book, entry2) => entry2.note || categoryOf(book, entry2.category)?.name || TYPES[entry2.type];
  var openWallets = (book) => book.wallets.filter((w) => !w.archived);
  var openCategories = (book) => book.categories.filter((c) => !c.removed);
  var countryOf = (wallet) => wallet.country ?? homeOf(wallet.currency);
  function countriesOf(book) {
    const all = /* @__PURE__ */ new Set([...book.settings.countries ?? [], ...book.wallets.map(countryOf)]);
    return all.size ? [...all] : [homeOf(book.settings.currency)];
  }
  var plainCountry = (book) => countriesOf(book).find((c) => currencyOf(c) === book.settings.currency) ?? countriesOf(book)[0];
  var sectionCountry = (book, section) => section.country ?? plainCountry(book);
  var rateFor2 = (rates, money) => {
    if (money === "USD") return 1;
    const given = typeof rates === "number" ? money === "INR" ? rates : 0 : rates?.[money];
    return given > 0 ? given : money === "INR" && typeof rates === "number" ? 1 : MONEY.get(money)?.about ?? 1;
  };
  var exchange = (rates, amount3, from, to) => from === to ? amount3 : amount3 / rateFor2(rates, from) * rateFor2(rates, to);
  var homeLines = (book, section, rates) => section.country ? section.lines : section.lines.map((x) => ({ ...x, amount: exchange(rates, x.amount, book.settings.currency, currencyOf(sectionCountry(book, section))) }));
  function inside(book, country, rates) {
    const single = (s) => ({ ...s, lines: s.lines.map((x) => ({ ...x, amount: exchange(rates, x.amount, currencyOf(s.country), book.settings.currency) })) });
    if (!country) return book.budget.sections.some((s) => s.country) ? { ...book, budget: { ...book.budget, sections: book.budget.sections.map((s) => s.country ? single(s) : s) } } : book;
    const wallets = book.wallets.filter((w) => countryOf(w) === country);
    const ids = new Set(wallets.map((w) => w.id));
    const here = (x) => ids.has(x.wallet) || x.type === "transfer" && ids.has(x.to);
    return {
      ...book,
      wallets,
      entries: book.entries.filter(here),
      bills: book.bills.filter(here),
      budget: { ...book.budget, sections: book.budget.sections.filter((s) => sectionCountry(book, s) === country).map((s) => ({ ...s, lines: homeLines(book, s, rates) })) },
      settings: { ...book.settings, currency: currencyOf(country) }
    };
  }
  var SAVED = "saved";
  var TRANSFER = "transfer";
  function usualWallet(book, country = "") {
    const open = openWallets(book).filter((w) => !country || countryOf(w) === country);
    return open.find(by(book.settings.wallet)) || open.find((w) => w.kind === "spending") || open[0];
  }
  function usualCategory(book, type) {
    if (type === "transfer") return TRANSFER;
    const wanted = book.settings[type === "expense" ? "expenseCategory" : type === "income" ? "incomeCategory" : "transferCategory"];
    const open = openCategories(book);
    return (open.find(by(wanted)) || open.find((c) => c.group === categoryOf(book, wanted)?.group) || open[0])?.id ?? wanted;
  }
  var NOTE_MOST = 200;
  function billEntry(bill, day) {
    const { repeats: _r, start: _s, next: _n, ...entry2 } = bill;
    return { ...entry2, id: `${bill.id}-${day}`, date: day, bill: bill.id };
  }
  var countsBy = (entry2, today2) => entry2.date <= today2 || entry2.now === true;
  var plus = (map, key3, amount3) => map.set(key3, (map.get(key3) || 0) + amount3);
  var total = (list, of) => list.reduce((sum3, x) => sum3 + of(x), 0);
  var bigger = (a, b) => b.amount - a.amount || (a.name < b.name ? -1 : a.name > b.name ? 1 : 0);
  function dailySums(whole2, rates, today2, chosen = "") {
    const countries = countriesOf(whole2);
    const country = countries.length > 1 && countries.includes(chosen) ? chosen : "";
    const mixed = countries.length > 1 && !country;
    const book = inside(whole2, country, rates);
    const rate = rateFor2(rates, "INR");
    const first = (list) => new Map([...list].reverse().map((x) => [x.id, x]));
    const [wallets, categories, groups] = [whole2.wallets, book.categories, book.groups].map(first);
    const here = new Set(book.wallets.map((w) => w.id));
    const currency = book.settings.currency;
    const moneyOf2 = (id) => wallets.get(id)?.currency ?? currency;
    const convert = (amount3, from, to) => exchange(rates, amount3, from, to);
    const now = today2.slice(0, 7);
    const ratesOn2 = (date) => {
      const month = typeof date === "string" && date.slice(0, 7) < now ? rates?.months?.[date.slice(0, 7)] : null;
      return month && typeof rates === "object" ? { ...rates, ...month } : rates;
    };
    const yearsOn = (date) => {
      const own = typeof date === "string" && typeof rates === "object" ? rates?.years?.[date.slice(0, 4)] : null;
      return own ? { ...ratesOn2(date), ...own } : ratesOn2(date);
    };
    const convertOn = (date, amount3, from, to) => exchange(yearsOn(date), amount3, from, to);
    const arrived = (entry2) => entry2.toAmount ?? exchange(ratesOn2(entry2.date), entry2.amount, moneyOf2(entry2.wallet), moneyOf2(entry2.to));
    const cameIn = (entry2) => Boolean(country) && entry2.type === "transfer" && !here.has(entry2.wallet);
    const worth = (entry2) => cameIn(entry2) ? convertOn(entry2.date, arrived(entry2), moneyOf2(entry2.to), currency) : convertOn(entry2.date, entry2.amount, moneyOf2(entry2.wallet), currency);
    const kindOf = (id) => country && !here.has(id) ? void 0 : wallets.get(id)?.kind;
    const isKind = (id, kind) => kind === "savings" ? PUT_ASIDE.includes(kindOf(id)) : kindOf(id) === kind;
    const moved = (entry2, kind) => {
      if (entry2.type !== "transfer") return 0;
      const into = isKind(entry2.to, kind);
      return into === isKind(entry2.wallet, kind) ? 0 : into ? worth(entry2) : -worth(entry2);
    };
    const saved = (entry2) => moved(entry2, "savings");
    const balances = () => {
      const all = new Map([...wallets].map(([id, w]) => [id, w.opening]));
      const add = (id, amount3) => all.has(id) && all.set(id, all.get(id) + amount3);
      for (const entry2 of book.entries) {
        if (!countsBy(entry2, today2)) continue;
        add(entry2.wallet, entry2.type === "income" ? entry2.amount : -entry2.amount);
        if (entry2.type === "transfer" && entry2.to) add(entry2.to, arrived(entry2));
      }
      return all;
    };
    const investing = (list = book.wallets) => {
      const all = balances();
      const own = list.filter((w) => HOLDS_CASH.includes(w.kind));
      const put2 = new Map(own.filter((w) => w.start != null).map((w) => [w.id, w.start]));
      if (put2.size) for (const entry2 of book.entries) {
        if (countsBy(entry2, today2)) {
          for (const id of /* @__PURE__ */ new Set([entry2.wallet, entry2.to])) if (put2.has(id)) put2.set(id, put2.get(id) + putInBy(book, entry2, id, arrived));
        }
      }
      const figures = (money, worth2, putIn, split2, waiting = split2?.cash ?? 0) => {
        const gain = putIn === null ? null : coins(money, coins(money, worth2) - coins(money, putIn));
        const spent = gain === null ? 0 : coins(money, coins(money, putIn) - coins(money, waiting));
        const part2 = split2 ? coins(money, worth2 - waiting) > 0 ? spent : 0 : spent;
        return { putIn: putIn === null ? null : coins(money, putIn), gain, percent: part2 > 0 ? gain / part2 : null, cost: split2 && part2 > 0 ? part2 : null, cash: split2 ? coins(money, split2.cash) : null, inside: split2 ? coins(money, split2.inside) : null };
      };
      const each = new Map(own.map((w) => {
        const worth2 = coins(w.currency, all.get(w.id) || 0);
        const split2 = cashSplit(w, worth2);
        return [w.id, { worth: worth2, stake: coins(w.currency, worth2 - (split2?.cash ?? 0)), ...figures(w.currency, worth2, put2.get(w.id) ?? null, split2), updated: w.valuedOn ?? null }];
      }));
      const sum3 = (some2, key3) => total(some2, (w) => convert(each.get(w.id)[key3] ?? 0, w.currency, currency));
      const [said2, split] = [own.filter((w) => put2.has(w.id)), own.filter((w) => each.get(w.id).cash !== null)];
      return {
        each,
        count: own.length,
        known: said2.length,
        cashKnown: split.length,
        worth: coins(currency, sum3(own, "worth")),
        stake: coins(currency, sum3(own, "stake")),
        ...figures(currency, sum3(said2, "worth"), said2.length ? sum3(said2, "putIn") : null, split.length ? { cash: sum3(split, "cash"), inside: sum3(split, "inside") } : null, sum3(said2, "cash"))
      };
    };
    const netWorth = (kind, everything = false) => {
      const all = balances();
      const counts2 = (w) => w.inNetWorth || everything && w.kind !== "other";
      return total(book.wallets.filter((w) => counts2(w) && (!kind || w.kind === kind)), (w) => convert(all.get(w.id) || 0, w.currency, currency));
    };
    const kindTotal = (kind) => {
      const all = balances();
      const of = (list2) => total(list2, (w) => convert(all.get(w.id) || 0, w.currency, currency));
      const list = book.wallets.filter((w) => w.kind === kind);
      const waits = (some2) => total(some2, (w) => convert(cashSplit(w, all.get(w.id) || 0)?.cash ?? 0, w.currency, currency));
      const ready = ["cash", "investing"].includes(kind) ? book.wallets.filter((w) => w.kind === "investing") : [];
      const [moved2, movedOut] = [ready, ready.filter((w) => !w.inNetWorth)].map((some2) => (kind === "cash" ? 1 : -1) * waits(some2));
      return { all: of(list) + moved2, outside: of(list.filter((w) => !w.inNetWorth)) + movedOut, waiting: Math.abs(moved2) };
    };
    const hasCounted = (entry2) => countsBy(entry2, today2);
    const entriesIn = (period) => book.entries.filter((e) => inPeriod(period, e.date));
    const totals = (entries) => {
      const sum3 = { income: 0, expenses: 0 };
      for (const entry2 of entries.filter(hasCounted)) {
        if (entry2.type === "income") sum3.income += worth(entry2);
        if (entry2.type === "expense") sum3.expenses += worth(entry2);
      }
      return { ...sum3, left: sum3.income - sum3.expenses };
    };
    const slices = (entries, flow) => {
      if (flow === "savings") return [];
      const sums = /* @__PURE__ */ new Map();
      for (const entry2 of entries) if (entry2.type === flow && hasCounted(entry2)) plus(sums, entry2.category, worth(entry2));
      const byGroup = /* @__PURE__ */ new Map();
      for (const [id, amount3] of sums) {
        const category = categories.get(id);
        const key3 = category?.group ?? "";
        if (!byGroup.has(key3)) byGroup.set(key3, []);
        byGroup.get(key3).push({ id, name: category?.name ?? "Other", icon: category?.icon ?? "tag.fill", color: lively(groups.get(key3)?.color), amount: amount3, parts: [] });
      }
      return [...byGroup].map(([id, items]) => {
        const parts2 = items.sort(bigger);
        return { id, name: groups.get(id)?.name ?? "Other", icon: parts2[0].icon, color: parts2[0].color, amount: total(parts2, (p) => p.amount), parts: parts2 };
      }).filter((x) => x.amount > 4e-3).sort(bigger);
    };
    const running = (period) => {
      const days = new Array(periodLength(period)).fill(0);
      for (const entry2 of entriesIn(period)) if (entry2.type === "expense" && hasCounted(entry2)) days[daysBetween(period.start, entry2.date > today2 && today2 >= period.start ? today2 : entry2.date)] += worth(entry2);
      let sum3 = 0;
      return days.map((amount3) => sum3 += amount3);
    };
    const usual = (period, earlier) => {
      const start = book.entries.reduce((least, e) => !least || e.date < least ? e.date : least, "");
      const all = start ? earlier.filter((p) => p.start >= start || inPeriod(p, start)).map(running) : [];
      if (!all.length) return [];
      return Array.from({ length: periodLength(period) }, (_, day) => total(all, (one) => one[Math.min(day, one.length - 1)]) / all.length);
    };
    const upcoming = (days) => {
      const end = addDays(today2, days);
      const list = book.entries.filter((e) => !countsBy(e, today2) && e.date <= end).map((entry2) => ({ entry: entry2, bill: null }));
      for (const bill of book.bills) {
        for (let day = bill.next; day <= end; day = nextTime(bill.repeats, day, bill.start)) if (day > today2) list.push({ entry: billEntry(bill, day), bill });
      }
      const key3 = (x) => `${x.entry.date} ${x.entry.id}`;
      return list.sort((a, b) => key3(a) < key3(b) ? -1 : 1);
    };
    const counts = (entry2, flow) => flow === "savings" ? entry2.type === "income" ? worth(entry2) : entry2.type === "expense" ? -worth(entry2) : 0 : entry2.type === flow ? worth(entry2) : 0;
    const place = (entry2, flow) => flow === "savings" ? SAVED : entry2.category;
    const year = (wanted, flow, only2) => {
      const sum3 = { months: new Array(12).fill(0), before: new Array(12).fill(0), beforeByNow: 0, count: 0 };
      const [thisYear, month, day] = partsOf(today2);
      const cut2 = wanted === thisYear ? makeDay(wanted - 1, month, Math.min(day, monthLength(wanted - 1, month))) : makeDay(wanted - 1, 12, 31);
      for (const entry2 of book.entries) {
        const [y, m] = partsOf(entry2.date);
        if (!countsBy(entry2, today2) || y !== wanted && y !== wanted - 1) continue;
        const amount3 = counts(entry2, flow);
        if (amount3 === 0 || only2 != null && place(entry2, flow) !== only2) continue;
        if (y === wanted) {
          sum3.months[m - 1] += amount3;
          sum3.count += 1;
        } else {
          sum3.before[m - 1] += amount3;
          if (entry2.date <= cut2) sum3.beforeByNow += amount3;
        }
      }
      const add = (list) => total(list, (x) => x);
      return { ...sum3, total: add(sum3.months), totalBefore: add(sum3.before) };
    };
    const years = [.../* @__PURE__ */ new Set([partsOf(today2)[0], ...book.entries.filter((e) => countsBy(e, today2)).map((e) => partsOf(e.date)[0])])].sort((a, b) => b - a);
    const movedInto = (code2, wantedYear, month) => {
      const sums = /* @__PURE__ */ new Map();
      const home = currencyOf(code2);
      const here2 = (id) => {
        const w = wallets.get(id);
        return w && countryOf(w) === code2 ? w : null;
      };
      for (const entry2 of whole2.entries) {
        const [y, m] = partsOf(entry2.date);
        if (entry2.type !== "transfer" || !countsBy(entry2, today2) || y !== wantedYear || month && m !== month) continue;
        const [from, to] = [here2(entry2.wallet), here2(entry2.to)];
        if (to) plus(sums, to.id, convertOn(entry2.date, arrived(entry2), to.currency, home));
        if (from) plus(sums, from.id, -convertOn(entry2.date, entry2.amount, from.currency, home));
      }
      return new Map([...sums].map(([id, amount3]) => [id, coins(home, amount3)]));
    };
    let dated = null;
    const datedIn = (wantedYear, month) => {
      if (!dated) {
        dated = /* @__PURE__ */ new Map();
        for (const entry2 of whole2.entries) {
          if (!countsBy(entry2, today2)) continue;
          const [y, m] = partsOf(entry2.date);
          for (const key3 of [`${y}`, `${y}-${m}`]) (dated.get(key3) ?? dated.set(key3, []).get(key3)).push(entry2);
        }
      }
      return dated.get(month ? `${wantedYear}-${month}` : `${wantedYear}`) ?? [];
    };
    const investKind2 = (w) => w ? w.invest ?? (GROWS.includes(w.kind) ? investingGuess(w.name) : void 0) : void 0;
    const cashRise = (w, year2) => {
      const on = (y) => w.yearCash?.find((x) => x.year === y)?.cash ?? null;
      const [began, ended] = [on(year2), year2 === Number(now.slice(0, 4)) ? cashSplit(w, balances().get(w.id) || 0)?.cash ?? null : on(year2 + 1)];
      if (began === null || ended === null) return null;
      const income = datedIn(year2).reduce((sum3, e) => e.type === "income" && e.wallet === w.id ? sum3 + e.amount : sum3, 0);
      const rise = ended - began;
      return rise - Math.min(income, Math.max(0, rise));
    };
    const investMoves = (code2, wantedYear, month, marked = null, countOf = null) => {
      const how = (w) => countOf?.(w) ?? "all";
      const kindOf2 = (w) => {
        const kind = w && marked ? marked.get(w.id) : investKind2(w);
        return kind && ["all", "invested"].includes(how(w)) ? kind : void 0;
      };
      const home = currencyOf(code2);
      const here2 = (id) => {
        const w = wallets.get(id);
        return w && countryOf(w) === code2 ? w : null;
      };
      const [kinds, each, unknown] = [/* @__PURE__ */ new Map(), /* @__PURE__ */ new Map(), /* @__PURE__ */ new Set()];
      const add = (w, kind, amount3) => {
        kinds.set(kind, { amount: (kinds.get(kind)?.amount ?? 0) + amount3 });
        plus(each, w.id, amount3);
      };
      for (const entry2 of datedIn(wantedYear, month)) {
        if (entry2.type !== "transfer") continue;
        const [from, to] = [here2(entry2.wallet), here2(entry2.to)];
        const [out, into] = [kindOf2(from), kindOf2(to)];
        if (out && into && how(from) !== "invested" && how(to) !== "invested") continue;
        if (into) add(to, into, convertOn(entry2.date, arrived(entry2), to.currency, home));
        if (out) add(from, out, -convertOn(entry2.date, entry2.amount, from.currency, home));
      }
      if (countOf && !month) for (const w of whole2.wallets) {
        if (countryOf(w) !== code2 || !kindOf2(w) || how(w) !== "invested") continue;
        const rise = cashRise(w, wantedYear);
        const last = `${wantedYear}-12-31`;
        if (rise === null) unknown.add(w.id);
        else if (rise) add(w, kindOf2(w), -convertOn(last < today2 ? last : today2, rise, w.currency, home));
      }
      return { kinds, wallets: each, unknown };
    };
    const sendLines = (type, code2, wantedYear, month, marked = null, countOf = null) => {
      const sums = /* @__PURE__ */ new Map();
      const home = currencyOf(code2);
      const here2 = (id) => {
        const w = wallets.get(id);
        return w && countryOf(w) === code2 ? w : null;
      };
      if (type === "invest") for (const [kind, { amount: amount3 }] of investMoves(code2, wantedYear, month, marked, countOf).kinds) sums.set(kind, amount3);
      else for (const entry2 of datedIn(wantedYear, month)) {
        if (entry2.type === type && here2(entry2.wallet)) plus(sums, entry2.category, convertOn(entry2.date, entry2.amount, moneyOf2(entry2.wallet), home));
      }
      const groupFor2 = (id) => groups.get(categories.get(id)?.group);
      if (type === "invest") return [...sums].map(([id, amount3]) => ({ category: `invest-${id}`, name: INVESTING.get(id) ?? "Other", group: "", groupName: "Investments", groupColor: "#5B63A8", icon: "chart.line.uptrend.xyaxis", amount: coins(home, amount3) })).filter((x) => x.amount > 0).sort((a, b) => bigger(a, b) || (a.category < b.category ? -1 : 1));
      return [...sums].map(([id, amount3]) => ({ category: id, name: categories.get(id)?.name ?? "Other", group: categories.get(id)?.group ?? "", groupName: groupFor2(id)?.name ?? "", groupColor: groupFor2(id)?.color ?? "", icon: categories.get(id)?.icon ?? "", amount: coins(home, amount3) })).filter((x) => x.amount > 0).sort((a, b) => bigger(a, b) || (a.category < b.category ? -1 : 1));
    };
    const together = (period) => {
      const list = entriesIn(period).filter((e) => !e.off && hasCounted(e));
      const each = countries.map((code2) => {
        const own = dailySums(whole2, rates, today2, code2);
        return { code: code2, now: own.progress(period), into: (amount3) => convert(amount3, own.currency, currency) };
      });
      const sections = each.flatMap(({ code: code2, now: now2, into }) => now2.sections.map((s) => ({
        ...s,
        country: code2,
        name: `${s.name}, ${countryName(code2)}`,
        planned: into(s.planned),
        spent: into(s.spent),
        lines: s.lines.map((x) => ({ ...x, planned: into(x.planned), spent: into(x.spent), left: into(x.left) }))
      })));
      const extra = /* @__PURE__ */ new Map();
      for (const { now: now2, into } of each) for (const x of now2.others) plus(extra, x.category, into(x.spent));
      const others = [...extra].map(([category, amount3]) => ({ category, planned: 0, spent: amount3, left: -amount3 })).sort((a, b) => b.spent - a.spent || (a.category < b.category ? -1 : 1));
      return finish(period, list, sections, others);
    };
    const progress = (period) => {
      if (!country && countries.length > 1) return together(period);
      const rules = book.budget;
      const list = entriesIn(period).filter((e) => !e.off && hasCounted(e));
      const spent = /* @__PURE__ */ new Map();
      for (const entry2 of list) if (entry2.type === "expense") plus(spent, entry2.category, worth(entry2));
      const sections = rules.sections.map((section) => {
        const lines2 = section.lines.map((line) => ({ category: line.category, planned: line.amount, spent: spent.get(line.category) || 0, left: line.amount - (spent.get(line.category) || 0) }));
        return { id: section.id, name: section.name, fixed: section.fixed, lines: lines2, planned: total(lines2, (x) => x.planned), spent: total(lines2, (x) => x.spent) };
      });
      const planned = new Set(rules.sections.flatMap((s) => s.lines).map((x) => x.category));
      const others = !rules.other ? [] : [...spent].filter(([id]) => !planned.has(id)).map(([category, amount3]) => ({ category, planned: 0, spent: amount3, left: -amount3 })).sort((a, b) => b.spent - a.spent || (a.category < b.category ? -1 : 1));
      return finish(period, list, sections, others);
    };
    const finish = (period, list, sections, others) => {
      const rules = book.budget;
      const [fixedOnes, changing] = [sections.filter((s) => s.fixed), sections.filter((s) => !s.fixed)];
      const unused = (some2) => total(some2.flatMap((s) => s.lines), (x) => Math.max(0, x.left));
      const now2 = {
        sections,
        others,
        income: totals(list).income,
        // Taking money back out of savings is not extra money to spend this month.
        savings: rules.savings ? Math.max(0, total(list, saved)) : 0,
        debt: rules.debt ? total(list, (e) => moved(e, "debt")) : 0,
        // Shown for information: money moved into and back out of savings and investing.
        toSavings: total(list, (e) => Math.max(0, saved(e))),
        fromSavings: total(list, (e) => Math.max(0, -saved(e))),
        daysLeft: today2 > period.end ? 0 : daysBetween(today2 > period.start ? today2 : period.start, period.end) + 1,
        other: total(others, (x) => x.spent),
        planned: total(sections, (s) => s.planned),
        fixed: total(fixedOnes, (s) => s.spent),
        variable: total(changing, (s) => s.spent)
      };
      now2.spent = now2.fixed + now2.variable + now2.other;
      now2.left = now2.income - now2.savings - now2.debt - now2.spent - unused(fixedOnes);
      now2.perDay = now2.daysLeft > 0 ? Math.max(0, now2.left) / now2.daysLeft : 0;
      now2.projection = now2.left - unused(changing);
      return now2;
    };
    return {
      book,
      whole: whole2,
      rate,
      rates,
      country,
      countries,
      today: today2,
      currency,
      cameIn,
      moneyOf: moneyOf2,
      convert,
      convertOn,
      investKind: investKind2,
      worth,
      arrived,
      saved,
      balances,
      investing,
      netWorth,
      hasCounted,
      entriesIn,
      totals,
      slices,
      running,
      usual,
      upcoming,
      counts,
      place,
      year,
      years,
      sendLines,
      investMoves,
      movedInto,
      progress,
      kindTotal,
      // With every country together the amounts are converted, so cents and paise would only be noise.
      text: (amount3) => moneyText(currency, amount3, book.settings.decimals && !mixed),
      total: (amount3) => moneyText(currency, amount3, !book.settings.roundTotals && book.settings.decimals && !mixed),
      short: (amount3) => shortMoney(currency, amount3),
      entryText: (entry2) => cameIn(entry2) ? moneyText(moneyOf2(entry2.to), arrived(entry2), book.settings.decimals) : moneyText(moneyOf2(entry2.wallet), entry2.amount, book.settings.decimals)
    };
  }
  var GROWS = ["investing", "retirement", "children"];
  var START = [
    ["home", "Housing", "#DDA033", "expense", "rent|Rent|house.fill electricity|Electricity|bolt.fill water|Water|drop.fill internet|Internet|wifi phone|Phone|iphone utilities|Utilities|wrench.adjustable.fill insurance|Insurance|umbrella.fill repairs|Repairs|hammer.fill supplies|Home_supplies|shippingbox.fill tax|Taxes|building.columns.fill"],
    ["food", "Food and drinks", "#4F8FBF", "expense", "groceries|Groceries|basket.fill restaurant|Restaurants|fork.knife coffee|Coffee|cup.and.saucer.fill snacks|Snacks|birthday.cake.fill"],
    ["transport", "Transport", "#8C6BB8", "expense", "fuel|Fuel|fuelpump.fill taxi|Taxi|car.fill transit|Public_transport|tram.fill parking|Parking|parkingsign flight|Flights|airplane car|Car_costs|car.side.fill"],
    ["life", "Lifestyle", "#E0664C", "expense", "shopping|Shopping|cart.fill clothes|Clothes|tshirt.fill health|Health|cross.case.fill baby|Baby|figure.and.child.holdinghands education|Education|book.fill haircut|Haircut|scissors gifts|Gifts_given|gift.fill"],
    ["fun", "Entertainment", "#C75F93", "expense", "subscriptions|Subscriptions|play.rectangle.fill cinema|Cinema|popcorn.fill sports|Sports|figure.run travel|Holidays|beach.umbrella.fill hobby|Hobbies|paintpalette.fill"],
    ["giving", "Giving", "#5F9A46", "expense", "zakat|Zakat|moon.stars.fill sadaqah|Sadaqah|hands.sparkles.fill mosque|Mosque|moon.stars.fill fitrah|Fitrah|hands.sparkles.fill qurbani|Qurbani|moon.stars.fill charity|Charity|heart.fill"],
    ["misc", "Everything else", "#6B7FA8", "expense", "other|Other|tag.fill fees|Bank_fees|percent"],
    ["income", "Income", "#2FB79A", "income", "income|Income|arrow.down.circle.fill salary|Salary|briefcase.fill bonus|Bonus|star.fill cashback|Cashback|creditcard.fill interest|Interest|percent dividends|Dividends|chart.pie.fill profit|Stock_profit|chart.line.uptrend.xyaxis refund|Refund|arrow.uturn.backward received|Gifts_received|gift.fill"],
    ["savings", "Savings and transfers", "#3D7A9A", "savings", "savings|Savings|banknote.fill transfer|Transfer|arrow.left.arrow.right invest|Investing|chart.bar.fill"]
  ];
  function freshBook() {
    const one = (text3, group) => {
      const [id, name, icon2] = text3.split("|");
      return { id, name: name.replaceAll("_", " "), group, icon: icon2 };
    };
    return {
      version: 1,
      wallets: [],
      groups: START.map(([id, name, color, type]) => ({ id, name, color, type })),
      categories: START.flatMap(([group, , , , list]) => list.split(" ").map((text3) => one(text3, group))),
      entries: [],
      bills: [],
      budget: { startDay: 1, other: true, savings: false, debt: false, plain: true, hidden: [], order: Object.keys(INSIGHTS), sections: [] },
      settings: {
        currency: "USD",
        ...usualColors(),
        decimals: true,
        roundTotals: true,
        expenseCategory: "other",
        incomeCategory: "income",
        transferCategory: "transfer"
      }
    };
  }

  // src/daily/zakatMoney.js
  var ZAKAT_BY_SAVINGS = 2027;
  var NOT_COUNTED = { retirement: "Retirement", children: "Children’s accounts", insurance: "Insurance", gift: "Gift cards", other: "Other accounts" };
  var DAY = /^\d{4}-\d{2}-\d{2}$/;
  var plain = (x) => x && typeof x === "object" && !Array.isArray(x) ? x : {};
  var signed2 = (x) => typeof x === "number" && Number.isFinite(x) && Math.abs(x) <= 1e13;
  var amount = (x) => signed2(x) && x >= 0;
  var some = (pairs) => {
    const kept = pairs.filter(([, x]) => x !== void 0);
    return kept.length ? Object.fromEntries(kept) : void 0;
  };
  var cleanZakatMoney = (value, homes, years = null) => some(Object.entries(plain(value)).filter(([year]) => /^\d{4}$/.test(year) && Number(year) >= ZAKAT_BY_SAVINGS && (!years || years.includes(year))).map(([year, people]) => [year, cleanZakatPeople(people, homes, Number(year))]));
  function cleanZakatPeople(value, homes, year) {
    const each = (all, known, clean) => some(Object.entries(plain(all)).filter(([key3]) => known(key3)).map(([key3, x]) => [key3, clean(x)]));
    const both = (x) => amount(x?.worth) && amount(x?.put) ? { worth: x.worth, put: x.put } : void 0;
    const invest = (x) => both(x) && amount(x.added) ? { ...both(x), added: x.added, ...x.unsure === true ? { unsure: true } : {} } : void 0;
    const debt = (x) => amount(x?.owed) && amount(x?.off) && x.off <= x.owed ? { owed: x.owed, off: x.off, ...x.ask === true ? { ask: true } : {} } : void 0;
    const FLOW2 = ["in", "out", "away", "cross", "fresh"];
    const home = (x) => some([
      ["cash", signed2(x?.cash) ? x.cash : void 0],
      ["invest", each(x?.invest, (k) => INVESTING.has(k), invest)],
      ["more", each(x?.more, (k) => Object.hasOwn(NOT_COUNTED, k), both)],
      ["debts", each(x?.debts, (k) => k === "cards" || k === "loans", debt)],
      ["sent", each(x?.sent, (k) => isHome(k) && homes.includes(k), (v) => amount(v) ? v : void 0)],
      ["flow", FLOW2.every((key3) => signed2(x?.flow?.[key3])) ? Object.fromEntries(FLOW2.map((key3) => [key3, x.flow[key3]])) : void 0]
    ]);
    return some(Object.entries(plain(value)).filter(([id, x]) => /^[A-Za-z0-9_-]{1,64}$/.test(id) && x?.year === year && [x.from, x.to, x.day, x.on].every((d) => DAY.test(d))).map(([id, x]) => {
      const kept = some(Object.entries(plain(x.homes)).filter(([code2]) => isHome(code2) && homes.includes(code2)).map(([code2, one]) => [code2, home(one)]));
      return [id, kept && { year: x.year, from: x.from, to: x.to, day: x.day, on: x.on, homes: kept, ...x.part === true ? { part: true } : {} }];
    }));
  }

  // src/zakatNotes.js
  var part = (amount3, most) => most > 0 ? Math.min(1, Math.max(0, amount3 / most)) : 0;
  function zakatNotes({ said: said2, sheet, usd: usd2, money }) {
    const rate = sheet.rules?.solar ? "2.577%" : "2.5%";
    const put2 = said2.by === "invested", counting = said2.newMoney === "count";
    return {
      main: [
        "We add what you have: banks and cash, investments, and gold and silver.",
        counting ? "We take off the debts you have to pay. This year’s new money counts too, because you chose that." : "We take off the new money of this Zakat year, because you have not had it for a full year, and the debts you have to pay.",
        `Zakat is ${rate} of what is left: ${money(sheet.total)} makes ${money(sheet.due)}.`,
        "Scholars differ on some of this. You can change it under Your rules, and ask a scholar you trust."
      ],
      cash: ["The balance of every bank, savings and cash wallet in Daily, in every country.", "Each country is added in its own money, then changed at the year’s exchange rate.", "Cash at home that is not in Daily can be added as something else you own."],
      invest: [
        put2 ? "What you put in counts: money you moved into an investment, less what you took out. It does not go up and down with the market." : "What each investment is worth now counts, with the cash waiting in it. It moves with the market.",
        ...said2.invest?.counts ? [`Of shares kept for years, ${sheet.rules.longTerm}% counts, as you chose under Your rules. So ${said2.invest.counts} of ${said2.invest.total} counts.`] : [],
        "You can choose the other way at any time, and see what Zakat would be.",
        "An investment without a “put in” figure counts at what it is worth."
      ],
      fresh: [
        `From ${said2.from} to ${said2.to} we add all the money that came in and take off all you spent. What is left is what you saved.`,
        "Money that went to accounts that are not counted, such as retirement, comes off too, because it is not in the total.",
        "Moving money between your own banks, or to your bank in another country, is never new money.",
        counting ? "The rest is new money you still have. It counts now, because you chose to count everything you have on your Zakat day." : "The rest is new money you still have. It counts next year.",
        "Some scholars leave new money out until it has been yours for a year. Many count all you have on the day. You can choose under Your rules."
      ],
      metals: ["Weight × price of a gram × the share you count.", `Gold and silver are copied from last year, so you type a weight once. What you bought since last Ramadan ${counting ? "counts too" : "waits until next year"}.`, "The live price comes from xaus.com. Nothing about your household is sent. You can type your own price instead."],
      debts: ["Loans and credit cards come from your debt wallets in Daily.", "A credit card comes off in full. Of a long loan, only the next 12 months of payments come off.", "You can change this for each debt, and add one that is not in Daily."],
      notCounted: ["Retirement, children’s accounts, insurance and gift cards are left out unless you turn them on.", counting ? "An account you turn on counts in full, with the money you put in this year." : "An account you turn on follows the same rule: new money you put in this year waits until next year.", "Your choice stays for the years after."],
      private: "Your household sees only your totals for each country, kept apart from other people’s. The names of your accounts and your transactions stay with you.",
      diagrams: {
        // Each bar as a share of the longest, so both apps draw the same picture.
        counts: (() => {
          const have = [["cash", "Banks and cash", usd2.cash, "#3D8A5F"], ["invest", "Investments", usd2.invest, "#5B63A8"], ["metals", "Gold and silver", usd2.metals, "#C99A2E"], ["included", "Accounts you included", usd2.included, "#8C6BB8"], ["more", "Other things you added", usd2.more, "#2F8C9A"]].filter(([id, , n]) => n > 0 || id !== "more" && id !== "included");
          const off = [...counting ? [] : [["fresh", "New this year", usd2.fresh, "#E07A3F"]], ["debts", "Debts", usd2.debts, "#C2475A"]];
          const most = have.reduce((s, [, , n]) => s + n, 0);
          let at2 = 0;
          const row2 = ([id, name, n, color], less) => {
            const from = less ? at2 - n : at2;
            at2 = less ? at2 - n : at2 + n;
            return { id, name, text: `${less && n > 0 ? "−" : ""}${money(n)}`, color, from: part(from, most), size: part(n, most), less };
          };
          return [...have.map((x) => row2(x, false)), ...off.map((x) => row2(x, true)), { id: "total", name: "Counts for Zakat", text: money(sheet.total), color: "#145C5F", from: 0, size: part(sheet.total, most), less: false }];
        })(),
        fresh: (() => {
          const most = Math.max(usd2.in, usd2.out + usd2.away + usd2.left);
          return [["in", "Money that came in", usd2.in, "#3D8A5F"], ["out", "Spent", usd2.out, "#C2475A"], ["away", "Went to accounts not counted", usd2.away, "#8C6BB8"], ["left", "New money you still have", usd2.left, "#E07A3F"]].map(([id, name, n, color]) => ({ id, name, text: money(n), color, size: part(n, most) }));
        })(),
        year: [
          { id: "before", name: `Before ${said2.from}`, text: "You have had it for a full year. It counts.", color: "#3D8A5F" },
          { id: "during", name: `${said2.from} to ${said2.to}`, text: counting ? "New money. It counts too." : "New money. It waits until next year.", color: "#E07A3F" },
          { id: "day", name: said2.day, text: "Your Zakat day.", color: "#C99A2E" }
        ]
      }
    };
  }

  // src/zakatYear.js
  var num4 = (v) => Number.isFinite(Number(v)) ? Number(v) : 0;
  var cents2 = (v) => Number(num4(v).toFixed(2));
  var text = (v, most) => typeof v === "string" ? v.trim().slice(0, most) : "";
  var listed = (names) => names.length > 1 ? `${names.slice(0, -1).join(", ")} and ${names.at(-1)}` : names[0] || "";
  var newFreezeId = () => `z${Date.now().toString(36)}${Math.random().toString(36).slice(2, 10)}`;
  var ZAKAT_FROZEN = (yearId) => `Zakat for ${yearId} is frozen, so it can’t change. Only the household owner can unfreeze it.`;
  function zakatYearsOf(state2, yearId) {
    const year = state2.years?.[yearId];
    const before = Object.keys(state2.years || {}).filter((id) => id < String(yearId)).sort();
    if (year?.zakatFrozen) return { available: [.../* @__PURE__ */ new Set([...before, ...year.zakatFrozen.years])].sort(), selected: year.zakatFrozen.years };
    return { available: before, selected: resolveZakatPriorYearIds(year?.zakatPriorYearIds, before, yearId) };
  }
  function zakatYearsToSave(yearId, ids, available) {
    const chosen = available.filter((id) => ids.includes(id));
    const usual = usualZakatPriorYearIds(available, yearId);
    return chosen.length === usual.length && chosen.every((id) => usual.includes(id)) ? null : chosen;
  }
  function zakatYearsNote(state2, yearId) {
    const { available, selected } = zakatYearsOf(state2, yearId);
    if (!available.length || zakatSavings({ ...state2.years?.[yearId], id: yearId }, state2.zakatMoney?.[yearId])) return "";
    const last = previousYearId(yearId);
    const skipped = usualZakatPriorYearIds(available, yearId).length < available.length && !selected.includes(last) && available.includes(last);
    return `${selected.length ? `Counts ${listed(selected)}.` : "Counts no earlier year."}${skipped ? ` ${last} is skipped: it has not been a full year.` : ""}`;
  }
  function carriedMetals(state2, yearId) {
    const year = state2.years?.[yearId];
    if (!year || Number(yearId) < ZAKAT_BY_SAVINGS || !Object.keys(state2.zakatMoney?.[yearId] ?? {}).length) return [];
    const typed = (id, kind) => (state2.years[id]?.zakatAssets || []).filter((a) => a.manual && a.category === kind);
    const earlier = Object.keys(state2.years).filter((id) => id < String(yearId)).sort().reverse();
    return ["gold", "silver", "gold-jewelry", "silver-jewelry"].flatMap((kind) => {
      if (typed(yearId, kind).length) return [];
      const from = earlier.find((id) => typed(id, kind).length);
      return (from ? typed(from, kind) : []).filter((a) => num4(a.amount) > 0 || num4(a.grams) > 0).map((a) => {
        const metal = zakatMetal(kind), rules = year.zakatRules;
        const row2 = { ...a, id: `k${from.slice(2)}-${a.id}`.slice(0, 60), newGrams: 0, from };
        if (!(num4(a.grams) > 0)) return row2;
        const pure = metal === rules?.nisab && !a.ownPrice ? num4(rules.pricePerGram) * rateIn(year, a.currency) : 0;
        const live = pure ? metal === "gold" ? rateForKarat(pure, a.karat) : Number(pure.toFixed(4)) : num4(a.liveRatePerGram);
        const share3 = shareOfPrice(a), adjusted = share3 === null ? null : adjustedRateFromPercent(live, share3);
        return { ...row2, liveRatePerGram: live, adjustedRatePerGram: adjusted, adjustPercent: share3, amount: metalFinalAmount({ grams: a.grams, liveRatePerGram: live, adjustedRatePerGram: adjusted }) };
      });
    });
  }
  function settleCarried(state2, yearId, category) {
    const year = state2.years?.[yearId];
    if (!year || year.zakatFrozen) return;
    const mine = carriedMetals(state2, yearId).filter((a) => a.category === category).map(({ from: _from, ...a }) => ({ ...a, manual: true }));
    if (mine.length) year.zakatAssets = [...year.zakatAssets || [], ...mine];
  }
  function dropMetal(state2, yearId, id) {
    const year = state2.years?.[yearId], row2 = (year?.zakatAssets || []).find((a) => a.id === id);
    if (!row2 || year.zakatFrozen || !zakatMetal(row2.category)) return false;
    const rest = year.zakatAssets.filter((a) => a.id !== id);
    year.zakatAssets = rest;
    if (carriedMetals(state2, yearId).some((a) => a.category === row2.category)) year.zakatAssets = [...rest, { ...row2, amount: 0, grams: 0, newGrams: 0, liveRatePerGram: 0, adjustedRatePerGram: null, adjustPercent: null, notes: "" }];
    return true;
  }
  var shareOfPrice = (row2) => row2.adjustedRatePerGram == null ? null : row2.adjustPercent ?? (num4(row2.liveRatePerGram) > 0 ? row2.adjustedRatePerGram / row2.liveRatePerGram * 100 : null);
  function zakatSheetOf(state2, yearId, displayCurrency = "USD", { live = false } = {}) {
    const year = state2.years?.[yearId];
    const { available, selected } = zakatYearsOf(live && year?.zakatFrozen ? { ...state2, years: { ...state2.years, [yearId]: { ...year, zakatFrozen: null } } } : state2, yearId);
    const priorYears = selected.map((id) => state2.years[id]).filter(Boolean);
    return resolveZakatSheet({
      year,
      priorYears,
      previousYear: priorYears.at(-1) || state2.years[available.at(-1)] || null,
      customCategories: state2.customCategories?.zakat || [],
      displayCurrency,
      homes: homesOf(state2),
      investWorth: state2.investWorth ?? null,
      zakatMoney: state2.zakatMoney?.[yearId] ?? null,
      carried: carriedMetals(state2, yearId),
      live
    });
  }
  var zakatCurrencies = (state2, yearId) => {
    const copy = state2.years?.[yearId]?.zakatFrozen;
    return copy ? Object.keys(copy.money) : currenciesOf(state2);
  };
  var shortDay = (day) => (/* @__PURE__ */ new Date(`${day}T12:00:00Z`)).toLocaleDateString("en-GB", { day: "numeric", month: "short", year: "numeric", timeZone: "UTC" });
  function zakatSavingsSaid(state2, yearId, sheet) {
    const x = sheet.savings;
    if (!x) return null;
    const year = state2.years?.[yearId], copy = year?.zakatFrozen;
    const shown2 = sheet.displayCurrency, money = moneyIn(shown2);
    const rateOf = (code2) => code2 === "USD" ? 1 : copy ? copy.rates[code2] || 1 : rateIn(year, code2);
    const inShown = (amount3, code2) => code2 === shown2 ? amount3 : amount3 / rateOf(code2) * (shown2 === "USD" ? 1 : sheet.fx);
    const text3 = (amount3, code2) => ({ value: moneyIn(code2)(amount3), other: code2 === shown2 ? "" : money(inShown(amount3, code2)) });
    const land = (h) => ({ country: h.country, name: homeName(h.country), flag: flagOf(h.country) });
    const across = (list, pick2) => list.reduce((s, h) => s + inShown(pick2(h), h.currency), 0);
    const { homes } = x, flow = (h, key3) => num4(h.flow[key3]);
    const block = (list, pick2, extra = () => ({})) => ({ total: money(across(list, pick2)), countries: list.map((h) => ({ ...land(h), ...text3(pick2(h), h.currency), ...extra(h) })) });
    const kinds = (h) => Object.entries(h.invest).map(([kind, k]) => ({ name: categoryMeta(kindFor(h.country, "invest"), kind, "other", state2.customCategories)?.label || "Other", put: moneyIn(h.currency)(k.put), worth: moneyIn(h.currency)(k.worth), unsure: k.unsure === true }));
    const investOf = (h) => Object.values(h.invest).reduce((s, k) => s + k[x.by], 0);
    const added = (h) => Object.values(h.invest).reduce((s, k) => s + num4(k.added), 0);
    const fresh = (h) => flow(h, "fresh") - h.sentOut + h.sentIn;
    const moved = (h) => flow(h, "cross") - h.sentOut + h.sentIn;
    const saved = new Map((year?.zakatAssets || []).map((a) => [a.id, a]));
    const metal = sheet.rows.filter((r) => zakatMetal(r.category) && (r.carried || r.amountUsd > 0 || num4(saved.get(r.id)?.grams) > 0));
    const debtOf = (h) => Object.values(h.debts).reduce((s, d) => s + d.off, 0);
    const other = (rule) => money(zakatSheetOf({ ...state2, years: { ...state2.years, [yearId]: { ...year, zakatRules: { ...year.zakatRules, ...rule } } } }, yearId, shown2).due);
    const counting = sheet.rules?.newMoney === "count";
    const invests = homes.filter((h) => Object.keys(h.invest).length);
    const typed = sheet.rows.filter((r) => r.manual && !r.owed && !r.rate && !zakatMetal(r.category));
    const metalSum = metal.reduce((s, r) => s + r.counted, 0), typedSum = typed.reduce((s, r) => s + r.counted, 0);
    const filledIn = (test) => sheet.rows.filter((r) => !r.manual && !r.owed && !r.rate && !zakatMetal(r.category) && test(r.category)).reduce((s, r) => s + r.counted, 0);
    const included = (category) => category.startsWith("included-");
    const has = { cash: filledIn((c) => c === "cash"), invest: filledIn((c) => c !== "cash" && !included(c)), included: filledIn(included) };
    const usd2 = { ...has, metals: metalSum, more: typedSum, fresh: x.off, debts: sheet.debts, in: across(homes, (h) => flow(h, "in")), out: across(homes, (h) => flow(h, "out")), away: Math.max(0, across(homes, (h) => flow(h, "away"))), left: x.fresh };
    const said2 = {
      from: shortDay(x.from),
      to: shortDay(x.to),
      day: shortDay(x.day),
      asOf: shortDay(x.on),
      by: x.by === "put" ? "invested" : "worth",
      people: x.people,
      cash: block(homes, (h) => h.cash),
      invest: {
        ...block(invests, investOf, (h) => ({ kinds: kinds(h), put: moneyIn(h.currency)(Object.values(h.invest).reduce((s, k) => s + k.put, 0)), worth: moneyIn(h.currency)(Object.values(h.invest).reduce((s, k) => s + k.worth, 0)) })),
        // Where only a part of shares kept for years counts, that part: the line shows it, so the lines add up to the total.
        counts: across(invests, investOf) - has.invest >= 5e-3 ? money(has.invest) : "",
        put: money(across(invests, (h) => Object.values(h.invest).reduce((s, k) => s + k.put, 0))),
        worth: money(across(invests, (h) => Object.values(h.invest).reduce((s, k) => s + k.worth, 0)))
      },
      more: Object.entries(NOT_COUNTED).map(([id, name]) => ({ id, name, here: homes.filter((h) => h.more[id]) })).filter((m) => m.here.length).map(({ here, ...m }) => ({ ...m, ...block(here, (h) => h.more[m.id][x.by]) })),
      fresh: {
        total: money(x.fresh),
        off: money(x.off),
        in: block(homes, (h) => flow(h, "in")),
        out: block(homes, (h) => flow(h, "out")),
        away: block(homes, (h) => flow(h, "away")),
        saved: money(across(homes, (h) => flow(h, "in") - flow(h, "out"))),
        moved: homes.filter((h) => Math.abs(moved(h)) >= 1).map((h) => ({ ...land(h), ...text3(moved(h), h.currency) })),
        left: block(homes, fresh, (h) => {
          const put2 = Math.min(added(h), Math.max(0, fresh(h)));
          return { cash: moneyIn(h.currency)(fresh(h) - put2), invest: moneyIn(h.currency)(put2) };
        })
      },
      debts: block(homes, debtOf, (h) => ({ rows: [["cards", "Credit cards"], ["loans", "Loans"]].map(([id, name]) => ({ id, name, owed: moneyIn(h.currency)(num4(h.debts[id]?.owed)), off: moneyIn(h.currency)(num4(h.debts[id]?.off)), ask: h.debts[id]?.ask === true })) })),
      metals: {
        total: money(metal.reduce((s, r) => s + r.counted, 0)),
        rows: metal.map((r) => {
          const a = r.carried || saved.get(r.id) || {}, own = moneyIn(r.currency), grams = num4(a.grams) - (counting ? 0 : num4(a.newGrams));
          return {
            ...r.country ? land(r) : { country: "", name: "", flag: "" },
            id: r.id || "",
            category: r.category,
            label: r.label,
            currency: r.currency,
            metal: zakatMetal(r.category),
            from: a.from || "",
            ownPrice: a.ownPrice === true,
            grams: num4(a.grams),
            newGrams: num4(a.newGrams),
            karat: zakatMetal(r.category) === "gold" ? `${a.karat || "24"} karat` : "",
            price: num4(a.grams) > 0 ? own(num4(a.liveRatePerGram)) : "",
            full: num4(a.grams) > 0 ? own(cents2(grams * num4(a.liveRatePerGram))) : "",
            percent: Number((shareOfPrice(a) ?? 100).toFixed(2)),
            counts: money(r.counted),
            zakat: money(cents2(r.counted * sheet.rate))
          };
        })
      },
      ways: invests.length && !sheet.frozen ? { worth: other({ investBy: "worth" }), invested: other({ investBy: "invested" }) } : null,
      // This year's new money: left out, or counted like the rest, and what Zakat would be either way.
      newMoney: counting ? "count" : "out",
      newWays: sheet.frozen ? null : { out: other({ newMoney: "out" }), count: other({ newMoney: "count" }) },
      notes: [
        ...x.part ? ["Wallets someone keeps private are not in this."] : [],
        ...x.by === "put" && x.invest.some((k) => k.unsure) ? ["What was put into one investment is not known, so what it is worth counts."] : [],
        ...homes.some((h) => h.debts.loans?.ask) ? ["A loan needs its monthly payment before any of it comes off."] : []
      ]
    };
    return { ...said2, about: zakatNotes({ said: said2, sheet, usd: usd2, money }) };
  }
  function zakatInvestNotes(state2, sheet) {
    if (sheet.savings || sheet.rules?.investBy !== "worth" || sheet.frozen) return [];
    const names = sheet.investMissing.map(({ country, kind }) => `${categoryMeta(kindFor(country, "invest"), kind, "other", state2.customCategories)?.label || "Other"} in ${inHome(country)}`);
    return [
      "Today’s worth is the whole wallet, with money added since those years.",
      ...names.length ? [`Today’s worth of ${listed([...new Set(names)])} is not shown in full, so what was invested counts there. Its owner can show it in Family.`] : []
    ];
  }
  var zakatTwiceNote = (sheet) => sheet.rows.some((r) => r.category === "investments" && !r.manual && r.amountUsd > 0) && sheet.rows.some((r) => r.manual && r.amountUsd > 0 && (r.group === "invest" || r.group === "retire")) ? "Check this is not the same money twice." : "";
  function zakatPayments(state2, yearId) {
    const year = state2.years?.[yearId];
    return homesOf(state2).flatMap((country) => {
      const amount3 = cents2(listFor(year, country, "expense").filter((x) => resolveGivingCategory(x) === "zakat").reduce((all, x) => all + num4(x.amount), 0));
      const rate = rateFor(year, country);
      return amount3 ? [{ country, currency: currencyOf(country), amount: amount3, rate, usd: cents2(amount3 / rate) }] : [];
    });
  }
  var zakatPaymentLines = (payments, shown2 = "USD", fx = 1) => payments.filter((p) => p.currency !== shown2).map((p) => {
    const at2 = [[p.currency, p.rate], [shown2, fx]].filter(([code2]) => code2 !== "USD").map(([code2, rate]) => `${MONEY.get(code2)?.symbol ?? ""}${Number(num4(rate).toFixed(4))}`);
    return `${moneyIn(p.currency)(p.amount)} given in ${inHome(p.country)} counts as ${moneyIn(shown2)(shown2 === "USD" ? p.usd : p.amount / (p.rate || 1) * fx)}, at ${at2.join(" and ")} for $1.`;
  });
  var hasFigures = (sheet) => sheet.rows.some((r) => r.amountUsd > 0) || sheet.paidUsd > 0;
  var canFreezeZakat = (state2, yearId) => Boolean(state2.years?.[yearId]) && !state2.years[yearId].zakatFrozen && hasFigures(zakatSheetOf(state2, yearId));
  var MONEY_KEYS = ["fx", "own", "debts", "nisab", "total", "due", "paid", "left", "over", "prevNetExInvest", "prevSavings", "investTotal"];
  var SUM_KEYS = ["rate", "ownUsd", "debtsUsd", "landDueUsd", "nisabUsd", "totalUsd", "dueUsd", "paidUsd", "leftUsd", "overUsd", "prevNetExInvestUsd", "prevSavingsUsd", "investTotalUsd"];
  var only = (from, keys) => Object.fromEntries(keys.map((key3) => [key3, num4(from[key3])]));
  function makeZakatCopy(state2, yearId, { id = newFreezeId(), on, settled = false } = {}) {
    const sheet = zakatSheetOf(state2, yearId, "USD", { live: true });
    const others = currenciesOf(state2).filter((code2) => code2 !== "USD").map((code2) => [code2, zakatSheetOf(state2, yearId, code2, { live: true })]);
    const year = state2.years[yearId];
    const typed = new Map((year.zakatAssets || []).map((a) => [a.id, a]));
    const rows3 = sheet.rows.map((row2, i) => ({ ...row2, in: Object.fromEntries(others.map(([code2, s]) => [code2, [s.rows[i].amount, s.rows[i].counted]])), ...row2.manual ? { typed: num4(typed.get(row2.id)?.amount) } : {} })).filter((r) => r.manual || r.amountUsd || zakatAlwaysListed(r.category));
    return normalizeZakatFrozen({
      id,
      on,
      settled: settled === true,
      years: zakatYearsOf({ ...state2, years: { ...state2.years, [yearId]: { ...year, zakatFrozen: null } } }, yearId).selected,
      rules: sheet.rules,
      rates: Object.fromEntries(currenciesOf(state2).filter((code2) => code2 !== "USD").map((code2) => [code2, rateIn(year, code2)])),
      sums: { ...only(sheet, SUM_KEYS), belowNisab: sheet.belowNisab },
      money: Object.fromEntries([["USD", sheet], ...others].map(([code2, s]) => [code2, only(s, MONEY_KEYS)])),
      rows: rows3,
      payments: zakatPayments(state2, yearId),
      ...sheet.savings ? { forYear: String(yearId), people: Object.fromEntries(Object.values(state2.zakatMoney[yearId]).map((x, i) => [`p${i + 1}`, x])), offUsd: sheet.savings.offUsd, freshUsd: sheet.savings.freshUsd } : {}
    });
  }
  var MOST = { rows: 200, money: 60, payments: 60, years: 40 };
  var tooFar = (v) => !Number.isFinite(v) || Math.abs(v) > 1e15;
  function frozenPeople({ forYear, people, offUsd, freshUsd = offUsd }) {
    const kept = /^\d{4}$/.test(forYear) && Number(forYear) >= ZAKAT_BY_SAVINGS && !tooFar(Number(offUsd)) && !tooFar(Number(freshUsd)) ? cleanZakatPeople(people, [...new Set(Object.values(people ?? {}).flatMap((x) => Object.keys(x?.homes ?? {})))].filter(isHome), Number(forYear)) : void 0;
    return kept ? { forYear, people: kept, offUsd: cents2(offUsd), freshUsd: cents2(freshUsd) } : {};
  }
  function normalizeZakatFrozen(raw) {
    if (!raw || typeof raw !== "object" || Array.isArray(raw)) return null;
    const { sums, money } = raw;
    const id = typeof raw.id === "string" && /^[\w-]{4,64}$/.test(raw.id) ? raw.id : "";
    if (!id || !/^\d{4}-\d{2}-\d{2}$/.test(raw.on) || !sums || typeof sums !== "object" || !money?.USD || !Array.isArray(raw.rows) || raw.rows.length > MOST.rows) return null;
    if (Object.keys(money).length > MOST.money || SUM_KEYS.some((key3) => tooFar(Number(sums[key3] ?? 0)))) return null;
    const moneys = Object.entries(money).filter(([code2, x]) => MONEY.has(code2) && x && typeof x === "object");
    if (moneys.some(([, x]) => MONEY_KEYS.some((key3) => tooFar(Number(x[key3] ?? 0))))) return null;
    const codes = moneys.map(([code2]) => code2);
    const rows3 = raw.rows.filter((r) => r && typeof r === "object" && typeof r.category === "string" && r.category).map((r) => ({
      id: text(r.id, 64) || null,
      category: r.category.slice(0, 48),
      label: text(r.label, 80) || r.category.slice(0, 48),
      color: /^#[0-9a-f]{3,8}$/i.test(r.color) ? r.color : "#4F7CA8",
      icon: text(r.icon, 16),
      group: text(r.group, 16) || zakatCategory(r.category)?.group || "invest",
      owed: r.owed === true,
      rate: Math.min(1, Math.max(0, num4(r.rate))),
      manual: r.manual === true,
      auto: r.auto === true,
      country: isHome(r.country) ? r.country : "",
      currency: MONEY.has(r.currency) ? r.currency : "USD",
      notes: text(r.notes, 240),
      counts: Math.min(100, Math.max(0, num4(r.counts ?? 100))),
      ownCounts: r.ownCounts == null ? null : Math.min(100, Math.max(0, num4(r.ownCounts))),
      ...r.taxPct == null ? {} : { taxPct: num4(r.taxPct) },
      ...r.penaltyPct == null ? {} : { penaltyPct: num4(r.penaltyPct) },
      ...r.typed == null ? {} : { typed: num4(r.typed) },
      amountUsd: cents2(r.amountUsd),
      countedUsd: cents2(r.countedUsd),
      in: Object.fromEntries(Object.entries(r.in && typeof r.in === "object" ? r.in : {}).filter(([code2, pair]) => codes.includes(code2) && Array.isArray(pair)).map(([code2, pair]) => [code2, [cents2(pair[0]), cents2(pair[1])]]))
    }));
    const at2 = Date.parse(raw.at);
    return {
      id,
      on: raw.on,
      ...Number.isFinite(at2) ? { at: new Date(at2).toISOString() } : {},
      ...text(raw.by, 60) ? { by: text(raw.by, 60) } : {},
      ...raw.settled === true ? { settled: true } : {},
      years: (Array.isArray(raw.years) ? raw.years : []).map(String).filter((x) => /^\d{4}$/.test(x)).slice(0, MOST.years),
      rules: normalizeZakatRules(raw.rules),
      rates: Object.fromEntries(Object.entries(raw.rates && typeof raw.rates === "object" ? raw.rates : {}).filter(([code2, rate]) => MONEY.has(code2) && num4(rate) > 0).slice(0, MOST.money).map(([code2, rate]) => [code2, num4(rate)])),
      sums: { ...only(sums, SUM_KEYS), belowNisab: sums.belowNisab === true },
      money: Object.fromEntries(moneys.map(([code2, x]) => [code2, only(x, MONEY_KEYS)])),
      rows: rows3,
      payments: (Array.isArray(raw.payments) ? raw.payments : []).slice(0, MOST.payments).filter((p) => isHome(p?.country)).map((p) => ({ country: p.country, currency: currencyOf(p.country), amount: cents2(p.amount), rate: num4(p.rate), usd: cents2(p.usd) })),
      ...frozenPeople(raw)
    };
  }
  function letFrozenGo(next, before) {
    for (const [id, year] of Object.entries(next?.years || {})) {
      if (before?.years?.[id]?.zakatFrozen && year && !year.zakatFrozen) year.zakatFrozen = null;
      if (before?.years?.[id]?.zakatRules?.investBy && year?.zakatRules && !year.zakatRules.investBy) year.zakatRules.investBy = "invested";
      if (before?.years?.[id]?.zakatRules?.newMoney && year?.zakatRules && !year.zakatRules.newMoney) year.zakatRules.newMoney = "out";
    }
    return next;
  }
  function freezeZakat(state2, yearId, { settled = false, today: today2 }) {
    if (state2.years?.[yearId]?.zakatFrozen) return ZAKAT_FROZEN(yearId);
    if (!canFreezeZakat(state2, yearId)) return `There is no Zakat to freeze in ${yearId} yet.`;
    const copy = makeZakatCopy(state2, yearId, { on: today2, settled });
    if (!copy) return "That could not be frozen. Try again.";
    state2.years[yearId].zakatFrozen = copy;
    return "";
  }
  var frozenDay = (day) => (/* @__PURE__ */ new Date(`${day}T12:00:00Z`)).toLocaleDateString("en-GB", { day: "numeric", month: "long", year: "numeric", timeZone: "UTC" });
  function freezeAsk(state2, yearId, currency, thisYear) {
    if (!canFreezeZakat(state2, yearId)) return null;
    const sheet = zakatSheetOf(state2, yearId, currency);
    const money = moneyIn(sheet.displayCurrency);
    const gap = sheet.leftUsd > 0 ? sheet.left : sheet.overUsd > 0 ? sheet.over : 0;
    return {
      due: money(sheet.due),
      given: money(sheet.paid),
      gap: money(gap),
      gapWord: sheet.leftUsd > 0 ? "Left" : sheet.overUsd > 0 ? "Over" : "",
      equal: !(sheet.leftUsd > 0 || sheet.overUsd > 0),
      payments: zakatPaymentLines(zakatPayments(state2, yearId), sheet.displayCurrency, sheet.fx),
      warning: Number(yearId) >= Number(thisYear) ? `${yearId} is not over yet. Zakat you give or add later will not change the frozen figures.` : ""
    };
  }
  function frozenSaid(state2, yearId, currency) {
    const copy = state2.years?.[yearId]?.zakatFrozen;
    if (!copy) return null;
    const then = frozenZakatSheet(copy, currency);
    const now = zakatSheetOf(state2, yearId, then.displayCurrency, { live: true });
    const money = moneyIn(then.displayCurrency);
    const changes = zakatChanges(then, now).map((x) => ({ label: x.label, was: money(x.was), now: money(x.now) }));
    return {
      line: `Frozen on ${frozenDay(copy.on)}${copy.by ? ` by ${copy.by}` : ""}`,
      on: copy.on,
      by: copy.by || "",
      settled: copy.settled === true,
      settledLine: copy.settled && then.frozen.apartUsd > 0 ? `Settled, ${money(then.frozen.apart)} apart` : copy.settled ? "Settled" : "",
      changed: changes.length > 0,
      changes,
      payments: zakatPaymentLines(copy.payments, then.displayCurrency, then.fx)
    };
  }
  function zakatChanges(then, now) {
    const add = (sheet) => {
      const all = /* @__PURE__ */ new Map();
      for (const r of sheet.rows) {
        const key3 = `${r.category} ${r.manual ? r.country : ""}`;
        const at2 = all.get(key3) ?? { label: r.manual && r.country ? `${r.label}, ${homeName(r.country)}` : r.label, amount: 0, usd: 0 };
        all.set(key3, { label: at2.label, amount: at2.amount + r.counted, usd: at2.usd + r.countedUsd });
      }
      return all;
    };
    const [was, is] = [add(then), add(now)];
    const none = { amount: 0, usd: 0 };
    const rows3 = [.../* @__PURE__ */ new Set([...was.keys(), ...is.keys()])].map((key3) => ({ label: (was.get(key3) ?? is.get(key3)).label, a: was.get(key3) ?? none, b: is.get(key3) ?? none }));
    const totals = [["Least amount (nisab)", "nisab"], ["All that counts", "total"], ["Due", "due"], ["Given", "paid"]].map(([label, key3]) => ({ label, a: { amount: then[key3], usd: then[`${key3}Usd`] }, b: { amount: now[key3], usd: now[`${key3}Usd`] } }));
    return [...rows3, ...totals].filter(({ a, b }) => Math.abs(a.amount - b.amount) > 5e-3 || Math.abs(a.usd - b.usd) > 5e-3).map(({ label, a, b }) => ({ label, was: cents2(a.amount), now: cents2(b.amount) }));
  }
  function copyOffer(state2, yearId) {
    const year = state2.years?.[yearId];
    if (!year || year.zakatFrozen || state2.zakatMoney?.[yearId] || (year.zakatAssets || []).some((a) => a.manual)) return null;
    const from = previousYearId(yearId);
    const own = new Map([...state2.customCategories?.zakat || []].map((c) => [c.id, c.label]));
    const rows3 = (state2.years[from]?.zakatAssets || []).filter((a) => a.manual && num4(a.amount) > 0).map((a) => {
      const metal = num4(a.grams) > 0 ? zakatMetal(a.category) : "";
      const name = a.category === "investments" ? "Investments" : zakatCategory(a.category)?.label || own.get(a.category) || a.label || a.category;
      return {
        id: a.id,
        category: a.category,
        label: `${name}${a.country ? `, ${homeName(a.country)}` : ""}`,
        metal,
        country: a.country || "",
        currency: a.currency,
        detail: metal ? `${num4(a.grams)} g${metal === "gold" ? `, ${a.karat || "24"} karat` : ""}` : "",
        value: moneyIn(a.currency)(a.amount)
      };
    });
    return rows3.length ? { from, rows: rows3 } : null;
  }
  function copyFromLastYear(state2, yearId, { ids = [], prices = {} } = {}) {
    if (state2.years?.[yearId]?.zakatFrozen) return { ok: false, message: ZAKAT_FROZEN(yearId) };
    const offer = copyOffer(state2, yearId);
    const want = new Set((Array.isArray(ids) ? ids : []).map(String));
    const ticked = (offer?.rows || []).filter((r) => want.has(r.id));
    if (!offer) return { ok: false, message: "This year already has something typed, so nothing was copied." };
    if (!ticked.length) return { ok: false, message: "Tick at least one." };
    if (ticked.some((r) => r.metal && !(num4(prices?.[r.metal]) > 0))) return { ok: false, message: "Today’s price must be looked up first." };
    const year = state2.years[yearId];
    const before = new Map(state2.years[offer.from].zakatAssets.map((a) => [a.id, a]));
    year.zakatAssets = ticked.map((r, i) => {
      const row2 = { ...before.get(r.id), id: `c${Date.now().toString(36)}${i.toString(36)}${Math.random().toString(36).slice(2, 8)}`, manual: true };
      if (!r.metal) return row2;
      const pure = num4(prices[r.metal]) * rateIn(year, row2.currency);
      const live = r.metal === "gold" ? rateForKarat(pure, row2.karat) : Number(pure.toFixed(4));
      const share3 = shareOfPrice(row2);
      const adjusted = share3 === null ? null : adjustedRateFromPercent(live, share3);
      return { ...row2, liveRatePerGram: live, adjustedRatePerGram: adjusted, adjustPercent: share3, amount: metalFinalAmount({ grams: row2.grams, liveRatePerGram: live, adjustedRatePerGram: adjusted }) };
    });
    return { ok: true, count: ticked.length, message: `Copied ${ticked.length} from ${offer.from}` };
  }
  function priceMetals(state2, yearId, prices = {}) {
    const year = state2.years?.[yearId];
    if (!year) return { ok: false, message: "Year not found" };
    if (year.zakatFrozen) return { ok: false, message: ZAKAT_FROZEN(yearId) };
    const weighed = (a) => num4(a.grams) > 0 && zakatMetal(a.category);
    const carried = carriedMetals(state2, yearId).map(({ from: _from, ...a }) => ({ ...a, manual: true }));
    const all = [...year.zakatAssets || [], ...carried];
    const due = all.filter((a) => weighed(a) && !a.ownPrice);
    if (!due.length) return { ok: false, message: "No gold or silver here follows the live price." };
    if (due.some((a) => !(num4(prices?.[zakatMetal(a.category)]) > 0))) return { ok: false, message: "Today’s price could not be looked up. Try again." };
    year.zakatAssets = all.map((a) => {
      if (!due.includes(a)) return a;
      const pure = num4(prices[zakatMetal(a.category)]) * rateIn(year, a.currency);
      const live = zakatMetal(a.category) === "gold" ? rateForKarat(pure, a.karat) : Number(pure.toFixed(4));
      const share3 = shareOfPrice(a), adjusted = share3 === null ? null : adjustedRateFromPercent(live, share3);
      return { ...a, liveRatePerGram: live, adjustedRatePerGram: adjusted, adjustPercent: share3, amount: metalFinalAmount({ grams: Math.max(0, num4(a.grams) - num4(a.newGrams)), liveRatePerGram: live, adjustedRatePerGram: adjusted }) };
    });
    return { ok: true, message: "Gold and silver are at today’s price" };
  }

  // src/fx.js
  var FX_NOV15_DEFAULTS = {
    "2024": 84.43,
    "2025": 88.68,
    "2026": 94.25
  };
  function defaultFxForYear(yearId) {
    const y = String(yearId);
    return FX_NOV15_DEFAULTS[y] ?? 90;
  }
  var NOV15_RATES = {
    2e3: 46.83,
    2001: 48.03,
    2002: 48.23,
    2003: 45.44,
    2004: 45.03,
    2005: 45.61,
    2006: 45.26,
    2007: 39.18,
    2008: 48.78,
    2009: 46.254,
    2010: 45.165,
    2011: 50.68,
    2012: 54.685,
    2013: 63.12,
    2014: 61.816,
    2015: 66.146,
    2016: 67.755,
    2017: 65.215,
    2018: 71.977,
    2019: 71.745,
    2020: 74.642,
    2021: 74.397,
    2022: 80.86,
    2023: 83.08,
    2024: 84.43,
    2025: 88.68,
    2026: 94.25
  };
  var finishedYearRate = (yearId) => canFetchLiveFx(yearId) ? null : NOV15_RATES[String(yearId)] ?? null;
  function currentCalendarYearId() {
    return String((/* @__PURE__ */ new Date()).getFullYear());
  }
  function canFetchLiveFx(yearId) {
    const y = Number(yearId);
    const now = Number(currentCalendarYearId());
    return Number.isFinite(y) && y >= now;
  }
  async function fetchFrankfurterLatest() {
    const res = await fetch(
      "https://api.frankfurter.dev/v1/latest?base=USD&symbols=INR",
      { cache: "no-store" }
    );
    if (!res.ok) throw new Error(`Frankfurter ${res.status}`);
    const data = await res.json();
    const rate = Number(data?.rates?.INR);
    if (!Number.isFinite(rate) || rate <= 0) throw new Error("Invalid Frankfurter rate");
    return {
      rate: Number(rate.toFixed(4)),
      source: "Frankfurter",
      asOf: data.date || null,
      requested: "latest"
    };
  }
  async function fetchOpenErLatest() {
    const res = await fetch("https://open.er-api.com/v6/latest/USD", {
      cache: "no-store"
    });
    if (!res.ok) throw new Error(`Open ER ${res.status}`);
    const data = await res.json();
    const rate = Number(data?.rates?.INR);
    if (!Number.isFinite(rate) || rate <= 0) throw new Error("Invalid Open ER rate");
    return {
      rate: Number(rate.toFixed(4)),
      source: "Open Exchange Rates",
      asOf: data.time_last_update_utc || null,
      requested: "latest"
    };
  }
  async function fetchUsdInrRate() {
    const errors = [];
    try {
      return await fetchFrankfurterLatest();
    } catch (err) {
      errors.push(err?.message || String(err));
    }
    try {
      return await fetchOpenErLatest();
    } catch (err) {
      errors.push(err?.message || String(err));
    }
    throw new Error(errors.join(" · ") || "Could not look up the exchange rate");
  }

  // src/seed.js
  var uid = () => Math.random().toString(36).slice(2, 10);
  function emptySummary(fxRate = 90) {
    return {
      usaExpenses: 0,
      indiaExpensesInr: 0,
      indiaExpensesUsd: 0,
      zakatInr: 0,
      zakatUsd: 0,
      usaSavingsWithoutIndiaZakat: 0,
      indiaSavings: 0,
      totalSavings: 0,
      indiaInvestInr: 0,
      indiaInvestUsd: 0,
      usaInvest: 0,
      netSavingsExInvest: 0,
      indiaIncomeInr: 0,
      indiaIncomeUsd: 0,
      usaIncomeUsd: 0,
      fxRate
    };
  }
  function emptyYear(year, fxRate) {
    const id = String(year);
    const rate = Number.isFinite(Number(fxRate)) && Number(fxRate) > 0 ? Number(fxRate) : defaultFxForYear(id);
    return {
      id,
      label: id,
      items: [],
      income: [],
      usaItems: [],
      usaIncome: [],
      indiaInvestItems: [],
      usaInvestItems: [],
      indiaFixed: [],
      usaFixed: [],
      monthlyInvestInr: 0,
      monthlyInvestUsd: 0,
      zakatAssets: [],
      fxFrozen: false,
      summary: emptySummary(rate)
    };
  }
  function firstYears() {
    const now = Number(currentCalendarYearId());
    return Object.fromEntries([now - 2, now - 1, now].map((year) => [String(year), emptyYear(year, finishedYearRate(year))]));
  }
  var SEED = {
    activeYear: currentCalendarYearId(),
    wifiActiveFrom2026: false,
    // Deprecated globals — migrated into each year by normalizeState.
    monthlyInvestInr: 0,
    monthlyInvestUsd: 0,
    indiaFixed: [],
    usaFixed: [],
    customCategories: {
      expense: [],
      income: [],
      invest: [],
      fixed: [],
      zakat: []
    },
    homes: ["US", "IN"],
    years: firstYears(),
    audit: [],
    onboardingDone: false,
    lastSavedAt: null,
    role: "owner",
    ownerPassHash: null,
    fxNov15Anchored: true
  };

  // src/roles.js
  var ROLES = {
    owner: {
      name: "Household owner",
      a: "the Household owner",
      icon: "👑",
      symbol: "crown.fill",
      color: "#A97418",
      short: "Runs the household",
      about: "Does everything in Family and Zakat, and alone looks after people, roles, exchange rates and deleting a year."
    },
    editor: {
      name: "Editor",
      a: "an Editor",
      icon: "✏️",
      symbol: "pencil",
      color: "#4A7FB5",
      short: "Helps run the family's money",
      about: "Keeps their own Daily, which counts in Family, and can change Zakat, categories and the investments added by hand."
    },
    contributor: {
      name: "Contributor",
      a: "a Contributor",
      icon: "🤝",
      symbol: "person.fill.checkmark",
      color: "#7A5BB5",
      short: "Their money is part of the family's",
      about: "Keeps their own Daily, which counts in Family. Can look at Family and Zakat, but not change them."
    },
    viewer: {
      name: "Viewer",
      a: "a Viewer",
      icon: "👀",
      symbol: "eye.fill",
      color: "#2F8F83",
      short: "Only needs to see the numbers",
      about: "Can look at Family and Zakat. Their own Daily is only for them and is not counted in Family."
    }
  };
  var ROLE_IDS = (
    /** @type {Role[]} */
    Object.keys(ROLES)
  );
  var GIVEN_ROLES = (
    /** @type {Role[]} */
    ["contributor", "editor", "viewer"]
  );
  var isRole = (role) => Object.hasOwn(ROLES, String(role));
  var editsFamily = (role) => role === "owner" || role === "editor";
  var feedsFamily = (role) => editsFamily(role) || role === "contributor";
  var mayEditShared = (role) => feedsFamily(role);
  var ROLE_CHART = [
    { id: "own", icon: "📒", symbol: "book.fill", title: "Keep their own Daily", can: () => true },
    { id: "feeds", icon: "💰", symbol: "plus.circle.fill", title: "Their Daily counts in Family", can: feedsFamily },
    { id: "look", icon: "🏠", symbol: "house.fill", title: "See Family and Zakat", can: () => true },
    { id: "change", icon: "✏️", symbol: "pencil", title: "Change Zakat, categories and investments", can: editsFamily },
    { id: "share", icon: "💌", symbol: "link", title: "Share their own Daily", can: () => true },
    { id: "shared", icon: "📝", symbol: "square.and.pencil", title: "Change a Daily shared with them", can: mayEditShared },
    { id: "manage", icon: "🗝️", symbol: "person.2.fill", title: "Manage people, rates and years", can: (role) => role === "owner" }
  ];
  var roleChart = (role) => ROLE_CHART.map(({ can, ...line }) => ({ ...line, can: can(role) }));
  function roleChangeNote(from, to, name) {
    if (feedsFamily(from) === feedsFamily(to)) return "";
    return feedsFamily(to) ? `${name}'s Daily will start counting in Family, with everything already in it.` : `${name}'s Daily will stop counting in Family. What it added before is taken out of Family; their own Daily stays as it is.`;
  }

  // src/model.js
  function sanitizeId(raw, fallback = "") {
    const cleaned = String(raw ?? "").trim().replace(/[^a-zA-Z0-9_-]/g, "").slice(0, 64);
    return cleaned || fallback || uid();
  }
  function normalizeTimestamp(raw) {
    if (raw == null || raw === "") return null;
    const t = Date.parse(String(raw));
    if (!Number.isFinite(t)) return null;
    return new Date(t).toISOString();
  }
  function nowTimestamp() {
    return (/* @__PURE__ */ new Date()).toISOString();
  }
  var TXN_LABEL_MAX = 200;
  var TXN_CATEGORY_MAX = 48;
  var TXN_LIST_MAX = LIMITS.familyLines;
  var YEAR_KEY_RE = /^\d{4}$/;
  function clipText(raw, max, fallback = "") {
    const text3 = String(raw ?? "").replace(/\s+/g, " ").trim().slice(0, max);
    return text3 || fallback;
  }
  function normalizeItem(item) {
    const src = item && typeof item === "object" ? item : {};
    const label = clipText(src.label, TXN_LABEL_MAX, "Untitled");
    const rawCategory = clipText(src.category, TXN_CATEGORY_MAX) || guessCategory(label);
    const giving = resolveGivingCategory({ category: rawCategory, label, group: src.group });
    return {
      id: sanitizeId(src.id),
      label,
      amount: Number(src.amount) || 0,
      category: giving || rawCategory,
      // Lines from Daily keep Daily's icon and the month they cover, so the Year list can look like Daily.
      ...typeof src.symbol === "string" && /^[a-z0-9.]{1,60}$/.test(src.symbol) ? { symbol: src.symbol } : {},
      ...typeof src.period === "string" && /^\d{4}(-(0[1-9]|1[0-2]))?$/.test(src.period) ? { period: src.period } : {},
      // A line picked from a Daily transfer remembers which one, so a later change there can be pointed out.
      ...src.source && typeof src.source === "object" && typeof src.source.entry === "string" && /^[A-Za-z0-9_-]{1,80}$/.test(src.source.entry) ? { source: { entry: src.source.entry, amount: Number(src.source.amount) || 0, date: /^\d{4}-\d{2}-\d{2}$/.test(String(src.source.date)) ? String(src.source.date) : "" } } : {},
      // And the name and colour of their Daily group, so the Year list can be grouped like Daily.
      ...typeof src.group === "string" && src.group.trim() && ![...src.group].some((ch) => ch.charCodeAt(0) < 32) ? { group: src.group.trim().slice(0, 60) } : {},
      ...typeof src.tint === "string" && /^#[0-9a-f]{6}$/i.test(src.tint) ? { tint: src.tint } : {},
      createdAt: normalizeTimestamp(src.createdAt),
      updatedAt: normalizeTimestamp(src.updatedAt) || normalizeTimestamp(src.createdAt)
    };
  }
  function capItems(list) {
    return (Array.isArray(list) ? list : []).slice(0, TXN_LIST_MAX);
  }
  function normalizeAuditEntry(raw) {
    if (!raw || typeof raw !== "object") return null;
    const message = clipText(raw.message ?? raw.msg, 400);
    if (!message) return null;
    return {
      id: sanitizeId(raw.id),
      at: normalizeTimestamp(raw.at) || nowTimestamp(),
      message,
      // Written by the server when the change is saved: who made it.
      ...clipText(raw.by, 60) && { by: clipText(raw.by, 60) },
      ...isRole(raw.role) && { role: raw.role },
      ...typeof raw.member === "string" && /^[\w-]{1,64}$/.test(raw.member) && { member: raw.member }
    };
  }
  function copyTxnLines(list, { includeAmounts = false } = {}) {
    return (list || []).map(
      ({ period, source: _source, ...item }) => normalizeItem({
        ...item,
        label: period ? String(item.label || "").replace(/,? \d{4}$/, "") : item.label,
        id: uid(),
        amount: includeAmounts ? item.amount : 0,
        createdAt: nowTimestamp(),
        updatedAt: nowTimestamp()
      })
    );
  }
  function txnLabelKey(label) {
    return String(label || "").trim().toLowerCase();
  }
  function filterNewTxnLines(sourceList, targetList) {
    const taken = new Set(
      (targetList || []).map((i) => txnLabelKey(i.label)).filter(Boolean)
    );
    const importable = [];
    let skipped = 0;
    for (const row2 of sourceList || []) {
      const key3 = txnLabelKey(row2.label);
      if (!key3 || taken.has(key3)) {
        skipped += 1;
        continue;
      }
      importable.push(row2);
      taken.add(key3);
    }
    return { importable, skipped };
  }
  var inMoney = (raw) => MONEY.has(String(raw || "").toUpperCase()) ? String(raw).toUpperCase() : "USD";
  function normalizeMore(raw) {
    const out = {};
    for (const [country, home] of Object.entries(raw && typeof raw === "object" ? raw : {})) {
      if (isFirst(country) || !isHome(country) || !home || typeof home !== "object") continue;
      out[country] = {
        ...Object.fromEntries(LIST_TYPES.map((type) => [type, capItems(home[type]).map((x) => normalizeItem(type === "income" ? { ...x, category: x?.category || "income" } : x))])),
        monthlyInvest: Math.max(0, Number(home.monthlyInvest) || 0)
      };
    }
    return Object.keys(out).length ? { more: out } : {};
  }
  function normalizeRates(raw) {
    const kept = Object.entries(raw && typeof raw === "object" ? raw : {}).filter(([code2, rate]) => MONEY.has(code2) && code2 !== "USD" && code2 !== "INR" && Number.isFinite(Number(rate)) && Number(rate) > 0);
    return kept.length ? { rates: Object.fromEntries(kept.map(([code2, rate]) => [code2, Number(rate)])) } : {};
  }
  function totalsFollowLines(year) {
    if (!year?.summary) return;
    const sum3 = (list) => Number((Array.isArray(list) ? list : []).reduce((all, x) => all + (Number(x?.amount) || 0), 0).toFixed(2));
    if (Array.isArray(year.usaItems)) year.summary.usaExpenses = sum3(year.usaItems);
    if (Array.isArray(year.indiaInvestItems)) year.summary.indiaInvestInr = sum3(year.indiaInvestItems);
    if (Array.isArray(year.usaInvestItems)) year.summary.usaInvest = sum3(year.usaInvestItems);
  }
  function normalizeTypedBefore(raw) {
    if (!raw || typeof raw !== "object") return {};
    const once = (list) => [...new Map(list.filter((x) => !String(x?.id ?? "").startsWith("migrated-")).map((x) => [x.id, x])).values()];
    const kept = Object.entries(raw).filter(([key3, list]) => /^[A-Z]{2}:(income|expense|invest)$/.test(key3) && Array.isArray(list) && list.length).map(([key3, list]) => [key3, capItems(once(list)).map(normalizeItem)]).filter(([, list]) => list.length);
    return kept.length ? { typedBefore: Object.fromEntries(kept) } : {};
  }
  function yearAfter(id, prev) {
    const year = emptyYear(id, finishedYearRate(id) ?? prev?.summary?.fxRate);
    const zakatRules = normalizeZakatRules(prev?.zakatRules);
    if (zakatRules) year.zakatRules = { ...zakatRules, pricePerGram: 0, pricedOn: "" };
    if (prev?.rates && canFetchLiveFx(id)) year.rates = { ...prev.rates };
    return year;
  }
  function normalizeYear(year, key3, legacy = {}) {
    const id = String(year.id || key3 || "2026");
    const fxFallback = defaultFxForYear(id);
    const summary = { ...emptySummary(year.summary?.fxRate || fxFallback), ...year.summary || {} };
    let usaItems = capItems(year.usaItems).map(normalizeItem);
    if (!usaItems.length && Number(summary.usaExpenses) > 0) {
      usaItems = [
        normalizeItem({
          id: "migrated-usa-expenses",
          label: "USA expenses (from year total)",
          amount: summary.usaExpenses,
          category: "other"
        })
      ];
    }
    let indiaInvestItems = capItems(year.indiaInvestItems).map(normalizeItem);
    if (!indiaInvestItems.length && Number(summary.indiaInvestInr) > 0) {
      indiaInvestItems = [
        normalizeItem({
          id: "migrated-india-invest",
          label: "India investments (from year total)",
          amount: summary.indiaInvestInr,
          category: "other"
        })
      ];
    }
    let usaInvestItems = capItems(year.usaInvestItems).map(normalizeItem);
    if (!usaInvestItems.length && Number(summary.usaInvest) > 0) {
      usaInvestItems = [
        normalizeItem({
          id: "migrated-usa-invest",
          label: "USA investments (from year total)",
          amount: summary.usaInvest,
          category: "other"
        })
      ];
    }
    let items = capItems(year.items).map(normalizeItem);
    const legacyZakat = Number(summary.zakatInr) || 0;
    const hasZakatItem = items.some(
      (i) => i.id === "migrated-zakat" || i.category === "zakat" || resolveGivingCategory(i) === "zakat"
    );
    if (legacyZakat > 0) {
      if (!hasZakatItem) {
        items = [
          ...items,
          normalizeItem({
            id: "migrated-zakat",
            label: "Zakat (from year total)",
            amount: legacyZakat,
            category: "zakat"
          })
        ];
      }
      summary.zakatInr = 0;
      summary.zakatUsd = 0;
    }
    const legacyIndia = (legacy.indiaFixed || []).map(normalizeItem);
    const legacyUsa = (legacy.usaFixed || []).map(normalizeItem);
    const indiaFixed = Object.prototype.hasOwnProperty.call(year, "indiaFixed") ? capItems(year.indiaFixed).map(normalizeItem) : legacyIndia.map((item) => normalizeItem({ ...item }));
    const usaFixed = Object.prototype.hasOwnProperty.call(year, "usaFixed") ? capItems(year.usaFixed).map(normalizeItem) : legacyUsa.map((item) => normalizeItem({ ...item }));
    const monthlyInvestInr = Object.prototype.hasOwnProperty.call(year, "monthlyInvestInr") ? Number(year.monthlyInvestInr) || 0 : Number(legacy.monthlyInvestInr) || 0;
    const monthlyInvestUsd = Object.prototype.hasOwnProperty.call(year, "monthlyInvestUsd") ? Number(year.monthlyInvestUsd) || 0 : Number(legacy.monthlyInvestUsd) || 0;
    const normalizeZakatAsset = (raw, fallbackCountry = "") => {
      if (!raw || typeof raw !== "object") return null;
      const category = String(raw.category || "").trim().toLowerCase().replace(/[^a-z0-9_-]/g, "").slice(0, 48);
      if (!category) return null;
      const currency = inMoney(raw.currency);
      let country = isHome(raw.country) ? raw.country : fallbackCountry;
      if (!isHome(country)) country = homeOf(currency);
      const gramsRaw = Number(raw.grams);
      const liveRateRaw = Number(raw.liveRatePerGram);
      const adjustedRaw = raw.adjustedRatePerGram;
      const adjustedNum = Number(adjustedRaw);
      const karatRaw = String(raw.karat || "").replace(/k$/i, "").trim();
      const karat = zakatMetal(category) === "gold" && (karatRaw === "22" || karatRaw === "18" || karatRaw === "24") ? karatRaw : zakatMetal(category) === "gold" ? "24" : "";
      return {
        id: sanitizeId(raw.id, category),
        category,
        label: String(raw.label || "").trim().slice(0, 80),
        amount: Number(raw.amount) || 0,
        currency,
        country,
        notes: String(raw.notes || "").trim().slice(0, 200),
        manual: raw.manual !== false,
        grams: Number.isFinite(gramsRaw) && gramsRaw > 0 ? gramsRaw : 0,
        liveRatePerGram: Number.isFinite(liveRateRaw) && liveRateRaw > 0 ? liveRateRaw : 0,
        adjustedRatePerGram: adjustedRaw === null || adjustedRaw === void 0 || adjustedRaw === "" || !Number.isFinite(adjustedNum) ? null : adjustedNum,
        adjustPercent: (() => {
          const p = Number(raw.adjustPercent);
          return raw.adjustPercent != null && Number.isFinite(p) && p >= 0 && p <= 100 ? p : null;
        })(),
        karat,
        // A price typed by hand stays when today's is looked up, and what was bought since the last Zakat day waits a year.
        ...metalExtras(raw, category),
        counts: zakatCounts(raw.counts),
        // Typed while 401(k), IRA and crypto had their own rows, so it does not include them.
        ...category === "investments" && raw.apart === true ? { apart: true } : {},
        ...AFTER_TAX.has(String(raw.category)) && zakatTax(raw.taxPct) !== null ? { taxPct: zakatTax(raw.taxPct) } : {},
        ...AFTER_TAX.has(String(raw.category)) && zakatPenalty(raw.penaltyPct) !== null ? { penaltyPct: zakatPenalty(raw.penaltyPct) } : {}
      };
    };
    let zakatAssets = (year.zakatAssets || []).map((r) => normalizeZakatAsset(r)).filter(Boolean);
    if (!zakatAssets.length) {
      const legacyIn = (year.zakatIndiaAssets || []).map((r) => normalizeZakatAsset({ ...r, currency: r.currency || "INR", country: "IN" }, "IN")).filter(Boolean);
      const legacyUs = (year.zakatUsaAssets || []).map((r) => normalizeZakatAsset({ ...r, currency: r.currency || "USD", country: "US" }, "US")).filter(Boolean);
      zakatAssets = [...legacyIn, ...legacyUs];
    }
    zakatAssets = zakatAssets.slice(0, 60);
    let zakatPriorYearIds = null;
    if (Array.isArray(year.zakatPriorYearIds)) {
      zakatPriorYearIds = year.zakatPriorYearIds.map((id2) => String(id2 || "").trim()).filter((id2) => /^\d{4}/.test(id2)).slice(0, 40);
    }
    const zakatRules = normalizeZakatRules(year.zakatRules);
    return {
      id,
      label: clipText(year.label, 40, id),
      items,
      income: capItems(year.income).map(
        (i) => normalizeItem({ ...i, category: i.category || "income" })
      ),
      usaItems,
      usaIncome: capItems(year.usaIncome).map(
        (i) => normalizeItem({ ...i, category: i.category || "income" })
      ),
      indiaInvestItems,
      usaInvestItems,
      indiaFixed,
      usaFixed,
      monthlyInvestInr,
      monthlyInvestUsd,
      zakatAssets,
      zakatPriorYearIds,
      ...normalizeMore(year.more),
      ...normalizeRates(year.rates),
      ...normalizeRates(year.rateGuess).rates ? { rateGuess: normalizeRates(year.rateGuess).rates } : {},
      ...zakatRules ? { zakatRules } : {},
      // Null is the owner unfreezing it, and has to reach the server: leaving the key out means an app that does not know it.
      ...year.zakatFrozen === null ? { zakatFrozen: null } : normalizeZakatFrozen(year.zakatFrozen) ? { zakatFrozen: normalizeZakatFrozen(year.zakatFrozen) } : {},
      ...normalizeTypedBefore(year.typedBefore),
      // When true, live FX fetch (and rate edits) are locked for this year.
      fxFrozen: Boolean(year.fxFrozen),
      summary
    };
  }
  function normalizeState(raw) {
    const base = {
      activeYear: currentCalendarYearId(),
      wifiActiveFrom2026: false,
      monthlyInvestInr: 0,
      monthlyInvestUsd: 0,
      indiaFixed: [],
      usaFixed: [],
      customCategories: {
        expense: [],
        income: [],
        invest: [],
        fixed: [],
        zakat: []
      },
      years: {},
      audit: [],
      onboardingDone: false,
      lastSavedAt: null,
      role: "owner",
      // owner | viewer
      ownerPassHash: null
      // SHA-256 hash; required to unlock owner edits
    };
    const merged = { ...base, ...raw };
    if (merged.ownerPassHash != null && typeof merged.ownerPassHash !== "string") {
      merged.ownerPassHash = null;
    }
    if (merged.role !== "owner" && merged.role !== "viewer") merged.role = "owner";
    const legacyFixed = {
      indiaFixed: capItems(merged.indiaFixed).map(normalizeItem),
      usaFixed: capItems(merged.usaFixed).map(normalizeItem),
      monthlyInvestInr: Number(merged.monthlyInvestInr) || 0,
      monthlyInvestUsd: Number(merged.monthlyInvestUsd) || 0
    };
    const years = {};
    Object.entries(merged.years || {}).forEach(([k, y]) => {
      if (!YEAR_KEY_RE.test(String(k))) return;
      years[k] = normalizeYear(y, k, legacyFixed);
    });
    if (!Object.keys(years).length) {
      Object.assign(years, firstYears());
    }
    merged.years = years;
    merged.homes = homesOf(merged);
    merged.investChosen = cleanInvestChosen(merged.investChosen);
    for (const [name, clean] of [["investWorth", cleanInvestWorth], ["investKinds", cleanInvestKinds], ["zakatMoney", cleanZakatMoney]]) {
      const value = merged[name] === void 0 ? void 0 : clean(merged[name], merged.homes, Object.keys(merged.years));
      if (value) merged[name] = value;
      else delete merged[name];
    }
    if (merged.fxNov15Anchored == null) merged.fxNov15Anchored = false;
    merged.monthlyInvestInr = 0;
    merged.monthlyInvestUsd = 0;
    merged.indiaFixed = [];
    merged.usaFixed = [];
    merged.customCategories = normalizeCustomCategories(merged.customCategories);
    merged.audit = (Array.isArray(merged.audit) ? merged.audit : []).map(normalizeAuditEntry).filter(Boolean).slice(0, 200);
    if (!merged.years[merged.activeYear]) {
      merged.activeYear = Object.keys(merged.years).sort().at(-1);
    }
    return merged;
  }
  function pushAudit(state2, message) {
    const entry2 = {
      id: uid(),
      at: (/* @__PURE__ */ new Date()).toISOString(),
      message: clipText(message, 400, "Changed Family")
    };
    state2.audit = [entry2, ...state2.audit || []].slice(0, 200);
    return entry2;
  }
  function validateAmount(n) {
    if (!Number.isFinite(n)) return "Enter a valid number";
    if (n < 0) return "Amount is negative";
    return null;
  }
  function parseTxnAddForm({
    label,
    category,
    amount: amount3,
    kind = "expense",
    customCategories = null
  } = {}) {
    const trimmed = String(label || "").trim();
    if (!trimmed) return { ok: false, error: "Enter a description" };
    const amt = Number(amount3);
    const amountError = validateAmount(amt);
    if (amountError) return { ok: false, error: amountError };
    if (amt === 0) return { ok: false, error: "Enter an amount greater than 0" };
    const allowed = new Set(
      categoriesForKind(kind, customCategories).map((c) => c.id)
    );
    const fallback = kind === "income" || kind === "usa-income" ? "income" : kind.includes("fixed") ? "fixed" : kind.includes("invest") ? "other" : "other";
    const cat = allowed.has(category) ? category : fallback;
    return {
      ok: true,
      error: null,
      item: { label: trimmed, amount: amt, category: cat }
    };
  }
  function formatTxnDate(iso, { withTime = false } = {}) {
    if (!withTime && /^\d{4}-\d{2}-\d{2}$/.test(String(iso || ""))) {
      const day = /* @__PURE__ */ new Date(`${iso}T12:00:00Z`);
      if (!Number.isNaN(day.getTime())) return new Intl.DateTimeFormat("en-US", { timeZone: "UTC", month: "short", day: "numeric", year: "numeric" }).format(day);
    }
    const normalized = normalizeTimestamp(iso);
    if (!normalized) return "—";
    const d = new Date(normalized);
    try {
      return new Intl.DateTimeFormat("en-US", {
        timeZone: "America/Los_Angeles",
        month: "short",
        day: "numeric",
        year: "numeric",
        ...withTime ? { hour: "numeric", minute: "2-digit" } : {}
      }).format(d);
    } catch {
      return d.toLocaleDateString();
    }
  }
  function txnLineDate(item) {
    return normalizeTimestamp(item?.createdAt);
  }
  function applyTxnLinePatch(list, id, fields = {}) {
    if (!Array.isArray(list) || id == null || id === "") return null;
    const idx = list.findIndex((x) => x && x.id === id);
    if (idx < 0) return null;
    const prev = list[idx];
    const next = {
      ...prev,
      ...fields,
      id: prev.id
    };
    list[idx] = next;
    return next;
  }

  // src/yearInvest.js
  var investChosen = (state2, country) => Array.isArray(state2?.investChosen) && state2.investChosen.includes(country);
  var cleanInvestChosen = (value) => Array.isArray(value) ? [...new Set(value.filter((code2) => typeof code2 === "string" && isHome(code2)))] : [];
  function investPicks(state2, country, year) {
    if (investChosen(state2, country)) return "every";
    return [...new Set(Object.values(state2?.investKinds?.[`${country}:${year}`] ?? {}).flatMap((x) => x.pick ?? []))];
  }
  var canPickInvest = (state2, country, year) => investPicks(state2, country, year).length > 0;
  var ID = /^[A-Za-z0-9_-]{1,64}$/;
  var plain2 = (x) => x && typeof x === "object" && !Array.isArray(x) ? x : {};
  var amount2 = (x) => typeof x === "number" && Number.isFinite(x) && Math.abs(x) <= 1e13;
  var filled = (pairs) => {
    const kept = pairs.filter(([, x]) => x !== void 0);
    return kept.length ? Object.fromEntries(kept) : void 0;
  };
  var cleanInvestWorth = (value, homes) => filled(Object.entries(plain2(value)).filter(([code2]) => isHome(code2)).map(([code2, people]) => [code2, filled(Object.entries(plain2(people)).filter(([id]) => ID.test(id)).map(([id, kinds]) => [
    id,
    kinds === false ? false : homes.includes(code2) ? filled(Object.entries(plain2(kinds)).filter(([kind, x]) => investCategoryMap[kind] && amount2(x?.worth) && amount2(x?.invested) && Number.isInteger(x?.year)).map(([kind, x]) => [kind, {
      year: x.year,
      worth: x.worth,
      invested: x.invested,
      ...amount2(x.gain) ? { gain: x.gain } : {},
      ...x.part === true ? { part: true } : {},
      ...Number.isInteger(x.last?.year) && amount2(x.last.worth) ? { last: { year: x.last.year, worth: x.last.worth, ...x.last.part === true ? { part: true } : {} } } : {}
    }])) : void 0
  ]))]));
  var cleanInvestKinds = (value, homes) => filled(Object.entries(plain2(value)).filter(([key3]) => /^[A-Z]{2}:\d{4}$/.test(key3) && homes.includes(key3.slice(0, 2))).map(([key3, people]) => [key3, filled(Object.entries(plain2(people)).filter(([id]) => ID.test(id)).map(([id, x]) => {
    const list = (name) => Array.isArray(x?.[name]) ? [...new Set(x[name].filter((kind) => investCategoryMap[kind]))] : [];
    return [id, filled(["pick", "off"].map((name) => [name, list(name).length ? list(name) : void 0]))];
  }))]));
  var pickedId = (entryId) => `pick-${String(entryId).replace(/[^A-Za-z0-9_-]/g, "").slice(0, 59)}`;
  var isInvesting = (wallet) => Boolean(wallet) && (Boolean(wallet.invest) || GROWS.includes(wallet.kind));
  function investCandidates(book, country, yearId, today2, lines2 = [], picked = () => true) {
    if (!book?.entries || !book?.wallets) return [];
    const wallets = new Map(book.wallets.map((w) => [w.id, w]));
    const money = currencyOf(country);
    const have = new Set(lines2.map((x) => x.id));
    return book.entries.filter((e) => e.type === "transfer" && String(e.date).startsWith(`${yearId}-`) && countsBy(e, today2)).flatMap((e) => {
      const [from, to] = [wallets.get(e.wallet), wallets.get(e.to)];
      const sameKind = isInvesting(from) && picked(from) && from.kind === to?.kind;
      if (!to || !isInvesting(to) || !picked(to) || sameKind || countryOf(to) !== country || to.currency !== money) return [];
      const amount3 = Number(e.toAmount ?? (from?.currency === to.currency ? e.amount : NaN));
      if (!Number.isFinite(amount3) || amount3 <= 0) return [];
      const id = pickedId(e.id);
      return [{
        id,
        entryId: String(e.id),
        date: e.date,
        period: e.date.slice(0, 7),
        from: from?.name || "A wallet",
        to: to.name,
        amount: Math.round(amount3 * 100) / 100,
        type: to.invest || investingGuess(to.name),
        added: have.has(id)
      }];
    }).sort((a, b) => b.date > a.date ? 1 : b.date < a.date ? -1 : 0);
  }
  function pickedNote(line, book) {
    if (!line?.source?.entry || !book?.entries) return "";
    const entry2 = book.entries.find((e) => String(e.id) === line.source.entry);
    if (!entry2) return "Deleted in Daily";
    const amount3 = Number(entry2.toAmount ?? entry2.amount);
    return Math.abs(amount3 - Number(line.source.amount)) > 4e-3 || entry2.date !== line.source.date ? "Changed in Daily" : "";
  }
  function setInvestSource(state2, country, chosen, { listFor: listFor2, setListFor: setListFor2, fromDaily: fromDaily2 }) {
    const now = new Set(cleanInvestChosen(state2.investChosen));
    let removed = 0;
    if (chosen) {
      now.add(country);
      for (const year of Object.values(state2.years)) {
        const list = listFor2(year, country, "invest");
        const kept = list.filter((x) => !fromDaily2(x));
        removed += list.length - kept.length;
        const have = new Set(kept.map((x) => x.id));
        const { [`${country}:invest`]: aside = [], ...others } = year.typedBefore ?? {};
        setListFor2(year, country, "invest", [...kept, ...aside.filter((x) => !have.has(x.id))]);
        if (Object.keys(others).length) year.typedBefore = others;
        else delete year.typedBefore;
        totalsFollowLines(year);
      }
    } else now.delete(country);
    state2.investChosen = [...now];
    return removed;
  }
  function addPickedInvestments(list, offer, ticked, { allowed, stamp }) {
    const want = new Set(ticked);
    let added = 0;
    for (const c of offer) {
      if (!want.has(c.id) || c.added || list.some((x) => x.id === c.id)) continue;
      list.push({
        id: c.id,
        label: c.to,
        amount: c.amount,
        category: allowed.has(c.type) ? c.type : "other",
        period: c.period,
        source: { entry: c.entryId, amount: c.amount, date: c.date },
        createdAt: stamp,
        updatedAt: stamp
      });
      added += 1;
    }
    return added;
  }
  function investMonths(yearId, today2, month, repeat) {
    const [thisYear, thisMonth] = String(today2).split("-").map(Number);
    const yearNo = Number(yearId);
    const last = yearNo === thisYear ? thisMonth : yearNo < thisYear ? 12 : 1;
    const from = Math.min(Math.max(1, Math.round(Number(month)) || 1), 12);
    if (!repeat || from > last) return [from];
    return Array.from({ length: last - from + 1 }, (_, i) => from + i);
  }

  // src/daily/send.js
  var TYPES2 = { income: "income", expense: "expenses", invest: "investments" };
  var SAME = {
    expense: { restaurant: "restaurants", health: "health", travel: "holidays", charity: "donations", qurbani: "donations", fees: "bank-fees" },
    income: { profit: "stocks-profit", received: "gifts" },
    invest: {}
  };
  var NEW = "new:";
  var PERIOD = /^(\d{4})(?:-(0[1-9]|1[0-2]))?$/;
  var MONTHS2 = [
    "January",
    "February",
    "March",
    "April",
    "May",
    "June",
    "July",
    "August",
    "September",
    "October",
    "November",
    "December"
  ];
  var cents3 = (amount3) => Math.round(Number(amount3) * 100) / 100;
  function periodName(period) {
    const [, year, month] = PERIOD.exec(period) || [];
    return month ? `${MONTHS2[Number(month) - 1]} ${year}` : String(year || "");
  }
  function short(id) {
    const text3 = String(id);
    if (/^[A-Za-z0-9]{1,24}$/.test(text3)) return text3;
    let hash = 2166136261;
    for (const letter of text3) hash = Math.imul(hash ^ letter.codePointAt(0), 16777619) >>> 0;
    return `${text3.replace(/[^A-Za-z0-9]/g, "").slice(0, 14)}${hash.toString(36)}`;
  }
  function ledgerCategory(type, line, choices, canAdd) {
    const name = String(line.name).trim();
    const wanted = SAME[type][line.category] || line.category;
    const found = choices.find((c) => c.label.toLowerCase() === name.toLowerCase()) || choices.find((c) => c.id === wanted) || choices.find((c) => c.id === name.toLowerCase());
    if (found) return found.id;
    return canAdd && name ? `${NEW}${name.slice(0, 60)}` : type === "income" ? "income" : "other";
  }
  function planDailySend(state2, ask2) {
    const [, yearId] = PERIOD.exec(String(ask2?.period)) || [];
    const kind = Object.hasOwn(TYPES2, String(ask2?.type)) ? kindFor(String(ask2?.country), ask2.type) : void 0;
    const member = String(ask2?.member || "").replace(/[^A-Za-z0-9]/g, "").slice(0, 12);
    if (!yearId || !kind || !member || !Array.isArray(ask2.lines)) return { ok: false, problem: "That could not be read. Try again." };
    const year = Object.hasOwn(state2.years || {}, yearId) ? state2.years[yearId] : null;
    if (!year && ask2.replaceTyped !== true) return { ok: false, problem: `Family has no ${yearId} yet. Add the year first, then send it.` };
    const money = (amount3) => moneyText(currencyOf(ask2.country), amount3, cents3(amount3) % 1 !== 0);
    const known = categoriesForKind(kind, state2.customCategories);
    const room = ask2.owner === true ? 50 - (state2.customCategories?.[ask2.type] || []).length : 0;
    const added = /* @__PURE__ */ new Map();
    for (const line of ask2.lines) {
      const to = ledgerCategory(ask2.type, line, known, added.size < room);
      const key3 = to.toLowerCase();
      if (to.startsWith(NEW) && !added.has(key3)) added.set(key3, { id: to, label: `${to.slice(NEW.length)} (new)`, icon: "✨" });
    }
    const choices = [...added.values(), ...known];
    const named = (to) => added.get(to.toLowerCase()) || categoryMeta(kind, to, "other", state2.customCategories);
    const home = (line) => {
      const to = ledgerCategory(ask2.type, line, known, true);
      return to.startsWith(NEW) ? added.get(to.toLowerCase())?.id || ledgerCategory(ask2.type, line, known, false) : to;
    };
    const list = year ? listFor(year, ask2.country, ask2.type) : [];
    const mine = `daily-${member}-${ask2.country}${ask2.type}-`;
    const here = `${mine}${ask2.period}-`;
    const wholeYear = ask2.period === yearId;
    const isMonth = (id) => id.startsWith(`${mine}${yearId}-`) && /^\d{2}-/.test(id.slice(mine.length + 5));
    const isYear = (id) => id.startsWith(`${mine}${yearId}-Y`);
    if (!wholeYear && list.some((x) => isYear(x.id))) {
      return { ok: false, problem: `You already sent all of ${yearId}. Send the whole year again to bring it up to date.` };
    }
    const skip = new Set(ask2.skip || []);
    const lines2 = ask2.lines.map((line) => ({ ...line, amount: cents3(line.amount) })).filter((line) => line.amount > 0).sort((a, b) => b.amount - a.amount || String(a.name).localeCompare(String(b.name))).map((line) => {
      const id = `${here}${wholeYear ? "Y" : ""}${short(line.category)}`;
      const before2 = list.find((x) => x.id === id);
      const chosen = ask2.to?.[line.category];
      const usual = home(line);
      const group = String(line.groupName || "").trim().slice(0, 60);
      const guessed = before2 && usual !== before2.category && resolveGivingCategory({ category: usual, label: before2.label }) === before2.category && resolveGivingCategory({ category: usual, label: before2.label, group }) !== before2.category;
      const kept = before2 && !guessed && choices.some((c) => c.id === before2.category) ? before2.category : null;
      const to = choices.some((c) => c.id === chosen) ? chosen : kept || usual;
      const meta = named(to);
      const label = `${String(line.name).trim() || "Other"}, ${periodName(ask2.period)}`.slice(0, 200);
      const tint = /^#[0-9a-f]{6}$/i.test(line.groupColor || "") ? line.groupColor : "";
      const stored = normalizeItem({ id, label, amount: 1, category: to, symbol: String(line.icon || ""), group, tint });
      return {
        id,
        category: line.category,
        label,
        amount: line.amount,
        value: money(line.amount),
        to,
        toLabel: meta.label,
        icon: meta.icon || "",
        symbol: String(line.icon || ""),
        group,
        tint,
        was: before2 ? money(before2.amount) : "",
        same: Boolean(before2) && cents3(before2.amount) === line.amount && (before2.category === to || before2.category === stored.category) && before2.period === ask2.period && (before2.label === label || before2.label === stored.label) && ["symbol", "group", "tint"].every((field2) => (before2[field2] || "") === (stored[field2] || "")),
        on: !skip.has(line.category)
      };
    });
    const sending = lines2.filter((line) => line.on);
    const listed2 = new Set(lines2.map((line) => line.id));
    const gone = list.filter((x) => !listed2.has(x.id) && (wholeYear ? isYear(x.id) || isMonth(x.id) : x.id.startsWith(here)));
    const typed = ask2.beside ? [] : list.filter((x) => !x.id.startsWith("daily-"));
    const replace = new Set(ask2.replaceTyped === true ? typed.map((x) => x.id) : ask2.replace || []);
    const replaced = typed.filter((x) => replace.has(x.id));
    const total2 = (rows3) => rows3.reduce((sum3, x) => sum3 + (Number(x.amount) || 0), 0);
    const before = total2(list);
    const after = before - total2(gone) - total2(replaced) + sending.reduce((sum3, line) => sum3 + line.amount - (Number(list.find((x) => x.id === line.id)?.amount) || 0), 0);
    const used2 = new Set(sending.map((line) => line.to));
    const names = new Set(sending.flatMap((line) => [line.toLabel, line.label.replace(/, [^,]*$/, "")]).map((x) => x.toLowerCase()));
    const first = !list.some((x) => isMonth(x.id) || isYear(x.id));
    const changes = sending.some((line) => !line.same) || gone.length > 0 || replaced.length > 0;
    return {
      ok: true,
      problem: "",
      kind,
      type: ask2.type,
      title: { income: "Income", expense: "Expenses", invest: "Investments" }[ask2.type],
      first,
      year: yearId,
      name: periodName(ask2.period),
      lines: lines2,
      gone: gone.map((x) => ({ id: x.id, label: x.label, value: money(x.amount) })),
      // Entries someone typed in the same categories, which may be the same money.
      // The first time, everything typed is offered, because the same money can have any name.
      typed: typed.map((x) => ({
        id: x.id,
        label: x.label,
        value: money(x.amount),
        on: replace.has(x.id),
        likely: replace.has(x.id) || used2.has(categoryMeta(kind, x.category, "other", state2.customCategories).id) || names.has(String(x.label).trim().toLowerCase())
      })).filter((x) => x.likely || first && sending.length > 0).sort((a, b) => Number(b.likely) - Number(a.likely)),
      categories: choices.map((c) => ({ id: c.id, label: c.label, icon: c.icon || "" })),
      sum: money(cents3(total2(sending))),
      before: money(cents3(before)),
      after: money(cents3(after)),
      changes
    };
  }
  function planDailySends(state2, asks) {
    const plans = asks.map((ask2) => planDailySend(state2, ask2));
    const wrong = plans.find((plan) => !plan.ok);
    return wrong ? { ok: false, problem: wrong.problem, plans: [], changes: false } : { ok: true, problem: "", name: plans[0]?.name ?? "", plans, changes: plans.some((plan) => plan.changes) };
  }
  var unsure = (plan) => plan.ok && plan.first && plan.lines.some((x) => x.on) && plan.typed.some((x) => !x.on);
  var waitingSends = (state2, asks) => asks.filter((ask2) => !(ask2?.type === "invest" && investChosen(state2, ask2.country)) && unsure(planDailySend(state2, ask2)));
  function applyOne(state2, ask2, auto) {
    const plan = planDailySend(state2, ask2);
    if (!plan.ok) return { ok: false, message: plan.problem };
    if (!plan.changes) return { ok: false, same: true, message: "Family already has these totals." };
    if (auto && unsure(plan)) return { ok: false, message: "Check these first." };
    if (!state2.years[plan.year]) {
      const before = Object.keys(state2.years).filter((id) => id < plan.year).sort().pop();
      state2.years[plan.year] = yearAfter(plan.year, before ? state2.years[before] : null);
    }
    const year = state2.years[plan.year];
    const stamp = nowTimestamp();
    const out = /* @__PURE__ */ new Set([...plan.gone.map((x) => x.id), ...plan.typed.filter((x) => x.on).map((x) => x.id)]);
    const stepping = listFor(year, ask2.country, ask2.type).filter((x) => !fromDaily(x) && out.has(x.id));
    if (ask2.replaceTyped === true && stepping.length) {
      const key3 = `${ask2.country}:${ask2.type}`;
      year.typedBefore = { ...year.typedBefore, [key3]: [...year.typedBefore?.[key3] ?? [], ...stepping] };
    }
    const list = listFor(year, ask2.country, ask2.type).filter((x) => !out.has(x.id));
    const made = /* @__PURE__ */ new Map();
    for (const line of plan.lines.filter((x) => x.on && x.to.startsWith(NEW))) {
      if (!made.has(line.to)) {
        const parsed = parseCustomCategoryForm({ type: ask2.type, label: line.to.slice(NEW.length), customCategories: state2.customCategories });
        if (!parsed.ok) {
          made.set(line.to, ask2.type === "income" ? "income" : "other");
          line.to = made.get(line.to);
          continue;
        }
        state2.customCategories = { ...emptyCustomCategories(), ...state2.customCategories };
        state2.customCategories[ask2.type] = [...state2.customCategories[ask2.type] || [], parsed.category];
        made.set(line.to, parsed.category.id);
      }
      line.to = made.get(line.to);
    }
    for (const line of plan.lines.filter((x) => x.on && !x.same)) {
      const place = list.findIndex((x) => x.id === line.id);
      const item = {
        id: line.id,
        label: line.label,
        amount: line.amount,
        category: line.to,
        period: ask2.period,
        ...line.symbol ? { symbol: line.symbol } : {},
        ...line.group ? { group: line.group } : {},
        ...line.tint ? { tint: line.tint } : {},
        createdAt: list[place]?.createdAt || stamp,
        updatedAt: stamp
      };
      if (place < 0) list.push(item);
      else list[place] = item;
    }
    setListFor(year, ask2.country, ask2.type, list);
    totalsFollowLines(year);
    return { ok: true, plan };
  }
  function applyDailySend(state2, given) {
    const asks = (Array.isArray(given?.asks) ? given.asks : [given]).filter((ask3) => !(ask3?.type === "invest" && !ask3.beside && investChosen(state2, ask3.country)));
    if (!asks.length) return { ok: false, same: true, message: "Family already has these totals." };
    const done2 = [];
    for (const ask3 of asks) {
      const made = applyOne(state2, ask3, given.auto === true);
      if (made.ok) done2.push([ask3, made.plan]);
      else if (!made.same && !given.auto) return made;
    }
    if (!done2.length) return { ok: false, message: "Family already has these totals." };
    const [ask2, plan] = done2[0];
    const where = countryName(ask2.country);
    const parts2 = done2.map(([x, p]) => `${TYPES2[x.type]} ${p.sum}`);
    const message = given.auto ? `Daily brought ${[...new Set(done2.map(([x, p]) => `${countryName(x.country)} ${p.year}`))].join(" and ")} up to date` : done2.length === 1 ? `Sent ${plan.name} ${TYPES2[ask2.type]} from Daily to ${where}: ${plan.sum}` : `Sent ${plan.name} from Daily to ${where}: ${parts2.join(", ")}`;
    const last = state2.audit?.[0];
    if (given.auto && last?.message === message && (!last.member || last.member === ask2.member)) state2.audit = state2.audit.slice(1);
    pushAudit(state2, message);
    return { ok: true, message };
  }
  var fromDaily = (item) => String(item?.id ?? "").startsWith("daily-");

  // src/yearList.js
  var BY_ID = {
    fixed: "arrow.uturn.backward",
    family: "figure.and.child.holdinghands",
    travel: "suitcase.fill",
    health: "cross.case.fill",
    gold: "star.fill",
    silver: "star.fill",
    shopping: "bag.fill",
    restaurants: "fork.knife",
    subscriptions: "play.rectangle.fill",
    "bank-fees": "building.columns.fill",
    "cc-annual-fees": "creditcard.fill",
    "itr-filing": "doc.text.fill",
    home: "house.fill",
    education: "graduationcap.fill",
    zakat: "moon.stars.fill",
    sadaqah: "hands.sparkles.fill",
    mosque: "moon.stars.fill",
    fitrah: "hands.sparkles.fill",
    donations: "heart.fill",
    income: "arrow.down.circle.fill",
    rent: "house.fill",
    electricity: "bolt.fill",
    water: "drop.fill",
    internet: "wifi",
    phone: "phone.fill",
    utilities: "bolt.fill",
    insurance: "umbrella.fill",
    repairs: "wrench.adjustable.fill",
    supplies: "shippingbox.fill",
    tax: "doc.text.fill",
    groceries: "cart.fill",
    coffee: "cup.and.saucer.fill",
    snacks: "takeoutbag.and.cup.and.straw.fill",
    fuel: "fuelpump.fill",
    taxi: "car.side.fill",
    transit: "tram.fill",
    parking: "parkingsign",
    flight: "airplane",
    car: "car.fill",
    clothes: "tshirt.fill",
    baby: "figure.and.child.holdinghands",
    haircut: "scissors",
    gifts: "gift.fill",
    cinema: "popcorn.fill",
    sports: "figure.run",
    holidays: "beach.umbrella.fill",
    hobby: "gamecontroller.fill",
    other: "tag.fill",
    stocks: "chart.line.uptrend.xyaxis",
    "mutual-funds": "chart.pie.fill",
    etf: "chart.bar.fill",
    bonds: "doc.text.fill",
    nps: "lock.fill",
    ppf: "lock.fill",
    pf: "lock.fill",
    crypto: "chart.line.uptrend.xyaxis",
    "401k": "lock.fill",
    ira: "lock.fill",
    "roth-ira": "lock.fill",
    hsa: "cross.case.fill",
    "529-plan": "graduationcap.fill",
    "health-insurance": "cross.case.fill",
    "term-insurance": "umbrella.fill",
    "critical-illness": "umbrella.fill",
    salary: "briefcase.fill",
    cashback: "creditcard.fill",
    bonus: "star.fill",
    "crypto-profit": "chart.line.uptrend.xyaxis",
    dividends: "chart.pie.fill",
    "tax-refund": "arrow.uturn.backward",
    interest: "building.columns.fill",
    refund: "arrow.uturn.backward",
    "stocks-profit": "chart.line.uptrend.xyaxis",
    "medical-claim": "cross.case.fill",
    cash: "banknote.fill",
    investments: "chart.line.uptrend.xyaxis",
    "hdfc-sanchay-plus": "umbrella.fill",
    deposits: "lock.fill",
    wallets: "creditcard.fill",
    "gold-jewelry": "star.fill",
    "silver-jewelry": "star.fill",
    sukuk: "doc.text.fill",
    reits: "house.fill",
    pension: "lock.fill",
    inventory: "shippingbox.fill",
    "business-cash": "briefcase.fill",
    receivables: "arrow.down.circle.fill",
    "property-sale": "house.fill",
    "loans-given": "arrow.uturn.backward",
    "deposits-back": "arrow.uturn.backward",
    "animals-sale": "pawprint.fill",
    "crops-rain": "leaf.fill",
    "crops-watered": "drop.fill",
    treasure: "star.fill",
    "debt-bills": "doc.text.fill",
    "debt-loans": "building.columns.fill",
    "debt-people": "arrow.uturn.backward",
    "cash-home": "banknote.fill",
    "stock-awards": "briefcase.fill"
  };
  var WORDS = [
    [/\b(?:pets?\b|vet\b|vets\b)/i, "pawprint.fill"],
    [/\b(?:grocer|food|super)/i, "cart.fill"],
    [/\b(?:restaurant|dining|eat)/i, "fork.knife"],
    [/\b(?:fuel|gas|petrol)/i, "fuelpump.fill"],
    [/\b(?:rent|house|home|mortgage)/i, "house.fill"],
    [/\b(?:travel|trip|flight|visa)/i, "suitcase.fill"],
    [/\b(?:health|medic|doctor|pharm)/i, "cross.case.fill"],
    [/\b(?:insur)/i, "umbrella.fill"],
    [/\b(?:shop|amazon|cloth)/i, "bag.fill"],
    [/\b(?:cars?\b|auto|uber|taxi)/i, "car.fill"],
    [/\b(?:school|tutor|educat|tuition)/i, "graduationcap.fill"],
    [/\b(?:gift)/i, "gift.fill"],
    [/\b(?:zakat|mosque)/i, "moon.stars.fill"],
    [/\b(?:sadaq|charit|donat)/i, "heart.fill"],
    [/\b(?:salary|pay|work)/i, "briefcase.fill"],
    [/\b(?:subscri|netflix|stream)/i, "play.rectangle.fill"],
    [/\b(?:phone|mobile)/i, "phone.fill"],
    [/\b(?:electric|power|utilit)/i, "bolt.fill"],
    [/\b(?:invest|stock|share|fund|crypto)/i, "chart.line.uptrend.xyaxis"],
    [/\b(?:coffee|cafe)/i, "cup.and.saucer.fill"],
    [/\b(?:baby|kid|child|family)/i, "figure.and.child.holdinghands"]
  ];
  var isSymbol = (name) => typeof name === "string" && ICONS.includes(name);
  function lineSymbol(item, categoryId) {
    if (isSymbol(item?.symbol)) return item.symbol;
    const named = categoryId === "fixed" ? WORDS.find(([pattern]) => pattern.test(item?.label || ""))?.[1] || BY_ID[String(item?.label || "").trim().toLowerCase()] : "";
    if (named) return named;
    if (BY_ID[categoryId]) return BY_ID[categoryId];
    const words2 = `${item?.label || ""} ${categoryId || ""}`;
    return WORDS.find(([pattern]) => pattern.test(words2))?.[1] || "tag.fill";
  }
  var PERIOD2 = /-(\d{4}(?:-(?:0[1-9]|1[0-2]))?)-Y?[^-]*$/;
  function linePeriod(item) {
    if (typeof item?.period === "string" && /^\d{4}(-\d{2})?$/.test(item.period)) return item.period;
    if (!String(item?.id || "").startsWith("daily-")) return "";
    return PERIOD2.exec(String(item.id))?.[1] || "";
  }
  function lineTitle(item) {
    const label = String(item?.label || "Untitled");
    const period = linePeriod(item);
    const tail = period ? `, ${periodName(period)}` : "";
    return tail && label.endsWith(tail) && label.length > tail.length ? label.slice(0, -tail.length) : label;
  }
  var oneName = (name) => String(name).toLowerCase().replace(/\s&\s/g, " and ").replace(/\s+/g, " ").trim();
  function categorySections(items, fallback = () => ({ name: "Other", color: "" })) {
    const amount3 = (x) => Number(x.amount) || 0;
    const groups = /* @__PURE__ */ new Map();
    for (const item of items) {
      const typed = fallback(item) || {};
      const groupName = String(item.group || typed.name || "Other");
      const tint = item.tint || typed.color || "#6B7FA8";
      const groupKey = oneName(groupName);
      if (!groups.has(groupKey)) groups.set(groupKey, { name: groupName, tint, total: 0, cats: /* @__PURE__ */ new Map() });
      const group = groups.get(groupKey);
      const name = lineTitle(item);
      const key3 = oneName(name);
      if (!group.cats.has(key3)) group.cats.set(key3, { name, symbol: lineSymbol(item, item.category), total: 0, rows: [], typed: [] });
      const cat = group.cats.get(key3);
      cat.total += amount3(item);
      group.total += amount3(item);
      const period = linePeriod(item);
      if (!period) cat.typed.push({ id: item.id, amount: amount3(item) });
      else cat.rows.push({ id: item.id, period, name: period.length === 4 ? `Whole of ${period}` : periodName(period), amount: amount3(item) });
    }
    const all = [...groups.values()].reduce((sum3, g) => sum3 + g.total, 0);
    const newest = (a, b) => b.period > a.period ? 1 : b.period < a.period ? -1 : 0;
    return [...groups.values()].sort((a, b) => b.total - a.total || a.name.localeCompare(b.name)).map((g) => ({
      name: g.name,
      tint: g.tint,
      total: g.total,
      share: all > 0 ? g.total / all : 0,
      cats: [...g.cats.values()].sort((a, b) => b.total - a.total || a.name.localeCompare(b.name)).map((c) => ({ ...c, rows: c.rows.sort(newest) }))
    }));
  }
  function yearCompare(items, earlier, { year, thisMonth, thisYear }) {
    const amount3 = (x) => Number(x.amount) || 0;
    const spread = (rows3, id) => {
      const months = new Array(12).fill(0);
      let loose = 0;
      for (const row2 of rows3) {
        const period = linePeriod(row2);
        if (period.length === 7 && period.startsWith(`${id}-`)) months[Number(period.slice(5)) - 1] += amount3(row2);
        else loose += amount3(row2);
      }
      return { months, loose, total: rows3.reduce((sum3, x) => sum3 + amount3(x), 0), monthly: months.some((x) => x !== 0) };
    };
    const now = spread(items, year);
    const then = spread(earlier, year - 1);
    const monthly = now.monthly || !items.length && then.monthly;
    const by2 = /* @__PURE__ */ new Map();
    if (!monthly) {
      for (const [side, rows3] of [["now", items], ["before", earlier]]) for (const row2 of rows3) {
        const name = lineTitle(row2);
        const key3 = name.trim().toLowerCase();
        if (!by2.has(key3)) by2.set(key3, { name, now: 0, before: 0 });
        by2.get(key3)[side] += amount3(row2);
      }
    }
    const parts2 = [...by2.values()].sort((a, b) => Math.max(b.now, b.before) - Math.max(a.now, a.before) || a.name.localeCompare(b.name));
    const partial = year === thisYear && thisMonth < 12 && monthly && !now.loose && !then.loose;
    const beforeByNow = partial ? then.months.slice(0, thisMonth).reduce((a, b) => a + b, 0) : then.total;
    return {
      monthly,
      months: now.months,
      before: then.months,
      loose: now.loose,
      looseBefore: then.loose,
      total: now.total,
      totalBefore: then.total,
      gap: now.total - beforeByNow,
      upTo: partial ? thisMonth : 12,
      unfinished: year === thisYear ? thisMonth - 1 : -1,
      parts: parts2.length > 7 ? [...parts2.slice(0, 6), parts2.slice(6).reduce((sum3, x) => ({ ...sum3, now: sum3.now + x.now, before: sum3.before + x.before }), { name: `${parts2.length - 6} more`, now: 0, before: 0 })] : parts2
    };
  }
  function compareWords(c, year, say2) {
    const months = ["January", "February", "March", "April", "May", "June", "July", "August", "September", "October", "November", "December"];
    if (!c.totalBefore) return `Nothing to compare in ${year - 1}`;
    const when = c.upTo === 12 ? `in ${year - 1}` : c.upTo === 1 ? `in January ${year - 1}` : `from January to ${months[c.upTo - 1]} ${year - 1}`;
    return Math.abs(c.gap) < 1 ? `The same as ${when}` : `${say2(Math.abs(c.gap))} ${c.gap > 0 ? "more" : "less"} than ${when}`;
  }
  function looseWords(c, year, say2) {
    if (!c.monthly) return "";
    const said2 = [[c.loose, year], [c.looseBefore, year - 1]].filter(([x]) => Math.abs(x) >= 1).map(([x, y]) => `${say2(x)} in ${y}`);
    return said2.length ? `Not in the bars, as it has no month: ${said2.join(" and ")}.` : "";
  }

  // src/insights.js
  var HOME_COLORS = { US: "#3A7BD5", IN: "#E09A2B" };
  var MORE_COLORS = ["#2FB79A", "#7B5CC4", "#E0664C", "#C75F93", "#5B63A8", "#5F9A46", "#4F8FBF", "#6B7FA8"];
  function placeColor(homes, country) {
    if (HOME_COLORS[country]) return HOME_COLORS[country];
    const others = homes.filter((x) => !HOME_COLORS[x]);
    return MORE_COLORS[Math.max(0, others.indexOf(country)) % MORE_COLORS.length];
  }
  var homeColor = (state2, country) => placeColor(homesOf(state2), country);
  var nothingIn = (m) => !m.incomePool && !m.spendPool && !m.savings && !m.investPool;
  var MOST_CHANGE = 1e3;
  function yearOverYear(state2, yearId) {
    const years = Object.keys(state2.years).sort();
    const idx = years.indexOf(String(yearId));
    if (idx <= 0) return null;
    const cur = yearMetrics(state2.years[years[idx]]);
    const prev = yearMetrics(state2.years[years[idx - 1]]);
    const empty = nothingIn(cur);
    const delta = (a, b) => {
      if (empty) return null;
      const cur2 = Number(a);
      const prev2 = Number(b);
      if (!Number.isFinite(cur2) || !Number.isFinite(prev2)) return null;
      if (prev2 === 0) {
        if (cur2 === 0) return 0;
        return cur2 > 0 ? 100 : -100;
      }
      const change = (cur2 - prev2) / Math.abs(prev2) * 100;
      return Math.abs(change) >= MOST_CHANGE ? null : change;
    };
    const savingsRateOf = (m) => {
      const income = m.incomePool;
      if (!(income > 0) || !Number.isFinite(m.savings)) return null;
      const rate = m.savings / income * 100;
      return Number.isFinite(rate) ? rate : null;
    };
    const expenseRateOf = (m) => {
      const income = m.incomePool;
      const spent = m.spendPool;
      if (!(income > 0) || !Number.isFinite(spent)) return null;
      const rate = spent / income * 100;
      return Number.isFinite(rate) ? rate : null;
    };
    const investRateOf = (m) => {
      const income = m.incomePool;
      if (!(income > 0) || !Number.isFinite(m.investPool)) return null;
      const rate = m.investPool / income * 100;
      return Number.isFinite(rate) ? rate : null;
    };
    const givingRateOf = (m) => {
      const income = m.incomePool;
      if (!(income > 0) || !Number.isFinite(m.givingUsd)) return null;
      const rate = m.givingUsd / income * 100;
      return Number.isFinite(rate) ? rate : null;
    };
    const curRate = savingsRateOf(cur);
    const prevRate = savingsRateOf(prev);
    const curExpenseRate = expenseRateOf(cur);
    const prevExpenseRate = expenseRateOf(prev);
    const curInvestRate = investRateOf(cur);
    const prevInvestRate = investRateOf(prev);
    const curGivingRate = givingRateOf(cur);
    const prevGivingRate = givingRateOf(prev);
    const indiaIncomePct = delta(cur.incomeUsd, prev.incomeUsd);
    const usaSavingsPct = delta(cur.usaSavings, prev.usaSavings);
    const snapshotParts = [indiaIncomePct, usaSavingsPct].filter((v) => Number.isFinite(v));
    const snapshotPct = snapshotParts.length ? snapshotParts.reduce((a, b) => a + b, 0) / snapshotParts.length : null;
    const homes = Object.fromEntries(homesOf(state2).map((country) => {
      const [now, before] = [homeMetrics(cur, country), homeMetrics(prev, country)];
      return [country, {
        income: delta(now.incomeUsd, before.incomeUsd),
        expense: delta(now.expenseUsd, before.expenseUsd),
        savings: delta(now.savings, before.savings),
        invest: delta(now.investUsd, before.investUsd)
      }];
    }));
    return {
      homes,
      prevYear: years[idx - 1],
      indiaPct: delta(cur.indiaUsd, prev.indiaUsd),
      usaPct: delta(cur.usa, prev.usa),
      spentPct: delta(cur.spendPool, prev.spendPool),
      incomePct: delta(
        cur.incomePool,
        prev.incomePool
      ),
      indiaIncomePct,
      usaSavingsPct,
      snapshotPct,
      zakatPct: delta(cur.zakatUsd, prev.zakatUsd),
      sadaqahPct: delta(cur.sadaqahUsd, prev.sadaqahUsd),
      mosquePct: delta(cur.mosqueUsd, prev.mosqueUsd),
      fitrahPct: delta(cur.fitrahUsd, prev.fitrahUsd),
      donationsPct: delta(cur.donationsUsd, prev.donationsUsd),
      givingPct: delta(cur.givingUsd, prev.givingUsd),
      savingsPct: delta(cur.savings, prev.savings),
      savingsRatePct: curRate == null || prevRate == null ? null : delta(curRate, prevRate),
      expenseRatePct: curExpenseRate == null || prevExpenseRate == null ? null : delta(curExpenseRate, prevExpenseRate),
      investPct: delta(cur.investPool, prev.investPool),
      investRatePct: curInvestRate == null || prevInvestRate == null ? null : delta(curInvestRate, prevInvestRate),
      givingRatePct: curGivingRate == null || prevGivingRate == null ? null : delta(curGivingRate, prevGivingRate),
      indiaSavingsPct: delta(cur.indiaSavings, prev.indiaSavings),
      usaIncomePct: delta(cur.usaIncomeUsd, prev.usaIncomeUsd),
      indiaInvestPct: delta(cur.indiaInvestUsd, prev.indiaInvestUsd),
      usaInvestPct: delta(cur.usaInvest, prev.usaInvest),
      netPct: delta(cur.net, prev.net)
    };
  }
  var RENT = /\b(rent|mortgage|housing)\b/i;
  var isRent = (item) => ["rent", "housing", "mortgage"].includes(item?.category) || RENT.test(String(item?.label || ""));
  function topDrivers(year, limit = 3, country = "IN") {
    const spent = homeMetrics(yearMetrics(year), country).expense;
    return [...listFor(year, country, "expense")].sort((a, b) => b.amount - a.amount).slice(0, limit).map((item) => ({
      ...item,
      share: pct(item.amount, spent),
      categoryId: item.category || "other",
      category: categoryMap[item.category] || categoryMap.other
    }));
  }
  function topByCategory(year, country, { categories = 8, lines: lines2 = 3, fallback } = {}) {
    const items = listFor(year, country, "expense").filter((item) => !isRent(item));
    return categorySections(items, fallback).flatMap((group) => group.cats.map((cat) => ({
      name: cat.name,
      symbol: cat.symbol,
      color: group.tint,
      total: cat.total,
      lines: [...cat.rows, ...cat.typed.map((x) => ({ ...x, name: "Added in Family" }))].filter((x) => x.amount > 0).sort((a, b) => b.amount - a.amount).slice(0, lines2)
    }))).filter((cat) => cat.lines.length).sort((a, b) => b.lines[0].amount - a.lines[0].amount || a.name.localeCompare(b.name)).slice(0, categories);
  }
  function categoryBreakdown(year, country = "IN", customCategories = null) {
    const metaOf = (id) => customCategories ? categoryMeta(kindFor(country, "expense"), id, "other", customCategories) : categoryMap[id] || categoryMap.other;
    const spent = homeMetrics(yearMetrics(year), country).expense;
    const buckets = {};
    listFor(year, country, "expense").forEach((item) => {
      const given = item.category || guessCategory(item.label || "") || "other";
      const id = customCategories ? metaOf(given).id : given;
      buckets[id] = (buckets[id] || 0) + (Number(item.amount) || 0);
    });
    return Object.entries(buckets).map(([id, amount3]) => ({
      id,
      amount: amount3,
      share: pct(amount3, spent),
      meta: metaOf(id)
    })).sort((a, b) => b.amount - a.amount);
  }
  function moneyAllocation(year) {
    const m = yearMetrics(year);
    const expenses = m.spendPool;
    return [
      { id: "expenses", label: "Expenses", amount: expenses, color: "#E0664C" },
      { id: "invest", label: "Investments", amount: m.investPool, color: "#7B5CC4" },
      { id: "net", label: "Net cash", amount: Math.max(m.net, 0), color: "#2FB79A" }
    ].filter((x) => x.amount > 0);
  }
  function wealthMix(year) {
    const m = yearMetrics(year);
    return [
      { id: "usa-save", label: "USA net", amount: Math.max(m.usaSavings, 0), color: "#2FB79A" },
      { id: "india-save", label: "India net", amount: Math.max(m.indiaSavings, 0), color: "#E09A2B" },
      { id: "india-invest", label: "India invest", amount: m.indiaInvestUsd, color: "#C75F93" },
      { id: "usa-invest", label: "USA invest", amount: m.usaInvest, color: "#3A7BD5" },
      ...m.more.flatMap((home, i) => [
        { id: `${home.country}-save`, label: `${homeName(home.country)} net`, amount: Math.max(home.savings, 0), color: MORE_COLORS[(2 * i + 1) % MORE_COLORS.length] },
        { id: `${home.country}-invest`, label: `${homeName(home.country)} invest`, amount: home.investUsd, color: MORE_COLORS[(2 * i + 4) % MORE_COLORS.length] }
      ])
    ].filter((x) => x.amount > 0);
  }
  function savingsRate(year) {
    const m = yearMetrics(year);
    const incomeTotal = m.incomePool;
    if (!(incomeTotal > 0) || !Number.isFinite(m.savings)) return null;
    const rate = m.savings / incomeTotal * 100;
    return Number.isFinite(rate) ? rate : null;
  }
  function expenseRate(year) {
    const m = yearMetrics(year);
    const incomeTotal = m.incomePool;
    const spent = m.spendPool;
    if (!(incomeTotal > 0) || !Number.isFinite(spent)) return null;
    const rate = spent / incomeTotal * 100;
    return Number.isFinite(rate) ? rate : null;
  }
  function investRate(year) {
    const m = yearMetrics(year);
    const incomeTotal = m.incomePool;
    if (!(incomeTotal > 0) || !Number.isFinite(m.investPool)) return null;
    const rate = m.investPool / incomeTotal * 100;
    return Number.isFinite(rate) ? rate : null;
  }
  function givingRate(year) {
    const m = yearMetrics(year);
    const incomeTotal = m.incomePool;
    if (!(incomeTotal > 0) || !Number.isFinite(m.givingUsd)) return null;
    const rate = m.givingUsd / incomeTotal * 100;
    return Number.isFinite(rate) ? rate : null;
  }
  function insightNarrative(state2, yearId) {
    const yoy = yearOverYear(state2, yearId);
    if (!yoy) {
      return "Add an earlier year to see how this year compares.";
    }
    if (nothingIn(yearMetrics(state2.years[String(yearId)]))) return `Nothing has been added to ${yearId} yet.`;
    const word3 = (pct2) => pct2 >= 0 ? "up" : "down";
    const abs = (pct2) => Math.abs(pct2).toFixed(0);
    const { usa, india, more } = placesOf(state2);
    const candidates = [
      ...india ? [{ key: "India spend", pct: yoy.indiaPct }] : [],
      ...usa ? [{ key: "USA spend", pct: yoy.usaPct }] : [],
      ...more.map((x) => ({ key: `${homeName(x)} spend`, pct: yoy.homes[x].expense })),
      { key: "savings", pct: yoy.savingsPct },
      { key: "giving", pct: yoy.givingPct }
    ].filter((c) => Number.isFinite(c.pct));
    if (!candidates.length) {
      return `${yoy.prevYear} has too little in it to compare with.`;
    }
    candidates.sort((a, b) => Math.abs(b.pct) - Math.abs(a.pct));
    const top2 = candidates[0];
    const second = candidates[1];
    if (second && Math.abs(second.pct) >= 5) {
      return `Compared with ${yoy.prevYear}, ${top2.key} is ${word3(top2.pct)} ${abs(top2.pct)}% and ${second.key} is ${word3(second.pct)} ${abs(second.pct)}%.`;
    }
    return `Compared with ${yoy.prevYear}, ${top2.key} is ${word3(top2.pct)} ${abs(top2.pct)}%.`;
  }

  // lib/assistant/ledgerTools.js
  function resolveLedgerYearId(ledger, yearId) {
    const ledgerYears = ledger && typeof ledger.years === "object" && ledger.years && !Array.isArray(ledger.years) ? ledger.years : {};
    const active = typeof ledger?.activeYear === "string" && ledger.activeYear.trim() ? ledger.activeYear.trim() : Object.keys(ledgerYears).sort().at(-1) || "";
    const wanted = String(yearId || active || "").trim();
    if (wanted && ledgerYears[wanted]) return wanted;
    if (active && ledgerYears[active]) return active;
    const ids = Object.keys(ledgerYears).sort();
    return ids.at(-1) || wanted || active;
  }

  // lib/assistant/voiceLocales.js
  var VOICE_LOCALE_IDS = [
    "en-US",
    "en-GB",
    "hi-IN",
    "te-IN",
    "kn-IN",
    "ta-IN",
    "ur-IN",
    "ar-SA"
  ];
  var DEFAULT_VOICE_LOCALE_ID = "en-US";
  var CATALOG = {
    "en-US": {
      id: "en-US",
      label: "English (US)",
      nativeLabel: "English (US)",
      replyLanguage: "English",
      accent: "clear American (USA) accent",
      sttLanguage: "en",
      ttsLanguage: "en",
      languageHint: "en"
    },
    "en-GB": {
      id: "en-GB",
      label: "English (UK)",
      nativeLabel: "English (UK)",
      replyLanguage: "English",
      accent: "clear British (UK) accent",
      sttLanguage: "en",
      ttsLanguage: "en",
      languageHint: "en"
    },
    "hi-IN": {
      id: "hi-IN",
      label: "Hindi",
      nativeLabel: "हिन्दी",
      replyLanguage: "Hindi",
      accent: "natural Indian Hindi accent",
      sttLanguage: "hi",
      ttsLanguage: "hi",
      languageHint: "hi"
    },
    "te-IN": {
      id: "te-IN",
      label: "Telugu",
      nativeLabel: "తెలుగు",
      replyLanguage: "Telugu",
      accent: "natural Indian Telugu accent",
      sttLanguage: "te",
      ttsLanguage: "te",
      languageHint: "te"
    },
    "kn-IN": {
      id: "kn-IN",
      label: "Kannada",
      nativeLabel: "ಕನ್ನಡ",
      replyLanguage: "Kannada",
      accent: "natural Indian Kannada accent",
      sttLanguage: "kn",
      ttsLanguage: "kn",
      languageHint: "kn"
    },
    "ta-IN": {
      id: "ta-IN",
      label: "Tamil",
      nativeLabel: "தமிழ்",
      replyLanguage: "Tamil",
      accent: "natural Indian Tamil accent",
      sttLanguage: "ta",
      ttsLanguage: "ta",
      languageHint: "ta"
    },
    "ur-IN": {
      id: "ur-IN",
      label: "Urdu",
      nativeLabel: "اردو",
      replyLanguage: "Urdu",
      accent: "natural Indian Urdu accent",
      sttLanguage: "ur",
      ttsLanguage: "ur",
      languageHint: "ur"
    },
    "ar-SA": {
      id: "ar-SA",
      label: "Arabic",
      nativeLabel: "العربية",
      replyLanguage: "Arabic",
      accent: "clear Modern Standard Arabic accent",
      sttLanguage: "ar",
      ttsLanguage: "ar",
      languageHint: "ar-SA"
    }
  };
  function isVoiceLocaleId(value) {
    return typeof value === "string" && VOICE_LOCALE_IDS.includes(value);
  }
  function sanitizeEnabledVoiceLocales(input) {
    if (input === void 0 || input === null) return [...VOICE_LOCALE_IDS];
    if (!Array.isArray(input)) return [DEFAULT_VOICE_LOCALE_ID];
    const seen = /* @__PURE__ */ new Set();
    const out = [];
    for (const item of input) {
      if (!isVoiceLocaleId(item) || seen.has(item)) continue;
      seen.add(item);
      out.push(item);
    }
    return out.length > 0 ? out : [DEFAULT_VOICE_LOCALE_ID];
  }
  function listPublicVoiceLocales(enabled) {
    return sanitizeEnabledVoiceLocales([...enabled]).map((id) => {
      const locale = CATALOG[id];
      return { id: locale.id, label: locale.label, nativeLabel: locale.nativeLabel };
    });
  }

  // lib/assistant/policy.js
  var CHAT_VOICE_LOCALES = [...VOICE_LOCALE_IDS];
  var ROLE_CAP_KEYS = [
    "ask",
    "add",
    "edit",
    "delete",
    "categories",
    "escalate",
    "ledgerOps",
    "ownerAdmin"
  ];
  var EMPTY_ROLE_CAPS = Object.fromEntries(ROLE_CAP_KEYS.map((k) => [k, false]));
  function defaultRoleCaps({ owner = false, editor = false, contributor = false, viewer = false } = {}) {
    return {
      owner: {
        ...EMPTY_ROLE_CAPS,
        ask: true,
        add: true,
        edit: true,
        delete: true,
        categories: true,
        // Owners receive handoffs in the inbox — they do not escalate to themselves.
        escalate: false,
        ledgerOps: true,
        ownerAdmin: true,
        ...owner
      },
      editor: {
        ...EMPTY_ROLE_CAPS,
        ask: true,
        add: true,
        escalate: true,
        ledgerOps: true,
        ...editor
      },
      // Looks at Family like a Viewer; what they add goes in their own Daily.
      contributor: {
        ...EMPTY_ROLE_CAPS,
        ask: true,
        escalate: true,
        ...contributor
      },
      viewer: {
        ...EMPTY_ROLE_CAPS,
        ask: true,
        escalate: true,
        ...viewer
      }
    };
  }
  var CLAUDE_MODELS = [
    ["claude-opus-5-5", "Opus 5.5, the best answers for the price"],
    ["claude-fable-5-2", "Fable 5.2, the most capable, costs twice Opus"],
    ["claude-fable-5-1", "Fable 5.1, earlier Fable"],
    ["claude-fable-5", "Fable 5, earlier Fable"],
    ["claude-opus-5", "Opus 5, earlier Opus"],
    ["claude-opus-4-8", "Opus 4.8, earlier Opus"],
    ["claude-opus-4-7", "Opus 4.7, earlier Opus"],
    ["claude-opus-4-6", "Opus 4.6, earlier Opus"],
    ["claude-sonnet-5-5", "Sonnet 5.5, half the price of Opus"],
    ["claude-sonnet-5", "Sonnet 5, earlier Sonnet"],
    ["claude-sonnet-4-6", "Sonnet 4.6, earlier Sonnet"],
    ["claude-haiku-5-5", "Haiku 5.5, the cheapest"]
  ];
  var DEFAULT_CLAUDE_MODEL = CLAUDE_MODELS[0][0];
  var GROK_MODELS = [
    ["grok-4.7", "Grok 4.7, the most capable"],
    ["grok-4.6", "Grok 4.6, made for code"],
    ["grok-4.5", "Grok 4.5, earlier Grok"]
  ];
  var DEFAULT_GROK_MODEL = GROK_MODELS[0][0];
  var DEFAULT_ASSISTANT_POLICY = {
    enableAssistant: true,
    enableChatLlm: false,
    enableVoicePtt: false,
    enableVoiceS2s: false,
    enableLiveReplyInbox: true,
    chatShowSuggestions: true,
    chatOfferLiveAgent: true,
    chatMaxQuestionsPerMember: 40,
    chatMaxLlmPerMember: 10,
    chatMaxLiveSessionsPerMember: 5,
    chatMaxVoiceTurnsPerMember: 12,
    chatMaxVoiceRealtimeSessionsPerMember: 3,
    chatMaxVoiceRealtimeMinutesPerMember: 10,
    chatRateWindowHours: 24,
    chatProvider: "grok",
    /** When the first service cannot answer, ask the other one. */
    chatFallbackEnabled: true,
    chatLlmModel: "",
    chatClaudeModel: "",
    voiceSttModel: "",
    voiceTtsVoiceId: "",
    voiceRealtimeModel: "",
    chatVoiceLocalesEnabled: [...CHAT_VOICE_LOCALES],
    chatVoiceLocaleDefault: DEFAULT_VOICE_LOCALE_ID,
    roleDefaults: defaultRoleCaps(),
    memberOverrides: {},
    incidentMode: false,
    incidentMessage: "Something is being fixed. The assistant can do less for now.",
    maintenanceMode: false,
    maintenanceMessage: "Barakah is being looked after right now. The assistant may do less for a while.",
    alertEmailEnabled: true,
    alertEmailLiveAgent: true,
    alertEmailQuotaHit: true,
    alertEmailFailedWrite: true
  };

  // lib/assistant/ledgerWrite.js
  var LEDGER_OPS_ACTIONS = /* @__PURE__ */ new Set([
    "year_add",
    "year_delete",
    "year_switch",
    "fx_set",
    "fx_fetch",
    "fx_freeze",
    "zakat_asset_add",
    "zakat_asset_edit",
    "zakat_asset_delete",
    "bring_from_prior",
    "invest_target_set"
  ]);
  var WRITE_INTENT_ACTIONS = /* @__PURE__ */ new Set([
    "txn_add",
    "txn_edit",
    "txn_delete",
    "category_add",
    "category_remove",
    ...LEDGER_OPS_ACTIONS
  ]);
  var kindsOf = (state2) => homesOf(state2).flatMap((country) => LIST_TYPES.map((type) => kindFor(country, type)));
  var LIST_NAMES = { expense: "expenses", income: "income", fixed: "fixed costs", invest: "investments" };
  function noRupees(state2) {
    const kept = normalizeState(state2), money = currenciesOf(kept).filter((code2) => code2 !== "USD");
    if (placesOf(kept).india || JSON.stringify(state2).includes('"INR"')) return "";
    return money.length ? `Your household's own rates, for ${money.map((code2) => MONEY.get(code2).name).join(" and ")}, are set in **Currencies and rates**. On the website, open Settings. In the iPhone app, tap your profile button at the top. I can't change those from here.` : "Your household keeps only US dollars, so there is no exchange rate to set.";
  }
  function kindName(kind) {
    const { country, type } = kindParts(kind);
    return `${homeName(country)} ${LIST_NAMES[type]}`;
  }
  var moneyOf = (kind) => MONEY.get(currencyOf(kindParts(kind).country));
  function formatTxnAmount(kind, amount3) {
    const { code: code2, symbol, digits } = moneyOf(kind);
    const n = Number(amount3) || 0, whole2 = Number.isInteger(n) || !digits;
    return `${symbol}${n.toLocaleString(code2 === "INR" ? "en-IN" : "en-US", { minimumFractionDigits: whole2 ? 0 : digits, maximumFractionDigits: whole2 ? 0 : digits })}`;
  }
  var categoryName = (kind, id, custom) => categoryMeta(kind, id, "other", custom)?.label || "Other";
  function describeTxnLine(kind, row2, yearId, customCategories) {
    return `${row2.label}, ${formatTxnAmount(kind, row2.amount)} (${kindName(kind)}, ${yearId}, ${categoryName(kind, row2.category, customCategories)})`;
  }
  var CATEGORY_LISTS = {
    expense: "expense categories",
    income: "income categories",
    invest: "investment categories",
    fixed: "fixed cost categories",
    zakat: "zakat categories"
  };
  function countCategoryUse(state2, bucket, id) {
    return Object.values(state2.years || {}).reduce((total2, year) => {
      const rows3 = bucket === "zakat" ? year.zakatAssets || [] : kindsOf(state2).filter((k) => kindToCategoryBucket(k) === bucket).flatMap((k) => txnListForKind(k, year) || []);
      return total2 + rows3.filter((r) => r?.category === id).length;
    }, 0);
  }
  function txnCardDetails(title, kind, yearId, { before = null, after = null, custom, homes = [] }) {
    const shown2 = after || before;
    const row2 = (label, read) => {
      const value = read(shown2);
      const old = before && after ? read(before) : value;
      return { label, value, ...old !== value ? { was: old } : {} };
    };
    const { type } = kindParts(kind);
    const same3 = [...homes].sort((a, b) => (b === "IN") - (a === "IN")).map((country) => kindFor(country, type));
    return {
      title,
      rows: [
        row2("Description", (r) => String(r.label || "")),
        row2("Amount", (r) => formatTxnAmount(kind, r.amount)),
        row2("Category", (r) => categoryName(kind, r.category, custom)),
        { label: "Where", value: `${kindName(kind)}, ${yearId}` }
      ],
      ...after ? {
        form: [
          { name: "label", label: "Description", type: "text", value: after.label },
          { name: "amount", label: "Amount", type: "number", value: after.amount },
          // Only a new line can still move to the other home.
          ...before || same3.length < 2 ? [] : [{
            name: "kind",
            label: "Home",
            type: "select",
            value: kind,
            options: same3.map((k) => ({ id: k, label: `${homeName(kindParts(k).country)} (${moneyOf(k).symbol.trim()})` }))
          }],
          {
            name: "category",
            label: "Category",
            type: "select",
            value: after.category,
            options: categoriesForKind(kind, custom).map((c) => ({ id: c.id, label: c.label }))
          }
        ]
      } : {}
    };
  }
  function editedItem(parsed, payload, existing) {
    return payload.category == null ? { ...parsed.item, category: existing.category } : parsed.item;
  }
  function txnListForKind(kind, year) {
    return year && typeof year === "object" ? listOfKind(year, kind) : null;
  }
  function normalizePayload(intent) {
    return intent?.payload && typeof intent.payload === "object" && !Array.isArray(intent.payload) ? intent.payload : {};
  }
  function isBuiltinCategoryId(bucket, categoryId) {
    const id = String(categoryId || "").trim();
    if (!id) return true;
    return builtinCategoriesForKind(bucket).some((c) => c.id === id);
  }
  function sortedYearIds(state2) {
    return Object.keys(state2.years || {}).sort((a, b) => Number(a) - Number(b));
  }
  function yearNum(id) {
    const n = Number(String(id || "").slice(0, 4));
    return Number.isFinite(n) ? n : null;
  }
  function parseYearId(raw) {
    const y = String(raw || "").trim();
    if (!/^\d{4}$/.test(y) || Number(y) < 2e3 || Number(y) > 2100) return { ok: false, error: "Give a year from 2000 to 2100." };
    return { ok: true, yearId: y };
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
  function keepUnmentioned(row2, patch) {
    const said2 = Object.fromEntries(Object.entries(patch).filter(([, value]) => value !== void 0));
    const { label, currency, country, notes, counts } = row2;
    const sameAmount = Number(said2.amount) === Number(row2.amount);
    return { ...sameAmount ? row2 : { label, currency, country, notes, counts }, ...said2 };
  }
  function upsertZakatAssetRow(year, changes) {
    const list = zakatAssetsList(year);
    const category = String(changes.category || "").trim();
    const before = changes.another === true ? void 0 : list.find((r) => changes.id && r.id === changes.id) || list.find((r) => r.category === category);
    const patch = before ? keepUnmentioned(before, changes) : changes;
    if (!category) return { ok: false, error: "Zakat category required" };
    const said2 = String(patch.currency || "USD").toUpperCase();
    const currency = MONEY.has(said2) ? said2 : "USD";
    const country = isHome(patch.country) ? patch.country : "US";
    let idx = -1;
    if (patch.id) idx = list.findIndex((r) => r.id === patch.id);
    if (idx < 0 && changes.another !== true) idx = list.findIndex((r) => r.category === category);
    const grams = Number(patch.grams);
    const liveRate = Number(patch.liveRatePerGram);
    const adjRaw = patch.adjustedRatePerGram;
    const adjNum = Number(adjRaw);
    const pctRaw = Number(patch.adjustPercent);
    const karat = zakatMetal(category) === "gold" ? normalizeGoldKarat(patch.karat || "24") : "";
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
      adjustedRatePerGram: adjRaw === null || adjRaw === void 0 || adjRaw === "" || !Number.isFinite(adjNum) ? null : adjNum,
      adjustPercent: Number.isFinite(pctRaw) && pctRaw >= 0 && pctRaw <= 100 ? pctRaw : null,
      karat,
      counts: zakatCounts(patch.counts)
    };
    if (idx >= 0) {
      const { ownPrice: _price, newGrams: _fresh, ...was } = list[idx];
      list[idx] = { ...was, ...next, ...metalExtras(patch, category) };
    } else list.push({ ...next, ...metalExtras(patch, category) });
    const row2 = list[idx >= 0 ? idx : list.length - 1];
    for (const [key3, value] of [["taxPct", AFTER_TAX.has(category) ? zakatTax(patch.taxPct) : null], ["penaltyPct", AFTER_TAX.has(category) ? zakatPenalty(patch.penaltyPct) : null]]) {
      if (value === null) delete row2[key3];
      else row2[key3] = value;
    }
    return { ok: true, row: row2 };
  }
  function broughtWord(kind, n) {
    const parts2 = kindParts(kind);
    const type = { expense: "expense", income: "income", invest: "investment", fixed: "fixed cost" }[parts2?.type] || "";
    const noun = type === "investment" || type === "fixed cost" ? `${type}${n === 1 ? "" : "s"}` : `${type ? `${type} ` : ""}${n === 1 ? "transaction" : "transactions"}`;
    return parts2 ? `${noun} in ${inHome(parts2.country)}` : noun;
  }
  function validateLedgerOpsIntent(action, intent, { state: state2, payload, yearId, year }) {
    if (action.startsWith("zakat_") && year?.zakatFrozen) return { ok: false, error: ZAKAT_FROZEN(yearId) };
    if (action === "year_switch") {
      const target = parseYearId(payload.yearId || intent.yearId);
      if (!target.ok) return target;
      if (!state2.years[target.yearId]) return { ok: false, error: "Year not found" };
      return { ok: true, preview: `Switch to ${target.yearId}` };
    }
    if (action === "year_add") {
      const parsed = parseYearId(payload.yearId);
      if (!parsed.ok) return parsed;
      if (state2.years[parsed.yearId]) {
        return { ok: true, preview: `Switch to ${parsed.yearId}, which you already have` };
      }
      return { ok: true, preview: `Add the year ${parsed.yearId}` };
    }
    if (action === "year_delete") {
      const ids = sortedYearIds(state2);
      if (ids.length <= 1) return { ok: false, error: "Keep at least one year" };
      const parsed = parseYearId(payload.yearId || yearId || state2.activeYear);
      if (!parsed.ok) return parsed;
      if (!state2.years[parsed.yearId]) return { ok: false, error: "Year not found" };
      return { ok: true, preview: `Delete year ${parsed.yearId}${state2.years[parsed.yearId].zakatFrozen ? ". Its frozen Zakat goes too" : ""}` };
    }
    if (action === "fx_set") {
      if (!year) return { ok: false, error: "Year not found" };
      if (noRupees(state2)) return { ok: false, error: noRupees(state2) };
      if (year.fxFrozen) return { ok: false, error: "This year's exchange rate is frozen" };
      const rate = Number(Number(payload.fxRate).toFixed(4));
      const oldRate = Number(year.summary?.fxRate) || 0;
      if (!Number.isFinite(rate) || rate <= 0) return { ok: false, error: "The exchange rate must be more than 0" };
      return {
        ok: true,
        preview: `Set the ${yearId} exchange rate to ₹${rate} for $1`,
        details: {
          title: "Set exchange rate",
          rows: [
            { label: "₹ for $1", value: String(rate), ...oldRate && oldRate !== rate ? { was: String(oldRate) } : {} },
            { label: "Year", value: yearId }
          ],
          form: [{ name: "fxRate", label: "Rupees for one dollar", type: "number", value: rate }]
        }
      };
    }
    if (action === "fx_fetch") {
      if (!year) return { ok: false, error: "Year not found" };
      if (noRupees(state2)) return { ok: false, error: noRupees(state2) };
      if (year.fxFrozen) return { ok: false, error: "This year's exchange rate is frozen" };
      if (!canFetchLiveFx(yearId)) {
        return { ok: false, error: "Today's rate can only be looked up for this year or later" };
      }
      return {
        ok: true,
        preview: `Update the ${yearId} exchange rate to the latest one`,
        details: {
          title: "Update exchange rate",
          rows: [
            { label: "₹ for $1", value: "Latest published rate", was: String(Number(year.summary?.fxRate) || 0) },
            { label: "Year", value: yearId }
          ]
        }
      };
    }
    if (action === "fx_freeze") {
      if (!year) return { ok: false, error: "Year not found" };
      if (typeof payload.frozen !== "boolean") {
        return { ok: false, error: "frozen must be true or false" };
      }
      const next = payload.frozen;
      return {
        ok: true,
        preview: next ? `Freeze the ${yearId} exchange rate` : `Unfreeze the ${yearId} exchange rate`,
        details: {
          title: next ? "Freeze exchange rate" : "Unfreeze exchange rate",
          rows: [
            ...homesOf(state2).includes("IN") ? [{ label: "₹ for $1", value: String(Number(year.summary?.fxRate) || 0) }] : [],
            { label: "Year", value: yearId },
            { label: "Effect", value: next ? "The rate can't change until you unfreeze it" : "The rate can be changed again" }
          ]
        }
      };
    }
    if (action === "invest_target_set") {
      if (!year) return { ok: false, error: "Year not found" };
      const inr2 = Number(payload.monthlyInvestInr);
      const usd2 = Number(payload.monthlyInvestUsd);
      if (payload.monthlyInvestInr != null && (!Number.isFinite(inr2) || inr2 < 0) || payload.monthlyInvestUsd != null && (!Number.isFinite(usd2) || usd2 < 0)) {
        return { ok: false, error: "Invest targets must be non-negative numbers" };
      }
      if (payload.country != null && (!homesOf(state2).includes(payload.country) || !(Number(payload.amount) >= 0) || !Number.isFinite(Number(payload.amount)))) {
        return { ok: false, error: "That target could not be read" };
      }
      return { ok: true, preview: `Set investment targets for ${yearId}` };
    }
    if (action === "bring_from_prior") {
      if (!year) return { ok: false, error: "Year not found" };
      const kind = String(intent.kind || payload.kind || "").trim();
      if (!kindsOf(state2).includes(kind)) {
        return { ok: false, error: "Invalid transaction kind" };
      }
      const sourceYearId = String(payload.sourceYearId || "").trim();
      if (!sourceYearId) return { ok: false, error: "Source year required" };
      const sourceYear = state2.years[sourceYearId];
      if (!sourceYear) return { ok: false, error: "Source year not found" };
      const targetN = yearNum(yearId);
      const sourceN = yearNum(sourceYearId);
      if (targetN == null || sourceN == null || sourceN >= targetN) {
        return { ok: false, error: "Source year must be before target year" };
      }
      const sourceList = txnListForKind(kind, sourceYear) || [];
      const targetList = txnListForKind(kind, year) || [];
      const lineIds = Array.isArray(payload.lineIds) ? payload.lineIds.map(String) : sourceList.map((r) => String(r.id));
      const checked = sourceList.filter((r) => lineIds.includes(String(r.id)));
      const { importable } = filterNewTxnLines(checked, targetList);
      return {
        ok: true,
        preview: `Bring ${importable.length} ${broughtWord(kind, importable.length)} from ${sourceYearId} into ${yearId}`
      };
    }
    if (action === "zakat_asset_add" || action === "zakat_asset_edit") {
      if (!year) return { ok: false, error: "Year not found" };
      const category = String(payload.category || "").trim();
      if (!category) return { ok: false, error: "Zakat category required" };
      if (action === "zakat_asset_add" && payload.another !== true && findZakatAsset(year, { category })) {
        return { ok: false, error: "Zakat asset already exists for this category" };
      }
      if (action === "zakat_asset_edit") {
        const existing = findZakatAsset(year, {
          id: String(payload.id || "").trim(),
          category
        });
        if (!existing) return { ok: false, error: "Zakat asset not found" };
      }
      const amount3 = Number(payload.amount);
      if (!Number.isFinite(amount3) || amount3 < 0) {
        return { ok: false, error: "Amount must be a non-negative number" };
      }
      const label = String(payload.label || category).trim() || category;
      return {
        ok: true,
        preview: `${action === "zakat_asset_add" ? "Add" : "Edit"} zakat asset: ${label}`
      };
    }
    if (action === "zakat_asset_delete") {
      if (!year) return { ok: false, error: "Year not found" };
      const existing = findZakatAsset(year, {
        id: String(payload.id || "").trim(),
        category: String(payload.category || "").trim()
      });
      if (!existing) return { ok: false, error: "Zakat asset not found" };
      return {
        ok: true,
        preview: `Delete zakat asset: ${existing.label || existing.category}`
      };
    }
    return { ok: false, error: "Invalid intent" };
  }
  function validateWriteIntent(intent, { ledger = {} } = {}) {
    if (!intent || typeof intent !== "object") {
      return { ok: false, error: "Invalid intent" };
    }
    const action = String(intent.action || "").trim();
    if (!WRITE_INTENT_ACTIONS.has(action)) {
      return { ok: false, error: "Unknown write action" };
    }
    const payload = normalizePayload(intent);
    const state2 = normalizeState(ledger);
    const yearId = resolveLedgerYearId(state2, intent.yearId);
    const year = state2.years?.[yearId];
    if (LEDGER_OPS_ACTIONS.has(action)) {
      return validateLedgerOpsIntent(action, intent, { state: state2, payload, yearId, year });
    }
    if (action === "txn_add" || action === "txn_edit" || action === "txn_delete") {
      const kind = String(intent.kind || payload.kind || "expense").trim();
      if (!kindsOf(state2).includes(kind)) {
        return { ok: false, error: "Invalid transaction kind" };
      }
      if (!year) return { ok: false, error: "Year not found" };
      const list = txnListForKind(kind, year);
      if (!list) return { ok: false, error: "Invalid transaction list" };
      if (action === "txn_add") {
        const parsed2 = parseTxnAddForm({
          label: payload.label,
          category: payload.category,
          amount: payload.amount,
          kind,
          customCategories: state2.customCategories
        });
        if (!parsed2.ok) return { ok: false, error: parsed2.error };
        return {
          ok: true,
          preview: `Add ${describeTxnLine(kind, parsed2.item, yearId, state2.customCategories)}`,
          details: txnCardDetails("Add transaction", kind, yearId, {
            after: parsed2.item,
            custom: state2.customCategories,
            homes: homesOf(state2)
          })
        };
      }
      const txnId = String(payload.id || intent.id || "").trim();
      if (!txnId) return { ok: false, error: "Transaction id required" };
      const existing = list.find((x) => x && x.id === txnId);
      if (!existing) return { ok: false, error: "Transaction not found" };
      if (action === "txn_delete") {
        return {
          ok: true,
          preview: `Delete ${describeTxnLine(kind, existing, yearId, state2.customCategories)}`,
          details: txnCardDetails("Delete transaction", kind, yearId, {
            before: existing,
            custom: state2.customCategories
          })
        };
      }
      const parsed = parseTxnAddForm({
        label: payload.label ?? existing.label,
        category: payload.category ?? existing.category,
        amount: payload.amount ?? existing.amount,
        kind,
        customCategories: state2.customCategories
      });
      if (!parsed.ok) return { ok: false, error: parsed.error };
      const after = editedItem(parsed, payload, existing);
      return {
        ok: true,
        preview: `Change ${describeTxnLine(kind, existing, yearId, state2.customCategories)} to ${describeTxnLine(kind, after, yearId, state2.customCategories)}`,
        details: txnCardDetails("Change transaction", kind, yearId, {
          before: existing,
          after,
          custom: state2.customCategories
        })
      };
    }
    if (action === "category_add") {
      const type = String(payload.type || payload.bucket || "").trim();
      const parsed = parseCustomCategoryForm({
        type,
        label: payload.label,
        customCategories: state2.customCategories
      });
      if (!parsed.ok) return { ok: false, error: parsed.error };
      return {
        ok: true,
        preview: `Add “${parsed.category.label}” to ${CATEGORY_LISTS[parsed.bucket]}`,
        details: {
          title: "Add category",
          rows: [
            { label: "Name", value: parsed.category.label },
            { label: "List", value: CATEGORY_LISTS[parsed.bucket] }
          ],
          form: [
            { name: "label", label: "Name", type: "text", value: parsed.category.label },
            {
              name: "type",
              label: "List",
              type: "select",
              value: parsed.bucket,
              options: OFFERED_BUCKETS.map((id) => ({ id, label: CATEGORY_LISTS[id] }))
            }
          ]
        }
      };
    }
    if (action === "category_remove") {
      const type = String(payload.type || payload.bucket || "").trim();
      if (!CUSTOM_CATEGORY_BUCKETS.includes(type)) {
        return { ok: false, error: "Choose a transaction type" };
      }
      const categoryId = String(payload.id || "").trim();
      if (!categoryId) return { ok: false, error: "Category id required" };
      if (!categoryId.startsWith("custom-")) {
        return { ok: false, error: "Only categories you added can be deleted" };
      }
      if (isBuiltinCategoryId(type, categoryId)) {
        return { ok: false, error: "Built-in categories cannot be deleted" };
      }
      const bucket = state2.customCategories?.[type] || [];
      if (!bucket.some((c) => c && c.id === categoryId)) {
        return { ok: false, error: "Custom category not found" };
      }
      const label = bucket.find((c) => c.id === categoryId)?.label || categoryId;
      const used2 = countCategoryUse(state2, type, categoryId);
      return {
        ok: true,
        preview: `Delete “${label}” from ${CATEGORY_LISTS[type]}`,
        details: {
          title: "Delete category",
          rows: [
            { label: "Name", value: label },
            { label: "List", value: CATEGORY_LISTS[type] },
            { label: "Used by", value: used2 ? `${used2} ${used2 === 1 ? "transaction, which stays" : "transactions, which stay"} but will show as Other` : "Nothing" }
          ]
        }
      };
    }
    return { ok: false, error: "Invalid intent" };
  }
  async function applyWriteIntent(ledger, intent, { newId: newId2 = "" } = {}) {
    const checked = validateWriteIntent(intent, { ledger });
    if (!checked.ok) return { ok: false, error: checked.error };
    const state2 = normalizeState(ledger);
    const action = String(intent.action || "").trim();
    const payload = normalizePayload(intent);
    const yearId = resolveLedgerYearId(state2, intent.yearId);
    const year = state2.years[yearId];
    if (LEDGER_OPS_ACTIONS.has(action)) {
      if (action === "year_switch") {
        const target = parseYearId(payload.yearId || intent.yearId);
        if (!target.ok) return { ok: false, error: target.error };
        state2.activeYear = target.yearId;
        const summary = `Switched active year to ${target.yearId}`;
        pushAudit(state2, summary);
        return { ok: true, ledger: state2, summary };
      }
      if (action === "year_add") {
        const parsed = parseYearId(payload.yearId);
        if (!parsed.ok) return { ok: false, error: parsed.error };
        if (state2.years[parsed.yearId]) {
          state2.activeYear = parsed.yearId;
          const summary2 = `Active year ${parsed.yearId}`;
          pushAudit(state2, summary2);
          return { ok: true, ledger: state2, summary: summary2 };
        }
        const ids = sortedYearIds(state2);
        const prev = ids.length ? state2.years[ids.at(-1)] : null;
        const nextYear = yearAfter(parsed.yearId, prev || { summary: { fxRate: defaultFxForYear(parsed.yearId) } });
        state2.years[parsed.yearId] = nextYear;
        state2.activeYear = parsed.yearId;
        const summary = `Added year ${parsed.yearId}`;
        pushAudit(state2, summary);
        return { ok: true, ledger: state2, summary };
      }
      if (action === "year_delete") {
        const parsed = parseYearId(payload.yearId || yearId || state2.activeYear);
        if (!parsed.ok) return { ok: false, error: parsed.error };
        delete state2.years[parsed.yearId];
        const remaining = sortedYearIds(state2);
        state2.activeYear = remaining.at(-1) || state2.activeYear;
        const summary = `Deleted year ${parsed.yearId}`;
        pushAudit(state2, summary);
        return { ok: true, ledger: state2, summary };
      }
      if (action === "fx_set") {
        const rate = Number(payload.fxRate);
        year.summary = year.summary || {};
        year.summary.fxRate = Number(rate.toFixed(4));
        year.summary.fxSource = "manual";
        if (canFetchLiveFx(yearId)) year.fxFrozen = true;
        const summary = `Set the ${yearId} exchange rate to ₹${year.summary.fxRate} for $1${year.fxFrozen ? " and froze it" : ""}`;
        pushAudit(state2, summary);
        return { ok: true, ledger: state2, summary };
      }
      if (action === "fx_fetch") {
        const fetched = await fetchUsdInrRate();
        year.summary = year.summary || {};
        year.summary.fxRate = fetched.rate;
        year.summary.fxSource = fetched.source || "fetch";
        if (fetched.asOf) year.summary.fxAsOf = fetched.asOf;
        const summary = `Updated the ${yearId} exchange rate to today's ₹${fetched.rate} for $1`;
        pushAudit(state2, summary);
        return { ok: true, ledger: state2, summary };
      }
      if (action === "fx_freeze") {
        year.fxFrozen = Boolean(payload.frozen);
        const summary = payload.frozen ? `Froze the ${yearId} exchange rate` : `Unfroze the ${yearId} exchange rate`;
        pushAudit(state2, summary);
        return { ok: true, ledger: state2, summary };
      }
      if (action === "invest_target_set") {
        if (payload.monthlyInvestInr != null) {
          year.monthlyInvestInr = Number(payload.monthlyInvestInr) || 0;
        }
        if (payload.monthlyInvestUsd != null) {
          year.monthlyInvestUsd = Number(payload.monthlyInvestUsd) || 0;
        }
        if (payload.country != null) setTargetFor(year, payload.country, Number(payload.amount));
        const summary = `Updated investment targets for ${yearId}`;
        pushAudit(state2, summary);
        return { ok: true, ledger: state2, summary };
      }
      if (action === "bring_from_prior") {
        const kind = String(intent.kind || payload.kind || "").trim();
        const sourceYearId = String(payload.sourceYearId || "").trim();
        const sourceYear = state2.years[sourceYearId];
        const sourceList = txnListForKind(kind, sourceYear) || [];
        const targetList = txnListForKind(kind, year) || [];
        const lineIds = Array.isArray(payload.lineIds) ? payload.lineIds.map(String) : sourceList.map((r) => String(r.id));
        const checked2 = sourceList.filter((r) => lineIds.includes(String(r.id)));
        const { importable, skipped } = filterNewTxnLines(checked2, targetList);
        const clones = copyTxnLines(importable, {
          includeAmounts: Boolean(payload.includeAmounts)
        });
        targetList.push(...clones);
        let summary = `Brought ${clones.length} ${kind} from ${sourceYearId}`;
        if (skipped) summary += ` (skipped ${skipped} duplicates)`;
        pushAudit(state2, summary);
        return { ok: true, ledger: state2, summary };
      }
      if (action === "zakat_asset_add" || action === "zakat_asset_edit") {
        const upserted = upsertZakatAssetRow(year, {
          ...payload,
          id: action === "zakat_asset_edit" ? payload.id : void 0
        });
        if (!upserted.ok) return upserted;
        const summary = `${action === "zakat_asset_add" ? "Added" : "Updated"} zakat asset: ${upserted.row.label || upserted.row.category}`;
        pushAudit(state2, summary);
        return { ok: true, ledger: state2, summary };
      }
      if (action === "zakat_asset_delete") {
        const existing = findZakatAsset(year, {
          id: String(payload.id || "").trim(),
          category: String(payload.category || "").trim()
        });
        year.zakatAssets = (year.zakatAssets || []).filter((r) => {
          if (existing?.id) return r.id !== existing.id;
          return r.category !== existing?.category;
        });
        const summary = `Deleted zakat asset: ${existing?.label || existing?.category}`;
        pushAudit(state2, summary);
        return { ok: true, ledger: state2, summary };
      }
      return { ok: false, error: "Invalid intent" };
    }
    if (action === "txn_add") {
      const kind = String(intent.kind || payload.kind || "expense").trim();
      const parsed = parseTxnAddForm({
        label: payload.label,
        category: payload.category,
        amount: payload.amount,
        kind,
        customCategories: state2.customCategories
      });
      const list = txnListForKind(kind, year);
      const stamp = nowTimestamp();
      if (newId2 && list.some((x) => x?.id === newId2)) {
        return { ok: true, already: true, ledger: state2, summary: `Added ${kind}: ${parsed.item.label}` };
      }
      const item = {
        id: newId2 || uid(),
        ...parsed.item,
        createdAt: stamp,
        updatedAt: stamp
      };
      list.push(item);
      const summary = `Added ${kind}: ${item.label}`;
      pushAudit(state2, summary);
      return { ok: true, ledger: state2, summary };
    }
    if (action === "txn_edit") {
      const kind = String(intent.kind || payload.kind || "expense").trim();
      const txnId = String(payload.id || intent.id || "").trim();
      const list = txnListForKind(kind, year);
      const existing = list.find((x) => x && x.id === txnId);
      const parsed = parseTxnAddForm({
        label: payload.label ?? existing.label,
        category: payload.category ?? existing.category,
        amount: payload.amount ?? existing.amount,
        kind,
        customCategories: state2.customCategories
      });
      const stamp = nowTimestamp();
      applyTxnLinePatch(list, txnId, {
        ...editedItem(parsed, payload, existing),
        createdAt: existing.createdAt || stamp,
        updatedAt: stamp
      });
      const summary = `Updated ${kind}: ${parsed.item.label}`;
      pushAudit(state2, summary);
      return { ok: true, ledger: state2, summary };
    }
    if (action === "txn_delete") {
      const kind = String(intent.kind || payload.kind || "expense").trim();
      const txnId = String(payload.id || intent.id || "").trim();
      const list = txnListForKind(kind, year);
      const existing = list.find((x) => x && x.id === txnId);
      const next = list.filter((x) => x && x.id !== txnId);
      const { country, type } = kindParts(kind);
      setListFor(year, country, type, next);
      totalsFollowLines(year);
      const summary = `Deleted ${kind}: ${existing?.label || txnId}`;
      pushAudit(state2, summary);
      return { ok: true, ledger: state2, summary };
    }
    if (action === "category_add") {
      const parsed = parseCustomCategoryForm({
        type: payload.type || payload.bucket,
        label: payload.label,
        customCategories: state2.customCategories
      });
      state2.customCategories = state2.customCategories || {
        expense: [],
        income: [],
        invest: [],
        fixed: [],
        zakat: []
      };
      state2.customCategories[parsed.bucket] = [
        ...state2.customCategories[parsed.bucket] || [],
        parsed.category
      ];
      const summary = `Added category: ${parsed.category.label}`;
      pushAudit(state2, summary);
      return { ok: true, ledger: state2, summary };
    }
    if (action === "category_remove") {
      const type = String(payload.type || payload.bucket || "").trim();
      const categoryId = String(payload.id || "").trim();
      state2.customCategories[type] = (state2.customCategories[type] || []).filter(
        (c) => c && c.id !== categoryId
      );
      const summary = `Deleted category: ${categoryId}`;
      pushAudit(state2, summary);
      return { ok: true, ledger: state2, summary };
    }
    return { ok: false, error: "Invalid intent" };
  }

  // src/assistant/confirmCard.js
  var RISK_BY_ACTION = {
    txn_add: "low",
    daily_txn_add: "low",
    daily_txn_edit: "medium",
    daily_txn_delete: "high",
    daily_budget_add: "low",
    daily_budget_set: "medium",
    daily_budget_clear: "high",
    category_add: "low",
    zakat_asset_add: "low",
    year_add: "low",
    backup_download: "low",
    export_trigger: "low",
    txn_edit: "medium",
    fx_set: "medium",
    fx_fetch: "medium",
    fx_freeze: "medium",
    zakat_asset_edit: "medium",
    bring_from_prior: "medium",
    invest_target_set: "medium",
    year_switch: "medium",
    invite_create: "medium",
    access_approve: "medium",
    access_deny: "medium",
    txn_delete: "high",
    category_remove: "high",
    year_delete: "high",
    zakat_asset_delete: "high",
    member_remove: "high",
    member_set_role: "high",
    member_revoke_sessions: "high",
    reset_ledger: "high",
    restore_backup: "high"
  };
  var RISK_COPY = {
    low: { emoji: "🟢", label: "Low risk", hint: "Adds something new. Easy to undo." },
    medium: { emoji: "🟠", label: "Medium risk", hint: "Changes existing data or access. Check the values." },
    high: { emoji: "🔴", label: "High risk", hint: "Deletes something or changes who can get in. Hard to undo." }
  };
  function writeRiskForIntent(intent) {
    const action = intent && typeof intent === "object" ? String(intent.action || "").trim() : "";
    const level = RISK_BY_ACTION[action] || "medium";
    return { level, ...RISK_COPY[level] };
  }

  // src/figures.js
  function dashboardFigures(state2, yearId, currency) {
    const year = state2.years[yearId];
    const m = yearMetrics(year);
    const yoy = yearOverYear(state2, yearId) || {};
    const show = showIn(currency, year);
    const say2 = moneyIn(currency);
    const money = (amountUsd) => say2(Math.round(show.value(amountUsd)));
    const stat = (id, label, amountUsd, pct2, upIsGood = true) => ({
      id,
      label,
      value: money(Number(amountUsd) || 0),
      change: Number.isFinite(pct2) ? pct2 : null,
      upIsGood
    });
    const rate = (id, label, value, pct2, upIsGood = true) => ({
      id,
      label,
      value: Number.isFinite(value) ? `${value.toFixed(0)}%` : "—",
      change: Number.isFinite(pct2) ? pct2 : null,
      upIsGood
    });
    const flow = (income, left, spent, invested) => ({
      earned: money(income),
      parts: [["net", "Left", left], ["expenses", "Spent", spent], ["invest", "Invested", invested]].filter(([, , amount3]) => amount3 > 0).map(([id, label, amount3]) => ({ id, label, value: money(amount3), share: amount3 / (income > 0 ? income : spent + invested) }))
    });
    const topSpending = (items, fx) => {
      const totals = /* @__PURE__ */ new Map();
      for (const item of items) {
        const raw = item.category || guessCategory(item.label || "") || "other";
        const meta = categoryMeta("expense", raw, "other", state2.customCategories);
        const row2 = totals.get(meta.id) || { id: meta.id, label: meta.label, icon: meta.icon || "", symbol: lineSymbol(null, meta.id), color: meta.color || "", amount: 0 };
        row2.amount += (Number(item.amount) || 0) / fx;
        totals.set(meta.id, row2);
      }
      return [...totals.values()].sort((a, b) => b.amount - a.amount).slice(0, 5).map((row2) => ({ ...row2, value: money(row2.amount) }));
    };
    return {
      insight: insightNarrative(state2, yearId),
      previousYear: yoy.prevYear || "",
      fxRate: String(year.summary.fxRate),
      totals: [
        stat("net", "Net cash", m.net, yoy.netPct),
        stat("income", "Income", m.incomePool, yoy.incomePct),
        stat("expenses", "Expenses", m.spendPool, yoy.spentPct, false),
        stat("savings", "Savings", m.savings, yoy.savingsPct),
        stat("investments", "Investments", m.investPool, yoy.investPct),
        stat("zakat", "Zakat", m.zakatUsd, yoy.zakatPct),
        stat("giving", "All giving", m.givingUsd, yoy.givingPct)
      ],
      rates: [
        rate("savings-rate", "Savings rate", savingsRate(year), yoy.savingsRatePct),
        rate("expense-rate", "Expense rate", expenseRate(year), yoy.expenseRatePct, false),
        rate("invest-rate", "Invest rate", investRate(year), yoy.investRatePct),
        rate("giving-rate", "Giving rate", givingRate(year), yoy.givingRatePct)
      ],
      flow: flow(m.incomePool, m.net, m.spendPool, m.investPool),
      /** Every country on its own, in the household's order. */
      homes: homesOf(state2).map((country) => {
        const h = homeMetrics(m, country);
        const by2 = yoy.homes?.[country] || {};
        return {
          id: country,
          name: homeName(country),
          inName: inHome(country),
          flag: flagOf(country),
          currency: currencyOf(country),
          stats: [
            stat("income", "Income", h.incomeUsd, by2.income),
            stat("expenses", "Expenses", h.expenseUsd, by2.expense, false),
            stat("savings", "Savings", h.savedUsd, by2.savings),
            stat("invest", "Investments", h.investUsd, by2.invest)
          ],
          flow: flow(h.incomeUsd, h.savedUsd - h.investUsd, h.expenseUsd, h.investUsd),
          categories: topSpending(listFor(year, country, "expense"), h.rate)
        };
      }),
      /** The same cards as the website's Dashboard, so the iPhone shows them too. */
      giving: [["zakat", "Zakat"], ["sadaqah", "Sadaqah"], ["mosque", "Mosque"], ["fitrah", "Fitrah"], ["donations", "Donations"]].map(([id, label]) => stat(id, label, m[`${id}Usd`], yoy[`${id}Pct`])),
      allocation: moneyAllocation(year).map((x) => ({ id: x.id, label: x.label, color: x.color, amount: Number(show.value(x.amount).toFixed(2)), value: money(x.amount) })),
      wealth: wealthMix(year).map((x) => ({ id: x.id, label: x.label, color: x.color, amount: Number(show.value(x.amount).toFixed(2)), value: money(x.amount) })),
      /** Category by category: the biggest line of each, then the ones after it. */
      biggestBy: Object.fromEntries(homesOf(state2).map((country) => [country, topByCategory(year, country, {
        fallback: (item) => {
          const cat = categoryMeta(kindFor(country, "expense"), item.category, "other", state2.customCategories);
          return { name: cat.label, color: cat.color || "" };
        }
      }).map((cat) => ({ ...cat, total: show.whole(country, cat.total), lines: cat.lines.map((x) => ({ name: x.name, value: show.whole(country, x.amount) })) }))])),
      history: Object.keys(state2.years).sort().map((id) => {
        const y = yearMetrics(state2.years[id]);
        const point = (income, expenses) => ({
          income,
          expenses,
          incomeText: money(income),
          expensesText: money(expenses)
        });
        return {
          year: id,
          saved: Number(show.value(y.savings).toFixed(2)),
          invested: Number(show.value(y.investPool).toFixed(2)),
          left: Number(show.value(y.net).toFixed(2)),
          all: point(y.incomePool, y.spendPool),
          homes: Object.fromEntries(homesOf(state2).map((country) => {
            const h = homeMetrics(y, country);
            return [country, point(h.incomeUsd, h.expenseUsd)];
          }))
        };
      })
    };
  }
  function totalFigures(state2, yearId) {
    const year = state2.years[yearId];
    const m = yearMetrics(year);
    const home = (country) => {
      const { txn, invest, investUsd, rate } = homeMetrics(m, country);
      const inHomeMoney = moneyIn(currencyOf(country));
      const money = (n) => inHomeMoney(Math.round(Number(n) || 0));
      return {
        id: country,
        name: homeName(country),
        flag: flagOf(country),
        currency: currencyOf(country),
        kind: txn.kind,
        income: money(txn.income),
        expenses: money(txn.expenses),
        result: money(txn.amount),
        invested: money(invest),
        resultUsd: usd(Math.round(currencyOf(country) === "USD" ? txn.amount : txn.amount / rate)),
        investedUsd: usd(Math.round(investUsd))
      };
    };
    const last = state2.lastFxFetch?.yearId === yearId ? state2.lastFxFetch : null;
    return {
      rate: Number(year.summary.fxRate) || 0,
      frozen: Boolean(year.fxFrozen),
      live: canFetchLiveFx(yearId),
      source: last?.source ? `${last.source}${last.asOf ? `, ${last.asOf}` : ""}` : "",
      homes: homesOf(state2).map(home),
      /** The rates this year uses. Rupees are kept with the year itself, as they always were. */
      rates: ratesOf(state2, year),
      savings: usd(Math.round(m.savings)),
      net: usd(Math.round(m.net)),
      invested: usd(Math.round(m.investPool))
    };
  }
  var ratesOf = (state2, year) => currenciesOf(state2).filter((code2) => code2 !== "USD").map((code2) => ({ currency: code2, name: MONEY.get(code2).name, symbol: MONEY.get(code2).symbol, rate: rateIn(year, code2), typed: code2 === "INR" || Boolean(year.rates?.[code2]) && year.rates[code2] !== year.rateGuess?.[code2] }));
  var ratesOn = (count) => `${count} ${count === 1 ? "currency" : "currencies"}`;
  function ratesLine(state2, yearId) {
    const year = state2.years[yearId], count = ratesOf(state2, year).length;
    return count ? `${yearId} rates: ${year.fxFrozen ? "frozen" : canFetchLiveFx(yearId) ? "follow today" : "stay as they are"}, ${ratesOn(count)}` : "";
  }
  function rateWords(state2, yearId, page = "family") {
    const year = state2.years[yearId], kept = page === "zakat" && year?.zakatFrozen?.rates;
    const all = !year ? [] : kept ? Object.entries(kept) : ratesOf(state2, year).map((x) => [x.currency, x.rate]);
    if (!all.length) return "";
    const said2 = `1 USD = ${all.map(([code2, rate]) => rateSaid(code2, rate)).join(", ")}`;
    if (kept) return `${said2}, frozen with Zakat for ${yearId}.`;
    return !year.fxFrozen && canFetchLiveFx(yearId) ? `${said2} today.` : `${said2} in ${yearId}, as set in Currencies and rates.`;
  }
  function ratesNotes(year, rates, { frozen, live, owner }) {
    const several = rates.length > 1, [its, them] = several ? ["its rates stay as they are", "others"] : ["its rate stays as it is", "another"];
    if (!owner) {
      return live && !frozen ? ["Follows today's rate until the household owner freezes it.", `Every total in ${year} uses it.`] : [`${year} keeps ${several ? "these rates" : "this rate"} in Family, Daily and Zakat.`, `Only the household owner can change ${several ? "them" : "it"}.`];
    }
    if (frozen) return [`Frozen for ${year}, so nothing changes it by accident.`, live ? "Unfreeze it to follow today's rate." : "Unfreeze it to change it."];
    if (live) return ["Follows today's rate until you freeze it or type your own.", `Every total in ${year} uses it.`];
    return [`${year} is over, so ${its}.`, `You can still type ${them}.`, ...rates.some((r) => !r.typed) ? ["One nobody has set is only close."] : []];
  }
  function flagOfMoney(state2, currency) {
    const mine = homesOf(state2).filter((x) => currencyOf(x) === currency);
    return flagOf(mine.length === 1 ? mine[0] : currency === "EUR" ? "EU" : homeOf(currency));
  }
  function ratesPage(state2, yearId, owner) {
    const year = state2.years[yearId], frozen = Boolean(year.fxFrozen), live = canFetchLiveFx(yearId), rates = ratesOf(state2, year);
    const names = (code2) => homesOf(state2).filter((x) => currencyOf(x) === code2).map(homeName);
    return {
      year: String(yearId),
      frozen,
      live,
      years: Object.keys(state2.years).sort().reverse().map((id) => ({ id, name: `${id}, ${state2.years[id].fxFrozen ? "frozen" : "not frozen"}` })),
      notes: rates.length ? ratesNotes(yearId, rates, { frozen, live, owner }) : ["Your household keeps only US dollars, so there is no exchange rate to set."],
      // Rupees come first, as they always have.
      rates: [...rates].sort((a, b) => (b.currency === "INR") - (a.currency === "INR")).map((r) => ({
        ...r,
        flag: flagOfMoney(state2, r.currency),
        shown: `$1 = ${r.symbol}${r.rate.toLocaleString("en-US", { maximumFractionDigits: 6 })}`,
        find: [r.name, r.currency, ...names(r.currency)].join(" ").toLowerCase()
      }))
    };
  }
  var SEARCH_RATES_OVER = 8;

  // src/brand.js
  var APP_BRAND = "Barakah Family Ledger";
  var BRAND_LOGO = {
    frame: "M270 860V470C270 330 390 250 512 160C634 250 754 330 754 470V860Z",
    opening: "M300 830V470C300 340 400 270 512 190C624 270 724 340 724 470V830Z",
    /** The lattice: upright bars, then crossing ones, inside the opening. */
    bars: [...Array(7)].map((_, i) => 300 + i * 70),
    rails: [...Array(9)].map((_, i) => 240 + i * 72)
  };
  var shade = (id, x, y, X, Y, [from, to]) => `<linearGradient id="${id}" x1="${x}" y1="${y}" x2="${X}" y2="${Y}" gradientUnits="userSpaceOnUse"><stop stop-color="${from}"/><stop offset="1" stop-color="${to}"/></linearGradient>`;
  var COLORS = { page: ["#17595C", "#072A2E"], frame: ["#FFEBB0", "#E5AC3C"], dawn: ["#FFB39C", "#DE5F46"], sun: ["#FFEBB0", "#E5AC3C"], night: "#0B3A3E", lattice: "#F3C969" };
  function brandTile({ round = true, size = 1, colors = COLORS, className = "" } = {}) {
    const { frame, opening, bars: bars2, rails } = BRAND_LOGO;
    const lines2 = [...bars2.map((x) => `M${x} 180V840`), ...rails.map((y) => `M280 ${y}H744`)].join("");
    return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 1024 1024" role="img" aria-label="Barakah"${className ? ` class="${className}"` : ""}>
  <defs>${shade("logo-page", 0, 0, 0, 1024, colors.page)}${shade("logo-frame", 0, 160, 0, 860, colors.frame)}${shade("logo-dawn", 0, 570, 0, 900, colors.dawn)}${shade("logo-sun", 0, 690, 0, 900, colors.sun)}<clipPath id="logo-opening"><path d="${opening}"/></clipPath></defs>
  <rect width="1024" height="1024"${round ? ' rx="230"' : ""} fill="url(#logo-page)"/>${round ? '<rect x="7" y="7" width="1010" height="1010" rx="223" fill="none" stroke="#fff" stroke-opacity=".16" stroke-width="14"/>' : ""}
  <g transform="translate(512 512) scale(${size}) translate(-512 -510)"><path fill="url(#logo-frame)" d="${frame}"/><g clip-path="url(#logo-opening)"><rect x="270" y="160" width="484" height="700" fill="${colors.night}"/><circle cx="512" cy="900" r="330" fill="url(#logo-dawn)" opacity=".85"/><circle cx="512" cy="900" r="210" fill="url(#logo-sun)"/><path d="${lines2}" stroke="${colors.lattice}" stroke-width="12" stroke-opacity=".55" fill="none"/></g></g>
</svg>`;
  }

  // src/barakahData.js
  var DATA_PAGE = "Barakah data";
  var VERSION = 1;
  var PIECE = 3e4;
  var KINDS3 = /* @__PURE__ */ new Set(["year", "whole"]);
  var readable = (words2) => Object.assign(new Error(words2), { readable: true });
  function ledgerOnly(state2) {
    const { ownerPassHash: _hash, role: _role, lastSavedAt: _saved, ...ledger } = state2;
    return ledger;
  }
  function dataPage({ kind, ledger, daily = null }) {
    const json = JSON.stringify({ app: "barakah", kind, version: VERSION, made: (/* @__PURE__ */ new Date()).toISOString().slice(0, 10), ledger, daily });
    const rows3 = [[DATA_PAGE, "Barakah reads this page to bring the file back in. If it is changed, the file cannot be brought back."]];
    for (let at2 = 0; at2 < json.length; ) {
      const end = at2 + PIECE - (/[\uD800-\uDBFF]/.test(json[at2 + PIECE - 1] ?? "") ? 1 : 0);
      rows3.push([json.slice(at2, end)]);
      at2 = end;
    }
    return [DATA_PAGE, rows3];
  }
  var yearData = (state2, yearId) => dataPage({ kind: "year", ledger: { years: { [yearId]: state2.years[yearId] }, customCategories: state2.customCategories } });
  var wholeData = (state2, daily) => dataPage({ kind: "whole", ledger: ledgerOnly(state2), daily: daily ?? null });
  function readData(pages) {
    const page = pages.find(([name]) => name === DATA_PAGE);
    if (!page) return null;
    let data;
    try {
      data = JSON.parse(page[1].slice(1).map((row2) => String(row2[0] ?? "")).join(""));
    } catch {
      throw readable("The Barakah data page in this file was changed, so it cannot come back in. Export it again from Barakah.");
    }
    if (data?.app !== "barakah" || !KINDS3.has(data.kind)) throw readable("This file was not made by Barakah.");
    if (data.version !== VERSION) throw readable("This file was made by a newer Barakah. Update the app, then try again.");
    const years = data.ledger?.years;
    if (!years || typeof years !== "object" || !Object.keys(years).length) throw readable("This file has no years in it.");
    const ledger = normalizeState({ ...data.ledger, years: Object.fromEntries(Object.entries(years).filter(([id]) => /^\d{4}$/.test(id))) });
    const book = data.kind === "whole" && data.daily && typeof data.daily === "object" && Array.isArray(data.daily.entries) ? data.daily : null;
    return { kind: data.kind, made: String(data.made ?? ""), ledger: { years: ledger.years, customCategories: ledger.customCategories, activeYear: ledger.activeYear, ...data.kind === "whole" ? { homes: homesOf(ledger), investChosen: ledger.investChosen } : {} }, daily: book };
  }
  var lines = (year) => Object.values(year ?? {}).reduce((sum3, part2) => sum3 + (Array.isArray(part2) ? part2.length : 0), 0);
  function importPlan(state2, data) {
    const years = Object.keys(data.ledger.years).sort().map((id) => ({ id, label: data.ledger.years[id].label || id, here: Boolean(state2.years[id]), lines: lines(data.ledger.years[id]) }));
    return { years, daily: data.daily ? { entries: data.daily.entries.length, wallets: (data.daily.wallets ?? []).length } : null };
  }
  function bringYears(start, data, { years, replace }) {
    const state2 = JSON.parse(JSON.stringify(start));
    const [added, replaced, kept] = [[], [], []];
    for (const id of years) {
      const year = data.ledger.years[id];
      if (!year) continue;
      if (state2.years[id] && !replace) {
        kept.push(id);
        continue;
      }
      (state2.years[id] ? replaced : added).push(id);
      state2.years[id] = JSON.parse(JSON.stringify(year));
    }
    for (const [kind, list] of Object.entries(data.ledger.customCategories ?? {})) {
      const have = state2.customCategories?.[kind];
      if (!Array.isArray(have) || !Array.isArray(list)) continue;
      const names = new Set(have.map((c) => String(c?.id ?? c?.label ?? c).toLowerCase()));
      for (const item of list) if (!names.has(String(item?.id ?? item?.label ?? item).toLowerCase())) have.push(JSON.parse(JSON.stringify(item)));
    }
    const { homes, investChosen: investChosen2 = [] } = data.ledger;
    if (homes?.length && (added.length || replaced.length)) {
      const empty = !homesOf(start).some((code2) => yearsWith(start, code2).length);
      const mine = homesOf(start);
      state2.homes = empty ? [...homes] : [.../* @__PURE__ */ new Set([...mine, ...homes])].slice(0, Math.max(MOST_HOMES, mine.length));
      state2.investChosen = [...start.investChosen ?? [], ...investChosen2.filter((code2) => !yearsWith(start, code2).length)];
    }
    return { state: normalizeState(state2), added, replaced, kept };
  }

  // src/exportFormats.js
  function csvEscape(value) {
    if (typeof value === "number" && Number.isFinite(value)) return String(value);
    const raw = String(value ?? "").replace(/\r?\n/g, " ");
    const neutralized = /^[=+\-@\t\r]/.test(raw) ? `'${raw}` : raw;
    if (/[",\n\r]/.test(neutralized) || neutralized !== raw || neutralized.startsWith("'")) {
      return `"${neutralized.replaceAll('"', '""')}"`;
    }
    return neutralized;
  }
  function rowsToCsv(rows3) {
    return rows3.map((row2) => row2.map(csvEscape).join(",")).join("\n");
  }
  function buildExportTables(state2, yearId) {
    const year = state2.years[yearId];
    const m = yearMetrics(year);
    const { usa, india, more } = placesOf(state2);
    const inUsa = (...rows3) => usa ? rows3 : [];
    const inIndia = (...rows3) => india ? rows3 : [];
    const cats = categoryBreakdown(year, "IN", state2.customCategories);
    const drivers = topDrivers(year, 20);
    const compare = Object.keys(state2.years).sort().map((y) => ({ y, ...yearMetrics(state2.years[y]) }));
    const summary = [
      ["Section", "Field", "Value"],
      ["Brand", "App", APP_BRAND],
      ["Year", "Label", year.label],
      ...inIndia(["Exchange rate", "₹ per $1", Number(Number(m.fx || 0).toFixed(4))]),
      ...inUsa(["Snapshot", "USA expenses ($)", m.usa]),
      ...inIndia(
        ["Snapshot", "India expenses (₹)", Number(m.indiaInr.toFixed(2))],
        ["Snapshot", "India expenses ($)", Number(m.indiaUsd.toFixed(2))]
      ),
      ["Snapshot", "Zakat ($)", m.zakatUsd],
      ["Snapshot", "Sadaqah ($)", m.sadaqahUsd],
      ["Snapshot", "Mosque ($)", m.mosqueUsd],
      ["Snapshot", "Fitrah ($)", m.fitrahUsd],
      ["Snapshot", "Donations ($)", m.donationsUsd],
      ["Snapshot", "Giving total ($)", m.givingUsd],
      ...[["Savings rate (%)", savingsRate(year)], ["Expense rate (%)", expenseRate(year)], ["Investment rate (%)", investRate(year)], ["Giving rate (%)", givingRate(year)]].filter(([, value]) => value !== null).map(([name, value]) => ["Rates", name, value]),
      ...inUsa(["Snapshot", "USA income ($)", m.usaIncomeUsd], ["Snapshot", "USA net ($)", m.usaSavings]),
      ...inIndia(["Snapshot", "India income ($)", Number(m.incomeUsd.toFixed(2))], ["Snapshot", "India net ($)", m.indiaSavings]),
      ["Snapshot", "Total savings ($)", m.savings],
      ...inIndia(["Investments", "India invest (₹)", m.indiaInvestInr], ["Investments", "India invest ($)", m.indiaInvestUsd]),
      ...inUsa(["Investments", "USA invest ($)", m.usaInvest]),
      ["Investments", "Investments total ($)", m.investPool],
      ["Investments", "Net cash ($)", m.net],
      ...inIndia(["Income", "India income (₹)", Number(m.incomeInr.toFixed(2))], ["Income", "India income ($)", Number(m.incomeUsd.toFixed(2))]),
      ...more.flatMap((country) => {
        const [h, rate] = [homeMetrics(m, country), knownRate(year, country)];
        const [name, sign] = [homeName(country), MONEY.get(currencyOf(country)).symbol.trim()];
        const two2 = (n) => Number(n.toFixed(2));
        return [
          ...rate ? [["Exchange rate", `${sign} per $1`, rate]] : [],
          ...[["Income", "income"], ["Snapshot", "expenses"], ["Investments", "invest"]].flatMap(([section, what]) => {
            const [own2, dollars] = { income: [h.income, h.incomeUsd], expenses: [h.expense, h.expenseUsd], invest: [h.invest, h.investUsd] }[what];
            return [[section, `${name} ${what} (${sign})`, two2(own2)], [section, `${name} ${what} ($)`, two2(dollars)]];
          }),
          ["Snapshot", `${name} net ($)`, h.savings]
        ];
      })
    ];
    const own = (country, item) => more.length ? [MONEY.get(currencyOf(country)).code, Number(item.amount) || 0] : [];
    const lists = [
      ["Expense", "India", "expense", year.items],
      ["Income", "India", "income", year.income],
      ["Investment", "India", "india-invest", year.indiaInvestItems],
      ["Expense", "USA", "usa-expense", year.usaItems],
      ["Income", "USA", "usa-income", year.usaIncome],
      ["Investment", "USA", "usa-invest", year.usaInvestItems],
      ...more.flatMap((country) => [["Expense", "expense"], ["Income", "income"], ["Investment", "invest"]].map(([name, type]) => [name, homeName(country), kindFor(country, type), listFor(year, country, type), country]))
    ];
    const expenses = [
      ["Type", "Country", "Label", "Category", ...inIndia("Amount (₹)"), "Amount ($)", ...more.length ? ["Currency", "Amount in it"] : []],
      ...lists.flatMap(
        ([type, country, kind, items, code2 = country === "India" ? "IN" : "US"]) => (items || []).map((item) => {
          const amt = Number(item.amount) || 0;
          const [rupees, dollars] = code2 === "IN" ? [amt, amt / m.fx] : [amt / homeMetrics(m, code2).rate * m.fx, amt / homeMetrics(m, code2).rate];
          return [
            type,
            country,
            item.label,
            categoryMeta(kind, item.category, "other", state2.customCategories).label,
            ...inIndia(Number(rupees.toFixed(2))),
            Number(dollars.toFixed(2)),
            ...own(code2, item)
          ];
        })
      )
    ];
    const categories = [
      ["Category", "Amount (₹)", "Share"],
      ...cats.map((c) => [categoryMeta("expense", c.id, "other", state2.customCategories).label, Number(c.amount.toFixed(2)), c.share])
    ];
    const topItems = [
      ["#", "Item", "Category", "Amount (₹)", "Share"],
      ...drivers.map((d, i) => [
        i + 1,
        d.label,
        categoryMeta("expense", d.categoryId, "other", state2.customCategories).label,
        Number(d.amount.toFixed(2)),
        d.share
      ])
    ];
    const yoy = [
      [
        "Year",
        ...inUsa("USA ($)"),
        ...inIndia("India ($)"),
        ...more.map((x) => `${homeName(x)} ($)`),
        "Zakat ($)",
        "Sadaqah ($)",
        "Savings ($)",
        "Investments ($)",
        "Net ($)"
      ],
      ...compare.map((c) => [
        c.y,
        ...inUsa(c.usa),
        ...inIndia(Number(c.indiaUsd.toFixed(2))),
        ...more.map((x) => Number(homeMetrics(c, x).expenseUsd.toFixed(2))),
        c.zakatUsd,
        c.sadaqahUsd,
        c.savings,
        c.investPool,
        c.net
      ])
    ];
    const others = [...year.usaItems?.length ? ["US"] : [], ...more].map((country) => {
      const sign = MONEY.get(currencyOf(country)).symbol.trim();
      const named = (id) => categoryMeta(kindFor(country, "expense"), id, "other", state2.customCategories).label;
      return {
        name: homeName(country),
        categories: [["Category", `Amount (${sign})`, "Share"], ...categoryBreakdown(year, country, state2.customCategories).map((c) => [named(c.id), Number(c.amount.toFixed(2)), c.share])],
        topItems: [["#", "Item", "Category", `Amount (${sign})`, "Share"], ...topDrivers(year, 20, country).map((d, i) => [i + 1, d.label, named(d.categoryId), Number(d.amount.toFixed(2)), d.share])]
      };
    });
    const tidy = (rows3) => rows3.map((row2) => row2.map((cell) => typeof cell === "number" && Number.isFinite(cell) ? Number(cell.toFixed(row2[0] === "Exchange rate" ? 4 : 2)) : cell));
    return {
      summary: tidy(summary),
      expenses: tidy(expenses),
      categories: tidy(categories),
      topItems: tidy(topItems),
      yoy: tidy(yoy),
      year,
      india,
      others: others.map((o2) => ({ ...o2, categories: tidy(o2.categories), topItems: tidy(o2.topItems) }))
    };
  }
  function buildCsvExport(state2, yearId) {
    const t = buildExportTables(state2, yearId);
    const blocks2 = [
      ["# Summary"],
      ...t.summary,
      [],
      ["# Transactions"],
      ...t.expenses,
      [],
      ...t.india ? [["# Category mix"], ...t.categories, [], ["# Top India transactions"], ...t.topItems, []] : [],
      ...t.others.flatMap((x) => [[`# Category mix, ${x.name}`], ...x.categories, [], [`# Top ${x.name} items`], ...x.topItems, []]),
      ["# Year comparison (USD)"],
      ...t.yoy
    ];
    return `\uFEFF${rowsToCsv(blocks2)}`;
  }
  function buildExcelSheets(state2, yearId) {
    const t = buildExportTables(state2, yearId);
    return [
      ["Summary", t.summary],
      ["Transactions", t.expenses],
      ...t.india ? [["Categories", t.categories], ["Top items", t.topItems]] : [],
      ...t.others.flatMap((x) => [[`Categories ${x.name}`.slice(0, 31), x.categories], [`Top ${x.name}`.slice(0, 31), x.topItems]]),
      ["Year comparison", t.yoy],
      // Last, so people see their figures first; Barakah reads this page to bring the year back in.
      yearData(state2, yearId)
    ];
  }
  function buildWholeSheets(state2, { book = null, rows: rows3 = [] } = {}) {
    const ids = Object.keys(state2.years).sort();
    const about = [
      ["Barakah", "Everything in one file"],
      ["Made", (/* @__PURE__ */ new Date()).toISOString().slice(0, 10)],
      ["Years", ids.join(", ")],
      ["Daily transactions", book ? book.entries.length : 0],
      ["To bring it back", "Open Barakah, then Reports and backup, then Import, and choose this file."],
      ["Keep it safe", "Anyone with this file can read it. Keep it somewhere private, or use Share securely."]
    ];
    const years = ids.flatMap((id) => {
      const t = buildExportTables(state2, id);
      return [[`${id} Summary`, t.summary], [`${id} Transactions`, t.expenses]];
    });
    return [["About", about], ...years, ...book && rows3.length ? [["Daily", rows3]] : [], wholeData(state2, book)];
  }

  // src/readWorkbook.js
  var READ_LIMITS = { bytes: 16e6, unpacked: 64e6, files: 2e3, rows: 2e5, columns: 200 };
  var problem = (words2) => Object.assign(new Error(words2), { readable: true });
  var LENGTH_BASE = [3, 4, 5, 6, 7, 8, 9, 10, 11, 13, 15, 17, 19, 23, 27, 31, 35, 43, 51, 59, 67, 83, 99, 115, 131, 163, 195, 227, 258];
  var LENGTH_MORE = [0, 0, 0, 0, 0, 0, 0, 0, 1, 1, 1, 1, 2, 2, 2, 2, 3, 3, 3, 3, 4, 4, 4, 4, 5, 5, 5, 5, 0];
  var DISTANCE_BASE = [1, 2, 3, 4, 5, 7, 9, 13, 17, 25, 33, 49, 65, 97, 129, 193, 257, 385, 513, 769, 1025, 1537, 2049, 3073, 4097, 6145, 8193, 12289, 16385, 24577];
  var DISTANCE_MORE = [0, 0, 0, 0, 1, 1, 2, 2, 3, 3, 4, 4, 5, 5, 6, 6, 7, 7, 8, 8, 9, 9, 10, 10, 11, 11, 12, 12, 13, 13];
  var CODE_ORDER = [16, 17, 18, 0, 8, 7, 9, 6, 10, 5, 11, 4, 12, 3, 13, 2, 14, 1, 15];
  function huffman(lengths) {
    const counts = new Uint16Array(16);
    for (const length of lengths) counts[length] += 1;
    counts[0] = 0;
    const offsets = new Uint16Array(16);
    for (let length = 1; length < 16; length += 1) offsets[length] = offsets[length - 1] + counts[length - 1];
    const symbols = new Uint16Array(lengths.length);
    lengths.forEach((length, symbol) => {
      if (length) symbols[offsets[length]++] = symbol;
    });
    return { counts, symbols };
  }
  var FIXED = (() => {
    const lit = Array.from({ length: 288 }, (_, n) => n < 144 ? 8 : n < 256 ? 9 : n < 280 ? 7 : 8);
    return { lit: huffman(lit), dist: huffman(new Array(30).fill(5)) };
  })();
  function inflate(input, expected = 0, most = READ_LIMITS.unpacked) {
    let [at2, bit, size] = [0, 0, 0];
    let out = new Uint8Array(Math.min(most, Math.max(1024, expected || input.length * 4)));
    const room = (more) => {
      if (size + more > most) throw problem("This file unpacks to more than Barakah can open.");
      if (size + more <= out.length) return;
      const bigger2 = new Uint8Array(Math.min(most, Math.max(out.length * 2, size + more)));
      bigger2.set(out.subarray(0, size));
      out = bigger2;
    };
    const bits = (count) => {
      let value = 0;
      for (let n = 0; n < count; n += 1) {
        if (at2 >= input.length) throw problem("This file is cut short.");
        value |= (input[at2] >> bit & 1) << n;
        if (++bit === 8) [bit, at2] = [0, at2 + 1];
      }
      return value;
    };
    const decode = ({ counts, symbols }) => {
      let [code2, first, index] = [0, 0, 0];
      for (let length = 1; length < 16; length += 1) {
        code2 |= bits(1);
        const count = counts[length];
        if (code2 - count < first) return symbols[index + (code2 - first)];
        index += count;
        first = first + count << 1;
        code2 <<= 1;
      }
      throw problem("This file is damaged.");
    };
    let last = 0;
    do {
      last = bits(1);
      const type = bits(2);
      if (type === 0) {
        if (bit) [bit, at2] = [0, at2 + 1];
        if (at2 + 4 > input.length) throw problem("This file is cut short.");
        const length = input[at2] | input[at2 + 1] << 8;
        at2 += 4;
        if (at2 + length > input.length) throw problem("This file is cut short.");
        room(length);
        out.set(input.subarray(at2, at2 + length), size);
        [size, at2] = [size + length, at2 + length];
        continue;
      }
      if (type === 3) throw problem("This file is damaged.");
      let { lit, dist } = FIXED;
      if (type === 2) {
        const [literals, distances, codes] = [bits(5) + 257, bits(5) + 1, bits(4) + 4];
        const lengths = new Array(19).fill(0);
        for (let n = 0; n < codes; n += 1) lengths[CODE_ORDER[n]] = bits(3);
        const table = huffman(lengths);
        const all = [];
        while (all.length < literals + distances) {
          const symbol = decode(table);
          if (symbol < 16) all.push(symbol);
          else {
            if (symbol === 16 && !all.length) throw problem("This file is damaged.");
            const [value, times] = symbol === 16 ? [all[all.length - 1], 3 + bits(2)] : symbol === 17 ? [0, 3 + bits(3)] : [0, 11 + bits(7)];
            for (let n = 0; n < times; n += 1) all.push(value);
          }
        }
        if (all.length > literals + distances) throw problem("This file is damaged.");
        [lit, dist] = [huffman(all.slice(0, literals)), huffman(all.slice(literals))];
      }
      for (; ; ) {
        const symbol = decode(lit);
        if (symbol < 256) {
          room(1);
          out[size++] = symbol;
        } else if (symbol === 256) break;
        else {
          const which = symbol - 257;
          if (which >= 29) throw problem("This file is damaged.");
          const length = LENGTH_BASE[which] + bits(LENGTH_MORE[which]);
          const far = decode(dist);
          if (far >= 30) throw problem("This file is damaged.");
          const back = DISTANCE_BASE[far] + bits(DISTANCE_MORE[far]);
          if (back > size) throw problem("This file is damaged.");
          room(length);
          for (let n = 0; n < length; n += 1, size += 1) out[size] = out[size - back];
        }
      }
    } while (!last);
    return out.subarray(0, size);
  }
  function utf8(bytes) {
    if (typeof TextDecoder === "function") return new TextDecoder().decode(bytes);
    let out = "";
    for (let at2 = 0; at2 < bytes.length; ) {
      const first = bytes[at2];
      const more = first < 128 ? 0 : first >= 240 ? 3 : first >= 224 ? 2 : first >= 192 ? 1 : -1;
      if (more < 0 || at2 + more >= bytes.length + (more ? 0 : 1)) {
        out += "�";
        at2 += 1;
        continue;
      }
      let code2 = more ? first & 63 >> more : first;
      for (let n = 1; n <= more; n += 1) code2 = code2 << 6 | bytes[at2 + n] & 63;
      out += String.fromCodePoint(code2 > 1114111 ? 65533 : code2);
      at2 += more + 1;
    }
    return out;
  }
  var word = (bytes, at2) => bytes[at2] | bytes[at2 + 1] << 8;
  var long = (bytes, at2) => (word(bytes, at2) | word(bytes, at2 + 2) << 16) >>> 0;
  function unzip(bytes) {
    if (bytes.length > READ_LIMITS.bytes) throw problem("This file is too big to open.");
    let end = -1;
    for (let at3 = bytes.length - 22; at3 >= Math.max(0, bytes.length - 22 - 65535); at3 -= 1) {
      if (long(bytes, at3) === 101010256) {
        end = at3;
        break;
      }
    }
    if (end < 0) throw problem("This is not an Excel file.");
    const [count, start] = [word(bytes, end + 10), long(bytes, end + 16)];
    if (count === 65535 || start === 4294967295) throw problem("This file is too big to open.");
    if (count > READ_LIMITS.files) throw problem("This file has too many parts to open.");
    const files = /* @__PURE__ */ new Map();
    let unpacked = 0;
    let at2 = start;
    for (let n = 0; n < count; n += 1) {
      if (at2 + 46 > bytes.length || long(bytes, at2) !== 33639248) throw problem("This file is damaged.");
      const [method, packed, size, nameLength, extra, note, local] = [word(bytes, at2 + 10), long(bytes, at2 + 20), long(bytes, at2 + 24), word(bytes, at2 + 28), word(bytes, at2 + 30), word(bytes, at2 + 32), long(bytes, at2 + 42)];
      const name = utf8(bytes.subarray(at2 + 46, at2 + 46 + nameLength));
      at2 += 46 + nameLength + extra + note;
      if (method !== 0 && method !== 8) throw problem("This file is packed in a way Barakah cannot open. Save it again as an Excel workbook.");
      unpacked += size;
      if (unpacked > READ_LIMITS.unpacked) throw problem("This file unpacks to more than Barakah can open.");
      files.set(name, () => {
        if (local + 30 > bytes.length || long(bytes, local) !== 67324752) throw problem("This file is damaged.");
        const from = local + 30 + word(bytes, local + 26) + word(bytes, local + 28);
        if (from + packed > bytes.length) throw problem("This file is cut short.");
        const raw = bytes.subarray(from, from + packed);
        return method === 0 ? raw : inflate(raw, size, Math.min(READ_LIMITS.unpacked, size || READ_LIMITS.unpacked));
      });
    }
    return files;
  }
  var ENTITIES = { amp: "&", lt: "<", gt: ">", quot: '"', apos: "'" };
  var text2 = (xml) => xml.replace(/&(#x[0-9a-f]+|#\d+|\w+);/gi, (all, name) => {
    if (name[0] !== "#") return ENTITIES[name] ?? all;
    const code2 = name[1].toLowerCase() === "x" ? parseInt(name.slice(2), 16) : parseInt(name.slice(1), 10);
    return code2 > 0 && code2 <= 1114111 ? String.fromCodePoint(code2) : "";
  });
  var attribute = (tag, name) => {
    const found = new RegExp(`\\s${name}="([^"]*)"`).exec(tag) ?? new RegExp(`\\s${name}='([^']*)'`).exec(tag);
    return found ? text2(found[1]) : "";
  };
  var words = (xml) => [...xml.replace(/<(\w+:)?rPh\b[\s\S]*?<\/(\w+:)?rPh>/g, "").matchAll(/<(?:\w+:)?t(?:\s[^>]*)?>([\s\S]*?)<\/(?:\w+:)?t>/g)].map((m) => text2(m[1])).join("");
  function columnOf(reference) {
    const letters = /^([A-Z]+)/i.exec(reference)?.[1]?.toUpperCase() ?? "";
    let column = 0;
    for (const letter of letters) column = column * 26 + (letter.charCodeAt(0) - 64);
    return column - 1;
  }
  function rowsOf(xml, shared) {
    const rows3 = [];
    for (const row2 of xml.matchAll(/<(?:\w+:)?row\b([^>]*)>([\s\S]*?)<\/(?:\w+:)?row>|<(?:\w+:)?row\b([^>]*)\/>/g)) {
      const number = Number(attribute(row2[1] ?? row2[3] ?? "", "r")) || rows3.length + 1;
      if (number > READ_LIMITS.rows) throw problem("This file has more rows than Barakah can open.");
      const cells = [];
      let next = 0;
      for (const cell of (row2[2] ?? "").matchAll(/<(?:\w+:)?c\b([^>]*?)(?:\/>|>([\s\S]*?)<\/(?:\w+:)?c>)/g)) {
        const [head, body = ""] = [cell[1], cell[2]];
        const reference = attribute(head, "r");
        const column = reference ? columnOf(reference) : next;
        next = column + 1;
        if (column < 0 || column >= READ_LIMITS.columns) continue;
        const type = attribute(head, "t");
        const value = /<(?:\w+:)?v(?:\s[^>]*)?>([\s\S]*?)<\/(?:\w+:)?v>/.exec(body)?.[1];
        let read = "";
        if (type === "s") read = shared[Number(value)] ?? "";
        else if (type === "inlineStr") read = words(body);
        else if (type === "str" || type === "e") read = text2(value ?? "");
        else if (type === "b") read = value === "1" ? "TRUE" : "FALSE";
        else if (value !== void 0 && value.trim() !== "") read = Number.isFinite(Number(value)) ? Number(value) : text2(value);
        cells[column] = read;
      }
      rows3[number - 1] = Array.from(cells, (cell) => cell ?? "");
    }
    return Array.from(rows3, (row2) => row2 ?? []);
  }
  function resolve(folder, target) {
    if (target.startsWith("/")) return target.slice(1);
    const parts2 = folder.split("/").filter(Boolean);
    for (const piece of target.split("/")) {
      if (piece === "..") parts2.pop();
      else if (piece && piece !== ".") parts2.push(piece);
    }
    return parts2.join("/");
  }
  function readWorkbook(given) {
    const bytes = given instanceof Uint8Array ? given : new Uint8Array(given);
    const files = unzip(bytes);
    const read = (name) => {
      const open = files.get(name);
      return open ? utf8(open()) : "";
    };
    const book = read("xl/workbook.xml");
    if (!book) throw problem("This is not an Excel workbook. Choose an .xlsx file.");
    const links = new Map([...read("xl/_rels/workbook.xml.rels").matchAll(/<(?:\w+:)?Relationship\b([^>]*)\/?>/g)].map((m) => [attribute(m[1], "Id"), attribute(m[1], "Target")]));
    const shared = [...read("xl/sharedStrings.xml").matchAll(/<(?:\w+:)?si\b[^>]*>([\s\S]*?)<\/(?:\w+:)?si>/g)].map((m) => words(m[1]));
    const pages = [];
    for (const sheet of book.matchAll(/<(?:\w+:)?sheet\b([^>]*)\/?>/g)) {
      const name = attribute(sheet[1], "name");
      const target = links.get(attribute(sheet[1], "r:id") || attribute(sheet[1], "id"));
      if (!target) continue;
      const xml = read(resolve("xl", target));
      if (xml) pages.push([name, rowsOf(xml, shared)]);
    }
    if (!pages.length) throw problem("This workbook has no pages Barakah can read.");
    return pages;
  }
  function pageAsCsv(rows3) {
    const cell = (value) => {
      const plain3 = String(value ?? "");
      const words2 = /^'+[=+\-@\t\r\n\uFF1D\uFF0B\uFF0D\uFF20]/.test(plain3) ? `'${plain3}` : plain3;
      return /[",\n\r;\t]/.test(words2) ? `"${words2.replaceAll('"', '""')}"` : words2;
    };
    return rows3.map((row2) => row2.map(cell).join(",")).join("\n");
  }

  // src/officeLock.js
  var SPIN = 1e5;
  var SEGMENT = 4096;
  var BLOCK = {
    verifierInput: [254, 167, 210, 118, 59, 75, 158, 121],
    verifierHash: [215, 170, 15, 109, 48, 97, 52, 78],
    key: [20, 110, 11, 231, 171, 172, 208, 214],
    hmacKey: [95, 178, 173, 1, 12, 185, 225, 246],
    hmacValue: [160, 103, 127, 2, 178, 44, 132, 51]
  };
  var readable2 = (words2) => Object.assign(new Error(words2), { readable: true });
  var join = (...parts2) => {
    const all = new Uint8Array(parts2.reduce((sum3, p) => sum3 + p.length, 0));
    let at2 = 0;
    for (const part2 of parts2) {
      all.set(part2, at2);
      at2 += part2.length;
    }
    return all;
  };
  var u32 = (n) => Uint8Array.of(n & 255, n >>> 8 & 255, n >>> 16 & 255, n >>> 24 & 255);
  var read32 = (b, at2) => (b[at2] | b[at2 + 1] << 8 | b[at2 + 2] << 16 | b[at2 + 3] << 24) >>> 0;
  var padTo = (bytes, size) => bytes.length % size ? join(bytes, new Uint8Array(size - bytes.length % size)) : bytes;
  var fit = (bytes, size, fill = 54) => bytes.length >= size ? bytes.slice(0, size) : join(bytes, new Uint8Array(size - bytes.length).fill(fill));
  var same = (a, b) => a.length === b.length && a.reduce((diff, x, i) => diff | x ^ b[i], 0) === 0;
  var ALPHABET = "ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/";
  function toB64(bytes) {
    let out = "";
    for (let i = 0; i < bytes.length; i += 3) {
      const n = bytes[i] << 16 | (bytes[i + 1] ?? 0) << 8 | (bytes[i + 2] ?? 0);
      out += ALPHABET[n >> 18 & 63] + ALPHABET[n >> 12 & 63] + (i + 1 < bytes.length ? ALPHABET[n >> 6 & 63] : "=") + (i + 2 < bytes.length ? ALPHABET[n & 63] : "=");
    }
    return out;
  }
  function fromB64(text3) {
    const clean = String(text3).replace(/[^A-Za-z0-9+/]/g, "");
    const out = new Uint8Array(Math.floor(clean.length * 3 / 4));
    let [at2, bits, held] = [0, 0, 0];
    for (const c of clean) {
      held = (held << 6 | ALPHABET.indexOf(c)) & 16777215;
      bits += 6;
      if (bits >= 8) {
        bits -= 8;
        out[at2++] = held >> bits & 255;
      }
    }
    return out.subarray(0, at2);
  }
  function utf16(text3) {
    const out = new Uint8Array(text3.length * 2);
    for (let i = 0; i < text3.length; i += 1) {
      const code2 = text3.charCodeAt(i);
      [out[i * 2], out[i * 2 + 1]] = [code2 & 255, code2 >> 8];
    }
    return out;
  }
  var FREE = 4294967295;
  var END = 4294967294;
  var FAT_MARK = 4294967293;
  var DIFAT_MARK = 4294967292;
  var SECTOR = 512;
  var MINI = 64;
  var CUTOFF = 4096;
  function entry(name, { type, child = FREE, right = FREE, start = END, size = 0 }) {
    const out = new Uint8Array(128);
    const units = utf16(name);
    out.set(units.slice(0, 62), 0);
    out[64] = name ? Math.min(units.length, 62) + 2 : 0;
    out[66] = type;
    out[67] = 1;
    out.set(u32(FREE), 68);
    out.set(u32(right), 72);
    out.set(u32(child), 76);
    out.set(u32(start), 116);
    out.set(u32(size), 120);
    return out;
  }
  function writeCompound(streams) {
    const sorted = [...streams].sort(([a], [b]) => a.length - b.length || (a.toUpperCase() < b.toUpperCase() ? -1 : 1));
    const small = sorted.filter(([, bytes]) => bytes.length < CUTOFF);
    const big2 = sorted.filter(([, bytes]) => bytes.length >= CUTOFF);
    const miniFat = [];
    const miniStarts = /* @__PURE__ */ new Map();
    for (const [name, bytes] of small) {
      const count2 = Math.ceil(bytes.length / MINI) || 0;
      miniStarts.set(name, count2 ? miniFat.length : END);
      for (let i = 0; i < count2; i += 1) miniFat.push(i === count2 - 1 ? END : miniFat.length + 1);
    }
    const miniStream = join(...small.map(([, bytes]) => padTo(bytes, MINI)));
    const count = (bytes) => Math.ceil(bytes / SECTOR);
    const plan = { mini: count(miniStream.length), miniFat: count(miniFat.length * 4), dir: count((sorted.length + 1) * 128), big: big2.map(([, b]) => count(b.length)) };
    const data = plan.mini + plan.miniFat + plan.dir + plan.big.reduce((s, n) => s + n, 0);
    let [fats, difats] = [0, 0];
    for (; ; ) {
      const nextFats = Math.ceil((data + fats + difats) / 128);
      const nextDifats = nextFats > 109 ? Math.ceil((nextFats - 109) / 127) : 0;
      if (nextFats === fats && nextDifats === difats) break;
      [fats, difats] = [nextFats, nextDifats];
    }
    const fat = [];
    const chain = (sectors) => {
      const start = sectors ? fat.length : END;
      for (let i = 0; i < sectors; i += 1) fat.push(i === sectors - 1 ? END : fat.length + 1);
      return start;
    };
    const miniAt = chain(plan.mini);
    const miniFatAt = chain(plan.miniFat);
    const dirAt = chain(plan.dir);
    const bigAt = plan.big.map(chain);
    const fatSectors = Array.from({ length: fats }, () => (fat.push(FAT_MARK), fat.length - 1));
    const difatSectors = Array.from({ length: difats }, () => (fat.push(DIFAT_MARK), fat.length - 1));
    const names = sorted.map(([name]) => name);
    const startOf = (name) => miniStarts.has(name) ? miniStarts.get(name) : bigAt[big2.findIndex(([n]) => n === name)];
    const dir = join(
      entry("Root Entry", { type: 5, child: sorted.length ? 1 : FREE, start: miniStream.length ? miniAt : END, size: miniStream.length }),
      ...sorted.map(([name, bytes], i) => entry(name, { type: 2, right: i + 1 < names.length ? i + 2 : FREE, start: startOf(name), size: bytes.length }))
    );
    const head = new Uint8Array(SECTOR);
    head.set([208, 207, 17, 224, 161, 177, 26, 225], 0);
    head.set([62, 0, 3, 0, 254, 255, 9, 0, 6, 0], 24);
    head.set(u32(fats), 44);
    head.set(u32(dirAt), 48);
    head.set(u32(CUTOFF), 56);
    head.set(u32(plan.miniFat ? miniFatAt : END), 60);
    head.set(u32(plan.miniFat), 64);
    head.set(u32(difats ? difatSectors[0] : END), 68);
    head.set(u32(difats), 72);
    for (let i = 0; i < 109; i += 1) head.set(u32(fatSectors[i] ?? FREE), 76 + i * 4);
    const words2 = (list, sectors) => {
      const out = new Uint8Array(sectors * SECTOR).fill(255);
      list.forEach((n, i) => out.set(u32(n), i * 4));
      return out;
    };
    const difatBytes = difatSectors.map((_, d) => {
      const list = fatSectors.slice(109 + d * 127, 109 + (d + 1) * 127);
      const out = words2(list, 1);
      out.set(u32(difatSectors[d + 1] ?? END), 508);
      return out;
    });
    return join(
      head,
      padTo(miniStream, SECTOR),
      words2(miniFat, plan.miniFat),
      padTo(dir, SECTOR),
      ...big2.map(([, bytes]) => padTo(bytes, SECTOR)),
      words2(fat, fats),
      ...difatBytes
    );
  }
  function readCompound(bytes) {
    if (bytes.length < SECTOR || read32(bytes, 0) !== 3759263696 || read32(bytes, 4) !== 3776623009) throw readable2("This file is not a locked Excel file.");
    const shift = bytes[30] | bytes[31] << 8;
    if (shift !== 9 && shift !== 12) throw readable2("This file is damaged.");
    const size = 1 << shift;
    const sector = (n) => {
      const at2 = (n + 1) * size;
      if (n >= 4294967290 || at2 + size > bytes.length + size) throw readable2("This file is damaged.");
      return bytes.subarray(at2, Math.min(at2 + size, bytes.length));
    };
    const fatList = [];
    for (let i = 0; i < 109; i += 1) {
      const n = read32(bytes, 76 + i * 4);
      if (n !== FREE) fatList.push(n);
    }
    for (let d = read32(bytes, 68), hops = 0; d !== END && d !== FREE; hops += 1) {
      if (hops > 1e4) throw readable2("This file is damaged.");
      const s = sector(d);
      for (let i = 0; i < size / 4 - 1; i += 1) {
        const n = read32(s, i * 4);
        if (n !== FREE) fatList.push(n);
      }
      d = read32(s, size - 4);
    }
    const fat = [];
    for (const n of fatList) {
      const s = sector(n);
      for (let i = 0; i < s.length / 4; i += 1) fat.push(read32(s, i * 4));
    }
    const follow = (start, table, read, unit) => {
      const parts2 = [];
      for (let n = start, hops = 0; n !== END; hops += 1) {
        if (n >= table.length || hops > table.length) throw readable2("This file is damaged.");
        parts2.push(read(n));
        n = table[n];
      }
      return join(...parts2).subarray(0, parts2.length * unit);
    };
    const dir = follow(read32(bytes, 48), fat, sector, size);
    const entries = [];
    for (let at2 = 0; at2 + 128 <= dir.length; at2 += 128) {
      const nameLength = Math.max(0, Math.min(64, dir[at2 + 64] | dir[at2 + 65] << 8) - 2);
      let name = "";
      for (let i = 0; i < nameLength; i += 2) name += String.fromCharCode(dir[at2 + i] | dir[at2 + i + 1] << 8);
      entries.push({ name, type: dir[at2 + 66], start: read32(dir, at2 + 116), size: read32(dir, at2 + 120) });
    }
    const root = entries[0];
    if (!root || root.type !== 5) throw readable2("This file is damaged.");
    const miniFat = [];
    const miniFatStart = read32(bytes, 60);
    if (miniFatStart !== END && miniFatStart !== FREE) {
      const table = follow(miniFatStart, fat, sector, size);
      for (let i = 0; i < table.length / 4; i += 1) miniFat.push(read32(table, i * 4));
    }
    const miniStream = root.start === END ? new Uint8Array() : follow(root.start, fat, sector, size);
    const cutoff = read32(bytes, 56);
    const streams = /* @__PURE__ */ new Map();
    for (const e of entries.slice(1)) {
      if (e.type !== 2) continue;
      const whole2 = e.size < cutoff ? follow(e.start, miniFat, (n) => miniStream.subarray(n * MINI, n * MINI + MINI), MINI) : follow(e.start, fat, sector, size);
      if (whole2.length < e.size) throw readable2("This file is cut short.");
      streams.set(e.name, whole2.subarray(0, e.size));
    }
    return streams;
  }
  var ATTRS = 'saltSize="16" blockSize="16" keyBits="256" hashSize="64" cipherAlgorithm="AES" cipherChaining="ChainingModeCBC" hashAlgorithm="SHA512"';
  async function keysFor(cipher, password, salt, spinCount) {
    const stretched = await cipher.spin(salt, utf16(password), spinCount);
    const key3 = async (block) => fit(await cipher.sha512(join(stretched, Uint8Array.from(block))), 32);
    return { verifierInput: await key3(BLOCK.verifierInput), verifierHash: await key3(BLOCK.verifierHash), key: await key3(BLOCK.key) };
  }
  var ivFor = async (cipher, salt, block) => fit(await cipher.sha512(join(salt, block)), 16);
  async function packageCrypt(cipher, key3, salt, bytes, lock) {
    const parts2 = [];
    for (let at2 = 0, n = 0; at2 < bytes.length; at2 += SEGMENT, n += 1) {
      const piece = bytes.subarray(at2, at2 + SEGMENT);
      parts2.push(await cipher.aes(key3, await ivFor(cipher, salt, u32(n)), lock ? padTo(piece, 16) : piece, lock));
    }
    return join(...parts2);
  }
  async function lockWorkbook(workbook, password, cipher) {
    if (!password) throw readable2("Choose a password to lock the file.");
    const [packageKey, dataSalt, keySalt, verifier, hmacKey] = await Promise.all([cipher.random(32), cipher.random(16), cipher.random(16), cipher.random(16), cipher.random(64)]);
    const size = new Uint8Array(8);
    size.set(u32(workbook.length), 0);
    size.set(u32(Math.floor(workbook.length / 2 ** 32)), 4);
    const encryptedPackage = join(size, await packageCrypt(cipher, packageKey, dataSalt, workbook, true));
    const hmacValue = await cipher.hmac512(hmacKey, encryptedPackage);
    const keys = await keysFor(cipher, password, keySalt, SPIN);
    const lockWith = (key3, iv, bytes) => cipher.aes(key3, iv, padTo(bytes, 16), true);
    const xml = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>\r
<encryption xmlns="http://schemas.microsoft.com/office/2006/encryption" xmlns:p="http://schemas.microsoft.com/office/2006/keyEncryptor/password" xmlns:c="http://schemas.microsoft.com/office/2006/keyEncryptor/certificate"><keyData ${ATTRS} saltValue="${toB64(dataSalt)}"/><dataIntegrity encryptedHmacKey="${toB64(await lockWith(packageKey, await ivFor(cipher, dataSalt, Uint8Array.from(BLOCK.hmacKey)), hmacKey))}" encryptedHmacValue="${toB64(await lockWith(packageKey, await ivFor(cipher, dataSalt, Uint8Array.from(BLOCK.hmacValue)), hmacValue))}"/><keyEncryptors><keyEncryptor uri="http://schemas.microsoft.com/office/2006/keyEncryptor/password"><p:encryptedKey spinCount="${SPIN}" ${ATTRS} saltValue="${toB64(keySalt)}" encryptedVerifierHashInput="${toB64(await lockWith(keys.verifierInput, keySalt, verifier))}" encryptedVerifierHashValue="${toB64(await lockWith(keys.verifierHash, keySalt, await cipher.sha512(verifier)))}" encryptedKeyValue="${toB64(await lockWith(keys.key, keySalt, packageKey))}"/></keyEncryptor></keyEncryptors></encryption>`;
    const info = join(Uint8Array.of(4, 0, 4, 0, 64, 0, 0, 0), new TextEncoderLite().encode(xml));
    return writeCompound([["EncryptionInfo", info], ["EncryptedPackage", encryptedPackage]]);
  }
  var attr = (xml, tag, name) => new RegExp(`<${tag}\\b[^>]*\\s${name}="([^"]*)"`).exec(xml)?.[1] ?? "";
  async function openWorkbook(file, password, cipher) {
    const streams = readCompound(file);
    const info = streams.get("EncryptionInfo");
    const locked = streams.get("EncryptedPackage");
    if (!info || !locked) throw readable2("This file is not a locked Excel file.");
    if (info[0] !== 4 || info[2] !== 4) throw readable2("This file is locked in an older way Barakah cannot open. Open it in Excel and save it again.");
    let xml = "";
    for (let i = 8; i < info.length; i += 1) xml += String.fromCharCode(info[i]);
    const keyTag = "(?:p:)?encryptedKey";
    if (attr(xml, "keyData", "hashAlgorithm") !== "SHA512" || attr(xml, "keyData", "cipherAlgorithm") !== "AES" || attr(xml, keyTag, "hashAlgorithm") !== "SHA512" || Number(attr(xml, keyTag, "keyBits")) !== 256 || Number(attr(xml, "keyData", "keyBits")) !== 256) {
      throw readable2("This file is locked in a way Barakah cannot open. Open it in Excel and save it again.");
    }
    const spinCount = Number(attr(xml, keyTag, "spinCount"));
    if (!Number.isInteger(spinCount) || spinCount < 1 || spinCount > 1e7) throw readable2("This file is damaged.");
    const keySalt = fromB64(attr(xml, keyTag, "saltValue"));
    const dataSalt = fromB64(attr(xml, "keyData", "saltValue"));
    const keys = await keysFor(cipher, password, keySalt, spinCount);
    const verifier = await cipher.aes(keys.verifierInput, keySalt, fromB64(attr(xml, keyTag, "encryptedVerifierHashInput")), false);
    const expected = (await cipher.aes(keys.verifierHash, keySalt, fromB64(attr(xml, keyTag, "encryptedVerifierHashValue")), false)).subarray(0, 64);
    if (!same(await cipher.sha512(verifier.subarray(0, 16)), expected)) throw readable2("That password is not right for this file.");
    const packageKey = (await cipher.aes(keys.key, keySalt, fromB64(attr(xml, keyTag, "encryptedKeyValue")), false)).subarray(0, 32);
    const hmacKey = (await cipher.aes(packageKey, await ivFor(cipher, dataSalt, Uint8Array.from(BLOCK.hmacKey)), fromB64(attr(xml, "dataIntegrity", "encryptedHmacKey")), false)).subarray(0, 64);
    const hmacValue = (await cipher.aes(packageKey, await ivFor(cipher, dataSalt, Uint8Array.from(BLOCK.hmacValue)), fromB64(attr(xml, "dataIntegrity", "encryptedHmacValue")), false)).subarray(0, 64);
    if (!same(await cipher.hmac512(hmacKey, locked), hmacValue)) throw readable2("This file was changed after it was locked, so Barakah will not open it.");
    const size = read32(locked, 0) + read32(locked, 4) * 2 ** 32;
    const body = locked.subarray(8);
    if (body.length % 16 || size > body.length) throw readable2("This file is damaged.");
    return (await packageCrypt(cipher, packageKey, dataSalt, body, false)).subarray(0, size);
  }
  var TextEncoderLite = class {
    encode(text3) {
      if (typeof TextEncoder === "function") return new TextEncoder().encode(text3);
      const out = [];
      for (const ch of text3) {
        const c = ch.codePointAt(0);
        if (c < 128) out.push(c);
        else if (c < 2048) out.push(192 | c >> 6, 128 | c & 63);
        else if (c < 65536) out.push(224 | c >> 12, 128 | c >> 6 & 63, 128 | c & 63);
        else out.push(240 | c >> 18, 128 | c >> 12 & 63, 128 | c >> 6 & 63, 128 | c & 63);
      }
      return Uint8Array.from(out);
    }
  };

  // src/daily/table.js
  var DAILY_MOST = { entries: LIMITS.transactions, wallets: LIMITS.wallets, categories: LIMITS.categories, groups: 60, bytes: LIMITS.dailyBytes };
  var FORMULA = "[=+\\-@\\t\\r\\n＝＋－＠]";
  var [RISKY, GUARDED] = [new RegExp(`^'*${FORMULA}`), new RegExp(`^'(?='*${FORMULA})`)];
  var same2 = (sensitivity) => {
    const collator = new Intl.Collator("en", { sensitivity });
    return (a, b) => collator.compare(a, b) === 0;
  };
  var [sameName, sameLetters] = [same2("accent"), same2("base")];
  var ICON_WORDS = [
    ["restaurant dining lunch dinner", "fork.knife"],
    ["grocer* food supermarket*", "basket.fill"],
    ["coffee cafe", "cup.and.saucer.fill"],
    ["uber taxi cab lyft", "car.fill"],
    ["fuel petrol", "fuelpump.fill"],
    ["bus train metro transport* transit", "tram.fill"],
    ["flight airline airfare", "airplane"],
    ["travel* trip visa", "suitcase.fill"],
    ["phone* telephone* mobile", "phone.fill"],
    ["internet wifi broadband", "wifi"],
    ["tv television cable", "tv.fill"],
    ["electric* utilit*", "bolt.fill"],
    ["insurance", "umbrella.fill"],
    ["service repair*", "wrench.adjustable.fill"],
    ["baby child* kid family", "figure.and.child.holdinghands"],
    ["pharmac* medicine*", "pills.fill"],
    ["doctor dentist* dental", "stethoscope"],
    ["health* medical*", "cross.case.fill"],
    ["workout gym fitness cardio", "dumbbell.fill"],
    ["hair*", "scissors"],
    ["cloth* shoe", "tshirt.fill"],
    ["school education* tuition*", "graduationcap.fill"],
    ["subscription* streaming", "play.rectangle.fill"],
    ["entertainment movy cinema", "popcorn.fill"],
    ["zakat mosque", "moon.stars.fill"],
    ["donation* charity* sadaqah", "heart.fill"],
    ["gift*", "gift.fill"],
    ["cashback card", "creditcard.fill"],
    ["refund*", "arrow.uturn.backward"],
    ["tax", "building.columns.fill"],
    ["stock* share crypto* invest*", "chart.line.uptrend.xyaxis"],
    ["saving*", "banknote.fill"],
    ["salary* work business*", "briefcase.fill"],
    ["car", "car.fill"],
    ["rent house* housing home mortgage*", "house.fill"],
    ["shop*", "cart.fill"]
  ].map(([words2, icon2]) => [words2.split(" "), icon2]);
  var cut = (text3, most) => [...text3].slice(0, most).join("");
  var fit2 = (text3, most) => {
    let kept = cut(text3, most);
    while (kept.length > most) kept = cut(kept, [...kept].length - 1);
    return kept;
  };
  var fold = (name) => name.normalize("NFC").toLowerCase();
  var COLUMNS = [
    "Date",
    "Type",
    "Amount",
    "Currency",
    "Category",
    "Category group",
    "Wallet",
    "To wallet",
    "To amount",
    "To currency",
    "Note",
    "Left out of budget",
    "Wallet kind",
    "In net worth",
    "Archived",
    "Country",
    "Colour",
    "Icon",
    "Investment",
    "Goal",
    "Cash in it",
    "Category kind",
    "Scheduled",
    "Put in",
    "Updated"
  ];
  function amountText(amount3, digits = 2) {
    for (let places = Math.max(2, digits); places < 8; places += 1) {
      const text3 = amount3.toFixed(places);
      if (Math.abs(Number(text3) - amount3) < 1e-9) return text3;
    }
    return amount3.toFixed(8);
  }
  var converted = (rates, date, now, amount3, from, to) => {
    const month = date.slice(0, 7) < now.slice(0, 7) && typeof rates === "object" ? rates?.months?.[date.slice(0, 7)] : null;
    return coins(to, exchange(month ? { ...rates, ...month } : rates, amount3, from, to));
  };
  function walletNames(book) {
    const [names, used2] = [/* @__PURE__ */ new Map(), /* @__PURE__ */ new Set()];
    const key3 = (name, wallet) => `${fold(name)}|${wallet.currency}`;
    for (const wallet of book.wallets) {
      let { name } = wallet;
      for (let n = 2; used2.has(key3(name, wallet)); n += 1) name = `${fit2(wallet.name, 60 - ` (${n})`.length)} (${n})`;
      used2.add(key3(name, wallet));
      names.set(wallet.id, name);
    }
    return names;
  }
  function tableRows(book, entries, { wallets = [], now = today(), from = "", rates } = {}) {
    const money = (id) => walletOf(book, id)?.currency;
    const names = walletNames(book);
    const line = (cells) => COLUMNS.map((name) => cells[name] ?? "");
    const yes = (on) => on ? "yes" : "no";
    const before = new Map(wallets.map((w) => [w.id, w.opening]));
    const put2 = new Map(wallets.filter((w) => w.start != null).map((w) => [w.id, w.start]));
    if (from) {
      const add = (id, amount3) => before.has(id) && before.set(id, before.get(id) + amount3);
      for (const e of book.entries) {
        if (e.date >= from || !countsBy(e, now)) continue;
        add(e.wallet, e.type === "income" ? e.amount : -e.amount);
        const arrived = () => e.toAmount ?? converted(rates, e.date, now, e.amount, money(e.wallet), money(e.to));
        if (e.type === "transfer" && e.to) add(e.to, arrived());
        for (const id of /* @__PURE__ */ new Set([e.wallet, e.to])) if (put2.has(id)) put2.set(id, put2.get(id) + putInBy(book, e, id, arrived));
      }
    }
    const described = wallets.map((w) => line({
      Date: from,
      Type: "Wallet",
      Amount: amountText(from ? coins(w.currency, before.get(w.id)) : w.opening, digitsOf(w.currency)),
      Currency: w.currency,
      Wallet: names.get(w.id) ?? w.name,
      "Wallet kind": w.kind,
      "In net worth": yes(w.inNetWorth),
      Archived: yes(w.archived),
      Country: w.country,
      Colour: w.color,
      Icon: w.icon,
      Investment: INVESTING.get(w.invest),
      Goal: w.goal === void 0 ? "" : amountText(w.goal, digitsOf(w.currency)),
      "Cash in it": w.cash === void 0 ? "" : amountText(w.cash, digitsOf(w.currency)),
      "Put in": put2.has(w.id) ? amountText(coins(w.currency, put2.get(w.id)), digitsOf(w.currency)) : "",
      Updated: w.valuedOn
    }));
    if (wallets.length) {
      const start = freshBook();
      const first = (id) => start.groups.find((g) => g.id === id);
      const sameGroup = (g) => g && first(g.id)?.name === g.name && first(g.id).type === g.type;
      for (const g of book.groups) if (!sameGroup(g) || first(g.id).color !== g.color) described.push(line({ Type: "Group", "Category group": g.name, Colour: g.color, "Category kind": g.type }));
      const groupIn = (c) => book.groups.find((g) => g.id === c.group);
      const changed = (c) => {
        const usual = categoryOf(start, c.id);
        return !(usual?.name === c.name && usual.group === c.group && usual.icon === c.icon && !c.removed && sameGroup(groupIn(c)));
      };
      const shared = new Set(book.categories.filter(changed).map((c) => fold(c.name)));
      for (const c of book.categories) {
        if (!shared.has(fold(c.name))) continue;
        const group = groupIn(c);
        described.push(line({ Type: "Category", Category: c.name, "Category group": group?.name, "Category kind": group?.type, Icon: c.icon, Archived: yes(c.removed) }));
      }
    }
    const lines2 = entries.map((e, i) => [e, i]).sort(([a, i], [b, j]) => a.date < b.date ? -1 : a.date > b.date ? 1 : i - j).map(([e]) => line({
      Date: e.date,
      Type: TYPES[e.type],
      Amount: (e.type === "income" ? "" : "-") + amountText(e.amount, digitsOf(money(e.wallet))),
      Currency: money(e.wallet),
      Category: categoryOf(book, e.category)?.name,
      "Category group": groupOf(book, e.category)?.name,
      Wallet: names.get(e.wallet),
      "To wallet": names.get(e.to),
      "To amount": e.toAmount ? amountText(e.toAmount, digitsOf(money(e.to))) : "",
      "To currency": e.to ? money(e.to) : "",
      Note: e.note,
      "Left out of budget": e.off ? "yes" : "",
      Scheduled: e.now === true ? "no" : e.date > now ? "yes" : ""
    }));
    return [COLUMNS, ...described, ...lines2];
  }
  var IMPORT_COLUMNS = [
    ["Date", "Needed", "The day it happened. On a Wallet row: the day its starting balance is for.", "2026-03-15", "calendar", "#3D7A9A"],
    ["Amount", "Needed", "How much, in the wallet's own currency. Money out has a minus when there is no Type.", "-42.50", "banknote.fill", "#2FB79A"],
    ["Type", "", "Expense, Income or Transfer. Barakah's own file also has Wallet, Group and Category rows, which set those up.", "Expense", "tag.fill", "#8C6BB8"],
    ["Currency", "", "Three letters. Left out, it is your usual currency.", "USD", "percent", "#C27A2C"],
    ["Wallet", "", "Where the money came from or went to. A new one is made for you.", "Checking", "creditcard.fill", "#4F8FBF"],
    ["Category", "", "What it was for. A new one is made for you.", "Groceries", "basket.fill", "#5F9A46"],
    ["Category group", "", "The group the category belongs to.", "Food and drinks", "chart.pie.fill", "#E0664C"],
    ["Note", "", "Anything that helps you remember it, up to 200 characters.", "Weekly shop", "doc.text.fill", "#DDA033"],
    ["To wallet", "Transfers only", "The wallet the money went to.", "Savings", "arrow.left.arrow.right", "#5B63A8"],
    ["To amount", "Transfers between currencies", "What arrived, in the other wallet's currency. Left out, Barakah works it out from that day's rate.", "8300.00", "arrow.down.circle.fill", "#2FB79A"],
    ["To currency", "Transfers between currencies", "The other wallet's currency.", "INR", "percent", "#C75F93"],
    ["Left out of budget", "", "yes for one that should not count in the budget.", "yes", "chart.bar.fill", "#E0664C"],
    ["Scheduled", "Later dates only", "yes waits for its day. no counts in the wallet now.", "yes", "lock.fill", "#8C6BB8"],
    ["Wallet kind", "Wallet rows", `${Object.keys(KINDS2).join(", ")}.`, "savings", "wallet.pass.fill", "#3D7A9A"],
    ["In net worth", "Wallet rows", "yes or no.", "yes", "chart.line.uptrend.xyaxis", "#5F9A46"],
    ["Archived", "Wallet and Category rows", "yes for a wallet put away, or a hidden category.", "no", "shippingbox.fill", "#8A6A4F"],
    ["Country", "Wallet rows", "Two letters, or the country's name.", "US", "map.fill", "#2FB79A"],
    ["Colour", "Wallet and Group rows", "The colour it is shown in.", "#4F8FBF", "paintpalette.fill", "#C75F93"],
    ["Icon", "Wallet and Category rows", "The name of its picture in Barakah.", "gift.fill", "star.fill", "#DDA033"],
    ["Investment", "Wallet rows", "What an investments wallet holds.", "ETFs", "chart.line.uptrend.xyaxis", "#5B63A8"],
    ["Goal", "Wallet rows", "How much you want to have in it.", "5000.00", "star.fill", "#2FB79A"],
    ["Cash in it", "Wallet rows", "How much of an investments wallet is cash.", "250.00", "banknote.fill", "#C27A2C"],
    ["Category kind", "Group and Category rows", "expense, income or savings.", "expense", "chart.pie.fill", "#4F8FBF"],
    ["Put in", "Wallet rows", "What you had put into an investments wallet before its first transaction here.", "4000.00", "plus", "#5F9A46"],
    ["Updated", "Wallet rows", "The day you last typed what an investments wallet is worth.", "2026-03-15", "calendar", "#3D7A9A"]
  ];
  var SAMPLE = `${[
    COLUMNS.join(","),
    "2026-03-01,Wallet,1000.00,USD,,,Sample checking,,,,,,spending,yes,no,US,#4F8FBF,creditcard.fill,,,,,,,",
    "2026-03-01,Wallet,250.00,USD,,,Sample savings,,,,,,savings,yes,no,US,#2FB79A,banknote.fill,,5000.00,,,,,",
    "2026-03-01,Wallet,0.00,INR,,,Sample India,,,,,,spending,yes,no,IN,#DDA033,building.columns.fill,,,,,,,",
    "2026-03-01,Income,3000.00,USD,Salary,Income,Sample checking,,,,March pay,,,,,,,,,,,,,,",
    '2026-03-02,Expense,-42.50,USD,Groceries,Food and drinks,Sample checking,,,,"Weekly shop, with fruit",,,,,,,,,,,,,,',
    "2026-03-04,Income,12.00,USD,Refund,Income,Sample checking,,,,Returned a lamp,,,,,,,,,,,,,,",
    "2026-03-05,Transfer,-500.00,USD,Transfer,Savings and transfers,Sample checking,Sample savings,,USD,To savings,,,,,,,,,,,,,,",
    "2026-03-06,Transfer,-100.00,USD,Transfer,Savings and transfers,Sample checking,Sample India,8300.00,INR,Sent home,,,,,,,,,,,,,,",
    "2026-03-07,Expense,-60.00,USD,Gifts given,Lifestyle,Sample checking,,,,Not in the budget,yes,,,,,,,,,,,,,"
  ].join("\r\n")}\r
`;

  // src/activity.js
  var ACTIVITY_KINDS = [
    ["money", "Money"],
    ["daily", "Daily"],
    ["sharing", "Sharing"],
    ["security", "Security"],
    ["settings", "Settings"]
  ];
  function activityKind(message) {
    const words2 = String(message || "").toLowerCase();
    if (/\bdaily\b/.test(words2)) return "daily";
    if (/owner pin|owner mode|logged out|edits locked|recovery|password|authenticator/.test(words2)) return "security";
    if (/^(countries:|switched active year|completed onboarding)/.test(words2)) return "settings";
    return "money";
  }
  function kindsFor(role) {
    return ACTIVITY_KINDS.map(([id]) => id).filter((id) => editsFamily(role) || id !== "settings");
  }
  var at = (value) => {
    const time = new Date(value).getTime();
    return Number.isNaN(time) ? null : time;
  };
  function activityList({ audit = [], server = [], role = "", me: me2 = "", kind = "all", who = "all", most = 80 } = {}) {
    const allowed = new Set(role ? kindsFor(role) : ACTIVITY_KINDS.map(([id]) => id));
    const ledger = audit.map((entry2) => {
      const message = String(entry2?.message || "");
      const kindOf = activityKind(message);
      if (role && !editsFamily(role) && kindOf === "security") return null;
      const mine = Boolean(me2) && entry2.member === me2;
      return { kind: kindOf, at: entry2?.at, message, by: mine ? "You" : String(entry2?.by || ""), mine, ledger: true };
    });
    const rest = server.map((entry2) => ({
      kind: ACTIVITY_KINDS.some(([id]) => id === entry2?.kind) ? entry2.kind : "security",
      at: entry2?.at,
      message: String(entry2?.message || ""),
      by: String(entry2?.by || ""),
      mine: entry2?.mine === true,
      ledger: false
    }));
    return [...ledger, ...rest].filter((e) => e && e.message && at(e.at) != null && allowed.has(e.kind)).filter((e) => kind === "all" || e.kind === kind).filter((e) => who === "all" || (who === "me" ? e.mine : !e.mine)).sort((a, b) => at(b.at) - at(a.at)).slice(0, most);
  }

  // src/pdfCover.js
  var DEFAULT_PAL = { brand: "#0d3f42", accent: "#2a9d8f", warm: "#b8893d" };
  function hexRgb(hex) {
    const raw = String(hex || "").replace("#", "").trim();
    const full2 = raw.length === 3 ? raw.split("").map((c) => c + c).join("") : raw;
    const n = Number.parseInt(full2, 16);
    if (!Number.isFinite(n) || full2.length !== 6) return [42, 157, 143];
    return [n >> 16 & 255, n >> 8 & 255, n & 255];
  }
  function rgba(hex, alpha) {
    const [r, g, b] = hexRgb(hex);
    return `rgba(${r},${g},${b},${alpha})`;
  }
  function coverOrbitHtml() {
    return `
  <div class="cover-stage" aria-hidden="true">
    <div class="cover-orbit-track"></div>
    <div class="cover-orbit-track cover-orbit-track-2"></div>
    <div class="cover-ring"></div>
    <div class="cover-ring cover-ring-2"></div>
    <div class="cover-ring cover-ring-3"></div>
    <span class="cover-dot-orbit" style="--i:0"><span class="cover-dot"></span></span>
    <span class="cover-dot-orbit" style="--i:1"><span class="cover-dot"></span></span>
    <span class="cover-dot-orbit" style="--i:2"><span class="cover-dot"></span></span>
    <span class="cover-dot-orbit" style="--i:3"><span class="cover-dot"></span></span>
    <span class="cover-dot-orbit" style="--i:4"><span class="cover-dot"></span></span>
    <span class="cover-dot-orbit" style="--i:5"><span class="cover-dot"></span></span>
    <span class="cover-dot-orbit cover-dot-orbit-outer" style="--i:0"><span class="cover-dot cover-dot-ember"></span></span>
    <span class="cover-dot-orbit cover-dot-orbit-outer" style="--i:2"><span class="cover-dot cover-dot-ember"></span></span>
    <span class="cover-dot-orbit cover-dot-orbit-outer" style="--i:4"><span class="cover-dot cover-dot-ember"></span></span>
    <div class="cover-core">
      <div class="cover-core-mark">
        <span class="cover-core-pulse"></span>
        <span class="cover-core-pulse cover-core-pulse-delay"></span>
        ${brandTile({ className: "cover-core-logo" })}
      </div>
      <p class="cover-core-title">Shared households</p>
    </div>
  </div>`;
  }
  function coverStyles(theme = "light", pal = DEFAULT_PAL) {
    const dark = theme === "dark";
    const accent = pal.accent || DEFAULT_PAL.accent;
    const warm = pal.warm || DEFAULT_PAL.warm;
    const brand = pal.brand || DEFAULT_PAL.brand;
    const ink = dark ? "#e8f0ee" : brand;
    return `
  .cover{
    /* Fill one printable A4 body (297mm − 10mm × 2 page margins). */
    width:100%;min-height:277mm;height:277mm;max-height:277mm;overflow:hidden;
    page-break-after:always;break-after:page;break-inside:avoid;
    display:flex;flex-direction:column;padding:14px 16px 10px;border:1px solid ${dark ? "#2a4a4e" : "#c9b896"};border-radius:14px;position:relative;
    --cover-accent:${accent};--cover-warm:${warm};--cover-brand:${brand};
    -webkit-print-color-adjust:exact;print-color-adjust:exact;
    background:
      radial-gradient(ellipse 70% 50% at 50% 42%, ${rgba(accent, dark ? 0.16 : 0.1)}, transparent 60%),
      radial-gradient(ellipse 40% 30% at 8% 12%, ${rgba(warm, dark ? 0.14 : 0.16)}, transparent 55%),
      radial-gradient(ellipse 40% 30% at 92% 88%, ${rgba(brand, dark ? 0.22 : 0.12)}, transparent 55%),
      linear-gradient(168deg,${dark ? "#071618 0%,#0c2a2e 45%,#0a1f22 100%" : "#fbf8f1 0%,#eef5f3 45%,#f6efe4 100%"});
  }
  .cover::before{
    content:"";position:absolute;inset:10px;border:1px solid ${rgba(warm, 0.35)};border-radius:12px;pointer-events:none;
    background:
      linear-gradient(90deg,${rgba(warm, 0.2)} 1px,transparent 1px) 0 0 / 18px 18px,
      linear-gradient(${rgba(warm, 0.12)} 1px,transparent 1px) 0 0 / 18px 18px;
    opacity:.18;mask-image:radial-gradient(ellipse at center, black 30%, transparent 75%);
  }
  .cover-top{position:relative;z-index:2;display:flex;align-items:center;gap:12px}
  .mark{width:40px;height:40px;border-radius:11px;background:${dark ? accent : brand};color:#f4efe4;display:grid;place-items:center;font-size:18px;flex:0 0 auto}
  .cover-top-copy{min-width:0}
  .eyebrow{letter-spacing:.14em;text-transform:uppercase;font-size:10px;color:${warm};font-weight:700;margin:0}
  .cover-title{font-size:22px;margin:2px 0 0;color:${ink};line-height:1.15}
  .sub{color:${dark ? "#9aafb4" : "#5d7078"};font-size:11px;margin:2px 0 0}
  .love-stage{position:relative;z-index:2;flex:1;display:flex;flex-direction:column;align-items:center;justify-content:center;text-align:center;min-height:0;padding:10px 2px 6px}
  .love-kicker{letter-spacing:.2em;text-transform:uppercase;font-size:10px;color:${warm};font-weight:700;margin:0 0 10px}

  .cover-stage{
    position:relative;width:min(100%,260px);aspect-ratio:1;margin:0 auto 6px;
    display:grid;place-items:center;animation:coverFloat 6s ease-in-out infinite;
    flex:0 1 auto;
  }
  .cover-orbit-track{
    position:absolute;inset:4%;border-radius:50%;
    border:1px solid ${rgba(accent, 0.28)};
    box-shadow:0 0 28px ${rgba(accent, 0.1)}, inset 0 0 40px ${rgba(accent, 0.05)};
    pointer-events:none;z-index:0;
  }
  .cover-orbit-track-2{
    inset:14%;border-color:${rgba(warm, 0.22)};
    box-shadow:0 0 22px ${rgba(warm, 0.08)}, inset 0 0 28px ${rgba(warm, 0.04)};
  }
  .cover-ring{
    position:absolute;inset:8%;border-radius:50%;
    border:1.5px solid ${rgba(accent, 0.55)};
    box-shadow:0 0 28px ${rgba(accent, 0.16)}, inset 0 0 28px ${rgba(accent, 0.08)};
    animation:coverSpin 22s linear infinite;z-index:1;
  }
  .cover-ring-2{
    inset:0;border-color:${rgba(brand, 0.28)};border-style:dashed;
    animation-duration:36s;animation-direction:reverse;
    box-shadow:0 0 18px ${rgba(brand, 0.08)};
  }
  .cover-ring-3{
    inset:16%;border-color:${rgba(warm, 0.38)};border-style:dotted;
    animation-duration:16s;box-shadow:0 0 30px ${rgba(warm, 0.1)};
  }
  .cover-dot-orbit{
    --i:0;--orbit-r:42%;--orbit-dur:20s;
    position:absolute;top:50%;left:50%;width:0;height:0;z-index:2;
    transform:rotate(calc(var(--i) * 60deg));
    animation:coverOrbitSpin var(--orbit-dur) linear infinite;
  }
  .cover-dot-orbit-outer{--orbit-r:48%;--orbit-dur:28s;animation-direction:reverse}
  .cover-dot{
    position:absolute;top:0;left:0;width:8px;height:8px;margin:-4px 0 0 -4px;border-radius:50%;
    background:${accent};
    box-shadow:0 0 10px ${rgba(accent, 0.65)}, 0 0 22px ${rgba(accent, 0.28)};
    transform:translateX(var(--orbit-r));
    animation:coverDotPulse 2.4s ease-in-out infinite;
    animation-delay:calc(var(--i) * 0.18s);
  }
  .cover-dot-ember{
    width:6px;height:6px;margin:-3px 0 0 -3px;
    background:${warm};
    box-shadow:0 0 10px ${rgba(warm, 0.55)}, 0 0 18px ${rgba(warm, 0.22)};
  }
  .cover-core{
    position:relative;z-index:2;width:72%;aspect-ratio:1;border-radius:50%;
    display:flex;flex-direction:column;align-items:center;justify-content:center;gap:10px;
    background:radial-gradient(circle at 35% 28%, ${rgba(accent, dark ? 0.22 : 0.16)}, transparent 52%),
      linear-gradient(160deg,${dark ? "#0f2c30 0%,#0a1f22 100%" : "#ffffff 0%,#f4f8f6 100%"});
    border:1px solid ${dark ? "#2a4a4e" : "#d7e2df"};box-shadow:0 16px 36px rgba(20,36,40,${dark ? ".35" : ".10"});text-align:center;padding:22px 16px;
  }
  .cover-core-mark{position:relative;width:96px;height:96px;display:grid;place-items:center}
  .cover-core-logo{position:relative;z-index:1;width:72px;height:72px}
  .cover-core-pulse{
    position:absolute;inset:4px;border-radius:50%;
    border:2px solid ${rgba(accent, 0.45)};
    animation:coverCorePulse 2.6s ease-out infinite;
  }
  .cover-core-pulse-delay{inset:0;animation-delay:1.3s;border-color:${rgba(brand, 0.32)}}
  .cover-core-title{
    margin:0;max-width:14ch;font-family:Georgia,"Times New Roman",serif;
    font-size:15px;font-weight:600;line-height:1.2;color:${ink};letter-spacing:-.02em;
    animation:coverTitleSoft 3.2s ease-in-out infinite;
  }

  .love-line{margin:10px 0 0;font-size:16px;color:${dark ? accent : brand};font-style:italic}
  .love-tag{margin:5px auto 0;font-size:11px;color:${dark ? "#9aafb4" : "#5d7078"};max-width:40ch;line-height:1.4}
  .love-chips{display:flex;flex-wrap:wrap;justify-content:center;gap:6px;margin-top:12px}
  .love-chip{padding:6px 10px;border-radius:999px;border:1px solid ${dark ? "#2a4a4e" : "#d5dedc"};background:${dark ? "rgba(15,44,48,.92)" : "rgba(255,255,255,.92)"};font-size:10px;color:${dark ? "#c5d4d8" : "#2a3d46"}}
  .love-chip strong{color:${ink}}
  .foot{position:relative;z-index:2;font-size:10px;color:${dark ? "#7a9096" : "#8a9aa1"};display:flex;justify-content:space-between;gap:10px;flex-wrap:nowrap;padding-top:8px;border-top:1px solid ${dark ? "#2a4a4e" : "#e2e8e6"};margin-top:6px}

  @keyframes coverFloat{0%,100%{transform:translateY(0)}50%{transform:translateY(-8px)}}
  @keyframes coverSpin{to{transform:rotate(360deg)}}
  @keyframes coverOrbitSpin{to{transform:rotate(calc(var(--i) * 60deg + 360deg))}}
  @keyframes coverDotPulse{
    0%,100%{opacity:.55;transform:translateX(var(--orbit-r)) scale(1)}
    50%{opacity:1;transform:translateX(var(--orbit-r)) scale(1.28)}
  }
  @keyframes coverCorePulse{
    0%{transform:scale(.72);opacity:.55}
    70%{transform:scale(1.15);opacity:0}
    100%{transform:scale(1.15);opacity:0}
  }
  @keyframes coverTitleSoft{0%,100%{opacity:.88}50%{opacity:1}}
  @keyframes coverHeartbeat{0%,100%{transform:scale(1)}40%{transform:scale(1.1)}60%{transform:scale(.96)}}

  @media print{
    .cover{
      min-height:277mm;height:277mm;max-height:277mm;overflow:hidden;
      border-radius:10px;box-shadow:none;
    }
    .cover-stage{width:min(100%,220px)}
    .cover-core-mark{width:78px;height:78px}
    .cover-core-logo{width:60px;height:60px}
    .cover-core-title{font-size:13px}
    .love-chips{margin-top:8px;gap:5px}
    .love-chip{padding:5px 8px}
    .cover-stage,.cover-ring,.cover-dot-orbit,.cover-dot,
    .cover-core-pulse,.cover-core-title{animation:none !important}
    .cover-dot{opacity:1;transform:translateX(var(--orbit-r))}
  }
  @media (prefers-reduced-motion:reduce){
    .cover-stage,.cover-ring,.cover-dot-orbit,.cover-dot,
    .cover-core-pulse,.cover-core-title{animation:none !important}
    .cover-dot{opacity:1;transform:translateX(var(--orbit-r))}
  }`;
  }
  function renderCoverHtml({
    title,
    unit,
    yearsLabel,
    when,
    brand,
    chipsHtml,
    places = ["India", "USA"],
    tag = "From two shores to one niyyah — every rupee and dollar kept clear, shared, and safe for our family."
  }) {
    const mark2 = MONEY.get(unit)?.symbol.trim() || "$";
    return `
  <section class="cover">
    <div class="cover-top">
      <div class="mark">${mark2}</div>
      <div class="cover-top-copy">
        <p class="eyebrow">Barakah Family Ledger</p>
        <h1 class="cover-title">${title}</h1>
        <p class="sub">${places.join(" + ")} household · Expenses, zakat, savings &amp; investments · Shown in ${unit}</p>
      </div>
    </div>

    <div class="love-stage">
      <p class="love-kicker">A love story in every transaction</p>
      ${coverOrbitHtml()}
      <p class="love-line">${places.length === 1 ? "One home" : places.length === 2 ? "Two homes" : `${places.length} homes`} · one heart · ${places.join(" &amp; ")}</p>
      <p class="love-tag">${tag}</p>
      <div class="love-chips">${chipsHtml}</div>
    </div>

    <div class="foot">
      <span>Prepared ${when}</span>
      <span>Years ${yearsLabel}</span>
      <span>${brand}</span>
    </div>
  </section>`;
  }

  // src/pdfReport.js
  function esc(str = "") {
    return String(str).replaceAll("&", "&amp;").replaceAll("<", "&lt;").replaceAll(">", "&gt;").replaceAll('"', "&quot;").replaceAll("'", "&#39;");
  }
  function safeCssColor(value, fallback = "#6B7FA8") {
    const raw = String(value || "").trim();
    if (/^#[0-9a-fA-F]{3,8}$/.test(raw)) return raw;
    if (/^rgba?\(\s*[\d.\s%,]+\)$/.test(raw)) return raw;
    return fallback;
  }
  function pdfDocumentCsp() {
    return [
      "default-src 'none'",
      "base-uri 'none'",
      "form-action 'none'",
      "frame-ancestors 'none'",
      "object-src 'none'",
      "script-src 'none'",
      "style-src 'unsafe-inline'",
      "img-src data:",
      "font-src data:"
    ].join("; ");
  }
  function normalizePdfExportOpts(opts = {}) {
    const currency = MONEY.has(opts.currency) ? opts.currency : "USD";
    const theme = opts.theme === "dark" ? "dark" : "light";
    const density = ["ultra", "compact", "executive", "relaxed", "editorial"].includes(opts.density) ? opts.density : "executive";
    const accent = PDF_ACCENTS[opts.accent] ? opts.accent : "teal";
    const scope = ["latest", "all", "range", "compare"].includes(opts.scope) ? opts.scope : "latest";
    return {
      ...opts,
      currency,
      theme,
      density,
      accent,
      scope,
      sections: normalizePdfSections(opts.sections)
    };
  }
  var rateWords2 = (rate) => String(Number((Number(rate) || 0).toFixed(4)));
  function badge(v) {
    if (v == null || !Number.isFinite(v)) return "";
    if (Math.abs(v) < 0.5) return `<span class="badge">no change</span>`;
    return `<span class="badge ${v >= 0 ? "up" : "down"}">${v >= 0 ? "▲" : "▼"} ${Math.abs(v).toFixed(0)}%</span>`;
  }
  function resolvePdfYears(state2, opts = {}) {
    const all = Object.keys(state2.years || {}).sort();
    if (!all.length) return [];
    const scope = opts.scope || "latest";
    if (scope === "all") return all;
    if (scope === "range") {
      const from = String(opts.fromYear || all[0]);
      const to = String(opts.toYear || all[all.length - 1]);
      const lo = from <= to ? from : to;
      const hi = from <= to ? to : from;
      return all.filter((y) => y >= lo && y <= hi);
    }
    if (scope === "compare") {
      const a = String(opts.yearA || all[Math.max(0, all.length - 2)]);
      const b = String(opts.yearB || all[all.length - 1]);
      return [a, b].filter((y, i, arr) => state2.years[y] && arr.indexOf(y) === i);
    }
    const latest = String(opts.yearId || state2.activeYear || all[all.length - 1]);
    return state2.years[latest] ? [latest] : [all[all.length - 1]];
  }
  function yearsThroughFocus(state2, yearId) {
    const focus = String(yearId || "");
    return Object.keys(state2.years || {}).sort().filter((y) => y <= focus);
  }
  function scopeTitle(years, opts) {
    const scope = opts.scope || "latest";
    if (scope === "all") return "All years report";
    if (scope === "range") return `Report ${years[0]}–${years[years.length - 1]}`;
    if (scope === "compare") return `Compare ${years[0]} vs ${years[1] || years[0]}`;
    return `${years[0]} Annual Report`;
  }
  function polar(cx, cy, r, angleDeg) {
    const a = (angleDeg - 90) * Math.PI / 180;
    return [cx + r * Math.cos(a), cy + r * Math.sin(a)];
  }
  function svgDonut(segments, { size = 140, hole = 0.55 } = {}) {
    const total2 = segments.reduce((s, x) => s + Math.max(0, Number(x.v) || 0), 0) || 1;
    const cx = size / 2;
    const cy = size / 2;
    const r = size * 0.42;
    const ri = r * hole;
    let angle = 0;
    const paths = segments.filter((s) => (Number(s.v) || 0) > 0).map((s) => {
      const sweep = Math.max(0, Number(s.v) || 0) / total2 * 360;
      const start = angle;
      const end = angle + Math.max(sweep, 0.01);
      angle = end;
      const large = sweep > 180 ? 1 : 0;
      const [x1, y1] = polar(cx, cy, r, start);
      const [x2, y2] = polar(cx, cy, r, end);
      const [x3, y3] = polar(cx, cy, ri, end);
      const [x4, y4] = polar(cx, cy, ri, start);
      return `<path d="M ${x1} ${y1} A ${r} ${r} 0 ${large} 1 ${x2} ${y2} L ${x3} ${y3} A ${ri} ${ri} 0 ${large} 0 ${x4} ${y4} Z" fill="${s.c}"/>`;
    }).join("");
    return `<svg class="donut" viewBox="0 0 ${size} ${size}" aria-hidden="true">${paths}</svg>`;
  }
  function svgHBars(items, { width = 320, rowH = 22, theme = "light" } = {}) {
    const max = Math.max(1, ...items.map((i) => Math.abs(Number(i.v) || 0)));
    const h = Math.max(rowH * items.length + 8, 40);
    const labelFill = theme === "dark" ? "#9aafb4" : "#5d7078";
    const valueFill = theme === "dark" ? "#e8f0ee" : "#0d3f42";
    const room = Math.max(40, ...items.map((i) => String(i.amt || "").length * 5.2)) + 14;
    const bars2 = items.map((item, i) => {
      const y = 8 + i * rowH;
      const w = Math.max(4, Math.abs(Number(item.v) || 0) / max * (width - 110 - room));
      return `
        <text x="0" y="${y + 12}" font-size="9" fill="${labelFill}">${esc(String(item.label).slice(0, 18))}</text>
        <rect x="110" y="${y}" width="${w}" height="12" rx="4" fill="${item.c || "#2a9d8f"}"/>
        <text x="${118 + w}" y="${y + 11}" font-size="8.5" fill="${valueFill}">${esc(item.amt || "")}</text>`;
    }).join("");
    return `<svg class="hbar-chart" viewBox="0 0 ${width} ${h}" aria-hidden="true">${bars2}</svg>`;
  }
  function svgGroupedBars(years, series, theme = "light") {
    const n = years.length || 1;
    const groupW = 100 / n;
    const barW = groupW / (series.length + 1.2);
    const labelFill = theme === "dark" ? "#9aafb4" : "#5d7078";
    const max = Math.max(
      1,
      ...series.flatMap((s) => s.values.map((v) => Math.abs(Number(v) || 0)))
    );
    const bars2 = years.map((_, yi) => {
      const gx = yi * groupW + 2;
      return series.map((s, si) => {
        const v = Number(s.values[yi]) || 0;
        const h = Math.max(1.5, Math.abs(v) / max * 68);
        const x = gx + barW * (si + 0.35);
        const y = 80 - h;
        return `<rect x="${x}" y="${y}" width="${barW * 0.8}" height="${h}" fill="${s.color}" rx="1.2"/>`;
      }).join("");
    }).join("");
    const labels = years.map((year, yi) => {
      const x = yi * groupW + groupW / 2;
      return `<text x="${x}" y="94" text-anchor="middle" font-size="4" fill="${labelFill}">${esc(year)}</text>`;
    }).join("");
    const legend = series.map(
      (s, i) => `<rect x="${2 + i * 16.5}" y="2" width="3" height="3" fill="${s.color}" rx="0.5"/><text x="${6.2 + i * 16.5}" y="4.8" font-size="3.1" fill="${labelFill}">${esc(s.label)}</text>`
    ).join("");
    return `<svg class="yoy-chart" viewBox="0 0 100 98" aria-hidden="true">${legend}${bars2}${labels}</svg>`;
  }
  function svgLineChart(years, series, theme = "light") {
    const n = Math.max(years.length, 1);
    const max = Math.max(
      1,
      ...series.flatMap((s) => s.values.map((v) => Math.abs(Number(v) || 0)))
    );
    const labelFill = theme === "dark" ? "#9aafb4" : "#5d7078";
    const plotL = 6;
    const plotR = 96;
    const plotT = 12;
    const plotB = 82;
    const xAt = (i) => plotL + (n === 1 ? (plotR - plotL) / 2 : i / (n - 1) * (plotR - plotL));
    const yAt = (v) => plotB - Math.abs(Number(v) || 0) / max * (plotB - plotT);
    const lines2 = series.map((s) => {
      const pts = s.values.map((v, i) => `${xAt(i)},${yAt(v)}`).join(" ");
      const dots = s.values.map((v, i) => `<circle cx="${xAt(i)}" cy="${yAt(v)}" r="1.4" fill="${s.color}"/>`).join("");
      return `<polyline fill="none" stroke="${s.color}" stroke-width="1.6" points="${pts}"/>${dots}`;
    }).join("");
    const labels = years.map((y, i) => `<text x="${xAt(i)}" y="92" text-anchor="middle" font-size="4" fill="${labelFill}">${esc(y)}</text>`).join("");
    const legend = series.map(
      (s, i) => `<rect x="${4 + i * 28}" y="2" width="3" height="3" fill="${s.color}" rx="0.5"/><text x="${8.5 + i * 28}" y="4.8" font-size="3.2" fill="${labelFill}">${esc(s.label)}</text>`
    ).join("");
    return `<svg class="yoy-chart" viewBox="0 0 100 98" aria-hidden="true">${legend}${lines2}${labels}</svg>`;
  }
  var PDF_ACCENTS = {
    teal: { brand: "#0d3f42", accent: "#2a9d8f", warm: "#b8893d" },
    coral: { brand: "#7a2e22", accent: "#c45c48", warm: "#d4a04a" },
    gold: { brand: "#5c4518", accent: "#b8893d", warm: "#2a9d8f" },
    slate: { brand: "#1e3a40", accent: "#3d7a9a", warm: "#b8893d" }
  };
  function normalizePdfSections(sections) {
    const out = {
      cover: true,
      snapshot: true,
      rates: true,
      countries: true,
      charts: true,
      ledger: true,
      comparison: true
    };
    if (!sections || typeof sections !== "object") return out;
    for (const key3 of Object.keys(out)) {
      if (key3 in sections) out[key3] = Boolean(sections[key3]);
    }
    if (!Object.values(out).some(Boolean)) out.cover = true;
    return out;
  }
  function densityCss(density = "executive") {
    const d = String(density || "executive");
    if (d === "ultra") {
      return `
    body[data-pdf-density="ultra"] .page{padding:4px 2px 0}
    body[data-pdf-density="ultra"] .page-hero{margin-bottom:6px;padding-bottom:4px}
    body[data-pdf-density="ultra"] .page-hero h2{font-size:15px}
    body[data-pdf-density="ultra"] .stat{padding:7px 9px}
    body[data-pdf-density="ultra"] .stat .v{font-size:12px}
    body[data-pdf-density="ultra"] .block{margin-top:6px}
    body[data-pdf-density="ultra"] h2{margin:8px 0 4px;font-size:12px}
    body[data-pdf-density="ultra"] th,td{padding:4px 6px}
    body[data-pdf-density="ultra"] .cover{padding:10px 12px 8px}
    body[data-pdf-density="ultra"] .glance{gap:5px;margin:6px 0 2px}
    body[data-pdf-density="ultra"] .chart-card{padding:7px 9px;margin-top:5px}`;
    }
    if (d === "compact") {
      return `
    body[data-pdf-density="compact"] .page{padding:6px 3px 0}
    body[data-pdf-density="compact"] .page-hero h2{font-size:16px}
    body[data-pdf-density="compact"] .stat{padding:8px 10px}
    body[data-pdf-density="compact"] h2{margin:10px 0 6px;font-size:13px}
    body[data-pdf-density="compact"] th,td{padding:5px 7px}
    body[data-pdf-density="compact"] .cover{padding:12px 14px 10px}`;
    }
    if (d === "relaxed") {
      return `
    body[data-pdf-density="relaxed"] .page{padding:14px 8px 0}
    body[data-pdf-density="relaxed"] .page-hero{margin-bottom:16px}
    body[data-pdf-density="relaxed"] .page-hero h2{font-size:20px}
    body[data-pdf-density="relaxed"] .stat{padding:14px 16px}
    body[data-pdf-density="relaxed"] .stat .v{font-size:16px}
    body[data-pdf-density="relaxed"] h2{margin:18px 0 10px;font-size:15px}
    body[data-pdf-density="relaxed"] th,td{padding:9px 10px}
    body[data-pdf-density="relaxed"] .cover{padding:22px 24px 16px}`;
    }
    if (d === "editorial") {
      return `
    body[data-pdf-density="editorial"] .page{padding:18px 12px 0}
    body[data-pdf-density="editorial"] .page-hero h2{font-size:22px}
    body[data-pdf-density="editorial"] .stat{padding:16px 18px}
    body[data-pdf-density="editorial"] .stat .v{font-size:17px}
    body[data-pdf-density="editorial"] h2{margin:22px 0 12px;font-size:16px}
    body[data-pdf-density="editorial"] th,td{padding:10px 12px;line-height:1.55}
    body[data-pdf-density="editorial"] .cover{padding:28px 30px 20px}
    body[data-pdf-density="editorial"] .muted{font-size:12px;line-height:1.55}`;
    }
    return "";
  }
  function pdfStyles(theme = "light", { density = "executive", accent = "teal" } = {}) {
    const dark = theme === "dark";
    const pal = PDF_ACCENTS[accent] || PDF_ACCENTS.teal;
    const ink = dark ? "#e8f0ee" : "#12222a";
    const brand = dark ? "#e8f0ee" : pal.brand;
    const accentColor = pal.accent;
    const warm = pal.warm;
    const muted = dark ? "#9aafb4" : "#5d7078";
    const soft = dark ? "#7a9096" : "#8a9aa1";
    const line = dark ? "#2a4a4e" : "#e2e8e6";
    const lineSoft = dark ? "#1e383c" : "#eef2f1";
    const card2 = dark ? "#0f2c30" : "#fff";
    const cardAlt = dark ? "#0c2428" : "#f8fbfa";
    const thBg = dark ? "#0a1f22" : "#f3f7f6";
    const bodyBg = dark ? "#071618" : "#fff";
    const screenBg = dark ? "#041012" : "#e8eeec";
    return `
  @page { size: A4; margin: 10mm; }
  *{box-sizing:border-box}
  html,body{-webkit-print-color-adjust:exact;print-color-adjust:exact}
  body{font-family:Georgia,"Times New Roman",serif;color:${ink};margin:0;line-height:1.45;background:${bodyBg};--pdf-accent:${accentColor};--pdf-warm:${warm};--pdf-brand:${brand}}
  ${coverStyles(theme, pal)}
  .page{padding:8px 4px 0;page-break-before:always;break-before:page;min-height:0}
  .page-hero{display:flex;align-items:flex-end;justify-content:space-between;gap:12px;margin-bottom:12px;padding-bottom:8px;border-bottom:2px solid ${dark ? accentColor : pal.brand}}
  .page-hero h2{margin:0;border:0;padding:0;font-size:18px;color:${brand}}
  .muted{font-size:11px;color:${muted};margin:0}
  h2{font-size:14px;margin:14px 0 8px;padding:0 0 4px 10px;border-left:3px solid ${warm};color:${brand};break-after:avoid}
  ${densityCss(density)}
  .grid{display:grid;grid-template-columns:1fr 1fr;gap:10px}
  .grid.three{grid-template-columns:1fr 1fr 1fr}
  .stat{border:1px solid ${line};border-radius:12px;padding:10px 12px;background:linear-gradient(180deg,${card2},${cardAlt});break-inside:avoid}
  .stat .l{font-size:9px;text-transform:uppercase;letter-spacing:.06em;color:${muted}}
  .stat .v{font-size:14px;margin-top:3px;color:${brand};font-weight:600;overflow-wrap:anywhere}
  .badge{font-size:9px;margin-left:5px;padding:2px 5px;border-radius:999px;font-weight:600}
  .badge.up{background:${dark ? "#143528" : "#e5f4ec"};color:${dark ? "#7dcea0" : "#1f6b4f"}}
  .badge.down{background:${dark ? "#3a1f1a" : "#f8e8e4"};color:${dark ? "#f0a090" : "#b54a38"}}
  .glance{display:flex;flex-wrap:wrap;gap:8px;margin:10px 0 4px}
  .glance.five .glance-item{flex-basis:17%}
  .grid>.chart-card:last-child:nth-child(odd){grid-column:1/-1}
  .row-note{display:block;font-size:9px;color:${soft}}
  .dial{display:flex;align-items:center;gap:10px}.dial svg{width:44px;height:44px;flex:none}
  .block>h3{margin:0 0 4px;font-size:13px;color:${brand}}
  .glance-item{flex:1 1 22%;min-width:0;border:1px solid ${line};border-radius:10px;padding:8px 10px;background:${cardAlt};break-inside:avoid}
  .glance-item .l{font-size:9px;text-transform:uppercase;letter-spacing:.05em;color:${muted}}
  .glance-item .v{font-size:13px;font-weight:600;color:${brand};margin-top:2px}
  .glance-item .s{font-size:9px;color:${soft};margin-top:2px}
  table{width:100%;border-collapse:collapse;font-size:11px;border:1px solid ${line};border-radius:10px;margin-top:6px;break-inside:auto;page-break-inside:auto}
  thead{display:table-header-group}
  tbody{display:table-row-group}
  tr{break-inside:avoid;page-break-inside:avoid}
  th,td{padding:7px 8px;border-bottom:1px solid ${lineSoft};text-align:left;vertical-align:top}
  tr:last-child td{border-bottom:0}
  th{font-size:9px;text-transform:uppercase;letter-spacing:.04em;color:${muted};background:${thBg}}
  td.n,th.n{text-align:right;font-variant-numeric:tabular-nums}
  .swatch{display:inline-block;width:8px;height:8px;border-radius:50%;margin-right:6px}
  .chart-card{border:1px solid ${line};border-radius:12px;padding:10px 12px;background:${card2};break-inside:avoid;margin-top:8px}
  .chart-card h3{margin:0 0 4px;font-size:12px;color:${brand}}
  .chart-card .muted{margin-bottom:6px}
  .donut{width:120px;height:120px;display:block;margin:4px auto;max-width:100%}
  .hbar-chart{width:100%;max-width:380px;height:auto;display:block;margin-top:4px}
  .yoy-chart{width:100%;max-width:100%;height:200px;display:block;margin:4px 0;background:${cardAlt};border:1px solid ${lineSoft};border-radius:10px}
  .table-scroll{display:block;width:100%;max-width:100%;overflow-x:visible}
  .chart-row{display:grid;grid-template-columns:140px 1fr;gap:10px;align-items:center}
  .legend-row{display:flex;flex-wrap:wrap;gap:8px;font-size:10px;color:${muted};margin-top:4px}
  /* Keep small cards together; let long ledger tables flow across pages so we don't leave blank sheets. */
  .block{break-inside:auto;page-break-inside:auto}
  .block.keep{break-inside:avoid;page-break-inside:avoid}
  .ledger-block h2{break-after:avoid;page-break-after:avoid}
  @media screen{
    body{background:${screenBg};padding:18px 12px 36px}
    /* Preview sheets match printed A4 (including @page margins as inner padding). */
    .cover,.page{
      width:210mm;max-width:100%;
      min-height:297mm;margin:0 auto 18px;
      box-shadow:0 14px 40px rgba(20,36,40,${dark ? ".45" : ".12"});
    }
    .cover{
      height:297mm;max-height:297mm;padding:10mm;
      border-radius:6px;overflow:hidden;
    }
    .page{
      background:${card2};padding:10mm;border-radius:6px;
      border:1px solid ${line};
    }
  }
  /* Narrow iframe / phone preview — stack grids; scroll wide tables inside the page. */
  @media screen and (max-width:720px){
    body{padding:10px 6px 24px}
    .cover,.page{width:100%;min-height:0;margin:0 auto 12px;overflow-x:hidden}
    .cover{height:auto;max-height:none;padding:12px}
    .page{padding:12px}
    .grid,.grid.three{grid-template-columns:1fr;gap:8px}
    .glance-item,.glance.five .glance-item{flex-basis:45%}
    .chart-row{grid-template-columns:1fr;justify-items:center}
    .donut{width:100px;height:100px}
    .legend-row{justify-content:center}
    .page-hero{flex-direction:column;align-items:flex-start}
    .yoy-chart{height:160px;max-width:100%}
    .table-scroll{
      overflow-x:auto;-webkit-overflow-scrolling:touch;overscroll-behavior-x:contain;
      max-width:100%;border:1px solid ${line};border-radius:10px;background:${cardAlt};
    }
    .table-scroll > table{width:max-content;min-width:100%;margin-top:0;border:0}
    .table-scroll th,.table-scroll td{white-space:nowrap}
  }
  @media screen and (max-width:420px){
    .stat .v{font-size:13px}
    .glance-item,.glance.five .glance-item{flex-basis:100%}
  }
  @media print{
    body{background:${bodyBg}}
    .page{box-shadow:none;border:0;border-radius:0}
    .table-scroll{overflow:visible;border:0;background:transparent}
    .table-scroll > table{width:100%;min-width:0}
    .table-scroll th,.table-scroll td{white-space:normal}
  }`;
  }
  function withScrollableTables(html) {
    return String(html || "").replaceAll("<table>", '<div class="table-scroll"><table>').replaceAll("</table>", "</table></div>");
  }
  function yearDashboardHtml(state2, yearId, currency, theme = "light", sections = null) {
    const year = state2.years[yearId];
    if (!year) return "";
    const sec = normalizePdfSections(sections);
    const m = yearMetrics(year);
    const yoy = yearOverYear(state2, yearId);
    const { usa, india, more: others } = placesOf(state2);
    const rates = ratesSaid(state2, year);
    const lead = india ? "IN" : [...usa ? ["US"] : [], ...others].reduce((most, x) => homeMetrics(m, x).expenseUsd > homeMetrics(m, most).expenseUsd ? x : most);
    const cats = categoryBreakdown(year, lead, state2.customCategories);
    const drivers = topDrivers(year, 12);
    const named = (country, id) => categoryMeta(kindFor(country, "expense"), id, "other", state2.customCategories);
    const alloc = moneyAllocation(year);
    const wealth = wealthMix(year);
    const show = showIn(currency, year);
    const fromUsd = show.usd;
    const fromInr = (n) => show.from("IN", n);
    const unit = currency;
    const toDashUsd = show.value;
    const more = others.map((x) => ({ ...homeMetrics(m, x), rate: knownRate(year, x), name: homeName(x), color: homeColor(state2, x) }));
    const places = homesOf(state2).map((x) => esc(homeName(x)));
    const given = (id) => [
      ...india ? [`India ${fromInr(m[`${id}Inr`])}`] : [],
      ...usa ? [`USA ${fromUsd(m[`${id}Usa`])}`] : [],
      ...more.map((x) => `${esc(x.name)} ${show.from(x.country, x.giving[id])}`)
    ].join(" · ");
    const insight = insightNarrative(state2, yearId);
    const chartYears = yearsThroughFocus(state2, yearId);
    const metrics = chartYears.map((y) => ({ y, ...yearMetrics(state2.years[y]) }));
    const yoySeries = [
      {
        label: "Expenses",
        color: "#c45c48",
        values: metrics.map(
          (x) => toDashUsd(x.spendPool)
        )
      },
      { label: "Savings", color: "#2a8f6a", values: metrics.map((x) => toDashUsd(x.savings)) }
    ];
    const trendSeries = [
      { label: "Savings", color: "#2a8f6a", values: metrics.map((x) => toDashUsd(x.savings)) },
      { label: "Investments", color: "#1a6b6e", values: metrics.map((x) => toDashUsd(x.investPool)) },
      { label: "Net savings", color: "#3d7a9a", values: metrics.map((x) => toDashUsd(x.net)) }
    ];
    const spendSegs = [
      ...usa ? [{ v: m.usa, c: "#c45c48", label: "USA" }] : [],
      ...india ? [{ v: m.indiaUsd, c: "#d4a04a", label: "India" }] : [],
      ...more.map((x) => ({ v: x.expenseUsd, c: x.color, label: x.name }))
    ];
    const givingSegs = [
      { v: m.zakatUsd, c: "#6b4f8a", label: "Zakat" },
      { v: m.sadaqahUsd, c: "#8a6a4a", label: "Sadaqah" },
      { v: m.mosqueUsd, c: "#8a6ab0", label: "Mosque" },
      { v: m.fitrahUsd, c: "#9b7ac4", label: "Fitrah" },
      { v: m.donationsUsd, c: "#a88bcf", label: "Donations" }
    ];
    const allocSegs = alloc.map((a) => ({ v: a.amount, c: a.color, label: a.label }));
    const wealthSegs = wealth.map((a) => ({ v: a.amount, c: a.color, label: a.label }));
    const catBars = cats.map((c) => ({
      label: c.meta.label,
      v: lead === "IN" && currency === "INR" ? c.amount : show.value(c.amount / rateFor(year, lead)),
      c: c.meta.color,
      amt: `${show.from(lead, c.amount)} · ${c.share}`
    }));
    const itemsRows = (year.items || []).slice().sort((a, b) => (Number(b.amount) || 0) - (Number(a.amount) || 0)).map((item) => {
      const cat = named("IN", item.category);
      return `<tr><td>${esc(item.label || "—")}</td><td>${esc(cat.label)}</td><td class="n">${fromInr(item.amount)}</td></tr>`;
    }).join("");
    const incomeRows = (year.income || []).map((item) => `<tr><td>${esc(item.label || "—")}</td><td class="n">${fromInr(item.amount)}</td></tr>`).join("");
    const usaItemsRows = (year.usaItems || []).slice().sort((a, b) => (Number(b.amount) || 0) - (Number(a.amount) || 0)).map((item) => `<tr><td>${esc(item.label || "—")}</td><td>${esc(named("US", item.category).label)}</td><td class="n">${fromUsd(item.amount)}</td></tr>`).join("");
    const usaIncomeRows = (year.usaIncome || []).map((item) => `<tr><td>${esc(item.label || "—")}</td><td class="n">${fromUsd(item.amount)}</td></tr>`).join("");
    const investRows = (list, money) => (list || []).map((item) => `<tr><td>${esc(item.label || "—")}</td><td class="n">${money(item.amount)}</td></tr>`).join("");
    const investBlock = (name, list, money) => `
    <div class="block ledger-block">
      <h2>${name} investments (${(list || []).length})</h2>
      <table>
        <thead><tr><th>Item</th><th class="n">Amount</th></tr></thead>
        <tbody>${investRows(list, money) || `<tr><td colspan="2">No investments</td></tr>`}</tbody>
      </table>
    </div>`;
    const catTableRows = cats.length ? cats.map(
      (c) => `<tr><td><span class="swatch" style="background:${safeCssColor(named("IN", c.id).color)}"></span>${esc(named("IN", c.id).label)}</td><td class="n">${fromInr(c.amount)}</td><td class="n">${c.share}</td></tr>`
    ).join("") : `<tr><td colspan="3">No India expenses yet</td></tr>`;
    const snapshotPage = `
  <section class="page" data-pdf-block="snapshot">
    <div class="page-hero">
      <div>
        <h2>${esc(year.label)} · Household dashboard</h2>
        <p class="muted">Amounts in ${unit}${rates.length ? ` · Exchange rate ${rates.join(", ")}` : ""}</p>
      </div>
      <p class="muted" style="max-width:34ch">${esc(insight)}</p>
    </div>

    <div class="grid three block">
      <div class="stat"><div class="l">Total income</div><div class="v">${fromUsd(m.incomePool)} ${badge(yoy?.incomePct)}</div></div>
      <div class="stat"><div class="l">Total expenses</div><div class="v">${fromUsd(m.spendPool)} ${badge(yoy?.spentPct)}</div></div>
      <div class="stat"><div class="l">Total savings</div><div class="v">${fromUsd(m.savings)} ${badge(yoy?.savingsPct)}</div></div>
      <div class="stat"><div class="l">Total investments</div><div class="v">${fromUsd(m.investPool)} ${badge(yoy?.investPct)}</div></div>
      <div class="stat"><div class="l">Total zakat</div><div class="v">${fromUsd(m.zakatUsd)} ${badge(yoy?.zakatPct)}</div></div>
      <div class="stat"><div class="l">Net cash</div><div class="v">${fromUsd(m.net)} ${badge(yoy?.netPct)}</div></div>
    </div>

    <div class="glance block">
      ${usa ? `<div class="glance-item"><div class="l">USA expenses</div><div class="v">${fromUsd(m.usa)}</div><div class="s">USA books</div></div>
      ` : ""}${india ? `<div class="glance-item"><div class="l">India expenses</div><div class="v">${fromUsd(m.indiaUsd)}</div><div class="s">India books</div></div>
      ` : ""}${more.map((x) => `<div class="glance-item"><div class="l">${esc(x.name)} expenses</div><div class="v">${fromUsd(x.expenseUsd)}</div>${x.rate ? `<div class="s">At ${rateWords2(x.rate)} to $1</div>` : ""}</div>`).join("")}
      <div class="glance-item"><div class="l">Zakat</div><div class="v">${fromUsd(m.zakatUsd)}</div><div class="s">${given("zakat")}</div></div>
      <div class="glance-item"><div class="l">Sadaqah</div><div class="v">${fromUsd(m.sadaqahUsd)}</div><div class="s">${given("sadaqah")}</div></div>
      <div class="glance-item"><div class="l">Mosque</div><div class="v">${fromUsd(m.mosqueUsd)}</div><div class="s">${given("mosque")}</div></div>
      <div class="glance-item"><div class="l">Fitrah</div><div class="v">${fromUsd(m.fitrahUsd)}</div><div class="s">${given("fitrah")}</div></div>
      <div class="glance-item"><div class="l">Donations</div><div class="v">${fromUsd(m.donationsUsd)}</div><div class="s">${given("donations")}</div></div>
      <div class="glance-item"><div class="l">Giving total</div><div class="v">${fromUsd(m.givingUsd)}</div><div class="s">Zakat + Sadaqah + Mosque + Fitrah + Donations</div></div>
    </div>

    <div class="grid block">
      <div class="chart-card">
        <h3>Spend mix · ${unit}</h3>
        <p class="muted">${places.join(" · ")}</p>
        <div class="chart-row">
          ${svgDonut(spendSegs)}
          <div class="legend-row" style="flex-direction:column;gap:6px">
            ${usa ? `<span><span class="swatch" style="background:#c45c48"></span>USA ${fromUsd(m.usa)}</span>
            ` : ""}${india ? `<span><span class="swatch" style="background:#d4a04a"></span>India ${fromUsd(m.indiaUsd)}</span>
            ` : ""}${more.map((x) => `<span><span class="swatch" style="background:${x.color}"></span>${esc(x.name)} ${fromUsd(x.expenseUsd)}</span>`).join("")}
          </div>
        </div>
      </div>
      <div class="chart-card">
        <h3>Giving · ${unit}</h3>
        <p class="muted">Zakat · Sadaqah · Mosque · Fitrah · Donations</p>
        <div class="chart-row">
          ${m.givingUsd > 0 ? svgDonut(givingSegs) : `<p class="muted">No giving lines yet.</p>`}
          <div class="legend-row" style="flex-direction:column;gap:6px">
            <span><span class="swatch" style="background:#6b4f8a"></span>Zakat ${fromUsd(m.zakatUsd)}</span>
            <span><span class="swatch" style="background:#8a6a4a"></span>Sadaqah ${fromUsd(m.sadaqahUsd)}</span>
            <span><span class="swatch" style="background:#8a6ab0"></span>Mosque ${fromUsd(m.mosqueUsd)}</span>
            <span><span class="swatch" style="background:#9b7ac4"></span>Fitrah ${fromUsd(m.fitrahUsd)}</span>
            <span><span class="swatch" style="background:#a88bcf"></span>Donations ${fromUsd(m.donationsUsd)}</span>
          </div>
        </div>
      </div>
      <div class="chart-card">
        <h3>Where money goes · ${unit}</h3>
        <p class="muted">Expenses · savings · investments</p>
        <div class="chart-row">
          ${svgDonut(allocSegs)}
          <div class="legend-row" style="flex-direction:column;gap:6px">
            ${alloc.map((a) => `<span><span class="swatch" style="background:${safeCssColor(a.color)}"></span>${esc(a.label)} ${fromUsd(a.amount)}</span>`).join("") || "<span>No data</span>"}
          </div>
        </div>
      </div>
    </div>

    <div class="grid block">
      <div class="chart-card">
        <h3>${esc(homeName(lead))} by category · ${unit}</h3>
        <p class="muted">Largest buckets this year</p>
        ${catBars.length ? svgHBars(catBars, { theme }) : `<p class="muted">No categorised ${esc(homeName(lead))} expenses yet.</p>`}
      </div>
      <div class="chart-card">
        <h3>Wealth mix · ${unit}</h3>
        <p class="muted">Savings &amp; investment stack</p>
        <div class="chart-row">
          ${svgDonut(wealthSegs, { hole: 0.5 })}
          <div class="legend-row" style="flex-direction:column;gap:6px">
            ${wealth.map((a) => `<span><span class="swatch" style="background:${safeCssColor(a.color)}"></span>${esc(a.label)} ${fromUsd(a.amount)}</span>`).join("") || "<span>No data</span>"}
          </div>
        </div>
      </div>
    </div>
  </section>`;
    const dash = dashboardFigures(state2, yearId, currency);
    const RATE_COLORS = { "savings-rate": "#2a8f6a", "expense-rate": "#c45c48", "invest-rate": "#7b5cc4", "giving-rate": "#b8893d" };
    const plainChange = (x) => x.change == null ? "" : `<div class="s">${Math.abs(x.change) < 0.5 ? "no change" : `${x.change > 0 ? "up" : "down"} ${Math.abs(x.change).toFixed(0)}%`}</div>`;
    const dial = (x) => {
      const part2 = Math.max(0, Math.min(100, parseFloat(x.value) || 0));
      return `<div class="glance-item dial"><svg viewBox="0 0 36 36" aria-hidden="true"><circle cx="18" cy="18" r="15.9" fill="none" stroke="${theme === "dark" ? "#24474b" : "#e3ecea"}" stroke-width="3.6"/>${part2 > 0 ? `<circle cx="18" cy="18" r="15.9" fill="none" stroke="${RATE_COLORS[x.id]}" stroke-width="3.6" stroke-dasharray="${part2} 100" transform="rotate(-90 18 18)"/>` : ""}</svg><div><div class="l">${esc(x.label)}</div><div class="v">${esc(x.value)}</div>${plainChange(x)}</div></div>`;
    };
    const ratesBlocks = `
    <div class="block"><h3>Out of everything earned</h3><div class="glance">${dash.rates.map(dial).join("")}</div></div>
    <div class="block"><h3>Giving · ${unit}</h3><div class="glance five">${dash.giving.map((x) => `<div class="glance-item"><div class="l">${esc(x.label)}</div><div class="v">${esc(x.value)}</div>${plainChange(x)}</div>`).join("")}</div></div>`;
    const spentHomes = dash.homes.filter((x) => x.categories.length);
    const countryBlocks2 = `
    <div class="grid block">${spentHomes.map((x) => `
      <div class="chart-card">
        <h3>Most spent in ${esc(x.inName)} · ${unit}</h3>
        ${svgHBars(x.categories.map((c) => ({ label: c.label, v: c.amount, c: safeCssColor(c.color), amt: c.value })), { theme })}
      </div>`).join("")}</div>
    <div class="grid block">${spentHomes.filter((x) => dash.biggestBy[x.id]?.length).map((x) => `
      <div class="chart-card">
        <h3>Biggest in ${esc(x.inName)}, by category</h3>
        <table><tbody>${dash.biggestBy[x.id].map((c) => `<tr><td><span class="swatch" style="background:${safeCssColor(c.color)}"></span>${esc(c.name)}${c.lines[0].name === "Added in Family" ? "" : `<span class="row-note">${esc(c.lines[0].name)}</span>`}</td><td class="n">${esc(c.lines[0].value)}</td></tr>`).join("")}</tbody></table>
      </div>`).join("")}</div>`;
    const homesPage = `
  <section class="page" data-pdf-block="dashboard">
    <div class="page-hero">
      <div>
        <h2>${esc(year.label)} · ${sec.rates ? "Rates and giving" : "Each country"}</h2>
        <p class="muted">${esc(dash.previousYear ? `Changes are since ${dash.previousYear}` : "Shares are of everything earned")} · ${unit}</p>
      </div>
    </div>
    ${sec.rates ? ratesBlocks : ""}${sec.countries ? countryBlocks2 : ""}
  </section>`;
    const chartsPage = `
  <section class="page" data-pdf-block="charts">
    <div class="page-hero">
      <div>
        <h2>${esc(year.label)} · Charts &amp; comparisons</h2>
        <p class="muted">Year-over-year, trajectory, categories, and drivers · ${unit}</p>
      </div>
    </div>

    <div class="grid block">
      <div class="chart-card">
        <h3>Year-over-year · ${unit}</h3>
        <p class="muted">Total expenses (${places.join(" + ")}) &amp; savings</p>
        ${svgGroupedBars(chartYears, yoySeries, theme)}
      </div>
      <div class="chart-card">
        <h3>Savings trajectory · ${unit}</h3>
        <p class="muted">Savings · investments · net savings</p>
        ${svgLineChart(chartYears, trendSeries, theme)}
      </div>
    </div>

    ${india ? `<div class="block">
      <h2>Category mix (India)</h2>
      <table>
        <thead><tr><th>Category</th><th class="n">Amount</th><th class="n">Share</th></tr></thead>
        <tbody>${catTableRows}</tbody>
      </table>
    </div>

    <div class="block">
      <h2>Top India transactions</h2>
      <table>
        <thead><tr><th>#</th><th>Item</th><th>Category</th><th class="n">Amount</th><th class="n">%</th></tr></thead>
        <tbody>
          ${drivers.length ? drivers.map(
      (d, i) => `<tr><td>${i + 1}</td><td>${esc(d.label)}</td><td>${esc(named("IN", d.categoryId).label)}</td><td class="n">${fromInr(d.amount)}</td><td class="n">${d.share}</td></tr>`
    ).join("") : `<tr><td colspan="5">No items yet</td></tr>`}
        </tbody>
      </table>
    </div>

    ` : ""}${[...year.usaItems?.length ? [{ country: "US", name: "USA" }] : [], ...more].map((x) => {
      const top2 = topDrivers(year, 12, x.country);
      return `<div class="block">
      <h2>Category mix (${esc(x.name)})</h2>
      <table>
        <thead><tr><th>Category</th><th class="n">Amount</th><th class="n">Share</th></tr></thead>
        <tbody>${categoryBreakdown(year, x.country, state2.customCategories).map((c) => `<tr><td><span class="swatch" style="background:${safeCssColor(named(x.country, c.id).color)}"></span>${esc(named(x.country, c.id).label)}</td><td class="n">${show.from(x.country, c.amount)}</td><td class="n">${c.share}</td></tr>`).join("") || `<tr><td colspan="3">No ${esc(x.name)} expenses yet</td></tr>`}</tbody>
      </table>
    </div>
    <div class="block">
      <h2>Top ${esc(x.name)} transactions</h2>
      <table>
        <thead><tr><th>#</th><th>Item</th><th>Category</th><th class="n">Amount</th><th class="n">%</th></tr></thead>
        <tbody>${top2.map((d, i) => `<tr><td>${i + 1}</td><td>${esc(d.label)}</td><td>${esc(named(x.country, d.categoryId).label)}</td><td class="n">${show.from(x.country, d.amount)}</td><td class="n">${d.share}</td></tr>`).join("") || `<tr><td colspan="5">No items yet</td></tr>`}</tbody>
      </table>
    </div>`;
    }).join("")}
    <div class="block">
      <h2>Savings &amp; investments</h2>
      <table>
        <tbody>
          ${usa ? `<tr><td>USA income</td><td class="n">${fromUsd(m.usaIncomeUsd)}</td></tr>
          <tr><td>USA net (income − expenses)</td><td class="n">${fromUsd(m.usaSavings)}</td></tr>
          ` : ""}${india ? `<tr><td>India income</td><td class="n">${fromInr(m.incomeInr)}</td></tr>
          <tr><td>India net (income − expenses)</td><td class="n">${fromUsd(m.indiaSavings)}</td></tr>
          ` : ""}${more.map((x) => `<tr><td>${esc(x.name)} income</td><td class="n">${show.from(x.country, x.income)}</td></tr><tr><td>${esc(x.name)} net (income − expenses)</td><td class="n">${fromUsd(x.savings)}</td></tr><tr><td>${esc(x.name)} investments</td><td class="n">${show.from(x.country, x.invest)}</td></tr>`).join("")}
          <tr><td>Total savings</td><td class="n">${fromUsd(m.savings)}</td></tr>
          ${india ? `<tr><td>India investments</td><td class="n">${fromInr(m.indiaInvestInr)}</td></tr>
          ` : ""}${usa ? `<tr><td>USA investments</td><td class="n">${fromUsd(m.usaInvest)}</td></tr>
          ` : ""}<tr><td>Investments total</td><td class="n">${fromUsd(m.investPool)}</td></tr>
          <tr><td>Net cash</td><td class="n">${fromUsd(m.net)}</td></tr>
        </tbody>
      </table>
    </div>

    <div class="block">
      <h2>Year comparison · ${unit}</h2>
      <table>
        <thead><tr><th>Year</th>${usa ? `<th class="n">USA expenses</th>` : ""}${india ? `<th class="n">India expenses</th>` : ""}${more.map((x) => `<th class="n">${esc(x.name)} expenses</th>`).join("")}<th class="n">Zakat</th><th class="n">Sadaqah</th><th class="n">Savings</th><th class="n">Investments</th><th class="n">Net savings</th></tr></thead>
        <tbody>
          ${metrics.map(
      (c) => `<tr><td>${esc(c.y)}</td>${[...usa ? [c.usa] : [], ...india ? [c.indiaUsd] : [], ...more.map((x) => homeMetrics(c, x.country).expenseUsd), c.zakatUsd, c.sadaqahUsd, c.savings, c.investPool, c.net].map((n) => `<td class="n">${showIn(currency, state2.years[c.y]).usd(n)}</td>`).join("")}</tr>`
    ).join("")}
        </tbody>
      </table>
    </div>
  </section>`;
    const ledgerPage = `
  <section class="page" data-pdf-block="ledger">
    <div class="page-hero">
      <div>
        <h2>${esc(year.label)} · Every transaction</h2>
        <p class="muted">Expenses, income and investments in ${places.join(", ")} · ${unit}</p>
      </div>
    </div>

    ${india ? `<div class="block ledger-block">
      <h2>All India expenses (${(year.items || []).length})</h2>
      <table>
        <thead><tr><th>Item</th><th>Category</th><th class="n">Amount</th></tr></thead>
        <tbody>${itemsRows || `<tr><td colspan="3">No expenses</td></tr>`}</tbody>
      </table>
    </div>

    <div class="block ledger-block">
      <h2>India income (${(year.income || []).length})</h2>
      <table>
        <thead><tr><th>Item</th><th class="n">Amount</th></tr></thead>
        <tbody>${incomeRows || `<tr><td colspan="2">No income rows</td></tr>`}</tbody>
      </table>
    </div>

    ${investBlock("India", year.indiaInvestItems, fromInr)}

    ` : ""}${usa ? `<div class="block ledger-block">
      <h2>USA expenses (${(year.usaItems || []).length})</h2>
      <table>
        <thead><tr><th>Item</th><th>Category</th><th class="n">Amount</th></tr></thead>
        <tbody>${usaItemsRows || `<tr><td colspan="3">No expenses</td></tr>`}</tbody>
      </table>
    </div>

    <div class="block ledger-block">
      <h2>USA income (${(year.usaIncome || []).length})</h2>
      <table>
        <thead><tr><th>Item</th><th class="n">Amount</th></tr></thead>
        <tbody>${usaIncomeRows || `<tr><td colspan="2">No income rows</td></tr>`}</tbody>
      </table>
    </div>

    ${investBlock("USA", year.usaInvestItems, fromUsd)}

    ` : ""}${more.map((x) => {
      const cells = (item) => `<td>${esc(item.label || "—")}</td>`;
      const own = (n) => `<td class="n">${show.from(x.country, n)}</td>`;
      const table = (type, title, heads, row2) => {
        const list = listFor(year, x.country, type);
        return `<div class="block ledger-block"><h2>${esc(x.name)} ${title} (${list.length})</h2><table><thead><tr>${heads}</tr></thead><tbody>${list.map((i) => `<tr>${row2(i)}</tr>`).join("") || `<tr><td colspan="3">Nothing yet</td></tr>`}</tbody></table></div>`;
      };
      return table("expense", "expenses", `<th>Item</th><th>Category</th><th class="n">Amount</th>`, (i) => `${cells(i)}<td>${esc(named(x.country, i.category).label)}</td>${own(i.amount)}`) + table("income", "income", `<th>Item</th><th class="n">Amount</th>`, (i) => cells(i) + own(i.amount)) + investBlock(esc(x.name), listFor(year, x.country, "invest"), (n) => show.from(x.country, n));
    }).join("")}
  </section>`;
    return `${sec.snapshot ? snapshotPage : ""}${sec.rates || sec.countries ? homesPage : ""}${sec.charts ? chartsPage : ""}${sec.ledger ? ledgerPage : ""}`;
  }
  function comparisonHtml(state2, years, currency, opts = {}) {
    if (years.length < 2 && opts.scope !== "compare") return "";
    const list = years.length ? years : Object.keys(state2.years).sort();
    if (list.length < 2) return "";
    const metrics = list.map((y) => ({ y, ...yearMetrics(state2.years[y]), show: showIn(currency, state2.years[y]) }));
    const unit = currency;
    const { usa, india, more } = placesOf(state2);
    const series = [
      ...usa ? [{ label: "USA exp", color: "#c45c48", values: metrics.map((x) => x.show.value(x.usa)) }] : [],
      ...india ? [{ label: "India exp", color: "#d4a04a", values: metrics.map((x) => x.show.value(x.indiaUsd)) }] : [],
      ...more.map((c) => ({ label: `${homeName(c)} exp`, color: homeColor(state2, c), values: metrics.map((x) => x.show.value(homeMetrics(x, c).expenseUsd)) })),
      { label: "Zakat", color: "#6b4f8a", values: metrics.map((x) => x.show.value(x.zakatUsd)) },
      { label: "Sadaqah", color: "#8a6a4a", values: metrics.map((x) => x.show.value(x.sadaqahUsd)) },
      { label: "Savings", color: "#2a8f6a", values: metrics.map((x) => x.show.value(x.savings)) },
      { label: "Invest", color: "#1a6b6e", values: metrics.map((x) => x.show.value(x.investPool)) },
      { label: "Net", color: "#5b4d8a", values: metrics.map((x) => x.show.value(x.net)) }
    ];
    let deltaBlock = "";
    if (opts.scope === "compare" && metrics.length === 2) {
      const [a, b] = metrics;
      const delta = (cur, prev) => {
        const change = prev === 0 ? cur ? 100 : 0 : (cur - prev) / prev * 100;
        return Math.abs(change) >= MOST_CHANGE ? null : change;
      };
      const rows3 = [
        ...usa ? [["USA expenses", a.usa, b.usa, delta(b.usa, a.usa)]] : [],
        ...india ? [["India expenses", a.indiaUsd, b.indiaUsd, delta(b.indiaUsd, a.indiaUsd)]] : [],
        ...more.map((x) => [`${esc(homeName(x))} expenses`, homeMetrics(a, x).expenseUsd, homeMetrics(b, x).expenseUsd, delta(homeMetrics(b, x).expenseUsd, homeMetrics(a, x).expenseUsd)]),
        ["Zakat", a.zakatUsd, b.zakatUsd, delta(b.zakatUsd, a.zakatUsd)],
        ["Sadaqah", a.sadaqahUsd, b.sadaqahUsd, delta(b.sadaqahUsd, a.sadaqahUsd)],
        ["Total savings", a.savings, b.savings, delta(b.savings, a.savings)],
        ["Investments", a.investPool, b.investPool, delta(b.investPool, a.investPool)],
        ["Net savings", a.net, b.net, delta(b.net, a.net)]
      ];
      deltaBlock = `
      <div class="block">
        <h2>Side-by-side comparison</h2>
        <table>
          <thead><tr><th>Metric</th><th class="n">${esc(a.y)}</th><th class="n">${esc(b.y)}</th><th class="n">Change</th></tr></thead>
          <tbody>
            ${rows3.map(
        ([label, av, bv, pct2]) => `<tr><td>${label}</td><td class="n">${a.show.usd(av)}</td><td class="n">${b.show.usd(bv)}</td><td class="n">${badge(pct2)}</td></tr>`
      ).join("")}
          </tbody>
        </table>
      </div>`;
    }
    return `
  <section class="page">
    <div class="page-hero">
      <div>
        <h2>Selected years · ${unit}</h2>
        <p class="muted">${esc(list.join(" · "))}</p>
      </div>
    </div>
    <div class="chart-card block">
      <h3>Comparison chart</h3>
      ${svgGroupedBars(list, series)}
    </div>
    ${deltaBlock}
  </section>`;
  }
  function buildPdfDocument(state2, yearIdOrOpts = {}) {
    const raw = typeof yearIdOrOpts === "string" || typeof yearIdOrOpts === "number" ? { yearId: String(yearIdOrOpts), scope: "latest", currency: "USD" } : { scope: "latest", currency: "USD", ...yearIdOrOpts };
    const opts = normalizePdfExportOpts(raw);
    const { currency, theme, density, accent, sections } = opts;
    const years = resolvePdfYears(state2, opts);
    const focusId = years[years.length - 1] || String(state2.activeYear || "");
    const focus = state2.years[focusId];
    const m = focus ? yearMetrics(focus) : { usa: 0, indiaUsd: 0, savings: 0, investPool: 0, fx: 1, more: [] };
    const show = showIn(currency, focus);
    const when = (/* @__PURE__ */ new Date()).toLocaleString("en-US", { dateStyle: "long", timeStyle: "short" });
    const title = scopeTitle(years, opts);
    const unit = currency;
    const { usa, india, both, more } = placesOf(state2);
    const others = both ? m.more : more.map((x) => homeMetrics(m, x));
    const chipsHtml = [
      `<span class="love-chip"><strong>Years</strong> ${esc(years.join(", ") || "—")}</span>`,
      `<span class="love-chip"><strong>Currency</strong> ${unit}</span>`,
      ...usa ? [`<span class="love-chip"><strong>USA</strong> ${show.usd(m.usa)}</span>`] : [],
      ...india ? [`<span class="love-chip"><strong>India</strong> ${show.usd(m.indiaUsd)}</span>`] : [],
      ...others.map((x) => `<span class="love-chip"><strong>${esc(homeName(x.country))}</strong> ${show.usd(x.expenseUsd)}</span>`),
      `<span class="love-chip"><strong>Savings</strong> ${show.usd(m.savings)}</span>`,
      `<span class="love-chip"><strong>Invest</strong> ${show.usd(m.investPool)}</span>`,
      ...ratesSaid(state2, focus).map((said2) => `<span class="love-chip"><strong>Rate</strong> ${said2}</span>`)
    ].join("");
    const cover = sections.cover ? renderCoverHtml({
      title: esc(title),
      unit,
      yearsLabel: esc(years.join(", ") || "—"),
      when: esc(when),
      brand: esc(APP_BRAND),
      places: [...india ? ["India"] : [], ...usa ? ["USA"] : [], ...others.map((x) => esc(homeName(x.country)))],
      ...both ? {} : { tag: "One niyyah — every amount kept clear, shared, and safe for our family." },
      chipsHtml
    }) : "";
    const yearPages = years.map((y) => yearDashboardHtml(state2, y, currency, theme, sections)).join("\n");
    const comparePage = sections.comparison ? comparisonHtml(state2, years, currency, opts) : "";
    return {
      theme,
      density,
      accent,
      title,
      css: pdfStyles(theme, { density, accent }),
      bodyHtml: withScrollableTables(`${cover}
  ${yearPages}
  ${comparePage}`)
    };
  }
  function serializePdfHtml(doc, { includeStyle = true, mountId = "" } = {}) {
    const styleBlock = includeStyle ? `<style>${doc.css}</style>
` : "";
    const mountAttr = mountId ? ` data-pdf-mount="${esc(mountId)}"` : "";
    return `<!doctype html>
<html data-theme="${doc.theme}">
<head>
<meta charset="utf-8" />
<meta name="viewport" content="width=device-width, initial-scale=1" />
<meta http-equiv="Content-Security-Policy" content="${pdfDocumentCsp()}" />
<meta name="referrer" content="no-referrer" />
<meta name="robots" content="noindex,nofollow" />
<title>${esc(APP_BRAND)} — ${esc(doc.title)} · Confidential</title>
${styleBlock}</head>
<body data-pdf-density="${esc(doc.density)}" data-pdf-accent="${esc(doc.accent)}"${mountAttr}>
  ${doc.bodyHtml}
</body>
</html>`;
  }
  function buildPdfHtml(state2, yearIdOrOpts = {}) {
    return serializePdfHtml(buildPdfDocument(state2, yearIdOrOpts), {
      includeStyle: true
    });
  }

  // src/escapeHtml.js
  var SAFE = { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" };
  function escapeHtml(str = "") {
    return String(str).replace(/[&<>"']/g, (c) => SAFE[c]);
  }

  // src/daily/overview.js
  var GIVEN = { zakat: "Zakat", sadaqah: "Sadaqah", mosque: "Mosque", fitrah: "Fitrah", donations: "Donations" };
  var nothing = () => Object.fromEntries(Object.keys(GIVEN).map((id) => [id, 0]));
  var plus2 = (map, key3, amount3) => map.set(key3, (map.get(key3) || 0) + amount3);
  var big = (a, b) => b.amount - a.amount || (a.id < b.id ? -1 : 1);
  function changeFrom(now, before) {
    if (!Number.isFinite(now) || !Number.isFinite(before) || now === null || before === null) return null;
    if (Math.abs(before) < 5e-3) return Math.abs(now) < 5e-3 ? 0 : now > 0 ? 100 : -100;
    const change = (now - before) / Math.abs(before) * 100;
    return Math.abs(change) >= MOST_CHANGE ? null : change;
  }
  var share2 = (part2, income) => income > 0 ? part2 / income * 100 : null;
  var ratesOf2 = (x) => ({ savings: share2(x.saved, x.income), expense: share2(x.expenses, x.income), invest: share2(x.invested, x.income), giving: share2(x.given, x.income) });
  function overviewOf(sums, entries) {
    const { book, whole: whole2, currency } = sums;
    const wallets = new Map(whole2.wallets.map((w) => [w.id, w]));
    const codes = sums.country ? [sums.country] : sums.countries;
    const homes = new Map(codes.map((country) => [country, { country, income: 0, expenses: 0, giving: nothing(), spent: /* @__PURE__ */ new Map(), most: /* @__PURE__ */ new Map(), put: /* @__PURE__ */ new Map() }]));
    const homeOf2 = (id) => homes.get(wallets.has(id) ? countryOf(wallets.get(id)) : "") ?? homes.get(codes[0]);
    const filed = /* @__PURE__ */ new Map();
    const givenAs = (country, id) => {
      const key3 = `${country} ${id}`;
      if (!filed.has(key3)) {
        const name = categoryOf(book, id)?.name ?? "Other";
        const category = ledgerCategory("expense", { category: id, name }, categoriesForKind(kindFor(country, "expense"), emptyCustomCategories()), false);
        filed.set(key3, resolveGivingCategory({ category, label: name, group: groupOf(book, id)?.name ?? "" }));
      }
      return filed.get(key3);
    };
    for (const entry2 of entries) {
      if (!sums.hasCounted(entry2)) continue;
      if (entry2.type === "transfer") {
        for (const home2 of homes.values()) {
          const here = (id) => {
            const w = wallets.get(id);
            return w && countryOf(w) === home2.country ? w : void 0;
          };
          const [from, to] = [here(entry2.wallet), here(entry2.to)];
          const [out, into] = [sums.investKind(from), sums.investKind(to)];
          if (out && into) continue;
          if (into) plus2(home2.put, into, sums.convertOn(entry2.date, sums.arrived(entry2), to.currency, currency));
          if (out) plus2(home2.put, out, -sums.convertOn(entry2.date, entry2.amount, from.currency, currency));
        }
        continue;
      }
      const [home, amount3] = [homeOf2(entry2.wallet), sums.worth(entry2)];
      if (!home) continue;
      if (entry2.type === "income") {
        home.income += amount3;
        continue;
      }
      home.expenses += amount3;
      plus2(home.spent, entry2.category, amount3);
      const gift = givenAs(home.country, entry2.category);
      if (gift) home.giving[gift] += amount3;
      if (amount3 > (home.most.get(entry2.category)?.amount ?? 0)) home.most.set(entry2.category, { amount: amount3, entry: entry2 });
    }
    const looks = (id) => ({ id, name: categoryOf(book, id)?.name ?? "Other", icon: categoryOf(book, id)?.icon ?? "tag.fill", color: lively(groupOf(book, id)?.color) });
    const list = [...homes.values()].map((home) => {
      const invested = [...home.put.values()].reduce((sum3, x) => sum3 + Math.max(0, x), 0);
      const given = Object.values(home.giving).reduce((sum3, x) => sum3 + x, 0);
      return {
        country: home.country,
        name: countryName(home.country),
        color: placeColor(codes, home.country),
        income: home.income,
        expenses: home.expenses,
        saved: home.income - home.expenses,
        invested,
        given,
        giving: home.giving,
        top: [...home.spent].map(([id, amount3]) => ({ ...looks(id), amount: amount3 })).filter((x) => x.amount > 4e-3).sort(big),
        biggest: [...home.most].map(([id, { amount: amount3, entry: entry2 }]) => ({ ...looks(id), amount: amount3, entry: entry2, title: titleOf(book, entry2) || TYPES[entry2.type] })).filter((x) => x.amount > 4e-3 && !isRent({ category: x.id, label: x.name })).sort(big)
      };
    }).filter((x) => x.income || x.expenses || x.invested || codes.length === 1);
    const add = (key3) => list.reduce((sum3, x) => sum3 + x[key3], 0);
    const all = { income: add("income"), expenses: add("expenses"), saved: add("saved"), invested: add("invested"), given: add("given") };
    const giving = Object.fromEntries(Object.keys(GIVEN).map((id) => [id, list.reduce((sum3, x) => sum3 + x.giving[id], 0)]));
    return { ...all, left: all.saved - all.invested, giving, rates: ratesOf2(all), homes: list };
  }
  function changesIn(now, before) {
    const empty = (x) => !x.income && !x.expenses && !x.invested;
    const from = (a, b) => empty(now) || empty(before) ? null : changeFrom(a, b);
    return {
      invested: from(now.invested, before.invested),
      given: from(now.given, before.given),
      rates: Object.fromEntries(Object.keys(now.rates).map((id) => [id, now.rates[id] === null || before.rates[id] === null ? null : from(now.rates[id], before.rates[id])])),
      giving: Object.fromEntries(Object.keys(GIVEN).map((id) => [id, from(now.giving[id], before.giving[id])]))
    };
  }

  // src/daily/report.js
  var WIDE = 1e3;
  var INK2 = "#0F2A2E";
  var SOFT = "#5A6B70";
  var LINE = "#E3EAE9";
  var HUES = { income: "#2FB79A", expenses: "#E0664C", invest: "#7B5CC4", saved: "#3D7A9A", left: "#2FB79A", giving: "#DDA033" };
  var SERIF = "ui-serif, Georgia, 'Times New Roman', serif";
  var SANS = "-apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, Helvetica, Arial, sans-serif";
  var say = (options) => {
    const format2 = new Intl.DateTimeFormat("en-US", { timeZone: "UTC", ...options });
    return (day) => format2.format(dateOf(day));
  };
  var full = say({ month: "short", day: "numeric", year: "numeric" });
  var monthName = say({ month: "long", year: "numeric" });
  var shortMonth = say({ month: "short" });
  var monthYear = say({ month: "short", year: "2-digit" });
  function spanName({ start, end }) {
    const [y, m, d] = partsOf(start);
    const [y2, m2, d2] = partsOf(end);
    if (d === 1 && d2 === monthLength(y2, m2)) {
      if (y === y2 && m === m2) return monthName(start);
      if (y === y2 && m === 1 && m2 === 12) return String(y);
    }
    return start === end ? full(start) : `${full(start)} – ${full(end)}`;
  }
  var showing = (given = {}) => ({ rates: true, countries: true, budget: true, wallets: false, list: true, kinds: null, ...given, worth: given.worth ?? given.wallets ?? false });
  function reportFigures(given, rates, today2, period, country = "", { only: only2 = [] } = {}) {
    const some2 = new Set(only2.filter((id) => given.wallets.some((w) => w.id === id)));
    const whole2 = some2.size ? { ...given, entries: given.entries.filter((x) => some2.has(x.wallet) || some2.has(x.to)) } : given;
    const sums = dailySums(whole2, rates, today2, country);
    const { book } = sums;
    const count = (span) => {
      const list = sums.entriesIn(span).filter(sums.hasCounted);
      return { ...sums.totals(list), saved: list.reduce((sum3, x) => sum3 + sums.saved(x), 0), list, view: overviewOf(sums, list) };
    };
    const now = count(period);
    const [y, m, d] = partsOf(period.start);
    const [y2, m2, d2] = partsOf(period.end);
    const months = d === 1 && d2 === monthLength(y2, m2) ? (y2 - y) * 12 + m2 - m + 1 : 0;
    const start = months ? makeDay(y + Math.floor((m - 1 - months) / 12), ((m - 1 - months) % 12 + 12) % 12 + 1, 1) : addDays(period.start, -periodLength(period));
    const reach = today2 >= period.start && today2 < period.end ? daysBetween(period.start, today2) : periodLength(period);
    const end = [addDays(start, reach), addDays(period.start, -1)].sort()[0];
    const before = count({ start, end });
    const change = (id) => before.list.length && Math.abs(before[id]) > 4e-3 ? (now[id] - before[id]) / Math.abs(before[id]) * 100 : null;
    const byMonth = periodLength(period) > 62;
    const steps = /* @__PURE__ */ new Map();
    if (byMonth) for (let [yy, mm] = [y, m]; yy < y2 || yy === y2 && mm <= m2; mm === 12 ? (yy += 1, mm = 1) : mm += 1) steps.set(makeDay(yy, mm, 1).slice(0, 7), { income: 0, expenses: 0 });
    else for (let i = 0; i < periodLength(period); i += 1) steps.set(addDays(period.start, i), { income: 0, expenses: 0 });
    for (const entry2 of now.list) {
      const step2 = steps.get(byMonth ? entry2.date.slice(0, 7) : entry2.date);
      if (step2 && entry2.type === "income") step2.income += sums.worth(entry2);
      if (step2 && entry2.type === "expense") step2.expenses += sums.worth(entry2);
    }
    const [spending, income] = ["expense", "income"].map((flow) => sums.slices(now.list, flow));
    const balances = sums.balances();
    const investing = sums.investing(book.wallets);
    const month = monthHolding(period.start, book.budget.startDay || 1);
    const budget = !some2.size && month.start === period.start && month.end === period.end && book.budget.sections.some((s) => s.lines.length) ? sums.progress(period) : null;
    const years = sums.years.filter((year) => year <= y2).slice(0, 6).reverse().map((year) => {
      const { income: income2, expenses, saved, invested, left } = overviewOf(sums, sums.entriesIn({ start: makeDay(year, 1, 1), end: makeDay(year, 12, 31) }));
      return { year, income: income2, expenses, saved, invested, left };
    }).filter((x) => x.income || x.expenses || x.invested);
    const shown2 = book.wallets.filter((w) => !some2.size || some2.has(w.id));
    const inWords = some2.size ? `, ${some2.size} wallet${some2.size === 1 ? "" : "s"}` : "";
    return {
      view: now.view,
      years,
      moved: changesIn(now.view, before.view),
      sums,
      book: whole2,
      period,
      name: `${sums.country ? `${countryName(sums.country)}, ` : ""}${spanName(period)}${inWords}`,
      today: today2,
      now,
      before,
      byMonth,
      budget,
      spending,
      income,
      change: { income: change("income"), expenses: change("expenses"), saved: change("saved") },
      steps: [...steps].map(([day, sum3]) => ({ day: byMonth ? `${day}-01` : day, ...sum3 })),
      wallets: shown2.filter((w) => !w.archived).map((w) => ({ ...w, balance: balances.get(w.id) || 0, invest: investing.each.get(w.id) ?? null })),
      // The ones net worth counts, so what was put in stands beside the same money.
      invested: sums.investing(shown2.filter((w) => w.inNetWorth)),
      worth: some2.size ? shown2.filter((w) => w.inNetWorth).reduce((sum3, w) => sum3 + sums.convert(balances.get(w.id) || 0, w.currency, sums.currency), 0) : sums.netWorth(),
      biggest: now.list.filter((x) => x.type === "expense").sort((a, b) => sums.worth(b) - sums.worth(a) || (a.id < b.id ? -1 : 1)).slice(0, 8),
      // Every transaction in it, with those still waiting for their day, which are marked and in no total.
      entries: [...sums.entriesIn(period)].sort((a, b) => `${b.date} ${b.id}` < `${a.date} ${a.id}` ? -1 : 1)
    };
  }
  var fit3 = (text3, room, size) => {
    const most = Math.max(3, Math.floor(room / (size * 0.55)));
    const letters = [...String(text3)];
    return letters.length > most ? `${letters.slice(0, most - 1).join("").trimEnd()}…` : String(text3);
  };
  var word2 = (x, y, text3, { size = 28, color = INK2, bold = 400, end = false, middle = false, serif = false, room = 0, fade = 1 } = {}) => `<text x="${x}" y="${y}" font-family="${serif ? SERIF : SANS}" font-size="${size}" font-weight="${bold}" fill="${color}"${fade < 1 ? ` fill-opacity="${fade}"` : ""}${end ? ' text-anchor="end"' : middle ? ' text-anchor="middle"' : ""}>${escapeHtml(room ? fit3(text3, room, size) : text3)}</text>`;
  var box2 = (x, y, w, h, color, round = 0, more = "") => `<rect x="${x}" y="${y}" width="${Math.max(0, w).toFixed(1)}" height="${Math.max(0, h).toFixed(1)}" rx="${round}" fill="${color}" ${more}/>`;
  var safe = (color) => /^#[0-9a-f]{6}$/i.test(color) ? color : "#6B7FA8";
  var mark = (x, y, size, name, color) => `<circle cx="${x + size / 2}" cy="${y + size / 2}" r="${size / 2}" fill="${safe(color)}"/><svg x="${x + size * 0.25}" y="${y + size * 0.25}" width="${size / 2}" height="${size / 2}" viewBox="0 0 24 24" fill="none" stroke="#fff" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="${iconPath(name)}"/></svg>`;
  var card = (title, high, body) => ({ high, label: title, draw: `${box2(0, 0, WIDE, high, "#fff", 36)}${title ? word2(44, 68, title, { size: 34, bold: 600, serif: true }) : ""}${body}` });
  var percent = (share3) => share3 > 0 && share3 < 0.01 ? "under 1%" : `${Math.round(share3 * 100)}%`;
  var LOGO = brandTile().replace("<svg ", '<svg x="44" y="38" width="64" height="64" ');
  function changeWords(change) {
    if (change === null) return "";
    const size = Math.abs(change);
    return size < 0.5 ? "no change" : `${change > 0 ? "up" : "down"} ${size < 1e3 ? `${Math.round(size)}%` : "a lot"}`;
  }
  function heroBlock(f, page) {
    const { sums, now } = f;
    const left = now.left;
    const parts2 = [["Income", now.income, f.change.income], ["Expenses", now.expenses, f.change.expenses], ["Invested", f.view.invested, f.moved.invested]];
    const big2 = sums.total(left);
    return {
      high: 490,
      label: "Summary",
      draw: `${box2(0, 0, WIDE, 490, page, 44)}${LOGO}
      ${word2(122, 82, "Barakah Daily", { size: 32, color: "#fff", bold: 600, serif: true })}${word2(956, 80, f.name, { size: 28, color: "#fff", end: true, room: 560 })}
      ${word2(500, 164, left < 0 ? "Spent more than came in" : "Saved: income less spending", { size: 28, color: "#fff", middle: true, fade: 0.88 })}
      ${word2(500, 258, big2, { size: big2.length > 13 ? 78 : 98, color: "#fff", middle: true, serif: true, bold: 500 })}
      ${parts2.map(([name, amount3, change], i) => {
        const x = 44 + i * 311;
        return `${box2(x, 310, 290, 144, "#fff", 28, 'fill-opacity=".14"')}${word2(x + 145, 352, name, { size: 24, color: "#fff", middle: true, fade: 0.88 })}${word2(x + 145, 398, sums.total(amount3), { size: 34, color: "#fff", middle: true, bold: 600, room: 268 })}${word2(x + 145, 434, changeWords(change), { size: 21, color: "#fff", middle: true, fade: 0.88 })}`;
      }).join("")}`
    };
  }
  function timeBlock(f) {
    const { sums, steps, byMonth } = f;
    if (!steps.some((s) => s.income || s.expenses)) return null;
    const [left, top2, wide, high] = [120, 118, 836, 270];
    const most = Math.max(1, ...steps.map((s) => byMonth ? Math.max(s.income, s.expenses) : s.expenses));
    const y = (value) => top2 + high - Math.max(0, value) / most * high;
    const room = wide / steps.length;
    const lines2 = [0, 0.5, 1].map((part2) => `<path d="M${left} ${y(most * part2).toFixed(1)}H${left + wide}" stroke="${LINE}" stroke-width="2"/>${word2(left - 14, y(most * part2) + 8, sums.short(most * part2), { size: 22, color: SOFT, end: true })}`);
    const each = Math.ceil(steps.length / (byMonth ? 12 : 8));
    const bar = (x, value, width, color) => value > 0 ? box2(x, y(value), width, top2 + high - y(value), color, Math.min(8, width / 2)) : "";
    const bars2 = steps.map((step2, i) => {
      const x = left + i * room;
      const width = Math.min(byMonth ? 34 : 40, room * (byMonth ? 0.38 : 0.7));
      const middle = x + room / 2;
      const label = i % each ? "" : word2(middle, top2 + high + 38, byMonth ? steps.length > 12 ? monthYear(step2.day) : shortMonth(step2.day) : String(Number(step2.day.slice(8))), { size: 21, color: SOFT, middle: true });
      return (byMonth ? bar(middle - width - 1.5, step2.income, width, HUES.income) + bar(middle + 1.5, step2.expenses, width, HUES.expenses) : bar(middle - width / 2, step2.expenses, width, HUES.expenses)) + label;
    });
    const key3 = byMonth ? `${box2(610, 48, 22, 22, HUES.income, 6)}${word2(642, 67, "Income", { size: 24, color: SOFT })}${box2(770, 48, 22, 22, HUES.expenses, 6)}${word2(802, 67, "Expenses", { size: 24, color: SOFT })}` : "";
    return card(byMonth ? "Month by month" : "Spending day by day", 460, `${key3}${lines2.join("")}${bars2.join("")}`);
  }
  function ringBlock(f, title, slices, middle) {
    if (!slices.length) return null;
    const total2 = slices.reduce((sum4, x) => sum4 + x.amount, 0);
    const shown2 = slices.length > 7 ? [...slices.slice(0, 6), { name: "Everything else", color: "#6B7FA8", amount: slices.slice(6).reduce((sum4, x) => sum4 + x.amount, 0) }] : slices;
    const [radius, around] = [128, 2 * Math.PI * 128];
    let from = 0;
    const arcs = shown2.map((slice) => {
      const share3 = slice.amount / total2;
      const gap = shown2.length > 1 ? Math.min(6e-3, share3 / 3) : 0;
      const arc = `<circle cx="222" cy="262" r="${radius}" fill="none" stroke="${safe(slice.color)}" stroke-width="46" stroke-dasharray="${((share3 - gap) * around).toFixed(2)} ${around.toFixed(2)}" stroke-dashoffset="${(-from * around).toFixed(2)}" transform="rotate(-90 222 262)"/>`;
      from += share3;
      return arc;
    });
    const step2 = Math.min(62, 330 / shown2.length);
    const first = 262 - (shown2.length - 1) * step2 / 2;
    const names = shown2.map((slice, i) => {
      const at2 = first + i * step2;
      return `${box2(430, at2 - 13, 26, 26, safe(slice.color), 8)}${word2(472, at2 + 9, slice.name, { size: 27, room: 250 })}${word2(810, at2 + 9, f.sums.total(slice.amount), { size: 27, bold: 600, end: true })}${word2(956, at2 + 9, percent(slice.amount / total2), { size: 25, color: SOFT, end: true })}`;
    });
    const sum3 = f.sums.total(total2);
    return card(title, 450, `${arcs.join("")}${word2(222, 252, middle, { size: 23, color: SOFT, middle: true })}${word2(222, 288, sum3, { size: sum3.length > 11 ? 26 : 32, bold: 600, middle: true })}${names.join("")}`);
  }
  var rows2 = (title, list, high, draw) => list.length ? card(title, 104 + list.length * high + 12, list.map((x, i) => draw(x, 104 + i * high, i)).join("")) : null;
  function ratesBlock(f) {
    const dials = [["savings", "Savings rate", HUES.saved], ["expense", "Expense rate", HUES.expenses], ["invest", "Investment rate", HUES.invest], ["giving", "Giving rate", HUES.giving]];
    const around = 2 * Math.PI * 62;
    return card("Out of everything earned", 356, dials.map(([id, name, color], i) => {
      const [value, x] = [f.view.rates[id], 158 + i * 228];
      const part2 = value === null ? 0 : Math.max(0, Math.min(100, value)) / 100;
      return `<circle cx="${x}" cy="178" r="62" fill="none" stroke="#EDF1F1" stroke-width="18"/>${part2 > 4e-3 ? `<circle cx="${x}" cy="178" r="62" fill="none" stroke="${color}" stroke-width="18"${part2 < 1 ? ` stroke-linecap="round" stroke-dasharray="${(part2 * around).toFixed(2)} ${around.toFixed(2)}"` : ""} transform="rotate(-90 ${x} 178)"/>` : ""}
      ${word2(x, 189, value === null ? "–" : `${Math.round(value)}%`, { size: 32, bold: 600, middle: true })}${word2(x, 284, name, { size: 25, bold: 600, middle: true })}${word2(x, 318, changeWords(f.moved.rates[id]), { size: 21, color: SOFT, middle: true })}`;
    }).join(""));
  }
  var GIVING_LOOKS = { zakat: ["moon.stars.fill", "#2E8B6F"], sadaqah: ["hands.sparkles.fill", "#DDA033"], mosque: ["moon.stars.fill", "#3A7BD5"], fitrah: ["hands.sparkles.fill", "#8C6BB8"], donations: ["heart.fill", "#C75F93"] };
  function givingBlock(f) {
    const { given, giving } = f.view;
    const body = Object.entries(GIVEN).map(([id, name], i) => {
      const x = 136 + i * 182;
      return `${mark(x - 30, 96, 60, ...GIVING_LOOKS[id])}${word2(x, 192, name, { size: 24, color: SOFT, middle: true })}${word2(x, 230, f.sums.total(giving[id]), { size: 27, bold: 600, middle: true, room: 176 })}${word2(x, 262, changeWords(f.moved.giving[id]), { size: 20, color: SOFT, middle: true })}`;
    }).join("");
    return card("Giving", 290, `${body}${word2(956, 68, f.sums.total(given), { size: 30, bold: 600, end: true })}`);
  }
  function yearsBlock(f, title, series) {
    if (f.years.length < 2) return null;
    const [left, top2, wide, high] = [130, 134, 826, 250];
    const all = f.years.flatMap((y2) => series.map(([, key4]) => y2[key4]));
    const [most, least] = [Math.max(1, ...all), Math.min(0, ...all)];
    const y = (value) => top2 + (most - value) / (most - least) * high;
    const room = wide / f.years.length;
    const width = Math.min(54, room * 0.72 / series.length);
    const marks = [.../* @__PURE__ */ new Set([most, most / 2, 0, ...least < 0 ? [least] : []])].filter((v, i, list) => !i || Math.abs(y(v) - y(list[i - 1])) > 26);
    const lines2 = marks.map((value) => `<path d="M${left} ${y(value).toFixed(1)}H${left + wide}" stroke="${value === 0 ? "#B9C7C6" : LINE}" stroke-width="2"/>${word2(left - 14, y(value) + 8, f.sums.short(value), { size: 22, color: SOFT, end: true })}`);
    const bars2 = f.years.map((one, i) => {
      const middle = left + (i + 0.5) * room;
      return series.map(([, key4, color], n) => {
        const [x2, from, to] = [middle + (n - series.length / 2) * width + 2, y(Math.max(0, one[key4])), y(Math.min(0, one[key4]))];
        return Math.abs(one[key4]) > 4e-3 ? box2(x2, from, width - 4, Math.max(2, to - from), color, Math.min(8, width / 3)) : "";
      }).join("") + word2(middle, top2 + high + 42, one.year, { size: 23, color: SOFT, middle: true });
    });
    let x = 956;
    const key3 = [...series].reverse().map(([name, , color]) => {
      x -= name.length * 12.5 + 10;
      const drawn = `${box2(x - 32, 48, 22, 22, color, 6)}${word2(x, 67, name, { size: 23, color: SOFT })}`;
      x -= 54;
      return drawn;
    }).join("");
    return card(title, 450, `${key3}${lines2.join("")}${bars2.join("")}`);
  }
  function barsBlock(f, title, slices, most) {
    const list = slices.slice(0, most);
    const top2 = Math.max(1, ...list.map((x) => x.amount));
    return rows2(title, list, 74, (x, y) => `${mark(44, y, 50, x.icon, x.color)}${word2(114, y + 23, x.name, { size: 27, room: 520 })}${word2(956, y + 23, f.sums.text(x.amount), { size: 27, bold: 600, end: true })}
    ${box2(114, y + 38, 842, 10, "#EDF1F1", 5)}${box2(114, y + 38, Math.max(10, x.amount / top2 * 842), 10, safe(x.color), 5)}`);
  }
  function budgetBlock(f) {
    if (!f.budget) return null;
    const lines2 = f.budget.sections.flatMap((s) => s.lines).filter((x) => x.planned > 0).slice(0, 14);
    return rows2("Budget", lines2, 74, (x, y) => {
      const category = categoryOf(f.book, x.category);
      const over = x.spent > x.planned + 4e-3;
      return `${mark(44, y, 50, category?.icon, groupOf(f.book, x.category)?.color ?? "#6B7FA8")}${word2(114, y + 23, category?.name ?? "Other", { size: 27, room: 360 })}
      ${word2(956, y + 23, `${f.sums.total(x.spent)} of ${f.sums.total(x.planned)}${over ? ", over" : ""}`, { size: 25, color: over ? "#B8401F" : INK2, bold: over ? 600 : 400, end: true })}
      ${box2(114, y + 38, 842, 10, "#EDF1F1", 5)}${box2(114, y + 38, Math.min(1, x.spent / x.planned) * 842, 10, over ? HUES.expenses : HUES.income, 5)}`;
    });
  }
  var investWords = (x, say2) => [x.cost !== null ? `You invested ${say2(x.cost)}` : x.putIn === null || x.cash !== null ? "" : `You put in ${say2(x.putIn)}`, x.gain === null ? "" : `${gainWord(x.gain)}${x.gain ? ` ${say2(Math.abs(x.gain))}` : ""}${x.gain && x.percent !== null ? ` (${shareText(x.percent)})` : ""}`].filter(Boolean).join(" · ");
  var cashWords = (x, say2) => x.cash === null ? "" : `Cash, not invested ${say2(x.cash)}`;
  var investedLines = (f) => [investWords(f.invested, f.sums.total), [cashWords(f.invested, f.sums.total), knownText(f.invested)].filter(Boolean).join(" · ")].filter(Boolean);
  var investedRow = (f, y) => `${word2(44, y, "Investments in it, worth now", { size: 25 })}${word2(956, y, f.sums.total(f.invested.stake), { size: 27, bold: 600, end: true })}${investedLines(f).map((text3, i) => word2(44, y + 34 + i * 30, text3, { size: 21, color: SOFT, room: 900 })).join("")}`;
  var worthRow = (f, y) => `${word2(44, y, "Net worth today", { size: 29, bold: 600 })}${word2(956, y, f.sums.total(f.worth), { size: 31, bold: 600, end: true })}`;
  function walletsBlock(f, { wallets, worth }) {
    const [more, part2] = f.invested.count ? [50 + investedLines(f).length * 30, (y) => investedRow(f, y + 46)] : [0, () => ""];
    if (!wallets) return worth ? { ...card("", 112 + more, `${worthRow(f, 68)}${part2(68)}`), label: "Net worth" } : null;
    const say2 = (w) => (x) => moneyText(w.currency, x, f.book.settings.decimals);
    const shown2 = f.wallets.slice(0, 16);
    const list = rows2("Wallets today", shown2, shown2.some((w) => w.invest && investWords(w.invest, String)) ? 100 : 74, (w, y) => `${mark(44, y, 50, w.icon, w.color)}${word2(114, y + 23, w.name, { size: 27, room: 480 })}${word2(114, y + 49, [KINDS2[w.kind], w.invest && cashWords(w.invest, say2(w))].filter(Boolean).join(" · "), { size: 21, color: SOFT, room: 560 })}${w.invest ? word2(114, y + 76, investWords(w.invest, say2(w)), { size: 21, color: SOFT, room: 840 }) : ""}${word2(956, y + 34, moneyText(w.currency, w.balance, f.book.settings.decimals), { size: 27, bold: 600, end: true })}`);
    if (!list || !worth) return list;
    return { ...list, high: list.high + 78 + more, draw: `${box2(0, 0, WIDE, list.high + 78 + more, "#fff", 36)}${list.draw}<path d="M44 ${list.high}H956" stroke="${LINE}" stroke-width="2"/>${worthRow(f, list.high + 46)}${part2(list.high + 46)}` };
  }
  var biggestBlock = (f, home, title) => rows2(title, home.biggest.slice(0, 8), 74, (x, y) => `${mark(44, y, 50, x.icon, x.color)}${word2(114, y + 23, x.name, { size: 27, room: 520 })}${word2(114, y + 49, x.title === x.name ? full(x.entry.date) : `${fit3(x.title, 380, 21)}, ${full(x.entry.date)}`, { size: 21, color: SOFT })}${word2(956, y + 34, f.sums.entryText(x.entry), { size: 27, bold: 600, end: true })}`);
  function countryBlocks(f) {
    const { homes } = f.view;
    const title = (home, what) => f.sums.countries.length > 1 && !f.sums.country ? `${what} in ${inHome(home.country)}` : what;
    const many2 = homes.length > 1;
    return [
      many2 && ringBlock(f, "Spending by country", homes.map((x) => ({ name: x.name, color: x.color, amount: x.expenses })).filter((x) => x.amount > 4e-3).sort((a, b) => b.amount - a.amount), "Spent"),
      ...many2 ? homes.map((x) => barsBlock(f, title(x, "Most spent"), x.top, 5)) : [],
      ...homes.map((x) => biggestBlock(f, x, `${title(x, "Biggest")}, by category`))
    ];
  }
  var WEALTH = ["#2FB79A", "#7B5CC4", "#E09A2B", "#3A7BD5", "#C75F93", "#5F9A46", "#5B63A8", "#E0664C"];
  var wealthBlock = (f) => ringBlock(f, "Wealth mix", f.view.homes.flatMap((x) => [{ name: `${x.name}, left`, amount: x.saved - Math.max(0, x.invested) }, { name: `${x.name}, invested`, amount: x.invested }]).filter((x) => x.amount > 4e-3).map((x, i) => ({ ...x, color: WEALTH[i % WEALTH.length] })), "Savings");
  var flowBlock = (f) => ringBlock(f, "Where money goes", [["Expenses", f.view.expenses, HUES.expenses], ["Investments", f.view.invested, HUES.invest], ["Left", f.view.left, HUES.left]].filter(([, amount3]) => amount3 > 4e-3).map(([name, amount3, color]) => ({ name, amount: amount3, color })), "In all");
  function blocks(f, { mode, page, show }) {
    const parts2 = f.spending.flatMap((g) => g.parts).sort((a, b) => b.amount - a.amount);
    const groups = ringBlock(f, "Spending by group", f.spending, "Spent");
    const start = [heroBlock(f, page), show.rates && ratesBlock(f)];
    if (mode === "short") return [...start, timeBlock(f), groups, parts2.length > 1 ? barsBlock(f, "Top categories", parts2, 4) : null].filter(Boolean);
    return [
      ...start,
      timeBlock(f),
      flowBlock(f),
      show.rates && givingBlock(f),
      groups,
      barsBlock(f, "Spending by category", parts2, 14),
      barsBlock(f, "Where money came from", f.income.flatMap((g) => g.parts).sort((a, b) => b.amount - a.amount), 8),
      ...show.countries ? countryBlocks(f) : [],
      show.countries && wealthBlock(f),
      yearsBlock(f, "Year by year", [["Expenses", "expenses", HUES.expenses], ["Savings", "saved", HUES.income]]),
      yearsBlock(f, "Savings over the years", [["Savings", "saved", HUES.income], ["Investments", "invested", HUES.invest], ["Left", "left", HUES.saved]]),
      show.budget && budgetBlock(f),
      walletsBlock(f, show)
    ].filter(Boolean);
  }
  var pageColor = (book) => fillColor(pageColors(book.settings, "overview").top);
  function reportPicture(f, { mode = "short", ...given } = {}) {
    const edge2 = 40;
    let y = edge2;
    const drawn = blocks(f, { mode, show: showing(given), page: pageColor(f.book) }).map((b) => {
      const at2 = `<svg x="${edge2}" y="${y}" width="${WIDE}" height="${b.high}" viewBox="0 0 ${WIDE} ${b.high}">${b.draw}</svg>`;
      y += b.high + 24;
      return at2;
    });
    const [wide, high] = [WIDE + edge2 * 2, y + 52];
    return {
      wide,
      high,
      svg: `<svg xmlns="http://www.w3.org/2000/svg" width="${wide}" height="${high}" viewBox="0 0 ${wide} ${high}">${box2(0, 0, wide, high, "#ECF2F1")}${drawn.join("")}${word2(wide / 2, y + 22, `Barakah Daily, made ${full(f.today)}`, { size: 22, color: SOFT, middle: true })}</svg>`
    };
  }
  var KIND_WORDS = { expense: "Expenses", income: "Income", transfer: "Transfers" };
  var CSS = `@page{size:A4;margin:12mm}*{box-sizing:border-box}html{background:#fff}body{margin:0;color:${INK2};font:12px/1.45 ${SANS};-webkit-print-color-adjust:exact;print-color-adjust:exact}
.block{display:block;width:100%;height:auto;margin:0 0 9px;break-inside:avoid;page-break-inside:avoid}.framed{border:1px solid ${LINE};border-radius:22px}
h1{position:absolute;width:1px;height:1px;overflow:hidden;clip-path:inset(50%)}h2{font:600 18px ${SERIF};margin:18px 0 8px;break-after:avoid}
table{width:100%;border-collapse:collapse}th{text-align:left;color:#fff;background:var(--page);padding:6px 8px;font-weight:600}.cat{min-width:92px}td{padding:5px 8px;border-bottom:1px solid ${LINE};vertical-align:top;overflow-wrap:anywhere}
tr{break-inside:avoid;page-break-inside:avoid}thead{display:table-header-group}.amount{text-align:right;white-space:nowrap;font-variant-numeric:tabular-nums}.in{color:#177A63;font-weight:600}.day{white-space:nowrap}
footer{margin-top:14px;color:${SOFT}}@media screen{body{padding:16px;max-width:820px;margin:0 auto}}`;
  function reportPage(f, given = {}) {
    const [page, show] = [pageColor(f.book), showing(given)];
    const { wallets, list, kinds } = show;
    const drawn = blocks(f, { mode: "full", show, page }).map((b, i) => `<svg class="block${i ? " framed" : ""}" xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${WIDE} ${b.high}" role="img" aria-label="${escapeHtml(b.label)}">${b.draw}</svg>`);
    const rowsHtml = f.entries.filter((x) => !kinds || kinds.includes(x.type)).map((x) => {
      const sign = x.type === "income" ? "+" : x.type === "expense" ? "-" : "";
      const place = wallets ? [walletOf(f.book, x.wallet)?.name, x.type === "transfer" && walletOf(f.book, x.to)?.name].filter(Boolean).join(" to ") : "";
      return `<tr><td class="day">${full(x.date)}</td><td>${escapeHtml(titleOf(f.book, x))}${f.sums.hasCounted(x) ? "" : " (scheduled)"}</td><td>${escapeHtml(categoryOf(f.book, x.category)?.name ?? TYPES[x.type])}</td>${wallets ? `<td>${escapeHtml(place)}</td>` : ""}<td class="amount${x.type === "income" ? " in" : ""}">${sign}${f.sums.entryText(x)}</td></tr>`;
    });
    const table = list && rowsHtml.length ? `<h2>${kinds && kinds.length < Object.keys(TYPES).length ? kinds.map((x) => KIND_WORDS[x]).filter(Boolean).join(" and ") : "Every transaction"}</h2><table><thead><tr><th>Date</th><th>What</th><th class="cat">Category</th>${wallets ? "<th>Wallet</th>" : ""}<th class="amount">Amount</th></tr></thead><tbody>${rowsHtml.join("")}</tbody></table>` : "";
    return `<!doctype html><html lang="en" data-theme="light"><head><meta charset="utf-8" /><meta name="viewport" content="width=device-width, initial-scale=1" />
<meta http-equiv="Content-Security-Policy" content="default-src 'none'; style-src 'unsafe-inline'; base-uri 'none'; form-action 'none'" /><meta name="referrer" content="no-referrer" /><meta name="robots" content="noindex,nofollow" />
<title>Barakah Daily ${escapeHtml(f.name)}</title><style>${CSS.replace("var(--page)", page)}</style></head><body><h1>Barakah Daily, ${escapeHtml(f.name)}</h1>${drawn.join("")}${table}<footer>Barakah Daily, made ${full(f.today)}. Private to you.</footer></body></html>`;
  }
  function reportSheets(f, given = {}) {
    const { sums, book, now, view } = f;
    const { wallets, worth, rates, countries, budget, list, kinds } = showing(given);
    const rate = (value) => value === null ? "" : Math.round(value * 10) / 10;
    const unit = `(${symbolOf(sums.currency)})`;
    const cents4 = (value) => coins(sums.currency, value);
    const step2 = f.byMonth ? "Month" : "Day";
    const said2 = (value) => value === null ? "" : value;
    const gainHead = "Gain, or loss with a minus";
    const sheets = [
      ["Summary", [
        [`Barakah Daily, ${f.name}`, `Amount ${unit}`],
        ["Income", cents4(now.income)],
        ["Expenses", cents4(now.expenses)],
        ["Saved: income less spending", cents4(cents4(now.income) - cents4(now.expenses))],
        ["Invested", cents4(view.invested)],
        ["Left after investing", cents4(view.left)],
        ...rates ? [
          ["Savings rate (%)", rate(view.rates.savings)],
          ["Expense rate (%)", rate(view.rates.expense)],
          ["Investment rate (%)", rate(view.rates.invest)],
          ["Giving rate (%)", rate(view.rates.giving)],
          ...Object.entries(GIVEN).map(([id, name]) => [name, cents4(view.giving[id])]),
          ["All giving", cents4(view.given)]
        ] : [],
        ...worth ? [["Net worth today", cents4(f.worth)], ...f.invested.count ? [["Investments in it, worth now", cents4(f.invested.stake)], ...f.invested.cash === null ? [] : [["Cash, not invested", said2(f.invested.cash)], ["You invested", said2(f.invested.cost)]], ["You put in, cash included", said2(f.invested.putIn)], [gainHead, said2(f.invested.gain)], ...knownText(f.invested) ? [[knownText(f.invested), ""]] : []] : []] : []
      ]],
      [f.byMonth ? "Months" : "Days", [[step2, `Income ${unit}`, `Expenses ${unit}`, `Left ${unit}`], ...f.steps.map((s) => [f.byMonth ? s.day.slice(0, 7) : s.day, cents4(s.income), cents4(s.expenses), cents4(s.income - s.expenses)])]],
      ["Categories", [["Type", "Group", "Category", `Amount ${unit}`, "Share (%)"], ...[["Expense", f.spending, now.expenses], ["Income", f.income, now.income]].flatMap(([type, groups, total2]) => groups.flatMap((g) => g.parts.map((p) => [type, g.name, p.name, cents4(p.amount), Math.round(p.amount / total2 * 1e3) / 10])))]]
    ];
    if (countries && view.homes.length > 1) {
      sheets.push(["Countries", [["Country", `Income ${unit}`, `Expenses ${unit}`, `Saved ${unit}`, `Invested ${unit}`, `Giving ${unit}`], ...view.homes.map((x) => [x.name, cents4(x.income), cents4(x.expenses), cents4(x.saved), cents4(x.invested), cents4(x.given)])]]);
      sheets.push(["Most spent", [["Country", "Category", `Amount ${unit}`], ...view.homes.flatMap((x) => x.top.map((c) => [x.name, c.name, cents4(c.amount)]))]]);
    }
    if (f.years.length > 1) sheets.push(["Years", [["Year", `Income ${unit}`, `Expenses ${unit}`, `Saved ${unit}`, `Invested ${unit}`, `Left ${unit}`], ...f.years.map((x) => [x.year, ...[x.income, x.expenses, x.saved, x.invested, x.left].map(cents4)])]]);
    if (budget && f.budget) {
      sheets.push(["Budget", [["Section", "Category", `Planned ${unit}`, `Spent ${unit}`, `Left ${unit}`], ...f.budget.sections.flatMap((s) => s.lines.map((x) => [s.name, categoryOf(book, x.category)?.name ?? "Other", cents4(x.planned), cents4(x.spent), cents4(x.left)]))]]);
    }
    const grows = f.wallets.some((w) => w.invest);
    if (wallets) sheets.push(["Wallets", [["Wallet", "Kind", "Currency", "Balance today", ...grows ? ["You put in, cash included", "Cash, not invested", "Invested now", "You invested", gainHead, "Gain (%)", "Updated"] : []], ...f.wallets.map((w) => [
      w.name,
      KINDS2[w.kind] ?? "",
      w.currency,
      coins(w.currency, w.balance),
      ...grows ? w.invest ? [said2(w.invest.putIn), said2(w.invest.cash), said2(w.invest.inside), said2(w.invest.cost), said2(w.invest.gain), w.invest.percent === null ? "" : rate(w.invest.percent * 100), said2(w.invest.updated)] : Array(7).fill("") : []
    ])]]);
    if (list) sheets.push(["Transactions", [
      ["Date", "Type", "What", "Category", "Group", ...wallets ? ["Wallet", "To wallet"] : [], "Currency", "Amount", `Worth ${unit}`],
      ...f.entries.filter((x) => !kinds || kinds.includes(x.type)).reverse().map((x) => [x.date, TYPES[x.type], `${titleOf(book, x)}${sums.hasCounted(x) ? "" : " (scheduled)"}`, categoryOf(book, x.category)?.name ?? "", groupOf(book, x.category)?.name ?? "", ...wallets ? [walletOf(book, x.wallet)?.name ?? "", walletOf(book, x.to)?.name ?? ""] : [], sums.moneyOf(x.wallet), coins(sums.moneyOf(x.wallet), x.type === "income" ? x.amount : -x.amount), x.type === "transfer" || !sums.hasCounted(x) ? "" : cents4(x.type === "income" ? sums.worth(x) : -sums.worth(x))])
    ]]);
    return sheets;
  }

  // src/daily/familyInvest.js
  function choicesOf(state2, book, edits = true) {
    const list = (book?.settings?.invest ?? []).map((x) => x.count === "pick" && !edits ? { ...x, count: void 0 } : x);
    const latest = (year, fits) => list.filter((x) => x.from <= year && fits(x)).sort((a, b) => b.from - a.from)[0];
    const group = (country, year, kind) => latest(Number(year), (x) => x.country === country && x.kind === kind && !x.wallet);
    const own = (country, year, id) => latest(Number(year), (x) => x.country === country && x.wallet === id)?.count;
    const usual = (country) => investChosen(state2, country) ? "pick" : "all";
    const count = (country, year, kind, id) => id && own(country, year, id) || group(country, year, kind)?.count || usual(country);
    return {
      list,
      own,
      usual,
      count,
      group: (country, year, kind) => ({ count: group(country, year, kind)?.count, show: group(country, year, kind)?.show ?? "invested" }),
      /** Whether anything was chosen for a country by this year. Until then its lists are left exactly as they were. */
      made: (country, year) => list.some((x) => x.country === country && x.from <= Number(year) && x.count)
    };
  }
  var knownKind = (kind) => INVESTING.has(kind) ? kind : "other";
  function pickedWallets(state2, book, country, year) {
    const choices = choicesOf(state2, book);
    return (w) => choices.count(country, year, knownKind(w.invest ?? investingGuess(w.name)), w.id) === "pick";
  }
  function sharedWorth(state2, country, year) {
    const kinds = /* @__PURE__ */ new Map();
    for (const one of Object.values(state2.investWorth?.[country] ?? {})) for (const [kind, x] of Object.entries(one || {})) {
      if (x.year !== Number(year)) continue;
      const at2 = kinds.get(kind) ?? { worth: 0, invested: 0, gain: 0 };
      kinds.set(kind, { worth: at2.worth + x.worth, invested: at2.invested + x.invested, gain: at2.gain === null || x.gain === void 0 ? null : at2.gain + x.gain });
    }
    const money = (amount3) => moneyText(currencyOf(country), amount3, cents(amount3) % 1 !== 0);
    return [...INVESTING].filter(([kind]) => kinds.has(kind)).map(([kind, name]) => {
      const x = kinds.get(kind);
      const gain = x.gain === null ? null : cents(x.gain);
      return { kind, name, worth: cents(x.worth), worthText: money(x.worth), investedText: `Invested ${money(x.invested)}`, gain: gain === null ? null : { word: gainWord(gain), amount: gain, text: money(Math.abs(gain)) } };
    });
  }

  // src/pages.js
  var plainLists = (text3) => text3.replace(/\b[a-z]{2,5}-(expense|income|invest|fixed)\b/g, (kind) => {
    const parts2 = kindParts(kind);
    return parts2 ? `${homeName(parts2.country)} ${{ invest: "investment", fixed: "fixed cost" }[parts2.type] || parts2.type}` : kind;
  });

  // src/daily/copied.js
  var TYPES3 = ["expense", "income", "invest"];
  var copyId = (year, country, type, id) => `barakah-${year}${country}${type.slice(0, 3)}-${short(id)}`;
  function copiedBefore(state2, ids, country, year) {
    const had = new Set(ids);
    const from = state2.years?.[String(year)];
    return !from ? [] : TYPES3.flatMap((type) => listFor(from, country, type).filter((x) => !fromDaily(x) && had.has(copyId(year, country, type, x.id))).map((x) => x.id));
  }

  // src/daily/oldCategories.js
  var key = (name) => String(name ?? "").trim().toLowerCase();
  var FLOW = { expense: "expense", income: "income", invest: "savings" };
  function groupFor(book, label, flow) {
    const fits = book.groups.filter((g) => g.type === flow);
    const like = flow === "expense" ? key(categoryMeta("expense", guessCategory(label)).label) : "";
    const near = like && like !== "other" ? book.categories.find((c) => key(c.name) === like)?.group : "";
    const usual = book.categories.find((c) => c.id === { expense: "other", income: "income", savings: "savings" }[flow])?.group;
    return [near, usual].map((id) => fits.find((g) => g.id === id)).find(Boolean)?.id ?? fits[0]?.id ?? "";
  }
  function oldCategories(state2, book) {
    const custom = normalizeCustomCategories(state2?.customCategories), used2 = /* @__PURE__ */ new Map();
    for (const year of Object.values(state2?.years ?? {}))
      for (const country of [...HOMES, ...moreIn(year)])
        for (const kind of Object.keys(FLOW)) for (const line of listFor(year, country, kind)) used2.set(line.category, (used2.get(line.category) ?? 0) + 1);
    const have = new Set(book.categories.map((c) => key(c.name))), ids = new Set(book.categories.map((c) => c.id)), found = [];
    for (const [kind, flow] of Object.entries(FLOW)) for (const c of custom[kind]) {
      const name = c.label.trim().slice(0, 60).trim(), group = groupFor(book, name, flow);
      const id = `family-${kind}-${c.id}`.slice(0, 64);
      if (!name || !group || have.has(key(name)) || ids.has(id)) continue;
      have.add(key(name));
      ids.add(id);
      const icon2 = lineSymbol({ label: name }, c.id);
      found.push({ id, name, group, icon: ICONS.includes(icon2) ? icon2 : "tag.fill", used: used2.get(c.id) ?? 0 });
    }
    return found;
  }

  // src/daily/oldFixed.js
  var key2 = (name) => String(name ?? "").trim().toLowerCase();
  var moneyName = (currency) => new Intl.NumberFormat("en", { style: "currency", currency, currencyDisplay: "name" }).formatToParts(2).find((part2) => part2.type === "currency").value;
  var said = (currency, amount3) => moneyText(currency, amount3, !Number.isInteger(amount3));
  function categoryHere(book, line, kind, custom) {
    const open = openCategories(book).filter((c) => book.groups.find((g) => g.id === c.group)?.type === "expense");
    const was = categoriesForKind(kind, custom).find((c) => c.id === line.category && c.id !== "fixed")?.label;
    const words2 = key2(line.label).split(/[^\p{L}\p{N}]+/u);
    return (open.find((c) => key2(c.name) === key2(line.label)) ?? open.find((c) => words2.includes(key2(c.name))) ?? open.find((c) => key2(c.name) === key2(was)))?.id ?? usualCategory(book, "expense");
  }
  function oldFixed(state2, book, today2) {
    const first = addMonths(`${today2.slice(0, 7)}-01`, 1);
    const listed2 = (year2) => [...HOMES, ...moreIn(year2)].flatMap((country) => listFor(year2, country, "fixed").filter((x) => key2(x.label)).map((line) => ({ country, line })));
    const year = Object.keys(state2?.years ?? {}).sort().reverse().find((id) => listed2(state2.years[id]).length) ?? "";
    if (!year) return { year, first, lines: [] };
    const moneyOf2 = new Map(book.wallets.map((w) => [w.id, w.currency]));
    const taken = new Set(book.bills.map((bill) => `${moneyOf2.get(bill.wallet)} ${key2(titleOf(book, bill))}`));
    const lines2 = listed2(state2.years[year]).filter(({ country, line }) => !taken.has(`${currencyOf(country)} ${key2(line.label)}`)).map(({ country, line }) => {
      const currency = currencyOf(country), typed = Math.max(0, Number(line.amount) || 0);
      const amount3 = coins(currency, country === "US" ? typed / 12 : typed);
      const usual = usualWallet(book, country)?.id;
      const wallets = openWallets(book).filter((w) => w.currency === currency).sort((a, b) => (countryOf(b) === country) - (countryOf(a) === country) || (b.id === usual) - (a.id === usual) || (b.kind === "spending") - (a.kind === "spending"));
      return {
        id: `${country}-${line.id}`,
        name: String(line.label).trim().slice(0, NOTE_MOST),
        country,
        place: homeName(country),
        flag: flagOf(country),
        currency,
        moneyName: moneyName(currency),
        amount: amount3,
        was: country === "US" ? `${said(currency, typed)} a year, so ${said(currency, amount3)} a month` : `${said(currency, typed)} a month`,
        category: categoryHere(book, line, kindFor(country, "fixed"), state2.customCategories),
        wallets: wallets.map((w) => w.id)
      };
    });
    return { year, first, lines: lines2 };
  }

  // src/guide/first.js
  var FIRST_ON = {
    dashboard: ["dashboard"],
    transactions: ["find-entry"],
    daily: ["daily-start"],
    zakat: ["zakat"],
    activity: ["activity"],
    assistant: ["ask"],
    owner: ["owner-overview"]
  };
  var firstGuide = (page, canEdit) => FIRST_ON[page]?.[canEdit ? 0 : FIRST_ON[page].length - 1] || "";

  // src/assistant/changes.js
  var RELEASED = false;
  function changesOn() {
    const set = typeof process === "undefined" ? "" : process.env?.ASSISTANT_CHANGES || "";
    return set ? set === "on" : RELEASED;
  }
  var CHANGE_GUIDES = /* @__PURE__ */ new Set(["assistant-ledger", "assistant-daily"]);

  // src/guides.js
  var TEAL = "#145C5F";
  var SKY = "#2C5C78";
  var NIGHT = "#232B58";
  var SLATE = "#2B3A4A";
  var MINT = "#2FB79A";
  var CORAL2 = "#E0664C";
  var BLUE = "#3D7A9A";
  var GOLD = "#DDA033";
  var VIOLET = "#8C6BB8";
  var INDIGO = "#5B63A8";
  var GREEN2 = "#5F9A46";
  var GREY2 = "#6B7FA8";
  var top = (title, value = "", note = "", color = TEAL) => ({ kind: "top", title, value, note, color });
  var row = (icon2, color, title, value = "") => ({ kind: "row", icon: icon2, color, title, value });
  var field = (title, value) => ({ kind: "field", title, value });
  var pick = (items, on = 0) => ({ kind: "pick", items, on });
  var btn = (title, color = TEAL) => ({ kind: "button", title, color });
  var me = (title) => ({ kind: "me", title });
  var it = (title) => ({ kind: "it", title });
  var ring = (percent2, title, color = MINT) => ({ kind: "ring", percent: percent2, title, color });
  var bars = (values, color = MINT) => ({ kind: "bars", values, color });
  var sw = (title, on = true) => ({ kind: "switch", title, on });
  var btns = (web, ios, color = TEAL) => ({ kind: "button", title: web, ios, color });
  var code = (title) => ({ kind: "code", title });
  var done = (title) => ({ kind: "done", title });
  var ask = (title, value, color = MINT) => ({ kind: "ask", title, value, color });
  var tap = (block) => ({ ...block, tap: true });
  var step = (web, scene, ios) => ({ web, ios: ios || web, scene });
  var ALL = ["owner", "editor", "contributor", "viewer"];
  var EDIT = ["owner", "editor"];
  var FEED = ["owner", "editor", "contributor"];
  var OWNER = ["owner"];
  var GUIDES = [
    // ---- Start here ----
    {
      id: "dashboard",
      group: "Start here",
      for: ALL,
      icon: "house.fill",
      color: TEAL,
      title: "See the year at a glance",
      about: "Family adds up every home: what came in, what went out and what is left. It fills in from Daily by itself.",
      good: ["One number for all your homes", "Nothing to type twice"],
      web: "dashboard",
      ios: "dashboard",
      steps: [
        step("Open Family in the bar.", [top("Left this year", "$18,240", "of $64,000 earned"), tap(row("calendar", TEAL, "Family"))]),
        step("Choose All countries, or one country.", [top("Left this year", "$15,900", "{H2}"), tap(pick(["All countries", "{H1}", "{H2}"], 2)), bars([5, 7, 4, 8, 6])]),
        step("Use the arrows at the top to go to another year.", [tap(pick(["‹", "2026", "›"], 1)), top("Left this year", "$15,900", "2025")]),
        step("Click Income, Expenses or Investments to see the transactions behind it.", [ring(62, "Expenses"), tap(row("cart.fill", CORAL2, "Expenses", "$21,300")), row("banknote.fill", MINT, "Income", "$64,000")], "Tap Income, Expenses or Investments to see the transactions behind it.")
      ]
    },
    {
      id: "years",
      group: "Start here",
      for: EDIT,
      icon: "calendar",
      color: GOLD,
      title: "Start or change a year",
      about: "Each year is kept on its own, so old years never change by accident.",
      good: ["A clean start every January", "Compare one year with another"],
      web: "dashboard",
      ios: "page/years",
      steps: [
        step("In Family, open the ••• menu at the top.", [top("Family", "2026"), tap(row("dots", GREY2, "More actions"))], "Tap your profile button at the top, then Years and countries."),
        step("Choose Add a year.", [row("calendar", GOLD, "2026"), row("calendar", GOLD, "2025"), tap(btns("Add a year", "Add 2027"))], "Tap Add 2027."),
        step("Change year with the arrows below the homes.", [top("Family", "2027"), tap(pick(["‹", "2027", "›"], 1)), done("Your zakat rules are copied")], "Tap a year to show it, or use the arrows below the homes in Family.")
      ]
    },
    {
      id: "roles",
      group: "Start here",
      for: ALL,
      icon: "person.2.fill",
      color: BLUE,
      title: "Who can do what",
      about: "The Household owner runs it, Editors help with Zakat and investments, a Contributor's Daily counts in Family, and Viewers look.",
      good: ["Nobody changes something by mistake", "Your Daily is yours alone until you share it"],
      web: "settings/profile",
      ios: "page/people",
      steps: [
        step("Open Settings, then Profile to see your role.", [top("Settings", "", "Sara, Editor", SLATE), tap(row("person", MINT, "Profile", "Editor"))], "Tap your profile button at the top, then People to see your role."),
        step("Editors can change Zakat and investments added by hand. A Contributor's Daily counts in Family. Viewers only look.", [row("pencil", GOLD, "Editor", "Can change"), row("person", VIOLET, "Contributor", "Daily counts"), row("search", BLUE, "Viewer", "Can look")]),
        step("Need more? Ask the household owner to change your role.", [me("Could I be an Editor?"), it("Done, you can change Zakat now.")])
      ]
    },
    {
      id: "start-household",
      group: "Start here",
      for: OWNER,
      icon: "house.fill",
      color: MINT,
      title: "Start a household from an invite",
      about: "A new household starts from a private link the Barakah admin sends. Whoever opens it becomes the Owner.",
      good: ["Other households cannot see yours", "You choose who joins, and what they can do"],
      web: "settings/recovery",
      ios: "page/security",
      steps: [
        step("Open the start link from the Barakah admin. It works once, for 7 days.", [top("Start the Rivera household"), field("Your email", "ana@example.com")]),
        step("Use the email it was sent to, and choose a password.", [field("Choose a password", "••••••••"), tap(btn("Start the household"))]),
        step("Then make your recovery key and invite your family.", [tap(row("key", GOLD, "Recovery key")), row("person.2.fill", BLUE, "Invite someone"), done("Your household is ready")])
      ]
    },
    // ---- Family ----
    {
      id: "find-entry",
      group: "Family",
      for: ALL,
      icon: "list",
      color: BLUE,
      title: "Look through the year's transactions",
      about: "Every income, expense and investment from Daily, month by month or grouped by category.",
      good: ["Looks just like Daily", "The total for the year at the top"],
      web: "transactions",
      ios: "transactions",
      steps: [
        step("Open Transactions in Family, then choose All countries or one home, and the kind.", [top("Transactions", "", "", SKY), pick(["All countries", "{H1}", "{H2}"], 0), tap(pick(["Expenses", "Income", "Invest"], 0))]),
        step("Each month is listed with its transactions, newest first.", [top("December 2026", "$2,140", "", SKY), row("basket.fill", MINT, "Groceries", "$96"), row("fork.knife", BLUE, "Dinner", "$48")]),
        step("Choose By category to see groups and categories, as in Daily. Open one to see its months.", [tap(pick(["By month", "By category"], 1)), row("house.fill", BLUE, "Home", "$30,000"), row("basket.fill", MINT, "Food", "$6,480")]),
        step("Use the arrows at the top to go to another year.", [tap(pick(["‹", "2026", "›"], 1))])
      ]
    },
    {
      id: "change-entry",
      group: "Family",
      for: ALL,
      icon: "pencil",
      color: GOLD,
      title: "Change or delete a transaction",
      about: "Fix a wrong amount, or delete something added twice. Change it in Daily and Family follows.",
      good: ["One place to change it", "Activity remembers who changed what"],
      web: "daily/overview/list",
      ios: "daily",
      steps: [
        step("Open the transaction in Daily.", [row("basket.fill", MINT, "Groceries", "$96"), tap(btn("Edit"))], "Tap the transaction in Daily."),
        step("Correct it, then save. Family changes by itself.", [field("Amount", "$69"), tap(btn("Save")), done("Updated in Daily and Family")]),
        step("To delete it, choose Delete. An Owner or Editor can do the same to an investment added by hand, in Family under Invest.", [row("basket.fill", MINT, "Groceries", "$96"), tap(btn("Delete", CORAL2))], "To delete it, tap Delete at the bottom. An Owner or Editor can do the same to an investment added by hand, in Family under Invest.")
      ]
    },
    {
      id: "exchange-rate",
      group: "Family",
      for: OWNER,
      icon: "arrow.left.arrow.right",
      color: GOLD,
      title: "Set the year's exchange rates",
      about: "This year follows today's rate until you freeze it. A finished year keeps its own rate, in Family, Daily and Zakat.",
      good: ["The rates used show under every combined total", "Freeze a finished year so it never moves"],
      web: "settings/rates",
      ios: "page/rates",
      steps: [
        step("Open Settings, then Currencies and rates.", [top("Settings", "", "", SLATE), tap(row("arrow.left.arrow.right", GREEN2, "Currencies and rates"))], "Tap your profile button at the top, then Currencies and rates."),
        step("This year follows today's rate. Type your own to keep it instead.", [field("Indian Rupee", "$1 = ₹86.2")]),
        step("Freeze it when the year is finished.", [tap(btn("Freeze")), done("2025 stays as it is")])
      ]
    },
    {
      id: "activity",
      group: "Family",
      for: ALL,
      icon: "clock",
      color: BLUE,
      title: "See who changed what",
      about: "Changes to Family, sign-ins and sharing, newest first. The Owner sees everyone's sign-ins; others see their own.",
      good: ["Filter by money, Daily, sharing, security or settings", "Easy to spot a mistake and fix it"],
      web: "activity",
      ios: "page/activity",
      steps: [
        step("Open Activity.", [top("Activity", "", "", SLATE), tap(row("clock", BLUE, "Activity"))], "Tap your profile button at the top, then Activity."),
        step("Each row shows what changed, who did it and when.", [row("banknote.fill", MINT, "Sara added Groceries", "2 min"), row("lock.fill", BLUE, "Omar signed in", "1 hr"), row("hands.sparkles.fill", GOLD, "Barakah admin saw yearly totals", "Today")]),
        step("Choose a kind to see only that.", [tap(pick(["All", "Money", "Security"], 1)), row("banknote.fill", MINT, "Omar changed Rent", "1 hr")]),
        step("Choose Me or Others to see your own changes or everyone else's.", [tap(pick(["Everyone", "Me", "Others"], 1)), row("banknote.fill", MINT, "You added Groceries", "2 min")])
      ]
    },
    {
      id: "reports",
      group: "Family",
      for: ALL,
      icon: "export",
      color: CORAL2,
      title: "Make a report to print or share",
      about: "Turn the year into a designed PDF with the Dashboard's figures, rates and charts, an Excel file, a CSV or a picture.",
      good: ["Ready for an accountant or a family talk", "Send it with WhatsApp, Messages or email"],
      web: "settings/backup",
      ios: "page/exports",
      steps: [
        step("Open Settings, then Reports and backup. The Export arrow in Family opens it too.", [top("Reports and backup", "", "", SLATE), tap(row("doc", CORAL2, "PDF report")), row("calendar", GREEN2, "Daily")], "Tap your profile button at the top, then Reports and backup."),
        step("Choose PDF, Excel, CSV or a picture. Turn off any part of the PDF you don't need.", [tap(pick(["PDF", "Excel", "CSV"], 0)), sw("Rates and giving", true), sw("Transactions", false)]),
        step("Click Make the PDF. Look at it first, then print, download or share.", [ring(58, "Preview"), tap(btns("Print or save as PDF", "Share"))], "Tap Make the PDF. Look at it first, then share.")
      ]
    },
    // ---- Zakat ----
    {
      id: "zakat",
      group: "Zakat",
      for: ALL,
      icon: "moon.stars.fill",
      color: INDIGO,
      title: "See what zakat is due",
      about: "Zakat adds up what counts, takes away what you owe, and works out 2.5%.",
      good: ["No calculator needed", "Shows how each number was reached"],
      web: "zakat",
      ios: "zakat",
      steps: [
        step("Open Zakat.", [top("Zakat due", "$612", "2.5% of $24,480", NIGHT)]),
        step("See each thing you own and how much of it counts.", [row("banknote.fill", MINT, "Cash", "$14,000"), row("sparkles", GOLD, "Gold", "$8,100"), tap(row("rise", BLUE, "Shares", "$2,380"))]),
        step("See what is left to give. Zakat you record in Daily counts as given.", [top("Left to give", "$212", "$612 due, $400 given so far", NIGHT), row("heart.fill", GREEN2, "Given so far", "$400")]),
        step("Switch between dollars and rupees.", [tap(pick(["USD", "INR"], 1)), top("Zakat due", "₹52,020", "", NIGHT)])
      ]
    },
    {
      id: "zakat-mine",
      group: "Zakat",
      for: FEED,
      icon: "banknote.fill",
      color: MINT,
      title: "Count your money for zakat",
      about: "From 2027, zakat counts what you have in Daily: banks and cash, investments, and debts, in every country.",
      good: ["Nothing to type again each year", "Your household sees only your totals, never your accounts"],
      web: "zakat",
      ios: "zakat",
      steps: [
        step("In Zakat, look at your own figures, then say yes to count them. You can say no at any time. Until someone says yes, zakat counts earlier years.", [row("banknote.fill", MINT, "Banks and cash", "$24,000"), row("rise", BLUE, "Investments", "$9,000"), tap(btn("Count my money", INDIGO))]),
        step("Tap a line to see it by country, and how it was worked out.", [tap(row("house.fill", BLUE, "{H1}", "$18,000")), row("house.fill", GREEN2, "{H2}", "$6,000")]),
        step("This year's new money is what came in, less what you spent. It waits until next year, unless your household counts it.", [row("banknote.fill", GREEN2, "Came in", "$30,000"), row("cart.fill", CORAL2, "Spent", "$22,000"), row("calendar", GOLD, "New this year", "$8,000")]),
        step("Retirement, children's accounts, insurance and gift cards are left out. Turn one on to count it.", [tap(sw("Count my retirement account"))]),
        step("Cards and loans in Daily come off. Type a loan's monthly payment, so the next 12 months are taken off.", [field("Monthly payment", "$250"), row("building.columns.fill", CORAL2, "Comes off", "$3,000")])
      ]
    },
    {
      id: "zakat-assets",
      group: "Zakat",
      for: EDIT,
      icon: "plus",
      color: GOLD,
      title: "Add what you own or owe",
      about: "Savings, gold, shares, retirement money, property to sell, and debts.",
      good: ["The right share of each thing is counted for you", "Debts bring the amount down"],
      web: "zakat",
      ios: "zakat",
      steps: [
        step("In Zakat, click Add something you own.", [top("Zakat", "", "", NIGHT), tap(btn("+ Add something you own", INDIGO))], "In Zakat, tap Add something you own or owe."),
        step("Choose what it is.", [row("banknote.fill", MINT, "Savings"), tap(row("rise", BLUE, "Shares")), row("house.fill", CORAL2, "Property to sell")]),
        step("Type the amount and save.", [field("Amount", "$9,500"), field("How much of it counts", "30%"), tap(btn("Save", INDIGO))]),
        step("In a new year, gold and silver come over from last year once your money is counted from Daily. If it is not, choose Copy from last year and tick what you still have.", [tap(btn("Copy from last year", INDIGO)), row("sparkles", GOLD, "Gold, 20 g", "$2,200")]),
        step("For a 401(k), IRA, pension or NPS, add the tax and penalty you would pay to cash it out today.", [field("Tax if cashed out", "22%"), field("Early withdrawal penalty", "10%"), row("building.columns.fill", BLUE, "Counts after tax", "$6,460")])
      ]
    },
    {
      id: "categories",
      group: "Zakat",
      for: EDIT,
      icon: "tag.fill",
      color: CORAL2,
      title: "Add your own Zakat category",
      about: "For something you own that the list does not have. Categories for income and spending are in Daily tools.",
      good: ["Every kind of wealth has a place", "It stays for the years after"],
      web: "zakat",
      ios: "zakat",
      steps: [
        step("In Zakat, click New category.", [top("Zakat", "", "", NIGHT), tap(btn("New category", INDIGO))], "In Zakat, tap Add something you own or owe, and go down to Your own."),
        step("Name it, then click Add category.", [tap(field("Name", "Rare coins")), btn("Add category", INDIGO), done("Rare coins is ready to use")], "Tap Add a category, name it, then tap Add.")
      ]
    },
    {
      id: "gold",
      group: "Zakat",
      for: EDIT,
      icon: "sparkles",
      color: GOLD,
      title: "Use today's gold and silver price",
      about: "Type the grams and the purity once. Today's price is looked up in your country's money, or you type your own.",
      good: ["No searching for prices", "Works for 24, 22 and 18 karat"],
      web: "zakat",
      ios: "zakat",
      steps: [
        step("Add gold or silver.", [tap(row("sparkles", GOLD, "Gold jewellery")), row("sparkles", GREY2, "Silver")]),
        step("Type the weight and choose the purity. From 2027, also type what you bought since last Ramadan: it waits a year.", [field("Weight in grams", "48"), field("Bought since last Ramadan", "8 g"), tap(pick(["24K", "22K", "18K"], 1))]),
        step("Today's price is looked up. Choose how much of it counts.", [row("sparkles", GOLD, "48 g of 22K", "$5,480"), done("Price from today"), pick(["100%", "90%", "80%"], 2)], "Today's price is looked up. Tap Count to choose how much of it counts.")
      ]
    },
    {
      id: "zakat-rules",
      group: "Zakat",
      for: EDIT,
      icon: "gear",
      color: VIOLET,
      title: "Follow your own school's rules",
      about: "Scholars differ on the minimum, its weights, long-term shares, new money and the length of the year. Choose what your family follows.",
      good: ["The answer fits your practice", "Each choice is explained"],
      web: "zakat",
      ios: "zakat",
      steps: [
        step("In Zakat, go down to Your rules.", [top("Zakat", "", "", NIGHT), tap(row("gear", VIOLET, "Your rules"))]),
        step("Choose the least amount (nisab), how much of long-term shares counts, and a lunar or solar year.", [tap(pick(["87.48 g of gold", "612.36 g of silver"], 1)), pick(["Lunar year", "Solar year"], 0)]),
        step("Choose the weights: Hanafi (87.48 g gold, 612.36 g silver) or rounded (85 g, 595 g).", [tap(pick(["Hanafi", "Rounded"], 0)), row("sparkles", GOLD, "Least amount", "612.36 g of silver")]),
        step("Choose how investments count, and from 2027 whether this year's new money does. Some scholars leave it out until it has been yours for a year. Many count all you have on your Zakat day.", [tap(pick(["What you put in", "Worth now"], 0)), pick(["Leave new money out", "Count it"], 0), row("calendar", INDIGO, "New this year", "$8,000")]),
        step("The amount due changes at once. Ask a scholar if unsure.", [top("Zakat due", "$640", "Above 612.36 g of silver", NIGHT), done("Rules saved")])
      ]
    },
    {
      id: "zakat-freeze",
      group: "Zakat",
      for: OWNER,
      icon: "snowflake",
      color: BLUE,
      title: "Freeze a year's zakat",
      about: "When a year is done, keep its zakat as it is. Nothing in Daily, Family, exchange rates or prices moves it.",
      good: ["Old years stay as you left them", "Family's income and expenses keep working"],
      web: "zakat",
      ios: "zakat",
      steps: [
        step("In Zakat, open the year and click Freeze Zakat.", [top("Left to give", "$2", "$612 due, $610 given so far", NIGHT), tap(btn("Freeze Zakat", BLUE))], "In Zakat, open the year and tap Freeze Zakat."),
        step("Look at what was due and given. If a small difference is left, you can count the year as fully given.", [row("moon.stars.fill", INDIGO, "Due", "$612"), row("heart.fill", GREEN2, "Given", "$610"), tap(sw("Count as fully given"))]),
        step("Everyone sees that it is frozen, by whom and when. If your records change later, it says so and the figures stay.", [row("snowflake", BLUE, "Frozen on 3 January 2027", "Settled"), done("Zakat for 2026 is frozen")]),
        step("Need to change it? Unfreeze it, and it is worked out again from your records today.", [tap(btn("Unfreeze", BLUE))])
      ]
    },
    {
      id: "zakat-date",
      group: "Zakat",
      for: EDIT,
      icon: "calendar",
      color: INDIGO,
      title: "Keep your zakat date",
      about: "Set the day your zakat year ends, on the Islamic or the usual calendar. On iPhone, the reminder follows it.",
      good: ["An Islamic date moves about 11 days earlier each year, worked out for you", "The iPhone reminder arrives on the right day"],
      web: "zakat",
      ios: "zakat",
      steps: [
        step("In Zakat, go down to Your zakat date.", [top("Zakat", "", "", NIGHT), tap(row("calendar", INDIGO, "Your zakat date"))]),
        step("Choose the Islamic calendar, then the month and day.", [tap(pick(["Islamic", "Usual"], 0)), field("Month", "Ramadan"), field("Day", "1")]),
        step("See when it falls next.", [row("moon.stars.fill", INDIGO, "1 Ramadan", "8 Feb"), done("Date saved")])
      ]
    },
    // ---- Daily ----
    {
      id: "daily-start",
      group: "Daily",
      for: ALL,
      icon: "wallet.pass.fill",
      color: BLUE,
      title: "Set up your Daily",
      about: "Daily is your own private place for everyday money. Start with one wallet.",
      good: ["Only you can see it until you share it", "Ready in under a minute"],
      web: "daily/wallets",
      ios: "daily/wallets",
      steps: [
        step("Open Wallets in the bar and choose Add a wallet.", [top("Wallets", "", "Start with a wallet"), tap(btn("Add a wallet"))]),
        step("Name it and type what is in it now.", [field("Name", "Everyday bank"), tap(field("In it today", "$1,200")), pick(["USD", "INR"], 0)]),
        step("Add more, such as cash, savings or a loan.", [row("creditcard.fill", BLUE, "Everyday bank", "$1,200"), row("banknote.fill", GREEN2, "Cash", "$60"), row("umbrella.fill", MINT, "Savings", "$3,000")])
      ]
    },
    {
      id: "daily-add",
      group: "Daily",
      for: ALL,
      icon: "plus",
      color: MINT,
      title: "Add everyday spending",
      about: "A coffee, a taxi, a salary, or money moved between wallets.",
      good: ["Very fast, with sums on the keypad", "Know what is left at any moment"],
      web: "daily",
      ios: "daily/add/expense",
      steps: [
        step("Click the + button.", [top("Left to spend", "$640", "$43 a day"), tap(btn("+"))], "Tap + beside Ask Barakah."),
        step("Choose expense, income or transfer, and type the amount.", [pick(["Expense", "Income", "Transfer"], 0), tap(top("Amount", "$4.50", "12 + 3 works too"))]),
        step("Pick a category and save.", [row("basket.fill", MINT, "Groceries"), tap(row("cup.and.saucer.fill", GOLD, "Coffee")), btn("Save")]),
        step("A later date? Choose Add now to count it today, or Schedule to wait for its day.", [field("Date", "15 January"), tap(pick(["Add now", "Schedule"], 0)), done("Counted in your balance today")])
      ]
    },
    {
      id: "daily-overview",
      group: "Daily",
      for: ALL,
      icon: "chart.bar.fill",
      color: MINT,
      title: "See where your month went",
      about: "Overview shows the month day by day against a usual month. Spending shows it by group.",
      good: ["Spot what is creeping up", "See the month's end coming"],
      web: "daily",
      ios: "daily",
      steps: [
        step("Open Daily. Overview comes first.", [top("Spent this month", "$1,840", "less than usual by now"), bars([2, 3, 5, 6, 8, 9])]),
        step("Choose Spending, then click a group to open its categories.", [pick(["Overview", "Spending", "Year", "List"], 1), tap(row("cart.fill", BLUE, "Food and drinks", "$416")), row("cup.and.saucer.fill", GOLD, "Coffee", "$34")], "Tap Spending, then tap a group to open its categories."),
        step("Use the arrows to look at other months.", [tap(pick(["Oct", "Nov", "Dec"], 1)), bars([3, 6, 4, 8, 5, 7])])
      ]
    },
    {
      id: "daily-year",
      group: "Daily",
      for: ALL,
      icon: "calendar",
      color: VIOLET,
      title: "Compare a category over the year",
      about: "Every category has a page with its yearly total, average and highest month.",
      good: ["See if a habit is growing", "Plan next year from real numbers"],
      web: "daily/overview/year",
      ios: "daily",
      steps: [
        step("In Daily, choose Year, then open a category.", [pick(["Overview", "Spending", "Year", "List"], 2), tap(row("basket.fill", MINT, "Groceries", "$308"))]),
        step("See the whole year, month by month.", [top("Groceries, 2026", "$3,620", "$302 a month"), bars([5, 6, 5, 7, 6, 8, 6, 7])]),
        step("Go back a year to compare.", [tap(pick(["2025", "2026"], 0)), top("Groceries, 2025", "$3,180")])
      ]
    },
    {
      id: "daily-saved",
      group: "Daily",
      for: ALL,
      icon: "umbrella.fill",
      color: GREEN2,
      title: "See what you saved",
      about: "Saved is your income less your spending, for each month and for the whole year.",
      good: ["See which months cost more than they earned", "Compare with the year before"],
      web: "daily/overview/year",
      ios: "daily",
      steps: [
        step("In Daily, choose Year, then Saved.", [pick(["Overview", "Spending", "Year", "List"], 2), tap(pick(["Expenses", "Income", "Saved"], 2))], "In Daily, tap Year. Under Whole year by category, choose Saved."),
        step("See the year's total and each month. Below zero means more was spent than earned.", [top("Saved in 2026", "$8,400"), bars([5, 3, 6, 4, 7, 5])]),
        step("Moving money between your own wallets does not change it.", [row("arrow.left.arrow.right", BLUE, "To Rainy day fund", "$300"), done("Saved stays the same")])
      ]
    },
    {
      id: "daily-share",
      group: "Daily",
      for: ALL,
      icon: "person.2.fill",
      color: MINT,
      title: "Choose who sees your Daily",
      about: "Share your Daily with the people you choose, or with everyone. Only you see it until you do.",
      good: ["Each person can view, or view and edit", "Keep any wallet private, and stop at any time"],
      web: "daily/tools",
      ios: "page/tools",
      steps: [
        step("Open Daily tools, then Sharing.", [top("Daily tools"), tap(row("person.2.fill", MINT, "Sharing", "Only you can see it"))], "Tap your profile button at the top, then Daily tools, then Sharing."),
        step("Choose People I choose and add someone, or choose Everyone. Then pick Can view, or Can view and edit. Viewers can only view.", [pick(["Only me", "People I choose", "Everyone"], 1), row("person", VIOLET, "Omar", "Contributor"), tap(pick(["Can view", "Can view and edit"], 0))]),
        step("Turn on the wallets to keep under Private wallets, then save. To end it later, choose Stop beside a name.", [sw("Rainy day fund"), sw("Everyday bank", false), tap(btn("Save"))]),
        step("To open a Daily someone shared with you, choose their name at the top of Daily.", [tap(pick(["My Daily", "Omar's Daily"], 1))])
      ]
    },
    {
      id: "daily-budget",
      group: "Daily",
      for: ALL,
      icon: "list",
      color: GOLD,
      title: "Plan your budget",
      about: "What is left is this month's income minus spending. Transfers do not change it, unless you choose that in Budget settings.",
      good: ["One number to watch: left per day", "Limits for categories if you want them"],
      web: "daily/budget",
      ios: "daily/budget",
      steps: [
        step("Open Budget in the bar.", [top("Left this month", "$1,280", "$5,200 in, $3,920 spent"), tap(row("chart.pie.fill", GOLD, "Budget"))]),
        step("See what is left for each day until the month ends.", [top("Left to spend", "$1,280", "$85 a day")]),
        step("If you like, choose Plan, then New section, to set limits.", [field("Section", "Everyday"), tap(field("Groceries", "$420")), ring(73, "Groceries")])
      ]
    },
    {
      id: "giving-goal",
      group: "Daily",
      for: ALL,
      icon: "heart.fill",
      color: GREEN2,
      title: "Set a monthly giving goal",
      about: "Choose how much sadaqah to give each month and watch it fill. Giving more is never overspending.",
      good: ["See what is left to give this month", "Works in dollars or rupees"],
      web: "daily/budget",
      ios: "daily/budget",
      steps: [
        step("In Budget, click Set a monthly giving goal.", [top("Left to spend", "$640", "$43 a day"), tap(btn("Set a monthly giving goal", GREEN2))], "In Budget, tap Set a monthly giving goal."),
        step("Type the amount for the month.", [tap(field("Each month", "$200")), btn("Save", GREEN2)]),
        step("Watch it fill as you give to Charity.", [ring(45, "$90 given of $200", GREEN2), row("heart.fill", GREEN2, "Charity", "$110 to go")])
      ]
    },
    {
      id: "receipts",
      group: "Daily",
      for: ALL,
      icon: "doc.text.fill",
      color: GREEN2,
      title: "Keep a receipt with a donation",
      about: "Add a photo or PDF to an expense, such as the tax receipt for a gift. Only you can see it, and it is stored encrypted.",
      good: ["Everything for tax time in one place", "Large photos are made smaller for you"],
      web: "daily/overview/list",
      ios: "daily",
      steps: [
        step("Open a saved expense in Daily.", [tap(row("heart.fill", GREEN2, "Charity", "$90.20"))]),
        step("Under Receipts, click Add a receipt and choose a photo or PDF.", [tap(btn("+ Add a receipt", GREEN2)), row("doc.text.fill", GREEN2, "Masjid receipt.pdf", "220 KB")], "Under Receipts, tap Add a receipt, then Choose a photo or Choose a file."),
        step("Click it any time to see it again.", [tap(row("doc.text.fill", GREEN2, "Masjid receipt.jpg")), done("Receipt added")], "Tap it any time to see it again.")
      ]
    },
    {
      id: "daily-wallets",
      group: "Daily",
      for: ALL,
      icon: "creditcard.fill",
      color: BLUE,
      title: "Know your balances",
      about: "Wallets groups every account by kind: spending, cash, savings, investments, retirement, children, debt and other.",
      good: ["All your money on one page", "Choose what counts in net worth"],
      web: "daily/wallets",
      ios: "daily/wallets",
      steps: [
        step("Open Wallets in the bar.", [top("Net worth", "$14,300"), row("creditcard.fill", BLUE, "Everyday bank", "$2,140"), row("chart.line.uptrend.xyaxis", INDIGO, "Retirement", "$9,800")]),
        step("Open a wallet and choose Edit to change its type, or whether it counts in net worth.", [tap(row("umbrella.fill", MINT, "Rainy day fund", "$3,800")), pick(["Savings", "Investments", "Retirement"], 0), sw("Count in net worth")]),
        step("For a brokerage, type how much of it is cash.", [field("Cash in it", "$2,000"), done("Invested now $4,000 · Cash, not invested $2,000")]),
        step("Move money with a transfer. Between two currencies, use today’s rate or type your own.", [pick(["Expense", "Income", "Transfer"], 2), field("From", "Everyday bank"), tap(field("To", "Rainy day fund"))])
      ]
    },
    {
      id: "daily-invest",
      group: "Daily",
      for: ALL,
      icon: "chart.line.uptrend.xyaxis",
      color: INDIGO,
      title: "See how your investments are doing",
      about: "Each investment, retirement and children wallet shows what you put in, what it is worth now, and the gain or loss.",
      good: ["Your gain or loss at a glance", "Cash and investments kept apart"],
      web: "daily/wallets",
      ios: "daily/wallets",
      steps: [
        step("Open an investment wallet and choose Add what you put in. Count everything you moved in, less what you took out.", [row("chart.line.uptrend.xyaxis", INDIGO, "Brokerage", "$9,000"), tap(btn("Add what you put in")), field("You put in so far", "$8,500")]),
        step("When its worth changes, choose Update value. Type what it is worth now, and how much of that is cash.", [tap(btn("Update value")), field("Worth now", "$9,000"), field("Cash in it", "$2,000")]),
        step("The wallet shows what is invested, its gain or loss, and the cash apart. Money you move in later is added by itself.", [row("chart.line.uptrend.xyaxis", INDIGO, "Invested now", "$7,000"), row("creditcard.fill", BLUE, "Cash, not invested", "$2,000"), done("Gain $500 (7.7%)")])
      ]
    },
    {
      id: "daily-everything",
      group: "Daily",
      for: ALL,
      icon: "wallet.pass.fill",
      color: GOLD,
      title: "See everything you have, in any currency",
      about: "Net worth leaves out wallets such as retirement. Show everything adds them, and the money sign shows all countries in another currency.",
      good: ["Your whole picture in one number", "Dollars or rupees, your choice"],
      web: "daily/wallets",
      ios: "daily/wallets",
      steps: [
        step(
          "Click Show everything to add the wallets left out of net worth, such as retirement. Click Show net worth to go back.",
          [tap(btn("Show everything, $9,800 more")), top("Everything", "$24,100", "Net worth $14,300")],
          "Tap Show everything to add the wallets left out of net worth, such as retirement. Tap Show net worth to go back."
        ),
        step(
          "With all countries together, click the money sign at the top right to see the totals in another currency. The rates are at the bottom of Daily and Budget.",
          [top("All countries", "$14,300"), tap(btn("$")), top("All countries", "₹12,27,000")],
          "With all countries together, tap the money sign at the top right to see the totals in another currency. The rates are at the bottom of the page."
        )
      ]
    },
    {
      id: "year-invest",
      group: "Family",
      for: FEED,
      icon: "chart.line.uptrend.xyaxis",
      color: VIOLET,
      title: "Choose what you invested",
      about: "Say once how each kind of investment counts in Family, such as a 529 plan for the whole year. It then keeps itself up to date.",
      good: ["Cash that only waits can stay out", "Show what you invested, or today’s worth"],
      web: "transactions/invest",
      ios: "transactions/invest",
      steps: [
        step("Open Transactions in Family, choose the home, then Invest.", [top("Transactions", "", "", SKY), pick(["{H1}", "{H2}"], 0), tap(pick(["Expenses", "Income", "Invest"], 2))]),
        step("Under How your investments count, choose a kind. Count everything you moved in, or only what’s invested, without waiting cash. The household owner and Editors can also pick transactions by hand.", [tap(row("chart.line.uptrend.xyaxis", VIOLET, "529 plan", "$8,500")), pick(["Everything I moved in", "Only what’s invested"], 1)]),
        step("If a figure in Family changes, you see it before and after. Nothing is saved until you say yes.", [row("calendar", SKY, "Before", "$8,500"), row("calendar", VIOLET, "After", "$7,000"), tap(btn("Yes, change it"))]),
        step("Choose Today’s worth to show what a kind is worth now. Everyone in Family sees its total, never your wallets. Yearly totals still use what you invested.", [tap(pick(["What I invested", "Today’s worth"], 1)), row("chart.line.uptrend.xyaxis", VIOLET, "529 plan", "$9,000"), done("Gain $500")])
      ]
    },
    {
      id: "daily-repeat",
      group: "Daily",
      for: ALL,
      icon: "repeat",
      color: CORAL2,
      title: "Let bills add themselves",
      about: "Rent, subscriptions and salary are added on the right day.",
      good: ["Nothing to remember", "Coming up shows what is due next"],
      web: "daily",
      ios: "daily",
      steps: [
        step("When you add a transaction, choose Repeat.", [field("Amount", "$15.99"), tap(field("Repeat", "Every month"))]),
        step("It now appears under Coming up.", [row("tv.fill", CORAL2, "Films", "28 Dec"), row("house.fill", GOLD, "Rent", "2 Jan")]),
        step("Change or stop it in Daily tools, then Repeating.", [tap(row("repeat", CORAL2, "Repeating", "3")), btn("Stop", CORAL2)], "Tap your profile button at the top, then Daily tools, then Repeating, to change or stop it.")
      ]
    },
    {
      id: "daily-categories",
      group: "Daily",
      for: ALL,
      icon: "tag.fill",
      color: VIOLET,
      title: "Make Daily your own",
      about: "Change categories, groups and icons, what new transactions start with, and the colours of your pages.",
      good: ["Matches how you think about money", "Hide what you never use"],
      web: "daily/tools",
      ios: "page/tools",
      steps: [
        step("Open Daily tools.", [top("Daily tools"), tap(row("tag.fill", VIOLET, "Categories")), row("gear", GREY2, "Settings")], "Tap your profile button at the top, then Daily tools."),
        step("Add a category, or change one. If Family had categories of its own, one tap adds them here.", [field("Name", "Swimming"), tap(pick(["🏊", "⚽️", "🎨"], 0)), btn("Save")]),
        step("Set your usual choices in Settings.", [tap(sw("Show cents")), field("New transactions start with", "Coffee")]),
        step("Under Page colours, choose a page. Pick a colour for its top, and let the rest match or give it its own. Only you see them.", [tap(pick(["Overview", "Family", "Zakat"], 1)), sw("Match the top")])
      ]
    },
    {
      id: "daily-export",
      group: "Daily",
      for: ALL,
      icon: "export",
      color: CORAL2,
      title: "Save or share your Daily",
      about: "A designed PDF or picture with the same cards as the Dashboard, or Excel or CSV that Barakah can import again, for any dates.",
      good: ["Savings, expense, investment and giving rates", "You choose what goes in: transactions, wallets, net worth"],
      web: "daily/tools",
      ios: "page/tools",
      steps: [
        step("Open Daily tools, then Export.", [tap(row("export", CORAL2, "Export")), row("import", BLUE, "Import")], "Tap your profile button at the top, then Daily tools, then Export."),
        step("Choose the kind, the dates and what to include. Wallets and net worth are off until you turn them on.", [tap(pick(["PDF", "Picture", "Excel"], 0)), pick(["Month", "Year", "Days"], 0), sw("Transactions", true), sw("Net worth", false)]),
        step("Click Make the PDF. Look at it first, then print, download or share.", [ring(46, "December"), tap(btns("Print or save as PDF", "Share"))], "Tap Make the PDF. Look at it first, then share.")
      ]
    },
    {
      id: "daily-import",
      group: "Daily",
      for: ALL,
      icon: "import",
      color: GREEN2,
      title: "Bring in a file",
      about: "Import the CSV or Excel file Barakah exported, or one from another money app, your bank or a spreadsheet. Its wallets come too.",
      good: ["Keep your history", "Check everything before it is added"],
      web: "daily/tools",
      ios: "page/tools",
      steps: [
        step("Export from Barakah as CSV or Excel, and choose Everything. Or make a file with Date and Amount, and if you have them, Type, Wallet and Category.", [row("doc.text.fill", GREY2, "Date, Type, Amount, Wallet, Category"), done("Import explains every column and has a sample file")]),
        step("Open Daily tools, then Import, and choose the file.", [tap(row("import", GREEN2, "Import"))], "Tap your profile button at the top, then Daily tools, then Import."),
        step("Check what will be added and the wallets it sets up.", [top("Will be added", "214", "Wallets set up: 3"), row("basket.fill", MINT, "Groceries", "$62"), row("fuelpump.fill", BLUE, "Fuel", "$40")]),
        step("Removing or replacing an earlier import asks for your password first.", [tap(sw("Replace earlier imports")), btn("Import"), done("What you typed in stays")], "Removing or replacing an earlier import asks for Face ID or your passcode first.")
      ]
    },
    // ---- Assistant ----
    {
      id: "ask",
      group: "Assistant",
      for: ALL,
      icon: "chat",
      color: TEAL,
      title: "Ask a question",
      about: "Ask in your own words and get the numbers, often with a chart or a diagram.",
      good: ["Faster than looking it up", "Works in many languages"],
      web: "assistant",
      ios: "assistant",
      steps: [
        step("Open the assistant.", [top("What would you like to know?"), tap(row("chat", TEAL, "Assistant"))]),
        step("Type a question.", [me("What did we spend on food this year?"), it("Food came to $4,210, 19% of everything.")]),
        step("Ask what to do next, such as where you could spend less. Say yes to see each transaction.", [me("Analyse my last 3 months and show where I can save"), it("Restaurants went up by $120 a month."), ring(74, "Spent")])
      ]
    },
    {
      id: "plan-ahead",
      group: "Assistant",
      for: ALL,
      icon: "chart.bar.fill",
      color: GOLD,
      title: "Plan ahead and save more",
      about: "Ask what next month or next year may cost, for a budget, or how to reach a goal.",
      good: ["Worked out from your own past months", "Says how sure it is, and never guesses growth"],
      web: "assistant",
      ios: "assistant",
      steps: [
        step("Ask how you are doing.", [me("How am I doing with my money?"), it("You keep 24% of what comes in."), ring(24, "Kept")]),
        step("Give it a goal and a date. It says what to put aside, and whether that fits.", [me("I want to save 12000 for Hajj in 2 years"), it("Put aside $500 a month. This fits.")]),
        step("Ask for a budget. Check the card, then confirm to save it in your Daily.", [me("Create a budget from my last 6 months"), ask("Save this budget", "$2,450"), tap(btn("Confirm"))])
      ],
      off: { steps: [
        step("Ask how you are doing.", [me("How am I doing with my money?"), it("You keep 24% of what comes in."), ring(24, "Kept")]),
        step("Give it a goal and a date. It says what to put aside, and whether that fits.", [me("I want to save 12000 for Hajj in 2 years"), it("Put aside $500 a month. This fits.")]),
        step("Ask for a budget, then set it under Budget in your Daily.", [me("Create a budget from my last 6 months"), it("$2,450 a month would fit.")])
      ] }
    },
    {
      id: "assistant-ledger",
      group: "Assistant",
      for: EDIT,
      icon: "sparkles",
      color: MINT,
      title: "Tell it what to add",
      about: "Say what to add, change or delete in Family, such as an investment. It shows a card first.",
      good: ["Nothing is saved until you confirm", "Green, amber or red shows how careful to be"],
      web: "assistant",
      ios: "assistant",
      steps: [
        step("Say it in a sentence, such as an investment.", [me("Add an investment of 48 dollars in gold")]),
        step("Check the card. You can still change it.", [ask("Add transaction", "$48.00"), tap(btn("Change", GREY2))], "Check the card. Tap Change to correct it."),
        step("Confirm.", [ask("Add transaction", "$48.00"), tap(btn("Confirm")), done("Saved")], "Tap Confirm. Face ID checks that it's you."),
        step("Deleting is high risk: the whole assistant turns red until you answer.", [ask("Delete transaction", "$48.00", "#A8261C"), tap(btn("Cancel", GREY2)), done("Nothing was deleted")])
      ]
    },
    {
      id: "assistant-daily",
      group: "Assistant",
      for: ALL,
      icon: "book.fill",
      color: BLUE,
      title: "Let it look after your Daily",
      about: "Add, change, move or delete your own Daily transactions by asking.",
      good: ["What you type about your Daily is worked out by Barakah itself", "Works for viewers too, on their own Daily"],
      web: "assistant",
      ios: "assistant",
      steps: [
        step("Say it in a sentence. A new transaction goes to your Daily.", [me("Add 12 dollars for pizza yesterday")]),
        step("Check the card and confirm.", [ask("Add to your Daily", "$12.00"), row("fork.knife", BLUE, "Restaurants", "Yesterday"), tap(btn("Confirm"))]),
        step("Ask for more: “Delete the pizza from yesterday”.", [me("What is left in my Daily budget?"), it("$640 left, or $43 a day.")])
      ]
    },
    {
      id: "talk",
      group: "Assistant",
      for: ALL,
      icon: "mic",
      color: CORAL2,
      title: "Ask aloud, or have a live call",
      about: "Talk instead of typing. What you say, and the short answer with its amounts, go to Grok's voice service, made by xAI.",
      good: ["Hands stay free", "Changes still wait for your confirmation"],
      web: "assistant",
      ios: "assistant",
      off: { good: ["Hands stay free", "The same answers as typing"] },
      steps: [
        step("In the assistant, click Talk.", [top("What would you like to know?"), tap(btn("Talk"))], "In the assistant, tap Ask aloud or Talk live. The waves move while it listens."),
        step("Push to talk: hold, speak, let go.", [tap(btns("Hold to talk", "Ask aloud", CORAL2)), me("How much zakat is due?")], "Ask aloud: speak, then tap Send. Tap to stop the answer."),
        step("For a live call, choose Live call and press the round button. Then just talk. To stop an answer, tap it or just start talking.", [row("pulse", MINT, "Live call", "0:42"), it("Zakat due is $612."), btn("End", CORAL2)], "Talk live: just talk. Answers are said aloud and their charts show on the call. Tap to stop one, or just start talking. It carries on in the Dynamic Island if you leave the app.")
      ]
    },
    {
      id: "understand",
      group: "Assistant",
      for: ALL,
      icon: "sparkles",
      color: VIOLET,
      title: "Let the assistant understand you better",
      about: "An AI service reads most of what you ask, to understand it better. It is off until you turn it on.",
      good: ["Say it in your own words", "Your transactions, balances and answers are not sent by this"],
      web: "settings/understand",
      ios: "page/understand",
      steps: [
        step("Open Settings, then Understand me better.", [top("Settings", "", "", SLATE), tap(row("sparkles", VIOLET, "Understand me better"))], "Tap your profile button at the top, then Understand me better."),
        step("Read what is sent and what is hidden first.", [row("chat", BLUE, "What is sent"), row("shield", MINT, "What is hidden first"), row("lock.fill", CORAL2, "What this never sends")]),
        step("Turn it on at the bottom. It is only for you.", [tap(sw("Understand me better")), done("Turned on for you")]),
        step("Turn it off here at any time. If the notice changes, you are asked again.", [tap(sw("Understand me better", false))])
      ]
    },
    {
      id: "ask-person",
      group: "Assistant",
      for: ["editor", "contributor", "viewer"],
      icon: "person",
      color: GOLD,
      title: "Ask the household owner for help",
      about: "When the assistant is not enough, start a chat with the Owner.",
      good: ["A real person answers", "The Owner is told straight away"],
      web: "assistant",
      ios: "assistant",
      steps: [
        step("In the assistant, choose Ask the household owner.", [it("I can't change that for you."), tap(btn("Ask the household owner"))], "In the assistant, tap the person at the top."),
        step("Write your question and send it.", [me("Could you check March's rent?"), row("clock", GREY2, "Waiting for the owner")]),
        step("The answer comes in the same chat.", [me("Could you check March's rent?"), it("Fixed it, thank you!")])
      ]
    },
    // ---- Safety ----
    {
      id: "two-step",
      group: "Safety",
      for: ALL,
      icon: "lock.fill",
      color: BLUE,
      title: "Protect your sign-in with a code",
      about: "An authenticator app gives a new code every 30 seconds, asked for with your password.",
      good: ["A stolen password is not enough", "iPhone fills in the code for you"],
      web: "settings/security",
      ios: "page/security",
      steps: [
        step("Open Settings, then Sign-in and security.", [top("Sign-in and security", "", "", SLATE), tap(btn("Turn on authenticator"))], "Tap your profile button at the top, then Sign-in and security."),
        step("Scan the picture with Passwords or another app.", [row("iphone", GREY2, "Point your camera here"), tap(btn("Add to Passwords"))], "Tap Add to Passwords."),
        step("Type the code it shows, and keep your backup codes.", [tap(code("482 913")), done("Your sign-in is protected")])
      ]
    },
    {
      id: "passkeys",
      group: "Safety",
      for: ALL,
      icon: "person.badge.key",
      color: VIOLET,
      title: "Sign in with a passkey",
      about: "Use your face, fingerprint or screen lock to sign in, with no password or code to type.",
      good: ["Nothing to remember or type", "A fake site can't use it"],
      web: "settings/security/passkeys",
      ios: "page/security",
      steps: [
        step("Open Settings, Sign-in and security, then Passkeys. Click Add a passkey.", [top("Sign-in and security", "", "", SLATE), tap(btn("Add a passkey"))], "Tap your profile button at the top, then Sign-in and security, then Passkeys. Tap Add a passkey."),
        step("Name it, and type your password. Then your device asks for your face, fingerprint or screen lock.", [field("Name", "Sara's iPhone"), tap(field("Your password", "••••••••")), btn("Continue")]),
        step("Next time, choose Sign in with a passkey.", [tap(btn("Sign in with a passkey", VIOLET)), done("You're in")], "Next time, tap Sign in with a passkey. On a new phone, sign in with your password once first."),
        step("If you lose a device, remove its passkey here.", [row("person.badge.key", VIOLET, "Old phone"), tap(btn("Remove", CORAL2))])
      ]
    },
    {
      id: "recovery",
      group: "Safety",
      for: ALL,
      icon: "key",
      color: CORAL2,
      title: "Get back in if you lose your phone",
      about: "Backup codes let you in without your authenticator.",
      good: ["A way in when your phone is gone", "New codes any time you want them"],
      web: "settings/recovery",
      ios: "page/security",
      steps: [
        step("Once your authenticator is on, open Settings, then If you lose access. Click Make new backup codes.", [top("If you lose access", "", "", SLATE), tap(btn("Make new backup codes"))], "Once your authenticator is on, tap your profile button at the top, then Sign-in and security. Tap Make new backup codes."),
        step("Copy them or save them as a file, and keep them in a password manager.", [code("4F7K-92QD"), code("M3XA-7P1C"), tap(btns("Save as a file", "Save somewhere safe"))], "Tap Save somewhere safe, and keep them in a password manager."),
        step("Each code works once.", [field("Code", "4F7K-92QD"), done("You're in")])
      ]
    },
    {
      id: "devices",
      group: "Safety",
      for: ALL,
      icon: "iphone",
      color: GREY2,
      title: "Sign out a lost device",
      about: "End every sign-in at once, or change your password.",
      good: ["A lost phone can't open your family's money", "Takes a few seconds"],
      web: "settings/security/devices",
      ios: "page/security",
      steps: [
        step("Open Settings, Sign-in and security, then Devices.", [top("Sign-in and security", "", "", SLATE), tap(pick(["Passkeys", "Password", "Devices"], 2))], "Tap your profile button at the top, then Sign-in and security."),
        step("Choose Sign out all devices.", [tap(btn("Sign out all devices", CORAL2)), done("Every device is signed out")], "Tap Sign out of every device."),
        step("Sign in again on the ones you still have.", [field("Email", "sara@example.com"), tap(btn("Sign in"))])
      ]
    },
    {
      id: "backup",
      group: "Safety",
      for: EDIT,
      icon: "export",
      color: GOLD,
      title: "Export everything, and bring it back",
      about: "Every year and your Daily in one locked Excel file, and one Import for any file Barakah makes. Receipt photos stay with your account.",
      good: ["Opens in Excel or Numbers with your password", "You tick what comes back in"],
      web: "settings/backup",
      ios: "page/exports",
      steps: [
        step("Open Settings, then Reports and backup. Choose Export everything.", [top("Reports and backup", "", "", SLATE), tap(row("lock.fill", GOLD, "Export everything"))], "Tap your profile button at the top, then Reports and backup, then Export everything."),
        step("Keep Locked Excel, and choose a password. Write it down.", [pick(["Locked Excel", "Locked Barakah file", "Excel, not locked"], 0), tap(field("Password for this file", "••••••••••")), btn("Export")]),
        step("To bring it back, click Import a file, type the password, and tick what to bring in.", [row("lock.fill", GOLD, "Barakah locked.xlsx"), tap(btn("Bring in"))], "To bring it back, tap Import a file, type the password, and tick what to bring in.")
      ]
    },
    {
      id: "photo",
      group: "Safety",
      for: ALL,
      icon: "person",
      color: MINT,
      title: "Add your photo",
      about: "Your photo shows next to what you add, so the family knows who it was.",
      good: ["Easier to see who did what", "Change it or remove it any time"],
      web: "settings/profile",
      ios: "page/people",
      steps: [
        step("Open Settings, then Profile.", [top("Profile", "", "", SLATE), tap(row("person", MINT, "Your photo"))], "Tap your profile button at the top, then People, and tap your photo."),
        step("Click Upload photo and choose one. It is cut to fit for you.", [ring(100, "Sara"), tap(btns("Upload photo", "Save"))], "Choose a photo and move it into place.")
      ]
    },
    {
      id: "alerts",
      group: "Safety",
      for: ALL,
      icon: "bell",
      color: VIOLET,
      title: "Get told about changes",
      about: "Get told when someone changes Family. On iPhone, set your own reminders too.",
      good: ["Hear about changes without looking", "Amounts stay hidden on the lock screen"],
      web: "settings/alerts",
      ios: "more",
      steps: [
        step("Open Settings, then Notifications.", [top("Notifications", "", "", SLATE), tap(btns("Turn on notifications", "Notifications on this phone"))], "Tap your profile button at the top and go down to Notifications on this phone."),
        step("Allow them when your browser asks.", [ask("Allow notifications?", "Barakah", VIOLET), tap(btn("Allow"))], "Choose what to be reminded of, and when."),
        step("You will hear about changes, even with the page closed.", [row("bell", VIOLET, "Omar added an expense", "now")], "You will hear about changes and your own reminders.")
      ]
    },
    {
      id: "look",
      group: "Safety",
      for: ALL,
      icon: "gear",
      color: GREY2,
      title: "Choose light or dark",
      about: "Set the look that is easier on your eyes.",
      good: ["Comfortable at night", "Starts the same as your device"],
      web: "settings/device",
      ios: "more",
      steps: [
        step("Open Settings, then Appearance.", [top("Appearance", "", "", SLATE), tap(pick(["Light", "Dark"], 1))], "Tap your profile button at the top, then Appearance."),
        step("The whole app changes at once.", [top("Left this year", "$18,240", "", "#0C2B2D"), done("Dark is on")])
      ]
    },
    // ---- On your iPhone, or in the browser ----
    {
      id: "install",
      group: "On your devices",
      for: ALL,
      icon: "import",
      color: TEAL,
      title: "Put Barakah on your Home Screen",
      about: "The website can work like an app on any phone, tablet or computer.",
      good: ["Opens with one tap", "No app store needed"],
      web: "settings/device",
      steps: [
        step("Open Settings, then Appearance, and use the Install button.", [top("Appearance", "", "", SLATE), tap(btn("Install Barakah"))]),
        step("Confirm. On iPhone use Share, then Add to Home Screen.", [ask("Install Barakah?", "App", TEAL), tap(btn("Install"))]),
        step("Open it from its icon.", [tap(row("house.fill", TEAL, "Barakah"))])
      ]
    },
    {
      id: "faceid",
      group: "On your devices",
      for: ALL,
      icon: "lock.fill",
      color: BLUE,
      title: "Lock the app with Face ID",
      about: "Barakah asks for your face, fingerprint or passcode when it opens.",
      good: ["Private even if someone holds your phone", "Also checks you before the assistant saves a change"],
      ios: "more",
      off: { good: ["Private even if someone holds your phone", "Opens with a look"] },
      steps: [
        step("Tap your profile button at the top.", [top("More", "", "Sara", SLATE), sw("Lock with Face ID", false)]),
        step("Turn on Lock with Face ID.", [tap(sw("Lock with Face ID"))]),
        step("Next time, just look at your phone.", [row("lock.fill", BLUE, "Barakah is locked"), done("Welcome back")])
      ]
    },
    {
      id: "widgets",
      group: "On your devices",
      for: ALL,
      icon: "grid",
      color: GOLD,
      title: "Add Barakah widgets",
      about: "Widgets for Daily, Wallets, Family this year, Homes, Zakat and Ask Barakah, and one that opens Daily's form.",
      good: ["Know your number without opening the app", "Daily's form is one tap away"],
      ios: "more",
      steps: [
        step("Hold an empty place on your Home Screen, then tap Edit.", [tap(btn("Edit", BLUE)), row("grid", GOLD, "Add Widget")]),
        step("Search for Barakah and choose one.", [field("Search", "Barakah"), tap(top("Left to spend", "$640", "$43 a day"))]),
        step("To see amounts, tap your profile button at the top and turn on Show amounts in widgets.", [tap(sw("Show amounts in widgets"))]),
        step("On the Add to Daily widget, tap Expense, Income or Transfer. Daily's form opens; fill it in and tap Save.", [pick(["Expense", "Income", "Transfer"], 0), done("Daily's form opens")])
      ]
    },
    {
      id: "siri",
      group: "On your devices",
      for: ALL,
      icon: "mic",
      color: VIOLET,
      title: "Use Siri",
      about: "Ask what is left, add spending or start the assistant with your voice.",
      good: ["No need to open the app", "Asks before it saves"],
      ios: "more",
      steps: [
        step("Tap your profile button at the top and turn on Use with Siri.", [tap(sw("Use with Siri"))]),
        step("Say “What is left to spend in Barakah”.", [me("What is left to spend in Barakah?"), it("You have $640 left.")]),
        step("Say “Add to Daily in Barakah” to add something.", [me("Add to Daily in Barakah"), it("Is it an expense or income?")])
      ]
    },
    {
      id: "island",
      group: "On your devices",
      for: ALL,
      icon: "pulse",
      color: CORAL2,
      title: "Keep talking outside the app",
      about: "A live call stays in the Dynamic Island while you use other apps.",
      good: ["Look something up during a call", "End, mute or cancel from the island"],
      ios: "assistant",
      steps: [
        step("Start Talk live in the assistant.", [top("What would you like to know?"), tap(btn("Talk live"))]),
        step("Swipe up to leave the app. The call carries on.", [row("pulse", MINT, "Barakah", "0:42")]),
        step("When a change waits for your OK, hold the island and tap Confirm. Barakah opens and Face ID checks it is you.", [ask("Waiting for your OK", "", CORAL2), tap(btn("Confirm")), btn("Cancel", BLUE)])
      ]
    },
    // ---- Manage household ----
    {
      id: "owner-overview",
      group: "Manage household",
      for: OWNER,
      icon: "grid",
      color: MINT,
      title: "See what needs you",
      about: "Manage household starts with what waits for you, most urgent first.",
      good: ["Nothing important is missed", "Each one opens the page that settles it"],
      web: "owner/overview",
      steps: [
        step("Open Manage household.", [top("Manage household", "", "2 things need you"), tap(row("key", TEAL, "Manage household"))]),
        step("Click one to deal with it.", [tap(row("person.2.fill", BLUE, "1 person asks to join")), row("chat", GOLD, "1 message waits")])
      ]
    },
    {
      id: "invite",
      group: "Manage household",
      for: OWNER,
      icon: "person.2.fill",
      color: BLUE,
      title: "Invite someone",
      about: "Send a private link so a family member can choose their own password.",
      good: ["You never handle their password", "You choose what they can do"],
      web: "owner/people/invites",
      ios: "page/people",
      steps: [
        step("Open Manage household, People, then Invites.", [top("People"), tap(pick(["Members", "Requests", "Invites"], 2))], "Tap your profile button at the top, then People, then Invite someone."),
        step("Type their email and choose Contributor, Editor or Viewer. Each one shows what it can do.", [field("Email", "omar@example.com"), tap(pick(["Contributor", "Editor", "Viewer"], 0))], "Type their email and tap the role that fits. Each one shows what it can do."),
        step("Send it. The link works once and runs out.", [tap(btns("Send invite email", "Send")), done("Invite sent to Omar")], "Tap Send. If the email can't go out, share the link yourself.")
      ]
    },
    {
      id: "manage-people",
      group: "Manage household",
      for: OWNER,
      icon: "person",
      color: VIOLET,
      title: "Change what people can do",
      about: "Make someone an Editor or Viewer, sign out their devices, or take them out of the household.",
      good: ["Right access for each person", "Sign out someone's devices at once"],
      web: "owner/people/members",
      ios: "page/people",
      steps: [
        step("Open Manage household, then People.", [top("People"), tap(row("person", VIOLET, "Omar", "Viewer"))], "Tap your profile button at the top, then People, and tap ••• beside a person."),
        step("Choose a role and save it.", [tap(pick(["Contributor", "Editor", "Viewer"], 1)), btns("Save role", "Save")], "Choose Make Contributor, Make Editor or Make Viewer, then confirm."),
        step("You can also sign out their devices, or remove them from the household.", [row("person", VIOLET, "Omar", "Editor"), tap(btns("Sign out devices", "Sign out their devices")), btns("Remove", "Remove from the household", CORAL2)], "The same menu signs out their devices, or removes them from the household.")
      ]
    },
    {
      id: "secure-share",
      group: "Manage household",
      for: OWNER,
      icon: "send",
      color: VIOLET,
      title: "Share a file securely",
      about: "Send a locked link that only the person you name can open, with a code to their email.",
      good: ["The file is locked before it leaves your device", "Nobody else can open the link, even if it is passed on"],
      web: "settings/backup",
      ios: "page/exports",
      steps: [
        step("Make a report, then choose Share securely.", [row("doc", GREY2, "Barakah 2026.pdf"), tap(btn("Share securely"))]),
        step("Add their email and how long it lasts.", [field("Email address", "accountant@example.com"), tap(pick(["1 day", "7 days", "30 days"], 1))]),
        step("They open the link and type a code we email them.", [tap(code("604 218")), done("Opened")])
      ]
    },
    {
      id: "shared-files",
      group: "Manage household",
      for: OWNER,
      icon: "lock.fill",
      color: CORAL2,
      title: "See or stop what you shared",
      about: "Every file you sent, who may open it, and whether they did.",
      good: ["Know that it arrived", "Stop a link the moment it is no longer needed"],
      web: "owner/shares",
      ios: "page/shares",
      steps: [
        step("Open Manage household, then Shared files.", [top("Shared files"), row("lock.fill", VIOLET, "Barakah 2026.pdf", "Opened")], "Tap your profile button at the top, then Shared files."),
        step("Choose Stop sharing. The link ends at once.", [row("lock.fill", VIOLET, "Barakah 2026.pdf"), tap(btn("Stop sharing", CORAL2)), done("Stopped")])
      ]
    },
    {
      id: "app-owner-help",
      group: "Manage household",
      for: ALL,
      icon: "hands.sparkles.fill",
      color: GOLD,
      title: "Let the Barakah admin help you",
      about: "Need help? Choose what the Barakah admin may see, whether they may change it, and for how long. They can ask, but only you can say yes.",
      good: ["Your Daily is yours to give. Only the Household owner gives Family and Zakat", "It ends by itself or when you stop it, and Activity lists what they opened"],
      web: "settings/apphelp",
      ownerWeb: "owner/apphelp",
      ios: "page/appOwner",
      steps: [
        step("Open Settings, then Barakah admin. Choose Give access beside what you want help with.", [top("Barakah admin"), row("calendar", VIOLET, "Your Daily", "Closed"), tap(btn("Give access"))], "Tap your profile button at the top, then Barakah admin. Choose Give access under what you want help with."),
        step("Choose View only, or View and edit. Then choose for how long, and Allow.", [pick(["View only", "View and edit"], 0), tap(pick(["1 hour", "24 hours", "7 days"], 1)), done("On until tomorrow")]),
        step("A banner shows while it is on. Choose Stop to end it at once.", [row("hands.sparkles.fill", GOLD, "The Barakah admin can look at your Daily"), tap(btn("Stop", CORAL2))])
      ]
    },
    {
      id: "messages",
      group: "Manage household",
      for: OWNER,
      icon: "chat",
      color: GOLD,
      title: "Answer your family's messages",
      about: "When someone asks for a person, their chat arrives here.",
      good: ["Help without leaving the app", "Close or delete a chat when it is done"],
      web: "owner/messages",
      ios: "page/chats",
      steps: [
        step("Open Manage household, then Chats with you.", [top("Chats with you"), tap(row("chat", GOLD, "Sara", "New"))], "Tap your profile button at the top, then Chats with you."),
        step("Write your answer and send it.", [it("Could you check March's rent?"), me("Fixed it, thank you!"), tap(btn("Send"))]),
        step("Close the chat when it is settled.", [tap(btn("Close chat", GREY2)), done("Closed")])
      ]
    },
    {
      id: "assistant-controls",
      group: "Manage household",
      for: OWNER,
      icon: "sparkles",
      color: CORAL2,
      title: "Choose who uses the assistant",
      about: "Choose what each role in your family may do with the assistant. The Barakah admin sets its features and limits.",
      good: ["Choose who may ask questions", "Make an exception for one person"],
      web: "owner/assistant",
      ios: "page/assistant",
      steps: [
        step("Open Manage household, then Assistant access.", [top("Assistant access"), tap(pick(["People", "Options"], 0))], "Tap your profile button at the top, then Assistant access."),
        step("Set what each role may do.", [sw("Ask questions"), sw("Ask the household owner", false)]),
        step("Save.", [tap(btn("Save")), done("Everyone gets the new settings")])
      ]
    },
    {
      id: "owner-emails",
      group: "Manage household",
      for: OWNER,
      icon: "shield",
      color: CORAL2,
      title: "Get an email when you are needed",
      about: "An email when someone asks for you, reaches a limit, or a change could not be saved.",
      good: ["Hear about it without opening the app", "Choose which ones you get"],
      web: "owner/safety",
      steps: [
        step("Open Manage household, then Alerts.", [top("Alerts"), tap(row("shield", CORAL2, "Alerts"))]),
        step("Choose which emails you want.", [sw("Someone asks for me"), sw("Someone reaches a limit"), sw("A change could not be saved", false)]),
        step("Save.", [tap(btn("Save")), done("Saved")])
      ]
    },
    {
      id: "health",
      group: "Manage household",
      for: OWNER,
      icon: "lock.fill",
      color: CORAL2,
      title: "Check sign-in activity",
      about: "See wrong passwords, codes and passkeys on your household's accounts.",
      good: ["Spot someone guessing a password", "Only your own household"],
      web: "owner/safety/sign-ins",
      ios: "page/signins",
      steps: [
        step("Open Manage household, then Alerts, then Sign-in activity.", [top("Alerts"), tap(pick(["Emails", "Sign-in activity"], 1))], "Tap your profile button at the top, then Sign-in activity."),
        step("Look at failed sign-ins.", [row("lock.fill", CORAL2, "Failed sign-in", "3 hr ago")])
      ]
    },
    {
      id: "recovery-key",
      group: "Manage household",
      for: OWNER,
      icon: "key",
      color: GOLD,
      title: "Make the household's recovery key",
      about: "One key that can open the encrypted data if the server ever loses its own.",
      good: ["The last safety net for years of records", "Kept only by you"],
      web: "settings/recovery",
      ios: "page/security",
      steps: [
        step("Open Settings, then If you lose access.", [top("If you lose access", "", "", SLATE), tap(row("key", GOLD, "Recovery key"))], "Tap your profile button at the top, then Sign-in and security, then Recovery key."),
        step("Choose Make the key, then prove it's you.", [field("Password", "••••••••"), tap(btn("Make the key"))]),
        step("Write it on paper. It is shown only once.", [code("Q7ZP-4MKA-…"), tap(btn("I saved it")), done("Your data has a way back")])
      ]
    }
  ];
  function guidesFor(app, role, homes = []) {
    const [h1 = "USA", h2 = homes.length === 1 ? "" : "India"] = homes.filter(Boolean);
    const named = (text3) => typeof text3 === "string" ? text3.replaceAll("{H1}", h1).replaceAll("{H2}", h2 || h1) : text3;
    const items = (block) => block.items ? { ...block, items: [...new Set(block.items.map(named))] } : block;
    const off = !changesOn();
    return GUIDES.filter((g) => !(off && CHANGE_GUIDES.has(g.id))).map((g) => off && g.off ? { ...g, ...g.off, steps: g.off.steps || g.steps } : g).filter((g) => g[app] && (g[`${app}For`] || g.for).includes(role)).map((g) => ({
      id: g.id,
      group: g.group,
      icon: g.icon,
      color: g.color,
      title: g.title,
      about: g.about,
      good: g.good,
      open: app === "web" && role === "owner" && g.ownerWeb || g[app],
      steps: g.steps.map((s) => ({
        words: s[app],
        scene: s.scene.map(({ ios, ...block }) => items(Object.fromEntries(Object.entries(app === "ios" && ios ? { ...block, title: ios } : block).map(([k, v]) => [k, named(v)]))))
      }))
    }));
  }
  function findGuides(guides, typed) {
    const words2 = String(typed || "").toLowerCase().split(/\s+/).filter(Boolean);
    if (!words2.length) return guides;
    return guides.filter((g) => {
      const text3 = [g.title, g.about, g.group, ...g.good, ...g.steps.map((s) => s.words)].join(" ").toLowerCase();
      return words2.every((w) => text3.includes(w));
    });
  }

  // src/bringFromPrior.js
  function yearNum2(id) {
    const n = Number(String(id || "").slice(0, 4));
    return Number.isFinite(n) ? n : null;
  }
  function priorYearsWithLines(yearsMap, activeYearId, kind, listForKind) {
    const active = yearNum2(activeYearId);
    if (active == null) return [];
    const rows3 = [];
    for (const [id, year] of Object.entries(yearsMap || {})) {
      const y = yearNum2(id);
      if (y == null || y >= active || !year) continue;
      const list = typeof listForKind === "function" ? listForKind(kind, year) : null;
      if (!Array.isArray(list) || list.length === 0) continue;
      rows3.push({ id: String(year.id || id), label: String(year.label || id), _n: y });
    }
    rows3.sort((a, b) => a._n - b._n);
    return rows3.map(({ id, label }) => ({ id, label }));
  }

  // scripts/ios-core.entry.js
  var state = null;
  var applied = null;
  var locking = null;
  function nativeCipher() {
    const native = globalThis.NativeCipher;
    if (!native) throw new Error("No cipher.");
    const sure = (text3, size) => {
      const bytes = fromB64(text3);
      if (bytes.length !== size) throw new Error("The cipher failed.");
      return bytes;
    };
    return {
      random: (n) => sure(native.random(n), n),
      sha512: (bytes) => sure(native.sha512(toB64(bytes)), 64),
      hmac512: (key3, bytes) => sure(native.hmac512(toB64(key3), toB64(bytes)), 64),
      aes: (key3, iv, bytes, lock) => sure(native.aes(toB64(key3), toB64(iv), toB64(bytes), lock), bytes.length),
      spin: (salt, password, count) => sure(native.spin(toB64(salt), toB64(password), count), 64)
    };
  }
  var ZONES = {
    US: "America/Los_Angeles",
    IN: "Asia/Kolkata",
    CA: "America/Toronto",
    AU: "Australia/Sydney",
    BR: "America/Sao_Paulo",
    MX: "America/Mexico_City",
    RU: "Europe/Moscow",
    CN: "Asia/Shanghai",
    ID: "Asia/Jakarta",
    ES: "Europe/Madrid",
    PT: "Europe/Lisbon",
    NZ: "Pacific/Auckland",
    CL: "America/Santiago",
    EC: "America/Guayaquil",
    KZ: "Asia/Almaty",
    MY: "Asia/Kuala_Lumpur",
    UA: "Europe/Kyiv",
    DE: "Europe/Berlin",
    AR: "America/Argentina/Buenos_Aires",
    CD: "Africa/Kinshasa",
    UZ: "Asia/Tashkent",
    VN: "Asia/Ho_Chi_Minh",
    TR: "Europe/Istanbul",
    CY: "Asia/Nicosia"
  };
  function zoneOf(country) {
    if (ZONES[country]) return ZONES[country];
    try {
      const place = new Intl.Locale(`und-${country}`);
      const zones = place.getTimeZones?.() ?? place.timeZones ?? [];
      return zones.length === 1 ? zones[0] : "";
    } catch {
      return "";
    }
  }
  var besideOf = (country, year, amount3) => {
    if (currencyOf(country) !== "USD") return moneyIn("USD")(Math.round(amount3 / rateFor(year, country)));
    const other = homesOf(state).map(currencyOf).find((x) => x !== "USD");
    return other ? moneyIn(other)(Math.round(amount3 * rateIn(year, other))) : "";
  };
  var besideTogether = (year, amount3, shown2) => {
    const other = shown2 === "USD" ? homesOf(state).map(currencyOf).find((x) => x !== "USD") : "USD";
    return other ? moneyIn(other)(Math.round(amount3 / rateIn(year, shown2) * rateIn(year, other))) : "";
  };
  var rounded = (rate) => Number(Number(rate).toPrecision(6));
  var sum2 = (rows3) => rows3.reduce((total2, r) => total2 + (Number(r.amount) || 0), 0);
  function savingsMore(said2, sheet, year, money) {
    if (!said2) return null;
    const shown2 = sheet.displayCurrency, rateOf = (code2) => code2 === "USD" ? 1 : year.zakatFrozen ? year.zakatFrozen.rates?.[code2] || 1 : rateIn(year, code2);
    const savedBy = sheet.savings.homes.map(({ country, currency, flow }) => {
      const kept = (flow.in || 0) - (flow.out || 0);
      return { country, name: homeName(country), flag: flagOf(country), value: moneyIn(currency)(kept), other: currency === shown2 ? "" : money(kept / rateOf(currency) * (shown2 === "USD" ? 1 : sheet.fx)) };
    });
    const metal = (id) => money(sheet.rows.filter((r) => zakatMetal(r.category) === id).reduce((s, r) => s + r.counted, 0));
    return { ...said2, fresh: { ...said2.fresh, savedBy }, metals: { ...said2.metals, gold: metal("gold"), silver: metal("silver") } };
  }
  globalThis.LedgerCore = {
    load(json) {
      state = normalizeState(JSON.parse(json));
      return JSON.stringify({ years: Object.keys(state.years).sort().reverse(), activeYear: state.activeYear });
    },
    ledger: () => JSON.stringify(state),
    /** The same low, medium or high as the website's cards. */
    risk: (action) => JSON.stringify(writeRiskForIntent({ action })),
    years: () => JSON.stringify({ years: Object.keys(state.years).sort().reverse(), activeYear: state.activeYear }),
    dashboard: (yearId, currency) => JSON.stringify(dashboardFigures(state, yearId, currency)),
    /** One country's lines, or every country's together when `country` is "", in `shown` money. */
    transactions(yearId, country, type, shown2 = "USD") {
      const every = country === "";
      const kind = kindFor(every ? homesOf(state)[0] : country, type);
      const year = state.years[yearId];
      const listed2 = (id2) => every ? linesTogether(state, id2, type, shown2) : txnListForKind(kind, state.years[id2]) || [];
      const rows3 = listed2(yearId);
      const money = moneyIn(every ? shown2 : currencyOf(country));
      const kinds = new Map(rows3.map((r) => [r.id, r]));
      const place = (r) => every ? ` ${flagOf(kinds.get(r.id)?.home)}` : "";
      const total2 = sum2(rows3);
      const target = every ? 0 : targetFor(year, country);
      const id = Number(yearId);
      const earlier = listed2(String(id - 1));
      const now = /* @__PURE__ */ new Date();
      const c = yearCompare(rows3, earlier, { year: id, thisYear: now.getFullYear(), thisMonth: now.getMonth() + 1 });
      const words2 = (x) => money(Math.round(x));
      return JSON.stringify({
        kind,
        dash: rows3.length || earlier.length ? {
          year: id,
          monthly: c.monthly,
          months: c.months,
          before: c.before,
          unfinished: c.unfinished,
          compare: compareWords(c, id, words2),
          loose: looseWords(c, id, words2),
          total: words2(c.total),
          totalBefore: c.totalBefore ? words2(c.totalBefore) : "",
          gap: c.gap,
          change: `${c.gap > 0 ? "+" : ""}${words2(c.gap)}`,
          parts: c.parts.map((p) => ({ name: p.name, now: p.now, before: p.before, nowText: words2(p.now), beforeText: words2(p.before) }))
        } : null,
        // A home that chooses its investments: they are added or picked here, and changed like any typed line.
        chosen: type === "invest" && !every && canPickInvest(state, country, yearId),
        // The kinds that can be added by hand: null is every one of them.
        pickKinds: type === "invest" && !every && !investChosen(state, country) ? investPicks(state, country, yearId) : null,
        // What people chose to show of their investments' worth, this year only. Never in a total.
        worth: type === "invest" && !every && Number(yearId) === (/* @__PURE__ */ new Date()).getFullYear() ? sharedWorth(state, country, yearId) : [],
        target: type === "invest" && !every ? { amount: target, month: money(target), year: money(target * 12) } : null,
        total: money(total2),
        otherTotal: every ? besideTogether(year, total2, shown2) : besideOf(country, year, total2),
        categories: categoriesForKind(kind, state.customCategories).map((c2) => ({
          id: c2.id,
          label: c2.label,
          icon: c2.icon || "",
          symbol: lineSymbol(null, c2.id),
          color: c2.color || "#7A868C"
        })),
        rows: rows3.map((r) => {
          const meta = categoryMeta(r.kind || kind, r.category, "other", state.customCategories);
          return {
            ...every ? { kind: r.kind, country: r.home, flag: flagOf(r.home), ownAmount: r.ownAmount, from: fromWhere(r, currencyOf(r.home) === shown2 && r.ownAmount === r.amount ? "" : `${moneyIn(currencyOf(r.home))(r.ownAmount)}${type === "fixed" && r.home !== "US" ? " a month" : ""}`) } : {},
            id: r.id,
            label: r.label || "",
            amount: Number(r.amount) || 0,
            value: money(Number(r.amount) || 0),
            category: r.category || "",
            shownAs: meta.id,
            categoryLabel: meta.label,
            icon: meta.icon || "",
            color: meta.color || "",
            fromDaily: fromDaily(r),
            // Drawn like Daily on the iPhone too: Daily's icon, the name without the month, a section a month.
            symbol: lineSymbol(r, meta.id),
            title: lineTitle(r),
            period: linePeriod(r),
            periodName: linePeriod(r).length === 7 ? periodName(linePeriod(r)) : linePeriod(r) ? `Whole of ${linePeriod(r)}` : "",
            date: txnLineDate(r) ? formatTxnDate(txnLineDate(r)) : ""
          };
        }),
        // By category, as in Daily's breakdown: groups, their categories, and each category's months.
        groups: categorySections(rows3, (r) => {
          const meta = categoryMeta(r.kind || kind, r.category, "other", state.customCategories);
          return { name: meta.label, color: meta.color || "" };
        }).map((g, gi) => ({
          id: `g${gi}`,
          name: g.name,
          tint: g.tint,
          total: money(g.total),
          share: g.share,
          cats: g.cats.map((c2, ci) => ({ id: `g${gi}c${ci}`, name: c2.name, symbol: c2.symbol, total: money(c2.total), rows: c2.rows.map((r) => ({ id: r.id, name: `${r.name}${place(r)}`, value: money(r.amount) })), typed: c2.typed.map((r) => ({ id: r.id, name: `Added in Family${place(r)}`, value: money(r.amount) })) }))
        }))
      });
    },
    /** Transfers in your Daily that may be investments, to tick. */
    investOffer(yearId, country, bookJson, today2) {
      const kind = kindFor(country, "invest");
      const money = moneyIn(currencyOf(country));
      const offer = investCandidates(JSON.parse(bookJson), country, String(yearId), today2, txnListForKind(kind, state.years[yearId]) || [], pickedWallets(state, JSON.parse(bookJson), country, yearId));
      return JSON.stringify(offer.map((c) => ({ ...c, value: money(c.amount), dateName: formatTxnDate(c.date) })));
    },
    /** Picked lines whose transfer changed or went in Daily since, by id. */
    investNotes(yearId, country, bookJson) {
      const book = JSON.parse(bookJson);
      const list = txnListForKind(kindFor(country, "invest"), state.years[yearId]) || [];
      return JSON.stringify(Object.fromEntries(list.filter((x) => x.source).map((x) => [x.id, pickedNote(x, book) || "Picked from Daily"])));
    },
    /** The total of only the entries on screen, when a search or category is chosen. */
    subtotal(yearId, country, amount3, shown2 = "USD") {
      if (country === "") return JSON.stringify({ total: moneyIn(shown2)(amount3), otherTotal: besideTogether(state.years[yearId], amount3, shown2) });
      return JSON.stringify({ total: moneyIn(currencyOf(country))(amount3), otherTotal: besideOf(country, state.years[yearId], amount3) });
    },
    zakat(yearId, currency) {
      const year = state.years[yearId];
      const { available, selected } = zakatYearsOf(state, yearId);
      const sheet = zakatSheetOf(state, yearId, currency);
      const money = moneyIn(sheet.displayCurrency);
      const own = (row2) => row2.carried || row2.manual && (year.zakatAssets || []).find((a) => a.id === row2.id) || {};
      return JSON.stringify({
        due: money(sheet.due),
        total: money(sheet.total),
        owesNothing: !(sheet.due > 0),
        own: money(sheet.own),
        debts: sheet.debtsUsd > 0 ? money(sheet.debts) : "",
        nisab: sheet.nisabUsd > 0 ? money(sheet.nisab) : "",
        belowNisab: sheet.belowNisab,
        hasLand: sheet.landDueUsd > 0,
        rules: sheet.rules || { nisab: "", standard: "hanafi", pricePerGram: 0, pricedOn: "", solar: false, longTerm: 100 },
        // Zakat already given this year, from lines in the Zakat category.
        paid: sheet.paidUsd > 0 ? money(sheet.paid) : "",
        left: money(sheet.left),
        over: !sheet.frozen?.settled && sheet.overUsd > 0 ? money(sheet.over) : "",
        currency: sheet.displayCurrency,
        currencies: zakatCurrencies(state, yearId),
        yearsNote: zakatYearsNote(state, yearId),
        savings: savingsMore(zakatSavingsSaid(state, yearId, sheet), sheet, year, money),
        // For somebody asked to say yes before anybody has: the notes do not exist yet, but these words do.
        privateNote: zakatNotes({ said: {}, sheet, usd: {}, money }).private,
        investBy: sheet.savings ? sheet.savings.by === "put" ? "invested" : "worth" : sheet.rules?.investBy || "invested",
        investNotes: zakatInvestNotes(state, sheet),
        twiceNote: zakatTwiceNote(sheet),
        rateNote: rateWords(state, yearId, "zakat"),
        canFreeze: canFreezeZakat(state, yearId),
        freeze: freezeAsk(state, yearId, currency, today().slice(0, 4)),
        frozen: frozenSaid(state, yearId, currency),
        copy: copyOffer(state, yearId),
        nisabGrams: sheet.nisabGrams,
        standards: Object.entries(NISAB_STANDARDS).map(([id, w]) => ({ id, label: `${w.name}: ${w.gold} g gold, ${w.silver} g silver`, gold: w.gold, silver: w.silver })),
        islamicMonths: ISLAMIC_MONTHS,
        next: (() => {
          const next = sheet.rules?.due ? nextZakatDue(sheet.rules.due, today()) : null;
          return next ? { on: next.on, islamic: islamicName(next.islamic), days: daysBetween(today(), next.on) } : null;
        })(),
        groups: ZAKAT_GROUPS,
        years: available.map((id) => ({ id, counted: selected.includes(id) })),
        karats: GOLD_KARATS.map((k) => ({ id: String(k.id), label: k.label })),
        assets: sheet.rows.map((row2) => {
          const saved = own(row2);
          return {
            id: row2.id || "",
            category: row2.category,
            label: row2.label,
            icon: row2.icon || "",
            color: row2.color || "",
            value: money(row2.amount),
            share: sheet.total > 0 ? row2.amount / sheet.total : 0,
            manual: row2.manual,
            metal: isMetalZakatCategory(row2.category),
            group: row2.group,
            rule: row2.rule,
            owed: row2.owed,
            rate100: Math.round(row2.rate * 100),
            counts: row2.counts,
            ownCounts: row2.ownCounts,
            counted: money(row2.counted),
            country: row2.country || "",
            currency: row2.currency,
            // What was typed, in the currency it was typed in.
            amount: row2.carried ? Number(row2.carried.amount) || 0 : row2.manual ? Number(sheet.frozen ? row2.typed : saved.amount) || 0 : row2.amountUsd,
            notes: String(saved.notes || ""),
            grams: Number(saved.grams) || 0,
            newGrams: Number(saved.newGrams) || 0,
            ownPrice: saved.ownPrice === true,
            // Gold or silver of an earlier year, which saving turns into this year's own.
            carried: Boolean(row2.carried),
            rate: Number(saved.liveRatePerGram) || 0,
            // No adjusted rate means the whole price, whatever the stored percentage says:
            // an empty one is read back as 0.
            percent: saved.adjustedRatePerGram == null ? 100 : saved.adjustPercent || (percentOfLiveRate(saved.liveRatePerGram, saved.adjustedRatePerGram) ?? 100),
            karat: String(saved.karat || "24"),
            fills: zakatFillsItself(row2.category),
            afterTax: AFTER_TAX.has(row2.category),
            taxPct: saved.taxPct ?? null,
            penaltyPct: saved.penaltyPct ?? null
          };
        })
      });
    },
    total: (yearId) => JSON.stringify(totalFigures(state, yearId)),
    /** The page "Currencies and rates" at one year, and the line in Family that opens it. */
    rates(yearId, owner) {
      const page = ratesPage(state, yearId, owner);
      return JSON.stringify({ ...page, line: ratesLine(state, yearId), words: rateWords(state, yearId), search: page.rates.length > SEARCH_RATES_OVER });
    },
    /** Ledger changes with what the server sent (sign-ins, security, sharing), as the role allows. */
    activity: (serverJson = "[]", role = "", me2 = "") => {
      let server = [];
      try {
        const parsed = JSON.parse(String(serverJson || "[]"));
        if (Array.isArray(parsed)) server = parsed;
      } catch {
        server = [];
      }
      return JSON.stringify(activityList({ audit: state.audit || [], server, role: String(role || ""), me: String(me2 || "") }).map((e) => ({ kind: e.kind, at: String(e.at), message: plainLists(e.message), by: e.ledger ? e.by : "", mine: e.mine })));
    },
    /** The categories someone added, which are the only ones that can be removed. */
    customCategories: () => JSON.stringify(
      OFFERED_BUCKETS.map((type) => ({
        type,
        rows: (state.customCategories?.[type] || []).map((c) => ({ id: c.id, label: c.label, icon: c.icon || "", symbol: lineSymbol({ label: c.label }, c.id), color: c.color || "#7A868C" }))
      }))
    ),
    /** Family's own categories that this Daily does not have. */
    oldCategories: (bookJson) => JSON.stringify(oldCategories(state, JSON.parse(bookJson))),
    /** Family's old fixed costs that this Daily could repeat instead. */
    oldFixed: (bookJson, today2) => JSON.stringify(oldFixed(state, JSON.parse(bookJson), today2)),
    /** Earlier years with entries of this kind, newest first. */
    earlier(yearId, kind) {
      const money = moneyIn(currencyOf(kindParts(kind).country));
      return JSON.stringify(
        priorYearsWithLines(state.years, yearId, kind, txnListForKind).reverse().map(({ id }) => {
          const list = txnListForKind(kind, state.years[id]);
          const fresh = new Set(filterNewTxnLines(list, txnListForKind(kind, state.years[yearId])).importable);
          return {
            id,
            rows: list.map((r) => ({
              id: String(r.id),
              label: r.label || "",
              value: money(Number(r.amount) || 0),
              here: !fresh.has(r)
            }))
          };
        })
      );
    },
    languages: () => JSON.stringify(listPublicVoiceLocales(VOICE_LOCALE_IDS).map(({ id, label }) => ({ id, label, icon: "" }))),
    csv: (yearId) => buildCsvExport(state, yearId),
    excel: (yearId) => JSON.stringify(buildExcelSheets(state, yearId).map(([name, rows3]) => ({ name, rows: rows3 }))),
    pdf: (options) => buildPdfHtml(state, JSON.parse(options)),
    /** All of Barakah in one workbook's pages: every year, the person's Daily, and the data page. */
    wholeExcel(bookJson) {
      const book = bookJson ? JSON.parse(bookJson) : null;
      const rows3 = book ? tableRows(book, book.entries, { wallets: book.wallets }) : [];
      return JSON.stringify(buildWholeSheets(state, { book, rows: rows3 }).map(([name, rows4]) => ({ name, rows: rows4 })));
    },
    /**
     * Reads an Excel file, given as base64. Answers what it holds: Barakah data (years, and Daily for a
     * whole file) with a plan of what would come in, or else its pages as CSV for the Daily import.
     */
    readExcel(base64) {
      try {
        const bytes = fromB64(base64);
        const pages = readWorkbook(bytes);
        const data = readData(pages);
        if (data) return JSON.stringify({ kind: data.kind, made: data.made, plan: importPlan(state, data), daily: data.daily });
        return JSON.stringify({ kind: "pages", pages: pages.map(([name, rows3]) => ({ name, csv: pageAsCsv(rows3) })) });
      } catch (error) {
        return JSON.stringify({ kind: "problem", problem: error?.readable ? error.message : "Barakah could not read this file." });
      }
    },
    /** A Daily book as the table its import reads, wallets first. */
    dailyTable(json) {
      const book = JSON.parse(json);
      return pageAsCsv(tableRows(book, book.entries, { wallets: book.wallets ?? [] }));
    },
    /**
     * Locks or opens an Excel file with a password, the way Excel does. The iPhone gives the cipher
     * (CryptoKit) as NativeCipher; the answer is read with lockResult once this call returns.
     */
    lockExcel(base64, password) {
      locking = null;
      void lockWorkbook(fromB64(base64), password, nativeCipher()).then((file) => locking = { ok: true, file: toB64(file) }).catch((error) => locking = { ok: false, problem: error?.readable ? error.message : "The file could not be locked." });
    },
    openExcel(base64, password) {
      locking = null;
      void openWorkbook(fromB64(base64), password, nativeCipher()).then((file) => locking = { ok: true, file: toB64(file) }).catch((error) => locking = { ok: false, problem: error?.readable ? error.message : "Barakah could not open this file." });
    },
    lockResult: () => JSON.stringify(locking || { ok: false, problem: "The file could not be locked." }),
    /** The ledger with the chosen years from a file readExcel read, and what changed. The loaded copy stays as it is. */
    bringYears(base64, json) {
      const bytes = fromB64(base64);
      const data = readData(readWorkbook(bytes));
      if (!data) throw new Error("This file has no Barakah data.");
      const { years, replace } = JSON.parse(json);
      const done2 = bringYears(state, data, { years, replace: Boolean(replace) });
      const { ownerPassHash: _hash, ...ledger } = done2.state;
      return JSON.stringify({ added: done2.added, replaced: done2.replaced, kept: done2.kept, ledger });
    },
    /** Gold is quoted as pure gold, so other karats are worth their share of it. */
    metal(category, pureRate, karat, grams, percent2) {
      const rate = zakatMetal(category) === "gold" ? rateForKarat(pureRate, karat) : pureRate;
      const adjusted = Number((rate * percent2 / 100).toFixed(4));
      return JSON.stringify({ rate, adjusted, amount: metalFinalAmount({ grams, liveRatePerGram: rate, adjustedRatePerGram: adjusted }) });
    },
    guess(label, kind) {
      let id = guessCategoryForKind(label, kind);
      if ((!id || id === "other") && kind.includes("fixed")) id = "fixed";
      const meta = categoryMeta(kind, id, "other", state.customCategories);
      return JSON.stringify({ id: meta.id, label: meta.label, icon: meta.icon || "" });
    },
    /** What sending Daily's totals would change, to confirm first. */
    dailyPlan: (json) => JSON.stringify(planDailySends(state, JSON.parse(json).asks)),
    /** Entries copied into Daily before, so a send replaces them. */
    dailyCopied(json) {
      const { ids, country, year } = JSON.parse(json);
      return JSON.stringify(copiedBefore(state, ids, country, year));
    },
    /** The countries of the yearly pages, and the money their totals can be shown in. */
    homes: () => JSON.stringify({
      most: MOST_HOMES,
      homes: homesOf(state).map((id) => ({ id, name: homeName(id), inName: inHome(id), flag: flagOf(id), currency: currencyOf(id), zone: zoneOf(id), years: yearsWith(state, id) })),
      currencies: currenciesOf(state).map((id) => ({ id, name: MONEY.get(id).name, symbol: MONEY.get(id).symbol.trim() }))
    }),
    /** The assistant's short names for lists, in words. */
    plain: (text3) => plainLists(text3),
    /** Each finished year's own rates, for Daily's totals. */
    fixedRates: (thisYear) => JSON.stringify(fixedRates(state, Number(thisYear))),
    rate: (yearId, currency) => JSON.stringify({ rate: rateIn(state.years[yearId], currency) }),
    /** The years that "Keep Barakah up to date" wants someone to check first. */
    dailyWaiting: (json) => JSON.stringify([...new Set(waitingSends(state, JSON.parse(json).asks).map((x) => `${countryName(x.country)} ${x.period}`))]),
    /** Daily's PDF page, picture or spreadsheet pages, the same as the website's. */
    dailyReport(json) {
      const { kind, book, rates: now, months = {}, years = {}, country, today: today2, start, end, only: only2 = [], show = {} } = JSON.parse(json);
      const rates = Object.defineProperties({ ...now }, { months: { value: months, enumerable: false }, years: { value: years, enumerable: false } });
      const figures = reportFigures(book, rates, today2, { start, end }, country, { only: only2 });
      if (kind === "excel") return JSON.stringify(reportSheets(figures, show).map(([name, rows3]) => ({ name, rows: rows3 })));
      if (kind === "pdf") return reportPage(figures, show);
      return JSON.stringify(reportPicture(figures, { ...show, mode: kind }));
    },
    /** How to use the app: only what this person's role can do. `typed` narrows it down. */
    guides: (role, typed, homes) => JSON.stringify(findGuides(guidesFor("ios", role, Array.isArray(homes) ? homes : []), typed)),
    /** Roles, rules and limits, in the website's words. */
    goodToKnow: () => JSON.stringify({ roles: ROLE_IDS.map((id) => ({ id, ...ROLES[id], given: GIVEN_ROLES.includes(id), lines: roleChart(id) })), given: GIVEN_ROLES, limits: LIMIT_LINES, rules: RULE_LINES }),
    roleChangeNote: (from, to, name) => roleChangeNote(from, to, name),
    firstGuide: (page, canEdit) => firstGuide(page, canEdit),
    dailySpanName: (start, end) => spanName({ start, end }).replaceAll(",", ""),
    /** The same checks and edits as the website's assistant; changes the loaded copy only. */
    apply(intentJson) {
      applied = null;
      const intent = JSON.parse(intentJson);
      if (intent.action === "restore") {
        const backup = intent.payload.ledger;
        const years = backup?.years;
        if (!years || typeof years !== "object" || Array.isArray(years) || !Object.keys(years).length) {
          applied = { ok: false, message: "That file is not a Barakah backup." };
          return;
        }
        const { ownerPassHash: _local, ...ledger } = backup;
        const before = state;
        state = letFrozenGo(normalizeState(ledger), before);
        pushAudit(state, "Restored backup");
        applied = { ok: true, message: "Restored backup" };
        return;
      }
      if (intent.action === "invest_source") {
        const { country, chosen } = intent.payload;
        if (!homesOf(state).includes(country)) return void (applied = { ok: false, message: "That country is not one of yours." });
        setInvestSource(state, country, Boolean(chosen), { listFor, setListFor, fromDaily });
        const message = chosen ? `${homeName(country)} investments are now chosen in Family` : `${homeName(country)} investments come from Daily again`;
        pushAudit(state, message);
        applied = { ok: true, message };
        return;
      }
      if (intent.action === "invest_pick") {
        const { country, ids, book, today: today2 } = intent.payload;
        const year = state.years[intent.yearId];
        if (!year || !canPickInvest(state, country, intent.yearId)) return void (applied = { ok: false, message: "Investments here come from Daily." });
        const kind = kindFor(country, "invest");
        const list = txnListForKind(kind, year);
        const offer = investCandidates(book, country, String(intent.yearId), today2, list, pickedWallets(state, book, country, intent.yearId));
        const added = addPickedInvestments(list, offer, ids, { allowed: new Set(categoriesForKind(kind, state.customCategories).map((c) => c.id)), stamp: nowTimestamp() });
        if (!added) return void (applied = { ok: false, message: "Tick at least one." });
        const message = `Picked ${added === 1 ? "1 investment" : `${added} investments`} from Daily for ${homeName(country)} ${intent.yearId}`;
        pushAudit(state, message);
        applied = { ok: true, message };
        return;
      }
      if (intent.action === "invest_add") {
        const { country, label, amount: amount3, category, month, repeat, today: today2 } = intent.payload;
        const year = state.years[intent.yearId];
        const kind = kindFor(country, "invest");
        const allowed = new Set(categoriesForKind(kind, state.customCategories).map((c) => c.id));
        const name = String(label || "").trim().slice(0, 160);
        const money = Math.round(Number(amount3) * 100) / 100;
        if (!year || !canPickInvest(state, country, intent.yearId)) return void (applied = { ok: false, message: "Investments here come from Daily." });
        if (!name || !(money > 0) || money > 1e12) return void (applied = { ok: false, message: "Type a description and an amount above zero." });
        const stamp = nowTimestamp();
        const lines2 = investMonths(intent.yearId, today2, month, repeat).map((m, i) => ({
          id: `inv-${Date.now().toString(36)}${i.toString(36)}${Math.random().toString(36).slice(2, 8)}`,
          label: name,
          amount: money,
          category: allowed.has(category) ? category : "other",
          period: `${intent.yearId}-${String(m).padStart(2, "0")}`,
          createdAt: stamp,
          updatedAt: stamp
        }));
        txnListForKind(kind, year).push(...lines2);
        const message = `Added ${homeName(country)} investment: ${name}${lines2.length > 1 ? `, ${lines2.length} months` : ""}`;
        pushAudit(state, message);
        applied = { ok: true, message };
        return;
      }
      if (intent.action === "daily_send") {
        applied = applyDailySend(state, intent.payload);
        return;
      }
      if (intent.action === "homes") {
        const before = homesOf(state);
        const { homes, rates = {} } = intent.payload;
        state.homes = [...new Set(homes.filter(isHome))].slice(0, MOST_HOMES);
        const added = new Set(homesOf(state).filter((x) => !before.includes(x)).map(currencyOf).filter((x) => x !== "USD" && x !== "INR"));
        for (const [id, year] of Object.entries(state.years)) {
          if (!canFetchLiveFx(id) || year.fxFrozen) continue;
          for (const code2 of added) if (rates[code2] > 0 && !year.rates?.[code2]) year.rates = { ...year.rates, [code2]: rounded(rates[code2]) };
        }
        pushAudit(state, `Countries: ${homesOf(state).map(homeName).join(", ")}`);
        applied = { ok: true, message: "Countries changed" };
        return;
      }
      if (intent.action === "rates") {
        const year = state.years[intent.yearId];
        if (year.fxFrozen) return void (applied = { ok: false, message: "The exchange rates are fixed for this year." });
        const mine = new Set(currenciesOf(state));
        const given = Object.entries(intent.payload.rates).filter(([code2, rate]) => mine.has(code2) && code2 !== "USD" && code2 !== "INR" && Number.isFinite(rate) && rate > 0);
        year.rates = { ...year.rates, ...Object.fromEntries(given.map(([code2, rate]) => [code2, rounded(rate)])) };
        if (canFetchLiveFx(intent.yearId) && intent.payload.typed) year.fxFrozen = true;
        pushAudit(state, `Exchange rates ${intent.yearId}: ${given.map(([code2, rate]) => `${rounded(rate)} ${code2}`).join(", ")} for $1`);
        applied = { ok: true, message: "Exchange rates saved" };
        return;
      }
      if (/^zakat_(?:freeze|unfreeze|copy|rules|years|prices)$/.test(intent.action) && !state.years[intent.yearId]) return void (applied = { ok: false, message: "Year not found" });
      if (/^zakat_(?:copy|rules|years|prices)$/.test(intent.action) && state.years[intent.yearId].zakatFrozen) return void (applied = { ok: false, message: ZAKAT_FROZEN(intent.yearId) });
      if (intent.action === "zakat_freeze") {
        const problem2 = freezeZakat(state, intent.yearId, { settled: intent.payload?.settled === true, today: intent.payload?.today || today() });
        if (problem2) return void (applied = { ok: false, message: problem2 });
        pushAudit(state, `Froze Zakat for ${intent.yearId}${intent.payload?.settled === true ? ", counted as fully given" : ""}`);
        applied = { ok: true, message: `Zakat for ${intent.yearId} is frozen` };
        return;
      }
      if (intent.action === "zakat_unfreeze") {
        state.years[intent.yearId].zakatFrozen = null;
        pushAudit(state, `Unfroze Zakat for ${intent.yearId}`);
        applied = { ok: true, message: `Zakat for ${intent.yearId} can change again` };
        return;
      }
      if (intent.action === "zakat_copy") {
        applied = copyFromLastYear(state, intent.yearId, intent.payload);
        if (applied.ok) pushAudit(state, `Zakat ${intent.yearId}: ${applied.message.toLowerCase()}`);
        return;
      }
      if (intent.action === "zakat_prices") {
        applied = priceMetals(state, intent.yearId, intent.payload?.prices);
        return;
      }
      if (intent.action === "zakat_rules") {
        const { investBy, newMoney } = state.years[intent.yearId].zakatRules || {};
        state.years[intent.yearId].zakatRules = normalizeZakatRules({ ...investBy ? { investBy } : {}, ...newMoney ? { newMoney } : {}, ...intent.payload });
        applied = { ok: true, message: "Zakat rules changed" };
        return;
      }
      if (intent.action === "zakat_years") {
        const year = state.years[intent.yearId];
        const { available } = zakatYearsOf(state, intent.yearId);
        year.zakatPriorYearIds = zakatYearsToSave(intent.yearId, intent.payload.ids, available);
        applied = { ok: true, message: "Zakat years changed" };
        return;
      }
      if (/^zakat_asset_(?:add|edit|delete)$/.test(intent.action) && isMetalZakatCategory(intent.payload?.category) && !state.years[intent.yearId]?.zakatFrozen) {
        settleCarried(state, intent.yearId, intent.payload.category);
        if (intent.action === "zakat_asset_delete" && dropMetal(state, intent.yearId, intent.payload.id)) {
          pushAudit(state, `Deleted zakat asset: ${intent.payload.category}`);
          return void (applied = { ok: true, message: "Deleted" });
        }
      }
      applyWriteIntent(state, intent).then(
        (res) => {
          if (res.ok) state = res.ledger;
          if (res.ok && intent.action === "zakat_asset_add") {
            for (const row2 of state.years[intent.yearId]?.zakatAssets ?? []) if (row2.category === "investments") row2.apart = true;
          }
          applied = { ok: res.ok, message: res.ok ? res.summary : res.error };
        },
        () => applied = { ok: false, message: "That change could not be made." }
      );
    },
    /** Read after `apply` returns: the engine finishes pending work in between. */
    applyResult: () => JSON.stringify(applied || { ok: false, message: "That change could not be made." })
  };
})();
