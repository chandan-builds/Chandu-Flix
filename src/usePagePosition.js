import { useLayoutEffect, useRef } from "react";
import { useLocation, useNavigationType } from "react-router-dom";

// The grids render after their requests finish. Restore a previous position
// only when the page is tall enough, and stop as soon as the user takes over.
export default function usePagePosition() {
  const { key, pathname } = useLocation();
  const action = useNavigationType();
  const positions = useRef(new Map());
  const previous = useRef(pathname);
  useLayoutEffect(() => {
    const oldMode = history.scrollRestoration;
    history.scrollRestoration = "manual";
    return () => { history.scrollRestoration = oldMode; };
  }, []);
  useLayoutEffect(() => {
    const entries = positions.current;
    const target = action === "POP" ? entries.get(key) : undefined;
    const changed = previous.current !== pathname;
    previous.current = pathname;
    let observer;
    const stop = () => observer?.disconnect();
    const restore = () => {
      if (document.documentElement.scrollHeight - window.innerHeight >= target) {
        window.scrollTo(0, target);
        stop();
      }
    };
    if (target && typeof ResizeObserver !== "undefined") {
      observer = new ResizeObserver(restore);
      observer.observe(document.body);
      restore();
    } else if (changed || target === 0) {
      window.scrollTo(0, target || 0);
    }
    // The next route can shrink the document before React runs cleanup.
    let lastY = window.scrollY;
    const remember = () => { lastY = window.scrollY; };
    window.addEventListener("scroll", remember, { passive: true });
    const events = ["wheel","touchstart","pointerdown","keydown"];
    events.forEach(event => window.addEventListener(event, stop, {passive:true}));
    return () => {
      stop();
      events.forEach(event => window.removeEventListener(event, stop));
      window.removeEventListener("scroll", remember);
      entries.set(key, lastY);
      if (entries.size > 60) entries.delete(entries.keys().next().value);
    };
  }, [key, pathname, action]);
}
