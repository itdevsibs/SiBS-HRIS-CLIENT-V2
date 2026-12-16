import { useRef, useState } from "react";
import { useNavigate } from "react-router-dom";
import api from "../../lib/axios/api-template";

// Resolve the current version from the server, never from an older signed offer.
export function resolveApprovalDocumentPath(offer, payload) {
  const pipelineId = String(offer?.pipelineDbId || offer?.candidatePipelineId || offer?.candidate_pipeline_id || offer?.dbId || offer?.pipelineId || offer?.rawId || offer?.id || "").trim();
  if (!/^[1-9]\d*$/.test(pipelineId)) throw new Error("The Candidate Pipeline record for this Employment Offer could not be found.");
  if (!payload) return { pipelineId };
  const candidate = payload.candidate;
  const returnedId = String(candidate?.pipelineDbId || candidate?.dbId || candidate?.candidatePipelineId || candidate?.id || "");
  if (returnedId !== pipelineId) throw new Error("The returned Employment Offer does not match the selected candidate.");
  const versions = payload.offerVersions || payload.versions || payload.data;
  const versionNumber = Number(candidate?.offerVersion ?? candidate?.offer_version);
  if (!Array.isArray(versions) || !Number.isSafeInteger(versionNumber) || versionNumber < 1) throw new Error("The current Employment Offer version could not be found.");
  const version = versions.find(item => Number(item.versionNumber ?? item.version_number) === versionNumber);
  if (!version) throw new Error("The current Employment Offer version could not be found.");
  if (String(candidate.offerApprovalStatus ?? candidate.offer_approval_status).trim() !== "For Review" || String(version.approvalStatus ?? version.approval_status).trim() !== "For Review") {
    throw new Error("This offer is no longer awaiting approval. Refresh the Offers page.");
  }
  return { pipelineId, path: `/recruitment/offers/document/${encodeURIComponent(pipelineId)}/${versionNumber}?approval=1` };
}

export default function useOfferApprovalDocument(openStatusModal) {
  const navigate = useNavigate();
  const inFlight = useRef(false);
  const [openingApprovalDocument, setOpeningApprovalDocument] = useState(false);
  async function openApprovalDocument(offer, onBeforeNavigate) {
    if (inFlight.current) return;
    inFlight.current = true;
    setOpeningApprovalDocument(true);
    try {
      const { pipelineId } = resolveApprovalDocumentPath(offer);
      const response = await api.get(`/api/candidate-pipeline/${encodeURIComponent(pipelineId)}/offer-versions`, { withCredentials: true, params: { _t: Date.now() } });
      const { path } = resolveApprovalDocumentPath(offer, response?.data ?? response);
      onBeforeNavigate?.();
      navigate(path);
    } catch (error) {
      openStatusModal?.({ type: "error", title: "Employment Offer Not Opened", message: error?.response?.data?.message || error?.message || "Unable to open the current Employment Offer." });
    } finally {
      inFlight.current = false;
      setOpeningApprovalDocument(false);
    }
  }
  return { openApprovalDocument, openingApprovalDocument };
}
