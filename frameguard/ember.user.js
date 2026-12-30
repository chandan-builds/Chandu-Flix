// ==UserScript==
// @name         FrameGuard for Ember
// @namespace    https://chandu-flix.vercel.app/frameguard/
// @version      1.0.0
// @description  Close new Ember script pop-ups when protection is on in ChanduFlix.
// @match        https://chandu-flix.vercel.app/*
// @match        http://127.0.0.1/*
// @match        http://localhost/*
// @match        https://embed.thugtv.cc/*
// @run-at       document-start
// @inject-into  page
// @sandbox      raw
// @grant        none
// ==/UserScript==

(() => {
  "use strict";
  const sites = ["https://chandu-flix.vercel.app", "http://127.0.0.1:5173", "http://localhost:5173"];
  if (window === window.top) {
    if (!sites.includes(location.origin)) return;
    const ready = () => document.documentElement.setAttribute("data-frameguard-script", "ready");
    if (document.documentElement) ready();
    else document.addEventListener("DOMContentLoaded", ready, { once: true });
    return;
  }

  // Only a directly embedded, explicitly opted-in Ember player. Never
  // replace window.open in the host page or other sites' players.
  if (location.origin !== "https://embed.thugtv.cc" || window.parent !== window.top ||
      window.name !== "frameguard-ember" || !document.referrer) return;
  const host = new URL(document.referrer).origin;
  if (!sites.includes(host)) return;

  const open = window.open.bind(window);
  const defer = window.queueMicrotask.bind(window);
  window.open = function (url, target, features) {
    const name = String(target ?? "").toLowerCase();
    if (["_self", "_parent", "_top"].includes(name)) return open(url, target, features);
    // A detached opener has no closable handle. Never remove privacy
    // flags or let such a pop-up escape. Never reuse an existing named tab.
    if (/\b(?:noopener|noreferrer)\b/i.test(String(features ?? ""))) return null;
    const child = open(url, "_blank", features);
    if (child) defer(() => child.close());
    return child;
  };

  // Native target=_blank links and forms don't return a WindowProxy.
  // Keep those blocked just as the ordinary iframe sandbox would.
  const blockDetached = event => {
    const element = event.type === "submit" ? event.target : event.target.closest?.("a,area");
    const target = event.submitter?.getAttribute("formtarget") ??
      element?.getAttribute("target") ?? document.querySelector("base[target]")?.target;
    if (element && target && !/^_(self|parent|top)$/i.test(target)) event.preventDefault();
  };
  document.addEventListener("click", blockDetached, true);
  document.addEventListener("submit", blockDetached, true);
  window.parent.postMessage("frameguard:ember-ready", host);
})();
