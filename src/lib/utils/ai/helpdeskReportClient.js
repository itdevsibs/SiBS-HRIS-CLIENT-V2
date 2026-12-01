// Presentation only. Do not query tickets or infer a concern from the AI reply.
// The current API's authorized report/capability result is the only source.
const ISSUE_MISSING = "No verified issue text available";
const ISSUE_OLD_SCHEMA = "Main issue was not supplied by the server. Run a new report after updating the server.";
const own = (obj, key) => Object.prototype.hasOwnProperty.call(obj || {}, key);
const issueText = (value) => typeof value === "string" && value.trim() ? value.trim() : null;
const categoryKey = (value) => {
  const key = String(value ?? "").trim().toUpperCase();
  return key === "IT SUPPORT" || key === "IT" ? "IT" : key === "TA/HR CONCERNS" || key === "TA_HR" ? "TA_HR" : null;
};
const samePeriod = (a, b) => Boolean(a?.dateFrom && a?.dateTo && a.dateFrom === b?.dateFrom && a.dateTo === b?.dateTo);

export function normalizeHelpdeskReport(report, capabilityResult = null) {
  if (report?.version !== "1.0" || report.domain !== "helpdesk" || !Array.isArray(report.sections)) return report;
  const data = capabilityResult?.data;
  const cases = capabilityResult?.capability === "get_helpdesk_summary" &&
    ["success", "partial"].includes(capabilityResult.status) &&
    samePeriod(report.source?.period, data?.period) && Array.isArray(data?.cases) ? data.cases : [];
  return {
    ...report,
    sections: report.sections.map(section => {
      const table = section?.table;
      if (section.id !== "helpdesk-cases" || section.type !== "table" || !Array.isArray(table?.columns) || !Array.isArray(table?.rows)) return section;
      const columns = table.columns.filter(col => col.key !== "issue");
      const caseIndex = columns.findIndex(col => col.key === "caseCode");
      columns.splice(caseIndex + 1, 0, { key: "issue", label: "Main Issue" });
      const rows = table.rows.map(row => {
        const category = categoryKey(row.category);
        const matching = row.caseCode && category ? cases.filter(c => c.caseCode === row.caseCode && categoryKey(c.category) === category) : [];
        const current = matching.length === 1 ? matching[0] : null;
        // Use only a uniquely matched case in this very response, not old chat history.
        const original = issueText(row.issue);
        const evidence = issueText(current?.issue);
        const issue = original && original !== ISSUE_MISSING && original !== ISSUE_OLD_SCHEMA ? original
          : evidence || (own(row, "issue") && original !== ISSUE_OLD_SCHEMA || own(current, "issue") || report.caseIssueSchema === 1 ? ISSUE_MISSING : ISSUE_OLD_SCHEMA);
        return { ...row, issue };
      });
      return { ...section, table: { ...table, columns, rows } };
    }),
  };
}
