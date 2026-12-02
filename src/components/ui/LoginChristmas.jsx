import { useEffect, useState } from "react";
import "./LoginChristmas.css";
import sleighArt from "./christmas-assets/sleigh.webp";
import runningSleighArt from "./christmas-assets/sleigh-running.webp";
import photoOneSleighArt from "./christmas-assets/sleigh-photo-1.webp";
import photoOneRunningArt from "./christmas-assets/sleigh-photo-1-running.webp";
import photoTwoSleighArt from "./christmas-assets/sleigh-photo-2.webp";
import photoTwoRunningArt from "./christmas-assets/sleigh-photo-2-running.webp";
import photoThreeSleighArt from "./christmas-assets/sleigh-photo-3.webp";
import photoThreeRunningArt from "./christmas-assets/sleigh-photo-3-running.webp";
import mrsClausSleighArt from "./christmas-assets/sleigh-mrs-claus.webp";
import mrsClausRunningArt from "./christmas-assets/sleigh-mrs-claus-running.webp";
import beachSantaStill from "./christmas-assets/sleigh-photo-4.webp";
import beachSantaRunning from "./christmas-assets/sleigh-photo-4-running.webp";
import beachMrsClausStill from "./christmas-assets/sleigh-mrs-claus-2.webp";
import beachMrsClausRunning from "./christmas-assets/sleigh-mrs-claus-2-running.webp";
import treeArt from "./christmas-assets/tree.webp";

const manilaMonth = new Intl.DateTimeFormat("en-US", { timeZone: "Asia/Manila", month: "numeric" });
export function isChristmasSeason(date = new Date()) {
  return manilaMonth.format(date) === "12";
}

const snow = Array.from({ length: 48 }, (_, i) => {
  const fraction = (n) => ((i * n + 19) % 97) / 97;
  const duration = 9 + fraction(37) * 12;
  return {
    left: `${((i + 0.2 + fraction(17) * 0.6) / 48 * 100).toFixed(2)}%`,
    "--flake-size": `${10 + fraction(53) * 15}px`,
    "--fall-duration": `${duration}s`,
    "--fall-delay": `${-fraction(61) * duration}s`,
    "--flake-opacity": 0.28 + fraction(29) * 0.47,
    "--drift": `${(fraction(43) - 0.5) * 40}px`,
  };
});

const santaVariants = [
  { still: sleighArt, running: runningSleighArt },
  { still: photoOneSleighArt, running: photoOneRunningArt },
  { still: photoTwoSleighArt, running: photoTwoRunningArt },
  { still: photoThreeSleighArt, running: photoThreeRunningArt },
  { still: mrsClausSleighArt, running: mrsClausRunningArt },
  { still: beachSantaStill, running: beachSantaRunning },
  { still: beachMrsClausStill, running: beachMrsClausRunning },
];
const santaSelectionKey = "sibs-hris-christmas-santa-variant-v1";

export function selectSantaVariant(previous, random = Math.random()) {
  const available = santaVariants.map((_, index) => index).filter(index => index !== previous);
  return available[Math.floor(random * available.length)];
}

function initialSantaVariant() {
  let previous = -1;
  try {
    const stored = window.sessionStorage.getItem(santaSelectionKey);
    if (stored !== null && /^\d+$/.test(stored)) {
      const index = Number(stored);
      if (Number.isSafeInteger(index) && index < santaVariants.length) previous = index;
    }
  } catch { /* Storage may be disabled. Random selection still works. */ }
  return selectSantaVariant(previous);
}

function SantaAndReindeer({ variant }) {
  const artwork = santaVariants[variant];
  return (
    <div className="login-christmas__santa-scene">
      <picture className="login-christmas__sleigh">
        <source media="(prefers-reduced-motion: no-preference)" type="image/webp" srcSet={artwork.running} />
        <img src={artwork.still} alt="" draggable={false} />
      </picture>
    </div>
  );
}

const sparkles = [[50,5],[43,23],[60,30],[36,40],[64,48],[44,53],[28,62],[72,66],[52,72],[23,77],[79,78]];
function ChristmasTree() {
  return (
    <div className="login-christmas__tree">
      <img src={treeArt} alt="" draggable={false} />
      {sparkles.map(([x, y], i) => (
        <span key={i} className={`login-christmas__sparkle${i === 0 ? " login-christmas__sparkle--star" : ""}`} style={{ left: `${x}%`, top: `${y}%`, "--twinkle-delay": `${-i * .37}s` }} />
      ))}
    </div>
  );
}

export default function LoginChristmas() {
  const [enabled, setEnabled] = useState(isChristmasSeason);
  const [variant] = useState(initialSantaVariant);
  useEffect(() => {
    if (!enabled) return;
    try { window.sessionStorage.setItem(santaSelectionKey, String(variant)); }
    catch { /* Storage is optional. */ }
  }, [enabled, variant]);
  useEffect(() => {
    const refresh = () => setEnabled(isChristmasSeason());
    refresh();
    const timer = window.setInterval(refresh, 30_000);
    window.addEventListener("focus", refresh);
    document.addEventListener("visibilitychange", refresh);
    return () => {
      window.clearInterval(timer);
      window.removeEventListener("focus", refresh);
      document.removeEventListener("visibilitychange", refresh);
    };
  }, []);
  if (!enabled) return null;
  return (
    <div className="login-christmas" aria-hidden="true">
      <div className="login-christmas__snow">
        {snow.map((style, i) => <span key={i} className="login-christmas__flake" style={style}>
          <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" focusable="false"><path d="M12 2v20M3.34 7l17.32 10M3.34 17 20.66 7M8.5 4.5 12 8l3.5-3.5M8.5 19.5 12 16l3.5 3.5M3.8 11.2l4.8-1.3-1.3-4.8M20.2 12.8l-4.8 1.3 1.3 4.8M3.8 12.8l4.8 1.3-1.3 4.8M20.2 11.2l-4.8-1.3 1.3-4.8"/></svg>
        </span>)}
      </div>
      <SantaAndReindeer variant={variant} />
      <ChristmasTree />
    </div>
  );
}
