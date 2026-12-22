import api from "./api-template";

export const RECRUITMENT_QUESTION_BANK_API = "/api/recruitment-settings/question-bank";

// Use the HRIS session, not the independent assessment portal cookie.
// Never reuse a potentially stale cached bank or cache reviewer audio/answers.
export default {
  get(url, config = {}) {
    return api.get(url, { ...config, timeout: config.timeout ?? 20000,
      skipHrisCache: true, skipInFlightDeduplication: true });
  },
  post(url, body, config = {}) {
    return api.post(url, body, { ...config, timeout: config.timeout ?? 20000,
      headers: { ...config.headers, "X-SiBS-Assessment-Portal": "1",
        ...(typeof FormData !== "undefined" && body instanceof FormData ? { "Content-Type": undefined } : {}) },
    });
  },
};
