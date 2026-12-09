// All lazy routes and nested Vite preloads share a bounded recovery budget.
// A cache-busting document navigation keeps the current route and query intact.
const RETRY_KEY = "sibs:chunk-recovery:v3";
const RETRY_WINDOW_MS = 5 * 60 * 1000;
const RECOVERY_PARAM = "_sibs_reload";

export function isChunkLoadError(error) {
  const message = String(error?.message || error || "");
  return error?.name === "ChunkLoadError" ||
    /failed to fetch dynamically imported module|error loading dynamically imported module|importing a module script failed|loading (?:css )?chunk .*failed|unable to preload css|failed to load module script/i.test(message);
}

export function requestChunkReload(error, browser = globalThis.window, now = Date.now()) {
  if (!browser || !isChunkLoadError(error) || browser.navigator?.onLine === false) return false;
  try {
    const storage = browser.sessionStorage;
    const previous = storage.getItem(RETRY_KEY);
    if (previous !== null && Number.isFinite(Number(previous)) && now - Number(previous) < RETRY_WINDOW_MS) return false;
    const url = new URL(browser.location.href);
    url.searchParams.set(RECOVERY_PARAM, String(now));
    // Record before navigation. If storage is blocked, do not risk a loop.
    storage.setItem(RETRY_KEY, String(now));
    browser.location.replace(url.href);
    return true;
  } catch {
    return false;
  }
}

export function clearRecoveryParam(browser = globalThis.window) {
  try {
    const url = new URL(browser.location.href);
    if (url.searchParams.has(RECOVERY_PARAM)) {
      url.searchParams.delete(RECOVERY_PARAM);
      browser.history.replaceState(browser.history.state, "", url.href);
    }
  } catch { /* URL cleanup must never prevent application startup. */ }
}

export function installChunkRecovery(browser = globalThis.window) {
  if (!browser) return;
  clearRecoveryParam(browser);
  // Vite dispatches this for failed dependency preloads AND dynamic imports.
  // Keep the rejection intact so React can show its boundary when necessary.
  browser.addEventListener("vite:preloadError", event => requestChunkReload(event.payload, browser));
}

export async function loadRouteWithRecovery(importRoute) {
  try {
    return await importRoute();
  } catch (error) {
    requestChunkReload(error);
    throw error;
  }
}
