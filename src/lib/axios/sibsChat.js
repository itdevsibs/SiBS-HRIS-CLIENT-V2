import api from "./api-template";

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

/**
 * Verified Helpdesk support access and available office filters for the active
 * Admin/Employee view. Permissions are enforced by the server, never by UI filters.
 */
export async function getChatHelpdeskSupportScope({ signal } = {}) {
  const response = await api.get("/chat/helpdesk/support-access", { signal });
  const scope = response.data?.data || {};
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

const HELPDESK_REQUEST_ACCESS_TTL_MS = 60_000;
let helpdeskRequestAccessCache = null;
let helpdeskRequestAccessInFlight = null;

/**
 * Fetch both requestable helpdesk categories and site options in one call,
 * sharing in-flight requests and caching briefly per session.
 */
export async function getChatHelpdeskRequestAccess({ signal } = {}) {
  if (
    helpdeskRequestAccessCache &&
    Date.now() - helpdeskRequestAccessCache.fetchedAt < HELPDESK_REQUEST_ACCESS_TTL_MS
  ) {
    return helpdeskRequestAccessCache.data;
  }

  if (!helpdeskRequestAccessInFlight) {
    helpdeskRequestAccessInFlight = api
      .get("/chat/helpdesk/support-access", { signal })
      .then((response) => {
        const categories = response.data?.data?.requestableCategories;
        if (!Array.isArray(categories)) {
          throw new Error("Helpdesk request permissions are unavailable. Update the HRIS Server.");
        }
        const options = response.data?.data?.requestSiteOptions;
        const data = {
          requestableCategories: categories.filter(
            (category) => category === "IT" || category === "TA_HR",
          ),
          requestSiteOptions: Array.isArray(options)
            ? options.filter((site) => site === "Davao" || site === "Tagum")
            : [],
        };
        helpdeskRequestAccessCache = { fetchedAt: Date.now(), data };
        return data;
      })
      .finally(() => {
        helpdeskRequestAccessInFlight = null;
      });
  }

  return helpdeskRequestAccessInFlight;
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
  const response = await api.get("/chat/conversations");
  return response.data?.data || [];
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

