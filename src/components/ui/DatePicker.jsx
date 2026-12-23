import { createSystemDateTimeFormatter } from "@/lib/axios/dateFormatter";
import React, { useId, useMemo, useRef, useState } from "react";
import {
  CalendarDays,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
} from "lucide-react";

import DropdownPortal from "./DropdownPortal.jsx";

const MONTH_LABELS = [
  "January",
  "February",
  "March",
  "April",
  "May",
  "June",
  "July",
  "August",
  "September",
  "October",
  "November",
  "December",
];

const WEEKDAY_LABELS = ["Su", "Mo", "Tu", "We", "Th", "Fr", "Sa"];

function parseLocalDate(value) {
  if (!value || typeof value !== "string") return null;

  const cleanValue = value.trim().slice(0, 10);
  const match = cleanValue.match(/^(\d{4})-(\d{2})-(\d{2})$/);

  if (match) {
    const year = Number(match[1]);
    const month = Number(match[2]);
    const day = Number(match[3]);
    const parsed = new Date(year, month - 1, day);

    if (
      Number.isNaN(parsed.getTime()) ||
      parsed.getFullYear() !== year ||
      parsed.getMonth() !== month - 1 ||
      parsed.getDate() !== day
    ) {
      return null;
    }

    return parsed;
  }

  const fallback = new Date(value);
  return Number.isNaN(fallback.getTime()) ? null : fallback;
}

function toDateKey(date) {
  if (!(date instanceof Date) || Number.isNaN(date.getTime())) return "";

  return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, "0")}-${String(
    date.getDate(),
  ).padStart(2, "0")}`;
}

function formatDateValue(value) {
  const parsed = parseLocalDate(value);
  if (!parsed) return "";

  return createSystemDateTimeFormatter("en-PH", {
    year: "numeric",
    month: "long",
    day: "numeric",
  }).format(parsed);
}

function getCalendarCells(viewDate) {
  const firstDay = new Date(viewDate.getFullYear(), viewDate.getMonth(), 1);
  const firstCell = new Date(firstDay);
  firstCell.setDate(1 - firstDay.getDay());

  return Array.from({ length: 42 }, (_, index) => {
    const cell = new Date(firstCell);
    cell.setDate(firstCell.getDate() + index);
    return cell;
  });
}

function getYearOptions({ query, viewYear, minYear, maxYear }) {
  const cleanQuery = String(query || "")
    .replace(/\D/g, "")
    .slice(0, 4);

  if (!cleanQuery) {
    const startYear = Math.max(minYear, viewYear - 5);
    const endYear = Math.min(maxYear, startYear + 11);
    const adjustedStart = Math.max(minYear, endYear - 11);

    return Array.from(
      { length: Math.max(endYear - adjustedStart + 1, 0) },
      (_, index) => adjustedStart + index,
    );
  }

  const matches = [];

  for (let year = minYear; year <= maxYear && matches.length < 12; year += 1) {
    if (String(year).startsWith(cleanQuery)) matches.push(year);
  }

  const exactYear = Number(cleanQuery);

  if (
    cleanQuery.length === 4 &&
    Number.isInteger(exactYear) &&
    exactYear >= minYear &&
    exactYear <= maxYear &&
    !matches.includes(exactYear)
  ) {
    matches.unshift(exactYear);
  }

  return matches.slice(0, 12);
}

function hasUtilityClass(value, expression) {
  return expression.test(String(value || ""));
}

export default function DatePicker({
  label = "",
  hideLabel = false,
  labelClassName = "",
  leadingLabel = "",
  value = "",
  displayValue,
  min = "",
  max = "",
  disabledDate: isDateBlocked,
  onChange,
  placeholder = "Select date",
  disabled = false,
  readOnly = false,
  required = false,
  clearable,
  showClear,
  showToday = true,
  className = "",
  buttonClassName = "",
  portalClassName = "",
  showCalendarIcon = false,
}) {
  const anchorRef = useRef(null);
  const yearInputRef = useRef(null);

  const selectedDate = useMemo(() => parseLocalDate(value), [value]);
  const minDate = useMemo(() => parseLocalDate(min), [min]);
  const maxDate = useMemo(() => parseLocalDate(max), [max]);
  const today = useMemo(() => new Date(), []);
  const datePickerId = useId();

  const [open, setOpen] = useState(false);
  const [viewDate, setViewDate] = useState(
    selectedDate || minDate || new Date(today.getFullYear(), today.getMonth(), 1),
  );
  // Navigating the month or year never commits a selected day.
  const [pickerView, setPickerView] = useState("days");
  const [yearBackView, setYearBackView] = useState("days");
  const [yearSearch, setYearSearch] = useState("");

  const effectiveClearable =
    clearable !== undefined
      ? Boolean(clearable)
      : showClear !== undefined
        ? Boolean(showClear)
        : true;

  const isLocked = disabled || readOnly;
  const minYear = minDate?.getFullYear() ?? 1900;
  const maxYear = maxDate?.getFullYear() ?? 2100;

  const [prevSelectedDate, setPrevSelectedDate] = useState(selectedDate);
  if (selectedDate !== prevSelectedDate) {
    setPrevSelectedDate(selectedDate);
    if (selectedDate) {
      setViewDate(
        new Date(selectedDate.getFullYear(), selectedDate.getMonth(), 1),
      );
    }
  }

  const [prevOpenState, setPrevOpenState] = useState(open);
  if (open !== prevOpenState) {
    setPrevOpenState(open);
    if (!open) {
      setPickerView("days");
      setYearSearch("");
    }
  }

  const cells = useMemo(() => getCalendarCells(viewDate), [viewDate]);

  const yearOptions = useMemo(
    () =>
      getYearOptions({
        query: yearSearch,
        viewYear: viewDate.getFullYear(),
        minYear,
        maxYear,
      }),
    [yearSearch, viewDate, minYear, maxYear],
  );

  const renderedValue = displayValue || formatDateValue(value);

  function isDisabledDate(date) {
    if (!(date instanceof Date) || Number.isNaN(date.getTime())) return true;

    const dateKey = toDateKey(date);
    const minKey = minDate ? toDateKey(minDate) : "";
    const maxKey = maxDate ? toDateKey(maxDate) : "";

    return Boolean((minKey && dateKey < minKey) || (maxKey && dateKey > maxKey) || isDateBlocked?.(date));
  }

  function closePicker() {
    setOpen(false);
    setPickerView("days");
    setYearSearch("");
  }

  function selectDate(date) {
    if (isDisabledDate(date)) return;

    onChange?.(toDateKey(date));
    closePicker();
  }

  function clearDate() {
    onChange?.("");
    closePicker();
  }

  function selectToday() {
    if (isDisabledDate(today)) return;

    onChange?.(toDateKey(today));
    setViewDate(new Date(today.getFullYear(), today.getMonth(), 1));
    closePicker();
  }

  function openYearSearch() {
    setYearBackView(pickerView);
    setYearSearch("");
    setPickerView("years");

    window.requestAnimationFrame(() => {
      yearInputRef.current?.focus();
    });
  }

  function closeYearSearch() {
    setPickerView(yearBackView);
    setYearSearch("");
  }

  function openMonthSelection() {
    setYearSearch("");
    setPickerView("months");
  }

  function monthIsInRange(year, month) {
    const first = new Date(year, month, 1);
    const last = new Date(year, month + 1, 0);
    const minKey = minDate ? toDateKey(minDate) : "";
    const maxKey = maxDate ? toDateKey(maxDate) : "";
    return (!minKey || toDateKey(last) >= minKey) &&
      (!maxKey || toDateKey(first) <= maxKey);
  }

  function selectMonth(month) {
    const year = viewDate.getFullYear();
    if (!Number.isInteger(month) || month < 0 || month > 11 ||
        !monthIsInRange(year, month)) {
      return;
    }
    setViewDate(new Date(year, month, 1));
    setPickerView("days");
  }

  function selectYear(year) {
    const nextYear = Number(year);

    if (
      !Number.isInteger(nextYear) ||
      nextYear < minYear ||
      nextYear > maxYear
    ) {
      return;
    }

    // Keep the previously viewed month if it is selectable in the new
    // year. In a partially allowed year, start in its first available month.
    setViewDate((previous) => {
      const month = previous.getMonth();
      if (monthIsInRange(nextYear, month)) {
        return new Date(nextYear, month, 1);
      }
      const firstAvailable = MONTH_LABELS.findIndex((_, index) =>
        monthIsInRange(nextYear, index),
      );
      return firstAvailable < 0
        ? previous
        : new Date(nextYear, firstAvailable, 1);
    });
    setYearSearch("");
    setPickerView("months");
  }

  function handleYearSearchKeyDown(event) {
    if (event.key === "Escape") {
      event.preventDefault();
      closeYearSearch();
      return;
    }

    if (event.key !== "Enter") return;

    event.preventDefault();

    if (yearSearch.length === 4) {
      selectYear(Number(yearSearch));
    }
  }

  function moveMonth(offset) {
    setViewDate((previous) => {
      const next = new Date(
        previous.getFullYear(),
        previous.getMonth() + offset,
        1,
      );

      if (minDate) {
        const minMonth = new Date(minDate.getFullYear(), minDate.getMonth(), 1);
        if (next < minMonth) return previous;
      }

      if (maxDate) {
        const maxMonth = new Date(maxDate.getFullYear(), maxDate.getMonth(), 1);
        if (next > maxMonth) return previous;
      }

      return next;
    });
  }

  const currentMonthStart = new Date(
    viewDate.getFullYear(),
    viewDate.getMonth(),
    1,
  );
  const previousMonthStart = new Date(
    viewDate.getFullYear(),
    viewDate.getMonth() - 1,
    1,
  );
  const nextMonthStart = new Date(
    viewDate.getFullYear(),
    viewDate.getMonth() + 1,
    1,
  );
  const minMonthStart = minDate
    ? new Date(minDate.getFullYear(), minDate.getMonth(), 1)
    : null;
  const maxMonthStart = maxDate
    ? new Date(maxDate.getFullYear(), maxDate.getMonth(), 1)
    : null;

  const canMovePrevious = !minMonthStart || previousMonthStart >= minMonthStart;
  const canMoveNext = !maxMonthStart || nextMonthStart <= maxMonthStart;

  const customClasses = `${buttonClassName || ""} ${className || ""}`;
  const hasCustomHeight = hasUtilityClass(
    customClasses,
    /(?:^|\s)(?:[a-z0-9]+:)*!?(?:h-\S+|min-h-\S+)/i,
  );
  const hasCustomRounded = hasUtilityClass(
    customClasses,
    /(?:^|\s)(?:[a-z0-9]+:)*!?rounded-\S+/i,
  );
  const hasCustomPadding = hasUtilityClass(
    customClasses,
    /(?:^|\s)(?:[a-z0-9]+:)*!?p[xye]?-\S+/i,
  );

  const defaultHeightClass = hasCustomHeight ? "" : "h-8.5 sm:h-9 2xl:h-10";
  const defaultRoundedClass = hasCustomRounded ? "" : "rounded-[10px]";
  const defaultPaddingClass = hasCustomPadding ? "" : "px-3";

  const triggerClasses = `flex w-full min-w-0 items-center justify-between gap-2 border bg-sibs-surface text-left font-jakarta sibs-text-xs 2xl:sibs-text-sm font-bold text-sibs-navy outline-none transition-all duration-200 ${defaultHeightClass} ${defaultRoundedClass} ${defaultPaddingClass} ${
    isLocked
      ? "cursor-not-allowed border-sibs-border bg-sibs-canvas text-sibs-faint opacity-70"
      : open
        ? "border-sibs-orange bg-white ring-4 ring-sibs-orange/10"
        : "border-sibs-border hover:border-sibs-orange/40 hover:bg-white"
  } ${buttonClassName} ${className}`;

  return (
    <div ref={anchorRef} className="relative min-w-0 w-full font-jakarta">
      {label && !hideLabel ? (
        <label
          id={`${datePickerId}-label`}
          htmlFor={`${datePickerId}-button`}
          className={`mb-1 block ${
            labelClassName || "sibs-text-xs font-bold text-sibs-navy"
          }`}
        >
          {label}
          {required ? <span className="text-sibs-orange"> *</span> : null}
        </label>
      ) : null}

      <button
        id={`${datePickerId}-button`}
        type="button"
        aria-haspopup="dialog"
        aria-expanded={open}
        aria-labelledby={label && !hideLabel ? `${datePickerId}-label` : undefined}
        aria-label={
          renderedValue
            ? leadingLabel
              ? `${leadingLabel} ${renderedValue}`
              : label
                ? `${label} ${renderedValue}`
                : renderedValue
            : label || leadingLabel || placeholder
        }
        disabled={isLocked}
        onClick={() => {
          if (isLocked) return;

          setViewDate(
            selectedDate ||
              minDate ||
              new Date(today.getFullYear(), today.getMonth(), 1),
          );
          setPickerView("days");
          setYearSearch("");
          setOpen((current) => !current);
        }}
        className={triggerClasses}
      >
        <span className="flex min-w-0 flex-1 items-center gap-2">
          {showCalendarIcon ? (
            <CalendarDays size={15} className="shrink-0 text-sibs-orange" />
          ) : null}

          {leadingLabel ? (
            <span className="shrink-0 font-extrabold text-sibs-navy">
              {leadingLabel}
            </span>
          ) : null}

          <span
            className={`block min-w-0 flex-1 truncate ${
              renderedValue
                ? "font-bold text-sibs-navy"
                : "font-bold text-sibs-muted"
            }`}
          >
            {renderedValue || placeholder}
          </span>
        </span>

        {!isLocked ? (
          <ChevronDown
            size={17}
            aria-hidden="true"
            className={`shrink-0 transition-transform duration-300 ${
              open ? "rotate-180 text-sibs-orange" : "text-sibs-muted"
            }`}
          />
        ) : null}
      </button>

      <DropdownPortal
        className={portalClassName}
        open={open && !isLocked}
        anchorRef={anchorRef}
        onClose={closePicker}
        width={300}
        matchAnchorWidth={false}
        maxHeight={430}
        topLayer={true}
      >
        <div className="w-full font-jakarta">
          <div className="flex items-center justify-between border-b border-sibs-border px-4 py-2.5">
            {pickerView === "years" ? (
              <>
                <button
                  type="button"
                  aria-label={yearBackView === "months" ? "Back to months" : "Back to calendar"}
                  onClick={closeYearSearch}
                  className="inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-full text-sibs-navy transition hover:bg-sibs-cream-light hover:text-sibs-orange focus:outline-none focus:ring-2 focus:ring-sibs-orange/20"
                >
                  <ChevronLeft size={17} />
                </button>

                <input
                  ref={yearInputRef}
                  type="text"
                  inputMode="numeric"
                  autoComplete="off"
                  value={yearSearch}
                  onChange={(event) =>
                    setYearSearch(
                      event.target.value.replace(/\D/g, "").slice(0, 4),
                    )
                  }
                  onKeyDown={handleYearSearchKeyDown}
                  placeholder="Search year..."
                  aria-label="Search year"
                  className="mx-2 h-8 min-w-0 flex-1 rounded-lg border border-sibs-orange bg-white px-3 text-center sibs-text-xs font-extrabold text-sibs-navy outline-none ring-2 ring-sibs-orange/10 placeholder:font-semibold placeholder:text-sibs-faint"
                />

                <button
                  type="button"
                  onClick={() => {
                    if (yearSearch.length === 4) {
                      selectYear(Number(yearSearch));
                    }
                  }}
                  disabled={
                    yearSearch.length !== 4 ||
                    Number(yearSearch) < minYear ||
                    Number(yearSearch) > maxYear
                  }
                  className="inline-flex h-8 shrink-0 items-center justify-center rounded-lg px-2.5 sibs-text-micro font-extrabold text-sibs-orange transition hover:bg-sibs-cream-light disabled:cursor-not-allowed disabled:text-slate-300"
                >
                  Go
                </button>
              </>
            ) : pickerView === "months" ? (
              <>
                <button
                  type="button"
                  aria-label="Back to calendar"
                  onClick={() => setPickerView("days")}
                  className="inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-full text-sibs-navy transition hover:bg-sibs-cream-light hover:text-sibs-orange focus:outline-none focus:ring-2 focus:ring-sibs-orange/20"
                >
                  <ChevronLeft size={17} />
                </button>

                <button
                  type="button"
                  aria-label="Select year"
                  onClick={openYearSearch}
                  title="Click to search year"
                  className="inline-flex items-center gap-1 rounded-lg px-3 py-1.5 sibs-text-xs 2xl:sibs-text-sm font-extrabold text-sibs-navy transition hover:bg-sibs-cream-light hover:text-sibs-orange focus:outline-none focus:ring-2 focus:ring-sibs-orange/20"
                >
                  {viewDate.getFullYear()}
                  <ChevronDown size={13} aria-hidden="true" />
                </button>
                <span className="w-8 shrink-0" />
              </>
            ) : (
              <>
                <button
                  type="button"
                  aria-label="Previous month"
                  disabled={!canMovePrevious}
                  onClick={() => moveMonth(-1)}
                  className="inline-flex h-8 w-8 items-center justify-center rounded-full text-sibs-navy transition hover:bg-sibs-cream-light hover:text-sibs-orange focus:outline-none focus:ring-2 focus:ring-sibs-orange/20 disabled:cursor-not-allowed disabled:text-slate-300 disabled:hover:bg-transparent"
                >
                  <ChevronLeft size={17} />
                </button>

                <div className="flex min-w-0 items-center justify-center gap-1">
                  <button
                    type="button"
                    aria-label="Select month"
                    onClick={openMonthSelection}
                    title="Click to select month"
                    className="inline-flex min-w-0 items-center gap-1 rounded-lg px-1.5 py-1.5 sibs-text-xs 2xl:sibs-text-sm font-extrabold text-sibs-navy transition hover:bg-sibs-cream-light hover:text-sibs-orange focus:outline-none focus:ring-2 focus:ring-sibs-orange/20"
                  >
                    <span className="truncate">{MONTH_LABELS[currentMonthStart.getMonth()]}</span>
                    <ChevronDown size={12} aria-hidden="true" className="shrink-0" />
                  </button>
                  <button
                    type="button"
                    aria-label="Select year"
                    onClick={openYearSearch}
                    title="Click to search year"
                    className="inline-flex shrink-0 items-center gap-1 rounded-lg px-1.5 py-1.5 sibs-text-xs 2xl:sibs-text-sm font-extrabold text-sibs-navy transition hover:bg-sibs-cream-light hover:text-sibs-orange focus:outline-none focus:ring-2 focus:ring-sibs-orange/20"
                  >
                    {currentMonthStart.getFullYear()}
                    <ChevronDown size={12} aria-hidden="true" />
                  </button>
                </div>

                <button
                  type="button"
                  aria-label="Next month"
                  disabled={!canMoveNext}
                  onClick={() => moveMonth(1)}
                  className="inline-flex h-8 w-8 items-center justify-center rounded-full text-sibs-navy transition hover:bg-sibs-cream-light hover:text-sibs-orange focus:outline-none focus:ring-2 focus:ring-sibs-orange/20 disabled:cursor-not-allowed disabled:text-slate-300 disabled:hover:bg-transparent"
                >
                  <ChevronRight size={17} />
                </button>
              </>
            )}
          </div>

          {pickerView === "years" ? (
            <div className="p-3 2xl:p-4">
              <p className="mb-2 sibs-text-micro font-bold text-sibs-muted">
                Select a year to choose a month, or search by year.
              </p>

              {yearOptions.length ? (
                <div className="grid grid-cols-3 gap-2">
                  {yearOptions.map((year) => (
                    <button
                      key={year}
                      type="button"
                      onClick={() => selectYear(year)}
                      aria-pressed={year === viewDate.getFullYear()}
                      className={`flex h-9 items-center justify-center rounded-lg border sibs-text-xs font-extrabold transition focus:outline-none focus:ring-2 focus:ring-sibs-orange/20 ${
                        year === viewDate.getFullYear()
                          ? "border-sibs-orange bg-sibs-cream-subtle text-sibs-orange"
                          : "border-sibs-border bg-white text-sibs-navy hover:border-sibs-orange/40 hover:bg-sibs-cream-light hover:text-sibs-orange"
                      }`}
                    >
                      {year}
                    </button>
                  ))}
                </div>
              ) : (
                <div className="rounded-lg border border-dashed border-sibs-border px-3 py-6 text-center sibs-text-xs font-semibold text-sibs-muted">
                  No year matches your search.
                </div>
              )}
            </div>
          ) : pickerView === "months" ? (
            <div className="p-3 2xl:p-4">
              <p className="mb-2 sibs-text-micro font-bold text-sibs-muted">
                Select a month, then choose the date.
              </p>
              <div className="grid grid-cols-3 gap-2">
                {MONTH_LABELS.map((monthName, month) => {
                  const selected = month === viewDate.getMonth();
                  const unavailable = !monthIsInRange(viewDate.getFullYear(), month);
                  return (
                    <button
                      key={monthName}
                      type="button"
                      aria-pressed={selected}
                      disabled={unavailable}
                      onClick={() => selectMonth(month)}
                      className={`flex h-9 items-center justify-center rounded-lg border px-1 sibs-text-xs font-extrabold transition focus:outline-none focus:ring-2 focus:ring-sibs-orange/20 ${
                        unavailable
                          ? "cursor-not-allowed border-sibs-border bg-sibs-canvas text-sibs-faint opacity-60"
                          : selected
                            ? "border-sibs-orange bg-sibs-cream-subtle text-sibs-orange"
                            : "border-sibs-border bg-white text-sibs-navy hover:border-sibs-orange/40 hover:bg-sibs-cream-light hover:text-sibs-orange"
                      }`}
                    >
                      {monthName}
                    </button>
                  );
                })}
              </div>
            </div>
          ) : (
            <div className="p-3 2xl:p-4">
              <div className="grid grid-cols-7 gap-1">
                {WEEKDAY_LABELS.map((day) => (
                  <div
                    key={day}
                    className="flex h-7 items-center justify-center sibs-text-micro font-extrabold text-sibs-muted"
                  >
                    {day}
                  </div>
                ))}

                {cells.map((date) => {
                  const key = toDateKey(date);
                  const currentMonth =
                    date.getMonth() === viewDate.getMonth() &&
                    date.getFullYear() === viewDate.getFullYear();
                  const selected = Boolean(value && key === toDateKey(selectedDate));
                  const isToday = key === toDateKey(today);
                  const disabledDate = isDisabledDate(date);

                  return (
                    <button
                      key={key}
                      type="button"
                      disabled={disabledDate}
                      aria-label={date.toLocaleDateString("en-US", {
                        month: "long",
                        day: "numeric",
                        year: "numeric",
                      })}
                      aria-pressed={selected}
                      onClick={() => selectDate(date)}
                      className={`flex h-8 items-center justify-center rounded-lg sibs-text-xs font-bold transition focus:outline-none focus:ring-2 focus:ring-sibs-orange/20 ${
                        selected
                          ? "bg-sibs-orange text-white shadow-sm"
                          : isToday
                            ? "bg-sibs-cream-subtle font-extrabold text-sibs-orange"
                            : currentMonth
                              ? "text-sibs-navy hover:bg-sibs-cream-light hover:text-sibs-orange"
                              : "text-sibs-muted/80 hover:bg-slate-50"
                      } ${
                        disabledDate
                          ? "cursor-not-allowed bg-slate-50 text-sibs-faint hover:bg-slate-50"
                          : ""
                      }`}
                    >
                      {date.getDate()}
                    </button>
                  );
                })}
              </div>

              {(effectiveClearable || showToday) && (
                <div className="mt-2 flex items-center justify-between border-t border-sibs-border pt-2.5">
                  {effectiveClearable ? (
                    <button
                      type="button"
                      onClick={clearDate}
                      className="rounded-full px-2.5 py-1 sibs-text-micro font-extrabold text-sibs-muted transition hover:bg-sibs-cream-light hover:text-sibs-orange"
                    >
                      Clear
                    </button>
                  ) : (
                    <span />
                  )}

                  {showToday ? (
                    <button
                      type="button"
                      disabled={isDisabledDate(today)}
                      onClick={selectToday}
                      className="rounded-full px-2.5 py-1 sibs-text-micro font-extrabold text-sibs-navy transition hover:bg-sibs-cream-light hover:text-sibs-orange disabled:cursor-not-allowed disabled:text-sibs-faint"
                    >
                      Today
                    </button>
                  ) : null}
                </div>
              )}
            </div>
          )}
        </div>
      </DropdownPortal>
    </div>
  );
}
