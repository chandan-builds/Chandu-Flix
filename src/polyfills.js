// Built-ins missing from the Chromium 66 engine in Android 9 TVs. The build
// target in vite.config.js only rewrites syntax, so these are added here.
const define = (target, name, value) => {
  if (!target[name])
    Object.defineProperty(target, name, {
      value,
      configurable: true,
      writable: true,
    });
};

define(Array.prototype, "flat", function flat(depth = 1) {
  if (depth < 1) return this.slice();
  return this.reduce(
    (all, item) =>
      all.concat(Array.isArray(item) ? item.flat(depth - 1) : [item]),
    [],
  );
});

define(Array.prototype, "flatMap", function flatMap(callback, thisArg) {
  return this.map(callback, thisArg).flat();
});

define(Promise, "allSettled", (promises) =>
  Promise.all(
    Array.from(promises, (promise) =>
      Promise.resolve(promise).then(
        (value) => ({ status: "fulfilled", value }),
        (reason) => ({ status: "rejected", reason }),
      ),
    ),
  ),
);

define(window, "queueMicrotask", (callback) => {
  Promise.resolve()
    .then(callback)
    .catch((error) =>
      setTimeout(() => {
        throw error;
      }),
    );
});

if (window.AbortSignal) {
  define(AbortSignal, "timeout", (milliseconds) => {
    const controller = new AbortController();
    setTimeout(() => controller.abort(), milliseconds);
    return controller.signal;
  });

  define(AbortSignal, "any", (signals) => {
    const controller = new AbortController();
    const abort = () => controller.abort();
    for (const signal of signals) {
      if (signal.aborted) abort();
      else signal.addEventListener("abort", abort, { once: true });
    }
    return controller.signal;
  });
}

// Fullscreen is only available with a webkit prefix before Chromium 71.
if (
  !Element.prototype.requestFullscreen &&
  Element.prototype.webkitRequestFullscreen
) {
  define(Element.prototype, "requestFullscreen", async function request() {
    this.webkitRequestFullscreen();
  });
  define(Document.prototype, "exitFullscreen", async function exit() {
    this.webkitExitFullscreen();
  });
  Object.defineProperty(Document.prototype, "fullscreenElement", {
    configurable: true,
    get() {
      return this.webkitFullscreenElement;
    },
  });
  document.addEventListener("webkitfullscreenchange", (event) =>
    event.target.dispatchEvent(new Event("fullscreenchange", { bubbles: true })),
  );
}
