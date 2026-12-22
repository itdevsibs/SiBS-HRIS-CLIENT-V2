// The actual Sidebar publishes only its currently visible links. No copied
// role/permission table: newly added sidebar modules appear automatically.
const empty = Object.freeze({ scope: "", items: [], signature: "" });
let snapshot = empty;
const listeners = new Set();

export function globalSearchScope(user) {
  const id = [user?.sibsId, user?.sibs_id, user?.gy_user_code, user?.gy_emp_code, user?.userCode, user?.username, user?.id, user?.email]
    .map(value => String(value ?? "").trim()).find(Boolean) || "";
  if (!id) return "";
  return JSON.stringify([id, user?.role ?? "", user?.tokenType ?? "", user?.adminAccess ?? user?.admin_access ?? user?.access ?? user?.gy_user_access ?? ""]);
}
export const getGlobalSearchNavigation = () => snapshot;
export const subscribeGlobalSearchNavigation = (listener) => {
  listeners.add(listener);
  return () => listeners.delete(listener);
};
export function publishGlobalSearchNavigation(scope, serializedItems) {
  const signature = scope + "|" + serializedItems;
  if (signature === snapshot.signature) return;
  const items = scope ? JSON.parse(serializedItems) : [];
  snapshot = { scope, items, signature };
  listeners.forEach((listener) => listener());
}
export function collectGlobalSearchNavigation(core, groups, getVisibleItems, coreGroup) {
  const result = [];
  const add = (item, group) => {
    const path = item?.to || item?.path;
    if (typeof path !== "string" || !path.startsWith("/") || path.startsWith("//")) return;
    const label = String(item.name || item.label || "").trim();
    if (label) result.push({ label, group, path });
  };
  getVisibleItems(core).forEach((item) => add(item, coreGroup));
  groups.forEach((group) => getVisibleItems(group.items).forEach((item) => add(item, group.name)));
  return [...new Map(result.map((item) => [item.path, item])).values()];
}

export const normalizeGlobalSearchText = (value) => String(value ?? "")
  .normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase()
  .replace(/[^\p{L}\p{N}]+/gu, " ").trim();

const aliases = {
  "/employee": ["employees", "staff", "employee directory", "employee records"],
  "/attendance": ["timekeeping", "DTR", "Kronos", "my attendance", "time and attendance"],
  "/leaves": ["leave credits", "leave requests", "my leaves"],
  "/recruitment/job-description": ["JD", "job descriptions", "job roles"],
  "/recruitment/available-positions": ["jobs", "vacancies", "hiring", "open positions"],
  "/recruitment/hiring-trackers/mabini": ["onsite hiring", "job fair", "Mabini applicants"],
  "/recruitment/hiring-trackers/shared-services": ["support shared services applicants", "internal promotion", "external hiring"],
  "/recruitment/new-hire-orientation": ["NHO", "new hires"],
  "/recruitment/candidate-pipeline": ["candidate stages", "applicant pipeline"],
  "/insights/timekeeping?view=hr-reports": ["CD Collect", "HR reports", "automation", "absenteeism", "payroll cutoff", "reporting"],
  "/employee-records/statutory-backlogs": ["TIN", "BIR backlogs", "PHIC", "PhilHealth", "statutory coverage"],
  "/employee-records/coe-requests": ["Certificate of Employment", "document requisition", "COE"],
  "/employee-records/coe-formats": ["Certificate of Employment templates", "COE"],
  "/employee-records/contracts/files": ["NOSA", "employment contracts"],
  "/employee-records/lockers": ["locker assignment", "lockers management"],
  "/employee-relations/er-violations": ["ER", "disciplinary case", "violation", "employee concerns"],
  "/employee-relations/forced-leave": ["forced leave", "reinstatement"],
  "/employee-engagement/retention-program": ["activity", "event", "participants", "employee engagement"],
  "/settings/recruitment/question-bank": ["CSR Fit", "assessment admin", "assessment questions", "online assessment"],
  "/settings/recruitment/holidays": ["Kronos holidays", "legal holiday", "special holiday"],
  "/settings/recruitment/orientation": ["NHO deck", "orientation PPT", "quiz"],
  "/hr-master-folder": ["documents", "forms", "templates", "HR master folder"],
};

export function buildGlobalSearchModules(sidebarItems, settingsItems = []) {
  const items = [...sidebarItems, ...settingsItems].map((item) => ({
    ...item, type: "module",
    description: item.description || item.group,
    keywords: [...(item.keywords || []), ...(aliases[item.path] || []), item.path.replaceAll("/", " ")],
  }));
  return [...new Map(items.map(item => [item.path, item])).values()];
}
export function scoreGlobalSearchModule(item, query) {
  const q = normalizeGlobalSearchText(query);
  if (!q) return Infinity;
  const label = normalizeGlobalSearchText(item.label);
  const keywords = (item.keywords || []).map(normalizeGlobalSearchText);
  const group = normalizeGlobalSearchText(item.group);
  const description = normalizeGlobalSearchText(item.description);
  if (label === q) return 0;
  if (label.startsWith(q)) return 1;
  if (keywords.includes(q)) return 2;
  if (keywords.some(k => k.startsWith(q))) return 3;
  if (label.includes(q)) return 4;
  if (keywords.some(k => k.includes(q))) return 5;
  const tokens = q.split(" ");
  if (tokens.every(t => (label + " " + keywords.join(" ") + " " + group + " " + description).includes(t))) return 6;
  return Infinity;
}
