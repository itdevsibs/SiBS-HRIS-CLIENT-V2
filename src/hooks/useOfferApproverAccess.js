import { useEffect, useState } from "react";
import api from "../lib/axios/api-template";
import useApprovalRuleRevision from "./useApprovalRuleRevision";

// Only the authenticated server's active offer-approver roster can grant
// this exception. Never infer access from an approver's title or name.
export default function useOfferApproverAccess(user, enabled = true) {
  const role = String(user?.role ?? "").trim().toLowerCase();
  const identity = String(
    user?.sibsId || user?.sibs_id || user?.username || user?.userCode ||
    user?.gy_emp_code || user?.id || "",
  ).trim();
  const key = enabled && user && role !== "employee" && identity
    ? `${role}:${identity}`
    : "";
  const revision = useApprovalRuleRevision("offers");
  const [result, setResult] = useState(null);

  useEffect(() => {
    if (!key) {
      setResult(null);
      return undefined;
    }
    const controller = new AbortController();
    // On refresh, retain the same session's previous answer until the
    // current check resolves. A different identity never inherits it.
    api.get("/api/offer-approval-rules/me/access", {
      withCredentials: true,
      skipHrisCache: true,
      signal: controller.signal,
    }).then((response) => {
      if (!controller.signal.aborted) {
        setResult({
          key,
          allowed: response?.data?.data?.canAccessOffers === true,
        });
      }
    }).catch(() => {
      if (!controller.signal.aborted) setResult({ key, allowed: false });
    });
    return () => controller.abort();
  }, [key, revision]);

  return {
    canAccessOffers: Boolean(key && result?.key === key && result.allowed),
    loading: Boolean(key && result?.key !== key),
  };
}
