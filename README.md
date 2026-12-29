# Chandu-Flix

A React/Vite cinema with a paginated TMDB discovery catalog, native HLS/MP4 playback, and optional embedded players.

## Features

- Movies, series, keyword search, genre filters, pagination, seasons and episodes.
- Play/pause, ten-second jumps, timeline, volume/mute, 0.5x–2x speed, fullscreen and browser-supported picture-in-picture.
- Controls fade during playback in the page and fullscreen; pointer, touch or keyboard activity reveals them.
- Buffering status and retries for failed native playback.
- Available audio/subtitle choices, local SRT/VTT subtitle loading, an in-player episode menu, next episode and locally saved progress.
- Responsive layouts and keyboard controls for touch, desktop and large screens.


## TV and home theater

Open the profile menu and select TV mode to save a preference on this device.
Use `/?tv=1` to preview it without saving. Common TV browsers enable it automatically.

- Use arrows to move and OK to select. Up from the featured title opens navigation.
- Use the on-screen keys to search. Left and Right change season and sort values.
- In the built-in player, OK plays or pauses, Left and Right seek ten seconds,
  Down shows controls and Up from the video reaches Close. On the volume slider
  use Up and Down to adjust volume.
- Enter player transfers focus to an external provider. The provider controls
  remote support inside its frame.

Run `npm run test:ui` with Chrome installed for responsive and remote checks.
Set `TEST_WEBKIT=1` to include WebKit after `npx playwright-core install webkit`.
The tests use a local catalog fixture and do not stream external videos.

## Preview

The current production site is [chandu-flix.vercel.app](https://chandu-flix.vercel.app).

## Local Development

To run the project locally:

1. Install dependencies:
```bash
npm install
```

2. Start the development server:
```bash
npm run dev
```

3. Open your browser and navigate to `http://localhost:5173`.

## Android TV support

The build supports the Chromium 66 engine in Android 9 TVs. `vite.config.js` lowers the syntax, `src/polyfills.js` adds missing built-ins and `old-tv-css.js` generates CSS fallbacks that newer browsers ignore.

On TVs (Android without a touchscreen) the arrow keys move a focus highlight, OK selects and Back closes the player. During playback left/right seek ten seconds, OK pauses and up/down open the controls. Devices reporting 1 GB of memory or less load smaller images and keep only a short stretch of HLS video in memory.

## Catalog and additional playback sources

Movies, Series, and Search load TMDB metadata and page through results on demand. A catalog entry can be visible even when none of the configured sources has that title or episode.

The native player supports HLS, MP4 and WebM. A configured provider can supply multiple servers, quality variants and WebVTT subtitles. Iframe entries use the provider's controls, while Chandu-Flix keeps the server selector and player overlay available.

The native player tries the local media manifest and remote streams. Alternate embedded servers appear below playback. Each server uses a display alias. All external players run in a sandbox that blocks popups. If Ember reports a block or an unavailable stream, it stays selected. On desktop, choose Play on Ember or Retry Ember, wait for the player to load, then press Tab until Play is highlighted and press Enter. This can help when clicking Play triggers a blocked popup. Third-party content may include ads or its own branding.

To override the default resolver with a source service you have access to, set `STREAM_PROVIDER_URL` on the Vite or Vercel server to its API base. The adapter appends `/movie/<tmdb-id>` or `/tv/<tmdb-id>/<season>/<episode>` and includes an IMDb ID when available. Set `STREAM_PROVIDER_TOKEN` if the service accepts bearer authentication. The service must return resolved HTTPS URLs as `{ "sources": [...] }`; unresolved entries are omitted. Supported source types are `hls`, `mp4`, `webm`, and `embed`. Entries can include `name`, `quality`, `qualityVariants` (objects with `label` and `url`), and `subtitles` (objects with `label`, `language` or `lang`, and `url`).

Set `STREAM_EMBED_ORIGINS` to a comma-separated list of trusted HTTPS iframe origins. Embedded players must allow framing and work in a sandbox. Direct media and subtitle hosts must permit requests from the frontend origin. The source service must provide fresh signed URLs where required. Keep provider credentials out of `VITE_` variables.

`public/media-library.json` can also hold public HTTPS video URLs for TMDB detail routes, keyed by `movie:<id>` or `tv:<id>:<season>:<episode>`.

The [Blender Open Movies channel](https://video.blender.org/video-channels/blender_open_movies/videos) supplies direct MP4s for HERO, Sprite Fright, Spring, Glass Half, Caminandes: Llamigos and The Daily Dweebs. These films play unmodified in the built-in player. Credit goes to (CC) Blender Foundation | [studio.blender.org](https://studio.blender.org/). See the channel's attribution listings and [Sprite Fright license](https://studio.blender.org/projects/sprite-fright/pages/about/).

## Checks

Run `npm test`, `npm run lint`, `npm run build`, and `npm audit`.

Run `node tests/direct-playback.mjs` with Chrome and Playwright's Firefox and WebKit installed to test the six live streams locally. Set `PLAYBACK_URL` to test a deployment. This check uses real network requests and emulates mobile touch input.

### 4K playback

For multiple local library files, add a `qualityVariants` array to a media entry with `label` and `url` for each alternate HTTPS file of the same format. The main URL remains first. See the Big Buck Bunny entry in `public/media-library.json`. Choose **Servers** to switch files or **Player settings → Video quality** for multiresolution hls.js streams. See the [4K checks](docs/streaming-review.md#4k-follow-up).
