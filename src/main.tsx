import React from "react";
import ReactDOM from "react-dom/client";
import App from "./App";
import { setTransportMode } from "./transport";
import { useSettingsStore } from "./store/settingsStore";
import { initLanguage } from "./i18n";
import { APP_VERSION } from "./version";

console.info(`Vasyapp ${APP_VERSION}`);

// Web build: no Tauri runtime means the engine must be a remote vasya-server.
// Desktop: honor the persisted opt-in (the Rust side reads its own marker
// file at startup and leaves the embedded engine cold in remote mode).
if (!("__TAURI_INTERNALS__" in window)) {
  setTransportMode("remote");
} else if (useSettingsStore.getState().transportMode === "remote") {
  setTransportMode("remote");
}

initLanguage().finally(() => {
  ReactDOM.createRoot(document.getElementById("root") as HTMLElement).render(
    <React.StrictMode>
      <App />
    </React.StrictMode>,
  );
});
