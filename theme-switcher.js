
(() => {
  "use strict";

  const root = document.documentElement;
  const button = document.getElementById("theme-toggle");
  const label = document.getElementById("theme-label");

  if (!button || !label) return;

  const themes = ["deep-abyss", "soft-lavender"];

  const labels = {
    "deep-abyss": "Deep Abyss",
    "soft-lavender": "Soft Lavender"
  };

  function applyTheme(theme) {
    if (!themes.includes(theme)) {
      theme = "deep-abyss";
    }

    root.dataset.theme = theme;
    label.textContent = labels[theme];

    button.setAttribute(
      "aria-label",
      `Текущая тема: ${labels[theme]}. Переключить тему`
    );

    try {
      localStorage.setItem("aquarium-theme", theme);
    } catch (error) {
      // Сайт продолжает работать, если хранилище недоступно.
    }
  }

  function getSavedTheme() {
    try {
      const saved = localStorage.getItem("aquarium-theme");

      if (themes.includes(saved)) {
        return saved;
      }
    } catch (error) {
      // Используем стандартную тему.
    }

    return "deep-abyss";
  }

  button.addEventListener("click", () => {
    const current = root.dataset.theme;
    const next = current === "deep-abyss"
      ? "soft-lavender"
      : "deep-abyss";

    applyTheme(next);
  });

  applyTheme(getSavedTheme());
})();
