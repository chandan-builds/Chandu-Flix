# Chandu-Flix

A React/Vite cinema with a paginated TMDB discovery catalog, native HLS/MP4 playback, and optional embedded players.

## Features

- Movies, series, keyword search, genre filters, pagination, seasons and episodes.
- Play/pause, ten-second jumps, timeline, volume/mute, 0.5x–2x speed, fullscreen and browser-supported picture-in-picture.
- Controls fade during playback in the page and fullscreen; pointer, touch or keyboard activity reveals them.
- Buffering status and retries for failed native playback.
- Available audio/subtitle choices, local SRT/VTT subtitle loading, an in-player episode menu, next episode and locally saved progress.
- Responsive layouts and keyboard controls for touch, desktop and large screens.
- FrameGuard pop-up protection for embedded players on phones, computers and TVs.

## FrameGuard

Visitors choose **Block pop-ups** or **No thanks** on the first visit. Change that choice under **Profile menu → Pop-up protection**. If local storage is unavailable, the setting lasts for the current page. The default iframe sandbox blocks pop-ups before they open.

For **Ember auto-close**, leave protection on and connect a [helper](frameguard/README.md#ember-auto-close). On PC, approve the site in the desktop extension. On Android Firefox or iPhone Safari, install the Ember userscript through a compatible manager. Reload and choose Ember. The Play screen indicates which mode is available. Auto-close keeps the same iframe and selected server when a pop-up closes. Playback still depends on Ember and its sources.

Open **FrameGuard** in the footer or visit [the demo](http://localhost:5173/frameguard/) during local development. The [integration guide](frameguard/README.md) covers plain HTML and React. The build puts the web kit, extension ZIP and phone helper in `dist/frameguard/`.

Run `npx playwright-core install chromium firefox webkit` once, then `npm run test:frameguard`. The tests use local fixtures, including a silent video and cross-origin player. The desktop test loads the extension. Phone tests inject the packaged script at document start to simulate a userscript manager.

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

The native player tries the local media manifest and remote streams. Alternate embedded servers appear below playback. Only Ember can open pop-ups after the viewer chooses Play on Ember, with a connected helper or with protection disabled. Other external players always block pop-ups. All players remain sandboxed. With protection on, Ember warnings offer a manual retry or server change. With protection off, the original automatic fallback applies. Third-party content may include ads or its own branding.

To override the default resolver with a source service you have access to, set `STREAM_PROVIDER_URL` on the Vite or Vercel server to its API base. The adapter appends `/movie/<tmdb-id>` or `/tv/<tmdb-id>/<season>/<episode>` and includes an IMDb ID when available. Set `STREAM_PROVIDER_TOKEN` if the service accepts bearer authentication. The service must return resolved HTTPS URLs as `{ "sources": [...] }`; unresolved entries are omitted. Supported source types are `hls`, `mp4`, `webm`, and `embed`. Entries can include `name`, `quality`, `qualityVariants` (objects with `label` and `url`), and `subtitles` (objects with `label`, `language` or `lang`, and `url`).

Set `STREAM_EMBED_ORIGINS` to a comma-separated list of trusted HTTPS iframe origins. Embedded players must allow framing and work in a sandbox. Direct media and subtitle hosts must permit requests from the frontend origin. The source service must provide fresh signed URLs where required. Keep provider credentials out of `VITE_` variables.

`public/media-library.json` can also hold public HTTPS video URLs for TMDB detail routes, keyed by `movie:<id>` or `tv:<id>:<season>:<episode>`.

## Checks

Run `npm test`, `npm run lint`, `npm run build`, and `npm audit`.

### 4K playback

For multiple local library files, add a `qualityVariants` array to a media entry with `label` and `url` for each alternate HTTPS file of the same format. The main URL remains first. See the Big Buck Bunny entry in `public/media-library.json`. Choose **Servers** to switch files or **Player settings → Video quality** for multiresolution hls.js streams. See the [4K checks](docs/streaming-review.md#4k-follow-up).
