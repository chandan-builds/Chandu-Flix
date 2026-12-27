import test from "node:test";
import { resolveSources } from "./sources.js";
import assert from "node:assert/strict";

test("native provider outages leave a sandbox player for the exact movie or episode", async (t) => {
  t.mock.method(globalThis, "fetch", async () => { throw new Error("offline"); });
  for (const [query, path, episode] of [
    ["type=movie&id=123", "/embed/movie/123", null],
    ["type=tv&id=456&season=2&episode=13", "/embed/tv/456", "13"],
  ]) {
    const [source] = await resolveSources(new URLSearchParams(query), null);
    assert.equal(source.type, "embed");
    const url = new URL(source.url);
    assert.equal(url.origin, "https://cinesrc.st");
    assert.equal(url.pathname, path);
    assert.equal(url.searchParams.get("s"), episode ? "2" : null);
    assert.equal(url.searchParams.get("e"), episode);
  }
  await assert.rejects(resolveSources(new URLSearchParams("type=tv&id=456&season=1&episode=0"), null),
    { status: 400 });
});

test("a configured provider never falls through to the default embed", async (t) => {
  t.mock.method(globalThis, "fetch", async () => new Response(null, { status: 404 }));
  assert.deepEqual(await resolveSources(new URLSearchParams("type=movie&id=123"),
    "https://library.example"), []);
});
