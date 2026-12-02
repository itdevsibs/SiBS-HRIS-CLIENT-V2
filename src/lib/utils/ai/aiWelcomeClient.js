const SELF_PROMPTS = Object.freeze([
  "What is my profile?",
  "How was my attendance this month?",
  "What is my leave balance?",
  "What is my work schedule this week?",
]);

// Suggestions are a UI convenience, not an authorization decision.
// The backend continues to authorize every selected question independently.
export function getAiSuggestedPrompts(user = {}) {
  const prompts = [...SELF_PROMPTS];
  const tokenType = String(user?.tokenType ?? "").trim().toLowerCase();
  const role = String(user?.role ?? "").trim().toLowerCase();
  const access = Number(user?.adminAccess ?? user?.admin_access);
  if (tokenType !== "admin" || role === "employee") return prompts;

  if ([1, 2, 3, 6, 7].includes(access)) {
    prompts.push("Summarize the recent applicant leads.");
  }
  if ([2, 3, 5, 7, 8, 9, 10].includes(access)) {
    prompts.push("Show today's attendance in my department.");
  }
  return prompts;
}

function cleanName(value) {
  if (typeof value !== "string") return "";
  const name = value.trim().replace(/\s+/g, " ");
  const key = name.toLowerCase().replace(/[^a-z0-9]+/g, "");
  return !name || ["na", "none", "null", "undefined", "notapplicable"].includes(key) ? "" : name;
}

function firstNameValue(...values) {
  return values.map(cleanName).find(Boolean) || "";
}

function formatGivenName(value) {
  if (value !== value.toUpperCase() && value !== value.toLowerCase()) return value;
  return value.toLowerCase().replace(/(^|[\s'-])\p{L}/gu, letter => letter.toUpperCase());
}

export function getAiWelcomeName(user = {}, profile) {
  // An explicitly loaded profile takes precedence, including a cleared nickname.
  const preferred = profile !== undefined
    ? firstNameValue(profile?.preferredName, profile?.preferred_name, profile?.nickname)
    : firstNameValue(user?.preferredName, user?.preferred_name, user?.nickname);
  if (preferred) return preferred;

  const given = firstNameValue(user?.firstName, user?.firstname, user?.first_name, user?.gy_emp_fname);
  if (given) return formatGivenName(given);

  // Without structured given-name fields, avoid guessing which words are surnames.
  const fullName = firstNameValue(user?.displayName, user?.fullName, user?.full_name, user?.name);
  return fullName ? formatGivenName(fullName) : "there";
}

export function resolveAiWelcomeProfile(response, expectedSibsId) {
  if (response?.success !== true || !expectedSibsId) return undefined;
  if (response.data === null) return null;
  if (!response.data || typeof response.data !== "object") return undefined;
  const id = String(response.data.sibsId ?? response.data.sibs_id ?? "").trim();
  if (id !== String(expectedSibsId).trim()) return undefined;
  // Keep only the name field, not photo metadata or other profile information.
  if (!("preferredName" in response.data) && !("preferred_name" in response.data)) return undefined;
  return { preferredName: firstNameValue(response.data.preferredName, response.data.preferred_name) };
}
