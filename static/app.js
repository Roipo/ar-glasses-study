/**
 * AR Glasses User Study — Client Logic
 *
 * Handles:
 *  - HUD fade-in after 1 s
 *  - Yes/No response recording via POST /next
 *  - In-place DOM update (image + HUD text) — NO page reload, NO flash
 *  - End-early button
 *  - Keyboard shortcuts (Y / N / ArrowLeft / ArrowRight)
 */

(function () {
  "use strict";

  /* ── Only run on the AR view page ─────────────────────────────── */
  var arScreen = document.getElementById("ar-screen");
  if (!arScreen) return;

  /* ── DOM refs ─────────────────────────────────────────────────── */
  var hud          = document.getElementById("ar-hud");
  var responseArea = document.getElementById("ar-response-area");
  var btnEnd       = document.getElementById("btn-end-early");
  var foodImgEl    = document.getElementById("ar-food-img");
  var progressFill = document.querySelector(".ar-progress-bar-fill");

  /* ── HUD content elements (inside glasses-ar-hud) ─────────────── */
  var hudMessage   = hud ? hud.querySelector(".glasses-ar-message") : null;
  var hudSub       = hud ? hud.querySelector(".glasses-ar-sub")     : null;

  /* ── State ────────────────────────────────────────────────────── */
  var responded   = false;
  var trialStart  = typeof TRIAL_START_TIME !== "undefined" ? TRIAL_START_TIME : Date.now();

  /* ── Step 1: Reveal HUD + response area after 1 s ─────────────── */
  setTimeout(function () {
    if (hud)          hud.classList.add("visible");
    if (responseArea) responseArea.classList.add("visible");
  }, 1000);

  /* ── Step 2: Record a Yes/No response ─────────────────────────── */
  window.recordResponse = function (answer) {
    if (responded) return;
    responded = true;
    lockButtons();

    var elapsedMs = Date.now() - trialStart;

    fetch(NEXT_URL, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ response: answer, response_time_ms: elapsedMs }),
    })
      .then(function (res) { return res.json(); })
      .then(function (data) {
        if (data.done) {
          /* All trials finished — navigate to done page */
          window.location.href = data.redirect;
        } else {
          /* Update in-place without reload */
          updateTrial(data);
        }
      })
      .catch(function (err) {
        console.error("[app.js] /next error:", err);
        /* Fallback: hard navigate */
        window.location.href = NEXT_URL.replace("/next", "/ar");
      });
  };

  /* ── Step 3: End Early ─────────────────────────────────────────── */
  window.finishEarly = function () {
    if (responded) return;
    responded = true;
    lockButtons();
    if (btnEnd) btnEnd.textContent = "שומר...";

    fetch(FINISH_URL, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({}),
    })
      .then(function (res) { return res.json(); })
      .then(function (data) { window.location.href = data.redirect; })
      .catch(function ()    { window.location.href = "/done"; });
  };

  /* ── In-place trial update (no reload) ───────────────────────── */
  function updateTrial(data) {
    /* 1. Hide HUD and response area */
    if (hud)          hud.classList.remove("visible");
    if (responseArea) responseArea.classList.remove("visible");

    /* 2. Swap food image (left panel + 3D scene texture) */
    setTimeout(function () {
      /* Left panel plain image */
      if (foodImgEl) foodImgEl.src = data.image_url;

      /* Right panel: notify scene3d.js to swap the monitor texture */
      window.FOOD_IMAGE_URL = data.image_url;
      if (typeof window.updateSceneTexture === "function") {
        window.updateSceneTexture(data.image_url);
      }

      /* Update HUD text */
      if (hudMessage) hudMessage.textContent = data.final_text;
      if (hudSub)     hudSub.textContent     = data.food_name;

      /* Update progress bar */
      if (progressFill) {
        progressFill.style.width = data.progress_pct + "%";
      }

      /* 3. Reset state + re-show controls after brief pause */
      setTimeout(function () {
        responded  = false;
        trialStart = Date.now();
        unlockButtons();
        if (hud)          hud.classList.add("visible");
        if (responseArea) responseArea.classList.add("visible");
      }, 200);

    }, 300); /* short fade-out gap — just enough for the eye to register change */
  }

  /* ── Button helpers ───────────────────────────────────────────── */
  function lockButtons() {
    var btns = responseArea ? responseArea.querySelectorAll(".response-btn") : [];
    btns.forEach(function (btn) {
      btn.disabled = true;
      btn.style.opacity = "0.45";
    });
    if (btnEnd) btnEnd.disabled = true;
  }

  function unlockButtons() {
    var btns = responseArea ? responseArea.querySelectorAll(".response-btn") : [];
    btns.forEach(function (btn) {
      btn.disabled = false;
      btn.style.opacity = "";
    });
    if (btnEnd) { btnEnd.disabled = false; btnEnd.textContent = "⏹ סיים מוקדם"; }
  }

  /* ── Keyboard shortcuts ───────────────────────────────────────── */
  document.addEventListener("keydown", function (e) {
    if (responded) return;
    if (e.key >= "1" && e.key <= "9") {
      recordResponse(e.key);
    }
  });

})();
