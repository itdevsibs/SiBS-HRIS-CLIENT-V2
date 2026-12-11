import { chartScale, chartValue } from "./insightsAxisScale.js";
import "./insights-axis-chart.css";

const fmt = value => value.toLocaleString("en-PH", { maximumFractionDigits: 2 });

// Shared chart for Insights and HR Reports. No new charting dependencies.
export default function InsightsAxisChart({ rows, unit = "employees", xLabel = "Category", rate = false, onSelect }) {
  const { max, ticks } = chartScale(rows, rate);
  const format = value => `${fmt(value)}${rate ? "%" : ""}`;
  return (
    <div className="insights-axis-chart">
      <div className="insights-axis-title">Y-axis · {rate ? "Absenteeism rate (%)" : unit.charAt(0).toUpperCase() + unit.slice(1)}</div>
      <div className="insights-axis-grid" style={{ gridTemplateColumns: `60px repeat(${rows.length}, minmax(0, 1fr))`, minWidth: `${60 + rows.length * (onSelect ? 144 : 90)}px` }}>
        <div className="insights-axis-y" aria-hidden="true">
          {ticks.map(tick => <span className="insights-axis-tick" key={tick} style={{ bottom: `${tick / max * 100}%` }}>{format(tick)}</span>)}
        </div>
        {rows.map((row, i) => {
          const value = chartValue(row.value);
          const status = value === null ? (row.pending ? "Verifying…" : "Unavailable") : format(value);
          const selectable = Boolean(onSelect && row.accountId && (row.clickable || row.value != null || row.absent > 0));
          const detail = `${row.label}: ${status}${value !== null && !rate ? ` ${unit}` : ""}${row.note ? `. ${row.note}` : ""}`;
          const content = <>
            <div className="insights-axis-plot" aria-hidden="true">
              {ticks.map(tick => <span key={tick} className="insights-axis-gridline" style={{ bottom: `${tick / max * 100}%` }}/>)}
              {value !== null ? <>
                <span className={`insights-axis-column${value === 0 ? " insights-axis-zero" : ""}`} style={{ height: `${value / max * 100}%` }}/>
                <span className="insights-axis-value" style={{ bottom: `${value / max * 100}%` }}>{status}</span>
              </> : <span className="insights-axis-unavailable">{status}</span>}
            </div>
            <div className="insights-axis-category">
              <span className="insights-axis-category-label">{row.label}</span>
              {row.note && <span className="insights-axis-detail">{row.note}</span>}
              {selectable && <span className="insights-axis-link">View employees ›</span>}
            </div>
          </>;
          return selectable
            ? <button key={`${row.accountId}-${i}`} type="button" className="insights-axis-item insights-axis-selectable" onClick={() => onSelect(row)} aria-label={`View absent employees in ${detail}`} title={detail}>{content}</button>
            : <div key={`${row.label}-${i}`} className="insights-axis-item" role="img" aria-label={detail} title={detail}>{content}</div>;
        })}
      </div>
      <div className="insights-axis-x-title">X-axis · {xLabel}</div>
    </div>
  );
}
