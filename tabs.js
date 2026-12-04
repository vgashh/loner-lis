
(() => {
  "use strict";

  const tabs = [...document.querySelectorAll(".tab")];
  const panels = [...document.querySelectorAll(".tab-panel")];

  if (!tabs.length || !panels.length) return;

  function activateTab(name, focus = false) {
    tabs.forEach(tab => {
      const active = tab.dataset.tab === name;

      tab.classList.toggle("active", active);
      tab.setAttribute("aria-selected", String(active));
      tab.tabIndex = active ? 0 : -1;

      if (active && focus) {
        tab.focus();
      }
    });

    panels.forEach(panel => {
      const active = panel.dataset.panel === name;

      panel.hidden = !active;
      panel.classList.toggle("active", active);
    });
  }

  tabs.forEach((tab, index) => {
    tab.addEventListener("click", () => {
      activateTab(tab.dataset.tab);
    });

    tab.addEventListener("keydown", event => {
      let nextIndex = index;

      if (event.key === "ArrowRight") {
        nextIndex = (index + 1) % tabs.length;
      } else if (event.key === "ArrowLeft") {
        nextIndex = (index - 1 + tabs.length) % tabs.length;
      } else if (event.key === "Home") {
        nextIndex = 0;
      } else if (event.key === "End") {
        nextIndex = tabs.length - 1;
      } else {
        return;
      }

      event.preventDefault();

      activateTab(tabs[nextIndex].dataset.tab, true);
    });
  });

  activateTab("about");
})();
