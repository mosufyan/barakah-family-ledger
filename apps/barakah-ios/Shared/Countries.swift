import Foundation

/// A country someone keeps money in. The website has the same two lists in countries.js: change both together.
struct Land: Identifiable, Hashable {
    let code: String, name: String
    let money: Money
    /// "USA" for the United States, otherwise the name.
    let short: String
    var id: String { code }
    var flag: String { String(String.UnicodeScalarView(code.unicodeScalars.compactMap { UnicodeScalar(0x1F1A5 + $0.value) })) }
    var flagged: String { "\(flag) \(short)" }

    static let all: [Land] = lines.split(separator: "\n").map { line in
        let parts = line.split(separator: "|").map(String.init)
        return Land(code: parts[0], name: parts[1], money: Money(rawValue: parts[2]) ?? .usd, short: parts.count > 3 ? parts[3] : parts[1])
    }
    private static let byCode = Dictionary(uniqueKeysWithValues: all.map { ($0.code, $0) })
    static func of(_ code: String) -> Land { byCode[code] ?? Land(code: code, name: code, money: .usd, short: code) }
    static func known(_ code: String) -> Bool { byCode[code] != nil }

    /// code|name|currency, then a short name where one is used
    private static let lines = """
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
ZW|Zimbabwe|ZWG
"""
}

/// A currency, by its three letters. One this app does not know yet still opens and is kept as it is.
struct Money: RawRepresentable, Codable, Hashable, Identifiable {
    let rawValue: String
    init?(rawValue: String) {
        guard rawValue.count == 3, rawValue.allSatisfy({ $0.isASCII && $0.isUppercase }) else { return nil }
        self.rawValue = rawValue
    }
    static let usd = Money(rawValue: "USD")!, inr = Money(rawValue: "INR")!
    var id: Self { self }

    private struct Facts { let name: String, symbol: String, digits: Int, about: Double, home: String }
    private static let facts: [String: Facts] = Dictionary(uniqueKeysWithValues: order.map { ($0.0, $0.1) })
    private static let order: [(String, Facts)] = lines.split(separator: "\n").map { line in
        let parts = line.split(separator: "|").map(String.init)
        return (parts[0], Facts(name: parts[1], symbol: parts[2].replacingOccurrences(of: "_", with: "\u{00A0}"), digits: Int(parts[3]) ?? 2, about: Double(parts[4]) ?? 1, home: parts[5]))
    }
    static let allCases = order.compactMap { Money(rawValue: $0.0) }

    var known: Bool { Self.facts[rawValue] != nil }
    var symbol: String { Self.facts[rawValue]?.symbol ?? "\(rawValue)\u{00A0}" }
    var name: String { Self.facts[rawValue]?.name ?? rawValue }
    /// Two for cents, none for yen, three for Kuwaiti dinars.
    var digits: Int { Self.facts[rawValue]?.digits ?? 2 }
    /// Roughly how much of it a dollar buys, until today's rate is known.
    var about: Double { Self.facts[rawValue]?.about ?? 1 }
    /// The country it belongs to first.
    var home: String { Self.facts[rawValue]?.home ?? "US" }

    /// To the smallest coin it has.
    func coins(_ amount: Double) -> Double { let one = pow(10, Double(digits)); return (amount * one).rounded() / one }

    /// Counted in lakh and crore.
    private var lakhs: Bool { ["INR", "PKR", "BDT", "NPR"].contains(rawValue) }
    private static func formatter(_ lakhs: Bool, _ decimals: Int) -> NumberFormatter {
        let formatter = NumberFormatter()
        formatter.locale = Locale(identifier: lakhs ? "en_IN" : "en_US")
        formatter.numberStyle = .decimal
        formatter.usesGroupingSeparator = true
        formatter.minimumFractionDigits = decimals
        formatter.maximumFractionDigits = decimals
        formatter.roundingMode = .halfUp
        return formatter
    }
    private static let formatters: [[NumberFormatter]] = [false, true].map { lakhs in (0...3).map { formatter(lakhs, $0) } }

    /// "$1,234.50", "-₹1,20,000"
    func text(_ amount: Double, decimals: Bool = true) -> String {
        let places = decimals ? min(3, digits) : 0
        let shown = places > 0 ? coins(amount) : amount.rounded()
        let number = Self.formatters[lakhs ? 1 : 0][places].string(from: NSNumber(value: abs(shown))) ?? "0"
        return (shown < 0 ? "-" : "") + symbol + number
    }

    /// "$2.7K", for a day in the calendar.
    func short(_ amount: Double) -> String {
        let size = abs(amount), sign = amount < 0 ? "-" : ""
        func cut(_ value: Double, _ unit: String) -> String {
            let text = String(format: value < 9.95 ? "%.1f" : "%.0f", Self.halfUp(value))
            return sign + symbol + (text.hasSuffix(".0") ? String(text.dropLast(2)) : text) + unit
        }
        if lakhs {
            if size >= 9_995_000 { return cut(size / 10_000_000, "Cr") }
            if size >= 99_950 { return cut(size / 100_000, "L") }
        } else if size >= 999_500 { return cut(size / 1_000_000, "M") }
        if size >= 999.5 { return cut(size / 1000, "K") }
        return sign + symbol + String(format: "%.0f", Self.halfUp(size))
    }

    /// An exact half goes up, as on the website. Left to itself, "%.0f" writes 496.5 as 496 and 497.5 as 498.
    private static func halfUp(_ value: Double) -> Double { (value * 4).rounded() == value * 4 ? value.nextUp : value }

    /// code|name|symbol, "_" for a space|decimals|about how much of it one US dollar buys|its home country
    private static let lines = """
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
ZWG|Zimbabwean Gold|ZWG_|2|26.35|ZW
"""
}

/// How much of each currency one US dollar buys.
struct Rates: Equatable {
    var all: [String: Double] = [:]
    init(_ all: [String: Double] = [:]) { self.all = all }
    init(rupees: Double) { all = ["INR": rupees > 0 ? rupees : 1] }

    subscript(_ money: Money) -> Double {
        if money == .usd { return 1 }
        if let rate = all[money.rawValue], rate > 0 { return rate }
        return money.about
    }
    func exchange(_ amount: Double, _ from: Money, _ to: Money) -> Double { from == to ? amount : amount / self[from] * self[to] }
    /// Each finished month's average, as "2025-03": ["INR": 86.1], so a past month's totals stay what they were.
    var months: [String: [String: Double]] = [:]
    /// The rates set in Family for a finished year, as 2025: ["INR": 88.7], so Daily adds that year up as Family does.
    var years: [Int: [String: Double]] = [:]
    /// The rates a total uses for a day: its year's own where Family has them, then its month's, then today's.
    func totals(year: Int, month: Int, today: (year: Int, month: Int)) -> Rates {
        var out = on(year: year, month: month, today: today)
        if let own = years[year] { out.all.merge(own.filter { $0.value.isFinite && $0.value > 0 }) { _, set in set } }
        return out
    }
    /// The rates for money that moved on a day: that month's own once the month has ended, otherwise these.
    func on(year: Int, month: Int, today: (year: Int, month: Int)) -> Rates {
        guard (year, month) < today, let own = months[String(format: "%04d-%02d", year, month)], !own.isEmpty else { return self }
        var out = self
        out.all.merge(own.filter { $0.value.isFinite && $0.value > 0 }) { _, month in month }
        return out
    }
}
