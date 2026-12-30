// FrameGuard • dependency-free ES module, shared by plain HTML and framework sites.
const key = "frameguard.popups.v1";
const listeners = new Set();

function readChoice() {
  try {
    const value = localStorage.getItem(key);
    if (value === "on" || value === "off") return value === "on";
  } catch { /* Storage may be unavailable in private browsing. */ }
  return null;
}

let choice = typeof window === "undefined" ? null : readChoice();
export const getProtection = () => choice;

function update(value) {
  if (choice === value) return;
  choice = value;
  listeners.forEach(listener => listener());
}

export function setProtection(enabled) {
  if (typeof enabled !== "boolean") throw new TypeError("Expected true or false");
  try {
    localStorage.setItem(key, enabled ? "on" : "off");
  } catch { /* Keep the choice for this page. */ }
  update(enabled);
}

function sync(event) {
  if (event.key === key || event.key === null) update(readChoice());
}

export function subscribe(listener) {
  listeners.add(listener);
  window.addEventListener("storage", sync);
  return () => {
    listeners.delete(listener);
    if (!listeners.size) window.removeEventListener("storage", sync);
  };
}

// Pass the result to a NEW iframe before inserting it. Changing a live
// sandbox does not change the permissions of the already loaded document.
export function sandboxFor(policy, enabled) {
  if (!enabled) return policy;
  if (policy == null) return "allow-scripts";
  return policy.split(/[\t\n\f\r ]+/)
    .filter(token => token && !/^allow-popups(?:-to-escape-sandbox)?$/i.test(token))
    .join(" ");
}

function promptForProtection({ siteName, description, hint }) {
  const dialog = document.createElement("dialog");
  dialog.className = "frameguard-prompt";
  dialog.setAttribute("aria-labelledby", "frameguard-title");
  dialog.setAttribute("aria-describedby", "frameguard-description frameguard-hint");
  const add = (tag, text, parent = dialog) => {
    const element = document.createElement(tag);
    element.textContent = text;
    parent.append(element);
    return element;
  };
  add("strong", siteName || location.host);
  add("h2", "Block pop-ups?").id = "frameguard-title";
  add("p", description || "Stop embedded content on this site from opening new tabs or windows. Some links inside it may stop working.").id = "frameguard-description";
  add("p", hint || "This choice applies only to this site in this browser.").id = "frameguard-hint";
  const actions = add("div", "");
  const decline = add("button", "No thanks", actions);
  const accept = add("button", "Block pop-ups", actions);
  decline.type = accept.type = "button";
  decline.onclick = () => setProtection(false);
  accept.onclick = () => setProtection(true);
  dialog.oncancel = event => {
    event.preventDefault();
    update(false); // Dismissing is not a saved decision.
  };
  if (!dialog.showModal) {
    // Old mobile browsers without <dialog> still offer an explicit choice.
    setProtection(window.confirm(dialog.querySelector("p").textContent + "\n\nBlock pop-ups?"));
    return;
  }
  document.body.append(dialog);
  dialog.showModal();
  return dialog;
}

// A template keeps the original frame inert until the visitor chooses.
// Frameworks can render their own frames with sandboxFor + subscribe instead.
export function installFrameGuard(options = {}) {
  const templates = [...document.querySelectorAll("template[data-frameguard]")];
  const frames = new Map();
  const settings = [...document.querySelectorAll("button[data-frameguard-toggle]")];
  const toggle = () => setProtection(!choice);
  settings.forEach(button => button.addEventListener("click", toggle));
  let dialog;
  const close = () => {
    if (!dialog) return;
    dialog.close();
    dialog.remove();
    dialog = null;
  };
  const render = () => {
    settings.forEach(button => button.setAttribute("aria-pressed", String(choice === true)));
    for (const template of templates) {
      const previous = frames.get(template);
      const source = template.content.querySelector("iframe");
      if (choice === null || !source) {
        if (previous) previous.remove();
        frames.delete(template);
        continue;
      }
      const policy = sandboxFor(source.getAttribute("sandbox"), choice);
      if (previous && previous.getAttribute("sandbox") === policy) continue;
      const frame = source.cloneNode(true);
      if (policy !== null) frame.setAttribute("sandbox", policy);
      if (previous) previous.remove();
      template.after(frame);
      frames.set(template, frame);
    }
    if (choice === null) dialog = promptForProtection(options);
    else close();
  };
  const unsubscribe = subscribe(render);
  render();
  return () => {
    unsubscribe();
    close();
    settings.forEach(button => button.removeEventListener("click", toggle));
    frames.forEach(frame => frame.remove());
  };
}
