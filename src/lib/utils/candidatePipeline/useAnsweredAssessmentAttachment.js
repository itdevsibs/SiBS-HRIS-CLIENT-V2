import { useEffect, useState } from "react";
import api from "../../axios/api-template";
import { createCsrFitAssessmentPdfFile } from "../csrFitAssessmentPdfClient";

// Generate only for a currently submitted online attempt, never for a pending
// reassessment or a manual assessment. Keep the file tied to this record.
export function useAnsweredAssessmentAttachment(open, candidateId, record, submitted) {
  const id = String(candidateId ?? "").trim();
  const enabled = Boolean(open && id && record && submitted);
  const [request, setRequest] = useState(null);
  const [revision, setRevision] = useState(0);

  useEffect(() => {
    if (!enabled) { setRequest(null); return; }
    let live = true;
    const controller = new AbortController();
    setRequest({ id, record, revision });
    (async () => {
      try {
        const { data } = await api.get(`/api/assessment/candidate/${encodeURIComponent(id)}/result`, {
          withCredentials: true, signal: controller.signal,
        });
        const result = data?.data;
        if (data?.success === false || !result?.available || !result.attemptId ||
            String(result.candidatePipelineId) !== id) {
          throw new Error("The submitted assessment file is not available for this candidate.");
        }
        if (!live) return;
        const file = await createCsrFitAssessmentPdfFile(result);
        if (!file.size || file.size > 25 * 1024 * 1024) {
          throw new Error("The generated PDF is empty or exceeds the 25 MB attachment limit.");
        }
        if (live) setRequest({ id, record, revision, file });
      } catch (error) {
        if (live) setRequest({ id, record, revision, error: error?.response?.data?.message || error?.message || "Unable to prepare the answered assessment PDF." });
      }
    })();
    return () => { live = false; controller.abort(); };
  }, [enabled, id, record, revision]);

  const current = enabled && request?.id === id && request?.record === record && request?.revision === revision ? request : null;
  return {
    required: enabled,
    file: current?.file || null,
    loading: enabled && !current?.file && !current?.error,
    error: current?.error || "",
    retry: () => setRevision(n => n + 1),
  };
}
