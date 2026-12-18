export function cleanRole(value) {
  return String(value || "")
    .trim()
    .toLowerCase()
    .replace(/[\s-]+/g, "_");
}

export const ADMIN_ROLES = [
  "ta",
  "hr",
  "hr_admin",
  "finance",
  "manager",
  "wfm",
  "som",
  "executive",
  "super_admin",
];

export const ADMIN_ACCESS = {
  TA: 1,
  HR: 2,
  HR_ADMIN: 3,
  FINANCE: 4,
  MANAGER: 5,
  TEAM_LEADER: 8,
  WFM: 9,
  SOM: 10,
  EXECUTIVE: 6,
  SUPER_ADMIN: 7,
};

export const DASHBOARD_ACCESS = {
  SUPER_ADMIN: [ADMIN_ACCESS.SUPER_ADMIN],
  HR: [
    ADMIN_ACCESS.HR,
    ADMIN_ACCESS.HR_ADMIN,
    ADMIN_ACCESS.EXECUTIVE,
  ],
  TA: [
    ADMIN_ACCESS.TA,
  ],
  FINANCE: [ADMIN_ACCESS.FINANCE],
  OM: [ADMIN_ACCESS.MANAGER],
  TEAM_LEADER: [ADMIN_ACCESS.TEAM_LEADER],
  WFM: [ADMIN_ACCESS.WFM],
  SOM: [ADMIN_ACCESS.SOM],
  QDS: [],
};

export function getRawAdminAccess(user = {}) {
  const role = cleanRole(user?.role);
  if (role === "super_admin" || role === "superadmin") {
    return ADMIN_ACCESS.SUPER_ADMIN;
  }

  const access = Number(
    user?.adminAccess ??
      user?.admin_access ??
      user?.access ??
      user?.gy_user_access ??
      user?.gyUserAccess ??
      0,
  );

  return Number.isFinite(access) ? access : 0;
}

// BOD uses the existing Executive access level; the label does not grant access.
export function isBodAccountAccess(user = {}) {
  return getRawAdminAccess(user) === ADMIN_ACCESS.EXECUTIVE &&
    cleanRole(user?.account) === "bod";
}

export function getAdminAccess(user = {}) {
  const access = getRawAdminAccess(user);

  // Team Leaders (8) and WFM (9) keep Manager-compatible permissions for
  // existing modules. Their dedicated dashboards are resolved separately.
  if (access === 8 || access === 9) return ADMIN_ACCESS.MANAGER;

  return access;
}

export function getDefaultDashboardPath(user = {}) {
  const role = cleanRole(user?.role);

  if (role === "employee") return "/dashboard/employee";

  if (role === "super_admin" || role === "superadmin") {
    return "/dashboard/super-admin";
  }

  const rawAccess = getRawAdminAccess(user);
  if (role === "qds" || role === "quality_development_specialist") {
    return "/dashboard/qds";
  }
  if (rawAccess === ADMIN_ACCESS.TEAM_LEADER) {
    return "/dashboard/team-leader";
  }
  if (rawAccess === ADMIN_ACCESS.WFM || role === "wfm" || role === "workforce_management") {
    return "/dashboard/wfm";
  }
  if (
    rawAccess === ADMIN_ACCESS.FINANCE ||
    role === "finance" ||
    role === "finance_admin"
  ) {
    return "/dashboard/finance";
  }
  if (
    rawAccess === ADMIN_ACCESS.SOM ||
    role === "som" ||
    role === "senior_operations_manager"
  ) {
    return "/dashboard/som";
  }

  const access = getAdminAccess(user);

  if (DASHBOARD_ACCESS.SUPER_ADMIN.includes(access)) {
    return "/dashboard/super-admin";
  }
  if (
    ["hr", "hr_admin", "executive"].includes(role) ||
    DASHBOARD_ACCESS.HR.includes(access)
  ) {
    return "/dashboard/admin";
  }
  if (
    role === "ta" ||
    role === "talent_acquisition" ||
    DASHBOARD_ACCESS.TA.includes(access)
  ) {
    return "/recruitment/ta-dashboard";
  }
  if (
    ["om", "manager"].includes(role) ||
    DASHBOARD_ACCESS.OM.includes(access)
  ) {
    return "/recruitment/om-dashboard";
  }

  return "/employee";
}

export const EMPLOYEE_ALLOWED_PATHS = [
  "/dashboard/employee",
  // IT and TA/HR employees may access their assigned support queues while
  // signed in to the Employee portal. HelpdeskSupportPage and the backend
  // support-access endpoint enforce category-specific authorization.
  "/helpdesk/it-support",
  "/helpdesk/ta-hr-concerns",
  "/attendance",
  "/leaves",
  "/profile",
  "/profile/user",
  "/schedule",
  "/resignation",
  "/trainee-learning",
];

export const ACCESS_RULES = [
  {
    paths: [
      "/recruitment/qds-dashboard",
      "/dashboard/qds",
    ],
    roles: ["qds", "quality_development_specialist"],
  },
  {
    paths: ["/dashboard/finance"],
    roles: ["finance", "finance_admin"],
    adminAccess: [ADMIN_ACCESS.FINANCE],
  },
  {
    paths: ["/dashboard/wfm"],
    roles: ["wfm", "workforce_management", "workforce_manager"],
  },
  {
    paths: ["/dashboard/som"],
    roles: ["som", "senior_operations_manager"],
    adminAccess: [ADMIN_ACCESS.SOM],
  },
  {
    paths: ["/dashboard/super-admin"],
    roles: ["super_admin"],
    adminAccess: [ADMIN_ACCESS.SUPER_ADMIN],
  },
  {
    paths: ["/dashboard/admin"],
    roles: ["hr", "hr_admin", "executive", "super_admin"],
    adminAccess: [
      ADMIN_ACCESS.HR,
      ADMIN_ACCESS.HR_ADMIN,
      ADMIN_ACCESS.EXECUTIVE,
      ADMIN_ACCESS.SUPER_ADMIN,
    ],
  },
  {
    paths: ["/recruitment/ta-dashboard"],
    roles: ["ta", "executive", "super_admin"],
    adminAccess: [
      ADMIN_ACCESS.TA,
      ADMIN_ACCESS.EXECUTIVE,
      ADMIN_ACCESS.SUPER_ADMIN,
    ],
  },
  {
    paths: ["/recruitment/om-dashboard"],
    roles: ["manager", "executive", "super_admin"],
    adminAccess: [
      ADMIN_ACCESS.MANAGER,
      ADMIN_ACCESS.EXECUTIVE,
      ADMIN_ACCESS.SUPER_ADMIN,
    ],
  },
  {
    paths: ["/resignees", "/resignee"],
    roles: ["ta", "talent_acquisition", "hr", "hr_admin", "finance", "finance_admin", "som", "senior_operations_manager", "executive", "super_admin"],
    adminAccess: [1, 2, 3, 4, 6, 7, 10],
  },
  {
    paths: ["/employee", "/employee/employee-data"],
    roles: [
      "ta",
      "hr",
      "hr_admin",
      "finance",
      "manager",
      "som",
      "executive",
      "super_admin",
    ],
  },
  {
    paths: [
      "/attendance",
      "/leaves",
      "/attrition",
      "/requisitions",
      "/resignation",
      "/schedule",
      "/profile/user",
    ],
    roles: [
      "employee",
      "ta",
      "hr",
      "hr_admin",
      "finance",
      "manager",
      "som",
      "executive",
      "super_admin",
    ],
  },
  {
    paths: [
      "/recruitment/workforce-hiring-overview",
      "/recruitment/workforce-hiring-plan",
    ],
    roles: [
      "ta",
      "hr",
      "hr_admin",
      "finance",
      "manager",
      "team_leader",
      "team_leaders",
      "tl",
      "wfm",
      "som",
      "executive",
      "super_admin",
    ],
    adminAccess: [1, 2, 3, 4, 5, 6, 7, 8, 9, 10],
  },
  {
    paths: [
      "/recruitment/hiring-needs",
      "/recruitment/weekly-reports",
      "/recruitment/attrition-reports",
    ],
    roles: [
      "ta",
      "hr",
      "hr_admin",
      "manager",
      "som",
      "executive",
      "super_admin",
    ],
  },
  {
    paths: ["/recruitment/id-creation-tracker"],
    roles: ["ta", "talent_acquisition", "hr", "hr_admin", "executive", "super_admin"],
    adminAccess: [1, 2, 3, 6, 7],
  },
  {
    paths: ["/recruitment/public-assessment"],
    roles: ["ta", "hr", "hr_admin", "super_admin"],
    adminAccess: [1, 2, 3, 7],
  },
  {
    paths: ["/users", "/settings/users", "/settings/user-settings"],
    roles: ["super_admin"],
  },
  {
    paths: [
      "/recruitment/job-description",
      "/recruitment/available-positions",
      "/recruitment/sourcing-analytics",
      "/recruitment/talent-pool",
      "/recruitment/candidate-pipeline",
      "/recruitment/offers",
      "/recruitment/onboarding",
      "/recruitment/new-hire-orientation",
      "/recruitment/esep-coaching",
      "/recruitment/trainer-monitoring",
      "/trainee-learning",
      "/recruitment/action-items",
      "/recruitment/candidate-experience",
      "/recruitment/final-interview-form",
      "/settings",
      "/settings/overview",
      "/settings/recruitment",
      "/settings/recruitment-settings",
    ],
    roles: ["ta", "hr", "hr_admin", "executive", "super_admin", "qds", "quality_development_specialist"],
  },
  {
    paths: ["/email-logs", "/reports", "/analytics"],
    roles: [
      "ta",
      "hr",
      "hr_admin",
      "finance",
      "manager",
      "som",
      "executive",
      "super_admin",
    ],
  },
  {
    paths: ["/costs", "/payroll"],
    roles: [
      "finance",
      "hr_admin",
      "manager",
      "som",
      "executive",
      "super_admin",
    ],
  },
  {
    paths: ["/departments", "/locations"],
    roles: [
      "finance",
      "finance_admin",
      "hr_admin",
      "manager",
      "som",
      "executive",
      "super_admin",
    ],
  },
];

export function pathMatches(pathname, path) {
  return pathname === path || pathname.startsWith(`${path}/`);
}

export function isEmployeeAllowedPath(pathname) {
  return EMPLOYEE_ALLOWED_PATHS.some((path) => pathMatches(pathname, path));
}

export function canAccessPath(user, pathname) {
  if (!user) return false;

  const role = cleanRole(user?.role);
  const rawAccess = getRawAdminAccess(user);

  // Switching to Employee mode does not erase a user's assigned admin access.
  // Route permissions must follow the active session role, not dormant access.
  if (role === "employee") {
    return isEmployeeAllowedPath(pathname);
  }

  if (pathMatches(pathname, "/recruitment/hiring-trackers")) {
    return [1, 2, 3, 6, 7].includes(rawAccess);
  }

  if (pathMatches(pathname, "/hr-master-folder")) {
    return [1, 2, 3, 6, 7].includes(rawAccess);
  }

  if (pathMatches(pathname, "/insights")) {
    if (pathMatches(pathname, "/insights/medical")) return [2, 3, 7].includes(rawAccess);
    return [1, 2, 3, 7, 10].includes(rawAccess);
  }

  if (pathMatches(pathname, "/dashboard/finance")) {
    return (
      rawAccess === ADMIN_ACCESS.FINANCE ||
      ["finance", "finance_admin"].includes(role)
    );
  }

  if (pathMatches(pathname, "/dashboard/team-leader")) {
    return rawAccess === ADMIN_ACCESS.TEAM_LEADER;
  }

  if (pathMatches(pathname, "/dashboard/wfm")) {
    return (
      rawAccess === ADMIN_ACCESS.WFM ||
      ["wfm", "workforce_management", "workforce_manager"].includes(role)
    );
  }

  if (pathMatches(pathname, "/dashboard/som")) {
    return (
      rawAccess === ADMIN_ACCESS.SOM ||
      ["som", "senior_operations_manager"].includes(role)
    );
  }

  if (
    pathMatches(pathname, "/dashboard/qds") ||
    pathMatches(pathname, "/recruitment/qds-dashboard")
  ) {
    return ["qds", "quality_development_specialist"].includes(role);
  }

  // Finance (canonical admin_access = 4) can view organization and office
  // location directories. Create/edit permissions stay backend-enforced.
  if (
    rawAccess === ADMIN_ACCESS.FINANCE &&
    (pathMatches(pathname, "/departments") ||
      pathMatches(pathname, "/locations"))
  ) {
    return true;
  }

  if (
    pathMatches(pathname, "/recruitment/om-dashboard") &&
    [ADMIN_ACCESS.WFM, ADMIN_ACCESS.SOM].includes(rawAccess)
  ) {
    return false;
  }

  const matchedRule = ACCESS_RULES.find((rule) =>
    rule.paths.some((path) => pathMatches(pathname, path)),
  );

  if (!matchedRule) {
    return true;
  }

  if (Array.isArray(matchedRule.adminAccess)) {
    const access = getAdminAccess(user);

    if (access) return matchedRule.adminAccess.includes(access);
  }

  return matchedRule.roles.includes(role);
}

export function canAccessMenuItem(user, item) {
  if (!item?.allowedRoles) return true;

  const role = cleanRole(user?.role);

  return item.allowedRoles.includes(role);
}
