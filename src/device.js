// Set TV mode explicitly for HDMI computers and unidentified TV browsers.
const detected = /smart[- ]?tv|hbbtv|tizen|web0s|webos|netcast|googletv|android tv|aft[a-z0-9]+\b|viera|bravia|roku|xbox|playstation/i.test(navigator.userAgent)
  || (/Android/i.test(navigator.userAgent) && navigator.maxTouchPoints === 0);

function tvMode() {
  const override = new URLSearchParams(location.search).get("tv");
  if (override === "1" || override === "0") return override === "1";
  try {
    const saved = localStorage.getItem("chanduflix.tv");
    return saved === null ? detected : saved === "1";
  } catch { return detected; }
}

export const IS_TV = tvMode();
export const LOW_MEMORY = navigator.deviceMemory <= 1;

export function toggleTV() {
  const url = new URL(location.href);
  const value = IS_TV ? "0" : "1";
  try {
    localStorage.setItem("chanduflix.tv", value);
    url.searchParams.delete("tv");
  } catch { url.searchParams.set("tv", value); }
  location.replace(url.href);
}
