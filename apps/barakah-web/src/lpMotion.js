/**
 * Portfolio-inspired motion for Barakah (landing + in-app).
 * Orbital bloom, typewriter, counters, reveals, magnetic CTAs,
 * spotlight cards, CTA shine, sheet enter, back-to-top.
 */

let revealObserver = null;
const cleanups = [];

function prefersReducedMotion() {
  return window.matchMedia?.("(prefers-reduced-motion: reduce)")?.matches;
}

function rememberCleanup(fn) {
  if (typeof fn === "function") cleanups.push(fn);
}

function runCleanups() {
  while (cleanups.length) {
    try {
      cleanups.pop()();
    } catch {
      /* ignore */
    }
  }
  if (revealObserver) {
    revealObserver.disconnect();
    revealObserver = null;
  }
}

function observeReveals(root, selector) {
  const nodes = [...root.querySelectorAll(selector)];
  if (!nodes.length) return;

  if (prefersReducedMotion() || !("IntersectionObserver" in window)) {
    nodes.forEach((el) => el.classList.add("is-in"));
    return;
  }

  const io = new IntersectionObserver(
    (entries) => {
      for (const entry of entries) {
        if (!entry.isIntersecting) continue;
        entry.target.classList.add("is-in");
        io.unobserve(entry.target);
      }
    },
    { threshold: 0.01, rootMargin: "80px 0px 80px 0px" }
  );

  nodes.forEach((el, i) => {
    el.classList.add("motion-reveal");
    el.style.setProperty("--reveal-delay", `${Math.min(i * 55, 420)}ms`);
    io.observe(el);
  });

  const revealVisible = () => {
    const vh = window.innerHeight || document.documentElement.clientHeight || 0;
    nodes.forEach((el) => {
      if (el.classList.contains("is-in")) return;
      const r = el.getBoundingClientRect();
      if (r.bottom > -40 && r.top < vh + 40) {
        el.classList.add("is-in");
        io.unobserve(el);
      }
    });
  };
  requestAnimationFrame(revealVisible);
  const failsafe = window.setTimeout(revealVisible, 120);
  const failsafe2 = window.setTimeout(() => {
    nodes.forEach((el) => {
      if (!el.classList.contains("is-in")) el.classList.add("is-in");
    });
  }, 900);
  rememberCleanup(() => {
    window.clearTimeout(failsafe);
    window.clearTimeout(failsafe2);
    io.disconnect();
  });
}

function mountScrollReveals(root) {
  observeReveals(root, "[data-lp-reveal], [data-motion-reveal]");
}

function mountMagneticButtons(root) {
  if (prefersReducedMotion()) return;
  root
    .querySelectorAll(".lp-btn-primary, .lp-cta-nav, button.primary, .toolbar-primary .primary")
    .forEach((btn) => {
      const onMove = (e) => {
        const r = btn.getBoundingClientRect();
        const x = e.clientX - (r.left + r.width / 2);
        const y = e.clientY - (r.top + r.height / 2);
        btn.style.transform = `translate(${x * 0.08}px, ${y * 0.12}px)`;
      };
      const onLeave = () => {
        btn.style.transform = "";
      };
      btn.addEventListener("pointermove", onMove);
      btn.addEventListener("pointerleave", onLeave);
      rememberCleanup(() => {
        btn.removeEventListener("pointermove", onMove);
        btn.removeEventListener("pointerleave", onLeave);
        btn.style.transform = "";
      });
    });
}

/** Portfolio ShineSurface — idle light sweep on primary CTAs. */
function mountShineSurfaces(root) {
  if (prefersReducedMotion()) return;
  const targets = root.querySelectorAll(
    ".lp-btn-primary, button.primary, [data-shine], .toolbar-primary .primary"
  );
  targets.forEach((el) => {
    if (el.closest(".shine-wrap")) return;
    if (getComputedStyle(el).display === "none") return;
    const wrap = document.createElement("span");
    wrap.className = "shine-wrap";
    wrap.setAttribute("data-shine-host", "1");
    el.parentNode?.insertBefore(wrap, el);
    wrap.appendChild(el);
    const sweep = document.createElement("span");
    sweep.className = "shine-sweep";
    sweep.setAttribute("aria-hidden", "true");
    wrap.appendChild(sweep);
    rememberCleanup(() => {
      if (wrap.parentNode) {
        wrap.parentNode.insertBefore(el, wrap);
        wrap.remove();
      }
    });
  });
}

/** Portfolio SpotlightCard — soft radial glow that follows the pointer. */
function mountSpotlightCards(root) {
  if (prefersReducedMotion()) return;
  const cards = root.querySelectorAll(
    ".stat, .panel-card, .lp-feature, .glance-item, .txn-panel, .export-chip, .share-card-panel"
  );
  cards.forEach((card) => {
    if (card.dataset.spotlightBound === "1") return;
    card.dataset.spotlightBound = "1";
    card.classList.add("spotlight-card");
    let glow = card.querySelector(":scope > .spotlight-glow");
    if (!glow) {
      glow = document.createElement("span");
      glow.className = "spotlight-glow";
      glow.setAttribute("aria-hidden", "true");
      card.prepend(glow);
    }
    const onMove = (e) => {
      const r = card.getBoundingClientRect();
      const x = e.clientX - r.left;
      const y = e.clientY - r.top;
      glow.style.setProperty("--spot-x", `${x}px`);
      glow.style.setProperty("--spot-y", `${y}px`);
      glow.style.opacity = "1";
    };
    const onLeave = () => {
      glow.style.opacity = "0";
    };
    card.addEventListener("pointermove", onMove);
    card.addEventListener("pointerleave", onLeave);
    rememberCleanup(() => {
      card.removeEventListener("pointermove", onMove);
      card.removeEventListener("pointerleave", onLeave);
      glow.remove();
      delete card.dataset.spotlightBound;
      card.classList.remove("spotlight-card");
    });
  });
}

function mountHeaderSpotlight(root) {
  if (prefersReducedMotion()) return;
  const chrome = root.querySelector?.(".chrome-sticky") || document.querySelector(".chrome-sticky");
  if (!chrome || chrome.dataset.headerSpot === "1") return;
  chrome.dataset.headerSpot = "1";
  const spot = document.createElement("span");
  spot.className = "header-spotlight";
  spot.setAttribute("aria-hidden", "true");
  chrome.prepend(spot);
  const onMove = (e) => {
    const r = chrome.getBoundingClientRect();
    spot.style.setProperty("--hx", `${e.clientX - r.left}px`);
    spot.style.setProperty("--hy", `${e.clientY - r.top}px`);
    spot.classList.add("is-on");
  };
  const onLeave = () => spot.classList.remove("is-on");
  chrome.addEventListener("pointermove", onMove);
  chrome.addEventListener("pointerleave", onLeave);
  rememberCleanup(() => {
    chrome.removeEventListener("pointermove", onMove);
    chrome.removeEventListener("pointerleave", onLeave);
    spot.remove();
    delete chrome.dataset.headerSpot;
  });
}

function mountPageEnter(root) {
  const main = root.querySelector?.("main.main-anim") || root.querySelector?.(".lp-panel");
  if (!main) return;
  main.classList.remove("is-enter");
  void main.offsetWidth;
  main.classList.add("is-enter");
}

function mountAuthPanelMotion(root) {
  const panel = root.querySelector?.(".lp-panel");
  if (!panel) return;
  panel.classList.add("lp-panel-motion", "is-in");
  const card = panel.querySelector(".lp-auth-card") || panel;
  observeReveals(
    panel,
    ".lp-back, .lp-kicker, .lp-h2, .lp-section-lede, .lp-form, .lp-fine, .lp-fine-actions, .love-orbit-mini"
  );
  card.querySelectorAll(".lp-field").forEach((field, i) => {
    field.classList.add("motion-reveal", "lp-field-motion");
    field.style.setProperty("--reveal-delay", `${120 + i * 70}ms`);
    requestAnimationFrame(() => field.classList.add("is-in"));
  });
  // Focus glow — same language on every auth form.
  card.querySelectorAll(".lp-field input, .lp-field textarea").forEach((input) => {
    const field = input.closest(".lp-field");
    if (!field) return;
    const onFocus = () => field.classList.add("is-focused");
    const onBlur = () => field.classList.remove("is-focused");
    input.addEventListener("focus", onFocus);
    input.addEventListener("blur", onBlur);
    rememberCleanup(() => {
      input.removeEventListener("focus", onFocus);
      input.removeEventListener("blur", onBlur);
    });
  });
}

function mountAppSurfaceMotion(root) {
  const appRoot = root.querySelector?.(".chrome-sticky") ? root : document;
  const narrow = window.matchMedia?.("(max-width: 700px)")?.matches;
  const selectors = narrow
    ? [".banner", ".people-card"].join(", ")
    : [
        ".panel-card",
        ".card",
        ".txn-panel",
        ".banner",
        ".app-footer",
        ".footer-note",
        ".people-card",
      ].join(", ");
  observeReveals(appRoot, selectors);
}

function mountBackToTop(root) {
  const scope = root.querySelector?.("#app") ? root : document;
  let btn = document.querySelector("[data-back-top]");
  if (!btn) {
    btn = document.createElement("button");
    btn.type = "button";
    btn.className = "back-to-top";
    btn.dataset.backTop = "1";
    btn.setAttribute("aria-label", "Back to top");
    btn.innerHTML = `<span aria-hidden="true">↑</span>`;
    document.body.appendChild(btn);
  }
  const chrome = document.querySelector(".chrome-sticky");
  const onScroll = () => {
    const y = window.scrollY || document.documentElement.scrollTop || 0;
    btn.classList.toggle("is-visible", y > 420);
    // Collapse sticky chrome slightly on scroll so more ledger fits on phones.
    chrome?.classList.toggle("is-compact", y > 28);
  };
  const onClick = () => {
    window.scrollTo({ top: 0, behavior: prefersReducedMotion() ? "auto" : "smooth" });
  };
  onScroll();
  window.addEventListener("scroll", onScroll, { passive: true });
  btn.addEventListener("click", onClick);
  rememberCleanup(() => {
    window.removeEventListener("scroll", onScroll);
    btn.removeEventListener("click", onClick);
    btn.remove();
    chrome?.classList.remove("is-compact");
  });
  void scope;
}

function mountLandingNavToggle(root) {
  const lp = root.querySelector?.(".lp") || document.querySelector(".lp");
  if (!lp) return;
  const nav = lp.querySelector(".lp-nav");
  const actions = lp.querySelector(".lp-nav-actions");
  if (!nav || !actions) return;
  let toggle = nav.querySelector("[data-lp-nav-toggle]");
  if (!toggle) {
    toggle = document.createElement("button");
    toggle.type = "button";
    toggle.className = "lp-nav-toggle";
    toggle.dataset.lpNavToggle = "1";
    toggle.setAttribute("aria-expanded", "false");
    toggle.setAttribute("aria-label", "Open menu");
    toggle.innerHTML = `<span></span><span></span><span></span>`;
    nav.insertBefore(toggle, actions);
  }
  const sync = () => {
    const open = nav.classList.contains("is-nav-open");
    toggle.setAttribute("aria-expanded", open ? "true" : "false");
    toggle.setAttribute("aria-label", open ? "Close menu" : "Open menu");
  };
  const onToggle = () => {
    nav.classList.toggle("is-nav-open");
    sync();
  };
  const onAction = (e) => {
    if (e.target.closest("[data-lp]") || e.target.closest(".theme-toggle")) {
      nav.classList.remove("is-nav-open");
      sync();
    }
  };
  toggle.addEventListener("click", onToggle);
  actions.addEventListener("click", onAction);
  rememberCleanup(() => {
    toggle.removeEventListener("click", onToggle);
    actions.removeEventListener("click", onAction);
    nav.classList.remove("is-nav-open");
    toggle.remove();
  });
}

/** Call after a share/export sheet is appended. */
export function enhanceSheetMotion(sheet) {
  if (!sheet) return;
  sheet.classList.add("sheet-enter");
  const panel = sheet.querySelector(".share-card-panel, .share-card");
  if (panel) {
    panel.classList.add("sheet-panel-enter");
    if (!prefersReducedMotion()) {
      mountSpotlightCards(panel);
      mountShineSurfaces(panel);
      mountMagneticButtons(panel);
    }
  }
}

/** Call after landing HTML is mounted into #app. */
export function enhanceLandingMotion(root = document) {
  runCleanups();
  const lp = root.querySelector?.(".lp") || document.querySelector(".lp");
  if (!lp) return;
  mountScrollReveals(lp);
  mountAuthPanelMotion(lp);
  mountMagneticButtons(lp);
  mountShineSurfaces(lp);
  mountSpotlightCards(lp);
  mountLandingNavToggle(lp);
  mountPageEnter(lp);
}

/** Call after the signed-in app shell is rendered. */
export function enhanceAppMotion(root = document) {
  runCleanups();
  const scope = root.querySelector?.("#app") ? root.querySelector("#app") || root : root;
  mountPageEnter(scope);
  mountAppSurfaceMotion(scope);
  mountScrollReveals(scope);
  mountMagneticButtons(scope);
  mountShineSurfaces(scope);
  mountSpotlightCards(scope);
  mountHeaderSpotlight(scope);
  mountBackToTop(scope);
}
