import api from "./api-template";
import { currentHrisCacheScope } from "./hrisQueryCache";

function cleanText(value) {
  return String(value ?? "").trim();
}

export function getChatApiBaseUrl() {
  const rawBaseUrl =
    api?.defaults?.baseURL ||
    import.meta.env?.VITE_API_URL ||
    import.meta.env?.VITE_API_BASE_URL ||
    "http://localhost:5001";

  return String(rawBaseUrl)
    .trim()
    .replace(/\/+$/, "")
    .replace(/\/api$/i, "");
}

export function getChatAttachmentUrl(value) {
  const url = cleanText(value);
  if (!url) return "";

  if (/^https?:\/\//i.test(url)) return url;

  const baseUrl = getChatApiBaseUrl();
  if (!baseUrl) return url;

  return `${baseUrl}${url.startsWith("/") ? "" : "/"}${url}`;
}

/** Read-only preview fetched through the same authenticated Chat API as messages. */
export async function getChatAttachmentPreview(attachmentId, signal, { original = false } = {}) {
  const id = Number(attachmentId);
  if (!Number.isSafeInteger(id) || id <= 0) {
    throw new Error("Invalid chat attachment.");
  }
  const response = await api.get(`/chat/attachments/${id}`, {
    // CSV should read the same original bytes as Download, not the HTML preview.
    params: original ? { full: 1 } : { view: 1 },
    responseType: "blob",
    timeout: 45000,
    signal,
  });
  return response.data;
}

export async function getChatParticipants(query = "", limit = 0) {
  const response = await api.get("/chat/participants", {
    params: {
      q: query,
      limit,
    },
  });

  return response.data?.data || [];
}

// All three Helpdesk consumers share the same authenticated response. The
// request belongs to the session, not to the window which first opened it.
const HELPDESK_ACCESS_TTL_MS = 15_000;
let helpdeskAccessEntry = null;

function clearHelpdeskAccess() {
  const previous = helpdeskAccessEntry;
  helpdeskAccessEntry = null;
  previous?.controller.abort();
}

if (typeof window !== "undefined") {
  window.addEventListener("sibs-auth-logout-start", clearHelpdeskAccess);
  window.addEventListener("sibs:auth:logout", clearHelpdeskAccess);
  import.meta.hot?.dispose(() => {
    window.removeEventListener("sibs-auth-logout-start", clearHelpdeskAccess);
    window.removeEventListener("sibs:auth:logout", clearHelpdeskAccess);
    clearHelpdeskAccess();
  });
}

function waitForHelpdeskAccess(promise, signal) {
  if (!signal) return promise;
  signal.throwIfAborted();
  return new Promise((resolve, reject) => {
    const onAbort = () => reject(signal.reason || new DOMException("Aborted", "AbortError"));
    signal.addEventListener("abort", onAbort, { once: true });
    promise.then(resolve, reject).finally(() => {
      signal.removeEventListener("abort", onAbort);
    });
  });
}

async function getHelpdeskAccessPayload(signal) {
  signal?.throwIfAborted();
  const scope = currentHrisCacheScope();
  if (helpdeskAccessEntry && helpdeskAccessEntry.scope !== scope) clearHelpdeskAccess();

  // Until HRIS knows the authenticated identity, do not share or cache scope.
  if (!scope) {
    const response = await api.get("/chat/helpdesk/support-access", {
      signal, timeout: 15_000, skipInFlightDeduplication: true,
    });
    return response.data?.data;
  }

  let entry = helpdeskAccessEntry;
  if (!entry || (!entry.pending && Date.now() - entry.fetchedAt >= HELPDESK_ACCESS_TTL_MS)) {
    entry = { scope, controller: new AbortController(), pending: true, fetchedAt: 0 };
    helpdeskAccessEntry = entry;
    entry.promise = api.get("/chat/helpdesk/support-access", {
      signal: entry.controller.signal, timeout: 15_000, skipInFlightDeduplication: true,
    }).then((response) => {
      if (helpdeskAccessEntry !== entry || currentHrisCacheScope() !== scope) {
        throw new Error("Helpdesk session changed. Please try again.");
      }
      const payload = response.data?.data;
      if (!payload || !Array.isArray(payload.categories) || !Array.isArray(payload.requestableCategories)) {
        throw new Error("Helpdesk permissions are unavailable. Please check the HRIS Server.");
      }
      entry.fetchedAt = Date.now();
      return payload;
    }).catch((error) => {
      if (helpdeskAccessEntry === entry) helpdeskAccessEntry = null;
      throw error;
    }).finally(() => { entry.pending = false; });
  }

  return waitForHelpdeskAccess(entry.promise, signal);
}

/**
 * Verified Helpdesk support access and available office filters for the active
 * Admin/Employee view. Permissions are enforced by the server, never by UI filters.
 */
export async function getChatHelpdeskSupportScope({ signal } = {}) {
  const scope = await getHelpdeskAccessPayload(signal) || {};
  return {
    categories: Array.isArray(scope.categories) ? scope.categories : [],
    locationsByCategory:
      scope.locationsByCategory &&
      typeof scope.locationsByCategory === "object" &&
      !Array.isArray(scope.locationsByCategory)
        ? scope.locationsByCategory
        : {},
  };
}

/**
 * Use the same authenticated GET/cache as the support sidebar and dashboard.
 * Do not share a caller-owned AbortSignal or a global permissions result.
 * The session-scoped request isolates caller cancellation and logout.
 */
export async function getChatHelpdeskRequestAccess({ signal } = {}) {
  const scope = await getHelpdeskAccessPayload(signal);
  const categories = scope?.requestableCategories;
  if (!Array.isArray(categories)) {
    throw new Error("Helpdesk request permissions are unavailable. Update the HRIS Server.");
  }
  const options = scope?.requestSiteOptions;
  return {
    requestableCategories: categories.filter(
      (category) => category === "IT" || category === "TA_HR",
    ),
    requestSiteOptions: Array.isArray(options)
      ? options.filter((site) => site === "Davao" || site === "Tagum")
      : [],
  };
}

/**
 * Requester-only options: an IT team member may ask TA/HR for help, and a
 * TA/HR member may ask IT. Determined by the HRIS department roster; never
 * guess from admin_access, nicknames or chat conversation memberships.
 * Fail closed if the API does not yet supply this scope.
 */
export async function getChatHelpdeskRequestableCategories({ signal } = {}) {
  const { requestableCategories } = await getChatHelpdeskRequestAccess({ signal });
  return requestableCategories;
}

/** Additional location-choice metadata; the Server is the source of truth. */
export async function getChatHelpdeskRequestSiteOptions({ signal } = {}) {
  const { requestSiteOptions } = await getChatHelpdeskRequestAccess({ signal });
  return requestSiteOptions;
}

// Preserve the existing categories-only API for other chat consumers.
export async function getChatHelpdeskSupportAccess({ signal } = {}) {
  const scope = await getChatHelpdeskSupportScope({ signal });
  return scope.categories;
}

// Helpdesk workflow metadata extends the existing chat conversations.
export async function getHelpdeskTicketSummaries(category, { signal } = {}) {
  const response = await api.get("/chat/helpdesk/requests", { params: { category }, signal });
  return Array.isArray(response.data?.data) ? response.data.data : [];
}

export async function getHelpdeskTicketDetails(conversationId, { signal } = {}) {
  const response = await api.get(`/chat/helpdesk/requests/${encodeURIComponent(conversationId)}`, { signal });
  return response.data?.data || null;
}

export async function getHelpdeskTicketEligibility(conversationId, { signal } = {}) {
  const response = await api.get(`/chat/helpdesk/requests/${encodeURIComponent(conversationId)}/eligibility`, { signal, timeout: 20000 });
  return response.data?.data || null;
}

export async function acceptHelpdeskTicket(conversationId) {
  const response = await api.post(`/chat/helpdesk/requests/${encodeURIComponent(conversationId)}/accept`);
  return response.data?.data || null;
}

export async function updateHelpdeskTicketStatus(conversationId, status, reason = "") {
  const response = await api.patch(`/chat/helpdesk/requests/${encodeURIComponent(conversationId)}/status`, { status, reason });
  return response.data?.data || null;
}

export async function getChatConversations() {
  const response = await api.get("/chat/conversations", { timeout: 20_000 });
  if (!Array.isArray(response.data?.data)) {
    throw new Error("SiBS Chat returned an invalid conversation list.");
  }
  return response.data.data;
}

export async function createPrivateChat(sibsId) {
  const response = await api.post("/chat/conversations/private", {
    sibsId,
  });

  return response.data?.data || null;
}

/** Open or create a Helpdesk thread for the selected support category. */
export async function createHelpdeskChat(category, site = "") {
  const response = await api.post("/chat/helpdesk/conversations", { category, ...(site ? { site } : {}) });
  return response.data?.data || null;
}

export async function createGroupChat({ name, memberSibsIds }) {
  const response = await api.post("/chat/conversations/group", {
    name,
    memberSibsIds,
  });

  return response.data?.data || null;
}

/** Attendance-based support coverage; independent from Chat online status. */
export async function getChatHelpdeskDuty(conversationId, signal) {
  const response = await api.get(
    `/chat/conversations/${encodeURIComponent(conversationId)}/helpdesk-duty`,
    { signal, timeout: 60_000 },
  );
  return response.data?.data || null;
}

export async function getChatMembers(conversationId) {
  const response = await api.get(
    `/chat/conversations/${encodeURIComponent(conversationId)}/members`,
  );

  return response.data?.data || [];
}

export async function renameGroupChat(conversationId, name) {
  const response = await api.patch(
    `/chat/conversations/${encodeURIComponent(conversationId)}`,
    { name },
  );

  return response.data?.data || null;
}

export async function addGroupChatMembers(conversationId, memberSibsIds) {
  const response = await api.post(
    `/chat/conversations/${encodeURIComponent(conversationId)}/members`,
    { memberSibsIds },
  );

  return response.data?.data || null;
}

export async function removeGroupChatMember(conversationId, sibsId) {
  const response = await api.delete(
    `/chat/conversations/${encodeURIComponent(conversationId)}/members/${encodeURIComponent(sibsId)}`,
  );

  return response.data?.data || null;
}

export async function leaveGroupChat(conversationId) {
  const response = await api.post(
    `/chat/conversations/${encodeURIComponent(conversationId)}/leave`,
    {},
  );

  return response.data;
}

export async function hidePrivateChat(conversationId) {
  const response = await api.post(
    `/chat/conversations/${encodeURIComponent(conversationId)}/hide`,
    {},
  );

  return response.data?.data || null;
}

export async function deletePrivateChat(conversationId) {
  const response = await api.delete(
    `/chat/conversations/${encodeURIComponent(conversationId)}`,
  );

  return response.data?.data || null;
}

export async function setPrivateChatNickname(
  conversationId,
  nickname = "",
) {
  const response = await api.patch(
    `/chat/conversations/${encodeURIComponent(conversationId)}/nickname`,
    { nickname: cleanText(nickname) },
  );

  return response.data?.data || null;
}

export async function getChatTypingStatus(conversationId) {
  const response = await api.get(
    `/chat/conversations/${encodeURIComponent(conversationId)}/typing`,
  );

  return response.data?.data || {
    conversationId: Number(conversationId || 0),
    sibsIds: [],
  };
}

export async function sendChatTypingStatus(
  conversationId,
  isTyping = false,
) {
  const response = await api.post(
    `/chat/conversations/${encodeURIComponent(conversationId)}/typing`,
    {
      isTyping: Boolean(isTyping),
    },
  );

  return response.data?.data || null;
}

export async function getChatMessages(
  conversationId,
  { before = "", limit = 50, signal } = {},
) {
  const response = await api.get(
    `/chat/conversations/${encodeURIComponent(conversationId)}/messages`,
    {
      signal,
      params: {
        before: before || undefined,
        limit,
      },
    },
  );

  return response.data?.data || [];
}

export async function sendChatMessage(
  conversationId,
  { message = "", images = [], gifUrl = "", replyToMessageId = null } = {},
) {
  const formData = new FormData();
  formData.append("message", String(message || ""));

  if (cleanText(gifUrl)) {
    formData.append("gifUrl", cleanText(gifUrl));
  }

  const replyId = Number(replyToMessageId || 0);
  if (Number.isFinite(replyId) && replyId > 0) {
    formData.append("replyToMessageId", String(replyId));
  }

  (Array.isArray(images) ? images : []).forEach((image) => {
    formData.append("images", image);
  });

  const response = await api.post(
    `/chat/conversations/${encodeURIComponent(conversationId)}/messages`,
    formData,
    {
      headers: {
        "Content-Type": "multipart/form-data",
      },
    },
  );

  return response.data?.data || null;
}

export async function unsendChatMessage(conversationId, messageId) {
  const response = await api.post(
    `/chat/conversations/${encodeURIComponent(conversationId)}/messages/${encodeURIComponent(messageId)}/unsend`,
    {},
  );

  return response.data?.data || null;
}

export async function setChatMessageReaction(
  conversationId,
  messageId,
  reaction = "",
) {
  const response = await api.post(
    `/chat/conversations/${encodeURIComponent(conversationId)}/messages/${encodeURIComponent(messageId)}/reaction`,
    { reaction: cleanText(reaction) },
  );

  return response.data?.data || null;
}

export async function markChatRead(conversationId, messageId = null) {
  const response = await api.post(
    `/chat/conversations/${encodeURIComponent(conversationId)}/read`,
    {
      messageId,
    },
  );

  return response.data?.data || null;
}

export async function getChatPushConfig() {
  const response = await api.get("/chat/push/config");
  return response.data?.data || { enabled: false, publicKey: "" };
}

export async function saveChatPushSubscription(subscription) {
  const response = await api.post("/chat/push/subscriptions", {
    subscription,
  });

  return response.data?.data || null;
}

export async function deleteChatPushSubscription(endpoint) {
  const response = await api.delete("/chat/push/subscriptions", {
    data: { endpoint },
  });

  return response.data?.data || null;
}

export async function getChatThemePresets() {
  const response = await api.get("/chat/themes/presets");
  return response.data?.data || [];
}

export async function getChatConversationTheme(conversationId) {
  const response = await api.get(
    `/chat/conversations/${encodeURIComponent(conversationId)}/theme`,
  );
  return response.data?.data || null;
}

export async function setChatConversationTheme(conversationId, {
  themeType = "DEFAULT",
  themeKey = null,
  themeColor = null,
} = {}) {
  const response = await api.patch(
    `/chat/conversations/${encodeURIComponent(conversationId)}/theme`,
    {
      themeType: cleanText(themeType),
      themeKey: cleanText(themeKey) || null,
      themeColor: cleanText(themeColor) || null,
    },
  );
  return response.data?.data || null;
}

export async function uploadChatThemeImage(conversationId, file) {
  const formData = new FormData();
  formData.append("image", file);

  const response = await api.post(
    `/chat/conversations/${encodeURIComponent(conversationId)}/theme-image`,
    formData,
    {
      headers: {
        "Content-Type": "multipart/form-data",
      },
    },
  );
  return response.data?.data || null;
}

export async function resetChatConversationTheme(conversationId) {
  const response = await api.delete(
    `/chat/conversations/${encodeURIComponent(conversationId)}/theme`,
  );
  return response.data?.data || null;
}

export async function getChatThemeImageBlob(imageUrl) {
  const url = cleanText(imageUrl);
  if (!url) return null;

  const requestPath = url.replace(/^\/api\//i, "/");
  const response = await api.get(requestPath, {
    responseType: "blob",
  });
  return response.data || null;
}

