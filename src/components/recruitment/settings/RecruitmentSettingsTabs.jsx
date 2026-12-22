import React, { useCallback, useEffect, useId, useLayoutEffect, useRef, useState } from "react";
import { Link, useLocation } from "react-router-dom";
import {
  AlertTriangle, BookOpen, ChevronDown, ChevronLeft, ChevronRight, ClipboardCheck, ClipboardList,
  FileClock, FileText, FolderLock, FolderOpen, Gift, HeartHandshake, ShieldCheck,
} from "lucide-react";
import DropdownPortal from "../../ui/DropdownPortal";
import { useUser } from "../../../services/context/UserContext";
import { pathMatches } from "../../../config/accessControl";
import {
  HR_SETTINGS_GROUPS, canViewHrSettingsGroups, getHrSettingsGroup,
} from "../../../config/hrSettingsNavigation";
import { RECRUITMENT_TABS, canViewRecruitmentQuestionBank } from "./recruitmentSettingsConstants";

const GROUP_ICONS = {
  "employee-records": FolderOpen,
  "employee-engagement": HeartHandshake,
  "employee-relations": ShieldCheck,
};

const ITEM_ICONS = {
  AlertTriangle, BookOpen, ClipboardCheck, ClipboardList, FileClock,
  FileText, FolderLock, FolderOpen, Gift, HeartHandshake,
};

// Match the existing Applicant Pipeline / StatusFilterTabs styling while
// retaining native navigation links and portal-based dropdown triggers.
function tabClass(isActive, isOpen = false) {
  return `relative inline-flex h-8.5 2xl:h-9 shrink-0 items-center gap-1.5 2xl:gap-2 px-3.5 2xl:px-4 sibs-text-micro font-extrabold uppercase tracking-wide transition-colors focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-sibs-orange ${
    isActive
      ? "rounded-t-xl bg-white text-sibs-navy"
      : isOpen
        ? "rounded-t-xl bg-white/60 text-sibs-navy"
        : "text-sibs-muted hover:text-sibs-navy"
  }`;
}

function ActiveIndicator() {
  return <span aria-hidden="true" className="pointer-events-none absolute bottom-0 left-0 right-0 h-0.5 bg-sibs-orange" />;
}

function HrSettingsDropdown({ group, isActive, pathname, isOpen, onToggle, onClose, activeTabRef }) {
  const anchorRef = useRef(null);
  const menuId = useId();
  const Icon = GROUP_ICONS[group.key];
  const selectedItem = group.items.find((item) => pathMatches(pathname, item.path));

  const assignAnchor = useCallback((node) => {
    anchorRef.current = node;
    if (isActive) activeTabRef.current = node;
  }, [activeTabRef, isActive]);

  const handleClose = useCallback((event) => {
    onClose();
    if (event?.key === "Escape") anchorRef.current?.focus();
  }, [onClose]);

  const focusMenuLink = useCallback((node) => {
    if (node && isOpen) node.focus({ preventScroll: true });
  }, [isOpen]);

  return (
    <>
      <button
        ref={assignAnchor}
        type="button"
        aria-expanded={isOpen}
        aria-controls={isOpen ? menuId : undefined}
        aria-current={isActive ? "true" : undefined}
        onClick={onToggle}
        className={tabClass(isActive, isOpen)}
      >
        <Icon size={13.5} aria-hidden="true"
          className={`shrink-0 transition-colors ${isActive ? "text-sibs-orange" : "text-sibs-faint"}`} />
        <span className="whitespace-nowrap">{group.label}</span>
        <ChevronDown size={13} aria-hidden="true"
          className={`shrink-0 transition-transform ${isActive ? "text-sibs-orange" : "text-sibs-faint"} ${isOpen ? "rotate-180" : ""}`} />
        {isActive && <ActiveIndicator />}
      </button>
      <DropdownPortal open={isOpen} anchorRef={anchorRef} onClose={handleClose}
        width={300} matchAnchorWidth={false} maxHeight={460}>
        <div id={menuId} aria-label={group.label}
          className="max-h-[var(--dropdown-max-height)] overflow-y-auto p-1.5">
          {group.items.map((item, index) => {
            const ItemIcon = ITEM_ICONS[item.icon];
            const selected = selectedItem?.path === item.path;
            return (
              <Link
                key={item.path}
                ref={selected || (!selectedItem && index === 0) ? focusMenuLink : undefined}
                to={item.path}
                aria-current={selected ? "page" : undefined}
                onClick={onClose}
                tabIndex={isOpen ? undefined : -1}
                className={`flex min-h-9 items-center gap-2.5 rounded-lg px-3 py-2 text-xs font-semibold focus-visible:outline-2 focus-visible:outline-sibs-orange ${
                  selected
                    ? "bg-sibs-navy text-white"
                    : "text-sibs-secondary hover:bg-slate-100 hover:text-sibs-navy"
                }`}
              >
                <ItemIcon size={15} strokeWidth={2} aria-hidden="true"
                  className={`shrink-0 ${selected ? "text-sibs-orange" : "text-sibs-muted"}`} />
                <span>{item.label}</span>
              </Link>
            );
          })}
        </div>
      </DropdownPortal>
    </>
  );
}

function RecruitmentSettingsTabs({ activeTab = "Overview", onTabChange }) {
  const { pathname } = useLocation();
  const { user } = useUser() || {};
  const activeTabRef = useRef(null);
  const navRef = useRef(null);
  const scrollRef = useRef(null);
  const stripRef = useRef(null);
  const scrollId = useId();
  const [scrollState, setScrollState] = useState({ overflow: false, left: false, right: false });
  const [openGroup, setOpenGroup] = useState(null);
  const selectedGroup = getHrSettingsGroup(pathname);
  const showHrGroups = canViewHrSettingsGroups(user);
  const showQuestionBank = canViewRecruitmentQuestionBank(user);

  const closeGroup = useCallback(() => setOpenGroup(null), []);

  const updateScrollState = useCallback(() => {
    const nav = navRef.current;
    const viewport = scrollRef.current;
    const strip = stripRef.current;
    if (!nav || !viewport || !strip) return;

    // Compare the full tab strip against the navigation width, not the
    // narrower viewport reserved for the arrow buttons.
    const overflow = strip.scrollWidth > nav.clientWidth + 1;
    const max = Math.max(0, viewport.scrollWidth - viewport.clientWidth);
    const next = {
      overflow,
      left: overflow && viewport.scrollLeft > 1,
      right: overflow && viewport.scrollLeft < max - 1,
    };
    setScrollState((previous) =>
      previous.overflow === next.overflow &&
      previous.left === next.left &&
      previous.right === next.right ? previous : next,
    );
  }, []);

  useLayoutEffect(() => {
    const viewport = scrollRef.current;
    if (!viewport) return;
    updateScrollState();

    const observer = typeof ResizeObserver !== "undefined"
      ? new ResizeObserver(updateScrollState)
      : null;
    for (const node of [navRef.current, viewport, stripRef.current]) {
      if (node) observer?.observe(node);
    }
    window.addEventListener("resize", updateScrollState);

    // A standard desktop mouse sends vertical wheel deltas. Convert those
    // to horizontal scrolling only while the tab strip can move in that
    // direction. Native trackpad/touch scrolling and page scroll still work.
    const handleWheel = (event) => {
      if (event.ctrlKey || event.defaultPrevented ||
          Math.abs(event.deltaX) >= Math.abs(event.deltaY) || !event.deltaY) return;
      const max = Math.max(0, viewport.scrollWidth - viewport.clientWidth);
      if (max <= 1) return;
      const scale = event.deltaMode === 1 ? 16 : event.deltaMode === 2 ? viewport.clientWidth : 1;
      const target = Math.max(0, Math.min(max, viewport.scrollLeft + event.deltaY * scale));
      if (target === viewport.scrollLeft) return;
      event.preventDefault();
      closeGroup();
      viewport.scrollLeft = target;
      updateScrollState();
    };
    viewport.addEventListener("wheel", handleWheel, { passive: false });

    return () => {
      observer?.disconnect();
      window.removeEventListener("resize", updateScrollState);
      viewport.removeEventListener("wheel", handleWheel);
    };
  }, [closeGroup, updateScrollState, showHrGroups, showQuestionBank]);

  // The controls change the available space; measure again after their
  // visibility changes, even in browsers without ResizeObserver.
  useLayoutEffect(() => {
    updateScrollState();
  }, [scrollState.overflow, updateScrollState]);

  const scrollTabs = useCallback((direction) => {
    const viewport = scrollRef.current;
    if (!viewport) return;
    closeGroup();
    const distance = Math.max(120, Math.round(viewport.clientWidth * 0.65));
    const reduceMotion = window.matchMedia?.("(prefers-reduced-motion: reduce)")?.matches;
    viewport.scrollBy({
      left: direction * distance,
      behavior: reduceMotion ? "auto" : "smooth",
    });
  }, [closeGroup]);

  useEffect(() => {
    closeGroup();
    const activeNode = activeTabRef.current;
    if (activeNode?.scrollIntoView) {
      activeNode.scrollIntoView({ block: "nearest", inline: "nearest" });
    }
  }, [pathname, activeTab, closeGroup, showHrGroups, showQuestionBank]);

  return (
    <nav
      ref={navRef}
      aria-label="Recruitment Settings"
      className="flex w-full min-w-0 items-end overflow-hidden rounded-[14px] border border-sibs-border bg-sibs-surface shadow-xs font-jakarta"
    >
      {scrollState.overflow && (
        <button
          type="button"
          aria-label="Scroll tabs left"
          aria-controls={scrollId}
          title="Scroll tabs left"
          disabled={!scrollState.left}
          onClick={() => scrollTabs(-1)}
          className="flex h-8.5 2xl:h-9 w-9 shrink-0 items-center justify-center border-r border-sibs-border text-sibs-navy hover:bg-white hover:text-sibs-orange focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-sibs-orange disabled:cursor-default disabled:text-sibs-faint disabled:opacity-45"
        >
          <ChevronLeft size={17} aria-hidden="true" />
        </button>
      )}
      <div
        id={scrollId}
        ref={scrollRef}
        onScroll={updateScrollState}
        className="sibs-no-scrollbar min-w-0 flex-1 overflow-x-auto overflow-y-hidden"
      >
        <div ref={stripRef} className="flex w-max min-w-full items-end bg-sibs-surface px-3 pt-2.5 sm:px-4">
          {RECRUITMENT_TABS.filter(tab => tab.key !== "Question Bank" || showQuestionBank).map((tab) => {
            const isActive = !selectedGroup && (
              activeTab === tab.key ||
              (tab.key === "Application Screening Questionnaires" && activeTab === "Application Questions Form")
            );
            const Icon = tab.icon;
            const targetPath = tab.subpanel
              ? `/settings/recruitment/${tab.subpanel}`
              : "/settings/recruitment";

            return (
              <Link
                key={tab.key}
                ref={isActive ? activeTabRef : undefined}
                to={targetPath}
                aria-current={isActive ? "page" : undefined}
                onClick={(event) => {
                  closeGroup();
                  // Native Link handles navigation, including modifier-clicks.
                  // The existing page callback is only needed to reset its scroll.
                  if (isActive && !event.metaKey && !event.ctrlKey && !event.shiftKey && !event.altKey) {
                    onTabChange?.(tab);
                  }
                }}
                className={tabClass(isActive)}
              >
                <Icon size={13.5} aria-hidden="true"
                  className={`shrink-0 transition-colors ${isActive ? "text-sibs-orange" : "text-sibs-faint"}`} />
                <span className="whitespace-nowrap">{tab.label}</span>
                {isActive && <ActiveIndicator />}
              </Link>
            );
          })}
          {showHrGroups && HR_SETTINGS_GROUPS.map((group) => (
            <HrSettingsDropdown
              key={group.key}
              group={group}
              pathname={pathname}
              activeTabRef={activeTabRef}
              isActive={selectedGroup?.key === group.key}
              isOpen={openGroup === group.key}
              onToggle={() => setOpenGroup((current) => current === group.key ? null : group.key)}
              onClose={closeGroup}
            />
          ))}
        </div>
      </div>
      {scrollState.overflow && (
        <button
          type="button"
          aria-label="Scroll tabs right"
          aria-controls={scrollId}
          title="Scroll tabs right"
          disabled={!scrollState.right}
          onClick={() => scrollTabs(1)}
          className="flex h-8.5 2xl:h-9 w-9 shrink-0 items-center justify-center border-l border-sibs-border text-sibs-navy hover:bg-white hover:text-sibs-orange focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-sibs-orange disabled:cursor-default disabled:text-sibs-faint disabled:opacity-45"
        >
          <ChevronRight size={17} aria-hidden="true" />
        </button>
      )}
    </nav>
  );
}

export default React.memo(RecruitmentSettingsTabs);
