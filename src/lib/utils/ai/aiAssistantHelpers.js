function cleanText(value, maxLength = 4000) {
  return String(value ?? "").trim().slice(0, maxLength);
}

function normalizeList(value) {
  const items = Array.isArray(value) ? value : value == null ? [] : [value];

  return items
    .map((item) => cleanText(item, 1000))
    .filter(Boolean)
    .slice(0, 10);
}

// Carry only the identity reference from a single-person structured report.
// This is a query hint, not an authorization token or cached attendance data.
export function getEmployeeConversationReference(message) {
  if (message?.role !== "assistant") return null;
  const capability = message.actualCapability;
  if (!["search_employee_directory", "get_named_employee_attendance"].includes(capability)) return null;
  const report = message.report;
  const isSearch = capability === "search_employee_directory";
  const sectionId = isSearch ? "employee-search-matches" : "selected-employee-attendance";
  const rows = report?.sections?.find(section => section.id === sectionId)?.table?.rows;
  const total = report?.metrics?.find(metric => metric.id === "active-employees")?.value;
  if (report?.source?.verified !== true || !Array.isArray(rows) || rows.length !== 1 || (isSearch && total !== 1)) {
    return isSearch ? { kind: "unresolved" } : null;
  }
  const query = rows[0]?.sibsId;
  if (typeof query !== "string" || !/^\d{1,32}$/.test(query)) return isSearch ? { kind: "unresolved" } : null;
  const name = cleanText(rows[0]?.fullName, 150);
  return { kind: "single", query, ...(name ? { name } : {}) };
}

export function buildConversationPayload(messages = []) {
  if (!Array.isArray(messages)) return [];

  return messages
    .map((message) => ({
      role: message?.role === "assistant" ? "assistant" : message?.role === "user" ? "user" : "",
      content: cleanText(message?.content, 4000),
      ...(getEmployeeConversationReference(message) ? { employeeReference: getEmployeeConversationReference(message) } : {}),
    }))
    .filter((message) => message.role && message.content)
    .slice(-10);
}

export function normalizeAiAnswerPayload(payload = {}) {
  return {
    answer: cleanText(payload?.answer, 12000),
    highlights: normalizeList(payload?.highlights),
    risks: normalizeList(payload?.risks),
    recommendations: normalizeList(payload?.recommendations),
    toolsUsed: normalizeList(payload?.toolsUsed),
    conversationId: cleanText(payload?.conversationId, 64),
    modelName: cleanText(payload?.modelName, 120),
  };
}

export function getAiErrorMessage(error) {
  return (
    cleanText(error?.response?.data?.message, 500) ||
    cleanText(error?.response?.data?.error, 500) ||
    cleanText(error?.message, 500) ||
    "SiBS AI could not complete the request. Please try again."
  );
}
