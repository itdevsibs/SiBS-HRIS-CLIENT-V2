import React from "react";
import { BarChart3, ClipboardList, Users } from "lucide-react";
import { InsightsPanelHeader as ReportHeader } from "./InsightsShell.jsx";

const panel = "sibs-card sibs-page-card-in min-w-0 font-jakarta hr-report-panel";
const count = value => value === null || value === undefined ? "Unavailable" :
  Number(value).toLocaleString("en-PH", {maximumFractionDigits: 2});
const percent = value => value === null || value === undefined ? "Unavailable" : `${count(value)}%`;
const status = value => ({
  verified: "Verified",
  partial: "Incomplete evidence",
  loading: "Verifying...",
  unavailable: "Unavailable",
  not_started: "Awaiting day completion",
})[value] || "Unavailable";

function DataTable({title,columns,rows}) {
  return (
    <section className={`${panel} hr-report-chart-panel`} aria-label={title}>
      <ReportHeader title={title} />
      <div className="overflow-x-auto px-4 pb-4 sm:px-5">
        <table className="w-full min-w-[780px] border-collapse text-left text-xs">
          <thead className="border-b border-sibs-border bg-slate-50 text-[11px] font-extrabold uppercase tracking-wide text-sibs-primary">
            <tr>{columns.map(column => (
              <th key={column.key} scope="col" className="whitespace-nowrap px-3 py-3">{column.label}</th>
            ))}</tr>
          </thead>
          <tbody>
            {rows.map(row => (
              <tr key={row.key} className="border-b border-sibs-border last:border-b-0">
                {columns.map(column => (
                  <td key={column.key} className={`px-3 py-3 align-top ${column.key === "label" ? "min-w-[180px] font-extrabold text-sibs-primary" : "text-slate-700"}`}>
                    {["scheduledDays","absentDays","absenteeismRate"].includes(column.key) &&
                      row.workforceStatus === "not_started" && row[column.key] == null
                      ? "Pending" : column.format ? column.format(row[column.key]) : row[column.key] ?? "Unavailable"}
                    {column.key === "label" && <span className="mt-1 block max-w-[260px] font-normal text-slate-500">
                      {row.accounts.length ? row.accounts.join(", ") : "No verified HRIS account mapping"}
                    </span>}
                  </td>
                ))}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </section>
  );
}

/**
 * Account-specific supplement to the existing HR/WFM report.
 * Never consumes workbook example figures; only the live report snapshot.
 */
export default function CdCollectReportSection({collect,period}) {
  // Older cached snapshots can still contain empty IV / AR placeholders.
  const groups = (collect?.groups || []).filter(group => group.accountIds?.length);
  if (!groups.length) return null;
  const accountCount = new Set(groups.flatMap(group => group.accountIds)).size;
  const hasUnclassified = groups.some(group => group.key === "unmapped");
  const hasLobMapping = groups.some(group => group.key !== "unmapped");
  const hasProduction = groups.some(group =>
    [group.requiredHeadcount, group.productionActual, group.productionTarget, group.attainmentRate]
      .some(value => value != null));
  const reportRows = groups.map(group => group.key === "unmapped"
    ? {...group, label: "CD Collect (account total)"} : group);
  const rosterColumns = [
    {key:"label",label:hasLobMapping?"Account / line of business":"Account"},
    {key:"activeRoster",label:"Current roster",format:count},
    {key:"loggedIn",label:"Time-in observed",format:count},
    {key:"trackerRecords",label:"Tracker records",format:count},
    {key:"scheduledDays",label:"Scheduled days",format:count},
    {key:"absentDays",label:"Absent days",format:count},
    {key:"absenteeismRate",label:"Absenteeism",format:percent},
    {key:"workforceStatus",label:"Workforce evidence",format:status},
  ];
  const productionColumns = [
    {key:"label",label:hasLobMapping?"Account / line of business":"Account"},
    {key:"requiredHeadcount",label:"Required HC",format:count},
    {key:"productionActual",label:"Actual production",format:count},
    {key:"productionTarget",label:"Target production",format:count},
    {key:"attainmentRate",label:"Attainment",format:percent},
  ];

  return (
    <div className="space-y-4" aria-label="CD Collect report breakdown">
      <section className={`${panel} px-5 py-4`}>
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div className="flex items-start gap-3">
            <span className="rounded-lg bg-orange-50 p-2 text-sibs-orange"><ClipboardList size={18} aria-hidden="true"/></span>
            <div>
              <h3 className="font-extrabold text-sibs-primary">CD Collect · Operational overview</h3>
              <p className="mt-1 text-xs text-slate-600">
                {period === "weekly" ? "Weekly account report" : "Account report"} · Selected HRIS roster and recorded attendance.
              </p>
            </div>
          </div>
          <span className="inline-flex items-center gap-1 rounded-full border border-slate-200 px-3 py-1 text-xs font-bold text-slate-600">
            <Users size={13}/> {accountCount} CD Collect account{accountCount === 1 ? "" : "s"}
          </span>
        </div>
        {hasUnclassified && <p className="mt-3 text-xs text-slate-600">
          The general CD Collect account is shown as one total. IV / AR breakdown requires a verified line-of-business mapping.
        </p>}
      </section>
      <DataTable title="CD Collect · Headcount, attendance and absenteeism" columns={rosterColumns} rows={reportRows} />
      {hasProduction ? <DataTable title="CD Collect · Production and target attainment" columns={productionColumns} rows={reportRows} /> :
        <section className={`${panel} px-5 py-4`}>
          <h3 className="text-sm font-extrabold text-sibs-primary">Production and staffing targets</h3>
          <p className="mt-1 text-xs text-slate-600">Not connected. Required headcount, production actuals, targets and attainment need a verified source.</p>
        </section>}
      <section className={`${panel} px-5 py-4`}>
        <div className="flex items-center gap-2 font-extrabold text-sibs-primary">
          <BarChart3 size={16} aria-hidden="true"/> Report coverage
        </div>
        <ul className="mt-2 list-disc space-y-1 pl-5 text-xs leading-relaxed text-slate-600">
          {(collect.notes || []).map(note => <li key={note}>{note}</li>)}
        </ul>
      </section>
    </div>
  );
}
