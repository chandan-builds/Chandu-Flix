// Android TVs have no touchscreen; phones and tablets always report touch points.
export const IS_TV =
  /Android/.test(navigator.userAgent) && navigator.maxTouchPoints === 0;

// Gigabytes, rounded down. Browsers that do not report it are treated as capable.
export const LOW_MEMORY = navigator.deviceMemory <= 1;
