import { useEffect, useId, useState } from "react";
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
import reindeerArt from "./christmas-assets/reindeer.webp";

import elfFace0 from "./christmas-assets/elf-riders/face-0.webp";
import elfFace1 from "./christmas-assets/elf-riders/face-1.webp";
import elfFace2 from "./christmas-assets/elf-riders/face-2.webp";
import elfFace3 from "./christmas-assets/elf-riders/face-3.webp";
import elfFace4 from "./christmas-assets/elf-riders/face-4.webp";
import elfFace5 from "./christmas-assets/elf-riders/face-5.webp";
import elfFace6 from "./christmas-assets/elf-riders/face-6.webp";

const manilaMonth = new Intl.DateTimeFormat("en-US", { timeZone: "Asia/Manila", month: "numeric" });
export function isChristmasSeason(date = new Date()) {
  return manilaMonth.format(date) === "12";
}

const snow = Array.from({ length: 48 }, (_, i) => {
  const fraction = (n) => ((i * n + 19) % 97) / 97;
  const duration = 9 + fraction(37) * 12;
  return {
    left: `${(((i + 0.2 + fraction(17) * 0.6) / 48) * 100).toFixed(2)}%`,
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

const elfFacePool = [elfFace0, elfFace1, elfFace2, elfFace3, elfFace4, elfFace5, elfFace6];

// Each portrait is fitted using its own source-pixel neck and forehead landmarks.
// All seven neck anchors meet the same collar at (54, 66); the source aspect
// ratios are preserved. Hat paths follow each portrait’s forehead angle.
const elfHeadLayouts = [
  {
    "x": 19.6,
    "y": 10.96,
    "width": 52.89,
    "height": 59.34,
    "crown": "M22.18 32.17 Q16.18 9.86 46.48 6.86 Q65.77 4.86 73.77 10.86 L86.77 9.86 Q81.77 17.86 70.77 23.86 Q46.48 26.52 22.18 32.17Z",
    "brim": "M22.18 30.17 Q46.48 25.52 70.77 22.86 L71.77 28.86 Q46.48 31.52 23.18 36.17Z",
    "tip": [
      86.77,
      9.86
    ]
  },
  {
    "x": 35.51,
    "y": 10.96,
    "width": 43.0,
    "height": 60.63,
    "crown": "M36.80 27.87 Q30.80 12.44 57.01 9.44 Q72.22 7.44 80.22 13.44 L93.22 12.44 Q88.22 20.44 77.22 26.44 Q57.01 25.66 36.80 27.87Z",
    "brim": "M36.80 25.87 Q57.01 24.66 77.22 25.44 L78.22 31.44 Q57.01 30.66 37.80 31.87Z",
    "tip": [
      93.22,
      12.44
    ]
  },
  {
    "x": 23.4,
    "y": 10.92,
    "width": 51.84,
    "height": 63.0,
    "crown": "M26.64 30.28 Q20.64 10.24 48.96 7.24 Q66.28 5.24 74.28 11.24 L87.28 10.24 Q82.28 18.24 71.28 24.24 Q48.96 25.76 26.64 30.28Z",
    "brim": "M26.64 28.28 Q48.96 24.76 71.28 23.24 L72.28 29.24 Q48.96 30.76 27.64 34.28Z",
    "tip": [
      87.28,
      10.24
    ]
  },
  {
    "x": 18.31,
    "y": 11.39,
    "width": 53.75,
    "height": 60.2,
    "crown": "M20.03 31.31 Q14.03 10.29 45.40 7.29 Q65.77 5.29 73.77 11.29 L86.77 10.29 Q81.77 18.29 70.77 24.29 Q45.40 26.30 20.03 31.31Z",
    "brim": "M20.03 29.31 Q45.40 25.30 70.77 23.29 L71.77 29.29 Q45.40 31.30 21.03 35.31Z",
    "tip": [
      86.77,
      10.29
    ]
  },
  {
    "x": 32.3,
    "y": 10.7,
    "width": 39.55,
    "height": 64.05,
    "crown": "M33.35 24.65 Q27.35 9.65 52.25 6.65 Q66.15 4.65 74.15 10.65 L87.15 9.65 Q82.15 17.65 71.15 23.65 Q52.25 22.65 33.35 24.65Z",
    "brim": "M33.35 22.65 Q52.25 21.65 71.15 22.65 L72.15 28.65 Q52.25 27.65 34.35 28.65Z",
    "tip": [
      87.15,
      9.65
    ]
  },
  {
    "x": 28.0,
    "y": 6.4,
    "width": 52.8,
    "height": 64.4,
    "crown": "M29.60 19.00 Q23.60 6.00 54.60 3.00 Q74.60 1.00 82.60 7.00 L95.60 6.00 Q90.60 10.80 79.60 16.80 Q54.60 16.40 29.60 19.00Z",
    "brim": "M29.60 17.00 Q54.60 15.40 79.60 15.80 L80.60 21.80 Q54.60 21.40 30.60 23.00Z",
    "tip": [
      95.6,
      6
    ],
    "neckline": "M-10 -20 H120 V42.40 H73.60 Q72.40 49.60 66.00 54.40 Q62.40 58.00 62.80 66.00 L64 61 Q53 67 43 61 L34 65 H-10Z"
  },
  {
    "x": 27.36,
    "y": 6.43,
    "width": 57.72,
    "height": 67.34,
    "crown": "M31.80 23.34 Q25.80 6.12 56.03 3.12 Q75.27 1.12 83.27 7.12 L96.27 6.12 Q91.27 14.12 80.27 20.12 Q56.03 20.23 31.80 23.34Z",
    "brim": "M31.80 21.34 Q56.03 19.23 80.27 19.12 L81.27 25.12 Q56.03 25.23 32.80 27.34Z",
    "tip": [
      96.27,
      6.12
    ],
    "neckline": "M-10 -20 H120 V72 H72 L64 61 Q53 67 43 61 L34 65 H-10Z"
  }
];

const santaSelectionKey = "sibs-hris-christmas-santa-variant-v1";

export function selectSantaVariant(previous, random = Math.random()) {
  const available = santaVariants.map((_, index) => index).filter((index) => index !== previous);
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
  } catch {
    /* Storage may be disabled. Random selection still works. */
  }
  return selectSantaVariant(previous);
}

// The sleigh driver uses one face; the six remaining variants ride the reindeer.
// The shuffle is initialized once per page mount, not on every render.
export function selectElfFaces(driver, random = Math.random) {
  const indexes = elfFacePool.map((_, index) => index).filter(index => index !== driver);
  for (let i = indexes.length - 1; i > 0; i -= 1) {
    const j = Math.floor(random() * (i + 1));
    [indexes[i], indexes[j]] = [indexes[j], indexes[i]];
  }
  return indexes;
}

function RidingElf({ faceIndex, style }) {
  const uid = useId().replace(/[^a-zA-Z0-9_-]/g, "");
  const head = elfHeadLayouts[faceIndex];
  const fabric = `${uid}-fabric`;
  const boot = `${uid}-boot`;
  const neckline = `${uid}-neckline`;
  return (
    <svg className="login-christmas__riding-elf" viewBox="0 0 110 144" style={style} focusable="false" aria-hidden="true">
      <defs>
        {/* Keep the portrait above the collar; no neck or photo edge over the suit. */}
        <clipPath id={neckline} clipPathUnits="userSpaceOnUse"><path d={head.neckline || "M-10 -20 H120 V66 H73 L64 61 Q53 67 43 61 L34 65 H-10Z"}/></clipPath>
        <linearGradient id={fabric} x1="0" y1="0" x2="1" y2="1"><stop stopColor="#39a960"/><stop offset=".48" stopColor="#167242"/><stop offset="1" stopColor="#08462a"/></linearGradient>
        <linearGradient id={boot} x1="0" y1="0" x2="1" y2="1"><stop stopColor="#8b342c"/><stop offset="1" stopColor="#32181b"/></linearGradient>
      </defs>
      {/* Bent legs: hips at y=94, knee forward and boot hanging over the flank. */}
      <path d="M43 88 Q31 95 31 104 L43 118 L33 132" fill="none" stroke="#7b202a" strokeWidth="12" strokeLinecap="round" strokeLinejoin="round"/>
      <path d="M33 126 L29 136 Q41 142 53 135 L48 130 L40 128Z" fill={`url(#${boot})`} stroke="#452023" strokeWidth="1.5"/>
      <path d="M59 88 Q75 96 77 108 L66 128" fill="none" stroke="#e74848" strokeWidth="14" strokeLinecap="round" strokeLinejoin="round"/>
      <path d="M67 121 L63 132 Q72 139 86 132 L83 127 L74 125Z" fill={`url(#${boot})`} stroke="#452023" strokeWidth="1.5"/>
      <path d="M31 64 Q52 57 73 66 L79 90 Q55 105 30 93Z" fill={`url(#${fabric})`} stroke="#16432a" strokeWidth="2"/>
      <path d="M29 89 Q54 96 77 87 L77 96 Q54 103 31 98Z" fill="#482a20"/>
      <rect x="49" y="90" width="12" height="10" rx="2" fill="#e9bf58"/><rect x="52" y="92" width="6" height="5" fill="#51301d"/>
      <image href={elfFacePool[faceIndex]} x={head.x} y={head.y} width={head.width} height={head.height} preserveAspectRatio="xMidYMid meet" clipPath={`url(#${neckline})`} />
      <path d="M34 65 L43 61 Q53 66 64 61 L73 65 L60 76 L53 69 L49 75Z" fill="#f9ebcf"/>
      <path d="M71 72 Q79 83 92 81" stroke="#196e3c" strokeWidth="10" fill="none" strokeLinecap="round"/><circle cx="94" cy="80" r="6" fill="#fff2df"/>
      {/* Wave from the shoulder; the wrist and fingers move with the raised arm. */}
      <g className="login-christmas__elf-wave">
        <path d="M34 72 L9 59 L6 40" stroke="#21834a" strokeWidth="11" fill="none" strokeLinecap="round" strokeLinejoin="round"/>
        <path d="M1 44 L11 43" stroke="#f8f2df" strokeWidth="6" strokeLinecap="round"/>
        <path d="M2 40 Q-3 34 0 30 Q2 28 4 33 L3 24 Q5 21 7 24 L9 31 L11 24 Q14 22 14 26 L14 33 Q18 28 19 32 L16 41 Q11 46 5 43Z" fill="#fff2df" stroke="#d0bc9e" strokeWidth=".8"/>
      </g>
      <path d={head.crown} fill={`url(#${fabric})`} stroke="#195b35" strokeWidth="1.1" />
      <path d={head.brim} fill="#d23636" stroke="#971d25" strokeWidth=".8" />
      <circle cx={head.tip[0]} cy={head.tip[1]} r="4.5" fill="#f8d065" />
    </svg>
  );
}

// Localized animation of the four additional deer from the existing transparent artwork.
// The original two deer retain their genuine frame-by-frame WebP running cycle.
const deerLegs = [
  { points: "141,419 189,418 198,484 191,650 173,686 89,686 112,640 145,526", pivot: [165, 438] },
  { points: "195,410 252,405 264,458 242,555 247,651 252,686 177,686 182,627 201,544", pivot: [226, 429] },
  { points: "321,403 385,399 426,489 399,534 371,589 358,663 287,665 305,626 344,549 365,497", pivot: [354, 425] },
  { points: "401,393 485,397 493,456 514,534 514,686 437,686 444,624 461,561 448,493", pivot: [444, 420] },
];
function GallopingDeer() {
  const uid = useId().replace(/[^a-zA-Z0-9_-]/g, "");
  return (
    <svg className="login-christmas__galloping-deer" viewBox="-55 -10 624 705" overflow="visible" focusable="false" aria-hidden="true">
      <defs>
        <clipPath id={`${uid}-body`}><path d="M0 0 H514 V421 L478 457 L424 448 L386 442 L319 452 L250 453 L189 457 L137 452 L0 428Z"/></clipPath>
        {deerLegs.map((leg,i) => <clipPath key={i} id={`${uid}-leg-${i}`}><polygon points={leg.points}/></clipPath>)}
      </defs>
      <g transform="translate(514 0) scale(-1 1)">
        {deerLegs.map((leg,i) => <g key={i} className="login-christmas__deer-leg" style={{transformOrigin: `${leg.pivot[0]}px ${leg.pivot[1]}px`, "--leg-delay": `${i % 2 ? -.38 : 0}s`, "--leg-swing": `${i < 2 ? 15 : -16}deg`}}>
          <image href={reindeerArt} width="514" height="687" clipPath={`url(#${uid}-leg-${i})`} />
        </g>)}
        <image href={reindeerArt} width="514" height="687" clipPath={`url(#${uid}-body)`}/>
      </g>
    </svg>
  );
}

const extraSlots = [
  { left: "57%", bottom: "20%", zIndex: 2 },
  { left: "50%", bottom: "5%", zIndex: 4 },
  { left: "82%", bottom: "20%", zIndex: 2 },
  { left: "75%", bottom: "5%", zIndex: 4 },
];

function SantaAndReindeer({ variant, elfFaces }) {
  const artwork = santaVariants[variant];
  const isMrs = variant === 4 || variant === 6;
  // The coordinates below are the saddle locations on the existing 1400x711 artwork.
  const attachedSeats = isMrs ? [["77%", "49%"], ["58%", "49%"]] : [["77%", "49%"], ["57%", "48%"]];
  return (
    <div className="login-christmas__santa-scene" data-reindeer-count="6">
      <div className="login-christmas__team-track">
        <div className="login-christmas__attached-team">
          <picture className="login-christmas__sleigh">
            <source media="(prefers-reduced-motion: no-preference)" type="image/webp" srcSet={artwork.running} />
            <img src={artwork.still} alt="" draggable={false} />
          </picture>
          {attachedSeats.map(([left,top], i) => <RidingElf key={i} faceIndex={elfFaces[i]} style={{left,top,"--wave-delay": `${i * -.21}s`}} />)}
        </div>
        {extraSlots.map((slot,i) => <div className="login-christmas__mounted-deer" key={i} style={{...slot,"--gallop-delay": `${i * -.19}s`,"--wave-delay": `${(i + 2) * -.21}s`}}>
          <GallopingDeer />
          <RidingElf faceIndex={elfFaces[i+2]} />
        </div>)}
      </div>
    </div>
  );
}

const sparkles = [
  [50, 5], [43, 23], [60, 30], [36, 40], [64, 48], [44, 53], [28, 62], [72, 66], [52, 72], [23, 77], [79, 78],
];

function ChristmasTree() {
  return (
    <div className="login-christmas__tree">
      <img src={treeArt} alt="" draggable={false} />
      {sparkles.map(([x, y], i) => (
        <span
          key={i}
          className={`login-christmas__sparkle${i === 0 ? " login-christmas__sparkle--star" : ""}`}
          style={{ left: `${x}%`, top: `${y}%`, "--twinkle-delay": `${-i * 0.37}s` }}
        />
      ))}
    </div>
  );
}

export default function LoginChristmas() {
  const [enabled, setEnabled] = useState(isChristmasSeason);
  const [variant] = useState(initialSantaVariant);
  const [elfFaces] = useState(() => selectElfFaces(variant));

  useEffect(() => {
    if (!enabled) return;
    try {
      window.sessionStorage.setItem(santaSelectionKey, String(variant));
    } catch {
      /* Storage is optional. */
    }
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
        {snow.map((style, i) => (
          <span key={i} className="login-christmas__flake" style={style}>
            <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" focusable="false">
              <path d="M12 2v20M3.34 7l17.32 10M3.34 17 20.66 7M8.5 4.5 12 8l3.5-3.5M8.5 19.5 12 16l3.5 3.5M3.8 11.2l4.8-1.3-1.3-4.8M20.2 12.8l-4.8 1.3 1.3 4.8M3.8 12.8l4.8 1.3-1.3 4.8M20.2 11.2l-4.8-1.3 1.3-4.8" />
            </svg>
          </span>
        ))}
      </div>
      <SantaAndReindeer variant={variant} elfFaces={elfFaces} />
      <ChristmasTree />
    </div>
  );
}
