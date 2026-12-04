
(() => {
  "use strict";

  const cursor = document.querySelector(".custom-cursor");
  const glow = document.querySelector(".cursor-glow");

  if (!cursor || !glow) return;

  const finePointer = window.matchMedia(
    "(hover: hover) and (pointer: fine)"
  );

  if (!finePointer.matches) return;

  let x = -100;
  let y = -100;
  let targetX = -100;
  let targetY = -100;

  let lastBubble = 0;
  let lastX = -100;
  let lastY = -100;

  function move(event) {
    targetX = event.clientX;
    targetY = event.clientY;

    cursor.style.opacity = "1";
    glow.style.opacity = "1";

    const now = performance.now();

    const distance = Math.hypot(
      targetX - lastX,
      targetY - lastY
    );

    if (distance > 12 && now - lastBubble > 45) {
      spawnTrailBubble(targetX, targetY);
      lastBubble = now;

      lastX = targetX;
      lastY = targetY;
    }
  }

  function spawnTrailBubble(px, py) {
    const bubble = document.createElement("span");

    bubble.style.cssText = `
      position: fixed;
      z-index: 19;
      left: ${px}px;
      top: ${py}px;
      width: ${Math.random() * 4 + 2}px;
      height: ${Math.random() * 4 + 2}px;
      border: 1px solid var(--accent-light);
      border-radius: 50%;
      pointer-events: none;
      opacity: 0.65;
      box-shadow: 0 0 8px var(--glow);
      transition: transform 0.65s ease, opacity 0.65s ease;
    `;

    document.body.appendChild(bubble);

    requestAnimationFrame(() => {
      bubble.style.transform =
        `translate(${Math.random() * 20 - 10}px, -25px)`;
      bubble.style.opacity = "0";
    });

    setTimeout(() => bubble.remove(), 750);
  }

  function animate() {
    x += (targetX - x) * 0.35;
    y += (targetY - y) * 0.35;

    cursor.style.transform = `translate(${x}px, ${y}px)`;
    glow.style.transform = `translate(${x}px, ${y}px)`;

    requestAnimationFrame(animate);
  }

  document.addEventListener("pointermove", move);

  document.addEventListener("pointerover", event => {
    if (event.target.closest("a, button")) {
      cursor.classList.add("is-hovering");
    }
  });

  document.addEventListener("pointerout", event => {
    if (event.target.closest("a, button")) {
      cursor.classList.remove("is-hovering");
    }
  });

  document.addEventListener("pointerleave", () => {
    cursor.style.opacity = "0";
    glow.style.opacity = "0";
  });

  animate();
})();
