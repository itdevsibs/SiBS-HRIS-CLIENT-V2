// Completed, verified structured cards already contain every official fact.
// Avoid repeating long benefit/roster paragraphs inside the narrow chat drawer.
// Do not hide narrative for incomplete, unverified or ineligible reports.
export function shouldRenderHermesNarrative(report, status = "completed") {
  if (status !== "completed" || report?.version !== "1.0" || report.source?.verified !== true) {
    return true;
  }

  if (report.domain === "chwcp" && report.source?.scope === "Authenticated employee only" &&
    Array.isArray(report.sections) &&
    ["chwcp-shared", "chwcp-personal"].every((id) =>
      report.sections.some((section) => section.id === id &&
        (section.coverageItems?.length > 0 || section.table?.rows?.length > 0)))) {
    return false;
  }

  return !(report.domain === "department_roster" &&
    typeof report.title === "string" && report.title.trim() &&
    Array.isArray(report.metrics) &&
    report.metrics.some((metric) => metric.id === "active-employees" && Number.isInteger(metric.value)) &&
    Array.isArray(report.sections));
}
