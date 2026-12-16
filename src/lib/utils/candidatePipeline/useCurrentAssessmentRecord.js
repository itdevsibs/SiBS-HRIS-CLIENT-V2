import { useEffect, useState } from "react";
import api from "../../axios/api-template";

// Read the current Candidate Pipeline decision, not a stale board snapshot or
// a provisional CSR-Fit behavioral index. Never infer a review decision here.
export function useCurrentAssessmentRecord(open, candidateId) {
  const id = String(candidateId ?? "").trim();
  const [request, setRequest] = useState(null);
  useEffect(() => {
    if (!open) {
      setRequest(null);
      return;
    }
    if (!id) {
      setRequest({ id, error: "Candidate Pipeline ID is missing." });
      return;
    }
    let active = true;
    const controller = new AbortController();
    setRequest({ id });
    api.get(`/api/candidate-pipeline/${encodeURIComponent(id)}`, {
      params: { _t: Date.now() }, withCredentials: true, signal: controller.signal,
    }).then(({ data }) => {
      const record = data?.candidate ?? data?.data;
      if (!record || data?.success === false || typeof record !== "object" ||
          ![record.id, record.dbId, record.candidateId, record.candidateApplicationId, record.applicationId]
            .some(value => value != null && String(value) === id)) {
        throw new Error("The returned candidate record does not match the selected application.");
      }
      if (active) setRequest({ id, record });
    }).catch(() => {
      if (active) setRequest({ id, error: "Unable to load the current assessment result. Close and reopen this window to retry." });
    });
    return () => { active = false; controller.abort(); };
  }, [open, id]);
  const current = open && request?.id === id ? request : null;
  return { record: current?.record ?? null, loading: Boolean(open && !current?.record && !current?.error), error: current?.error ?? "" };
}
