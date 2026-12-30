import { readFileSync } from "node:fs";
import { zipSync } from "fflate";

// Include only the public, self-contained files. Never package the host app.
const read = file => readFileSync(new URL("./frameguard/" + file, import.meta.url));
const archive = (prefix, names) => zipSync(Object.fromEntries(
  names.map(name => [name, read(prefix + name)]),
));
const downloads = {
  "frameguard-web.zip": () => archive("", ["frameguard.js", "frameguard.css", "README.md"]),
  "frameguard-extension.zip": () => archive("extension/", [
    "manifest.json", "worker.js", "site.js", "panel.html", "panel.js", "companion.js",
  ]),
};

export default {
  name: "frameguard-downloads",
  configureServer(server) {
    // Userscript managers need the original metadata block without Vite transforms.
    server.middlewares.use("/frameguard/ember.user.js", (_request, response) => {
      response.setHeader("Content-Type", "text/javascript; charset=utf-8");
      response.end(read("ember.user.js"));
    });
    for (const [file, build] of Object.entries(downloads)) {
      server.middlewares.use("/frameguard/" + file, (_request, response) => {
        response.setHeader("Content-Type", "application/zip");
        response.end(build());
      });
    }
  },
  generateBundle() {
    for (const name of ["index.html", "frameguard.js", "frameguard.css", "ember.user.js", "README.md", ...Object.keys(downloads)]) {
      const source = downloads[name] ? downloads[name]() : read(name);
      this.emitFile({ type: "asset", fileName: "frameguard/" + name, source });
    }
  },
};
