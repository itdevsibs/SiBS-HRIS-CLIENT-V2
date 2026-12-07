import React, { useId, useMemo, useRef, useState } from "react";
import { Check, ChevronDown } from "lucide-react";

import DropdownPortal from "./DropdownPortal.jsx";

function cleanText(value) {
  return String(value ?? "").trim();
}

export default function SelectDropdown({
  label,
  hideLabel = false,
  labelClassName = "",
  value,
  options = [],
  onChange,
  placeholder = "Choose option",
  disabled = false,
  required = false,
  searchable = false,
  searchPlaceholder = "Search...",
  emptyMessage = "No matching options.",
  clearable = true,
  className = "",
  buttonClassName = "",
  triggerClassName = "",
  menuClassName = "",
  multiple = false,
  optionValue = (opt) =>
    typeof opt === "object" && opt !== null ? opt.value : opt,
  optionLabel = (opt) =>
    typeof opt === "object" && opt !== null ? (opt.label ?? opt.value) : opt,
  optionDescription = (opt) =>
    typeof opt === "object" && opt !== null ? opt.description : null,
}) {
  const dropdownId = useId();
  const [open, setOpen] = useState(false);
  const [searchQuery, setSearchQuery] = useState("");
  const [highlightedIndex, setHighlightedIndex] = useState(-1);
  const anchorRef = useRef(null);
  const searchInputRef = useRef(null);
  const triggerButtonRef = useRef(null);

  const normalizedOptions = useMemo(
    () =>
      options.map((option) => ({
        raw: option,
        value: String(optionValue(option) ?? ""),
        label: String(optionLabel(option) ?? ""),
        description: optionDescription(option),
        disabled: Boolean(option?.disabled),
      })),
    [options, optionValue, optionLabel, optionDescription],
  );

  const selectedValues = useMemo(() => {
    if (!multiple) return [];
    if (Array.isArray(value)) return value.map((item) => String(item ?? ""));
    return value ? [String(value)] : [];
  }, [multiple, value]);

  const selectedOption = useMemo(() => {
    if (multiple) return null;
    return normalizedOptions.find(
      (option) => String(option.value) === String(value ?? ""),
    );
  }, [multiple, normalizedOptions, value]);

  const displayLabel = useMemo(() => {
    if (multiple) {
      if (selectedValues.length === 0) return "";
      if (selectedValues.length === 1) {
        const selected = normalizedOptions.find(
          (option) => option.value === selectedValues[0],
        );
        return selected?.label || selectedValues[0];
      }
      return `${selectedValues.length} selected`;
    }

    return selectedOption?.label || (value ? String(value) : "");
  }, [multiple, normalizedOptions, selectedOption, selectedValues, value]);

  const filteredOptions = useMemo(() => {
    const query = cleanText(searchQuery).toLowerCase();
    if (!searchable || !query) return normalizedOptions;

    return normalizedOptions.filter((option) => {
      const labelMatch = option.label.toLowerCase().includes(query);
      const descriptionMatch = option.description
        ? String(option.description).toLowerCase().includes(query)
        : false;
      return labelMatch || descriptionMatch;
    });
  }, [normalizedOptions, searchable, searchQuery]);

  function closeMenu() {
    setOpen(false);
    setSearchQuery("");
    setHighlightedIndex(-1);
  }

  function openMenu() {
    if (disabled || open) return;
    setOpen(true);
    setHighlightedIndex(0);

    if (searchable) {
      setSearchQuery("");
      window.requestAnimationFrame(() => searchInputRef.current?.focus());
    }
  }

  function toggleMenu() {
    if (disabled) return;
    if (open) {
      closeMenu();
      return;
    }
    openMenu();
  }

  function handleKeyNavigation(event) {
    if (disabled) return;

    if (event.key === "ArrowDown") {
      event.preventDefault();
      if (!open) {
        openMenu();
        return;
      }
      setHighlightedIndex((prev) =>
        prev < filteredOptions.length - 1 ? prev + 1 : 0
      );
      return;
    }

    if (event.key === "ArrowUp") {
      event.preventDefault();
      if (!open) {
        openMenu();
        return;
      }
      setHighlightedIndex((prev) =>
        prev > 0 ? prev - 1 : filteredOptions.length - 1
      );
      return;
    }

    if (event.key === "Home" && open) {
      event.preventDefault();
      setHighlightedIndex(0);
      return;
    }

    if (event.key === "End" && open) {
      event.preventDefault();
      setHighlightedIndex(Math.max(0, filteredOptions.length - 1));
      return;
    }

    if (event.key === "Enter" && open && highlightedIndex >= 0 && highlightedIndex < filteredOptions.length) {
      event.preventDefault();
      const option = filteredOptions[highlightedIndex];
      if (option && !option.disabled) {
        selectOption(option.value, option.raw);
      }
      return;
    }

    if (event.key === "Escape" && open) {
      event.preventDefault();
      closeMenu();
      if (searchable) searchInputRef.current?.blur();
      else triggerButtonRef.current?.focus();
      return;
    }
  }

  function selectOption(selectedValue, rawOption) {
    if (multiple) {
      if (selectedValue === "All") {
        onChange?.([], rawOption);
        return;
      }

      const normalizedValue = String(selectedValue ?? "");
      const nextValues = selectedValues.includes(normalizedValue)
        ? selectedValues.filter((item) => item !== normalizedValue)
        : [
            ...selectedValues.filter((item) => item !== "All"),
            normalizedValue,
          ];

      onChange?.(nextValues, rawOption);
      return;
    }

    onChange?.(selectedValue, rawOption);
    closeMenu();
  }

  // Preserve per-page sizing overrides while keeping the shared SiBS dropdown
  // design as the default for new pages.
  const resolvedTriggerClass = buttonClassName || triggerClassName || "";
  const customClasses = `${resolvedTriggerClass} ${className || ""}`;
  const hasCustomHeight =
    /(?:^|\s)(?:[a-z0-9]+:)*!?(?:h-\S+|min-h-\S+)/.test(customClasses);
  const hasCustomRounded =
    /(?:^|\s)(?:[a-z0-9]+:)*!?rounded-\S+/.test(customClasses);
  const hasCustomPadding =
    /(?:^|\s)(?:[a-z0-9]+:)*!?p[xy]?-\S+/.test(customClasses);

  const defaultHeightClass = hasCustomHeight ? "" : "h-8.5 sm:h-9 2xl:h-10";
  const defaultRoundedClass = hasCustomRounded ? "" : "rounded-[10px]";
  const defaultPaddingClass = hasCustomPadding ? "" : "px-3";

  const triggerClasses = `flex w-full min-w-0 items-center justify-between gap-2 border bg-sibs-surface text-left font-jakarta sibs-text-xs font-bold text-sibs-navy outline-none transition-all duration-200 ${defaultHeightClass} ${defaultRoundedClass} ${defaultPaddingClass} ${
    disabled
      ? "cursor-not-allowed border-sibs-border bg-sibs-canvas text-sibs-faint opacity-70"
      : open
        ? "border-sibs-orange bg-white ring-4 ring-sibs-orange/10"
        : "border-sibs-border hover:border-sibs-orange/40 hover:bg-white"
  } ${resolvedTriggerClass} ${className || ""}`;

  return (
    <div ref={anchorRef} className="relative min-w-0 w-full font-jakarta">
      {label && !hideLabel ? (
        <label
          id={`${dropdownId}-label`}
          htmlFor={`${dropdownId}-trigger`}
          className={`mb-1 block ${
            labelClassName || "sibs-text-xs font-bold text-sibs-navy"
          }`}
        >
          {label}
          {required ? <span className="text-sibs-orange"> *</span> : null}
        </label>
      ) : null}

      {searchable ? (
        <div className={triggerClasses}>
          <input
            ref={searchInputRef}
            id={`${dropdownId}-trigger`}
            type="text"
            role="combobox"
            aria-haspopup="listbox"
            aria-expanded={open}
            aria-controls={`${dropdownId}-listbox`}
            aria-activedescendant={
              open && highlightedIndex >= 0 ? `${dropdownId}-opt-${highlightedIndex}` : undefined
            }
            aria-required={required ? "true" : undefined}
            aria-label={
              label ? `${label}: ${displayLabel || placeholder}` : placeholder
            }
            disabled={disabled}
            value={open ? searchQuery : displayLabel}
            placeholder={open ? searchPlaceholder : placeholder}
            onFocus={openMenu}
            onClick={openMenu}
            onChange={(event) => {
              if (!open) openMenu();
              setSearchQuery(event.target.value);
              setHighlightedIndex(0);
            }}
            onKeyDown={handleKeyNavigation}
            className={`sibs-select-dropdown-input min-w-0 flex-1 appearance-none border-0 bg-transparent p-0 shadow-none outline-none ring-0 placeholder:text-sibs-muted focus:border-0 focus:outline-none focus:ring-0 ${
              open
                ? "font-bold text-sibs-navy"
                : displayLabel
                  ? "font-bold text-sibs-navy"
                  : "font-bold text-sibs-muted"
            }`}
            autoComplete="off"
          />

          <button
            type="button"
            tabIndex={-1}
            aria-label={open ? "Close options" : "Open options"}
            disabled={disabled}
            onMouseDown={(event) => event.preventDefault()}
            onClick={toggleMenu}
            className="inline-flex shrink-0 items-center justify-center rounded-md"
          >
            <ChevronDown
              size={17}
              aria-hidden="true"
              className={`transition-transform duration-300 ${
                disabled
                  ? "text-sibs-faint"
                  : open
                    ? "rotate-180 text-sibs-muted"
                    : "text-sibs-muted"
              }`}
            />
          </button>
        </div>
      ) : (
        <button
          ref={triggerButtonRef}
          id={`${dropdownId}-trigger`}
          type="button"
          role="combobox"
          aria-haspopup="listbox"
          aria-expanded={open}
          aria-controls={`${dropdownId}-listbox`}
          aria-activedescendant={
            open && highlightedIndex >= 0 ? `${dropdownId}-opt-${highlightedIndex}` : undefined
          }
          aria-required={required ? "true" : undefined}
          aria-label={
            label ? `${label}: ${displayLabel || placeholder}` : placeholder
          }
          disabled={disabled}
          onClick={toggleMenu}
          onKeyDown={handleKeyNavigation}
          className={triggerClasses}
        >
          <span
            className={`block min-w-0 flex-1 truncate ${
              displayLabel
                ? "font-bold text-sibs-navy"
                : "font-bold text-sibs-muted"
            }`}
          >
            {displayLabel || placeholder}
          </span>

          <ChevronDown
            size={17}
            aria-hidden="true"
            className={`shrink-0 transition-transform duration-300 ${
              disabled
                ? "text-sibs-faint"
                : open
                  ? "rotate-180 text-sibs-muted"
                  : "text-sibs-muted"
            }`}
          />
        </button>
      )}

      <DropdownPortal
        open={open && !disabled}
        anchorRef={anchorRef}
        onClose={closeMenu}
        maxHeight={320}
        topLayer={true}
        className={menuClassName}
      >
        <div
          id={`${dropdownId}-listbox`}
          role="listbox"
          aria-label={label || placeholder}
          className="sibs-scrollbar max-h-[var(--dropdown-max-height,320px)] overflow-y-auto overscroll-contain py-1"
        >
          {clearable && !searchQuery ? (
            <button
              type="button"
              role="option"
              aria-selected={!value}
              onClick={() => selectOption("", null)}
              className={`flex w-full items-center justify-between gap-2 px-3 py-2 text-left font-jakarta sibs-text-xs 2xl:sibs-text-sm transition ${
                !value
                  ? "bg-sibs-cream-light font-extrabold text-sibs-orange"
                  : "font-semibold text-sibs-text-secondary hover:bg-sibs-cream-subtle hover:text-sibs-orange"
              }`}
            >
              <span className="truncate">{placeholder}</span>
              {!value ? <Check size={14} className="shrink-0 text-sibs-orange" /> : null}
            </button>
          ) : null}

          {filteredOptions.length ? (
            filteredOptions.map((option, idx) => {
              const selected = multiple
                ? option.value === "All"
                  ? selectedValues.length === 0 || selectedValues.includes("All")
                  : selectedValues.includes(option.value)
                : String(option.value) === String(value ?? "");
              const isHighlighted = idx === highlightedIndex;

              return (
                <button
                  id={`${dropdownId}-opt-${idx}`}
                  key={option.value || option.label}
                  type="button"
                  role="option"
                  disabled={option.disabled}
                  aria-selected={selected}
                  onClick={() => {
                    if (!option.disabled) selectOption(option.value, option.raw);
                  }}
                  onMouseEnter={() => setHighlightedIndex(idx)}
                  className={`flex w-full items-start justify-between gap-2.5 px-3 py-2 text-left font-jakarta transition ${
                    option.disabled
                      ? "cursor-not-allowed text-sibs-faint opacity-50"
                      : selected
                        ? "bg-sibs-cream-light font-extrabold text-sibs-orange"
                        : isHighlighted
                          ? "bg-sibs-cream-subtle text-sibs-orange font-semibold"
                          : "bg-white font-semibold text-sibs-text-secondary hover:bg-sibs-cream-subtle hover:text-sibs-orange"
                  } ${isHighlighted ? "ring-1 ring-inset ring-sibs-orange/30" : ""}`}
                >
                  <span className="min-w-0 flex-1">
                    <span className="block truncate sibs-text-xs 2xl:sibs-text-sm">
                      {option.label}
                    </span>
                    {option.description ? (
                      <span className="mt-0.5 block truncate text-[9px] 2xl:text-[10px] font-semibold text-sibs-muted">
                        {option.description}
                      </span>
                    ) : null}
                  </span>
                  {selected ? (
                    <Check size={14} className="mt-0.5 shrink-0 text-sibs-orange" />
                  ) : null}
                </button>
              );
            })
          ) : (
            <div className="px-3 py-3 text-center font-jakarta sibs-text-xs font-semibold text-sibs-faint">
              {emptyMessage}
            </div>
          )}
        </div>
      </DropdownPortal>
    </div>
  );
}
