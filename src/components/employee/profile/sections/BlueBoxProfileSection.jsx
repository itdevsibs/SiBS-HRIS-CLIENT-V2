import { useEffect, useState } from "react";
import { AlertCircle, CalendarDays, Gift, Loader2, RefreshCw } from "lucide-react";
import api from "../../../../lib/axios/api-template";
import {
  formatLongDisplayDate,
  getProfileSibsId,
} from "../../../../lib/utils/employees/employeeProfileHelpers.js";
import ProfileSectionHeader from "../shared/ProfileSectionHeader.jsx";
import ProfilePanel from "../shared/ProfilePanel.jsx";

const STATUS = {
  pending: { label: "Pending", badge: "sibs-badge-neutral" },
  "for-release": { label: "For Release", badge: "sibs-badge-warning" },
  released: { label: "Released", badge: "sibs-badge-success" },
  "not-eligible": { label: "Not Eligible", badge: "sibs-badge-neutral" },
};

export default function BlueBoxProfileSection({ employee }) {
  const sibsId = getProfileSibsId(employee);
  const [request, setRequest] = useState({ id: "", loading: true, data: null, error: "" });
  const [revision, setRevision] = useState(0);

  useEffect(() => {
    if (!sibsId) return;
    const controller = new AbortController();
    setRequest({ id: sibsId, loading: true, data: null, error: "" });
    api.get(`/api/employee-blue-box/${encodeURIComponent(sibsId)}/status`, {
      signal: controller.signal,
      timeout: 20000,
      withCredentials: true,
    }).then(({ data }) => {
      if (!controller.signal.aborted) {
        if (!data?.success || data.data?.sibsId !== sibsId ||
            (data.data.status !== null && !Object.hasOwn(STATUS, data.data.status))) {
          throw new Error("Invalid Blue Box status response.");
        }
        setRequest({ id: sibsId, loading: false, data: data.data, error: "" });
      }
    }).catch(error => {
      if (controller.signal.aborted) return;
      const message = error?.response?.status === 403
        ? "You do not have permission to view this Blue Box status."
        : "Unable to load the Blue Box status. Please try again.";
      setRequest({ id: sibsId, loading: false, data: null, error: message });
    });
    return () => controller.abort();
  }, [sibsId, revision]);

  const loading = Boolean(sibsId) && (request.id !== sibsId || request.loading);
  const data = request.id === sibsId ? request.data : null;
  const error = !sibsId ? "Employee SiBS ID is unavailable." : request.id === sibsId ? request.error : "";
  const status = data?.status ? STATUS[data.status] : null;

  return (
    <div className="space-y-4">
      <ProfileSectionHeader
        title="Blue Box Status"
        subtitle="Distribution status from the Blue Box Tracker."
        icon={Gift}
      />
      <ProfilePanel>
        {loading ? (
          <div role="status" className="flex min-h-[140px] items-center justify-center gap-2 sibs-text-xs font-semibold text-sibs-muted">
            <Loader2 size={20} className="animate-spin text-sibs-orange" aria-hidden="true" />
            Loading Blue Box status…
          </div>
        ) : error ? (
          <div role="alert" className="flex flex-wrap items-center justify-between gap-3 rounded-lg border border-red-200 bg-red-50 p-3 sibs-text-xs text-red-700">
            <span className="inline-flex items-center gap-2"><AlertCircle size={16} />{error}</span>
            {sibsId && <button type="button" className="sibs-btn-secondary" onClick={() => setRevision(v => v + 1)}>Retry</button>}
          </div>
        ) : (
          <div className="space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-sibs-border bg-white p-3.5">
              <div className="flex min-w-0 items-center gap-3">
                <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-blue-50 text-sibs-navy"><Gift size={19} aria-hidden="true" /></span>
                <div className="min-w-0">
                  <p className="sibs-text-xs font-semibold text-sibs-muted">Release Status</p>
                  <p className="mt-1 font-heading font-bold text-sibs-navy">{status?.label || "No record available"}</p>
                </div>
              </div>
              <div className="flex items-center gap-2">
                {status && <span className={status.badge}>{status.label}</span>}
                <button type="button" title="Refresh Blue Box status" aria-label="Refresh Blue Box status" className="sibs-btn-icon" onClick={() => setRevision(v => v + 1)}>
                  <RefreshCw size={15} aria-hidden="true" />
                </button>
              </div>
            </div>
            <div className="grid gap-3 sm:grid-cols-2">
              {[
                { label: "Release Date", value: data?.status === "released" ? formatLongDisplayDate(data.releaseDate) : "—" },
                { label: "Last Updated", value: formatLongDisplayDate(data?.updatedDate) },
              ].map(field => (
                <div key={field.label} className="flex items-center gap-3 rounded-xl border border-sibs-border bg-white p-3.5">
                  <CalendarDays size={16} className="shrink-0 text-sibs-navy" aria-hidden="true" />
                  <div className="min-w-0">
                    <p className="sibs-text-xs text-sibs-muted">{field.label}</p>
                    <p className="mt-1 break-words sibs-text-xs font-extrabold text-sibs-navy">{field.value}</p>
                  </div>
                </div>
              ))}
            </div>
          </div>
        )}
      </ProfilePanel>
    </div>
  );
}
