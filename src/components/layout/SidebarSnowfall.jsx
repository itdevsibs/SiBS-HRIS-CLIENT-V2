import { memo, useEffect, useState } from "react";
import { createSidebarSnowflakes, isSidebarSnowfallSeason } from "./sidebarSnowfallSeason";
import "./SidebarSnowfall.css";

const expandedFlakes = createSidebarSnowflakes(24, { minSize: 10, maxSize: 22, minOpacity: 0.24, maxOpacity: 0.48 });
const collapsedFlakes = createSidebarSnowflakes(10, { minSize: 8, maxSize: 16, minOpacity: 0.24, maxOpacity: 0.44 });

function SidebarSnowfall({ enabled, collapsed = false }) {
  const [inSeason, setInSeason] = useState(isSidebarSnowfallSeason);

  useEffect(() => {
    if (!enabled) return undefined;
    const updateSeason = () => setInSeason(isSidebarSnowfallSeason());
    updateSeason();
    const timer = window.setInterval(updateSeason, 30_000);
    window.addEventListener("focus", updateSeason);
    document.addEventListener("visibilitychange", updateSeason);
    return () => {
      window.clearInterval(timer);
      window.removeEventListener("focus", updateSeason);
      document.removeEventListener("visibilitychange", updateSeason);
    };
  }, [enabled]);

  if (!enabled || !inSeason) return null;

  return (
    <div className="sibs-sidebar-snowfall" aria-hidden="true">
      {(collapsed ? collapsedFlakes : expandedFlakes).map((flake) => (
        <span
          key={flake.id}
          className="sibs-sidebar-snowfall__flake"
          style={{
            "--snow-left": flake.left,
            "--snow-size": flake.size,
            "--snow-duration": flake.duration,
            "--snow-delay": flake.delay,
            "--snow-opacity": flake.opacity,
            "--snow-drift": flake.drift,
            "--snow-sway": flake.sway,
          }}
        >
          <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" focusable="false" className="sibs-sidebar-snowfall__crystal">
            <path d="M12 2v20M3.34 7l17.32 10M3.34 17 20.66 7M8.5 4.5 12 8l3.5-3.5M8.5 19.5 12 16l3.5 3.5M3.8 11.2l4.8-1.3-1.3-4.8M20.2 12.8l-4.8 1.3 1.3 4.8M3.8 12.8l4.8 1.3-1.3 4.8M20.2 11.2l-4.8-1.3 1.3-4.8" />
          </svg>
        </span>
      ))}
    </div>
  );
}

export default memo(SidebarSnowfall);
