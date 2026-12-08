import React, { useLayoutEffect, useRef } from "react";
import { cn } from "cn";
import { Skeleton } from "./skeleton";
import SiBSDataLoader from "./SiBSDataLoader";

export function TableSkeletonRow({
  columns = 6,
  colSpan = null,
  rowHeight = "h-5",
  className = "",
  testId = "table-skeleton-row",
}) {
  if (colSpan) {
    return (
      <tr data-testid={testId} className={cn("border-b border-sibs-border", className)}>
        <td colSpan={colSpan} className="px-4 py-3.5">
          <Skeleton className={cn(`${rowHeight} w-full`, className)} />
        </td>
      </tr>
    );
  }

  return (
    <tr data-testid={testId} className={cn("border-b border-sibs-border", className)}>
      {Array.from({ length: columns }).map((_, index) => (
        <td
          key={`table-cell-skeleton-${index}`}
          data-testid="table-skeleton-cell"
          className="px-3 py-3 2xl:px-4"
        >
          <Skeleton
            className={cn(index === 0 ? "h-4 w-3/4" : "h-4 w-full", className)}
          />
        </td>
      ))}
    </tr>
  );
}

/**
 * Branded table data loading. A real spanning cell preserves valid table
 * markup and the header. In horizontally scrollable tables, center the
 * animation in the visible scrollport rather than the full table width.
 */
export function SiBSTableLoadingRow({
  columns = 6,
  colSpan = null,
  count = 5,
  title = "Loading data…",
  description,
}) {
  const wrapperRef = useRef(null);
  const span = Math.max(1, Math.floor(Number(colSpan ?? columns) || 1));
  const rows = Math.max(1, Math.floor(Number(count) || 1));
  const bodyHeight = Math.min(480, Math.max(120, rows * 40));

  useLayoutEffect(() => {
    const wrapper = wrapperRef.current;
    const table = wrapper?.closest("table");
    if (!wrapper || !table) return;

    let scrollport = table.parentElement;
    while (scrollport && !/^(auto|scroll|overlay)$/.test(
      window.getComputedStyle(scrollport).overflowX
    )) {
      scrollport = scrollport.parentElement;
    }
    if (!scrollport) return;

    const update = () => {
      const width = scrollport.clientWidth;
      if (width > 0) wrapper.style.setProperty("--sibs-table-visible-width", `${width}px`);
      const maxHeight = window.getComputedStyle(scrollport).maxHeight;
      const headerHeight = table.tHead?.getBoundingClientRect().height || 0;
      if (/^\d+(?:\.\d+)?px$/.test(maxHeight)) {
        wrapper.style.setProperty("--sibs-table-visible-height",
          `${Math.max(100, parseFloat(maxHeight) - headerHeight - 2)}px`);
      }
    };
    update();
    const observer = typeof ResizeObserver === "function" ? new ResizeObserver(update) : null;
    observer?.observe(scrollport);
    if (table.tHead) observer?.observe(table.tHead);
    window.addEventListener("resize", update);
    return () => {
      observer?.disconnect();
      window.removeEventListener("resize", update);
    };
  }, []);

  return (
    <tr className="sibs-table-loading-row">
      <td colSpan={span} className="sibs-table-loading-cell">
        <div ref={wrapperRef} className="sibs-table-loading-body"
          style={{ "--sibs-table-requested-height": `${bodyHeight}px` }}>
          <SiBSDataLoader variant={rows >= 8 ? "default" : "compact"}
            title={title} description={description} />
        </div>
      </td>
    </tr>
  );
}

export function TableSkeletonRows({
  count = 5,
  columns = 6,
  colSpan = null,
  rowHeight = "h-5",
  variant = "loader",
  title = "Loading data…",
  description,
}) {
  if (!(Number(count) > 0)) return null;
  if (variant !== "skeleton") {
    return <SiBSTableLoadingRow count={count} columns={columns} colSpan={colSpan}
      title={title} description={description} />;
  }
  return (
    <>
      {Array.from({ length: count }).map((_, index) => (
        <TableSkeletonRow
          key={`table-skeleton-row-${index}`}
          columns={columns}
          colSpan={colSpan}
          rowHeight={rowHeight}
        />
      ))}
    </>
  );
}
