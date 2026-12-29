import assert from "node:assert/strict";
import { chromium, webkit } from "playwright-core";
import { createServer } from "vite";

const server = await createServer({ server: { host: "127.0.0.1", port: 0, open: false } });
await server.listen();
const baseURL = server.resolvedUrls.local[0];
const item = {
  id: 42, name: "Test series", media_type: "tv", overview: "An example series.",
  poster_path: "/test.jpg", backdrop_path: "/test.jpg", genre_ids: [],
  seasons: [1, 2].map(id => ({ id, name: "Season " + id, season_number: id })),
};
const sources = [
  { type: "embed", url: "https://cinesrc.st/embed/tv/42" },
  { type: "embed", url: "https://embed.thugtv.cc/tv/42/2/1" },
];
async function test(engine) {
  const browser = await engine.launch(engine === chromium ? { channel: "chrome" } : {});
  try {
    const page = await browser.newPage({ baseURL });
    page.setDefaultTimeout(5000);
    const errors = [];
    page.on("pageerror", error => errors.push(error.message));
    await page.route("**/tmdb/**", route => {
      const path = new URL(route.request().url()).pathname;
      const json = path.endsWith("/tv/42") ? item : path.includes("/season/")
        ? { episodes: [{ id: 1, episode_number: 1, name: "First episode" }] }
        : { results: [item, { ...item, id: 43, name: "Another series" }] };
      return route.fulfill({ json });
    });
    await page.route("https://image.tmdb.org/**", route => route.abort());
    await page.route("**/api/sources?*", route => route.fulfill({ json: { sources } }));
    await page.route("**/media-library.json", route => route.fulfill({ json: {} }));
    await page.route("https://embed.thugtv.cc/**", route => route.fulfill({
      contentType: "text/html",
      body: `<button onclick="this.textContent='Playing'">Test frame</button>`,
    }));
    await page.route("https://cinesrc.st/**", route => route.fulfill({ body: "Nova frame" }));
    const wait = selector => page.locator(selector).first().waitFor();
    const keys = async (...sequence) => {
      for (const key of sequence) await page.keyboard.press(key === "OK" ? "Enter" : "Arrow" + key);
    };
    for (const [width, height] of [[320,568],[390,844],[844,390],[820,1180],[1366,768],[3840,2160]]) {
      await page.setViewportSize({ width, height });
      for (const [url, selector] of [["/",".feature-actions"],["/movies",".browse-card"],
        ["/tv-shows",".browse-card"],["/my-list",".empty-list"],["/new",".row"],
        ["/search",".search-page-form"],["/tv/42",".episode-tile"]]) {
        await page.goto(url);
        await wait(selector);
        assert.equal(await page.evaluate(() => document.documentElement.scrollWidth), width, url + " at " + width);
      }
    }
    if (engine === chromium) {
      await page.goto("/tv/42");
      await page.locator(".detail-copy .primary-button").click();
      await page.locator(".server-strip button:has-text('Ember')").click();
      await page.locator(".embed-choice button").click();
      const play = page.frameLocator("iframe[title*='Ember']").locator("button");
      for (const retry of [false, true]) {
        if (retry) {
          await play.evaluate(() => window.parent.postMessage({
            source: "thugtv", type: "blocked", reason: "popups",
          }, "*"));
          await wait(".server-strip [role=status]:has-text('Tab and Enter')");
          await page.locator(".server-strip button:has-text('Retry Ember')").click();
        }
        await page.waitForFunction(() => document.activeElement.matches("iframe[title*='Ember']"));
        assert.equal(await page.locator("iframe").getAttribute("sandbox"), "allow-scripts allow-same-origin allow-presentation");
        await page.keyboard.press("Tab");
        await page.keyboard.press("Enter");
        await play.filter({ hasText: "Playing" }).waitFor();
      }
      for (const width of [1280, 1920, 3840]) {
        await page.setViewportSize({ width, height: width * 9 / 16 });
        await page.goto("/?tv=1");
        await wait(".feature .primary-button:focus");
        await keys("Up", "Right", "Right", "Right", "Right", "Right", "Right", "OK");
        await wait(".profile-menu[open]");
        await keys("Down", "Down");
        await wait(".profile-menu button:focus");
        await keys("Up", "Up", "OK", "Down", "Right", "OK");
        await wait(".detail-copy .primary-button:focus");
        await wait(".episode-tile");
        await keys("Down", "Right");
        await page.waitForURL(/season=2/);
        await page.waitForFunction(() => document.querySelector(".season-label select")?.value === "2");
        assert.equal(await page.locator(".season-label select:focus").inputValue(), "2");
        await keys("Down","OK");
        await wait(".embed-choice button:focus");
        await keys("Down","Right","OK");
        await wait(".embed-choice button:has-text('Play on Ember')");
        await keys("Up","OK");
        await wait("iframe[title*='Ember']");
        await wait(".server-strip button[aria-pressed=true]:focus");
        if (width === 1280) {
          const ember = page.frameLocator("iframe[title*='Ember']").locator("body");
          for (const type of ["blocked", "unavailable"]) {
            await ember.evaluate((body, type) => {
              body.textContent = "Original frame";
              window.parent.postMessage({ source: "thugtv", type }, "*");
            }, type);
            await wait(".server-strip button[aria-pressed=true]:has-text('Retry Ember')");
            assert.equal(await ember.textContent(), "Original frame");
            await keys("OK");
            await ember.filter({ hasText: "Test frame" }).waitFor();
          }
          await keys("Left", "OK");
          await wait("iframe[title*='Nova']");
          await wait(".server-strip button[aria-pressed=true]:focus");
        }
        await keys("Up","OK");
        await page.waitForSelector("dialog", { state: "detached" });
        await wait(".episode-tile:focus");
        await page.goto("/search?tv=1");
        await wait(".remote-keys button:focus");
        await keys("OK","Right","OK");
        assert.equal(await page.locator("input[type=search]").inputValue(), "AB");
        await wait(".browse-card");
        await keys("Down","Down","Down","Down","Down");
        await wait(".browse-card:focus");
      }
    }
    assert.deepEqual(errors, []);
    console.log(engine.name(), "passed");
  } finally { await browser.close(); }
}
try {
  await test(chromium);
  if (process.env.TEST_WEBKIT) await test(webkit);
} finally { await server.close(); }
