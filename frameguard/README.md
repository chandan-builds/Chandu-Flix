# FrameGuard

FrameGuard lets visitors decide whether embedded content may open tabs or windows. The web kit uses the browser's iframe sandbox on phones, tablets and computers. No extension, build step, account or server API is required.

## Plain HTML

Serve `frameguard.js` and `frameguard.css` alongside the page over HTTP or HTTPS. Put the stylesheet in the head. Put each managed iframe in its own template in the body. Preserve your original iframe attributes.

```html
<!doctype html>
<html lang="en">
<head>
  <title>My Cinema</title>
  <meta name="viewport" content="width=device-width, initial-scale=1">
  <link rel="stylesheet" href="./frameguard.css">
</head>
<body>
  <template data-frameguard>
    <iframe title="Video" src="https://player.example/" allow="fullscreen"></iframe>
  </template>
  <button type="button" data-frameguard-toggle>Block pop-ups</button>
  <script type="module">
    import { installFrameGuard } from "./frameguard.js"
    installFrameGuard({ siteName: "My Cinema" })
  </script>
</body>
</html>
```

Call `installFrameGuard` once after the template markup is available. It returns a cleanup function. A template prevents the original iframe from loading before the visitor chooses. Each marked template should contain one iframe. Ordinary page links and other embeds are left alone. The optional settings button changes the choice and reloads affected embeds. It can interrupt playback.

The prompt is site UI. The optional `siteName`, `description` and `hint` strings customize its text. Set the CSS variable `--frameguard-accent` to a color that contrasts with white.

## React and dynamic frames

Import the stylesheet, call `installFrameGuard()` once at app startup and render new frames using the current choice. Keep the prompt outside the render function. For example, in a client-side React app, pass the original sandbox string as `policy`.

```jsx
import { useSyncExternalStore } from "react"
import { subscribe, getProtection, sandboxFor, setProtection } from "./frameguard.js"

function Player({ url, policy }) {
  const enabled = useSyncExternalStore(subscribe, getProtection)
  if (enabled === null) return null
  const sandbox = sandboxFor(policy, enabled)
  return <>
    <button aria-pressed={enabled} onClick={() => setProtection(!enabled)}>
      Pop-up protection {enabled ? "on" : "off"}
    </button>
    <iframe key={JSON.stringify([url, sandbox])} title="Player" src={url} sandbox={sandbox} />
  </>
}
```

In other frameworks, use `getProtection()` and `subscribe(callback)`. The callback runs when the choice changes. Call the returned unsubscribe function on teardown. Create a fresh iframe with the new sandbox **before** inserting it. An already loaded document keeps its old permissions.

## Scope and privacy

- **Block pop-ups** removes `allow-popups` and `allow-popups-to-escape-sandbox` from the original sandbox. If the iframe had no sandbox, FrameGuard uses `allow-scripts`. This default can restrict storage, forms and other features. Check compatibility with your provider. An existing empty sandbox stays empty.
- **No thanks** preserves the original iframe policy. It cannot override restrictions already imposed by your site or the browser. Escape dismisses the prompt for this page only.
- The site stores just `on` or `off` in local storage under `frameguard.popups.v1`, scoped to the current origin. Tabs on that origin share changes. When storage is blocked the decision lasts for the current page. The kit sends no telemetry.
- Use a separate origin for untrusted content. Never give an untrusted same-origin iframe both `allow-scripts` and `allow-same-origin`. It could remove its sandbox. See the [MDN iframe guide](https://developer.mozilla.org/en-US/docs/Web/HTML/Reference/Elements/iframe#sandbox).
- Blocking includes deliberate new-tab links inside the frame, including sign-in or payment links. Manage only the frames you intend to restrict. FrameGuard cannot identify ads, remove in-page overlays, count blocked attempts inside another origin, or close an existing tab from website JavaScript.

## Ember auto-close

The website alone cannot obtain a reference to windows opened by another origin. ChanduFlix also supports two optional helpers. Choose **Block pop-ups** on the website, install one helper, reload the site and select **Ember**. The player screen says whether it can close pop-ups or must block them before they open.

- **PC** — Install the desktop extension below and enable it for ChanduFlix. The extension closes browser-reported iframe pop-ups on approved sites. It respects Ember's opt-out in the integrated player. Disable it in the toolbar to revoke approval for the entire site.
- **Android** — Use [Firefox with Tampermonkey](https://addons.mozilla.org/en-US/firefox/addon/tampermonkey/). Open the phone helper from the FrameGuard page and install it.
- **iPhone and iPad** — Enable [Userscripts in Safari](https://github.com/quoid/userscripts#installation). Open the phone helper in Safari or save `ember.user.js` to the Userscripts directory. Allow the extension on ChanduFlix and the Ember player domain.

The phone helper runs at document start on ChanduFlix and its direct `https://embed.thugtv.cc` player. It only changes the named, opted-in player. It opens a new script window, returns the real handle and closes it in a microtask. It leaves same-window navigation alone. Targeted links, forms and requests using `noopener` or `noreferrer` may lack a closable handle, so the helper keeps those blocked. Pop-ups from nested or redirected frames and scripts that replace the handler may escape. If the helper cannot connect inside the frame, the site returns to sandbox blocking.

The companions recognize `https://chandu-flix.vercel.app` and local development on port 5173 at `localhost` and `127.0.0.1`. For a custom deployment, update the host matches in the extension manifest and userscript, the origin checks in `companion.js`, `site.js` and `ember.user.js`, then rebuild. The generic web kit always uses sandbox prevention.

## Optional desktop extension

For other sites, extract the separate extension ZIP and load its folder through Developer mode in `chrome://extensions` or `edge://extensions` using **Load unpacked**. Open a website, open FrameGuard in the extensions menu and choose **Enable for this site**. Use **Turn off for this site** to revoke access for that origin. The website's permission never grants extension access.

The extension needs `webNavigation` to receive browser notifications of new navigation targets and `storage` to save approved origins and activation times locally. Navigation access is browser-wide. The extension checks the source frame and exact top-level origin, including scheme and port. It requests removal only of the new target tab. It ignores top-level links, missing frames, and unapproved origins. A top-level content script signals readiness on ChanduFlix and the local development hosts only. No page message can trigger tab removal. There are no remote services or browsing history logs.

The browser may open a tab and make network requests before closing it. The extension can miss a pop-up if the browser does not report its source or the source frame disappears immediately. The website kit prevents pop-ups before they open and is the recommended option for phone users.
