function isVisibleToAccess(item, adminAccess) {
  return !item.allowedUsers || item.allowedUsers.includes(adminAccess);
}

export function getVisibleSidebarGroups(groups, adminAccess) {
  return groups
    .map((group) => ({
      ...group,
      items: group.items.filter((item) => isVisibleToAccess(item, adminAccess)),
    }))
    .filter((group) => group.items.length > 0);
}

export function isSidebarMenuItemActive(item, pathname) {
  return [item.path, ...(item.activePaths || [])].some(
    (path) => pathname === path || pathname.startsWith(`${path}/`),
  );
}

export function isSidebarGroupActive(group, pathname) {
  if (group.id === "settings" && (pathname === "/settings" || pathname.startsWith("/settings/"))) {
    return true;
  }
  return group.items.some((item) => isSidebarMenuItemActive(item, pathname));
}

export function hasSidebarGroupAttention(group, notifications = {}) {
  return group.items.some((item) => {
    if (String(item.badge || "").trim()) return true;

    const notification =
      notifications[item.alertNotificationKey] ||
      notifications[item.notificationKey];

    return Number(notification?.count || 0) > 0;
  });
}

export function isSidebarGroupOpen(
  group,
  pathname,
  openGroupIds = {},
  closedActiveGroup = null,
) {
  if (!isSidebarGroupActive(group, pathname)) {
    return Boolean(openGroupIds[group.id]);
  }

  return !(
    closedActiveGroup?.groupId === group.id &&
    closedActiveGroup?.pathname === pathname
  );
}
