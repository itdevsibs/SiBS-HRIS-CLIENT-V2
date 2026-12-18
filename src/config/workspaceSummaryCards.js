// Only the requested HR workspaces. Other recruitment and dashboard routes
// retain their metrics. Segment boundaries prevent unintended prefix matches.
const WORKSPACE_ROOTS = [
  "/employee-records",
  "/employee-engagement",
  "/employee-relations",
];

const ONBOARDING_PAGES = new Set([
  "/recruitment/onboarding",
  "/recruitment/esep-coaching",
  "/recruitment/trainer-monitoring",
]);

export function hidesWorkspaceSummaryCards(pathname = "") {
  const path = String(pathname ?? "").trim().split(/[?#]/, 1)[0]
    .replace(/\/+$/, "").toLowerCase();
  return ONBOARDING_PAGES.has(path) || WORKSPACE_ROOTS.some(
    (root) => path === root || path.startsWith(root + "/"),
  );
}
