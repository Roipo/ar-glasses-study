/**
 * AR Glasses User Study — Unified Client Logic
 * Handles both the Flask server and the Static SPA mockup.
 */

(function () {
  "use strict";

  var isStatic = (typeof ALL_TRIALS !== "undefined" && typeof QUESTIONNAIRE !== "undefined");

  /* ── Common State variables used across modes ─────────────────── */
  var responded = false;
  var trialStart = typeof TRIAL_START_TIME !== "undefined" ? TRIAL_START_TIME : Date.now();

  /* ── 1. Static SPA Mode ─────────────────────────────────────────── */
  if (isStatic) {
    var currentView = "welcome"; // welcome, questionnaire, ar, done
    var currentSectionIndex = 0;
    var questionnaireAnswers = {};
    var trialIndex = 0;
    var trialOrder = [];
    var trialsResults = [];
    var sessionUuid = "";

    // DOM references for SPA views
    var welcomeScreen = document.getElementById("welcome-screen");
    var questionnaireScreen = document.getElementById("questionnaire-screen");
    var arViewScreen = document.getElementById("ar-screen");
    var doneScreen = document.getElementById("done-screen");

    var foodImg = document.getElementById("ar-food-img");
    var hudMessage = document.getElementById("ar-hud-message");
    var hudSub = document.getElementById("ar-hud-sub");
    var progressFill = document.getElementById("ar-progress-fill");
    var arTransition = document.getElementById("ar-transition");

    var statsCompleted = document.getElementById("stats-completed");
    var statsTotal = document.getElementById("stats-total");

    // SPA View Switcher
    var showView = function (view) {
      currentView = view;
      if (welcomeScreen) welcomeScreen.classList.add("hidden-view");
      if (questionnaireScreen) questionnaireScreen.classList.add("hidden-view");
      if (arViewScreen) arViewScreen.classList.add("hidden-view");
      if (doneScreen) doneScreen.classList.add("hidden-view");

      if (view === "welcome") {
        document.body.className = "lab-theme";
        if (welcomeScreen) welcomeScreen.classList.remove("hidden-view");
      } else if (view === "questionnaire") {
        document.body.className = "lab-theme";
        if (questionnaireScreen) questionnaireScreen.classList.remove("hidden-view");
      } else if (view === "ar") {
        document.body.className = ""; // Dark HUD theme
        if (arViewScreen) arViewScreen.classList.remove("hidden-view");
      } else if (view === "done") {
        document.body.className = "lab-theme";
        if (doneScreen) doneScreen.classList.remove("hidden-view");
      }
    };

    window.startStudy = function () {
      currentSectionIndex = 0;
      questionnaireAnswers = {};
      showView("questionnaire");
      goToSection(0);
    };

    window.skipToAR = function () {
      trialOrder = [];
      for (var i = 0; i < ALL_TRIALS.length; i++) {
        trialOrder.push(i);
      }
      // Shuffle trials using Fisher-Yates
      for (var i = trialOrder.length - 1; i > 0; i--) {
        var j = Math.floor(Math.random() * (i + 1));
        var temp = trialOrder[i];
        trialOrder[i] = trialOrder[j];
        trialOrder[j] = temp;
      }
      trialIndex = 0;
      trialsResults = [];
      sessionUuid = uuidv4();
      showView("ar");
      startAR();
    };

    window.finishStudy = function () {
      showView("done");
      if (statsCompleted) statsCompleted.textContent = trialsResults.length;
      if (statsTotal) statsTotal.textContent = ALL_TRIALS.length;
      var sessionCodeEl = document.getElementById("static-session-id");
      if (sessionCodeEl) sessionCodeEl.textContent = sessionUuid.substring(0, 8) + "…";
      var sessionCodeContainer = document.getElementById("static-session-id-container");
      if (sessionCodeContainer) sessionCodeContainer.style.display = "block";
    };

    window.restartStudy = function () {
      showView("welcome");
    };

    var goToSection = function (index) {
      var sections = document.querySelectorAll(".lab-static-section");
      sections.forEach(function (el, idx) {
        if (idx === index) {
          el.classList.remove("hidden-view");
        } else {
          el.classList.add("hidden-view");
        }
      });
      var backBtn = document.getElementById("static-back-btn");
      if (backBtn) {
        backBtn.style.display = index > 0 ? "inline-block" : "none";
      }
      currentSectionIndex = index;
    };

    window.prevSection = function () {
      if (currentSectionIndex > 0) {
        goToSection(currentSectionIndex - 1);
      }
    };

    window.handleQuestionnaireSubmit = function (event) {
      if (event) event.preventDefault();
      var sections = QUESTIONNAIRE.questionnaire.sections;
      
      // We don't strictly require saving questionnaire responses for the mockup,
      // but we can parse form elements if needed.
      
      if (currentSectionIndex + 1 < sections.length) {
        goToSection(currentSectionIndex + 1);
      } else {
        window.skipToAR();
      }
    };

    var startAR = function () {
      loadTrial();
    };

    var loadTrial = function () {
      responded = false;
      trialStart = Date.now();
      unlockButtons();

      var idx = trialOrder[trialIndex];
      var trial = ALL_TRIALS[idx];

      if (foodImg) {
        foodImg.src = "images/" + trial.image_file;
      }
      window.FOOD_IMAGE_URL = "images/" + trial.image_file;
      if (typeof window.updateSceneTexture === "function") {
        window.updateSceneTexture(window.FOOD_IMAGE_URL);
      }

      if (hudMessage) hudMessage.textContent = trial["Final Text"];
      if (hudSub)     hudSub.textContent     = trial.name;

      if (progressFill) {
        progressFill.style.width = ((trialIndex + 1) / ALL_TRIALS.length * 100) + "%";
      }

      var hud = document.getElementById("ar-hud");
      var responseArea = document.getElementById("ar-response-area");
      if (hud)          hud.classList.remove("visible");
      if (responseArea) responseArea.classList.remove("visible");

      setTimeout(function () {
        if (hud)          hud.classList.add("visible");
        if (responseArea) responseArea.classList.add("visible");
      }, 1000);
    };

    var handleStaticResponse = function (answer) {
      var elapsedMs = Date.now() - trialStart;
      var idx = trialOrder[trialIndex];
      var trial = ALL_TRIALS[idx];

      trialsResults.push({
        trial_index: trialIndex + 1,
        image_no: trial.Image_No,
        food_name: trial.name,
        final_text: trial["Final Text"],
        response: answer,
        response_time_ms: elapsedMs
      });

      if (arTransition) {
        arTransition.classList.add("flash");
      }

      setTimeout(function () {
        if (arTransition) arTransition.classList.remove("flash");

        trialIndex++;
        if (trialIndex >= ALL_TRIALS.length) {
          window.finishStudy();
        } else {
          loadTrial();
        }
      }, 400);
    };

    window.finishEarly = function () {
      window.finishStudy();
    };

    var uuidv4 = function () {
      return 'xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx'.replace(/[xy]/g, function (c) {
        var r = Math.random() * 16 | 0, v = c == 'x' ? r : (r & 0x3 | 0x8);
        return v.toString(16);
      });
    };

    var initStatic = function () {
      document.querySelectorAll(".total-images-placeholder").forEach(function (el) {
        el.textContent = ALL_TRIALS.length;
      });

      var startBtn = document.getElementById("start-btn");
      if (startBtn) {
        startBtn.addEventListener("click", function (e) {
          e.preventDefault();
          window.startStudy();
        });
      }
      var skipBtn = document.getElementById("skip-btn");
      if (skipBtn) {
        skipBtn.addEventListener("click", function (e) {
          e.preventDefault();
          window.skipToAR();
        });
      }
      var skipBtnQ = document.getElementById("skip-btn-q");
      if (skipBtnQ) {
        skipBtnQ.addEventListener("click", function (e) {
          e.preventDefault();
          window.skipToAR();
        });
      }
      var restartBtn = document.getElementById("restart-btn");
      if (restartBtn) {
        restartBtn.addEventListener("click", function (e) {
          e.preventDefault();
          window.restartStudy();
        });
      }

      showView("welcome");
    };

    if (document.readyState === "loading") {
      document.addEventListener("DOMContentLoaded", initStatic);
    } else {
      initStatic();
    }
  }

  /* ── 2. Flask Backend Mode ───────────────────────────────────────── */
  if (!isStatic) {
    var arScreen = document.getElementById("ar-screen");
    var hud          = document.getElementById("ar-hud");
    var responseArea = document.getElementById("ar-response-area");
    var btnEnd       = document.getElementById("btn-end-early");
    var foodImgEl    = document.getElementById("ar-food-img");
    var progressFillEl = document.querySelector(".ar-progress-bar-fill");

    var hudMessageEl   = hud ? hud.querySelector(".glasses-ar-message") : null;
    var hudSubEl       = hud ? hud.querySelector(".glasses-ar-sub")     : null;

    if (arScreen) {
      setTimeout(function () {
        if (hud)          hud.classList.add("visible");
        if (responseArea) responseArea.classList.add("visible");
      }, 1000);
    }

    var handleFlaskResponse = function (answer) {
      var elapsedMs = Date.now() - trialStart;

      fetch(NEXT_URL, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ response: answer, response_time_ms: elapsedMs }),
      })
        .then(function (res) { return res.json(); })
        .then(function (data) {
          if (data.done) {
            window.location.href = data.redirect;
          } else {
            updateTrial(data);
          }
        })
        .catch(function (err) {
          console.error("[app.js] /next error:", err);
          window.location.href = NEXT_URL.replace("/next", "/ar");
        });
    };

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

    var updateTrial = function (data) {
      if (hud)          hud.classList.remove("visible");
      if (responseArea) responseArea.classList.remove("visible");

      setTimeout(function () {
        if (foodImgEl) foodImgEl.src = data.image_url;

        window.FOOD_IMAGE_URL = data.image_url;
        if (typeof window.updateSceneTexture === "function") {
          window.updateSceneTexture(data.image_url);
        }

        if (hudMessageEl) hudMessageEl.textContent = data.final_text;
        if (hudSubEl)     hudSubEl.textContent     = data.food_name;

        if (progressFillEl) {
          progressFillEl.style.width = data.progress_pct + "%";
        }

        setTimeout(function () {
          responded  = false;
          trialStart = Date.now();
          unlockButtons();
          if (hud)          hud.classList.add("visible");
          if (responseArea) responseArea.classList.add("visible");
        }, 200);

      }, 300);
    };
  }

  /* ── 3. Shared Operations ───────────────────────────────────────── */

  window.recordResponse = function (answer) {
    if (responded) return;
    responded = true;
    lockButtons();

    if (isStatic) {
      handleStaticResponse(answer);
    } else {
      handleFlaskResponse(answer);
    }
  };

  // Toggle 3D View (identical logic)
  window.toggle3DView = function () {
    var screen = document.getElementById("ar-screen");
    var btn = document.getElementById("btn-toggle-3d");
    var hud = document.getElementById("ar-hud");
    var leftPanel = document.querySelector(".ar-left-panel");
    var glassesOverlay = document.querySelector(".glasses-overlay");

    if (!screen || !btn) return;

    if (screen.classList.contains("hide-3d")) {
      screen.classList.remove("hide-3d");
      btn.innerHTML = "🕶 תצוגת תלת-ממד: פעילה";
      btn.classList.remove("off");

      if (hud && glassesOverlay) {
        glassesOverlay.appendChild(hud);
      }

      setTimeout(function () {
        window.dispatchEvent(new Event("resize"));
      }, 150);
    } else {
      screen.classList.add("hide-3d");
      btn.innerHTML = "🕶 תצוגת תלת-ממד: כבויה";
      btn.classList.add("off");

      if (hud && leftPanel) {
        leftPanel.appendChild(hud);
      }
    }
  };

  // Lock / Unlock button helpers
  var lockButtons = function () {
    var responseArea = document.getElementById("ar-response-area");
    var btns = responseArea ? responseArea.querySelectorAll(".response-btn") : [];
    btns.forEach(function (btn) {
      btn.disabled = true;
      btn.style.opacity = "0.45";
    });
    var btnEnd = document.getElementById("btn-end-early");
    if (btnEnd) btnEnd.disabled = true;
  };

  var unlockButtons = function () {
    var responseArea = document.getElementById("ar-response-area");
    var btns = responseArea ? responseArea.querySelectorAll(".response-btn") : [];
    btns.forEach(function (btn) {
      btn.disabled = false;
      btn.style.opacity = "";
    });
    var btnEnd = document.getElementById("btn-end-early");
    if (btnEnd) {
      btnEnd.disabled = false;
      btnEnd.textContent = "⏹ סיים מוקדם";
    }
  };

  // Keyboard shortcut listener
  document.addEventListener("keydown", function (e) {
    if (isStatic && currentView !== "ar") return;
    if (!isStatic && !document.getElementById("ar-screen")) return;

    if (responded) return;
    if (e.key >= "1" && e.key <= "9") {
      window.recordResponse(e.key);
    }
  });

  // Questionnaire conditional questions toggle (Shared logic)
  var initQuestionnaireConditionals = function () {
    var qForm = document.getElementById("q-form");
    if (!qForm) return;

    var updateConditionals = function () {
      var conditionals = qForm.querySelectorAll(".lab-conditional-wrapper");
      conditionals.forEach(function (wrapper) {
        var fieldName = wrapper.getAttribute("data-condition-field");
        var expectedValue = wrapper.getAttribute("data-condition-value");

        var inputs = qForm.querySelectorAll('[name="' + fieldName + '"]');
        var currentValue = "";
        inputs.forEach(function (input) {
          if (input.type === "radio" || input.type === "checkbox") {
            if (input.checked) currentValue = input.value;
          } else {
            currentValue = input.value;
          }
        });

        if (currentValue === expectedValue) {
          wrapper.style.display = "block";
        } else {
          wrapper.style.display = "none";
          wrapper.querySelectorAll("input").forEach(function (el) {
            if (el.type === "radio" || el.type === "checkbox") {
              el.checked = false;
            } else {
              el.value = "";
            }
          });
        }
      });
    };

    qForm.addEventListener("change", updateConditionals);
    updateConditionals();
  };

  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", initQuestionnaireConditionals);
  } else {
    initQuestionnaireConditionals();
  }

})();
