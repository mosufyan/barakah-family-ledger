#!/usr/bin/env python3
"""Validate the Barakah iOS project without Xcode."""

from pathlib import Path
import plistlib
import sys

ROOT = Path(__file__).resolve().parents[1]
errors = []


def need(path: Path) -> None:
    if not path.exists():
        errors.append(f"missing {path.relative_to(ROOT)}")


need(ROOT / "Barakah.xcodeproj/project.pbxproj")
need(ROOT / "Barakah.xcodeproj/xcshareddata/xcschemes/Barakah.xcscheme")
for name in (
    "Answer", "AnswerCharts", "AppLock", "Assistant", "AssistantView", "AssistantThread", "DashboardView", "BarakahApp", "Files", "GuidesView", "HomeClocks", "LedgerCore",
    "LedgerStore", "LedgerWeb", "Line", "LiveCall", "MoreView", "Notifications", "OwnerViews", "Passwords", "PeopleView", "PhotoEditor", "RoleViews",
    "RecoveryView", "Reminders", "RootView", "SavedSignIn", "SecureShare", "SecurityView", "Server", "SetupViews", "ShareLock", "ShareView", "SignInView", "SiriActions",
    "Theme", "TotalView", "TransactionsView", "WebScripts", "Workbook", "ZakatView", "Everything", "NativeCipher", "MermaidView",
    "AppOwnerRules", "GrantView", "ConsoleView", "ConsoleRules", "ConsolePages", "ConsoleStarts", "ConsoleHousehold", "ConsoleAssistantPages", "ConsoleSignIn", "Passkeys", "PasskeysView", "PasskeyWords", "SmartAnswerWords", "SmartAnswersView", "ConsoleAccess", "PageColours", "PageLook", "InvestCount", "InvestCountView",
):
    need(ROOT / f"Barakah/{name}.swift")
for name in (
    "DailyBook", "DailyBudgetView", "DailyColours", "DailyEntryForm", "DailyExport", "DailyImport", "DailyOverview", "DailySend", "DailyStore", "DailyTools", "DailyView", "DailyWallets", "DailyYear", "Day", "TransferRate",
):
    need(ROOT / f"Barakah/Daily/{name}.swift")
for name in ("AddEntryIntent", "AskIntent", "MoneyRing", "Sky", "Snapshot", "TalkActivity"):
    need(ROOT / f"Shared/{name}.swift")
need(ROOT / "Widgets/Widgets.swift")
need(ROOT / "Widgets/Info.plist")
need(ROOT / "Barakah/Info.plist")
need(ROOT / "Barakah/Resources/ledger-core.js")
need(ROOT / "Barakah/Resources/mermaid.min.js")
need(ROOT / "Shared/Shared.xcassets/BarakahHeart.imageset/logo@3x.png")
need(ROOT / "Barakah/Assets.xcassets/AppIcon.appiconset/AppIcon-1024.png")

info = plistlib.loads((ROOT / "Barakah/Info.plist").read_bytes())
for key in (
    "NSMicrophoneUsageDescription",
    "NSCameraUsageDescription",
    "NSPhotoLibraryUsageDescription",
    "NSFaceIDUsageDescription",
    "UILaunchScreen",
):
    if not info.get(key):
        errors.append(f"Info.plist missing {key}")

schemes = info.get("CFBundleURLTypes") or []
urls = [scheme for item in schemes for scheme in item.get("CFBundleURLSchemes") or []]
if "familyledger" not in urls:
    errors.append("Info.plist missing familyledger URL scheme")

if "NSAppTransportSecurity" in info:
    errors.append("Info.plist must not loosen the secure-connection rules")

project = (ROOT / "Barakah.xcodeproj/project.pbxproj").read_text()
for token in (
    'PRODUCT_BUNDLE_IDENTIFIER = "$(APP_ID)"',
    'PRODUCT_BUNDLE_IDENTIFIER = "$(APP_ID).widgets"',
    "PBXFileSystemSynchronizedRootGroup",
    "IPHONEOS_DEPLOYMENT_TARGET = 17.0",
):
    if token not in project:
        errors.append(f"project.pbxproj missing {token}")
if "APP_ID = com.mohammedsufyan.familyledger" not in (ROOT / "Config.xcconfig").read_text():
    errors.append("Config.xcconfig missing the app's id")

# Associated domains and Apple push need a paid account, so neither may creep in. The one exception is
# passkeys: their own file, for this site only, chosen by one setting that is off for a real iPhone.
DOMAINS = "com.apple.developer.associated-domains"
GROUP, PROTECTION = "com.apple.security.application-groups", "com.apple.developer.default-data-protection"
for name, allowed in (("Barakah", {GROUP}), ("BarakahPasskeys", {GROUP, DOMAINS}), ("Widgets", {GROUP, PROTECTION})):
    rights = plistlib.loads((ROOT / f"{name}.entitlements").read_bytes())
    if set(rights) != allowed:
        errors.append(f"{name}.entitlements should hold only {', '.join(sorted(allowed))}")
    if name == "Widgets" and rights.get(PROTECTION) != "NSFileProtectionComplete":
        errors.append("Widgets.entitlements must hide the widgets while the phone is locked")
plain, passkeys = (plistlib.loads((ROOT / f"{name}.entitlements").read_bytes()) for name in ("Barakah", "BarakahPasskeys"))
if passkeys.get(DOMAINS) != ["webcredentials:$(PASSKEY_DOMAIN)"] or passkeys.get(GROUP) != plain.get(GROUP):
    errors.append("BarakahPasskeys.entitlements should be Barakah.entitlements with only webcredentials:$(PASSKEY_DOMAIN) added")
settings = dict(line.split(" = ", 1) for line in (ROOT / "Config.xcconfig").read_text().splitlines() if " = " in line and not line.startswith("//"))
for key, value in {
    "PASSKEYS_ON_IPHONE": "NO", "PASSKEY_DOMAIN": "barakah.mohammedsufyan.com", "PASSKEYS": "$(PASSKEYS_ON_IPHONE)",
    "APP_RIGHTS_NO": "Barakah.entitlements", "APP_RIGHTS_YES": "BarakahPasskeys.entitlements", "APP_RIGHTS": "$(APP_RIGHTS_$(PASSKEYS))",
}.items():
    if settings.get(key) != value:
        errors.append(f"Config.xcconfig should set {key} = {value}")
if project.count('CODE_SIGN_ENTITLEMENTS = "$(APP_RIGHTS)";') != 2:
    errors.append("project.pbxproj should take the app's rights from APP_RIGHTS")
if info.get("Passkeys") != "$(PASSKEYS)":
    errors.append("Info.plist should say whether this copy may ask for passkeys itself")

sources = {path.name: path.read_text() for path in (ROOT / "Barakah").glob("*.swift")}
for name, token in (
    ("Server.swift", "https://barakah.mohammedsufyan.com/"),
    ("Server.swift", "willPerformHTTPRedirection"),
    ("LedgerWeb.swift", "from.host == Server.base.host, from.protocol == Server.base.scheme, from.port == (Server.base.port ?? 0)"),
    ("SignInView.swift", ".textContentType(.username)"),
    ("SignInView.swift", ".textContentType(.password)"),
    ("SignInView.swift", "turnstileToken"),
    ("Files.swift", "completeFileProtection"),
    ("AppLock.swift", "deviceOwnerAuthentication"),
    ("Passkeys.swift", "userVerificationPreference = .required"),
    ("Passkeys.swift", "prefersEphemeralWebBrowserSession = true"),
    ("AppLock.swift", "Passkeys.leftApp()"),
    ("ConsoleView.swift", "The console signs you out when you leave it."),
    ("ConsoleView.swift", ".localOnly: true"),
    ("SiriActions.swift", "SiriAccess.ledger()"),
    ("SiriActions.swift", "requiresLocalDeviceAuthentication"),
    ("SiriActions.swift", "requestConfirmation"),
):
    if token not in sources.get(name, ""):
        errors.append(f"{name} missing {token}")

icon = (ROOT / "Barakah/Assets.xcassets/AppIcon.appiconset/AppIcon-1024.png").read_bytes()
if icon[:8] != b"\x89PNG\r\n\x1a\n":
    errors.append("App icon is not a PNG")

if errors:
    print("\n".join(errors))
    sys.exit(1)
print("Barakah iOS project looks complete.")
