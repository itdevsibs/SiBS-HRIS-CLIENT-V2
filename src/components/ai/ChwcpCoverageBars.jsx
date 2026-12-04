import { Eye, HeartPulse, Hospital, Pill, Smile } from "lucide-react";
import { formatChwcpPeso, normalizeChwcpCoverageItems } from "../../lib/utils/ai/chwcpCoverageClient.js";

const BENEFIT_ICONS = {
  medical: HeartPulse,
  hospicash: Hospital,
  "prescribed-medication": Pill,
  dental: Smile,
  vision: Eye,
};

function CoverageRow({ item }) {
  const Icon = BENEFIT_ICONS[item.key] || HeartPulse;
  return (
    <li className="flex min-w-0 items-start gap-2.5 sm:gap-3">
      <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-slate-100 text-sibs-navy">
        <Icon aria-hidden="true" size={18} strokeWidth={1.9} />
      </div>
      <div className="min-w-0 flex-1 space-y-1.5">
        <p className="break-words text-[12px] font-bold leading-5 text-sibs-navy">{item.label}</p>
        <div
          role="progressbar"
          aria-label={`${item.label} amount used`}
          aria-valuemin={0}
          aria-valuemax={100}
          aria-valuenow={Math.round(item.percentUsed)}
          aria-valuetext={`${formatChwcpPeso(item.used)} used of ${formatChwcpPeso(item.total)}`}
          className="h-2.5 w-full overflow-hidden rounded-full bg-slate-200"
        >
          <div
            className="h-full rounded-full bg-sibs-navy transition-[width] duration-500 ease-out"
            style={{ width: `${item.percentUsed}%` }}
          />
        </div>
        <p className="break-words text-[11px] font-semibold tabular-nums text-sibs-secondary">
          {formatChwcpPeso(item.used)} <span className="text-sibs-muted">used /</span> {formatChwcpPeso(item.total)} <span className="text-sibs-muted">limit</span>
        </p>
        <p className="text-[11px] font-medium tabular-nums text-sibs-muted">
          Remaining: <span className="font-semibold text-sibs-navy">{formatChwcpPeso(item.remaining)}</span>
        </p>
      </div>
    </li>
  );
}

/**
 * Uses the exact CHWCP categories and limits supplied by the verified report.
 * A zero-width navy bar means zero recorded usage, not missing coverage.
 */
export default function ChwcpCoverageBars({ section }) {
  const items = normalizeChwcpCoverageItems(section);
  if (!items.length) {
    return (
      <section className="rounded-2xl border border-sibs-border bg-white p-3.5">
        <p className="text-xs font-semibold text-sibs-muted">Coverage amounts could not be verified for this section.</p>
      </section>
    );
  }
  const shared = section.id === "chwcp-shared";
  const personalLabel = section.subjectScope === "selected_employee" ? "Personal" : "My Personal";
  return (
    <section className="min-w-0 rounded-2xl border border-sibs-border bg-white p-3.5 shadow-xs sm:p-5" aria-label={shared ? "Shared CHWCP coverage" : "Personal CHWCP coverage"}>
      <h5 className="font-heading text-sm font-extrabold text-sibs-navy">
        {shared ? "Shared" : personalLabel} <span className="text-sibs-orange">Coverage</span>
      </h5>
      <ul className="mt-4 space-y-5">
        {items.map((item) => <CoverageRow key={item.key + item.label} item={item} />)}
      </ul>
    </section>
  );
}
