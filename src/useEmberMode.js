import { useSyncExternalStore } from "react";

const markers = ["data-frameguard-extension", "data-frameguard-script"];

function subscribe(listener) {
  const observer = new MutationObserver(listener);
  observer.observe(document.documentElement, { attributeFilter: markers });
  return () => observer.disconnect();
}

function companion() {
  const ready = name => document.documentElement.getAttribute(name) === "ready";
  if (ready(markers[0])) return "extension";
  if (ready(markers[1])) return "script";
  return "block";
}

export default function useEmberMode(protection) {
  const mode = useSyncExternalStore(subscribe, companion);
  if (protection === false) return "off";
  return protection === true ? mode : "block";
}
