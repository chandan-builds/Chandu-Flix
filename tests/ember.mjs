import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { chromium, firefox, webkit, devices } from "playwright-core";
import { build, createServer } from "vite";

// Use production origins with fully intercepted responses. Never contact an
// outside player, stream or advertiser. playing.mp4 is a silent blue screen.
const site = "https://chandu-flix.vercel.app";
const provider = "https://embed.thugtv.cc";
const extension = resolve("frameguard/extension");
const bundle = await build({ build: { write: false }, logLevel: "error" });
const files = new Map(bundle.output.map(file => [file.fileName, file.code ?? file.source]));
const clip = readFileSync(new URL("./playing.mp4", import.meta.url));
const embed = `<!doctype html><style>button{padding:18px;display:block}</style>
  <button>Start movie</button>
  <button>Open pop-up</button>
  <output></output>
  <video playsinline loop muted src="/playing.mp4"></video>
  <script>
    const [play, openTab] = document.querySelectorAll("button");
    play.onclick = () => document.querySelector("video").play();
    openTab.onclick = () => {
      const child = window.open("https://popup.test/ad", "_blank", "popup");
      const status = document.querySelector("output");
      status.textContent = child && !child.closed ? "opened" : "blocked";
      if (status.textContent === "opened") {
        const poll = setInterval(() => {
          if (child.closed) {
            clearInterval(poll);
            status.textContent = "opened then closed";
            parent.postMessage({source:"thugtv", type:"blocked"}, "${site}");
          }
        }, 50);
      }
    };
  </script>`;

async function test(engine, device, withExtension = false, mediaHost = "") {
  const phone = devices[device];
  const episode = engine === firefox;
  const path = episode ? "/tv/42" : "/movie/42";
  const playerPath = episode ? path + "/2/3" : path;
  const args = withExtension ? ["--disable-extensions-except=" + extension, "--load-extension=" + extension]
    : engine === chromium ? ["--force-device-scale-factor=" + phone.deviceScaleFactor] : [];
  const context = await engine.launchPersistentContext("", {
    ...phone, isMobile: !!phone && engine !== firefox,
    channel: engine === chromium ? "chromium" : undefined, args,
  });
  try {
    context.setDefaultTimeout(9000);
    let worker;
    if (withExtension) {
      worker = context.serviceWorkers()[0] || await context.waitForEvent("serviceworker");
    } else {
      // Emulate a userscript manager injecting the distributable at document start.
      await context.addInitScript({ content: String(files.get("frameguard/ember.user.js")) });
    }
    let playerLoads = 0;
    await context.route(/^https?:/, route => {
      const { origin, pathname } = new URL(route.request().url());
      if (origin === mediaHost && pathname === "/tests/playing.mp4") return route.continue();
      if (origin === provider) {
        if (pathname === "/playing.mp4") return route.fulfill({ contentType: "video/mp4", body: clip });
        playerLoads++;
        const body = mediaHost ? embed.replace("/playing.mp4", mediaHost + "/tests/playing.mp4") : embed;
        return route.fulfill({ contentType: "text/html", body });
      }
      if (origin === "https://popup.test") return route.fulfill({ contentType: "text/html", body: "Test popup" });
      if (origin !== site) return route.fulfill({ status: 204 });
      if (pathname.startsWith("/tmdb/")) return route.fulfill({ json: {
        id: 42, title: "Local test", episodes: [{ episode_number: 3, name: "Test episode" }],
      } });
      if (pathname === "/api/sources") return route.fulfill({ json: { sources: [
        { type: "embed", url: provider + playerPath },
        { type: "embed", url: "https://cinesrc.st/embed/movie/42" },
      ] } });
      if (pathname === "/media-library.json") return route.fulfill({ json: {} });
      const name = pathname === path ? "index.html" : pathname.slice(1);
      const contentType = { html: "text/html", js: "text/javascript", css: "text/css", woff2: "font/woff2" }[name.split(".").pop()];
      if (!files.has(name)) return route.fulfill({ status: 204 });
      return route.fulfill({ contentType, body: Buffer.from(files.get(name)) });
    });
    const page = context.pages()[0] ?? await context.newPage();
    const action = phone ? "tap" : "click";
    await page.goto(site + path + (episode ? "?season=2&episode=3" : ""));
    await page.getByRole("button", { name: "Block pop-ups" })[action]();
    await page.locator(".detail-copy .primary-button")[action]();
    if (worker) {
      await page.getByText("Set up auto-close").waitFor();
      await worker.evaluate(url => chrome.storage.local.set({ [url]: Date.now() }), site);
    }
    await page.getByText(/FrameGuard will close/).waitFor();
    await page.getByText("Play on Ember")[action]();
    const player = page.frameLocator(".embed-player iframe");
    await player.getByText("Start movie")[action]();
    const frame = page.frames().find(f => f.url().startsWith(provider));
    const video = frame.locator("video");
    await frame.waitForFunction(() => document.querySelector("video").currentTime > 0.1);
    const before = await video.evaluate(v => v.currentTime);
    await player.getByText("Open pop-up")[action]();
    await player.getByText("opened then closed").waitFor();
    await page.getByText(/Ember reported/).waitFor();
    await frame.waitForFunction(time => {
      const v = document.querySelector("video");
      return !v.paused && v.currentTime > time + 0.3;
    }, before);
    assert.equal(playerLoads, 1);
    assert.equal(frame.url(), provider + playerPath);
    assert.equal(context.pages().length, 1);
    assert.equal(await page.locator(".server-strip [aria-pressed=true]").innerText(), "Ember");
    if (worker) {
      await frame.evaluate(() => parent.postMessage({
        source: "thugtv", type: "blocked", reason: "popups",
      }, "https://chandu-flix.vercel.app"));
      await page.getByText(/Check the pop-up icon/).waitFor();
      assert.equal(await page.locator(".server-strip [aria-pressed=true]").innerText(), "Ember");
      assert.equal(playerLoads, 1);
      await worker.evaluate(url => chrome.storage.local.remove(url), site);
      await page.getByText("Set up auto-close").waitFor();
      assert.equal(await page.locator(".embed-player iframe").count(), 0);
      // A manager with access only to the host must not expose an
      // interactive player capable of launching unmanaged windows.
      await page.evaluate(() => document.documentElement.setAttribute("data-frameguard-script", "ready"));
      await page.getByText(/FrameGuard will close/).waitFor();
      await page.getByText("Play on Ember").click();
      await page.getByText("Connecting to FrameGuard…").waitFor();
      assert.equal(await page.locator(".embed-player iframe").isVisible(), false);
      await page.getByText("Check helper permissions").waitFor();
      await page.getByText("Play on Ember").click();
      assert.doesNotMatch(await page.locator(".embed-player iframe").getAttribute("sandbox"), /allow-popups/);
    }
    // With site protection off neither installed helper may close the tab.
    await page.getByLabel("Close player").click();
    await page.getByLabel("Profile menu").click();
    await page.getByLabel("Pop-up protection").click();
    if (worker) await worker.evaluate(url => chrome.storage.local.set({ [url]: Date.now() }), site);
    await page.locator(".detail-copy .primary-button").click();
    await page.getByText(/Ember may open ads/).waitFor();
    await page.getByText("Play on Ember").click();
    const created = context.waitForEvent("page");
    await player.getByText("Open pop-up")[action]();
    const child = await created;
    await child.getByText("Test popup").waitFor();
    await page.waitForTimeout(250);
    assert.equal(child.isClosed(), false);
    await child.close();
    console.log(engine.name(), device || "extension", "opened and closed, same player still playing");
  } finally { await context.close(); }
}

await test(chromium, null, true);
await test(chromium, "Pixel 7");
await test(firefox, "Pixel 7");
// Windows WebKit's media backend needs a real HTTP server with byte ranges.
const server = await createServer({ server: { host: "127.0.0.1", port: 0, open: false } });
await server.listen();
try {
  await test(webkit, "iPhone 13", false, new URL(server.resolvedUrls.local[0]).origin);
} finally { await server.close(); }
