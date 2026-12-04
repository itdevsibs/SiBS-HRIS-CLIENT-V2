import React, { useState } from "react";
import {
  Calendar,
  Database,
  Maximize2,
  ShieldAlert,
  ShieldCheck,
} from "lucide-react";
import { normalizeHelpdeskReport } from "../../lib/utils/ai/helpdeskReportClient.js";
import HermesExpandedViewer from "./HermesExpandedViewer";
import StatusBadge from "../ui/StatusBadge.jsx";
import { splitScheduleShifts, isWideReportField, reportStatusTone, splitDateEvidence, splitReportDateList, groupDateEvidence, isReportMetric, reportMetricTone } from "./reportDisplayLayout.js";
import { formatAiDisplayDates } from "../../lib/utils/ai/aiDateDisplayClient.js";

/**
 * AIReportHeader
 *
 * Professional SiBS enterprise report header with verification,
 * data scope, and an optional button to expand into a full-width modal.
 */
export function AIReportHeader({
  title,
  source = {},
  onExpand,
}) {
  const { system = "HRIS", verified = false, scope, period, asOf } = source;

  return (
    <header className="min-w-0 space-y-3 border-b border-sibs-border pb-3">
      <div className="flex min-w-0 flex-wrap items-center justify-between gap-2">
        <span className={`inline-flex max-w-full items-center gap-1.5 text-xs font-semibold ${verified ? "text-emerald-700" : "text-amber-800"}`}>
          {verified ? <ShieldCheck size={15} className="shrink-0" /> : <ShieldAlert size={15} className="shrink-0" />}
          {verified ? "Verified source" : "Unverified source"}
        </span>
        {onExpand && <button type="button" onClick={onExpand} title="Expand Report" className="inline-flex shrink-0 items-center gap-1.5 rounded-lg border border-sibs-border bg-white px-2.5 py-1.5 text-xs font-semibold text-sibs-navy hover:border-sibs-orange hover:text-sibs-orange focus-visible:outline-2 focus-visible:outline-sibs-orange"><Maximize2 size={13} /> Expand</button>}
      </div>
      <h4 className="font-heading text-base font-bold leading-6 text-sibs-navy [overflow-wrap:anywhere]">{formatAiDisplayDates(title)}</h4>
      <dl className="space-y-2 text-xs leading-5">
        <div><dt className="font-semibold text-sibs-muted">Source system</dt><dd className="font-medium text-sibs-navy [overflow-wrap:anywhere]">{formatAiDisplayDates(system)}</dd></div>
        {scope && <div><dt className="font-semibold text-sibs-muted">Scope</dt><dd className="font-medium text-sibs-navy [overflow-wrap:anywhere]">{formatAiDisplayDates(scope)}</dd></div>}
        {period?.dateFrom && period?.dateTo ? <div><dt className="flex items-center gap-1.5 font-semibold text-sibs-muted"><Calendar size={13} className="shrink-0 text-sibs-orange" /> Reporting period</dt><dd className="font-medium text-sibs-navy [overflow-wrap:anywhere]">{formatAiDisplayDates(period.dateFrom)}{period.dateFrom !== period.dateTo && <> – {formatAiDisplayDates(period.dateTo)}</>}</dd></div> : asOf ? <div><dt className="font-semibold text-sibs-muted">As of</dt><dd className="font-medium text-sibs-navy">{formatAiDisplayDates(asOf)}</dd></div> : null}
      </dl>
    </header>
  );
}

/**
 * AIMetricCard
 *
 * Visual metric card emphasizing numerical hierarchy, units, and status badges.
 */
export function AIMetricCard({
  label,
  value,
  unit,
  status = "normal",
  subtext,
}) {
  const inferredTone = reportMetricTone("", typeof label === "string" ? label : "", value ?? "--");
  const effectiveStatus = status === "normal" && (inferredTone === "warning" || inferredTone === "unknown") ? "warning" : status;
  const statusStyles = {
    normal: "border-sibs-border-subtle bg-sibs-surface/80 text-sibs-navy",
    warning: "border-amber-200 bg-amber-50/60 text-amber-900",
    alert: "border-rose-200 bg-rose-50/60 text-rose-900",
    neutral: "border-sibs-border-subtle bg-white text-sibs-navy",
  };

  return (
    <div
      className={`flex flex-col min-w-0 rounded-xl border p-3 transition shadow-xs ${
        statusStyles[effectiveStatus] || statusStyles.normal
      }`}
    >
      <span className="text-xs font-semibold leading-5 text-sibs-muted [overflow-wrap:anywhere] mb-1">
        {formatAiDisplayDates(label)}
      </span>
      <div className="flex flex-wrap items-baseline gap-1.5">
        <span className={`min-w-0 ${typeof value === "number" || /^-?\d[\d,.%]*$/.test(String(value)) ? "text-xl" : "text-sm leading-5"} font-bold tracking-tight tabular-nums text-sibs-navy [overflow-wrap:anywhere]`}>
          {value != null ? formatAiDisplayDates(value, label) : "--"}
        </span>
        {unit && !/^(?:not verified|unavailable|n\/a|--|—)$/i.test(String(value ?? "--")) ? (
          <span className="text-xs font-medium text-sibs-muted [overflow-wrap:anywhere]">
            {formatAiDisplayDates(unit)}
          </span>
        ) : null}
      </div>
      {subtext ? (
        <p className="mt-2 text-xs font-medium leading-5 text-sibs-muted [overflow-wrap:anywhere]">
          {formatAiDisplayDates(subtext)}
        </p>
      ) : null}
    </div>
  );
}

/**
 * Each record is displayed in a labelled, wrapping card instead of a wide
 * table. The grid adapts to the actual available container width (not the
 * viewport), including the original 430px assistant drawer.
 * Labels and values can be React nodes so Markdown formatting is preserved.
 */
// Use the same badge styling as HRIS attendance. Only explicit status
// values are styled; missing values or richer Markdown nodes stay intact.
function renderRecordValue(label, value) {
  const labelText = typeof label === "string" ? label : Array.isArray(label) && label.every((part) => typeof part === "string") ? label.join("") : "";
  const valueText = typeof value === "string" ? value : Array.isArray(value) && value.every((part) => typeof part === "string") ? value.join("") : "";
  if (!/\b(?:status|punctuality|coverage)\b/i.test(labelText) || !valueText.trim() || ["--", "—", "-"].includes(valueText.trim())) {
    return value ?? "--";
  }
  const normalized = valueText.trim().toLowerCase().replace(/_/g, " ");
  const tone = reportStatusTone(normalized);
  if (tone) {
    return <span className={`inline-flex max-w-full items-start gap-2 rounded-lg border px-2.5 py-1 text-xs font-semibold leading-5 ${tone === "success" ? "border-emerald-200 bg-emerald-50 text-emerald-800" : "border-amber-200 bg-amber-50 text-amber-900"}`}><span aria-hidden="true" className={`mt-[7px] h-1.5 w-1.5 shrink-0 rounded-full ${tone === "success" ? "bg-emerald-600" : "bg-amber-600"}`} /><span className="min-w-0 [overflow-wrap:anywhere]">{valueText}</span></span>;
  }
  const badgeStatus = /^(?:on[- ]time)$/.test(normalized) ? "on-time" : normalized === "late" ? "late" : normalized === "early-out" ? "early-out" : valueText.trim();
  return <StatusBadge status={badgeStatus} className="max-w-full whitespace-normal [overflow-wrap:anywhere]" />;
}

const adaptiveGrid = { gridTemplateColumns: "repeat(auto-fit, minmax(min(100%, 118px), 1fr))" };
const recordGrid = { gridTemplateColumns: "repeat(auto-fit, minmax(min(100%, 125px), 1fr))" };

function plainText(value) {
  return typeof value === "string" ? value : Array.isArray(value) && value.every(part => typeof part === "string") ? value.join("") : "";
}

// Short lists are visible; longer lists show a preview and native keyboard-
// accessible disclosure. All actual dates remain available, even in narrow chat.
function ReportDateList({dates, label = "Affected dates"}) {
  const list = (items) => <ul aria-label={label} className="flex flex-wrap gap-1.5">{items.map((date, index) => <li key={index} className="rounded-md border border-sibs-border-subtle bg-white px-2 py-1 text-xs font-medium leading-5 text-sibs-navy">{date}</li>)}</ul>;
  if (dates.length <= 6) return list(dates);
  return <div className="space-y-2">{list(dates.slice(0,3))}<details className="rounded-lg border border-sibs-border-subtle bg-white p-2"><summary className="cursor-pointer text-xs font-semibold leading-5 text-sibs-navy focus-visible:outline focus-visible:outline-2 focus-visible:outline-sibs-orange">Show {dates.length - 3} more dates ({dates.length} total)</summary><div className="mt-2">{list(dates.slice(3))}</div></details></div>;
}

function ReportField({ label, value, fieldKey, primary = false }) {
  const labelText = plainText(label);
  const valueText = plainText(value);
  const shifts = (fieldKey === "schedule" || /^scheduled time(?: \(PHT\))?$/i.test(labelText)) ? splitScheduleShifts(valueText) : null;
  const isDateDetail = /dates?/i.test(labelText) || /Dates$/.test(fieldKey || "");
  const evidence = isDateDetail ? splitDateEvidence(valueText) : null;
  const dateList = isDateDetail && !evidence ? splitReportDateList(valueText) : null;
  const wide = primary || Boolean(evidence) || Boolean(dateList) || Boolean(shifts) || isWideReportField(labelText, valueText, fieldKey) || (typeof value === "object" && value !== null && !valueText);
  return (
    <div className={`min-w-0 ${wide ? "col-span-full" : ""}`}>
      <dt className="text-xs font-semibold leading-5 text-sibs-muted [overflow-wrap:anywhere]">{label}</dt>
      <dd className={`mt-1 min-w-0 text-sm leading-6 text-sibs-navy [overflow-wrap:anywhere] ${primary ? "font-bold" : "font-medium"}`}>
        {evidence ? <div className="space-y-2" aria-label="Dates and reasons">{groupDateEvidence(evidence).map(({reason, dates}, index) => <div key={index} className="rounded-lg border border-sibs-border-subtle bg-sibs-surface/50 p-2.5"><p className="text-xs font-semibold leading-5 text-sibs-secondary">{reason}</p><div className="mt-1.5"><ReportDateList dates={dates} /></div></div>)}</div> : dateList ? <ReportDateList dates={dateList} label={labelText} /> : shifts ? <ul aria-label="Scheduled shifts" className="space-y-2">{shifts.map((shift, index) => <li key={index} className="min-w-0 rounded-lg border border-sibs-border-subtle bg-sibs-surface/50 px-3 py-2"><div className="font-bold tabular-nums">{shift.time}</div>{shift.dates && <div className="mt-1 text-xs font-medium leading-5 text-sibs-secondary">{shift.dates}</div>}</li>)}</ul> : renderRecordValue(label, value)}
      </dd>
    </div>
  );
}

// Shared record layout for employee lists, attendance, leave, helpdesk and
// any future report. Counts are separated from identities and narrative details.
function RecordFields({ fields }) {
  const metrics = fields.filter(f => isReportMetric(plainText(f.label), typeof f.value === "number" ? f.value : plainText(f.value), f.key, f.numeric));
  const other = fields.filter(f => !metrics.includes(f));
  const identity = other.filter(f => /^(?:sibs id|employee id|account|department|position|role)$/i.test(plainText(f.label)));
  const detail = other.filter(f => !identity.includes(f));
  const grid = (items) => <div className="grid min-w-0 gap-x-3 gap-y-2.5" style={recordGrid}>{items.map(f => <ReportField key={f.index} label={f.label} value={f.value} fieldKey={f.key} />)}</div>;
  return <div className="min-w-0 space-y-3 p-3">
    {identity.length > 0 && grid(identity)}
    {metrics.length > 0 && <div className="grid min-w-0 gap-2" style={adaptiveGrid} aria-label="Key figures">{metrics.map(f => {
      const tone = reportMetricTone(f.key, plainText(f.label), f.value);
      return <div key={f.index} className={`min-w-0 rounded-lg border px-2.5 py-2 ${tone === "warning" || tone === "unknown" ? "border-amber-200 bg-amber-50/50" : "border-sibs-border-subtle bg-sibs-surface/50"}`}><dt className="text-xs font-medium leading-5 text-sibs-muted [overflow-wrap:anywhere]">{f.label}</dt><dd className={`mt-0.5 font-bold tabular-nums [overflow-wrap:anywhere] ${tone === "unknown" ? "text-sm" : "text-lg"} ${tone === "warning" || tone === "unknown" ? "text-amber-900" : "text-sibs-navy"}`}>{f.value}</dd></div>;
    })}</div>}
    {detail.length > 0 && grid(detail)}
    {fields.some(f => f.key === "observedDays") && fields.some(f => f.key === "unknownDays" && /^\d+$/.test(String(f.value)) && Number(f.value) > 0) && <p className="rounded-md border-l-2 border-amber-400 bg-amber-50/50 px-2.5 py-2 text-xs leading-5 text-amber-900">Unverified days are not counted as absences. The observed count covers checked records only.</p>}
  </div>;
}

export function AIRecordList({ columns = [], rows = [], fieldKeys = [], numericColumns = [] }) {
  if (!rows.length) {
    return <div className="rounded-xl border border-dashed border-sibs-border p-4 text-center text-sm font-medium text-sibs-muted">No records found for this period.</div>;
  }
  return (
    <div role="list" className="min-w-0 w-full space-y-3">
      {rows.map((row, rowIndex) => (
        <div role="listitem" key={rowIndex} className="min-w-0 overflow-hidden rounded-xl border border-sibs-border bg-white">
          <dl className="min-w-0">
            <div className="border-b border-sibs-border-subtle bg-sibs-surface/80 px-3 py-2.5">
              <ReportField primary label={columns[0] ?? "Column 1"} value={row[0]} fieldKey={fieldKeys[0]} />
            </div>
            {Math.max(columns.length, row.length) > 1 && <RecordFields fields={Array.from({ length: Math.max(columns.length, row.length) - 1 }, (_, i) => { const index = i + 1; return {index, label:columns[index] ?? `Column ${index + 1}`, value:row[index], key:fieldKeys[index] ?? "", numeric:numericColumns[index]}; })} />}
          </dl>
        </div>
      ))}
    </div>
  );
}

// The server splits verified date evidence into calendar halves. Keep one
// employee card and render its available periods without parsing date strings.
function EmployeeSchedulePeriods({ columns, rows }) {
  const prefixes = ["firstHalf", "secondHalf"];
  const identity = columns.filter(col => !prefixes.some(prefix => col.key.startsWith(prefix)));
  const display = (row, col) => row[col.key] == null ? "--" : formatAiDisplayDates(String(row[col.key]), col.label);
  if (!rows.length) return <AIRecordList />;
  return <div role="list" className="min-w-0 space-y-3">
    {rows.map((row, index) => <div key={index} role="listitem" className="min-w-0 overflow-hidden rounded-xl border border-sibs-border bg-white">
      <dl className="min-w-0">
        <div className="border-b border-sibs-border-subtle bg-sibs-surface/80 p-3">
          {identity.slice(0,1).map(col => <ReportField key={col.key} primary label={col.label} value={display(row,col)} fieldKey={col.key} />)}
        </div>
        <div className="grid min-w-0 gap-3 p-3" style={recordGrid}>
          {identity.slice(1).map(col => <ReportField key={col.key} label={col.label} value={display(row,col)} fieldKey={col.key} />)}
        </div>
      </dl>
      <div className="space-y-3 border-t border-sibs-border-subtle p-3">
        <p className="text-xs leading-5 text-sibs-muted">Duty days are verified scheduled workdays, not actual attendance. Missing or unverified dates are not counted as duty or rest days.</p>
        {prefixes.map((prefix, periodIndex) => {
          const periodColumn = columns.find(col => col.key === prefix+"Period");
          if (!periodColumn || row[periodColumn.key] == null) return null;
          const dutyColumn = columns.find(col => col.key === prefix+"DutyDays");
          const recordedColumn = columns.find(col => col.key === prefix+"RecordedDays");
          const fields = columns.filter(col => col.key.startsWith(prefix) && ![prefix+"Period",prefix+"DutyDays",prefix+"RecordedDays"].includes(col.key));
          return <section key={prefix} aria-label={periodIndex === 0 ? "First schedule period" : "Second schedule period"} className="min-w-0 overflow-hidden rounded-xl border border-sibs-border">
            <div className="border-b border-sibs-border-subtle bg-sibs-surface/80 p-3">
              <h6 className="text-xs font-bold uppercase tracking-wide text-sibs-navy">{periodIndex === 0 ? "First period" : "Second period"}</h6>
              <p className="mt-1 text-sm font-semibold leading-5 text-sibs-navy [overflow-wrap:anywhere]">{display(row,periodColumn)}</p>
            </div>
            <div className="min-w-0 space-y-3 p-3">
              <div className="grid min-w-0 gap-2" style={adaptiveGrid}>
                {dutyColumn && <AIMetricCard label="Verified scheduled duty days" value={display(row,dutyColumn)} unit="days" />}
                {recordedColumn && <AIMetricCard label="Recorded days" value={display(row,recordedColumn)} />}
              </div>
              <dl className="space-y-3">
                {fields.map(col => {
                  const suffix = col.key.slice(prefix.length);
                  return <ReportField key={col.key} label={col.label.replace(/^(?:First|Second) period — /, "")} value={display(row,col)} fieldKey={suffix[0].toLowerCase()+suffix.slice(1)} />;
                })}
              </dl>
            </div>
          </section>;
        })}
      </div>
    </div>)}
  </div>;
}

/** Structured report tables use the same readable records as Markdown. */
export function AIReportTable({ columns = [], rows = [] }) {
  if (columns.some(col => ["firstHalfPeriod", "secondHalfPeriod"].includes(col.key))) {
    return <EmployeeSchedulePeriods columns={columns} rows={rows || []} />;
  }
  return (
    <AIRecordList
      columns={columns.map((col) => formatAiDisplayDates(col.label))}
      fieldKeys={columns.map(col => col.key)}
      numericColumns={columns.map(col => col.isNumeric === true)}
      rows={(rows || []).map((row) => columns.map((col) =>
        row[col.key] != null ? (col.key === "issue" ? String(row[col.key]) : formatAiDisplayDates(String(row[col.key]), col.label)) : "--"
      ))}
    />
  );
}

/**
 * AIReportSection
 *
 * Layout section wrapper with header and content.
 */
export function AIReportSection({ title, children }) {
  return (
    <section className="min-w-0 space-y-3">
      {title ? (
        <h5 className="border-l-2 border-sibs-orange pl-2 font-heading text-sm font-bold leading-5 text-sibs-navy [overflow-wrap:anywhere]">
          {formatAiDisplayDates(title)}
        </h5>
      ) : null}
      {children}
    </section>
  );
}

/**
 * AISourceReference
 *
 * Footer card identifying the official system of record and verified timestamp.
 */
export function AISourceReference({ source = {} }) {
  const { system = "HRIS", service, verified = false, asOf } = source;

  return (
    <footer className="min-w-0 rounded-xl border border-sibs-border-subtle bg-sibs-surface/50 p-3 text-xs leading-5 text-sibs-muted">
      <div className="flex min-w-0 items-start gap-2">
        <Database size={15} className="mt-0.5 shrink-0 text-sibs-orange" />
        <div className="min-w-0 space-y-1 [overflow-wrap:anywhere]">
          <p className="font-semibold text-sibs-navy">Data source</p>
          <p>{formatAiDisplayDates(system)}{verified ? " Official Records" : " (unverified)"}</p>
          {service && <p>{formatAiDisplayDates(service)}</p>}
          {asOf && <p>As of: {formatAiDisplayDates(asOf)}</p>}
        </div>
      </div>
    </footer>
  );
}

/**
 * HermesReportView
 *
 * Complete business report view combining Header, Metric Cards, Tables, and Source Reference.
 */
export default function HermesReportView({ report }) {
  const [expanded, setExpanded] = useState(false);

  if (!report || report.version !== "1.0") {
    return null;
  }

  const { title, source, metrics = [], sections = [] } = normalizeHelpdeskReport(report);

  const renderReportBody = () => (
    <div className="min-w-0 space-y-3.5">
      {/* Metric Cards Grid */}
      {metrics.length > 0 ? (
        <div className="grid min-w-0 gap-2" style={adaptiveGrid}>
          {metrics.map((m) => (
            <AIMetricCard
              key={m.id}
              label={m.label}
              value={m.value}
              unit={m.unit}
              status={m.status}
              subtext={m.subtext}
            />
          ))}
        </div>
      ) : null}

      {/* Sections & Tables */}
      {sections.map((section) => (
        <AIReportSection key={section.id} title={section.title}>
          {section.type === "details" && Array.isArray(section.items) ? (
            <dl className="min-w-0 rounded-xl border border-sibs-border-subtle bg-white">
              <RecordFields fields={section.items.map((item, index) => ({index, key:item.key ?? "", label:formatAiDisplayDates(item.label), value:formatAiDisplayDates(item.value, item.label), numeric:item.isNumeric === true}))} />
            </dl>
          ) : null}
          {section.type === "table" && section.table ? (
            <AIReportTable
              columns={section.table.columns}
              rows={section.table.rows}
            />
          ) : null}
        </AIReportSection>
      ))}

      {/* Source Reference */}
      <AISourceReference source={source} />
    </div>
  );

  return (
    <div className="min-w-0 space-y-4">
      <AIReportHeader
        title={formatAiDisplayDates(title)}
        source={source}
        onExpand={() => setExpanded(true)}
      />

      {renderReportBody()}

      {/* Expanded Modal Viewer */}
      <HermesExpandedViewer
        open={expanded}
        title={formatAiDisplayDates(title)}
        subtitle={source?.period?.dateFrom && source?.period?.dateTo ? formatAiDisplayDates(`Period: ${source.period.dateFrom} to ${source.period.dateTo}`) : undefined}
        verified={source?.verified}
        system={formatAiDisplayDates(source?.system)}
        scope={formatAiDisplayDates(source?.scope)}
        onClose={() => setExpanded(false)}
      >
        {renderReportBody()}
      </HermesExpandedViewer>
    </div>
  );
}
