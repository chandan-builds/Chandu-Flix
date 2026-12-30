import { useSyncExternalStore } from "react";
import { getProtection, subscribe } from "../frameguard/frameguard.js";

export default function usePopupProtection() {
  return useSyncExternalStore(subscribe, getProtection);
}
