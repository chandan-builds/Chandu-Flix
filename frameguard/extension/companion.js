/* global chrome */
// The site may see readiness, never the list of approved sites. Only the
// toolbar can grant permission. No page message can request a tab closure.
const origin = location.origin;
const marker = "data-frameguard-extension";
function publish(value) {
  if (Number.isFinite(value)) document.documentElement.setAttribute(marker, "ready");
  else document.documentElement.removeAttribute(marker);
}

function connect() {
  // On the integrated site, respect a visitor who opted out even when
  // they previously enabled FrameGuard from the toolbar.
  chrome.runtime.onMessage.addListener((request, _sender, respond) => {
    if (request === "frameguard:check-player") {
      respond({ optedOut: !!document.querySelector('iframe[data-frameguard-ember="off"]') });
    }
  });
  chrome.storage.onChanged.addListener((changes, area) => {
    if (area === "local" && changes[origin]) publish(changes[origin].newValue);
  });
  const refresh = () => chrome.storage.local.get(origin)
    .then(values => publish(values[origin]))
    .catch(() => publish(null));
  window.addEventListener("pageshow", refresh);
  void refresh();
}

if (location.hostname === "chandu-flix.vercel.app" || location.port === "5173") {
  if (document.documentElement) connect();
  else document.addEventListener("DOMContentLoaded", connect, { once: true });
}
