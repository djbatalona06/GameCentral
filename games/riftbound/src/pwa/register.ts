// Offline support and "Add to Home Screen". The service worker caches the game the first time
// it loads, so it starts without a connection afterwards. Only registered in production builds.

export function registerServiceWorker() {
  if (!("serviceWorker" in navigator) || import.meta.env.DEV) return;
  addEventListener("load", () => {
    navigator.serviceWorker.register("./sw.js", { scope: "./" }).catch(() => undefined);
  });
}
