import { useSyncExternalStore } from "react";
const key = "chanduflix.saved";
function snapshot() {
  try { return localStorage.getItem(key) || "[]"; } catch { return "[]"; }
}
function subscribe(listener) {
  window.addEventListener("storage", listener);
  window.addEventListener("listchange", listener);
  return () => {
    window.removeEventListener("storage", listener);
    window.removeEventListener("listchange", listener);
  };
}
export function useSaved() {
  const value = useSyncExternalStore(subscribe, snapshot);
  try {
    const items = JSON.parse(value);
    return Array.isArray(items) ? items.filter(item => /^\/(movie|tv)\/\d+$/.test(item?.path)) : [];
  } catch { return []; }
}
export function toggleSaved(items, item) {
  const next = items.some(entry => entry.path === item.path)
    ? items.filter(entry => entry.path !== item.path) : [item,...items];
  try {
    localStorage.setItem(key, JSON.stringify(next));
    window.dispatchEvent(new Event("listchange"));
    return true;
  } catch { return false; }
}
