// Moves focus with the arrow keys of a TV remote. Only runs on TVs, so arrow
// keys keep scrolling pages everywhere else.
import { IS_TV } from "./device";
import "./tv.css";

const FOCUSABLE =
  "a[href], button:not(:disabled), input:not(:disabled):not([type=file]), select:not(:disabled), [tabindex='0']";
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
    .filter((element) => !element.closest("[inert], .skip-link"))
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
  let options = candidates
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
        ? 0
        : Math.abs(box.left + box.right - from.left - from.right) / 2;
      return { element, ahead, along, across, score: along * 4 + across * 2 + offset / 4 };
    })
    // Sideways stays in the row; up and down skip neighbours beside the current item.
    .filter(({ ahead, along, across }) => ahead > 2 && (x ? across === 0 : along > 0 || across === 0));
  // The menu is fixed to the screen, so reach it only from the top of the page.
  if (!current.closest(".site-nav")) {
    const content = options.filter(({ element }) => !element.closest(".site-nav"));
    if (content.length) options = content;
  }
  return options.sort((a, b) => a.score - b.score)[0];
}

export function moveFocus(key) {
  const scope = document.querySelector("dialog[open]") || document;
  const candidates = focusableElements(scope);
  if (!candidates.length) return false;
  const current = document.activeElement;
  const next =
    current && current !== document.body && scope.contains(current)
      ? nextElement(candidates, current, DIRECTIONS[key])
      : firstElement(candidates);
  if (!next) return false;
  next.element.focus({ preventScroll: true });
  next.element.scrollIntoView({ block: "center", inline: "center" });
  return true;
}

if (IS_TV) {
  document.documentElement.classList.add("tv");
  window.addEventListener("keydown", (event) => {
    if (event.defaultPrevented || !DIRECTIONS[event.key]) return;
    // Left and right move the caret while typing.
    if (event.target.matches("input[type=search]") && event.target.value && DIRECTIONS[event.key][0])
      return;
    moveFocus(event.key);
    event.preventDefault();
  });
}
