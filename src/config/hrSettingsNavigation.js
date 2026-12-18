import { cleanRole, getRawAdminAccess, pathMatches } from "./accessControl.js";

// These are the existing HR workspace destinations, not new copies of pages.
export const HR_SETTINGS_GROUPS = [
  {
    key: "employee-records",
    label: "Employee Records",
    items: [
      { label: "COE Request Tracker", path: "/employee-records/coe-requests", icon: "ClipboardCheck" },
      { label: "COE Formats", path: "/employee-records/coe-formats", icon: "FileText" },
      { label: "Lockers Tracker", path: "/employee-records/lockers", icon: "FolderLock" },
      { label: "BIR 2316 Folder", path: "/employee-records/bir-2316", icon: "FolderLock" },
      { label: "Statutory Backlogs", path: "/employee-records/statutory-backlogs", icon: "FileClock" },
      { label: "BIR ORUS Reference Guide", path: "/employee-records/bir-orus-guide", icon: "BookOpen" },
      { label: "HRIS Credentials (Format)", path: "/employee-records/hris-credentials-format", icon: "FileText" },
      { label: "Blue Box Tracker", path: "/employee-records/blue-box", icon: "Gift" },
      { label: "Front Desk Files", path: "/employee-records/front-desk-files", icon: "FolderOpen" },
      { label: "Contract Progression Updates", path: "/employee-records/contracts/progression", icon: "ClipboardCheck" },
      { label: "Contracts / NOSA Files", path: "/employee-records/contracts/files", icon: "FolderOpen" },
      { label: "Offboarding Files", path: "/employee-records/offboarding/files", icon: "FolderOpen" },
    ],
  },
  {
    key: "employee-engagement",
    label: "Employee Engagement",
    items: [
      { label: "Employee Retention Program", path: "/employee-engagement/retention-program", icon: "HeartHandshake" },
    ],
  },
  {
    key: "employee-relations",
    label: "Employee Relations",
    items: [
      { label: "ER Templates", path: "/employee-relations/er-templates", icon: "FileText" },
      { label: "ER Violation Tracker", path: "/employee-relations/er-violations", icon: "AlertTriangle" },
      { label: "Forced Leave Tracker", path: "/employee-relations/forced-leave", icon: "ClipboardList" },
    ],
  },
];

export const HR_SETTINGS_MODULE_PATHS = HR_SETTINGS_GROUPS.flatMap((group) =>
  group.items.map((item) => item.path),
);

export function getHrSettingsGroup(pathname = "") {
  return HR_SETTINGS_GROUPS.find((group) =>
    group.items.some((item) => pathMatches(pathname, item.path)),
  ) || null;
}

export function canViewHrSettingsGroups(user) {
  // Preserve the previous sidebar's HR / HR Admin / Super Admin visibility.
  return Boolean(user) &&
    cleanRole(user.role) !== "employee" &&
    [2, 3, 7].includes(getRawAdminAccess(user));
}
