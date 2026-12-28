"use client";

import { useEffect } from "react";

export function clearPrivateServiceWorkerCache(): void {
  if (typeof navigator === "undefined" || !("serviceWorker" in navigator)) return;
  try {
    navigator.serviceWorker.controller?.postMessage({ type: "CLEAR_PRIVATE_CACHES" });
    void navigator.serviceWorker.ready
      .then((reg) => reg.active?.postMessage({ type: "CLEAR_PRIVATE_CACHES" }))
      .catch(() => undefined);
  } catch {
    // ignore
  }
}

export function ServiceWorkerRegistrar() {
  useEffect(() => {
    if (typeof window === "undefined" || !("serviceWorker" in navigator)) return;

    void navigator.serviceWorker
      .register("/sw.js", { scope: "/", updateViaCache: "none" })
      .catch(() => {
        // SW registration can fail on non-HTTPS origins other than localhost
      });
  }, []);

  return null;
}
