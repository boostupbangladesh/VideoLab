import { initLanguage, languageStore } from "@videolab/i18n";

/** Mirror the renderer's choice to the Electron native menu. No-op in the browser. */
export function pushLanguageToDesktop(): void {
  const bridge = typeof window !== "undefined" ? window.videolab?.language : undefined;
  if (!bridge) return;
  void bridge.set({
    preference: languageStore.getPreference(),
    locale: languageStore.getLocale(),
  }).catch(() => {
    // The renderer choice still applies; the native menu sync is best-effort.
  });
}

export function initWebI18n(): void {
  initLanguage({
    forcedLocale: import.meta.env.VITE_VIDEOLAB_E2E === "1" ? "en" : undefined,
  });
  if (import.meta.env.VITE_VIDEOLAB_E2E === "1") {
    (window as unknown as { __videolabI18n?: typeof languageStore }).__videolabI18n = languageStore;
  }
  pushLanguageToDesktop();
  languageStore.subscribe(pushLanguageToDesktop);
}
