// A completed, verified department directory is the single visible roster.
// Hermes still generates a response; this is presentation only. Never suppress
// conversational replies, unsupported lookups, or reports without a valid card.
export function shouldRenderHermesNarrative(report, status = "completed") {
  return !(status === "completed" && report?.version === "1.0" &&
    report.domain === "department_roster" && report.source?.verified === true &&
    typeof report.title === "string" && report.title.trim() &&
    Array.isArray(report.metrics) && report.metrics.some(metric => metric.id === "active-employees" && Number.isInteger(metric.value)) &&
    Array.isArray(report.sections));
}
