// Live smoke test. Set PLAYBACK_URL to check a deployed build.
import assert from "node:assert/strict";
import { chromium, firefox, webkit } from "playwright-core";
import { createServer } from "vite";
import { readFile } from "node:fs/promises";

const library = JSON.parse(await readFile(new URL("../public/media-library.json", import.meta.url)));
const films = Object.entries(library).filter(([, item]) => item.name === "Blender Studio");
assert.ok(films.length);
const server = process.env.PLAYBACK_URL ? null : await createServer({ server: { host: "127.0.0.1", port: 0 } });
await server?.listen();
const baseURL = process.env.PLAYBACK_URL || server.resolvedUrls.local[0];

async function check(engine, mobile) {
  const browser = await engine.launch(engine === chromium ? { channel: "chrome" } : {});
  const label = engine.name() + (mobile ? " mobile" : " desktop");
  try {
    for (const [key, source] of films) {
      const page = await browser.newPage({
        baseURL, isMobile: mobile, hasTouch: mobile,
        viewport: mobile ? { width: 390, height: 844 } : { width: 1366, height: 768 },
      });
      const popups = [];
      page.on("popup", popup => { popups.push(popup); popup.close().catch(() => {}); });
      try {
        await page.goto("/movie/" + key.split(":")[1], { waitUntil: "domcontentloaded" });
        const play = page.locator(".detail-copy .primary-button");
        if (mobile) await play.tap();
        else await play.click();
        await page.waitForFunction(url => {
          const video = document.querySelector("dialog video");
          return video?.currentSrc === url && video.videoWidth > 0 && !video.paused && video.currentTime > 1;
        }, source.url, { timeout: 20000 });
        assert.equal(await page.locator("dialog iframe").count(), 0);
        assert.equal(popups.length, 0);
        console.log(label, key, "passed", await page.locator("dialog video").evaluate(v => v.muted ? "muted" : "sound on"));
      } catch (error) {
        console.error(label, key, error.message.slice(0, 100), await page.locator("dialog video").evaluateAll(videos => videos.map(v => v.error?.message || v.readyState)));
        process.exitCode = 1;
      } finally { await page.close(); }
    }
  } finally { await browser.close(); }
}

try {
  await Promise.all([check(chromium, false), check(firefox, false), check(chromium, true), check(webkit, true)]);
} finally { await server?.close(); }
