import { useEffect, useId, useLayoutEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { preferredNameStyle, validPreferredNameColor, rgbChannels, replaceRgbChannel } from "../../../../lib/utils/employees/preferredNameColor.js";
import {
  Building2,
  Eye,
  EyeOff,
  Lock,
  Mail,
  MapPin,
  Phone,
  Palette,
  X,
  ShieldCheck,
  UserRoundPen,
} from "lucide-react";

import {
  cleanText,
  formatLongDisplayDate,
  hasValue,
  toInputDate,
} from "../../../../lib/utils/employees/employeeProfileHelpers.js";
import ProfileSectionHeader from "../shared/ProfileSectionHeader.jsx";
import ProfilePanel from "../shared/ProfilePanel.jsx";
import { ProfileFieldControl, ProfileReadField } from "../shared/ProfileFields.jsx";
import ProfileCopyButton from "../shared/ProfileCopyButton.jsx";
import ProfileSaveBar from "../shared/ProfileSaveBar.jsx";

// Position the color controls like a select dropdown, outside the form's grid.
// Prefer opening below the field; flip above when more space is available.
function getColorDropdownPosition(rect, panelHeight, viewportWidth, viewportHeight) {
  const margin = 8;
  const gap = 6;
  const width = Math.min(rect.width, Math.max(0, viewportWidth - margin * 2));
  const left = Math.max(margin, Math.min(rect.left, viewportWidth - margin - width));
  const below = Math.max(0, viewportHeight - rect.bottom - gap - margin);
  const above = Math.max(0, rect.top - gap - margin);
  const openAbove = below < panelHeight && above > below;

  return {
    left,
    width,
    maxHeight: openAbove ? above : below,
    top: openAbove ? undefined : rect.bottom + gap,
    bottom: openAbove ? viewportHeight - rect.top + gap : undefined,
  };
}

// Keep the picker closed until requested; the existing profile save flow
// remains the sole persistence path for name and color changes.
function PreferredNameField({ employee, canEditColor, onChange }) {
  const [open, setOpen] = useState(false);
  const rootRef = useRef(null);
  const anchorRef = useRef(null);
  const panelRef = useRef(null);
  const triggerRef = useRef(null);
  const [dropdownPosition, setDropdownPosition] = useState(null);
  const panelId = useId();
  const color = validPreferredNameColor(employee?.preferredNameColor) || "#07304D";
  const showPicker = canEditColor && open;

  useLayoutEffect(() => {
    if (!showPicker) return;

    function updatePosition() {
      const anchor = anchorRef.current;
      const panel = panelRef.current;
      if (!anchor || !panel) return;
      const rect = anchor.getBoundingClientRect();
      const viewportWidth = document.documentElement.clientWidth;
      const viewportHeight = document.documentElement.clientHeight;

      if (rect.bottom <= 0 || rect.top >= viewportHeight ||
          rect.right <= 0 || rect.left >= viewportWidth) {
        setOpen(false);
        return;
      }

      const position = getColorDropdownPosition(
        rect,
        panel.scrollHeight + 2,
        viewportWidth,
        viewportHeight
      );
      setDropdownPosition((previous) =>
        previous && Object.keys(position).every((key) => previous[key] === position[key])
          ? previous
          : position
      );
    }

    updatePosition();
    window.addEventListener("resize", updatePosition);
    window.addEventListener("scroll", updatePosition, true);
    const observer = typeof ResizeObserver !== "undefined"
      ? new ResizeObserver(updatePosition)
      : null;
    if (anchorRef.current) observer?.observe(anchorRef.current);
    if (panelRef.current) observer?.observe(panelRef.current);

    return () => {
      window.removeEventListener("resize", updatePosition);
      window.removeEventListener("scroll", updatePosition, true);
      observer?.disconnect();
    };
  }, [showPicker]);

  useEffect(() => {
    if (!showPicker) return;
    function handleOutside(event) {
      if (!rootRef.current?.contains(event.target) &&
          !panelRef.current?.contains(event.target)) setOpen(false);
    }
    function handleEscape(event) {
      if (event.key === "Escape") {
        event.stopPropagation();
        setOpen(false);
        triggerRef.current?.focus();
      }
    }
    document.addEventListener("pointerdown", handleOutside);
    document.addEventListener("keydown", handleEscape);
    return () => {
      document.removeEventListener("pointerdown", handleOutside);
      document.removeEventListener("keydown", handleEscape);
    };
  }, [showPicker]);

  useEffect(() => {
    if (!canEditColor) setOpen(false);
  }, [canEditColor]);

  function updateColor(value) {
    if (canEditColor) onChange("preferredNameColor", value);
  }

  function closePicker() {
    setOpen(false);
    triggerRef.current?.focus();
  }

  return (
    <div ref={rootRef} className="min-w-0">
      <div ref={anchorRef} className={`relative ${canEditColor ? "[&_input]:!pr-12" : ""}`}>
        <ProfileFieldControl
          label="Preferred Name"
          value={employee?.preferredName}
          onChange={(value) => onChange("preferredName", value)}
        />
        {canEditColor && (
          <button
            ref={triggerRef}
            type="button"
            title="Change preferred name color"
            aria-label="Change preferred name color"
            aria-expanded={showPicker}
            aria-controls={panelId}
            onClick={() => setOpen((previous) => !previous)}
            className={`absolute bottom-1 right-1 flex h-8 w-9 items-center justify-center rounded-lg transition-colors focus-visible:outline focus-visible:outline-2 focus-visible:outline-sibs-orange ${showPicker ? "bg-orange-50" : "hover:bg-slate-100"}`}
          >
            <Palette size={17} className="text-sibs-navy" aria-hidden="true" />
            <span
              aria-hidden="true"
              className="absolute bottom-1 right-1 h-2.5 w-2.5 rounded-full border border-white ring-1 ring-slate-300"
              style={{ backgroundColor: color }}
            />
          </button>
        )}
      </div>

      {showPicker && createPortal(
        <div ref={panelRef} id={panelId} role="group" aria-label="Preferred name color settings"
          className="fixed z-[1000] box-border overflow-y-auto overscroll-contain rounded-xl border border-sibs-border bg-white p-3 shadow-lg"
          style={dropdownPosition || { visibility: "hidden", width: 320, top: 0, left: 0 }}>
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-2 text-xs font-semibold text-sibs-navy">
              <Palette size={15} aria-hidden="true" />
              Name color
            </div>
            <button type="button" aria-label="Close name color settings"
              onClick={closePicker}
              className="rounded-md p-1 text-sibs-muted hover:bg-slate-100 focus-visible:outline focus-visible:outline-2">
              <X size={15} aria-hidden="true" />
            </button>
          </div>
          <div className="mt-3 flex items-center gap-2">
            <input type="color" aria-label="Preferred name RGB color"
              className="h-9 w-12 cursor-pointer rounded-md border border-sibs-border bg-white"
              value={color}
              onChange={(event) => updateColor(event.target.value.toUpperCase())} />
            <span className="font-mono text-xs font-semibold text-sibs-navy">{color}</span>
            <button type="button" className="ml-auto text-xs font-semibold text-sibs-orange"
              onClick={() => updateColor("")}>Reset</button>
          </div>
          <div className="mt-3 grid grid-cols-3 gap-2">
            {rgbChannels(color).map((value, index) => (
              <label key={index} className="min-w-0 text-xs text-sibs-muted">
                {["Red", "Green", "Blue"][index]}
                <input type="number" min={0} max={255} step={1} value={value}
                  className="mt-1 w-full rounded-md border border-sibs-border px-1.5 py-1 text-sibs-navy"
                  onChange={(event) => updateColor(replaceRgbChannel(color, index, event.target.value))} />
              </label>
            ))}
          </div>
          <div className="mt-3 rounded-lg border border-sibs-border bg-slate-50 p-2.5">
            <p className="text-[10px] font-medium text-sibs-muted">Live preview</p>
            <p className="mt-1 break-words text-sm font-semibold" style={{ color }}>
              {employee?.preferredName || "Preferred name"}
            </p>
          </div>
          <div className="mt-3 flex flex-wrap items-center justify-between gap-2">
            <p className="text-[10px] text-sibs-muted">Super Admin only · RGB (0–255)</p>
            <button type="button" onClick={closePicker}
              className="rounded-lg bg-sibs-navy px-3 py-1.5 text-xs font-semibold text-white">Done</button>
          </div>
          <p className="mt-2 text-[10px] text-sibs-muted">Use Save Changes to save the selected color.</p>
        </div>,
        document.body
      )}

      {!canEditColor && validPreferredNameColor(employee?.preferredNameColor) && employee?.preferredName && (
        <div className="mt-1 break-words text-xs font-semibold" style={preferredNameStyle(employee, employee.preferredName)}>
          {employee.preferredName}
        </div>
      )}
    </div>
  );
}

export function PersonalSection({
  employee,
  selectedSubTab,
  isEditing,
  canEditPreferredNameColor = false,
  onEdit,
  onChange,
  onSave,
  onCancel,
}) {
  const [copiedKey, setCopiedKey] = useState("");
  const [masked, setMasked] = useState({
    gsis: true,
    sss: true,
    phic: true,
    hdmf: true,
    tin: true,
  });

  function copyValue(value, key) {
    if (!value) return;
    navigator.clipboard?.writeText(String(value));
    setCopiedKey(key);
    window.setTimeout(() => setCopiedKey(""), 1400);
  }

  function maskedValue(value, shouldMask) {
    const normalized = cleanText(value);
    if (!normalized) return "—";
    if (!shouldMask) return normalized;
    const visible = normalized.slice(-4);
    return `${"•".repeat(Math.max(normalized.length - 4, 4))}${visible}`;
  }

  const sectionConfigBySubTab = {
    basic: [
      "Basic Identity Information",
      "Legal identity and demographic fields from the employee profile.",
      UserRoundPen,
    ],
    contact: [
      "Contact Information",
      "Primary phone, email, and corporate contact channels.",
      Phone,
    ],
    address: [
      "Registered Addresses & Work Environment",
      "Residential, additional addresses, and work arrangement records.",
      MapPin,
    ],
    ids: [
      "Government Registrations",
      "Masked regulatory identifiers for authorized profile review.",
      ShieldCheck,
    ],
  };
  const [title, subtitle, Icon] =
    sectionConfigBySubTab[selectedSubTab] || sectionConfigBySubTab.basic;

  return (
    <div className="space-y-4">
      <ProfileSectionHeader
        title={title}
        subtitle={subtitle}
        icon={Icon}
        isEditing={isEditing}
        onEdit={onEdit}
      />

      {selectedSubTab === "basic" && (
        isEditing ? (
          <div className="grid grid-cols-1 gap-x-4 gap-y-4 sm:grid-cols-2 lg:grid-cols-3">
            <ProfileFieldControl
              label="First Name"
              disabled
              value={employee?.firstName}
              onChange={(value) => onChange("firstName", value)}
              required
            />
            <ProfileFieldControl
              label="Middle Name"
              disabled
              value={employee?.middleName}
              onChange={(value) => onChange("middleName", value)}
            />
            <ProfileFieldControl
              label="Last Name"
              disabled
              value={employee?.lastName}
              onChange={(value) => onChange("lastName", value)}
              required
            />
            <ProfileFieldControl
              label="Name Extension (Jr/III)"
              disabled
              value={employee?.nameExtension}
              onChange={(value) => onChange("nameExtension", value)}
              placeholder="Jr., III"
            />
            <PreferredNameField
              employee={employee}
              canEditColor={canEditPreferredNameColor}
              onChange={onChange}
            />
            <ProfileFieldControl
              label="Birth Date"
              type="formatted-date"
              value={toInputDate(employee?.birthdate)}
              displayValue={employee?.birthdate ? formatLongDisplayDate(employee?.birthdate) : ""}
              onChange={(value) => onChange("birthdate", value)}
              required
            />
            <ProfileFieldControl
              label="Place of Birth"
              value={employee?.placeOfBirth}
              onChange={(value) => onChange("placeOfBirth", value)}
            />
            <ProfileFieldControl
              label="Gender"
              type="select"
              options={["Male", "Female", "Non-binary", "Prefer not to say"]}
              value={employee?.gender}
              onChange={(value) => onChange("gender", value)}
            />
            <ProfileFieldControl
              label="Civil Status"
              type="select"
              options={["Single", "Married", "Separated", "Widowed"]}
              value={employee?.civilStatus}
              onChange={(value) => onChange("civilStatus", value)}
            />
            <ProfileFieldControl
              label="Citizenship"
              value={employee?.citizenship}
              onChange={(value) => onChange("citizenship", value)}
            />
            <ProfileFieldControl
              label="Blood Type"
              type="select"
              options={["A+", "A-", "B+", "B-", "AB+", "AB-", "O+", "O-"]}
              value={employee?.bloodType}
              onChange={(value) => onChange("bloodType", value)}
            />
            <ProfileFieldControl
              label="Height"
              value={employee?.height}
              onChange={(value) => onChange("height", value)}
              placeholder="178 cm"
            />
            <ProfileFieldControl
              label="Weight"
              value={employee?.weight}
              onChange={(value) => onChange("weight", value)}
              placeholder="74 kg"
            />
          </div>
        ) : (
          <div className="grid grid-cols-1 gap-x-4 gap-y-4 sm:grid-cols-2 lg:grid-cols-3">
            <ProfileReadField label="First Name" value={employee?.firstName} />
            <ProfileReadField label="Middle Name" value={employee?.middleName} />
            <ProfileReadField label="Last Name" value={employee?.lastName} />
            <ProfileReadField label="Name Extension (Jr/III)" value={employee?.nameExtension} />
            <ProfileReadField label="Preferred Name" value={employee?.preferredName ? <span style={preferredNameStyle(employee, employee.preferredName)}>{employee.preferredName}</span> : ""} />
            <ProfileReadField label="Birth Date" value={formatLongDisplayDate(employee?.birthdate)} />
            <ProfileReadField label="Place of Birth" value={employee?.placeOfBirth} />
            <ProfileReadField label="Gender" value={employee?.gender} />
            <ProfileReadField label="Civil Status" value={employee?.civilStatus} />
            <ProfileReadField label="Citizenship" value={employee?.citizenship} />
            <ProfileReadField label="Blood Type" value={employee?.bloodType} />
            <ProfileReadField label="Height" value={employee?.height} />
            <ProfileReadField label="Weight" value={employee?.weight} />
          </div>
        )
      )}

      {selectedSubTab === "contact" && (
        isEditing ? (
          <ProfilePanel title="Modify Contact Details">
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3">
              <ProfileFieldControl label="Email" type="email" value={employee?.email} onChange={(v) => onChange("email", v)} required />
              <ProfileFieldControl label="Mobile Number" value={employee?.contact} onChange={(v) => onChange("contact", v)} required />
              <ProfileFieldControl label="Telephone" value={employee?.telephone} onChange={(v) => onChange("telephone", v)} />
            </div>
          </ProfilePanel>
        ) : (
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 2xl:grid-cols-3">
            {[
              { label: "Corporate Email", value: employee?.email, icon: Mail, key: "email", tone: "bg-blue-50 text-blue-600" },
              { label: "Mobile Number", value: employee?.contact, icon: Phone, key: "mobile", tone: "bg-emerald-50 text-emerald-600" },
              { label: "Telephone", value: employee?.telephone, icon: Building2, key: "telephone", tone: "bg-orange-50 text-sibs-orange" },
            ].map((item) => (
              <ProfilePanel key={item.key} className="p-3.5 2xl:p-4">
                <div className="flex items-center gap-2.5 2xl:gap-3">
                  <span className={`flex h-8.5 w-8.5 2xl:h-10 2xl:w-10 shrink-0 items-center justify-center rounded-xl ${item.tone}`}>
                    <item.icon size={17} />
                  </span>
                  <div className="min-w-0">
                    <p className="sibs-text-micro font-extrabold uppercase tracking-wide text-sibs-muted">{item.label}</p>
                    <p className="sibs-text-micro font-semibold text-sibs-muted">Primary contact channel</p>
                  </div>
                </div>
                <div className="mt-3 flex items-center justify-between gap-2 rounded-xl bg-slate-100 px-3 py-2.5">
                  <span className={`min-w-0 break-all font-mono text-[11px] 2xl:text-xs font-extrabold ${hasValue(item.value) ? "text-sibs-navy" : "italic text-sibs-faint"}`}>
                    {hasValue(item.value) ? item.value : "—"}
                  </span>
                  <ProfileCopyButton value={item.value} copyKey={item.key} copiedKey={copiedKey} onCopy={copyValue} />
                </div>
              </ProfilePanel>
            ))}
          </div>
        )
      )}

      {selectedSubTab === "address" && (
        isEditing ? (
          <ProfilePanel title="Update Address Details">
            <div className="space-y-3">
              <ProfileFieldControl label="Residential Address" type="textarea" rows={2} value={employee?.residentialAddress} onChange={(v) => onChange("residentialAddress", v)} required />
              <ProfileFieldControl label="Work Setup" type="select" options={["Hybrid", "WFH", "On-site", "Onsite"]} value={employee?.workSetup} onChange={(v) => onChange("workSetup", v)} className="max-w-sm" />
            </div>
          </ProfilePanel>
        ) : (
          <div className="space-y-3.5 2xl:space-y-4">
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              {[
                ["Residential Address", employee?.residentialAddress, "orange"],
                ...(hasValue(employee?.emergencyAddress)
                  ? [["Emergency Address (Kronos)", employee.emergencyAddress, "orange"]]
                  : []),
                ...(hasValue(employee?.mailingAddress)
                  ? [["Mailing Address (Kronos)", employee.mailingAddress, "navy"]]
                  : []),
                ...(hasValue(employee?.secondaryAddress)
                  ? [["Secondary Address (Kronos)", employee.secondaryAddress, "orange"]]
                  : []),
              ].map(([label, value, accent]) => (
                <ProfilePanel key={label} title={label} accent={accent} className="p-3.5 2xl:p-4">
                  <p className={`min-h-16 2xl:min-h-20 rounded-xl bg-slate-50 p-3 sibs-text-xs font-semibold leading-relaxed ${hasValue(value) ? "text-sibs-navy" : "italic text-sibs-faint"}`}>
                    {hasValue(value) ? value : "—"}
                  </p>
                </ProfilePanel>
              ))}
            </div>
            <ProfilePanel className="p-3.5 2xl:p-4">
              <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
                <div className="flex items-center gap-3">
                  <span className="flex h-9 w-9 2xl:h-10 2xl:w-10 items-center justify-center rounded-xl bg-indigo-50 text-indigo-600">
                    <Building2 size={19} />
                  </span>
                  <div>
                    <h3 className="sibs-text-xs 2xl:sibs-text-sm font-extrabold text-sibs-navy">Active Work Arrangement</h3>
                    <p className="sibs-text-micro font-semibold text-sibs-muted">Current corporate work setup assignment.</p>
                  </div>
                </div>
                <span className="inline-flex items-center gap-1.5 rounded-lg border border-blue-100 bg-blue-50 px-3 py-1.5 sibs-text-micro font-extrabold uppercase tracking-wide text-sibs-navy">
                  <span className="h-1.5 w-1.5 rounded-full bg-sibs-orange" />
                  {employee?.workSetup || "—"}
                </span>
              </div>
            </ProfilePanel>
          </div>
        )
      )}

      {selectedSubTab === "ids" && (
        isEditing ? (
          <ProfilePanel title="Modify Regulatory IDs">
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              <ProfileFieldControl label="GSIS" value={employee?.gsis} onChange={(v) => onChange("gsis", v)} />
              <ProfileFieldControl label="SSS" value={employee?.sss} onChange={(v) => onChange("sss", v)} />
              <ProfileFieldControl label="PhilHealth" value={employee?.phic} onChange={(v) => onChange("phic", v)} />
              <ProfileFieldControl label="PAG-IBIG / HDMF" value={employee?.hdmf} onChange={(v) => onChange("hdmf", v)} />
              <ProfileFieldControl label="TIN" value={employee?.tin} onChange={(v) => onChange("tin", v)} className="sm:col-span-2" />
            </div>
          </ProfilePanel>
        ) : (
          <ProfilePanel className="p-3.5 2xl:p-4">
            <div className="mb-3 flex items-start gap-2.5 rounded-xl border border-amber-200 bg-amber-50 p-2.5 sibs-text-micro font-semibold leading-relaxed text-amber-800">
              <Lock size={15} className="mt-0.5 shrink-0 text-amber-600" />
              Regulatory data is masked by default. Reveal or copy only when authorized.
            </div>
            <div className="divide-y divide-sibs-border-subtle">
              {[
                ["gsis", "GSIS", employee?.gsis],
                ["sss", "Social Security System (SSS)", employee?.sss],
                ["phic", "PhilHealth", employee?.phic],
                ["hdmf", "PAG-IBIG / HDMF", employee?.hdmf],
                ["tin", "Tax Identification Number (TIN)", employee?.tin],
              ].map(([key, label, value]) => (
                <div key={key} className="flex flex-col gap-2 py-2.5 2xl:py-3 first:pt-0 last:pb-0 sm:flex-row sm:items-center sm:justify-between">
                  <div>
                    <p className="sibs-text-micro font-extrabold uppercase tracking-wide text-sibs-muted">{label}</p>
                    <p className="mt-0.5 font-mono sibs-text-xs font-extrabold text-sibs-navy">{maskedValue(value, masked[key])}</p>
                  </div>
                  <div className="flex items-center gap-1 self-end sm:self-auto">
                    <button type="button" onClick={() => setMasked((current) => ({ ...current, [key]: !current[key] }))} className="rounded-lg p-1.5 text-sibs-muted hover:bg-slate-100 hover:text-sibs-navy" title={masked[key] ? "Reveal ID" : "Hide ID"}>
                      {masked[key] ? <Eye size={15} /> : <EyeOff size={15} />}
                    </button>
                    <ProfileCopyButton value={value} copyKey={key} copiedKey={copiedKey} onCopy={copyValue} />
                  </div>
                </div>
              ))}
            </div>
          </ProfilePanel>
        )
      )}

      {isEditing && <ProfileSaveBar label={title} onCancel={onCancel} onSave={onSave} />}
    </div>
  );
}

