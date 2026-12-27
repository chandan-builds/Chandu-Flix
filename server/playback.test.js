import test from "node:test";
import { resolveSources } from "./sources.js";
import assert from "node:assert/strict";

test("native provider outages leave a sandbox player for the exact movie or episode", async (t) => {
  t.mock.method(globalThis, "fetch", async () => { throw new Error("offline"); });
  for (const [query, path, episode] of [
    ["type=movie&id=123", "/embed/movie/123", null],
    ["type=tv&id=456&season=2&episode=13", "/embed/tv/456", "13"],
  ]) {
    const [source, ember] = await resolveSources(new URLSearchParams(query), null);
    assert.equal(source.type, "embed");
    assert.equal(source.requiresPopupConsent, undefined);
    assert.equal(ember.requiresPopupConsent, undefined);
    assert.equal(new URL(ember.url).origin, "https://embed.thugtv.cc");
    assert.equal(new URL(ember.url).pathname, episode ? "/tv/456/2/13" : "/movie/123");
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

test("native streams win over an embed for the same Panchayat episode", async (t) => {
  const previous = process.env.STREAM_EMBED_ORIGINS;
  process.env.STREAM_EMBED_ORIGINS = "https://player.example";
  t.after(() => {
    if (previous === undefined) delete process.env.STREAM_EMBED_ORIGINS;
    else process.env.STREAM_EMBED_ORIGINS = previous;
  });
  t.mock.method(globalThis, "fetch", async url => {
    assert.equal(url.pathname, "/tv/101352/5/1");
    return Response.json({ sources: [
      { type: "embed", url: "https://player.example/watch" },
      { type: "hls", url: "https://media.example/episode.m3u8" },
      { type: "mp4", url: "https://media.example/episode.mp4" },
    ] });
  });
  const sources = await resolveSources(new URLSearchParams("type=tv&id=101352&season=5&episode=1"),
    "https://provider.example");
  assert.deepEqual(sources.map(source => source.type), ["hls", "mp4", "embed"]);
});

test("an empty primary listing still tries the native backup before Nova", async t => {
  t.mock.method(globalThis, "fetch", async input => {
    const url = new URL(input);
    if (url.hostname !== "thugtv.online") return Response.json({ sources: [] });
    assert.equal(url.pathname, "/api/stream/tv/101352/5/1");
    return Response.json({ sources: [
      { id: "server-direct-castle-tv", type: "hls", url: "https://media.example/s5e1.m3u8" },
    ] });
  });
  const sources = await resolveSources(new URLSearchParams("type=tv&id=101352&season=5&episode=1"), null);
  assert.deepEqual(sources.map(item => item.type), ["hls", "embed", "embed"]);
});
