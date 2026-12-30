(function () {
  try {
    let t = localStorage.getItem("family-ledger-theme");
    if (t !== "dark" && t !== "light") t = window.matchMedia && window.matchMedia("(prefers-color-scheme: dark)").matches ? "dark" : "light";
    document.documentElement.setAttribute("data-theme", t);
    document.documentElement.classList.add(t);
    const meta = document.querySelector('meta[name="theme-color"]');
    if (meta) meta.setAttribute("content", t === "dark" ? "#071618" : "#0C3D42");
  } catch (_e) {
    // ignore storage / DOM errors during boot
  }
})();
