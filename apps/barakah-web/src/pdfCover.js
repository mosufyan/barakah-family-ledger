import { brandTile } from "./brand.js";
import { MONEY } from "./countries.js";
/** PDF cover — same circular-ring + beating heart as the landing hero. */

const DEFAULT_PAL = { brand: "#0d3f42", accent: "#2a9d8f", warm: "#b8893d" };

function hexRgb(hex) {
  const raw = String(hex || "").replace("#", "").trim();
  const full =
    raw.length === 3
      ? raw
          .split("")
          .map((c) => c + c)
          .join("")
      : raw;
  const n = Number.parseInt(full, 16);
  if (!Number.isFinite(n) || full.length !== 6) return [42, 157, 143];
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
}

function rgba(hex, alpha) {
  const [r, g, b] = hexRgb(hex);
  return `rgba(${r},${g},${b},${alpha})`;
}

export function coverOrbitHtml() {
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

/**
 * @param {"light"|"dark"} [theme]
 * @param {{ brand: string, accent: string, warm: string }} [pal]
 */
export function coverStyles(theme = "light", pal = DEFAULT_PAL) {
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

export function renderCoverHtml({
  title,
  unit,
  yearsLabel,
  when,
  brand,
  chipsHtml,
  places = ["India", "USA"],
  tag = "From two shores to one niyyah — every rupee and dollar kept clear, shared, and safe for our family.",
}) {
  const mark = MONEY.get(unit)?.symbol.trim() || "$";
  return `
  <section class="cover">
    <div class="cover-top">
      <div class="mark">${mark}</div>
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
