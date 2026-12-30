import test from "node:test";
import assert from "node:assert/strict";
import { sandboxFor } from "../frameguard/frameguard.js";
import { closeFramePopup } from "../frameguard/extension/site.js";

test("enabling removes only pop-up grants and preserves stricter sandboxes", () => {
  const base = "allow-forms\tALLOW-POPUPS allow-popups-to-escape-sandbox\nallow-scripts allow-popups";
  assert.equal(sandboxFor(base, true), "allow-forms allow-scripts");
  assert.equal(sandboxFor("", true), "");
  assert.equal(sandboxFor(null, true), "allow-scripts");
  assert.equal(sandboxFor(base, false), base);
  assert.equal(sandboxFor(null, false), null);
});

test("the extension requires a confirmed iframe and an exact, prior site approval", async () => {
  const origin = "https://site.test";
  const top = { frameId: 0, url: origin + "/watch" };
  const source = { frameId: 7, url: "https://other.test" };
  const event = { tabId: 2, sourceTabId: 1, sourceFrameId: 7, timeStamp: 30 };
  const removed = [];
  const check = (changes = {}, frames = [top, source], approvedAt = 10) => closeFramePopup({
    tabs: { remove: id => removed.push(id) },
    webNavigation: { getAllFrames: () => frames },
    storage: { local: { get: () => ({ [origin]: approvedAt }) } },
  }, { ...event, ...changes });
  await check({ sourceFrameId: 0 });
  await check({ sourceFrameId: -1 });
  await check({ tabId: 1 });
  await check({}, [top]);
  await check({}, [top, { ...source, documentLifecycle: "cached" }]);
  await check({}, [source, { ...top, errorOccurred: true }]);
  await check({}, [top, source], 40);
  for (const url of ["https://site.test:8443", "http://site.test", "https://site.test.example", "file:///local"]) {
    await check({}, [{ ...top, url }, source]);
  }
  assert.deepEqual(removed, []);
  await check();
  assert.deepEqual(removed, [2]);
});
