function live(frame) {
  return frame && !frame.errorOccurred &&
    (!frame.documentLifecycle || frame.documentLifecycle === "active");
}

export function siteOrigin(frame) {
  if (!live(frame)) return null;
  try {
    const url = new URL(frame.url);
    return ["https:", "http:"].includes(url.protocol) ? url.origin : null;
  } catch {
    return null;
  }
}

// Only a browser-reported new target with a live subframe as its opener
// qualifies. A missing source, an ordinary page link or a stale event is skipped.
export async function closeFramePopup(api, event) {
  const { sourceFrameId, sourceTabId, tabId, timeStamp } = event;
  if (![sourceFrameId, sourceTabId, tabId].every(Number.isInteger) ||
      sourceFrameId <= 0 || sourceTabId < 0 || tabId < 0 || tabId === sourceTabId) return;
  const frames = await api.webNavigation.getAllFrames({ tabId: sourceTabId });
  if (!frames) return;
  const source = frames.find(frame => frame.frameId === sourceFrameId);
  if (!live(source)) return;
  const origin = siteOrigin(frames.find(frame => frame.frameId === 0));
  if (!origin) return;
  const settings = await api.storage.local.get(origin);
  if (!Number.isFinite(settings[origin]) || !Number.isFinite(timeStamp) || settings[origin] > timeStamp) return;
  if (["https://chandu-flix.vercel.app", "http://127.0.0.1:5173", "http://localhost:5173"].includes(origin)) {
    const state = await api.tabs.sendMessage(sourceTabId, "frameguard:check-player", { frameId: 0 });
    if (!state || state.optedOut) return;
  }
  await api.tabs.remove(tabId);
}
