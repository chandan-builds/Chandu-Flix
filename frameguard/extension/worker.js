/* global chrome */
import { closeFramePopup } from "./site.js";

chrome.webNavigation.onCreatedNavigationTarget.addListener(event => {
  // Either tab can disappear between the event and the lookup.
  closeFramePopup(chrome, event).catch(() => {});
});
