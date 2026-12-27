// Moves focus with the arrow keys of a TV remote. Only runs on TVs, so arrow
// keys keep scrolling pages everywhere else.
import { IS_TV } from "./device";
import "./tv.css";

const FOCUSABLE =
  "summary, a[href], button:not(:disabled), input:not(:disabled):not([type=file]), select:not(:disabled), [tabindex='0']";
const DIRECTIONS = {
  ArrowLeft: [-1, 0],
  ArrowRight: [1, 0],
  ArrowUp: [0, -1],
  ArrowDown: [0, 1],
};

const gapBetween = (startA, endA, startB, endB) =>
  Math.max(0, startB - endA, startA - endB);

function focusableElements(scope) {
  return Array.from(scope.querySelectorAll(FOCUSABLE))
    .filter((element) => !element.closest("[inert], details:not([open]) > div, .skip-link, .title-card .save-button, .feature-controls .dot"))
    .map((element) => ({ element, box: element.getBoundingClientRect() }))
    .filter(({ box }) => box.width > 0 && box.height > 0);
}

function firstElement(candidates) {
  const visible = candidates.filter(
    ({ element, box }) =>
      box.top >= 0 && box.bottom <= window.innerHeight && !element.closest(".site-nav"),
  );
  const main = visible.find(({ element }) => element.matches(".primary-button"));
  return main || visible[0] || candidates[0];
}

function nextElement(candidates, current, [x, y]) {
  const from = current.getBoundingClientRect();
  if (y < 0 && current.closest(".feature"))
    return { element: document.querySelector(".main-links a") };
  if (y < 0 && current.closest(".season-label"))
    return { element: document.querySelector(".detail-copy .primary-button") };
  if (y > 0 && current.closest(".browse-sort"))
    return { element: document.querySelector(".browse-genre-chip.active") };
  if (y < 0 && current.closest(".server-strip")) {
    const action = document.querySelector(".embed-choice button, .enhanced-player") || document.querySelector(".watch-dialog-header button");
    if (action) return { element: action };
  }
  if (y > 0 && current.closest(".watch-dialog-header")) {
    const action = document.querySelector(".embed-choice button, .enhanced-player, .server-strip [aria-pressed=true]");
    if (action) return { element: action };
  }
  if (y > 0 && current.closest(".embed-choice"))
    return { element: document.querySelector(".server-strip [aria-pressed=true]") };
  const inNav = current.closest(".site-nav");
  const menu = current.closest(".profile-menu[open]");
  if (menu && y) {
    const entries = Array.from(menu.querySelectorAll("summary,a,button"));
    const target = entries[entries.indexOf(current) + y];
    return target && { element: target };
  }
  if (inNav && y > 0) {
    const page = candidates.filter(({ element }) => element.closest("main"));
    return page.find(({ element }) => element.matches(".feature-actions .primary-button, .remote-keys button, .detail-copy .primary-button")) || page[0];
  }
  let options = candidates
    .filter(({ element }) => !inNav || element.closest(".site-nav"))
    .filter(({ element }) => !element.contains(current))
    .map(({ element, box }) => {
      const ahead = x
        ? x * (box.left + box.right - from.left - from.right)
        : y * (box.top + box.bottom - from.top - from.bottom);
      const along = x
        ? gapBetween(from.left, from.right, box.left, box.right)
        : gapBetween(from.top, from.bottom, box.top, box.bottom);
      const across = x
        ? gapBetween(from.top, from.bottom, box.top, box.bottom)
        : gapBetween(from.left, from.right, box.left, box.right);
      const offset = x
        ? Math.abs(box.top + box.bottom - from.top - from.bottom) / 2
        : Math.abs(box.left + box.right - from.left - from.right) / 2;
      // Vertical travel follows rows first, even when the only control on
      // the next row (e.g. Season) sits against the opposite screen edge.
      const score = x ? along * 4 + offset : along * 40 + Math.min(offset, window.innerWidth) / 4;
      return { element, ahead, along, across, score };
    })
    // Sideways stays in the row; up and down skip neighbours beside the current item.
    .filter(({ ahead, along, across }) => ahead > 2 && (x ? across === 0 : along > 0 || across === 0));
  // The menu is fixed to the screen, so reach it only from the top of the page.
  if (!current.closest(".site-nav")) {
    const content = options.filter(({ element }) => !element.closest(".site-nav"));
    if (content.length || y >= 0) options = content;
  }
  return options.sort((a, b) => a.score - b.score)[0];
}

export function moveFocus(key) {
  const scope = document.querySelector(".player-menu") || document.fullscreenElement ||
    document.querySelector("dialog[open]") || document;
  const candidates = focusableElements(scope);
  if (!candidates.length) return false;
  const current = document.activeElement;
  const next =
    current && current !== document.body && scope.contains(current)
      ? nextElement(candidates, current, DIRECTIONS[key])
      : firstElement(candidates);
  if (!next?.element) {
    if (key === "ArrowLeft" && scope === document && !current.closest(".site-nav")) {
      (document.querySelector(".main-links .active") || document.querySelector(".main-links a"))?.focus();
      return true;
    }
    return false;
  }
  next.element.focus({ preventScroll: true });
  if (!next.element.closest(".site-nav"))
    next.element.scrollIntoView({ block: "nearest", inline: "nearest" });
  return true;
}

if (IS_TV) {
  document.documentElement.classList.add("tv");
  // Adjust dropdowns with left/right without relying on a system picker.
  window.addEventListener("keydown", event => {
    const select = event.target;
    if (!select.matches("select") || !DIRECTIONS[event.key]?.[0]) return;
    event.preventDefault();
    event.stopPropagation();
    const step = DIRECTIONS[event.key][0];
    let index = select.selectedIndex + step;
    while (select.options[index]?.disabled) index += step;
    if (!select.options[index]) return;
    select.selectedIndex = index;
    select.dispatchEvent(new Event("change", { bubbles: true }));
  }, true);
  window.addEventListener("keydown", (event) => {
    if (event.defaultPrevented) return;
    if (event.key === "Select" || event.key === "OK" || event.keyCode === 23) {
      event.preventDefault();
      if (event.repeat) return;
      if (event.target.matches(".enhanced-player"))
        event.target.dispatchEvent(new KeyboardEvent("keydown", { key: "Enter", bubbles: true }));
      else event.target.click();
      return;
    }
    if (!DIRECTIONS[event.key]) return;
    // Left and right move the caret while typing.
    if (event.target.matches("input[type=search]") && event.target.value && DIRECTIONS[event.key][0])
      return;
    moveFocus(event.key);
    event.preventDefault();
  });
}
