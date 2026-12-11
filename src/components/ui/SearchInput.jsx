import React from "react";
import { Loader2, Search, X } from "lucide-react";

// Shared mobile-only action for manually submitted searches.
export function SearchSubmitButton({
  onSearch, disabled = false, loading = false, className = "", label = "Apply Search",
}) {
  return (
    <button
      type="button"
      onClick={onSearch}
      disabled={disabled || loading}
      className={`sibs-btn-primary inline-flex h-10 w-full items-center justify-center gap-2 text-xs font-extrabold lg:hidden disabled:cursor-not-allowed disabled:opacity-60 ${className}`.trim()}
    >
      {loading ? <Loader2 size={15} className="animate-spin" aria-hidden="true" /> : <Search size={15} aria-hidden="true" />}
      {label}
    </button>
  );
}

export default function SearchInput({
  value = "",
  onChange,
  onClear,
  placeholder = "Search...",
  label = null,
  hideLabel = false,
  labelClassName = "",
  disabled = false,
  className = "",
  inputClassName = "",
  inputRef = null,
  ariaLabel,
  "aria-label": ariaLabelProp,
  id,
  onSearch,
  searchDisabled = false,
  searching = false,
  showMobileSearch = true,
  onKeyDown,
  ...props
}) {
  const generatedId = React.useId();
  const inputId = id || (label ? generatedId : undefined);

  const handleChange = (e) => {
    onChange?.(e.target.value, e);
  };

  const handleClear = () => {
    if (onClear) {
      onClear();
    } else {
      onChange?.("", null);
    }
  };

  const submitSearch = () => {
    if (!disabled && !searchDisabled && !searching) onSearch?.(String(value ?? "").trim());
  };

  const handleKeyDown = (event) => {
    onKeyDown?.(event);
    if (event.defaultPrevented || !onSearch || event.key !== "Enter" ||
        event.nativeEvent?.isComposing || event.isComposing || event.keyCode === 229) return;
    event.preventDefault();
    submitSearch();
  };

  const hasValue = Boolean(value && String(value).trim().length > 0);

  return (
    <div className={`w-full font-jakarta ${className}`.trim()}>
      {label && !hideLabel && (
        <label
          htmlFor={inputId}
          className={`mb-1 block font-jakarta ${
            labelClassName || "sibs-text-xs font-bold text-sibs-navy"
          }`}
        >
          {label}
        </label>
      )}

      <div className="relative flex items-center">
        <Search
          size={16}
          className="absolute left-3 text-sibs-muted pointer-events-none shrink-0"
          aria-hidden="true"
        />

        <input
          ref={inputRef}
          id={inputId}
          type="text"
          value={value}
          onChange={handleChange}
          onKeyDown={handleKeyDown}
          placeholder={placeholder}
          disabled={disabled}
          aria-label={ariaLabelProp || ariaLabel || label || placeholder}
          className={`sibs-dashboard-input h-8.5 sm:h-9 2xl:h-10 w-full rounded-[10px] pl-9 pr-9 text-xs font-semibold text-sibs-navy placeholder:text-sibs-faint transition disabled:cursor-not-allowed disabled:opacity-50 ${inputClassName}`.trim()}
          {...props}
        />

        {hasValue && !disabled && (
          <button
            type="button"
            onClick={handleClear}
            className="absolute right-1.5 flex h-7 w-7 items-center justify-center rounded-full text-sibs-muted hover:bg-sibs-surface hover:text-sibs-orange transition"
            aria-label="Clear search input"
          >
            <X size={14} strokeWidth={2.5} />
          </button>
        )}
      </div>
      {onSearch && showMobileSearch && (
        <SearchSubmitButton
          onSearch={submitSearch}
          disabled={disabled || searchDisabled}
          loading={searching}
          className="mt-3"
        />
      )}
    </div>
  );
}
