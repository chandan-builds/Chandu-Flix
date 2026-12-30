import assert from "node:assert/strict";
import { chromium, webkit, devices } from "playwright-core";
import { createServer } from "vite";
import { unzipSync } from "fflate";

const server = await createServer({ server: { host: "127.0.0.1", port: 0, open: false } });
await server.listen();
const baseURL = server.resolvedUrls.local[0];
const popupTest = `
  <style>button,a {display:block;padding:14px;font:20px sans-serif}</style>
  <button onclick="this.textContent=window.open('https://popup.test/')?'Opened':'Blocked'">Open tab</button>
  <a target="_blank" href="https://popup.test/" onclick="this.textContent='Clicked'">Open link</a>`;

async function testDownload(context, page) {
  await page.goto("/frameguard/");
  const demo = page.frameLocator("iframe[title='Test pop-up blocking']");
  await demo.getByText("Try opening a tab").tap();
  await demo.getByText(/Blocked\./).waitFor();
  const web = await context.request.get("/frameguard/frameguard-web.zip");
  const files = unzipSync(await web.body());
  assert.deepEqual(Object.keys(files).sort(), ["README.md", "frameguard.css", "frameguard.js"]);
  const extension = await context.request.get("/frameguard/frameguard-extension.zip");
  assert.ok(unzipSync(await extension.body())["manifest.json"]);
  // Use only the downloaded files on an independent website.
  const origin = "https://independent.test/";
  await context.route(origin + "**", route => {
    const file = new URL(route.request().url()).pathname.slice(1);
    if (file) return route.fulfill({
      contentType: file.endsWith("js") ? "text/javascript" : "text/css",
      body: Buffer.from(files[file] || []),
    });
    return route.fulfill({ contentType: "text/html", body: `
      <meta name="viewport" content="width=device-width">
      <link rel="stylesheet" href="./frameguard.css">
      <body>
      <template data-frameguard><iframe src="https://embed.test/" title="Managed"></iframe></template>
      <template data-frameguard><iframe title="Strict" sandbox=""></iframe></template>
      <iframe title="Unmanaged" sandbox="allow-popups"></iframe>
      <button data-frameguard-toggle>Block pop-ups</button>
      <script type="module">
        import { installFrameGuard } from "./frameguard.js"
        installFrameGuard()
      </script>` });
  });
  await page.goto(origin);
  const prompt = page.locator(".frameguard-prompt");
  const managed = page.locator("iframe[title=Managed]");
  await prompt.waitFor();
  assert.equal(await managed.count(), 0);
  await prompt.getByText("Block pop-ups", { exact: true }).tap();
  await page.frameLocator("iframe[title=Managed]").getByText("Open tab").tap();
  await page.frameLocator("iframe[title=Managed]").getByText("Blocked").waitFor();
  assert.equal(await managed.getAttribute("sandbox"), "allow-scripts");
  assert.equal(await page.locator("iframe[title=Strict]").getAttribute("sandbox"), "");
  assert.equal(await page.locator("iframe[title=Unmanaged]").getAttribute("sandbox"), "allow-popups");
  await page.locator("[data-frameguard-toggle]").tap();
  assert.equal(await managed.getAttribute("sandbox"), null);
  await page.reload();
  await managed.waitFor();
  assert.equal(await prompt.count(), 0);
  assert.equal(await managed.getAttribute("sandbox"), null);
}

async function test(engine, device) {
  // Keep Chromium's out-of-process iframes at the same touch scale as the phone.
  const browser = await engine.launch(engine === chromium ? {
    channel: "chromium",
    args: ["--force-device-scale-factor=" + devices[device].deviceScaleFactor],
  } : {});
  try {
    const context = await browser.newContext({ ...devices[device], baseURL });
    context.setDefaultTimeout(6000);
    const errors = [];
    context.on("weberror", e => errors.push(e.error().message));
    const sources = [
      { type: "embed", url: "https://embed.thugtv.cc/movie/42" },
      { type: "embed", url: "https://cinesrc.st/embed/movie/42" },
    ];
    await context.route("**/tmdb/**", route => route.fulfill({ json: {
      id: 42, title: "Frame test", overview: "A local example.", genres: [],
    } }));
    await context.route("**/api/sources?*", route => route.fulfill({ json: { sources } }));
    await context.route("**/media-library.json", route => route.fulfill({ json: {} }));
    await context.route(/^https:\/\//, route => {
      const { host } = new URL(route.request().url());
      if (host === "image.tmdb.org") return route.fulfill({ status: 204 });
      return route.fulfill({
        body: host === "popup.test" ? "Test tab" : popupTest,
        contentType: "text/html",
      });
    });
    const page = await context.newPage();
    const prompt = page.locator(".frameguard-prompt");
    const toggle = page.getByRole("button", { name: "Pop-up protection" });
    const frame = page.frameLocator(".embed-player iframe");
    const start = async () => {
      await page.locator(".detail-copy .primary-button").tap();
      await page.getByRole("button", { name: "Play on Ember" }).tap();
    };
    await page.goto("/movie/42");
    await prompt.waitFor();
    for (const [width, height] of [[320, 568], [844, 390], [390, 844]]) {
      await page.setViewportSize({ width, height });
      const box = await prompt.boundingBox();
      assert.ok(box.x >= 0 && box.y >= 0 && box.x + box.width <= width && box.y + box.height <= height);
      assert.ok(await prompt.evaluate(el => el.scrollWidth <= el.clientWidth));
      if (process.env.FRAMEGUARD_SCREENSHOTS)
        await page.screenshot({ path: `dist/qa/${engine.name()}-${width}.png`, scale: "css" });
    }
    await prompt.getByRole("button", { name: "Block pop-ups" }).tap();
    await page.reload();
    await start();
    const opened = [];
    context.on("page", tab => opened.push(tab));
    await frame.getByText("Open tab").tap();
    await frame.getByText("Blocked").waitFor();
    await frame.getByText("Open link").tap();
    await frame.getByText("Clicked").waitFor();
    await page.waitForTimeout(300);
    assert.equal(opened.length, 0);
    assert.equal(new URL(page.url()).pathname, "/movie/42");

    // An opt-out in another tab must not grant new privileges to a running player.
    const settings = await context.newPage();
    await settings.goto("/movie/42");
    await settings.getByLabel("Profile menu").tap();
    await settings.getByLabel("Pop-up protection").tap();
    await page.getByText(/Ember may open ads/).waitFor();
    assert.equal(await page.locator("iframe").count(), 0);
    await settings.close();
    await page.bringToFront();
    await page.getByRole("button", { name: "Play on Ember" }).tap();
    const created = context.waitForEvent("page");
    await frame.getByText("Open tab").tap();
    await (await created).close();
    await page.bringToFront();
    await page.getByRole("button", { name: "Nova" }).tap();
    await frame.getByText("Open tab").tap();
    await frame.getByText("Blocked").waitFor();
    await page.getByLabel("Close player").tap();
    await page.getByLabel("Profile menu").tap();
    assert.equal(await toggle.getAttribute("aria-pressed"), "false");
    await toggle.tap();
    assert.equal(await toggle.getAttribute("aria-pressed"), "true");

    await testDownload(context, page);
    // A storage-denied visitor can still use the setting for this page.
    await page.addInitScript(() => {
      Object.defineProperty(window, "localStorage", { get() { throw new Error("Disabled"); } });
    });
    await page.goto("/movie/42");
    await prompt.getByRole("button", { name: "Block pop-ups" }).tap();
    await start();
    await frame.getByText("Open tab").tap();
    await frame.getByText("Blocked").waitFor();
    assert.deepEqual(errors, []);
    console.log(engine.name(), device, "passed");
  } finally {
    await browser.close();
  }
}
try {
  await test(chromium, "Pixel 7");
  await test(webkit, "iPhone 13");
} finally { await server.close(); }
