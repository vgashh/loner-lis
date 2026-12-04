(() => {
  "use strict";

  const canvas = document.getElementById("aquarium");

  if (!canvas) {
    console.error("Aquarium canvas not found!");
    return;
  }

  const ctx = canvas.getContext("2d");

  if (!ctx) return;

  const reducedMotion = window.matchMedia(
    "(prefers-reduced-motion: reduce)"
  ).matches;

  const TAU = Math.PI * 2;
  const HALF_PI = Math.PI / 2;

  // =========================================================
  // 1. СОСТОЯНИЕ МЫШИ / УДОЧКИ
  // =========================================================

  const mouse = {
    x: -1000,
    y: -1000,
    lastX: -1000,
    lastY: -1000,
    isMoving: false,
    lastMoveTime: 0,
    isInside: false
  };

  let isLuring = false;

  // =========================================================
  // 2. ОСНОВНЫЕ ПЕРЕМЕННЫЕ
  // =========================================================

  let width = 0;
  let height = 0;
  let dpr = 1;

  let lastTime = 0;
  let elapsed = 0;
  let nextFishId = 0;

  const bubbles = [];
  const particles = [];
  const fish = [];
  const plants = [];

  const stats = {
    bubbles: 0,
    eaten: 0
  };

  const random = (min, max) =>
    min + Math.random() * (max - min);

  const clamp = (value, min, max) =>
    Math.max(min, Math.min(max, value));

  function distance(a, b) {
    return Math.hypot(a.x - b.x, a.y - b.y);
  }

  // =========================================================
  // 3. ИЗМЕНЕНИЕ РАЗМЕРА CANVAS
  // =========================================================

  function resize() {
    width = window.innerWidth;
    height = window.innerHeight;

    dpr = Math.min(window.devicePixelRatio || 1, 2);

    canvas.width = Math.round(width * dpr);
    canvas.height = Math.round(height * dpr);

    canvas.style.width = width + "px";
    canvas.style.height = height + "px";

    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);

    createPlants();

    for (const f of fish) {
      f.x = clamp(
        f.x,
        f.radius + 5,
        width - f.radius - 5
      );

      f.y = clamp(
        f.y,
        f.radius + 5,
        height * 0.85
      );
    }
  }

  // =========================================================
  // 4. ВОДОРОСЛИ
  // =========================================================

  function createPlants() {
    plants.length = 0;

    const count = Math.max(
      12,
      Math.floor(width / 30)
    );

    for (let i = 0; i < count; i++) {
      plants.push({
        x: (i / (count - 1)) * width,
        height: random(height * 0.07, height * 0.23),
        width: random(5, 15),
        phase: random(0, TAU),
        speed: random(0.4, 1.1),
        color: Math.random() < 0.5 ? 0 : 1
      });
    }
  }

  // =========================================================
  // 5. ПУЗЫРЬКИ
  // =========================================================

  function spawnBubble(x, y, small = false) {
    bubbles.push({
      x: x ?? random(0, width),
      y: y ?? height + random(5, 40),

      radius: small
        ? random(1, 3)
        : random(2, 7),

      speed: random(25, 75),
      drift: random(8, 24),
      phase: random(0, TAU),
      alpha: random(0.2, 0.65),
      life: 0,
      maxLife: random(8, 16)
    });
  }

  // =========================================================
  // 6. СОЗДАНИЕ РЫБОК
  // =========================================================

  function spawnFish(big = false) {
    const direction = Math.random() < 0.5 ? -1 : 1;

    const baseSpeed = big
      ? random(32, 60)
      : random(45, 100);

    const f = {
      id: nextFishId++,

      big,

      x: random(0, width),
      y: random(height * 0.13, height * 0.78),

      vx: direction * baseSpeed,
      vy: random(-15, 15),

      speed: baseSpeed,
      baseSpeed,

      maxSpeed: big
        ? random(80, 120)
        : random(120, 185),

      fleeSpeed: baseSpeed * 2.8,

      minSpeed: big ? 24 : 30,

      radius: big
        ? random(20, 32)
        : random(7, 12),

      angle: direction > 0 ? 0 : Math.PI,
      targetAngle: direction > 0 ? 0 : Math.PI,

      phase: random(0, TAU),

      turn: random(0.6, 1.6),

      wander: random(-1, 1),
      nextWander: random(1, 4),

      dash: 0,

      isFleeing: false,
      fleeTimer: 0,

      hunting: false,
      target: null,

      eaten: false,
      respawnAt: 0,

      color: Math.random() < 0.5 ? 0 : 1
    };

    fish.push(f);

    return f;
  }

  function initialPopulation() {
    const smallCount = Math.max(
      9,
      Math.min(20, Math.floor(width / 75))
    );

    const bigCount = Math.max(
      2,
      Math.min(4, Math.floor(width / 350))
    );

    for (let i = 0; i < smallCount; i++) {
      spawnFish(false);
    }

    for (let i = 0; i < bigCount; i++) {
      spawnFish(true);
    }
  }

  // =========================================================
  // 7. МАТЕМАТИКА ПОВОРОТА
  // =========================================================

  function angleDifference(target, current) {
    return (
      (target - current + Math.PI * 3) % TAU
    ) - Math.PI;
  }

  function rotateTowards(current, target, maxStep) {
    const diff = angleDifference(target, current);

    return current + clamp(
      diff,
      -maxStep,
      maxStep
    );
  }

  function normalizeAngle(angle) {
    return ((angle % TAU) + TAU) % TAU;
  }

  // =========================================================
  // 8. ОБРАБОТКА ПОЕДАНИЯ РЫБКИ
  // =========================================================

  function eatFish(predator, prey, now) {
    if (
      !prey ||
      prey.eaten ||
      !predator.hunting
    ) {
      return;
    }

    prey.eaten = true;
    prey.respawnAt = now + 2400;

    predator.hunting = false;
    predator.target = null;
    predator.dash = 0.2;

    stats.eaten++;

    spawnBurst(
      prey.x,
      prey.y,
      14,
      true
    );

    if (window.AquariumAudio) {
      try {
        window.AquariumAudio.playEat();
      } catch (error) {
        console.warn("Fish eating sound error:", error);
      }
    }

    updateStats();
  }

  // =========================================================
  // 9. ВОССТАНОВЛЕНИЕ РЫБКИ ПОСЛЕ ПОЕДАНИЯ
  // =========================================================

  function respawnFish(f, now) {
    if (!f.eaten || now < f.respawnAt) {
      return;
    }

    f.eaten = false;

    f.x = random(0, width);
    f.y = random(height * 0.15, height * 0.75);

    f.vx = Math.cos(f.angle) * f.baseSpeed;
    f.vy = Math.sin(f.angle) * f.baseSpeed;

    f.hunting = false;
    f.target = null;

    f.isFleeing = false;
    f.fleeTimer = 0;

    f.dash = 0;
  }

  // =========================================================
  // 10. ЧАСТИЦЫ И ВСПЫШКИ
  // =========================================================

  function spawnBurst(x, y, count, bubblesToo = false) {
    for (let i = 0; i < count; i++) {
      const angle = random(0, TAU);
      const speed = random(25, 130);

      particles.push({
        x,
        y,

        vx: Math.cos(angle) * speed,
        vy: Math.sin(angle) * speed,

        radius: random(1, 3),

        life: random(0.3, 0.8),
        maxLife: 0.8,

        alpha: random(0.4, 0.9),
        bubble: bubblesToo
      });
    }
  }

  // =========================================================
  // 11. СТАТИСТИКА
  // =========================================================

  function updateStats() {
    const bubbleCounter =
      document.getElementById("bubble-count");

    const fishCounter =
      document.getElementById("fish-count");

    if (bubbleCounter) {
      bubbleCounter.textContent = stats.bubbles;
    }

    if (fishCounter) {
      fishCounter.textContent = stats.eaten;
    }
  }

  // =========================================================
  // 12. ГЛАВНАЯ ЛОГИКА РЫБКИ
  // =========================================================

  function updateFish(f, dt, now, luring) {
    if (f.eaten) {
      respawnFish(f, now);
      return;
    }

    f.phase += dt * (
      f.dash > 0 || f.isFleeing ? 14 : 6
    );

    // -------------------------------------------------------
    // РАССТОЯНИЕ ДО КУРСОРА
    // -------------------------------------------------------

    const dx = mouse.x - f.x;
    const dy = mouse.y - f.y;

    const d = Math.hypot(dx, dy);

    // -------------------------------------------------------
    // ОПРЕДЕЛЕНИЕ РЕЖИМОВ
    // -------------------------------------------------------

    const shouldFlee =
      mouse.isInside &&
      !luring &&
      d < 180;

    const shouldLure =
      luring &&
      d < 650;

    let targetX = 0;
    let targetY = 0;

    let targetSpeed = f.baseSpeed;

    let overrideWander = false;

    // =======================================================
    // СЦЕНАРИЙ А. ИСПУГ И УБЕГАНИЕ
    // ПРИОРИТЕТ №1
    // =======================================================

    if (shouldFlee) {
      overrideWander = true;

      f.isFleeing = true;
      f.fleeTimer = 0.8;

      // Вектор ОТ курсора к рыбке.
      let fleeX = f.x - mouse.x;
      let fleeY = f.y - mouse.y;

      let fleeDistance = Math.hypot(
        fleeX,
        fleeY
      );

      if (fleeDistance < 0.001) {
        const escapeAngle = random(0, TAU);

        fleeX = Math.cos(escapeAngle);
        fleeY = Math.sin(escapeAngle);

        fleeDistance = 1;
      }

      fleeX /= fleeDistance;
      fleeY /= fleeDistance;

      // Мощный импульс убегания.
      const fearForce = 7.5;

      targetX = fleeX * fearForce;
      targetY = fleeY * fearForce;

      // Скорость убегания в 2.8 раза выше базовой.
      targetSpeed = f.fleeSpeed;

      // Прерываем охоту.
      f.hunting = false;
      f.target = null;

      // Ускоряем анимацию хвоста.
      f.dash = Math.max(
        f.dash,
        0.7
      );
    }

    // =======================================================
    // СЦЕНАРИЙ Б. ЛЮБОПЫТСТВО И ПРИМАНКА
    // =======================================================

    else if (shouldLure) {
      overrideWander = true;

      f.isFleeing = false;
      f.fleeTimer = 0;

      // Прекращаем охоту.
      f.hunting = false;
      f.target = null;

      if (d > 55) {
        // ---------------------------------------------------
        // ПЛАВНОЕ ПРИБЛИЖЕНИЕ К КУРСОРУ
        // ---------------------------------------------------

        const lureX = dx / Math.max(d, 0.001);
        const lureY = dy / Math.max(d, 0.001);

        const attractionStrength = clamp(
          (650 - d) / 650,
          0.2,
          1
        );

        const attractionForce =
          2.8 * attractionStrength;

        targetX += lureX * attractionForce;
        targetY += lureY * attractionForce;

        // Рыбка постепенно ускоряется к приманке.
        targetSpeed = f.baseSpeed * 1.2;

      } else {
        // ---------------------------------------------------
        // ТАНГЕНЦИАЛЬНОЕ ДВИЖЕНИЕ ВОКРУГ ПОПЛАВКА
        // ---------------------------------------------------

        const safeDistance = Math.max(d, 0.001);

        const orbitDirection =
          f.id % 2 === 0 ? 1 : -1;

        const orbitX = -dy / safeDistance;
        const orbitY = dx / safeDistance;

        const orbitForce = 2.0;

        targetX +=
          orbitX * orbitForce * orbitDirection;

        targetY +=
          orbitY * orbitForce * orbitDirection;

        // Удерживаем небольшую орбиту вокруг курсора.
        const radialError = d - 45;

        const radialForce = clamp(
          radialError * 0.045,
          -1.2,
          1.2
        );

        targetX -=
          (dx / safeDistance) * radialForce;

        targetY -=
          (dy / safeDistance) * radialForce;

        targetSpeed = f.baseSpeed * 0.95;
      }
    }

    // =======================================================
    // СЦЕНАРИЙ В. ОБЫЧНОЕ ПЛАВАНИЕ
    // =======================================================

    else {
      if (f.isFleeing) {
        f.fleeTimer -= dt;

        if (f.fleeTimer <= 0) {
          f.isFleeing = false;
          f.fleeTimer = 0;
        }
      }

      // Случайное блуждание.
      if (!f.isFleeing) {
        f.nextWander -= dt;

        if (f.nextWander <= 0) {
          f.wander = random(-1, 1);

          f.nextWander = random(0.8, 3.2);

          if (Math.random() < 0.22) {
            f.dash = random(0.2, 0.6);
          }
        }

        targetX += f.wander * 0.45;

        targetY += Math.sin(
          f.phase * 0.35
        ) * 0.3;
      }

      // Охота больших рыбок.
      if (f.big && !f.hunting) {
        let closest = null;
        let closestDistance = Infinity;

        for (const other of fish) {
          if (other.big || other.eaten) continue;

          const preyDistance = distance(f, other);

          if (
            preyDistance < closestDistance &&
            preyDistance < 140
          ) {
            closest = other;
            closestDistance = preyDistance;
          }
        }

        if (closest && Math.random() < 0.012) {
          f.hunting = true;
          f.target = closest;
          f.dash = 0.8;
        }
      }

      // Продолжение охоты.
      if (
        f.big &&
        f.hunting &&
        f.target &&
        !f.target.eaten
      ) {
        const huntDX = f.target.x - f.x;
        const huntDY = f.target.y - f.y;

        const huntDistance = Math.hypot(
          huntDX,
          huntDY
        );

        const huntAngle = Math.atan2(
          huntDY,
          huntDX
        );

        targetX += Math.cos(huntAngle) * 1.8;
        targetY += Math.sin(huntAngle) * 1.8;

        if (
          huntDistance <
          f.radius + f.target.radius
        ) {
          eatFish(f, f.target, now);
        }
      } else {
        f.hunting = false;
        f.target = null;
      }

      targetSpeed = f.baseSpeed;
    }

    // =======================================================
    // 13. ФИЗИКА ДВИЖЕНИЯ
    // =======================================================

    f.dash = Math.max(
      0,
      f.dash - dt
    );

    // При испуге ускорение значительно сильнее.
    const acceleration = shouldFlee
      ? 8.0
      : shouldLure
        ? 2.5
        : 1.5;

    // Ускорение по обеим осям.
    f.vx += targetX * acceleration * 40 * dt;
    f.vy += targetY * acceleration * 40 * dt;

    // Сопротивление воды.
    const damping = Math.pow(
      shouldFlee ? 0.997 : 0.985,
      dt * 60
    );

    f.vx *= damping;
    f.vy *= damping;

    let currentSpeed = Math.hypot(
      f.vx,
      f.vy
    );

    // -------------------------------------------------------
    // УПРАВЛЕНИЕ СКОРОСТЬЮ
    // -------------------------------------------------------

    const maxAllowedSpeed = shouldFlee
      ? f.fleeSpeed
      : f.maxSpeed;

    if (currentSpeed > 0.001) {
      const speedBlend = 1 - Math.pow(
        shouldFlee ? 0.90 : 0.94,
        dt * 60
      );

      const desiredSpeed = clamp(
        targetSpeed,
        f.minSpeed,
        maxAllowedSpeed
      );

      const newSpeed =
        currentSpeed +
        (desiredSpeed - currentSpeed) * speedBlend;

      f.vx = (f.vx / currentSpeed) * newSpeed;
      f.vy = (f.vy / currentSpeed) * newSpeed;
    }

    currentSpeed = Math.hypot(
      f.vx,
      f.vy
    );

    // Рыбка никогда не останавливается.
    if (currentSpeed < f.minSpeed) {
      const fallbackAngle =
        Math.atan2(f.vy, f.vx);

      f.vx = Math.cos(fallbackAngle || f.angle) * f.minSpeed;
      f.vy = Math.sin(fallbackAngle || f.angle) * f.minSpeed;

      currentSpeed = f.minSpeed;
    }

    // Ограничиваем обычную скорость.
    // При испуге разрешаем более высокий предел.
    const absoluteMaxSpeed = shouldFlee
      ? f.fleeSpeed
      : f.maxSpeed;

    if (currentSpeed > absoluteMaxSpeed) {
      f.vx = (f.vx / currentSpeed) * absoluteMaxSpeed;
      f.vy = (f.vy / currentSpeed) * absoluteMaxSpeed;
    }

    // =======================================================
    // 14. ПЛАВНЫЙ ПОВОРОТ РЫБКИ
    // =======================================================

    f.targetAngle = Math.atan2(
      f.vy,
      f.vx
    );

    const maxTurnPerFrame =
      (shouldFlee ? 0.16 : 0.08) *
      (dt * 60);

    f.angle = rotateTowards(
      f.angle,
      f.targetAngle,
      maxTurnPerFrame
    );

    f.angle = normalizeAngle(f.angle);

    // =======================================================
    // 15. ПЕРЕМЕЩЕНИЕ
    // =======================================================

    f.x += f.vx * dt;
    f.y += f.vy * dt;

    // Отталкивание от границ аквариума.
    const margin = f.radius + 5;

    if (f.x < margin) {
      f.vx += 70 * dt;
    }

    if (f.x > width - margin) {
      f.vx -= 70 * dt;
    }

    if (f.y < margin) {
      f.vy += 70 * dt;
    }

    if (f.y > height * 0.83) {
      f.vy -= 70 * dt;
    }

    f.x = clamp(
      f.x,
      margin,
      width - margin
    );

    f.y = clamp(
      f.y,
      margin,
      height * 0.85
    );
  }

  // =========================================================
  // 16. ФОН АКВАРИУМА
  // =========================================================

  function drawBackground() {
    const gradient = ctx.createLinearGradient(
      0,
      0,
      0,
      height
    );

    gradient.addColorStop(
      0,
      "rgba(140, 90, 220, 0.035)"
    );

    gradient.addColorStop(
      0.6,
      "rgba(50, 20, 110, 0.015)"
    );

    gradient.addColorStop(
      1,
      "rgba(10, 5, 25, 0.18)"
    );

    ctx.fillStyle = gradient;

    ctx.fillRect(
      0,
      0,
      width,
      height
    );

    const light = ctx.createRadialGradient(
      width * 0.5,
      0,
      0,
      width * 0.5,
      height * 0.1,
      height * 0.85
    );

    light.addColorStop(
      0,
      "rgba(190, 150, 255, 0.08)"
    );

    light.addColorStop(
      1,
      "rgba(80, 30, 160, 0)"
    );

    ctx.fillStyle = light;

    ctx.fillRect(
      0,
      0,
      width,
      height
    );

    // Подводные лучи.
    ctx.save();

    ctx.globalCompositeOperation = "screen";

    for (let i = 0; i < 7; i++) {
      const x = width * (i / 6);

      const sway =
        Math.sin(elapsed * 0.3 + i) * 30;

      ctx.beginPath();

      ctx.moveTo(
        x + sway,
        0
      );

      ctx.lineTo(
        x + sway + 80,
        height * 0.7
      );

      ctx.lineTo(
        x + sway - 50,
        height * 0.7
      );

      ctx.closePath();

      ctx.fillStyle = "rgba(180, 130, 255, 0.012)";

      ctx.fill();
    }

    ctx.restore();
  }

  // =========================================================
  // 17. ОТРИСОВКА ВОДОРОСЛЕЙ
  // =========================================================

  function drawPlant(p) {
    const sway =
      Math.sin(elapsed * p.speed + p.phase) * 18;

    const wind =
      mouse.isInside &&
      Math.abs(mouse.x - p.x) < 100
        ? (mouse.x - p.x) * 0.15
        : 0;

    const baseY = height + 5;
    const tipY = baseY - p.height;

    ctx.beginPath();

    ctx.moveTo(
      p.x,
      baseY
    );

    ctx.bezierCurveTo(
      p.x + sway * 0.2,
      baseY - p.height * 0.35,
      p.x + sway + wind,
      baseY - p.height * 0.75,
      p.x + sway + wind,
      tipY
    );

    ctx.strokeStyle = p.color
      ? "rgba(165, 115, 230, 0.30)"
      : "rgba(108, 65, 175, 0.32)";

    ctx.lineWidth = p.width;
    ctx.lineCap = "round";

    ctx.stroke();

    for (let j = 1; j <= 3; j++) {
      const y = baseY - p.height * j / 4;

      const offset =
        sway * j / 4 + wind;

      ctx.beginPath();

      ctx.moveTo(
        p.x,
        y
      );

      ctx.quadraticCurveTo(
        p.x + offset + p.width * 2,
        y - p.height * 0.06,
        p.x + offset + p.width * 3,
        y - p.height * 0.15
      );

      ctx.strokeStyle = "rgba(180, 130, 240, 0.16)";
      ctx.lineWidth = Math.max(1, p.width * 0.5);

      ctx.stroke();
    }
  }

  // =========================================================
  // 18. ОТРИСОВКА ПУЗЫРЬКОВ
  // =========================================================

  function drawBubble(b) {
    ctx.save();

    ctx.globalAlpha = b.alpha;

    ctx.beginPath();

    ctx.arc(
      b.x,
      b.y,
      b.radius,
      0,
      TAU
    );

    ctx.fillStyle = "rgba(190, 150, 255, 0.08)";
    ctx.fill();

    ctx.strokeStyle = "rgba(220, 195, 255, 0.5)";
    ctx.lineWidth = 0.8;

    ctx.stroke();

    ctx.beginPath();

    ctx.arc(
      b.x - b.radius * 0.3,
      b.y - b.radius * 0.35,
      b.radius * 0.25,
      0,
      TAU
    );

    ctx.fillStyle = "rgba(255,255,255,0.65)";
    ctx.fill();

    ctx.restore();
  }

  // =========================================================
  // 19. ОТРИСОВКА РЫБОК
  // =========================================================

  function drawFish(f) {
    if (f.eaten) return;

    ctx.save();

    ctx.translate(
      f.x,
      f.y
    );

    ctx.rotate(f.angle);

    const size = f.radius;

    const tail =
      Math.sin(f.phase * 1.7) *
      (f.dash > 0 ? 0.7 : 0.35);

    ctx.globalAlpha = 0.95;

    ctx.shadowColor = f.big
      ? "rgba(195, 135, 255, 0.65)"
      : "rgba(130, 230, 255, 0.55)";

    ctx.shadowBlur = f.big ? 20 : 10;

    // Хвост.
    ctx.beginPath();

    ctx.moveTo(
      -size * 0.6,
      0
    );

    ctx.lineTo(
      -size * 1.6,
      -size * 0.7 + tail * size
    );

    ctx.lineTo(
      -size * 1.6,
      size * 0.7 + tail * size
    );

    ctx.closePath();

    ctx.fillStyle = f.big
      ? "rgba(180, 120, 255, 0.85)"
      : "rgba(110, 220, 255, 0.9)";

    ctx.fill();

    // Корпус.
    ctx.beginPath();

    ctx.ellipse(
      0,
      0,
      size * 1.15,
      size * 0.65,
      0,
      0,
      TAU
    );

    const body = ctx.createLinearGradient(
      -size,
      0,
      size,
      0
    );

    if (f.big) {
      body.addColorStop(0, "#8553c8");
      body.addColorStop(0.5, "#d5aaff");
      body.addColorStop(1, "#a26ee8");
    } else {
      body.addColorStop(0, "#4fa8d8");
      body.addColorStop(0.5, "#b7f4ff");
      body.addColorStop(1, "#72d6ef");
    }

    ctx.fillStyle = body;
    ctx.fill();

    // Спинной плавник.
    ctx.beginPath();

    ctx.moveTo(
      -size * 0.5,
      -size * 0.3
    );

    ctx.quadraticCurveTo(
      0,
      -size * 1.1,
      size * 0.6,
      -size * 0.3
    );

    ctx.fillStyle = f.big
      ? "rgba(205, 155, 255, 0.7)"
      : "rgba(150, 230, 255, 0.65)";

    ctx.fill();

    // Глаз.
    ctx.shadowBlur = 0;

    ctx.beginPath();

    ctx.arc(
      size * 0.65,
      -size * 0.12,
      size * 0.1,
      0,
      TAU
    );

    ctx.fillStyle = "#251437";
    ctx.fill();

    ctx.restore();
  }

  // =========================================================
  // 20. ОТРИСОВКА ЧАСТИЦ
  // =========================================================

  function drawParticle(p) {
    ctx.save();

    ctx.globalAlpha =
      clamp(p.life / p.maxLife, 0, 1) * p.alpha;

    ctx.beginPath();

    ctx.arc(
      p.x,
      p.y,
      p.radius,
      0,
      TAU
    );

    ctx.fillStyle = p.bubble
      ? "rgba(200, 165, 255, 0.7)"
      : "rgba(220, 190, 255, 0.9)";

    ctx.fill();

    ctx.restore();
  }

  // =========================================================
  // 21. ОБНОВЛЕНИЕ ВСЕХ ОБЪЕКТОВ
  // =========================================================

  function update(dt, now) {
    elapsed += dt;

    // -------------------------------------------------------
    // СОСТОЯНИЕ КУРСОРА
    // -------------------------------------------------------

    const idleDuration =
      performance.now() - mouse.lastMoveTime;

    if (idleDuration > 250) {
      mouse.isMoving = false;
    }

    // Режим приманки включается после 1.5 секунд покоя.
    const isLuring =
      mouse.isInside &&
      idleDuration > 1500;

    // -------------------------------------------------------
    // ПОДДЕРЖИВАЕМ ПОПУЛЯЦИЮ РЫБОК
    // -------------------------------------------------------

    const smallFish = fish.filter(
      f => !f.big
    ).length;

    const desiredSmall = Math.max(
      9,
      Math.min(20, Math.floor(width / 75))
    );

    if (smallFish < desiredSmall) {
      spawnFish(false);
    }

    // -------------------------------------------------------
    // СОЗДАЁМ ПУЗЫРЬКИ
    // -------------------------------------------------------

    if (Math.random() < dt * 4) {
      spawnBubble();
    }

    // -------------------------------------------------------
    // ОБНОВЛЯЕМ ПУЗЫРЬКИ
    // -------------------------------------------------------

    for (let i = bubbles.length - 1; i >= 0; i--) {
      const b = bubbles[i];

      b.life += dt;

      b.y -= b.speed * dt;

      b.x +=
        Math.sin(elapsed * 1.5 + b.phase) *
        b.drift *
        dt;

      if (
        b.y < -20 ||
        b.life > b.maxLife
      ) {
        bubbles.splice(i, 1);
      }
    }

    // -------------------------------------------------------
    // ОБНОВЛЯЕМ РЫБОК
    // -------------------------------------------------------

    for (const f of fish) {
      updateFish(
        f,
        dt,
        now,
        isLuring
      );
    }

    // -------------------------------------------------------
    // ОБНОВЛЯЕМ ЧАСТИЦЫ
    // -------------------------------------------------------

    for (let i = particles.length - 1; i >= 0; i--) {
      const p = particles[i];

      p.life -= dt;

      p.x += p.vx * dt;
      p.y += p.vy * dt;

      p.vx *= 0.98;
      p.vy *= 0.98;

      if (p.life <= 0) {
        particles.splice(i, 1);
      }
    }
  }

  // =========================================================
  // 22. ОТРИСОВКА АКВАРИУМА
  // =========================================================

  function draw() {
    ctx.clearRect(
      0,
      0,
      width,
      height
    );

    drawBackground();

    for (const p of plants) {
      drawPlant(p);
    }

    for (const b of bubbles) {
      drawBubble(b);
    }

    for (const f of fish) {
      drawFish(f);
    }

    for (const p of particles) {
      drawParticle(p);
    }
  }

  // =========================================================
  // 23. ГЛАВНЫЙ ЦИКЛ АНИМАЦИИ
  // =========================================================

  function animate(now) {
    if (!lastTime) {
      lastTime = now;
    }

    const dt = Math.min(
      (now - lastTime) / 1000,
      0.04
    );

    lastTime = now;

    if (!reducedMotion) {
      update(
        dt,
        now
      );
    }

    draw();

    requestAnimationFrame(animate);
  }

  // =========================================================
  // 24. ОБРАБОТКА ДВИЖЕНИЯ МЫШИ
  // =========================================================

  window.addEventListener("mousemove", (e) => {
    const dist = Math.hypot(
      e.clientX - mouse.lastX,
      e.clientY - mouse.lastY
    );

    if (dist > 4) {
      mouse.lastX = e.clientX;
      mouse.lastY = e.clientY;

      mouse.isMoving = true;

      mouse.lastMoveTime = performance.now();
    }

    mouse.x = e.clientX;
    mouse.y = e.clientY;

    mouse.isInside = true;
  }, { passive: true });

  // =========================================================
  // 25. ВЫХОД КУРСОРА ЗА ПРЕДЕЛЫ ОКНА
  // =========================================================

  window.addEventListener("mouseout", (e) => {
    if (e.relatedTarget === null) {
      mouse.isInside = false;
      mouse.isMoving = false;

      mouse.x = -1000;
      mouse.y = -1000;

      mouse.lastX = -1000;
      mouse.lastY = -1000;

      mouse.lastMoveTime = 0;

      isLuring = false;
    }
  });

  window.addEventListener("blur", () => {
    mouse.isInside = false;
    mouse.isMoving = false;

    mouse.x = -1000;
    mouse.y = -1000;

    mouse.lastX = -1000;
    mouse.lastY = -1000;

    mouse.lastMoveTime = 0;

    isLuring = false;
  });

  window.addEventListener("focus", () => {
    mouse.isInside = false;
    mouse.isMoving = false;
  });

  // =========================================================
  // 26. КЛИКИ ПО ПУЗЫРЬКАМ
  // =========================================================

  function handleClick(event) {
    // Игнорируем клики по интерфейсу.
    if (
      event.target.closest(
        ".profile-card, .topbar"
      )
    ) {
      return;
    }

    let hit = -1;

    for (let i = bubbles.length - 1; i >= 0; i--) {
      const b = bubbles[i];

      const d = Math.hypot(
        event.clientX - b.x,
        event.clientY - b.y
      );

      if (d < b.radius + 15) {
        hit = i;
        break;
      }
    }

    if (hit !== -1) {
      const b = bubbles[hit];

      spawnBurst(
        b.x,
        b.y,
        12
      );

      bubbles.splice(hit, 1);

      stats.bubbles++;

      updateStats();

      if (window.AquariumAudio) {
        try {
          window.AquariumAudio.playPop();
        } catch (error) {
          console.warn("Bubble sound error:", error);
        }
      }
    } else {
      for (let i = 0; i < 3; i++) {
        spawnBubble(
          event.clientX + random(-12, 12),
          event.clientY + random(-12, 12),
          true
        );
      }
    }
  }

  window.addEventListener(
    "click",
    handleClick
  );

  // =========================================================
  // 27. ИНИЦИАЛИЗАЦИЯ
  // =========================================================

  window.addEventListener(
    "resize",
    resize
  );

  resize();

  initialPopulation();

  for (let i = 0; i < 30; i++) {
    spawnBubble(
      random(0, width),
      random(0, height)
    );
  }

  updateStats();

  requestAnimationFrame(animate);

})();