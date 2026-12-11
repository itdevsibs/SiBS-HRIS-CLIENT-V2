import api from "./api-template";
import { getTodayDate } from "./dateFormatter";
import { SUPER_ADMIN_LEAVES_RANGE_DAYS } from "../utils/leaves/leaveHelpers";

function getLocalCalendarDate(date = new Date()) {
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, "0");
  const day = String(date.getDate()).padStart(2, "0");

  return `${year}-${month}-${day}`;
}

export async function getLeaves({
  page = 1,
  limit = 15,
  search = "",
  status = "All",
  department = "All",
  account = "All",
  dateFrom = "",
  dateTo = "",
  dateBasis = "filed",
  includeDepartments = false,
  includeAccounts = false,
  useDefaultDateRange = true,
  forceRefresh = false,
  signal,
} = {}) {
  try {
    const defaultDateTo = new Date();
    const defaultDateFrom = new Date(defaultDateTo);
    defaultDateFrom.setDate(defaultDateTo.getDate() - 6);

    const res = await api.get("/api/leaves", {
      params: {
        page,
        limit,
        search,
        status,
        department,
        account,
        dateBasis,
        view: "table",
        ...(forceRefresh ? { refresh: 1 } : {}),
        dateFrom:
          dateFrom ||
          (useDefaultDateRange ? getLocalCalendarDate(defaultDateFrom) : ""),
        dateTo:
          dateTo ||
          (useDefaultDateRange ? getLocalCalendarDate(defaultDateTo) : ""),
        includeDepartments: includeDepartments ? 1 : 0,
        includeAccounts: includeAccounts ? 1 : 0,
      },
      timeout: 30000,
      ...(signal ? { signal, skipInFlightDeduplication: true } : {}),
    });

    return res.data;
  } catch (err) {
    if (signal?.aborted || err?.code === "ERR_CANCELED") throw err;
    console.error("GET LEAVES API ERROR:", err);

    return {
      success: false,
      status: err?.response?.status || 500,
      message:
        err?.response?.data?.message ||
        (err?.code === "ECONNABORTED" || err?.code === "ETIMEDOUT"
          ? "Kronos leave records took too long to respond. Please retry."
          : err?.message || "Failed to fetch leave records."),
      data: [],
      departmentOptions: [],
      accountOptions: [],
      pagination: {
        currentPage: 1,
        limit,
        returned: 0,
        hasPreviousPage: false,
        hasNextPage: false,
      },
    };
  }
}

// Single-flight and short backoff across React StrictMode remounts. Scope is
// keyed by authenticated user+role to prevent another user's counts leaking.
const sidebarSummaryRequests = new Map();
const recentSummaryRequests = new Map();

export function getLeaveSummaryCacheKey(user, { requireIdentifier = false } = {}) {
  if (!user || typeof user !== "object") return "";

  const identifier = String(
    user.sibs_id ||
    user.sibsId ||
    user.employee_sibs_id ||
    user.employeeSibsId ||
    user.gy_emp_code ||
    user.gy_user_code ||
    user.userCode ||
    user.user_code ||
    user.employee_id ||
    user.employeeId ||
    user.employeeCode ||
    user.employee_code ||
    user.user_id ||
    user.userId ||
    user.id ||
    user.username ||
    user.email ||
    "",
  ).trim();

  const access = user.admin_access ?? user.adminAccess ?? "";
  const role = user.role ?? user.userRole ?? user.tokenType ?? "";

  if (!identifier && !access && !role) return "";
  if (requireIdentifier && (!identifier || (!access && !role))) return "";

  return `${identifier || "anonymous"}|${access}|${role}`;
}

export async function getLeavesSummary({
  cacheKey = "", forceRefresh = false, window: summaryWindow, signal,
} = {}) {
  const recent = summaryWindow === "recent";
  const dateTo = recent ? getTodayDate() : "";
  const identity = String(cacheKey || "");
  const key = recent
    ? identity && !identity.startsWith("anonymous|") && JSON.stringify([identity, dateTo])
    : identity;
  const cache = recent ? recentSummaryRequests : sidebarSummaryRequests;
  const now = Date.now();
  const entry = key ? cache.get(key) : null;
  if (entry?.pending) return entry.pending;
  if (entry && entry.expiresAt > now && (!forceRefresh || entry.backoff)) return entry.result;

  function remember(result, ttl, backoff = false) {
    if (key && !signal?.aborted && (!recent || dateTo === getTodayDate())) {
      cache.set(key, { result, expiresAt: Date.now() + ttl, backoff });
    }
  }

  const pending = api.get("/api/leaves/summary/sidebar", {
    timeout: 10000,
    ...(recent && {
      params: { window: "recent" },
      // Dashboard polling already serializes requests within its identity and
      // window. The Axios bridge must not join a previous window's request.
      skipInFlightDeduplication: true,
    }),
    ...(signal && { signal }),
  })
    .then((res) => {
      const result = res.data;
      if (recent) {
        if (result?.success && result.ready === true && result.stale !== true) {
          const summary = result.data?.recentPendingLeaves;
          const start = new Date(`${dateTo}T00:00:00Z`);
          start.setUTCDate(start.getUTCDate() - SUPER_ADMIN_LEAVES_RANGE_DAYS + 1);
          if (summary?.dateTo !== dateTo || summary?.dateFrom !== start.toISOString().slice(0, 10)) {
            return { success: false, ready: false, data: null };
          }
          remember(result, 30_000);
        }
      } else {
        remember(result, result?.success && result.ready === false
          ? 1_500 : result?.success ? 30_000 : 2 * 60_000);
      }
      return result;
    })
    .catch((err) => {
      // Network failures and 503 remain failures. Do not invent a count of 0.
      const result = {
        success: false,
        ready: false,
        status: err?.response?.status ?? null,
        code: err?.response?.data?.code || "LEAVE_SUMMARY_REQUEST_FAILED",
        retryAfterSeconds: err?.response?.data?.retryAfterSeconds || 120,
        message: err?.response?.data?.message || err?.message || "Failed to fetch leave summary.",
        data: null,
      };
      if (!recent) {
        remember(result, Math.max(60, Number(result.retryAfterSeconds) || 120) * 1000);
      } else if (result.status === 503) {
        const retryAfter = Number(result.retryAfterSeconds);
        remember(result, (Number.isFinite(retryAfter) && retryAfter > 0 ? retryAfter : 120) * 1000, true);
      }
      return result;
    })
    .finally(() => {
      const current = cache.get(key);
      if (current?.pending === pending) cache.delete(key);
      // Limit the size of this short-lived client cache.
      if (cache.size > 60) {
        const time = Date.now();
        for (const [id, value] of cache) {
          if (!value.pending && value.expiresAt <= time) cache.delete(id);
        }
      }
    });
  if (key && !recent) cache.set(key, { pending });
  return pending;
}

// Current employee credits from verified Kronos gy_employee. Missing credits
// are unavailable, never an implied zero.
export async function getMyLeaveBalance() {
  try {
    // Server checks the authenticated employee and gy_user; the Kronos
    // employee endpoint returns stored current credits. Keep 30 seconds.
    const res = await api.get("/api/leaves/my-balance", { timeout: 30000 });
    return res.data;
  } catch (err) {
    return {
      success: false,
      message: err?.response?.data?.message ||
        ((err?.code === "ECONNABORTED" || err?.code === "ETIMEDOUT")
          ? "Kronos leave credits did not respond in time. Please try refreshing."
          : err?.message || "Unable to load your Kronos leave credits."),
      data: null,
    };
  }
}

// Use the same authenticated backend origin as the Leaves table. Never navigate
// to a relative /api URL on the frontend, where SPA fallback can return HTML.
export async function downloadLeaveAttachment(leaveId, filename, { signal } = {}) {
  const id = String(leaveId ?? "").trim();
  const name = String(filename ?? "").trim();
  if (!/^[1-9]\d{0,14}$/.test(id) || !name || /[\/\\\x00-\x1f]/.test(name)) {
    throw new Error("Invalid leave attachment reference.");
  }

  let response;
  try {
    response = await api.get(`/api/leaves/${id}/attachment`, {
      responseType: "blob",
      timeout: 30000,
      signal,
      skipInFlightDeduplication: true,
      skipHrisCache: true,
    });
  } catch (error) {
    if (signal?.aborted || error?.code === "ERR_CANCELED") throw error;
    const status = error?.response?.status;
    const payload = error?.response?.data;
    if (payload instanceof Blob && /json/i.test(payload.type) && payload.size <= 16384) {
      try {
        const detail = JSON.parse(await payload.text());
        if (typeof detail?.message === "string" && detail.message.trim()) {
          throw new Error(detail.message.slice(0, 300));
        }
      } catch (parseError) {
        if (!(parseError instanceof SyntaxError)) throw parseError;
      }
    }
    throw new Error(status === 401 ? "Your session has expired. Please sign in again."
      : status === 403 ? "You are not permitted to download this attachment."
      : status === 404 ? "The original leave attachment was not found."
      : status === 503 ? "Kronos attachment storage is unavailable. Please contact IT Support."
      : error?.code === "ECONNABORTED" || error?.code === "ETIMEDOUT" ? "The attachment request timed out. Please try again."
      : "Unable to retrieve the original leave attachment. Please try again.");
  }

  const blob = response.data;
  if (!(blob instanceof Blob) || blob.size === 0) {
    throw new Error("The attachment server returned an empty or invalid file.");
  }
  const contentType = String(response.headers?.["content-type"] || blob.type || "").toLowerCase();
  const head = await blob.slice(0, 1024).text();
  if (/text\/html|application\/xhtml\+xml|application\/(?:[\w.+-]+\+)?json/.test(contentType) ||
      /^\s*(?:<!doctype\s+html|<html\b|<head\b|<body\b)/i.test(head)) {
    throw new Error("The attachment server returned a web page or error response instead of a file.");
  }
  if (/\.pdf$/i.test(name)) {
    const tail = await blob.slice(Math.max(0, blob.size - 4096)).text();
    if (!head.startsWith("%PDF-") || !tail.includes("%%EOF")) {
      throw new Error("The original attachment is not a complete PDF. Please contact IT Support.");
    }
  }
  if (signal?.aborted) return;
  const url = URL.createObjectURL(blob);
  const link = document.createElement("a");
  try {
    link.href = url;
    link.download = name;
    document.body.appendChild(link);
    link.click();
  } finally {
    link.remove();
    // Allow the browser to start reading the blob before releasing it.
    window.setTimeout(() => URL.revokeObjectURL(url), 60000);
  }
}
