import { render } from "@solidjs/web";
import App from "./App";
import { setTransportMode } from "./transport";
import { useSettingsStore } from "./store/settingsStore";
import { initLanguage } from "./i18n";
import { APP_VERSION } from "./version";
import { useAccountsStore } from "./store/accountsStore";
import { parseRoute } from "./utils/route";
import { adoptLocalServer } from "./transport/localServer";
import { startExtensions } from "./extensions/store";

console.info(`Vasyapp ${APP_VERSION}`);

// Web build: no Tauri runtime means the engine must be a remote vasya-server.
// Desktop: honor the persisted opt-in (the Rust side reads its own marker
// file at startup and leaves the embedded engine cold in remote mode).
if (!("__TAURI_INTERNALS__" in window)) {
  setTransportMode("remote");
  // The address names the account to open (MainLayout opens its chat and topic).
  const { accountId } = parseRoute(location.pathname);
  const accounts = useAccountsStore.getState();
  if (accountId && accountId !== accounts.activeAccountId && accounts.accounts.some((a) => a.id === accountId)) {
    accounts.setActiveAccount(accountId);
  }
} else if (useSettingsStore.getState().transportMode === "remote") {
  setTransportMode("remote");
}

// Optional extensions of the owner's instance (/extensions/index.json); none is the usual case.
void startExtensions();

// On the local install the page's own server hands over the API token: no sign-in form.
const localServer = "__TAURI_INTERNALS__" in window ? Promise.resolve() : adoptLocalServer();

Promise.allSettled([initLanguage(), localServer]).finally(() => {
  render(() => <App />, document.getElementById("root") as HTMLElement);
});
