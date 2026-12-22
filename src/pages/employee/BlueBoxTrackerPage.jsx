import { useEffect, useMemo, useRef, useState } from "react";
import { createPortal } from "react-dom";
import {
  Archive, CalendarDays, CheckCircle2, Clock3, Gift, RefreshCw, Users, History,
  ShieldCheck, Loader2, ClipboardList, Building2, IdCard, Info,
} from "lucide-react";
import DirectoryAvatarCircle from "@/components/ui/DirectoryAvatarCircle";
import Header from "@/components/layout/Header";
import StatusModal from "@/components/modals/StatusModal";
import SiBSDataLoader from "@/components/ui/SiBSDataLoader";
import {
  DataCard, DatePicker, MetricCard, MetricGrid, MetricCardSkeleton, ModalShell,
  PageHeaderHero, ResponsiveTableShell, SearchInput, SearchSubmitButton,
  SelectDropdown, TableEmptyRow, TablePagination, TableSkeletonRows,
} from "@/components/ui";
import api from "@/lib/axios/api-template";

const ENDPOINT = "/api/employee-blue-box";
const PAGE_SIZE = 15;
const WRITE_HEADERS = { "X-Blue-Box-Request": "1" };
const LABEL_CLASS = "sibs-text-micro font-extrabold tracking-normal text-sibs-navy";
const OPTIONS = [
  { value: "", label: "All Statuses" },
  { value: "pending", label: "Pending" },
  { value: "for-release", label: "For Release" },
  { value: "released", label: "Released" },
  { value: "not-eligible", label: "Not Eligible" },
];
const empty = {
  data: [], total: 0, page: 1, pageSize: PAGE_SIZE,
  counts: { total: 0, pending: 0, forRelease: 0, released: 0, notEligible: 0 },
  filters: { departments: [], accounts: [] },
};
const labelFor = value => OPTIONS.find(option => option.value === value)?.label || "Pending";
const errorText = error => error?.response?.data?.message || error?.message || "Unable to complete the request.";
const dateInputValue = value => String(value || "").slice(0, 10);
const todayLocalDate = () => {
  const now = new Date();
  return `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, "0")}-${String(now.getDate()).padStart(2, "0")}`;
};
const displayDate = (value, withTime = false) => {
  if (!value) return "—";
  const date = new Date(String(value).replace(" ", "T"));
  if (Number.isNaN(date.getTime())) return "—";
  return new Intl.DateTimeFormat("en-US", {
    month: "long", day: "numeric", year: "numeric",
    ...(withTime ? { hour: "numeric", minute: "2-digit", hour12: true } : {}),
  }).format(date);
};
function StatusBadge({ status }) {
  const className = status === "released" ? "sibs-badge-success" :
    status === "for-release" ? "sibs-badge-warning" : "sibs-badge-neutral";
  return <span className={className}>{labelFor(status)}</span>;
}

function BlueBoxEmployeeAvatar({ employee, size = "md", allowRowClick = false }) {
  const employeeName = String(employee?.employeeName || "").trim();
  const profilePictureUrl = String(employee?.profilePictureUrl || "").trim();
  const [failedImageUrl, setFailedImageUrl] = useState("");
  const [previewVisible, setPreviewVisible] = useState(false);
  const [previewPosition, setPreviewPosition] = useState(null);
  const avatarRef = useRef(null);

  const [surname, givenName = ""] = employeeName.split(",", 2);
  const firstName = givenName.trim().split(/\s+/).filter(Boolean)[0] || "";
  const initials = `${firstName[0] || surname[0] || "E"}${surname[0] || ""}`.toUpperCase();
  const canShowImage = Boolean(profilePictureUrl) && failedImageUrl !== profilePictureUrl;

  const updatePreviewPosition = () => {
    if (!avatarRef.current || typeof window === "undefined") return;
    const bounds = avatarRef.current.getBoundingClientRect();
    const previewHeight = 176;
    const gap = 12;
    const placeBelow = bounds.top < previewHeight + gap;
    setPreviewPosition({
      left: bounds.left + bounds.width / 2,
      top: placeBelow ? bounds.bottom + gap : bounds.top - gap,
      placeBelow,
    });
  };

  useEffect(() => {
    if (!previewVisible) return undefined;
    window.addEventListener("resize", updatePreviewPosition);
    window.addEventListener("scroll", updatePreviewPosition, true);
    return () => {
      window.removeEventListener("resize", updatePreviewPosition);
      window.removeEventListener("scroll", updatePreviewPosition, true);
    };
  }, [previewVisible]);

  const avatar = (preview = false) => (
    <DirectoryAvatarCircle name={employeeName} initials={initials} size={preview ? "preview" : size}>
      {canShowImage && (
        <img
          src={profilePictureUrl}
          alt=""
          loading={preview ? "eager" : "lazy"}
          className="absolute inset-0 h-full w-full object-cover"
          onError={() => setFailedImageUrl(profilePictureUrl)}
        />
      )}
    </DirectoryAvatarCircle>
  );

  return (
    <>
      <span
        ref={avatarRef}
        className="relative inline-flex shrink-0 outline-none"
        tabIndex={allowRowClick ? -1 : 0}
        aria-label={`${employeeName || "Employee"} profile picture`}
        onMouseEnter={() => { updatePreviewPosition(); setPreviewVisible(true); }}
        onMouseLeave={() => setPreviewVisible(false)}
        onFocus={() => { updatePreviewPosition(); setPreviewVisible(true); }}
        onBlur={() => setPreviewVisible(false)}
        onClick={allowRowClick ? undefined : (event) => event.stopPropagation()}
        onKeyDown={allowRowClick ? undefined : (event) => event.stopPropagation()}
      >
        {avatar()}
      </span>
      {previewVisible && previewPosition && typeof document !== "undefined"
        ? createPortal(
            <span
              className="employee-avatar-preview pointer-events-none fixed z-[9999] rounded-2xl border border-sibs-border bg-white p-2 shadow-[0_18px_45px_rgba(4,44,81,0.22)]"
              style={{
                left: previewPosition.left,
                top: previewPosition.top,
                transform: previewPosition.placeBelow ? "translate(-50%, 0)" : "translate(-50%, -100%)",
              }}
              aria-hidden="true"
            >
              {avatar(true)}
            </span>,
            document.body,
          )
        : null}
    </>
  );
}



export default function BlueBoxTrackerPage() {
  const [result, setResult] = useState(empty);
  const [page, setPage] = useState(1);
  const [draftSearch, setDraftSearch] = useState("");
  const [search, setSearch] = useState("");
  const [departmentId, setDepartmentId] = useState("");
  const [accountId, setAccountId] = useState("");
  const [status, setStatus] = useState("");
  const [revision, setRevision] = useState(0);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [active, setActive] = useState(null);
  const [form, setForm] = useState({ status: "pending", remarks: "", releaseDate: "" });
  const [saving, setSaving] = useState(false);
  const [saved, setSaved] = useState(null);
  const [history, setHistory] = useState([]);
  const [historyLoading, setHistoryLoading] = useState(false);
  const [historyError, setHistoryError] = useState("");
  const detailRequest = useRef(0);

  // A release date correction is a real change even when status and remarks match.
  const hasChanges = Boolean(active) && (
    form.status !== active.status ||
    form.remarks.trim() !== (active.remarks || "").trim() ||
    (form.status === "released" && form.releaseDate !== dateInputValue(active.issuedAt))
  );

  useEffect(() => {
    let live = true;
    const abort = new AbortController();
    setLoading(true);
    setError("");
    api.get(ENDPOINT, {
      params: { page, search, departmentId, accountId, status },
      signal: abort.signal,
      skipHrisCache: true,
    }).then(({ data }) => {
      if (live) {
        if (!data?.success || !Array.isArray(data.data)) throw new Error("Invalid Blue Box response.");
        setResult(data);
        if (data.page !== page) setPage(data.page);
      }
    }).catch(e => { if (live && e?.code !== "ERR_CANCELED") setError(errorText(e)); })
      .finally(() => { if (live) setLoading(false); });
    return () => { live = false; abort.abort(); };
  }, [page, search, departmentId, accountId, status, revision]);

  const filters = result.filters || empty.filters;
  const departments = [{ value: "", label: "All Departments" }, ...(filters.departments || [])];
  const accounts = [{ value: "", label: "All Accounts" }, ...(filters.accounts || [])
    .filter(account => !departmentId || account.departmentId === departmentId)];
  const employeeCounts = result.counts || empty.counts;
  const pageCount = Math.max(1, Math.ceil(Number(result.total || 0) / PAGE_SIZE));

  const openDetails = row => {
    const id = ++detailRequest.current;
    setSaved(null);
    setActive(row);
    setForm({ status: row.status, remarks: row.remarks || "", releaseDate: dateInputValue(row.issuedAt) });
    setHistory([]);
    setHistoryError("");
    setHistoryLoading(true);
    api.get(`${ENDPOINT}/${encodeURIComponent(row.sibsId)}/history`, { skipHrisCache: true })
      .then(({ data }) => {
        if (id !== detailRequest.current) return;
        if (!data?.success || !Array.isArray(data.data)) throw new Error("History response was invalid.");
        setHistory(data.data);
      }).catch(e => { if (id === detailRequest.current) setHistoryError(errorText(e)); })
      .finally(() => { if (id === detailRequest.current) setHistoryLoading(false); });
  };
  const close = () => {
    if (saving) return;
    detailRequest.current++;
    setActive(null);
    setHistory([]);
    setHistoryError("");
  };
  const submitSearch = () => {
    setSearch(draftSearch.trim());
    setPage(1);
  };
  const save = async () => {
    if (saving || !active || !hasChanges) return;
    if (form.status === "released" && !form.releaseDate) {
      setHistoryError("Select the actual release date before marking this Blue Box as Released.");
      return;
    }
    setSaving(true);
    setHistoryError("");
    try {
      const { data } = await api.put(`${ENDPOINT}/${encodeURIComponent(active.sibsId)}`,
        { status: form.status, remarks: form.remarks, releaseDate: form.status === "released" ? form.releaseDate : null }, { headers: WRITE_HEADERS });
      if (data?.success !== true) {
        throw new Error(data?.message || "The server did not confirm the Blue Box update.");
      }
      // Close the details only after the server confirms the write (or no-op).
      // Present feedback independently of the detail modal's open state.
      detailRequest.current++;
      setActive(null);
      setRevision(value => value + 1);
      setSaved({
        title: data.unchanged === true ? "Blue Box Record Up to Date" : "Blue Box Saved Successfully",
        message: data.unchanged === true
          ? "The Blue Box record is already up to date."
          : `Blue Box status for ${active.employeeName || active.sibsId} was saved successfully as ${labelFor(form.status)}.`,
      });
    } catch (e) {
      setHistoryError(errorText(e));
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="sibs-dashboard-shell">
      <div className="shrink-0"><Header /></div>
      <main className="sibs-dashboard-main-wide">
        <div className="mx-auto flex min-h-full w-full max-w-[1600px] flex-col gap-5 sm:gap-6">
          <PageHeaderHero
            kicker="Workspaces / Employee Records"
            title="Blue Box Tracker"
            description="Monitor employee Blue Box eligibility, release status, and distribution history."
            actions={
              <button type="button" className="sibs-btn-icon"
                onClick={() => setRevision(n => n + 1)}
                aria-label="Refresh Blue Box records">
                <RefreshCw className="h-4 w-4" />
              </button>
            }
          />

          {error && (
            <p role="alert" className="rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm font-semibold text-red-700">
              {error}
            </p>
          )}

          <MetricGrid columns={4} className="w-full">
            {[
              ["Employees", "total", Users, "navy", "Employees in the selected scope"],
              ["Pending", "pending", Clock3, "amber", "Awaiting release confirmation"],
              ["For Release", "forRelease", Gift, "navy", "Prepared for distribution"],
              ["Released", "released", CheckCircle2, "emerald", "Confirmed distribution records"],
            ].map(([name, key, icon, tone, description]) =>
              loading
                ? <MetricCardSkeleton key={key} label={name} />
                : <MetricCard key={key} label={name}
                    value={Number(employeeCounts[key] || 0).toLocaleString("en-PH")}
                    icon={icon} tone={tone} description={description} />
            )}
          </MetricGrid>

          <section className="sibs-page-card-in sibs-card flex shrink-0 grow flex-col overflow-hidden rounded-2xl border border-sibs-border bg-white shadow-xs font-jakarta">
            <div className="border-b border-sibs-border p-4 sm:p-5 2xl:p-6">
              <h3 className="font-heading text-sm font-bold tracking-tight text-sibs-navy 2xl:text-base">
                Employee Blue Box Records
              </h3>
              <p className="mt-1 sibs-text-xs text-sibs-muted">
                Select an employee to review eligibility, manage Blue Box distribution, or view release history.
              </p>
              <div className="mt-4 flex flex-col gap-3 overflow-visible xl:flex-row xl:items-end">
                <div className="relative w-full min-w-0 xl:min-w-[180px] xl:flex-[1_1_220px] 2xl:min-w-[280px] 2xl:flex-[1_1_360px]">
                  <SearchInput
                    label="Search" labelClassName={LABEL_CLASS}
                    value={draftSearch} onChange={setDraftSearch} onSearch={submitSearch}
                    placeholder="Search employee name or SiBS ID, then press Enter"
                    showMobileSearch={false}
                  />
                </div>
                <div className="w-full xl:w-[150px] 2xl:w-[210px] xl:flex-none">
                  <SelectDropdown
                    label="Department" labelClassName={LABEL_CLASS}
                    className="sibs-employee-directory-filter"
                    value={departmentId} options={departments}
                    onChange={value => { setDepartmentId(value); setAccountId(""); setPage(1); }}
                    clearable={false} searchable
                  />
                </div>
                <div className="w-full xl:w-[150px] 2xl:w-[210px] xl:flex-none">
                  <SelectDropdown
                    label="Account" labelClassName={LABEL_CLASS}
                    className="sibs-employee-directory-filter"
                    value={accountId} options={accounts}
                    onChange={value => { setAccountId(value); setPage(1); }}
                    clearable={false} searchable
                  />
                </div>
                <div className="w-full xl:w-[150px] 2xl:w-[210px] xl:flex-none">
                  <SelectDropdown
                    label="Release Status" labelClassName={LABEL_CLASS}
                    className="sibs-employee-directory-filter"
                    value={status} options={OPTIONS}
                    onChange={value => { setStatus(value); setPage(1); }}
                    clearable={false}
                  />
                </div>
              </div>
              <SearchSubmitButton onSearch={submitSearch} className="mt-4" />
            </div>

            <div className="min-h-0 flex-1 p-4 sm:p-5 2xl:p-6">
              <div className="overflow-hidden rounded-xl border border-sibs-border bg-white shadow-xs">
                <ResponsiveTableShell
                  desktopContent={
                    <div className="max-h-[480px] overflow-auto sibs-scrollbar 2xl:max-h-[640px]">
                      <table className="w-full min-w-[760px] table-fixed border-collapse text-left">
                        <thead className="sticky top-0 z-10 bg-sibs-surface">
                          <tr className="border-b border-sibs-border">
                            {["Employee", "SiBS ID", "Department / Account", "Release Status", "Release Date"].map((title, index) =>
                              <th key={title} scope="col"
                                style={{ width: ["30%", "12%", "28%", "15%", "15%"][index] }}
                                className="px-3 py-2.5 sibs-text-micro font-extrabold uppercase tracking-wider text-sibs-muted 2xl:px-4 2xl:py-3">
                                {title}
                              </th>
                            )}
                          </tr>
                        </thead>
                        <tbody className="divide-y divide-sibs-border">
                          {loading
                            ? <TableSkeletonRows count={15} columns={5} cellClassName="px-3 py-3 align-middle 2xl:px-4" />
                            : !result.data.length
                              ? <TableEmptyRow colSpan={5} title="No employee Blue Box records found" />
                              : result.data.map(row =>
                                <tr key={row.sibsId} role="button" tabIndex={0}
                                  aria-label={`View Blue Box details for ${row.employeeName}`}
                                  onClick={() => openDetails(row)}
                                  onKeyDown={e => {
                                    if (e.key === "Enter" || e.key === " ") {
                                      e.preventDefault();
                                      openDetails(row);
                                    }
                                  }}
                                  className="group cursor-pointer transition-colors hover:bg-sibs-cream-light focus-visible:bg-sibs-cream-light focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-sibs-orange/30">
                                  <td className="px-3 py-3 align-middle 2xl:px-4">
                                    <div className="flex min-w-0 items-center gap-3">
                                      <BlueBoxEmployeeAvatar employee={row} allowRowClick />
                                      <span className="min-w-0 break-words sibs-text-xs font-extrabold text-sibs-navy">
                                        {row.employeeName}
                                      </span>
                                    </div>
                                  </td>
                                  <td className="px-3 py-3 align-middle sibs-text-xs font-extrabold text-sibs-navy 2xl:px-4">
                                    {row.sibsId}
                                  </td>
                                  <td className="px-3 py-3 align-middle sibs-text-xs 2xl:px-4">
                                    <div className="font-extrabold text-sibs-navy">{row.departmentName || "—"}</div>
                                    <div className="mt-0.5 text-sibs-muted">{row.accountName || "—"}</div>
                                  </td>
                                  <td className="px-3 py-3 align-middle 2xl:px-4"><StatusBadge status={row.status} /></td>
                                  <td className="px-3 py-3 align-middle sibs-text-xs text-sibs-navy 2xl:px-4">
                                    {displayDate(row.issuedAt)}
                                  </td>
                                </tr>
                              )
                          }
                        </tbody>
                      </table>
                    </div>
                  }
                  mobileContent={
                    <div className="space-y-3 p-3.5 sm:p-4">
                      {loading
                        ? <DataCard.Skeleton count={5} lines={3} />
                        : !result.data.length
                          ? <DataCard.Empty title="No employee Blue Box records found" />
                          : result.data.map(row =>
                            <button key={row.sibsId} type="button" onClick={() => openDetails(row)}
                              className="block w-full rounded-xl text-left transition hover:shadow-sm focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-sibs-orange">
                              <DataCard>
                                <DataCard.Header avatar={<BlueBoxEmployeeAvatar employee={row} allowRowClick />}
                                  title={row.employeeName}
                                  subtitle={`SiBS ID: ${row.sibsId}`}
                                  badge={<StatusBadge status={row.status} />} />
                                <DataCard.ContextRow>
                                  <span>{row.departmentName || "—"} · {row.accountName || "—"}</span>
                                  <span>{displayDate(row.issuedAt)}</span>
                                </DataCard.ContextRow>
                              </DataCard>
                            </button>
                          )
                      }
                    </div>
                  }
                />
              </div>
            </div>
            <div className="shrink-0 px-4 pb-4 sm:px-5 sm:pb-5">
              <TablePagination
                currentPage={result.page || page} totalPages={pageCount}
                totalRecords={result.total || 0} loadedCount={result.data?.length || 0}
                pageSize={PAGE_SIZE} recordLabel="employees"
                onPageChange={setPage} loading={loading}
              />
            </div>
          </section>
        </div>
      </main>

      <ModalShell
        open={!!active} onClose={close} closeDisabled={saving} autoDetectDirty={false}
        title="Blue Box Details" subtitle="Employee eligibility, distribution, and audit history."
        icon={Gift} maxWidth="max-w-6xl"
        bodyClassName="bg-sibs-surface p-4 sm:p-5"
        footerMeta={active ? <span className="sibs-text-xs text-sibs-muted">SiBS ID: {active.sibsId}</span> : null}
        footer={
          <>
            <button type="button" className="sibs-btn-secondary" onClick={close} disabled={saving}>
              Close
            </button>
            <button type="button" className="sibs-btn-primary" onClick={save}
              disabled={saving || !hasChanges}>
              {saving && <Loader2 className="h-4 w-4 animate-spin" />}
              {saving ? "Saving…" : "Save Changes"}
            </button>
          </>
        }
      >
        {saving ? (
          <div className="flex min-h-[240px] items-center justify-center rounded-2xl border border-sibs-border bg-white">
            <SiBSDataLoader
              title="Saving Blue Box record…"
              description="Recording your release status and remarks."
              note="Please keep this window open until saving is complete."
            />
          </div>
        ) : active && (
          <div className="space-y-4">
            <div className="grid gap-3 md:grid-cols-[2fr_1fr]">
              <div className="sibs-card flex min-w-0 items-center gap-4 rounded-2xl border border-sibs-border bg-white p-4 sm:p-5">
                <BlueBoxEmployeeAvatar employee={active} size="md" />
                <div className="min-w-0">
                  <h3 className="font-heading text-base font-extrabold text-sibs-navy sm:text-lg">
                    {active.employeeName}
                  </h3>
                  <p className="mt-1 sibs-text-xs text-sibs-muted">
                    SiBS ID: <strong className="text-sibs-navy">{active.sibsId}</strong>
                  </p>
                  <p className="mt-0.5 sibs-text-xs text-sibs-muted">
                    {active.departmentName || "—"} · {active.accountName || "—"}
                  </p>
                </div>
              </div>
              <div className="sibs-card flex items-center gap-3 rounded-2xl border border-sibs-border bg-white p-4 sm:p-5">
                <span className="rounded-xl bg-sibs-surface p-2.5 text-sibs-navy">
                  <CheckCircle2 className="h-5 w-5" />
                </span>
                <div className="min-w-0 flex-1">
                  <p className="sibs-text-xs text-sibs-muted">Blue Box Status</p>
                  <p className="mt-1 font-heading font-bold text-sibs-navy">{labelFor(active.status)}</p>
                </div>
                <StatusBadge status={active.status} />
              </div>
            </div>

            <section className="sibs-card rounded-2xl border border-sibs-border bg-white p-4 sm:p-5">
              <div className="mb-4 flex items-center gap-3 border-b border-sibs-border pb-4">
                <span className="rounded-xl bg-sibs-surface p-2.5 text-sibs-navy">
                  <Info className="h-5 w-5" />
                </span>
                <div>
                  <h4 className="font-heading text-sm font-bold text-sibs-navy">Blue Box Information</h4>
                  <p className="sibs-text-xs text-sibs-muted">Employee details and current distribution status</p>
                </div>
              </div>
              <div className="grid gap-x-5 gap-y-5 sm:grid-cols-2 lg:grid-cols-3">
                {[
                  { label: "SiBS ID", value: active.sibsId, icon: IdCard },
                  { label: "Department", value: active.departmentName || "—", icon: Building2 },
                  { label: "Account", value: active.accountName || "—", icon: ClipboardList },
                  { label: "Release Status", value: labelFor(active.status), icon: ShieldCheck },
                  { label: "Release Date", value: displayDate(active.issuedAt), icon: CalendarDays },
                  { label: "Last Updated", value: displayDate(active.updatedAt, true), icon: Clock3 },
                ].map(field => {
                  const FieldIcon = field.icon;
                  return (
                    <div key={field.label} className="flex min-w-0 items-start gap-3">
                      <FieldIcon className="mt-1 h-4 w-4 shrink-0 text-sibs-navy" aria-hidden="true" />
                      <div className="min-w-0">
                        <p className="sibs-text-xs text-sibs-muted">{field.label}</p>
                        <p className="mt-1 break-words sibs-text-xs font-extrabold text-sibs-navy">{field.value}</p>
                      </div>
                    </div>
                  );
                })}
              </div>
            </section>

            <section className="sibs-card rounded-2xl border border-sibs-border bg-white p-4 sm:p-5">
              <div className="mb-4 flex items-center gap-3 border-b border-sibs-border pb-4">
                <span className="rounded-xl bg-sibs-surface p-2.5 text-sibs-navy">
                  <ShieldCheck className="h-5 w-5" />
                </span>
                <div>
                  <h4 className="font-heading text-sm font-bold text-sibs-navy">Update Blue Box Release</h4>
                  <p className="sibs-text-xs text-sibs-muted">
                    Confirm distribution only after the employee has actually received the Blue Box.
                  </p>
                </div>
              </div>
              <div className="grid gap-4 sm:grid-cols-2">
                <SelectDropdown label="Release Status" labelClassName={LABEL_CLASS}
                  className="sibs-employee-directory-filter"
                  options={OPTIONS.filter(option => option.value)}
                  value={form.status}
                  onChange={value => setForm(f => ({ ...f, status: value, releaseDate: value === "released" ? (f.releaseDate || todayLocalDate()) : f.releaseDate }))}
                  clearable={false}
                />
                <div>
                  <DatePicker
                    label="Release Date"
                    labelClassName={LABEL_CLASS}
                    value={form.releaseDate}
                    max={todayLocalDate()}
                    onChange={value => setForm(current => ({ ...current, releaseDate: value }))}
                    disabled={saving}
                    placeholder="Select release date"
                    clearable
                    showToday
                  />
                  <p id="blue-box-release-date-help" className="mt-1 sibs-text-xs text-sibs-muted">
                    Select the actual date received. It is recorded when Release Status is set to Released.
                  </p>
                </div>
              </div>
              <label htmlFor="blue-box-remarks" className={`mt-4 block ${LABEL_CLASS}`}>
                Remarks
              </label>
              <textarea id="blue-box-remarks"
                className="sibs-input mt-2 min-h-[96px] w-full resize-y p-3"
                value={form.remarks}
                onChange={e => setForm(f => ({ ...f, remarks: e.target.value }))}
                maxLength={1500}
                placeholder="Eligibility decision, distribution notes, or follow-up information"
              />
            </section>

            <section className="sibs-card rounded-2xl border border-sibs-border bg-white p-4 sm:p-5">
              <div className="mb-4 flex items-center gap-3 border-b border-sibs-border pb-4">
                <span className="rounded-xl bg-sibs-surface p-2.5 text-sibs-navy">
                  <History className="h-5 w-5" />
                </span>
                <div>
                  <h4 className="font-heading text-sm font-bold text-sibs-navy">Release History</h4>
                  <p className="sibs-text-xs text-sibs-muted">Release decisions, dates, and responsible personnel</p>
                </div>
              </div>

              {historyError && (
                <p role="alert" className="mb-3 rounded-lg border border-red-200 bg-red-50 p-3 text-sm text-red-700">
                  {historyError}
                </p>
              )}
              {historyLoading ? (
                <div className="flex items-center gap-2 text-sm text-sibs-muted">
                  <Loader2 className="h-4 w-4 animate-spin" /> Loading history…
                </div>
              ) : !history.length ? (
                <p className="sibs-text-xs text-sibs-muted">No distribution updates recorded yet.</p>
              ) : (
                <div className="space-y-3">
                  {history.map(item => (
                    <div key={item.id} className="rounded-xl border border-sibs-border bg-white p-4">
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <span className="sibs-text-xs font-extrabold text-sibs-navy">
                          {item.employeeName} (SiBS ID {item.sibsId})
                        </span>
                        <StatusBadge status={item.newStatus} />
                      </div>
                      <div className="mt-3 space-y-1.5">
                        <p className="sibs-text-xs text-sibs-muted">
                          Updated Date: <strong className="text-sibs-navy">{displayDate(item.changedAt, true)}</strong>
                        </p>
                        <p className="sibs-text-xs text-sibs-muted">
                          Updated By: <strong className="text-sibs-navy">
                            {`SiBS ID: ${item.changedBy}${item.changedByName ? ` - ${item.changedByName}` : ""}`.toUpperCase()}
                          </strong>
                        </p>
                        <p className="sibs-text-xs text-sibs-muted">
                          Change: <strong className="text-sibs-navy">
                            {labelFor(item.previousStatus)} → {labelFor(item.newStatus)}
                          </strong>
                        </p>
                        {item.remarks && (
                          <p className="sibs-text-xs text-sibs-muted">
                            Remarks: <strong className="break-words text-sibs-navy">{item.remarks}</strong>
                          </p>
                        )}
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </section>
          </div>
        )}
      </ModalShell>
      <StatusModal
        open={!!saved}
        type="success"
        section="Blue Box Tracker"
        title={saved?.title}
        message={saved?.message}
        confirmLabel="OK"
        onClose={() => setSaved(null)}
        onConfirm={() => setSaved(null)}
        initialFocus="dialog"
      />
    </div>
  );
}
