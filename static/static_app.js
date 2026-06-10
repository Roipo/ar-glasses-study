/**
 * static_app.js — Client-side SPA controller for the static mockup.
 * Emulates the Flask backend completely in the browser.
 */
(function () {
  "use strict";

  // State
  let currentView = "welcome"; // welcome, questionnaire, ar, done
  let currentSectionIndex = 0;
  let questionnaireAnswers = {};
  let trialIndex = 0;
  let trialOrder = [];
  let trialsResults = [];
  let responded = false;
  let trialStartTime = Date.now();

  // DOM elements
  const welcomeScreen = document.getElementById("welcome-screen");
  const questionnaireScreen = document.getElementById("questionnaire-screen");
  const arViewScreen = document.getElementById("ar-view-screen");
  const doneScreen = document.getElementById("done-screen");

  const qProgressLabel = document.getElementById("q-progress-label");
  const qSectionTitle = document.getElementById("q-section-title");
  const qQuestionsContainer = document.getElementById("q-questions-container");
  const qBackBtn = document.getElementById("q-back-btn");

  const foodImg = document.getElementById("ar-food-img");
  const hudMessage = document.getElementById("ar-hud-message");
  const hudSub = document.getElementById("ar-hud-sub");
  const arBtnsContainer = document.getElementById("ar-btns-container");
  const progressFill = document.getElementById("ar-progress-fill");
  const arTransition = document.getElementById("ar-transition");

  const statsCompleted = document.getElementById("stats-completed");
  const statsTotal = document.getElementById("stats-total");

  // Initial setup
  window.addEventListener("DOMContentLoaded", () => {
    // Set total count in placeholders
    document.querySelectorAll(".total-images-placeholder").forEach(el => {
      el.textContent = ALL_TRIALS.length;
    });

    // Populate 1-9 buttons in AR screen
    if (arBtnsContainer) {
      arBtnsContainer.innerHTML = "";
      for (let i = 1; i <= 9; i++) {
        const btn = document.createElement("button");
        btn.className = "response-btn btn-scale-val";
        btn.innerHTML = `<span class="response-label">${i}</span>`;
        btn.onclick = () => recordResponse(i);
        arBtnsContainer.appendChild(btn);
      }
    }

    // Keyboard listener for AR view
    document.addEventListener("keydown", (e) => {
      if (currentView !== "ar" || responded) return;
      if (e.key >= "1" && e.key <= "9") {
        recordResponse(parseInt(e.key, 10));
      }
    });

    // Show initial view
    showView("welcome");
  });

  // Navigation
  window.startStudy = function () {
    currentSectionIndex = 0;
    questionnaireAnswers = {};
    showView("questionnaire");
    renderSection();
  };

  window.skipToAR = function () {
    // Generate randomized trial order
    trialOrder = [...Array(ALL_TRIALS.length).keys()];
    // Fisher-Yates shuffle
    for (let i = trialOrder.length - 1; i > 0; i--) {
      const j = Math.floor(Math.random() * (i + 1));
      [trialOrder[i], trialOrder[j]] = [trialOrder[j], trialOrder[i]];
    }

    trialIndex = 0;
    trialsResults = [];
    showView("ar");
    startAR();
  };

  window.finishStudy = function () {
    showView("done");
    if (statsCompleted) statsCompleted.textContent = trialsResults.length;
    if (statsTotal) statsTotal.textContent = ALL_TRIALS.length;
  };

  window.restartStudy = function () {
    showView("welcome");
  };

  // View Switcher
  function showView(view) {
    currentView = view;
    welcomeScreen.classList.add("hidden-view");
    questionnaireScreen.classList.add("hidden-view");
    arViewScreen.classList.add("hidden-view");
    doneScreen.classList.add("hidden-view");

    if (view === "welcome") {
      document.body.className = "lab-theme";
      welcomeScreen.classList.remove("hidden-view");
    } else if (view === "questionnaire") {
      document.body.className = "lab-theme";
      questionnaireScreen.classList.remove("hidden-view");
    } else if (view === "ar") {
      document.body.className = ""; // Remove lab-theme white background
      arViewScreen.classList.remove("hidden-view");
    } else if (view === "done") {
      document.body.className = "lab-theme";
      doneScreen.classList.remove("hidden-view");
    }
  }

  // Questionnaire logic
  function renderSection() {
    const sections = QUESTIONNAIRE.questionnaire.sections;
    const section = sections[currentSectionIndex];

    if (qSectionTitle) qSectionTitle.textContent = `פרק ${currentSectionIndex + 1} מתוך ${sections.length}: ${section.name}`;
    if (qProgressLabel) qProgressLabel.textContent = `פרק ${currentSectionIndex + 1} מתוך ${sections.length}`;
    if (qBackBtn) {
      if (currentSectionIndex > 0) {
        qBackBtn.style.display = "inline-block";
      } else {
        qBackBtn.style.display = "none";
      }
    }

    qQuestionsContainer.innerHTML = "";
    section.questions.forEach((q, idx) => {
      const wrapper = document.createElement("div");
      wrapper.className = "lab-question-wrapper";
      if (q.condition) {
        wrapper.className += " lab-conditional-wrapper";
        const condParts = q.condition.split("==");
        wrapper.setAttribute("data-condition-field", condParts[0].trim());
        wrapper.setAttribute("data-condition-value", condParts[1].trim().replace(/'/g, "").replace(/"/g, ""));
      }

      let inputHtml = "";
      if (q.type === "number") {
        inputHtml = `
          <div class="lab-input-group">
            <input type="number" id="${q.id}" name="${q.id}" class="lab-input" placeholder="הקלד מספר (אופציונלי)..." min="0" max="300" dir="ltr">
          </div>`;
      } else if (q.type === "text") {
        inputHtml = `
          <div class="lab-input-group">
            <input type="text" id="${q.id}" name="${q.id}" class="lab-input" placeholder="הקלד תשובה (אופציונלי)...">
          </div>`;
      } else if (q.type === "single_choice") {
        inputHtml = `<div class="lab-choices">`;
        q.options.forEach(opt => {
          inputHtml += `
            <label class="lab-choice-option">
              <input type="radio" name="${q.id}" value="${opt}">
              <span>${opt}</span>
            </label>`;
        });
        inputHtml += `</div>`;
      } else if (q.type === "multiple_choice") {
        inputHtml = `<div class="lab-choices">`;
        q.options.forEach(opt => {
          inputHtml += `
            <label class="lab-choice-option">
              <input type="checkbox" name="${q.id}" value="${opt}">
              <span>${opt}</span>
            </label>`;
        });
        inputHtml += `</div>`;
      } else if (q.type === "scale") {
        const min = parseInt(q.scale_definition.min, 10);
        const max = parseInt(q.scale_definition.max, 10);
        inputHtml = `<div class="lab-scale"><div class="lab-scale-options">`;
        for (let v = min; v <= max; v++) {
          inputHtml += `
            <label class="lab-scale-option">
              <input type="radio" name="${q.id}" value="${v}">
              <span class="lab-scale-val">${v}</span>
            </label>`;
        }
        inputHtml += `</div></div>`;
      } else if (q.type === "matrix_single_choice" || q.type === "matrix_scale") {
        inputHtml = `<table class="lab-matrix-table"><thead><tr><th></th>`;
        const options = q.type === "matrix_single_choice" ? q.options : [...Array(parseInt(q.scale_definition.max, 10) - parseInt(q.scale_definition.min, 10) + 1).keys()].map(x => x + parseInt(q.scale_definition.min, 10));
        options.forEach(opt => {
          inputHtml += `<th>${opt}</th>`;
        });
        inputHtml += `</tr></thead><tbody>`;
        q.items.forEach((item, itemIdx) => {
          inputHtml += `<tr><td class="lab-matrix-item-label">${item}</td>`;
          options.forEach(opt => {
            inputHtml += `<td><input type="radio" name="${q.id}_${itemIdx}" value="${opt}"></td>`;
          });
          inputHtml += `</tr>`;
        });
        inputHtml += `</tbody></table>`;
      }

      wrapper.innerHTML = `
        <div class="lab-question-num">שאלה ${currentSectionIndex + 1}.${idx + 1}</div>
        <h2 class="lab-question-text">${q.text}</h2>
        ${inputHtml}
      `;
      qQuestionsContainer.appendChild(wrapper);
    });

    // Bind change listeners for conditional questions
    const inputs = qQuestionsContainer.querySelectorAll("input");
    inputs.forEach(input => {
      input.addEventListener("change", updateConditionals);
    });

    updateConditionals();
  }

  function updateConditionals() {
    const conditionals = qQuestionsContainer.querySelectorAll(".lab-conditional-wrapper");
    conditionals.forEach(wrapper => {
      const fieldName = wrapper.getAttribute("data-condition-field");
      const expectedValue = wrapper.getAttribute("data-condition-value");

      const inputs = qQuestionsContainer.querySelectorAll(`[name="${fieldName}"]`);
      let currentValue = "";
      inputs.forEach(input => {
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
        wrapper.querySelectorAll("input").forEach(el => {
          if (el.type === "radio" || el.type === "checkbox") {
            el.checked = false;
          } else {
            el.value = "";
          }
        });
      }
    });
  }

  window.prevSection = function () {
    if (currentSectionIndex > 0) {
      currentSectionIndex--;
      renderSection();
    }
  };

  window.handleQuestionnaireSubmit = function (event) {
    event.preventDefault();

    const sections = QUESTIONNAIRE.questionnaire.sections;
    const section = sections[currentSectionIndex];

    // Read answers
    section.questions.forEach((q) => {
      // Evaluate condition
      if (q.condition) {
        const condParts = q.condition.split("==");
        const condField = condParts[0].trim();
        const condVal = condParts[1].trim().replace(/'/g, "").replace(/"/g, "");
        if (questionnaireAnswers[condField] !== condVal) {
          return;
        }
      }

      if (q.type === "multiple_choice") {
        const checked = [];
        qQuestionsContainer.querySelectorAll(`[name="${q.id}"]:checked`).forEach(input => {
          checked.push(input.value);
        });
        questionnaireAnswers[q.id] = checked;
      } else if (q.type === "matrix_single_choice" || q.type === "matrix_scale") {
        const answers = {};
        q.items.forEach((item, itemIdx) => {
          const checked = qQuestionsContainer.querySelector(`[name="${q.id}_${itemIdx}"]:checked`);
          if (checked) {
            answers[item] = checked.value;
          }
        });
        questionnaireAnswers[q.id] = answers;
      } else {
        const input = qQuestionsContainer.querySelector(`[name="${q.id}"]:checked`) || qQuestionsContainer.querySelector(`[name="${q.id}"]`);
        if (input) {
          questionnaireAnswers[q.id] = input.value;
        }
      }
    });

    if (currentSectionIndex + 1 < sections.length) {
      currentSectionIndex++;
      renderSection();
    } else {
      // End of questionnaire
      skipToAR();
    }
  };

  // AR Trial logic
  function startAR() {
    loadTrial();
  }

  function loadTrial() {
    responded = false;
    trialStartTime = Date.now();
    unlockButtons();

    const index = trialOrder[trialIndex];
    const trial = ALL_TRIALS[index];

    // Swap food image
    if (foodImg) {
      foodImg.src = "images/" + trial.image_file;
    }

    // Set texture inside the 3D scene (if 3D is active and function exposed)
    window.FOOD_IMAGE_URL = "images/" + trial.image_file;
    if (typeof window.updateSceneTexture === "function") {
      window.updateSceneTexture(window.FOOD_IMAGE_URL);
    }

    // Update HUD texts
    if (hudMessage) hudMessage.textContent = trial["Final Text"];
    if (hudSub) hudSub.textContent = trial.name;

    // Update progress bar
    if (progressFill) {
      progressFill.style.width = ((trialIndex + 1) / ALL_TRIALS.length * 100) + "%";
    }

    // Reveal HUD
    const hud = document.getElementById("ar-hud");
    const responseArea = document.getElementById("ar-response-area");
    if (hud) hud.classList.remove("visible");
    if (responseArea) responseArea.classList.remove("visible");

    setTimeout(() => {
      if (hud) hud.classList.add("visible");
      if (responseArea) responseArea.classList.add("visible");
    }, 1000);
  }

  function recordResponse(rating) {
    if (responded) return;
    responded = true;
    lockButtons();

    const elapsedMs = Date.now() - trialStartTime;
    const index = trialOrder[trialIndex];
    const trial = ALL_TRIALS[index];

    trialsResults.push({
      trial_index: trialIndex + 1,
      image_no: trial.Image_No,
      food_name: trial.name,
      final_text: trial["Final Text"],
      response: rating,
      response_time_ms: elapsedMs
    });

    // Flash screen transition
    if (arTransition) {
      arTransition.classList.add("flash");
    }

    setTimeout(() => {
      if (arTransition) arTransition.classList.remove("flash");

      trialIndex++;
      if (trialIndex >= ALL_TRIALS.length) {
        finishStudy();
      } else {
        loadTrial();
      }
    }, 400);
  }

  function lockButtons() {
    const btns = arBtnsContainer ? arBtnsContainer.querySelectorAll(".response-btn") : [];
    btns.forEach(btn => {
      btn.disabled = true;
      btn.style.opacity = "0.45";
    });
  }

  function unlockButtons() {
    const btns = arBtnsContainer ? arBtnsContainer.querySelectorAll(".response-btn") : [];
    btns.forEach(btn => {
      btn.disabled = false;
      btn.style.opacity = "";
    });
  }

  // Toggle 3D View
  window.toggle3DView = function () {
    const screen = document.getElementById("ar-screen");
    const btn = document.getElementById("btn-toggle-3d");
    const hud = document.getElementById("ar-hud");
    const leftPanel = document.querySelector(".ar-left-panel");
    const glassesOverlay = document.querySelector(".glasses-overlay");

    if (screen.classList.contains("hide-3d")) {
      screen.classList.remove("hide-3d");
      btn.innerHTML = "🕶 תצוגת תלת-ממד: פעילה";
      btn.classList.remove("off");

      if (hud && glassesOverlay) {
        glassesOverlay.appendChild(hud);
      }

      setTimeout(() => {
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

  // Skip / End early
  window.finishEarly = function () {
    finishStudy();
  };

})();
