import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";
import oldTvCss from "./old-tv-css.js";
import frameguardDownloads from "./frameguard-build.mjs";
import { sourceRequest } from "./server/sources.js";
const sourcesPlugin = {
  name: "local-sources-api",
  configureServer(server) {
    server.middlewares.use("/api/sources", sourceRequest);
  },
};
export default defineConfig({
  plugins: [react(), sourcesPlugin, frameguardDownloads],
  // Android 9 TVs ship Chromium 66. src/polyfills.js adds its missing built-ins.
  build: { target: ["chrome66", "edge111", "firefox114", "safari16.4"] },
  css: { postcss: { plugins: [oldTvCss()] } },
  server: {
    proxy: {
      "/tmdb": {
        target: "https://api.tmdb.org/3",
        changeOrigin: true,
        rewrite: (path) => path.replace(/^\/tmdb/, ""),
        secure: true,
      },
    },
  },
});
