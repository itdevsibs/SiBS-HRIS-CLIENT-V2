import { formatHrisDateLocalized } from "@/lib/axios/dateFormatter";
import React, { useCallback, useEffect, useMemo, useState } from "react";
import { AlertTriangle, CalendarDays, RefreshCw } from "lucide-react";
import { getRecruitmentHolidays } from "../../../lib/axios/getRecruitmentSettings";
import DataCard from "../../ui/DataCard";
import EmptyStatePanel from "../../ui/EmptyStatePanel";
import ResponsiveTableShell from "../../ui/ResponsiveTableShell";
import SelectDropdown from "../../ui/SelectDropdown";
import SiBSDataLoader from "../../ui/SiBSDataLoader";
import TableEmptyRow from "../../ui/TableEmptyRow";
import { TableSkeletonRows } from "../../ui/TableSkeleton";

function formatHolidayDate(value) {
  return formatHrisDateLocalized(value, "en-PH", {
    weekday: "long",
    month: "long",
    day: "numeric",
    year: "numeric",
  });
}

export default function RecruitmentHolidayCalendar() {
  const [holidays, setHolidays] = useState([]);
  const [year, setYear] = useState("");
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState("");

  const loadHolidays = useCallback(async (forceRefresh = false) => {
    setLoading(true);
    setLoadError("");
    try {
      const response = await getRecruitmentHolidays({ forceRefresh });
      // Do not silently display the old HRIS-local calendar if the client
      // has been deployed before the corresponding production-source server.
      if (response?.success !== true || response.source !== "KRONOS_PRODUCTION" ||
          response.readOnly !== true || !Array.isArray(response.data)) {
        throw new Error("The server has not returned a verified Kronos production holiday calendar.");
      }
      setHolidays(response.data);
      setYear((previous) =>
        previous && !response.data.some((row) => row.holidayDate?.startsWith(previous + "-"))
          ? "" : previous,
      );
    } catch (error) {
      setHolidays([]);
      setLoadError(
        error?.response?.data?.message || error?.message ||
          "Kronos production holiday calendar is unavailable.",
      );
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => { void loadHolidays(); }, [loadHolidays]);

  const yearOptions = useMemo(() => {
    const years = [...new Set(holidays.map(({ holidayDate }) => holidayDate.slice(0, 4)))].sort().reverse();
    return [{ value: "", label: "All years" }, ...years.map((value) => ({ value, label: value }))];
  }, [holidays]);

  const visibleHolidays = useMemo(() =>
    holidays.filter((row) => !year || row.holidayDate.startsWith(year + "-"))
      .sort((a, b) => b.holidayDate.localeCompare(a.holidayDate) || a.holidayName.localeCompare(b.holidayName)),
  [holidays, year]);

  const emptyProps = loadError ? {
    icon: AlertTriangle,
    title: "Holiday Calendar Unavailable",
    description: loadError,
    actionLabel: "Retry",
    onAction: () => void loadHolidays(true),
  } : {
    icon: CalendarDays,
    title: year ? "No holidays for this year" : "No holidays returned by Kronos",
    description: year ? "Select another year to view holiday records." : "No holiday dates have been returned by the production calendar.",
  };

  return (
    <section className="sibs-card min-w-0 overflow-hidden font-jakarta shadow-xs">
      <div className="border-b border-sibs-border p-4 sm:p-5 2xl:p-6">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="min-w-0">
            <h2 className="sibs-card-title">Interview Follow-up Holidays</h2>
            <p className="sibs-card-subtitle">
              Read-only holiday calendar from Kronos Production. Recorded holiday dates are excluded from recruitment working-day calculations.
            </p>
          </div>
          <button type="button" className="sibs-btn-secondary shrink-0"
            disabled={loading} onClick={() => void loadHolidays(true)}>
            <RefreshCw size={14} className={loading ? "animate-spin" : ""} aria-hidden="true" />
            Refresh
          </button>
        </div>

        <div className="mt-4 flex flex-wrap items-end justify-between gap-3">
          <div className="w-full min-w-0 sm:w-[220px]">
            <SelectDropdown
              label="Year"
              labelClassName="sibs-field-label"
              value={year}
              options={yearOptions}
              onChange={setYear}
              disabled={loading || Boolean(loadError)}
              clearable={false}
              buttonClassName="h-8.5 2xl:h-10 rounded-xl"
            />
          </div>
          {!loading && !loadError && (
            <span className="sibs-badge-neutral">
              {`${visibleHolidays.length} ${visibleHolidays.length === 1 ? "holiday" : "holidays"}`}
            </span>
          )}
        </div>
      </div>

      <div className="p-3.5 sm:p-4 2xl:p-5">
        <div className="sibs-table-shell">
          <ResponsiveTableShell
            desktopContent={
              <div className="overflow-x-auto sibs-scrollbar">
                <table className="w-full min-w-[780px] border-collapse text-left" aria-label="Kronos production holidays">
                  <thead className="sibs-table-head">
                    <tr>
                      <th scope="col" className="sibs-table-th w-[24%]">Holiday Date</th>
                      <th scope="col" className="sibs-table-th">Holiday Name</th>
                      <th scope="col" className="sibs-table-th w-[12%]">Type</th>
                      <th scope="col" className="sibs-table-th w-[18%]">Location</th>
                      <th scope="col" className="sibs-table-th w-[12%]">Occurrence</th>
                    </tr>
                  </thead>
                  <tbody>
                    {loading ? (
                      <TableSkeletonRows columns={5} count={5} title="Loading Kronos holidays..." />
                    ) : loadError || !visibleHolidays.length ? (
                      <TableEmptyRow colSpan={5} {...emptyProps} />
                    ) : visibleHolidays.map((holiday) => (
                      <tr key={holiday.id} className="sibs-table-row last:border-b-0">
                        <td className="sibs-table-td font-semibold whitespace-nowrap">{formatHolidayDate(holiday.holidayDate)}</td>
                        <td className="sibs-table-td break-words font-extrabold">{holiday.holidayName}</td>
                        <td className="sibs-table-td"><span className="sibs-badge-info">{holiday.holidayType}</span></td>
                        <td className="sibs-table-td font-semibold">{holiday.location}</td>
                        <td className="sibs-table-td font-semibold">{holiday.occurrence}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            }
            mobileContent={
              loading ? (
                <div className="flex min-h-40 items-center justify-center p-4">
                  <SiBSDataLoader title="Loading Kronos holidays..." />
                </div>
              ) : loadError || !visibleHolidays.length ? (
                <EmptyStatePanel {...emptyProps} />
              ) : (
                <div className="space-y-3 p-3">
                  {visibleHolidays.map((holiday, index) => (
                    <DataCard key={holiday.id} index={index}>
                      <div className="flex items-start justify-between gap-2">
                        <div className="min-w-0">
                          <p className="break-words sibs-text-sm font-extrabold text-sibs-navy">{holiday.holidayName}</p>
                          <p className="mt-1 sibs-text-xs text-sibs-muted">{formatHolidayDate(holiday.holidayDate)}</p>
                        </div>
                        <span className="sibs-badge-info shrink-0">{holiday.holidayType}</span>
                      </div>
                      <DataCard.ContextRow>
                        <span>{holiday.location}</span>
                        <span>{holiday.occurrence}</span>
                      </DataCard.ContextRow>
                    </DataCard>
                  ))}
                </div>
              )
            }
          />
        </div>
      </div>
    </section>
  );
}
