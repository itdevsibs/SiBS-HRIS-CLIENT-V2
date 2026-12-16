import { SiBSTableLoadingRow } from "@/components/ui/TableSkeleton";
import React from "react";
import { Eye, Check, X, History, FileText } from "lucide-react";
import { useOffers } from "../../../services/context/OffersContext";
import PaginationTable from "../../../services/pagination/PaginationTable";
import { ResponsiveTableShell } from "@/components/ui";
import OfferMobileCards from "./OfferMobileCards";
import useOfferApprovalDocument from "../../../hooks/offers/useOfferApprovalDocument";
import { getStatusClass } from "../../../lib/utils/offers/offerHelpers";
import {
  getLatestNegotiationSummary,
  getOfferEvaluationScores,
} from "../../../lib/utils/offers/offerEvaluationHistory";

function ApprovalActionButtons({
  offer,
  onApproveReject,
  onOpenApprovalDocument,
  openingApprovalDocument = false,
}) {
  return (
    <>
      <button
        type="button"
        disabled={openingApprovalDocument}
        onClick={() => onApproveReject?.(offer, "Rejected")}
        className="inline-flex h-8.5 w-8.5 shrink-0 items-center justify-center rounded-[10px] border border-red-200 bg-red-50 text-red-600 transition hover:bg-red-100"
        title="Decline offer"
      >
        <X size={15} />
      </button>

        <button
          type="button"
          disabled={openingApprovalDocument}
          onClick={() => onOpenApprovalDocument?.(offer)}
          className="inline-flex h-8.5 w-8.5 shrink-0 items-center justify-center rounded-[10px] bg-sibs-navy text-white transition hover:bg-sibs-navy-hover"
          title="Review contract and approve offer"
        >
          <Check size={15} />
        </button>
    </>
  );
}

function EvaluationScoreLines({ offer }) {
  const scores = getOfferEvaluationScores(offer);

  return (
    <div className="min-w-0 space-y-1">
      {[
        ["Assessment", scores.assessment.display],
        ["Job Evaluation", scores.jobEvaluation.display],
        ["Final Interview", scores.finalInterview.display],
      ].map(([label, value]) => (
        <div key={label} className="flex min-w-0 items-center justify-between gap-3">
          <span className="truncate text-[10px] font-bold text-sibs-muted">
            {label}
          </span>
          <span className="shrink-0 text-[11px] font-extrabold tabular-nums text-sibs-navy">
            {value}
          </span>
        </div>
      ))}
    </div>
  );
}

function NegotiationSummary({ offer, onViewHistory }) {
  const summary = getLatestNegotiationSummary(offer);

  return (
    <div className="min-w-0">
      <div className="flex flex-wrap items-center gap-1.5">
        <span className="rounded-full border border-blue-100 bg-sky-50 px-2 py-0.5 text-[9px] font-extrabold uppercase tabular-nums text-sibs-navy">
          Version {summary.versionNumber}
        </span>

        <span className="truncate text-[10px] font-extrabold text-sibs-secondary">
          {summary.hasNegotiation ? summary.status : "Original Offer"}
        </span>
      </div>

      <p
        title={summary.remark || "No negotiation history"}
        className="mt-1 line-clamp-2 text-[10px] font-semibold leading-4 text-sibs-muted"
      >
        {summary.remark || "No negotiation history"}
      </p>

      <button
        type="button"
        onClick={onViewHistory}
        className="mt-1.5 inline-flex items-center gap-1 text-[10px] font-extrabold text-sibs-navy transition hover:text-sibs-orange"
      >
        <History size={12} />
        View History
      </button>
    </div>
  );
}

export default function OfferRecordsTable({
  offersOverride = null,
  routeFilterActive = false,
  emptyMessage = "No offered candidates found from Candidate Pipeline.",
  isLoading: propIsLoading,
}) {
  const {
    filteredOffers = [],
    offerList = [],
    setSelectedOffer,
    handleApproval,
    openStatusModal,
    canCurrentUserApproveOffer,
    getOfferApprovalStatus,
    getOfferDisplayStatus,
    isLoading: contextIsLoading = false,
  } = useOffers() || {};

  const { openApprovalDocument, openingApprovalDocument } = useOfferApprovalDocument(openStatusModal);
  const isLoading = propIsLoading ?? contextIsLoading;

  const displayedOffers = Array.isArray(offersOverride)
    ? offersOverride
    : filteredOffers;

  const totalOffers = routeFilterActive
    ? displayedOffers.length
    : offerList.length;

  function getApprovalStatus(offer) {
    return getOfferApprovalStatus
      ? getOfferApprovalStatus(offer)
      : offer.offerApprovalStatus || offer.status || "For Review";
  }

  function getDisplayStatus(offer) {
    if (typeof getOfferDisplayStatus === "function") {
      return getOfferDisplayStatus(offer);
    }

    const responseStatus = String(
      offer.offerResponseStatus ||
        offer.offer_response_status ||
        offer.candidateResponse ||
        offer.candidate_response ||
        offer.offerDecision ||
        offer.offer_decision ||
        "",
    )
      .trim()
      .toLowerCase();

    if (["negotiate", "negotiation"].includes(responseStatus)) {
      return "Negotiation";
    }

    return getApprovalStatus(offer);
  }

  function isAuthorizedApproverForOffer(offer) {
    return typeof canCurrentUserApproveOffer === "function"
      ? canCurrentUserApproveOffer(offer)
      : Boolean(canCurrentUserApproveOffer);
  }

  function openOffer(offer, section = "") {
    setSelectedOffer(
      section
        ? {
            ...offer,
            __openSection: section,
          }
        : offer,
    );
  }

  return (
    <div className="flex flex-1 flex-col p-3.5 font-jakarta sm:p-4 2xl:p-5">
      <ResponsiveTableShell
        mobileContent={
          <OfferMobileCards
            offersOverride={displayedOffers}
            emptyMessage={emptyMessage}
            isLoading={isLoading}
          />
        }
        desktopContent={
          <div className="overflow-x-auto rounded-[10px] border border-sibs-border bg-white">
            <table className="w-full min-w-[1180px] table-fixed border-separate border-spacing-0 text-left">
            <thead className="sibs-data-table-head sticky top-0 z-10 bg-sibs-surface">
              <tr className="sibs-data-table-head-row">
                <th className="sibs-data-table-th px-3 2xl:px-4 py-2 2xl:py-2.5 w-[18%] text-left">Candidate</th>
                <th className="sibs-data-table-th px-3 2xl:px-4 py-2 2xl:py-2.5 w-[15%] text-left">Final Role / Account</th>
                <th className="sibs-data-table-th px-3 2xl:px-4 py-2 2xl:py-2.5 w-[14%] text-left">Evaluation Scores</th>
                <th className="sibs-data-table-th px-3 2xl:px-4 py-2 2xl:py-2.5 w-[17%] text-left">Negotiation</th>
                <th className="sibs-data-table-th px-3 2xl:px-4 py-2 2xl:py-2.5 w-[10%] text-center">Status</th>
                <th className="sibs-data-table-th px-3 2xl:px-4 py-2 2xl:py-2.5 w-[16%] text-left">Owner</th>
                <th className="sibs-data-table-th px-3 2xl:px-4 py-2 2xl:py-2.5 w-[10%] text-right">Actions</th>
              </tr>
            </thead>

            <tbody>
              {isLoading ? (
                <SiBSTableLoadingRow title="Loading offer records…" count={5} columns={7} />
              ) : displayedOffers.length > 0 ? (
                displayedOffers.map((offer) => {
                  const approvalStatus = getApprovalStatus(offer);
                  const displayStatus = getDisplayStatus(offer);
                  const isAuthorizedApprover =
                    isAuthorizedApproverForOffer(offer);
                  const ownerDisplay =
                    offer.ownerDisplay || offer.owner_display || offer.owner || "—";
                  const ownerRoleLabel =
                    offer.ownerRoleLabel || offer.owner_role_label || "";

                  return (
                    <tr
                      key={`${offer.offerId}-${offer.candidateApplicationId}-${offer.id}`}
                      role="button"
                      tabIndex={0}
                      onClick={() => openOffer(offer)}
                      onKeyDown={(event) => {
                        if (event.key === "Enter" || event.key === " ") {
                          event.preventDefault();
                          openOffer(offer);
                        }
                      }}
                      className="cursor-pointer transition hover:bg-sibs-cream-light/40 focus-visible:bg-sibs-cream-light/40 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-sibs-orange/25"
                    >
                      <td className="border-b border-sibs-border px-3 2xl:px-4 py-2 2xl:py-2.5 align-middle">
                        <div className="min-w-0">
                          <p
                            title={offer.candidateName}
                            className="min-w-0 truncate sibs-text-xs font-extrabold text-sibs-navy"
                          >
                            {offer.candidateName || "—"}
                          </p>
                          <p
                            title={`${offer.offerId || "—"} • ${offer.candidateId || "—"}`}
                            className="mt-0.5 truncate text-[10px] 2xl:text-[10.5px] font-semibold tabular-nums text-sibs-muted"
                          >
                            {offer.offerId || "—"} • {offer.candidateId || "—"}
                          </p>
                        </div>
                      </td>

                      <td className="border-b border-sibs-border px-3 2xl:px-4 py-2 2xl:py-2.5 align-middle">
                        <p
                          title={offer.roleTitle}
                          className="truncate sibs-text-xs font-extrabold text-sibs-secondary"
                        >
                          {offer.roleTitle || "—"}
                        </p>
                        <p
                          title={offer.account}
                          className="mt-0.5 truncate text-[10px] 2xl:text-[10.5px] font-semibold text-sibs-muted"
                        >
                          {offer.account || "—"}
                        </p>
                      </td>

                      <td className="border-b border-sibs-border px-3 2xl:px-4 py-2 2xl:py-2.5 align-middle">
                        <EvaluationScoreLines offer={offer} />
                      </td>

                      <td className="border-b border-sibs-border px-3 2xl:px-4 py-2 2xl:py-2.5 align-middle">
                        <NegotiationSummary
                          offer={offer}
                          onViewHistory={(event) => {
                            event.stopPropagation();
                            openOffer(offer, "negotiation-history");
                          }}
                        />
                      </td>

                      <td className="border-b border-sibs-border px-3 2xl:px-4 py-2 2xl:py-2.5 text-center align-middle">
                        <span
                          title={displayStatus}
                          className={`mx-auto inline-flex h-7 max-w-[195px] items-center justify-center rounded-[10px] border px-2.5 text-center text-[10px] font-extrabold leading-none ${getStatusClass(
                            displayStatus,
                          )}`}
                        >
                          <span className="line-clamp-2 break-words">
                            {displayStatus}
                          </span>
                        </span>
                      </td>

                      <td className="border-b border-sibs-border px-3 2xl:px-4 py-2 2xl:py-2.5 align-middle">
                        <div className="flex min-w-0 flex-col items-start gap-1">
                          {ownerRoleLabel ? (
                            <span className="inline-flex w-fit items-center rounded-full border border-sky-200 bg-sky-50 px-2 py-0.5 text-[9px] font-extrabold leading-none text-sky-700">
                              {ownerRoleLabel}
                            </span>
                          ) : null}
                          <p
                            title={ownerDisplay}
                            className="line-clamp-2 break-words sibs-text-xs font-semibold leading-4 text-sibs-secondary"
                          >
                            {ownerDisplay}
                          </p>
                        </div>
                      </td>

                      <td className="border-b border-sibs-border px-3 2xl:px-4 py-2 2xl:py-2.5 text-right align-middle">
                        <div
                          className="flex min-w-0 items-center justify-end gap-1.5"
                          onClick={(event) => event.stopPropagation()}
                        >
                          <button
                            type="button"
                            onClick={() => openOffer(offer)}
                            className="inline-flex h-8 2xl:h-8.5 w-8 2xl:w-8.5 shrink-0 items-center justify-center rounded-[10px] border border-sibs-border bg-white text-sibs-navy transition hover:border-sibs-orange/40 hover:bg-sibs-cream-light hover:text-sibs-orange"
                            title="View offer details"
                          >
                            <Eye size={15} />
                          </button>

                          {approvalStatus === "For Review" &&
                            isAuthorizedApprover && (
                              <ApprovalActionButtons
                                offer={offer}
                                onApproveReject={handleApproval}
                                onOpenApprovalDocument={openApprovalDocument}
                                openingApprovalDocument={openingApprovalDocument}
                              />
                            )}

                          {approvalStatus === "For Review" &&
                            !isAuthorizedApprover && (
                              <span className="inline-flex h-7 shrink-0 items-center justify-center whitespace-nowrap rounded-[10px] border border-amber-200 bg-amber-50 px-2.5 text-[10px] font-extrabold leading-none text-amber-700">
                                Waiting for approver
                              </span>
                            )}

                          {approvalStatus === "Approved" &&
                            displayStatus !== "Negotiation" && (
                              <span className="inline-flex h-7 shrink-0 items-center justify-center whitespace-nowrap rounded-[10px] border border-emerald-200 bg-emerald-50 px-2.5 text-[10px] font-extrabold leading-none text-emerald-700">
                                Ready in Pipeline
                              </span>
                            )}

                          {displayStatus === "Negotiation" && (
                            <span className="inline-flex h-7 shrink-0 items-center justify-center whitespace-nowrap rounded-[10px] border border-blue-200 bg-blue-50 px-2.5 text-[10px] font-extrabold leading-none text-blue-700">
                              Negotiation Requested
                            </span>
                          )}

                          {approvalStatus === "Rejected" && (
                            <span className="inline-flex h-7 shrink-0 items-center justify-center whitespace-nowrap rounded-[10px] border border-red-200 bg-red-50 px-2.5 text-[10px] font-extrabold leading-none text-red-700">
                              Rejected
                            </span>
                          )}
                        </div>
                      </td>
                    </tr>
                  );
                })
              ) : (
                <tr>
                  <td colSpan={7} className="px-5 py-12">
                    <div className="flex flex-col items-center text-center text-sibs-muted">
                      <FileText className="h-6 w-6" />
                      <p className="mt-2 text-[13px] font-extrabold">
                        No offer records found
                      </p>
                      <p className="mt-1 text-xs font-medium">
                        {emptyMessage}
                      </p>
                    </div>
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
        }
      />

      <PaginationTable
        showSearch={false}
        showPagination
        showCount
        currentPage={1}
        totalPages={1}
        loadedCount={displayedOffers.length}
        totalRecords={totalOffers}
        recordLabel="offered candidates"
        className="mt-auto border-0 bg-transparent p-0 shadow-none"
      />
    </div>
  );
}
