/// Scripts added to the website's pages inside the app.
enum WebScripts {
    /// Follows the phone's light or dark mode, and tells the app about sign-ins.
    static let app = """
    (function () {
      // The website then opens on sign-in instead of its front page.
      try { Object.defineProperty(navigator, "standalone", { value: true }); } catch (e) {}
      var root = document.documentElement;
      var dark = matchMedia("(prefers-color-scheme: dark)");
      function theme() {
        var name = dark.matches ? "dark" : "light";
        try { localStorage.setItem("family-ledger-theme", name); } catch (e) {}
        root.setAttribute("data-theme", name);
        root.classList.toggle("dark", name === "dark");
        root.classList.toggle("light", name === "light");
        dispatchEvent(new CustomEvent("fl-theme", { detail: { theme: name } }));
      }
      theme();
      dark.addEventListener("change", theme);

      var sheet = new CSSStyleSheet();
      sheet.replaceSync(
        ".theme-toggle, .lp-back, [data-pwa-card], [data-push-card] { display: none !important; }" +
        ".lp-nav, .lp-foot, .lp-aurora, .lp-grid, .lp-glow, .lp-auth-orb, .lp-auth-scan { display: none !important; }" +
        "html, body, #app, .lp { background: transparent !important; }" +
        "body::before, body::after, .lp-auth-card::before, .lp-auth-card::after { display: none !important; }" +
        ".lp, .lp input, .lp button { font-family: -apple-system, sans-serif !important; letter-spacing: 0 !important; }" +
        ".lp .lp-h2 { font-family: ui-serif, serif !important; font-size: 34px !important; font-weight: 500 !important; }" +
        ".lp .lp-kicker, .lp-panel-title-row > :not(:first-child) { display: none !important; }" +
        ".lp .lp-auth-shell { padding: 8px 8px 40px !important; animation: none !important; }" +
        ".lp .lp-auth-card, .lp .lp-form { background: none !important; border: 0 !important; box-shadow: none !important; }" +
        ".lp .lp-auth-card { width: 100% !important; max-width: 480px !important; padding: 12px 16px !important; }" +
        ".lp .lp-form { padding: 12px 0 0 !important; }" +
        ".lp .lp-field input { min-height: 54px !important; border-radius: 16px !important; font-size: 17px !important; padding: 0 16px !important; }" +
        ".lp .lp-form .lp-btn-primary { min-height: 56px !important; border-radius: 28px !important; font-size: 17px !important; background: var(--fl-brand) !important; color: var(--fl-on-brand) !important; box-shadow: none !important; }" +
        ".lp .lp-fine-actions button { border: 0 !important; background: none !important; box-shadow: none !important; min-height: 44px !important; }" +
        ":root { --fl-brand: #165B5E; --fl-on-brand: #fff; } html.dark { --fl-brand: #6BD3C5; --fl-on-brand: #06201F; }" +
        "html.fl-opening .toast { display: none !important; }" +
        // Any of these on a parent would move the check out of place.
        "html.fl-check body, html.fl-check body *:not([data-turnstile-slot], [data-turnstile-slot] *) { transform: none !important; filter: none !important; backdrop-filter: none !important; -webkit-backdrop-filter: none !important; animation: none !important; contain: none !important; will-change: auto !important; overflow: visible !important; clip-path: none !important; border-radius: 0 !important; position: static !important; }" +
        "html.fl-check body { visibility: hidden !important; overflow: hidden !important; }" +
        "html.fl-check [data-turnstile-slot='login'] { visibility: visible !important; position: fixed !important; inset: 0 !important; display: grid !important; place-items: center !important; }"
      );
      // The app already shows who is signed in.
      root.classList.add("fl-opening");
      addEventListener("load", function () { setTimeout(function () { root.classList.remove("fl-opening"); }, 4000); });
      document.adoptedStyleSheets = document.adoptedStyleSheets.concat(sheet);

      // Lets iOS offer to keep the owner's new authenticator in Passwords.
      function offer(made) { webkit.messageHandlers.familyLedgerSignIn.postMessage({ codes: String(made.otpauthUrl || "") }); }

      // The app has its own sign-in form, so when one of the website's other forms ends
      // at the website's, or a link turns out to be too old, the app's takes over.
      var other = false, told = false;
      new MutationObserver(function () {
        if (told || root.classList.contains("fl-check")) return;
        var form = document.querySelector("[data-lp-form]");
        if (!form) return;
        if (form.dataset.lpForm !== "login") { other = true; return; }
        var alert = document.querySelector(".lp-banner");
        var words = alert ? alert.textContent.trim() : "";
        if (!other && !words) return;
        told = true;
        webkit.messageHandlers.familyLedgerSignIn.postMessage({ form: words });
      }).observe(document, { childList: true, subtree: true });

      function changed() { setTimeout(function () { webkit.messageHandlers.familyLedgerChanged.postMessage({}); }, 300); }
      // Starting a household loads the page again at once, which would lose the message, so it is sent after that.
      try { if (sessionStorage.getItem("fl-started")) { sessionStorage.removeItem("fl-started"); addEventListener("load", changed); } } catch (e) {}

      var send = window.fetch;
      window.fetch = function (input, init) {
        var method = String((init && init.method) || (input && input.method) || "GET").toUpperCase();
        var path = String((input && input.url) || input);
        var setup = method === "POST" && /api\\/auth\\/mfa\\/setup$/.test(path);
        return send.apply(this, arguments).then(function (res) {
          if (setup && res.ok) res.clone().json().then(offer, function () {});
          if (method !== "GET" && res.ok && /api\\/(ledger|auth\\/|assistant\\/draft)/.test(path)) {
            // After the page has read the answer and the new cookie is stored.
            changed();
          }
          if (method === "POST" && res.ok && /api\\/start$/.test(path)) { try { sessionStorage.setItem("fl-started", "1"); } catch (e) {} }
          return res;
        });
      };
    })();
    """
}
