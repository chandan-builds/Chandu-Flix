/* global chrome */
import { siteOrigin } from "./site.js";

const status = document.querySelector("[role=status]");
const button = document.querySelector("button");

function unavailable() {
  button.hidden = true;
  status.textContent = "Open a regular website, then try FrameGuard again.";
}

async function start() {
  const [tab] = await chrome.tabs.query({ active: true, currentWindow: true });
  const origin = siteOrigin(await chrome.webNavigation.getFrame({ tabId: tab.id, frameId: 0 }));
  if (!origin) return unavailable();
  document.querySelector("#origin").textContent = origin;
  let enabled = Number.isFinite((await chrome.storage.local.get(origin))[origin]);
  const render = () => {
    status.textContent = enabled
      ? "Auto-close is on for this site. Embedded links, including sign-ins, may close too."
      : "Close new tabs and windows opened by embedded content on this site? This includes links and sign-ins inside frames.";
    button.textContent = enabled ? "Turn off for this site" : "Enable for this site";
    button.setAttribute("aria-pressed", String(enabled));
    button.hidden = false;
    button.disabled = false;
  };
  button.onclick = async () => {
    button.disabled = true;
    try {
      if (enabled) await chrome.storage.local.remove(origin);
      else await chrome.storage.local.set({ [origin]: Date.now() });
      enabled = !enabled;
      render();
    } catch {
      status.textContent = "Could not save this choice. Try again.";
      button.disabled = false;
    }
  };
  render();
}

start().catch(unavailable);
