import "./polyfills.js";
import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import { BrowserRouter } from "react-router-dom";
import "./index.css";
import App from "./App.jsx";
import { moveFocus } from "./tvRemote.js";
import { IS_TV } from "./device.js";
import { installFrameGuard } from "../frameguard/frameguard.js";
import "../frameguard/frameguard.css";

const uninstall = installFrameGuard({
  siteName: "ChanduFlix",
  description: "Block pop-ups from embedded players. With a connected FrameGuard helper, Ember can briefly open a tab before it closes automatically.",
  hint: "You can change this for ChanduFlix in the profile menu.",
});
if (import.meta.hot) import.meta.hot.dispose(uninstall);
if (IS_TV) {
  // The first visit has no previously focused control for the dialog to restore.
  document.querySelector(".frameguard-prompt")?.addEventListener("close", () => {
    if (document.activeElement === document.body) moveFocus("ArrowDown");
  });
}

createRoot(document.getElementById("root")).render(
  <StrictMode>
    <BrowserRouter>
      <App />
    </BrowserRouter>
  </StrictMode>,
);
