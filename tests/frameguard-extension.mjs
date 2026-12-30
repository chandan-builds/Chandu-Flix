import assert from "node:assert/strict";
import { resolve } from "node:path";
import { chromium } from "playwright-core";

const extension = resolve("frameguard/extension");
const context = await chromium.launchPersistentContext("", {
  channel: "chromium",
  args: ["--disable-extensions-except=" + extension, "--load-extension=" + extension],
});
try {
  const worker = context.serviceWorkers()[0] || await context.waitForEvent("serviceworker");
  const page = context.pages()[0];
  context.setDefaultTimeout(5000);
  const source = "https://site.test";
  const actions = `
    <button onclick="window.open('https://popup.test/')">Tab</button>
    <button onclick="window.open('https://popup.test/', '_blank', 'popup')">Window</button>
    <a href="https://popup.test/" target="_blank">Link</a>`;
  await context.route("https://**", route => {
    const host = new URL(route.request().url()).host;
    const body = host === "popup.test" ? "New page" : host === "frame.test" ? actions :
      actions + '<iframe src="https://frame.test/"></iframe>';
    return route.fulfill({ contentType: "text/html", body });
  });
  await page.goto(source);
  const frame = page.frameLocator("iframe");
  // Exercise the packaged panel with the website as the active tab. A
  // headless Chromium toolbar popup isn't itself a Playwright page.
  const panel = await context.newPage();
  await page.bringToFront();
  await panel.goto(new URL("panel.html", worker.url()).href);
  await panel.getByText(source, { exact: true }).waitFor();
  const popup = async (trigger, close) => {
    const created = context.waitForEvent("page");
    await trigger.click();
    const target = await created;
    if (close) {
      if (!target.isClosed()) await target.waitForEvent("close");
    } else {
      await target.getByText("New page").waitFor();
      await page.waitForTimeout(250);
      assert.equal(target.isClosed(), false);
      await target.close();
    }
    assert.equal(page.isClosed(), false);
  };
  await popup(frame.getByText("Tab"), false);
  await panel.getByText("Enable for this site").click();
  await panel.getByText("Turn off for this site").waitFor();
  await popup(frame.getByText("Tab"), true);
  await popup(frame.getByText("Window"), true);
  await popup(frame.getByText("Link"), true);
  await popup(page.getByText("Tab"), false);
  await page.goto("https://other.test");
  await popup(frame.getByText("Tab"), false);
  await page.goto(source);
  await popup(frame.getByText("Tab"), true);
  await panel.getByText("Turn off for this site").click();
  await panel.getByText("Enable for this site").waitFor();
  await popup(frame.getByText("Tab"), false);
  console.log("FrameGuard extension passed");
} finally {
  await context.close();
}
