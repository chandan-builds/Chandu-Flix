import test from "node:test";
import assert from "node:assert/strict";
import { librarySources, selectMedia, withAlias, isEmber, emberFailed } from "./mediaLibrary.js";

test("movie and episode IDs select exact resources, never a title search fallback", () => {
  const library = {
    "movie:42": { type: "mp4", url: "https://media.example/movie.mp4" },
    "tv:42:2:3": { type: "hls", url: "https://media.example/episode.m3u8" },
  };
  assert.equal(
    selectMedia(library, { mediaType: "movie", id: "42" }).url,
    library["movie:42"].url,
  );
  assert.equal(
    selectMedia(library, { mediaType: "tv", id: 42, season: 2, episode: 3 })
      .url,
    library["tv:42:2:3"].url,
  );
  assert.equal(
    selectMedia(library, { mediaType: "tv", id: 42, season: 2, episode: 4 }),
    null,
  );
});

test("unavailable and malformed resources cannot become playable sources", () => {
  for (const media of [
    null,
    {},
    { type: "iframe", url: "https://embed.example" },
    { type: "mp4", url: "javascript:alert(1)" },
    { type: "mp4", url: "http://media.example/insecure.mp4" },
  ]) {
    assert.equal(
      selectMedia({ "movie:1": media }, { mediaType: "movie", id: 1 }),
      null,
    );
  }
});

test("malformed subtitles do not break playback and invalid tracks are dropped", () => {
  const selection = { mediaType: "movie", id: 1 };
  const source = {
    type: "mp4",
    url: "https://media.example/video.mp4",
    subtitles: "invalid",
  };
  assert.deepEqual(selectMedia({ "movie:1": source }, selection).subtitles, []);
  source.subtitles = [
    null,
    { url: "http://media.example/no.vtt", language: "en", label: "English" },
    { url: "https://media.example/en.vtt", language: "en", label: "English" },
  ];
  assert.equal(
    selectMedia({ "movie:1": source }, selection).subtitles.length,
    1,
  );
});

test("quality variants preserve the default, ignore duplicates and reject insecure URLs", () => {
  const url = "https://media.example/1080.mp4";
  const high = "https://media.example/2160.mp4";
  const sources = librarySources({
    type: "mp4", name: "Archive", quality: "1080p", url,
    qualityVariants: [
      { url, label: "Duplicate" },
      { url: high, label: "4K" },
      { url: "http://media.example/bad.mp4", label: "Invalid" },
      null,
    ],
  });
  assert.deepEqual(sources.map(item => [item.name, item.quality, item.url]), [
    ["Archive", "1080p", url], ["Archive", "4K", high],
  ]);
});

test("server labels hide provider names and keep resolution badges", () => {
  const direct = { type: "mp4", name: "Provider", quality: "4K · 2160p" };
  assert.equal(withAlias(direct, 1).quality, "4K");
  assert.equal(withAlias(direct, 1).name, "Pulse");
  assert.equal(withAlias({ ...direct, quality: "Provider" }, 0).quality, "");
  assert.equal(withAlias({ type: "embed", url: "https://cinesrc.st/embed/movie/1" }, 2).name, "Nova");
});

test("only the active Ember frame can report a blocked or unavailable stream", () => {
  const frame = {};
  const origin = "https://embed.thugtv.cc";
  const event = { source: frame, origin, data: { source: "thugtv", type: "blocked" } };
  assert.ok(isEmber({ type: "embed", url: origin + "/tv/101352/5/1" }));
  assert.ok(emberFailed(event, frame));
  assert.ok(emberFailed({ ...event, data: { source: "thugtv", type: "unavailable" } }, frame));
  assert.equal(emberFailed(event, {}), false);
  assert.equal(emberFailed({ ...event, origin: origin + ".example" }, frame), false);
  assert.equal(emberFailed({ ...event, data: { source: "thugtv", type: "progress" } }, frame), false);
});
