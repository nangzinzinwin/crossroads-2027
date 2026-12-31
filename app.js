(function () {
  "use strict";

  // Repeating-key XOR target bytes verified against the recovery key stored in LocalStorage
  const DETONATOR_BYTES = [
    0x01, 0x1c, 0x02, 0x7f, 0x02, 0x05,
    0x75, 0x34, 0x1d, 0x7e, 0x68, 0x04,
    0x1d, 0x03, 0x7e, 0x1b, 0x01, 0x64,
    0x3f
  ];

  const DECOY_FLAG = "CSM{t0wn_m0us3_0r_c0untry_m0us3}";
  const COOKIE_NAME = "ps_clearance";
  const REQUIRED_ROLE = "devil_hunter";
  const STORAGE_KEY = "_crossroads_receipt";
  const ENCODED_RECEIPT = "S0VZPUJPT00yNw=="; // Base64("KEY=BOOM27")

  // Audio asset paths (graceful fallback if MP3 files are not uploaded yet)
  const boomAudio = new Audio("audio/boom.mp3");
  const songAudio = new Audio("audio/song.mp3");
  songAudio.loop = true;
  songAudio.volume = 0.65;
  boomAudio.volume = 0.85;

  let songAvailable = true;
  let boomAvailable = true;

  songAudio.addEventListener("error", () => {
    songAvailable = false;
  });

  boomAudio.addEventListener("error", () => {
    boomAvailable = false;
  });

  const coverView = document.getElementById("cover-view");
  const coverProgressFill = document.getElementById("cover-progress-fill");
  const vaultView = document.getElementById("vault-view");
  const celebrationView = document.getElementById("celebration-view");
  const pinTrigger = document.getElementById("pin-trigger");
  const copyUrlBtn = document.getElementById("copy-url-btn");
  const clearanceBadge = document.getElementById("clearance-badge");
  const vaultTimerEl = document.getElementById("vault-timer");
  const lockedAudioBtn = document.getElementById("locked-audio-btn");
  const finaleAudioBtn = document.getElementById("finale-audio-btn");
  const audioStatusDot = document.getElementById("audio-status-dot");
  const defuseForm = document.getElementById("defuse-form");
  const flagInput = document.getElementById("flag-input");
  const vaultFeedback = document.getElementById("vault-feedback");
  const verifiedFlagEl = document.getElementById("verified-flag");
  const ambientCanvas = document.getElementById("ambient-canvas");

  let countdownIntervalId = null;
  let clearancePollId = null;

  /**
   * Read a named cookie value from document.cookie.
   */
  function getCookie(name) {
    const prefix = name + "=";
    const cookies = document.cookie.split(";");
    for (const entry of cookies) {
      const trimmed = entry.trim();
      if (trimmed.startsWith(prefix)) {
        return trimmed.substring(prefix.length);
      }
    }
    return null;
  }

  /**
   * Seed Stage 1 cookie and Stage 2 LocalStorage artifact.
   */
  function initializeChallengeState() {
    if (!getCookie(COOKIE_NAME)) {
      document.cookie = COOKIE_NAME + "=civilian; path=/; SameSite=Lax";
    }
    localStorage.setItem(STORAGE_KEY, ENCODED_RECEIPT);
  }

  /**
   * Reflect live cookie clearance inside the intercept metadata grid.
   */
  function syncClearanceBadge() {
    const role = (getCookie(COOKIE_NAME) || "civilian").toLowerCase();
    if (role === REQUIRED_ROLE) {
      clearanceBadge.textContent = "DEVIL_HUNTER";
      clearanceBadge.classList.add("is-elevated");
    } else {
      clearanceBadge.textContent = role.toUpperCase();
      clearanceBadge.classList.remove("is-elevated");
    }
  }

  /**
   * Update feedback banner inside the locked vault.
   */
  function setFeedback(message, stateClass) {
    vaultFeedback.textContent = message;
    vaultFeedback.className = "vault-feedback mono" + (stateClass ? " " + stateClass : "");
  }

  /**
   * Toggle SVG play/pause icons and text labels cleanly.
   */
  function setAudioButtonState(button, isPlaying, playText, pauseText) {
    const playIcon = button.querySelector(".icon-play");
    const pauseIcon = button.querySelector(".icon-pause");
    const label = button.querySelector(".btn-label");

    playIcon.hidden = isPlaying;
    pauseIcon.hidden = !isPlaying;
    label.textContent = isPlaying ? pauseText : playText;
  }

  /**
   * Keep audio button states synchronized across locked and finale screens.
   */
  function updateAudioUi() {
    const isPlaying = !songAudio.paused;
    audioStatusDot.classList.toggle("is-playing", isPlaying);
    setAudioButtonState(lockedAudioBtn, isPlaying, "Play Tape", "Pause Tape");
    setAudioButtonState(finaleAudioBtn, isPlaying, "Play Song", "Pause Song");
  }

  /**
   * Toggle background song playback safely.
   */
  function toggleSongPlayback() {
    if (!songAvailable) {
      setFeedback("Audio tape not uploaded yet (expected path: audio/song.mp3).", "is-warn");
      return;
    }
    if (songAudio.paused) {
      songAudio
        .play()
        .then(updateAudioUi)
        .catch(() => {
          setFeedback("Could not start audio/song.mp3 — check file path or browser permissions.", "is-warn");
        });
    } else {
      songAudio.pause();
      updateAudioUi();
    }
  }

  /**
   * Play short "Boom" clip without colliding with the song track.
   */
  function playBoomClip() {
    if (!boomAvailable) {
      return;
    }
    if (!songAudio.paused) {
      songAudio.pause();
      updateAudioUi();
    }
    boomAudio.currentTime = 0;
    boomAudio.play().catch(() => {
      // Silently ignore if audio/boom.mp3 has not been uploaded yet
    });
  }

  /**
   * Smoothly transition between application phases.
   */
  function switchView(fromEl, toEl, nextBodyClass, nextTitle) {
    fromEl.classList.remove("is-active");
    setTimeout(() => {
      fromEl.hidden = true;
      document.body.className = nextBodyClass;
      document.title = nextTitle;
      toEl.hidden = false;
      requestAnimationFrame(() => {
        toEl.classList.add("is-active");
      });
    }, 450);
  }

  /**
   * Start cosmetic 15-minute countdown timer.
   */
  function startCountdown() {
    let remaining = 15 * 60;
    countdownIntervalId = setInterval(() => {
      if (remaining <= 0) {
        vaultTimerEl.textContent = "00:00";
        return;
      }
      remaining--;
      const mins = String(Math.floor(remaining / 60)).padStart(2, "0");
      const secs = String(remaining % 60).padStart(2, "0");
      vaultTimerEl.textContent = mins + ":" + secs;
    }, 1000);
  }

  /**
   * Decode Stage 2 Base64 dead-drop receipt from LocalStorage.
   */
  function readXorKey() {
    const encoded = localStorage.getItem(STORAGE_KEY);
    if (!encoded) {
      return null;
    }
    try {
      const decoded = atob(encoded);
      const parts = decoded.split("=");
      return parts.length === 2 ? parts[1] : null;
    } catch (err) {
      return null;
    }
  }

  /**
   * Validate Stage 1 (Cookie), Stage 2 (LocalStorage), and Stage 3 (XOR Reverse).
   */
  function handleDefuseSubmit(event) {
    event.preventDefault();
    const candidate = flagInput.value.trim();

    if (!candidate) {
      setFeedback("Enter a defusal flag before pulling the override.", "is-warn");
      return;
    }

    // Decoy trap with Reze "Boom" audio trigger
    if (candidate === DECOY_FLAG) {
      playBoomClip();
      setFeedback(
        "Boom. Wrong pin — Division 4 analysts never trust surface HTML comments.",
        "is-warn"
      );
      return;
    }

    // Stage 1: Cookie privilege escalation check
    const currentRole = (getCookie(COOKIE_NAME) || "civilian").toLowerCase();
    syncClearanceBadge();
    if (currentRole !== REQUIRED_ROLE) {
      setFeedback(
        "Access denied — cookie '" + COOKIE_NAME + "=" + currentRole + "' requires '" + REQUIRED_ROLE + "'.",
        "is-error"
      );
      return;
    }

    // Stage 2: LocalStorage key recovery
    const xorKey = readXorKey();
    if (!xorKey) {
      setFeedback(
        "Dead-drop receipt missing from LocalStorage ('" + STORAGE_KEY + "'). Reload to restore.",
        "is-error"
      );
      return;
    }

    // Stage 3: Repeating-key XOR verification
    if (candidate.length !== DETONATOR_BYTES.length) {
      setFeedback(
        "Defusal failed — invalid flag length. Reverse DETONATOR_BYTES with the recovered key.",
        "is-error"
      );
      return;
    }

    for (let i = 0; i < candidate.length; i++) {
      const computed = candidate.charCodeAt(i) ^ xorKey.charCodeAt(i % xorKey.length);
      if (computed !== DETONATOR_BYTES[i]) {
        setFeedback(
          "Defusal failed — byte mismatch at index " + i + ". Verify your XOR calculation.",
          "is-error"
        );
        return;
      }
    }

    unlockAlternateEnding(candidate);
  }

  /**
   * Unseal the Champagne Gold 2027 Alternate Ending and start Reze's song.
   */
  function unlockAlternateEnding(validFlag) {
    clearInterval(countdownIntervalId);
    clearInterval(clearancePollId);

    verifiedFlagEl.textContent = "VERIFIED · " + validFlag;
    switchView(vaultView, celebrationView, "phase-celebration", "Café Crossroads — 2027");
    startGoldEmbers(ambientCanvas);

    if (songAvailable && songAudio.paused) {
      songAudio
        .play()
        .then(updateAudioUi)
        .catch(updateAudioUi);
    } else {
      updateAudioUi();
    }
  }

  /**
   * Render gentle rising champagne gold embers on HTML5 Canvas.
   */
  function startGoldEmbers(canvas) {
    const ctx = canvas.getContext("2d");
    const embers = [];
    const steadyCount = 56;

    function resizeCanvas() {
      canvas.width = window.innerWidth;
      canvas.height = window.innerHeight;
    }
    resizeCanvas();
    window.addEventListener("resize", resizeCanvas);

    function createEmber(x, y, isBurst) {
      const colors = ["244, 226, 188", "216, 184, 120", "255, 248, 232"];
      return {
        x: x !== undefined ? x : Math.random() * canvas.width,
        y: y !== undefined ? y : Math.random() * canvas.height,
        vx: isBurst ? (Math.random() - 0.5) * 2.0 : (Math.random() - 0.5) * 0.28,
        vy: isBurst ? (Math.random() - 0.5) * 2.0 - 0.45 : -0.18 - Math.random() * 0.38,
        radius: isBurst ? 1.2 + Math.random() * 2.0 : 0.8 + Math.random() * 2.0,
        alpha: isBurst ? 0.92 : 0.16 + Math.random() * 0.52,
        decay: isBurst ? 0.011 + Math.random() * 0.01 : 0,
        phase: Math.random() * Math.PI * 2,
        rgb: colors[Math.floor(Math.random() * colors.length)]
      };
    }

    for (let i = 0; i < steadyCount; i++) {
      embers.push(createEmber());
    }

    document.addEventListener("click", (event) => {
      if (event.target.closest("button")) {
        return;
      }
      for (let i = 0; i < 18; i++) {
        embers.push(createEmber(event.clientX, event.clientY, true));
      }
    });

    function animate() {
      ctx.clearRect(0, 0, canvas.width, canvas.height);

      for (let i = embers.length - 1; i >= 0; i--) {
        const ember = embers[i];
        ember.x += ember.vx;
        ember.y += ember.vy;
        ember.phase += 0.022;

        if (ember.decay > 0) {
          ember.alpha -= ember.decay;
          if (ember.alpha <= 0.02) {
            embers.splice(i, 1);
            continue;
          }
        } else {
          if (ember.y < -10) {
            ember.y = canvas.height + 10;
            ember.x = Math.random() * canvas.width;
          }
          if (ember.x < -10) ember.x = canvas.width + 10;
          if (ember.x > canvas.width + 10) ember.x = -10;
        }

        const currentAlpha =
          ember.decay > 0
            ? ember.alpha
            : Math.max(0.08, ember.alpha + Math.sin(ember.phase) * 0.14);

        ctx.beginPath();
        ctx.arc(ember.x, ember.y, ember.radius, 0, Math.PI * 2);
        ctx.fillStyle = "rgba(" + ember.rgb + ", " + currentAlpha.toFixed(3) + ")";
        ctx.fill();
      }

      requestAnimationFrame(animate);
    }

    animate();
  }

  // Event wiring
  initializeChallengeState();
  updateAudioUi();

  defuseForm.addEventListener("submit", handleDefuseSubmit);
  lockedAudioBtn.addEventListener("click", toggleSongPlayback);
  finaleAudioBtn.addEventListener("click", toggleSongPlayback);
  songAudio.addEventListener("play", updateAudioUi);
  songAudio.addEventListener("pause", updateAudioUi);

  pinTrigger.addEventListener("click", () => {
    playBoomClip();
    setFeedback("Careful — pulling the choker pin won't defuse it. Check DevTools instead.", "is-warn");
  });

  if (copyUrlBtn) {
    copyUrlBtn.addEventListener("click", () => {
      const pageUrl = window.location.href;
      if (navigator.clipboard && navigator.clipboard.writeText) {
        navigator.clipboard
          .writeText(pageUrl)
          .then(() => {
            copyUrlBtn.textContent = "Copied";
            setTimeout(() => {
              copyUrlBtn.textContent = "Copy URL";
            }, 2000);
          })
          .catch(() => {
            setFeedback("Copy this URL from your address bar to open on desktop.", "is-warn");
          });
      } else {
        setFeedback("Copy this URL from your address bar to open on desktop.", "is-warn");
      }
    });
  }

  // Boot sequence: Café Crossroads cover -> Public Safety Intercept
  requestAnimationFrame(() => {
    coverProgressFill.style.width = "88%";
  });

  setTimeout(() => {
    syncClearanceBadge();
    startCountdown();
    clearancePollId = setInterval(syncClearanceBadge, 1200);
    switchView(coverView, vaultView, "phase-vault", "FILE // CROSSROADS");

    console.log(
      "%c[DIV4_INTERCEPT]%c Pin armed. Inspect Cookies (ps_clearance), LocalStorage (_crossroads_receipt), and app.js.",
      "color: #d8b878; font-weight: bold;",
      "color: #8b92a1;"
    );
  }, 1650);
})();
