(() => {
  "use strict";

  const DEFAULT_SETTINGS = {
    highlightOwnGrade: true,
    showStatistics: true,
  };
  const extensionApi = globalThis.browser ?? globalThis.chrome;

  async function initialize() {
    const settings = await extensionApi.storage.local.get(DEFAULT_SETTINGS);

    for (const key of Object.keys(DEFAULT_SETTINGS)) {
      const input = document.getElementById(key);
      input.checked = settings[key];
      input.addEventListener("change", () => {
        extensionApi.storage.local.set({ [key]: input.checked });
      });
    }
  }

  initialize();
})();
