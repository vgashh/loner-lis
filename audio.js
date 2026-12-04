
(() => {
  "use strict";

  let audioContext = null;
  let masterGain = null;
  let ambientGain = null;

  let ambientStarted = false;
  let enabled = true;
  let unlocked = false;
  let unlocking = false;

  const AudioContextClass =
    window.AudioContext || window.webkitAudioContext;

  // Создание AudioContext.
  // Вызывается только из пользовательского взаимодействия.
  function createContext() {
    if (audioContext) return true;
    if (!AudioContextClass) return false;

    try {
      audioContext = new AudioContextClass();

      masterGain = audioContext.createGain();
      masterGain.gain.value = 0.8;
      masterGain.connect(audioContext.destination);

      createAmbient();

      return true;
    } catch (error) {
      console.warn("Aquarium Audio initialization failed:", error);
      audioContext = null;
      masterGain = null;
      return false;
    }
  }

  // Создание фонового подводного шума.
  function createAmbient() {
    if (!audioContext || ambientStarted) return;

    ambientStarted = true;

    const bufferSize = audioContext.sampleRate * 3;

    const buffer = audioContext.createBuffer(
      1,
      bufferSize,
      audioContext.sampleRate
    );

    const data = buffer.getChannelData(0);

    let last = 0;

    for (let i = 0; i < bufferSize; i++) {
      last = (
        last + 0.025 * (Math.random() * 2 - 1)
      ) / 1.025;

      data[i] = last * 3;
    }

    const noise = audioContext.createBufferSource();
    noise.buffer = buffer;
    noise.loop = true;

    const filter = audioContext.createBiquadFilter();

    filter.type = "lowpass";
    filter.frequency.value = 180;
    filter.Q.value = 0.7;

    ambientGain = audioContext.createGain();
    ambientGain.gain.value = 0;

    noise.connect(filter);
    filter.connect(ambientGain);
    ambientGain.connect(masterGain);

    noise.start();

    // Медленная модуляция громкости подводного шума.
    const lfo = audioContext.createOscillator();
    const lfoGain = audioContext.createGain();

    lfo.type = "sine";
    lfo.frequency.value = 0.12;

    lfoGain.gain.value = 0.025;

    lfo.connect(lfoGain);
    lfoGain.connect(ambientGain.gain);

    lfo.start();
  }

  // Плавное изменение громкости фонового шума.
  function startAmbient() {
    if (!audioContext || !ambientGain || !enabled) return;

    const now = audioContext.currentTime;

    ambientGain.gain.cancelScheduledValues(now);

    ambientGain.gain.setTargetAtTime(
      0.13,
      now,
      0.4
    );
  }

  function stopAmbient() {
    if (!audioContext || !ambientGain) return;

    const now = audioContext.currentTime;

    ambientGain.gain.cancelScheduledValues(now);

    ambientGain.gain.setTargetAtTime(
      0,
      now,
      0.2
    );
  }

  // Разблокировка аудио браузером.
  function unlockAudio() {
    if (!createContext()) return Promise.resolve(false);

    if (audioContext.state === "running") {
      unlocked = true;

      if (enabled) {
        startAmbient();
      }

      return Promise.resolve(true);
    }

    if (unlocking) {
      return audioContext.resume()
        .then(() => {
          unlocked = audioContext.state === "running";

          if (unlocked && enabled) {
            startAmbient();
          }

          return unlocked;
        })
        .catch(() => false);
    }

    unlocking = true;

    return audioContext.resume()
      .then(() => {
        unlocking = false;
        unlocked = audioContext.state === "running";

        if (unlocked && enabled) {
          startAmbient();
        }

        return unlocked;
      })
      .catch(error => {
        unlocking = false;

        console.warn("AudioContext resume failed:", error);

        return false;
      });
  }

  // Включение / выключение звука.
  function setEnabled(value) {
    enabled = Boolean(value);

    if (!enabled) {
      stopAmbient();
      updateButton();
      return false;
    }

    // Здесь вызов происходит из клика по кнопке.
    unlockAudio();

    updateButton();

    return true;
  }

  // Создание отдельного звукового сигнала.
  function scheduleTone(options) {
    if (
      !audioContext ||
      !masterGain ||
      audioContext.state !== "running" ||
      !enabled
    ) {
      return;
    }

    try {
      const {
        frequency = 440,
        endFrequency = null,
        duration = 0.2,
        volume = 0.2,
        type = "sine",
        delay = 0
      } = options;

      const now = audioContext.currentTime + delay;

      const oscillator = audioContext.createOscillator();
      const gain = audioContext.createGain();

      oscillator.type = type;

      oscillator.frequency.setValueAtTime(
        frequency,
        now
      );

      if (endFrequency !== null) {
        oscillator.frequency.exponentialRampToValueAtTime(
          Math.max(20, endFrequency),
          now + duration
        );
      }

      gain.gain.setValueAtTime(0.0001, now);

      gain.gain.exponentialRampToValueAtTime(
        Math.max(0.0002, volume),
        now + 0.012
      );

      gain.gain.exponentialRampToValueAtTime(
        0.0001,
        now + duration
      );

      oscillator.connect(gain);
      gain.connect(masterGain);

      oscillator.start(now);
      oscillator.stop(now + duration + 0.03);

      oscillator.onended = () => {
        oscillator.disconnect();
        gain.disconnect();
      };
    } catch (error) {
      console.warn("Aquarium sound playback failed:", error);
    }
  }

  // Публичный проигрыватель.
  // Не пытается создавать или разблокировать AudioContext
  // из игрового цикла.

  function playTone(options) {
    if (!enabled || !audioContext) return;

    if (audioContext.state === "running") {
      unlocked = true;
      scheduleTone(options);
      return;
    }

    // Если браузер ещё возобновляет AudioContext,
    // ждём его готовности и затем проигрываем звук.
    unlockAudio().then(success => {
      if (success && enabled) {
        scheduleTone(options);
      }
    });
  }

  // Бульк лопающегося пузырька.
  function playPop() {
    playTone({
      frequency: 720,
      endFrequency: 210,
      duration: 0.18,
      volume: 0.32,
      type: "sine"
    });

    playTone({
      frequency: 480,
      endFrequency: 170,
      duration: 0.13,
      volume: 0.2,
      type: "triangle",
      delay: 0.045
    });
  }

  // Комичный звук поедания рыбки.
  function playEat() {
    playTone({
      frequency: 210,
      endFrequency: 65,
      duration: 0.22,
      volume: 0.4,
      type: "triangle"
    });

    playTone({
      frequency: 115,
      endFrequency: 48,
      duration: 0.17,
      volume: 0.32,
      type: "sine",
      delay: 0.075
    });

    playTone({
      frequency: 390,
      endFrequency: 150,
      duration: 0.1,
      volume: 0.22,
      type: "triangle",
      delay: 0.16
    });
  }

  // Обратная совместимость.
  function bubble() {
    playPop();
  }

  function munch() {
    playEat();
  }

  // Автоматическая разблокировка при первом взаимодействии.
  // Обработчик вызывается непосредственно в пользовательском жесте.
  function handleFirstInteraction() {
    if (unlocked && audioContext?.state === "running") {
      return;
    }

    unlockAudio();
  }

  document.addEventListener(
    "pointerdown",
    handleFirstInteraction,
    { passive: true }
  );

  document.addEventListener(
    "click",
    handleFirstInteraction,
    { passive: true }
  );

  document.addEventListener(
    "keydown",
    handleFirstInteraction,
    { passive: true }
  );

  // Дополнительная разблокировка при возврате на вкладку.
  document.addEventListener("visibilitychange", () => {
    if (!document.hidden && unlocked && enabled) {
      if (audioContext?.state === "suspended") {
        audioContext.resume()
          .then(() => {
            if (enabled) startAmbient();
          })
          .catch(() => {});
      }
    }
  });

  // Публичный API для bg-effects.js.
  window.AquariumAudio = {
    playPop,
    playEat,

    bubble,
    munch,

    setEnabled,
    unlock: unlockAudio,

    get enabled() {
      return enabled;
    },

    get unlocked() {
      return unlocked;
    }
  };

  // Кнопка управления звуком.
  function updateButton() {
    const button = document.getElementById("sound-toggle");

    if (!button) return;

    button.setAttribute(
      "aria-pressed",
      String(enabled)
    );

    button.setAttribute(
      "aria-label",
      enabled ? "Выключить звук" : "Включить звук"
    );

    button.title = enabled
      ? "Выключить звук"
      : "Включить звук";

    const label = button.querySelector("[data-sound-label]");

    if (label) {
      label.textContent = enabled
        ? "Звук включён"
        : "Звук выключен";
    }
  }

  function initializeSoundButton() {
    const button = document.getElementById("sound-toggle");

    if (!button) return;

    button.addEventListener("click", () => {
      setEnabled(!enabled);
    });

    updateButton();
  }

  if (document.readyState === "loading") {
    document.addEventListener(
      "DOMContentLoaded",
      initializeSoundButton,
      { once: true }
    );
  } else {
    initializeSoundButton();
  }

})();
