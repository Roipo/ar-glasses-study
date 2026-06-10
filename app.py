"""
AR Glasses User Study — Flask Backend
Serves the pretest questionnaire and the AR image viewer.
"""

import json
import os
import random
import uuid
from datetime import datetime
from pathlib import Path

import yaml
from flask import (Flask, jsonify, redirect, render_template, request,
                   send_from_directory, session, url_for)
from openpyxl import load_workbook

app = Flask(__name__)
app.secret_key = os.urandom(32)

# ── Paths ──────────────────────────────────────────────────────────────────────
BASE_DIR = Path(__file__).parent
IMAGES_DIR = BASE_DIR / "images"
RESULTS_DIR = BASE_DIR / "results"
DATA_FILE = BASE_DIR / "data.xlsx"
PRETEST_FILE = BASE_DIR / "pretest.yaml"

RESULTS_DIR.mkdir(exist_ok=True)

# ── Load data at startup ───────────────────────────────────────────────────────

def load_trials() -> list[dict]:
    """Load all rows from data.xlsx and return as a list of dicts."""
    wb = load_workbook(DATA_FILE, data_only=True)
    ws = wb.active
    headers = [cell.value for cell in ws[1]]
    rows = []
    for row in ws.iter_rows(min_row=2, values_only=True):
        if row[0] is None:
            continue
        entry = dict(zip(headers, row))
        # Normalise image filename: zero-pad to 4 digits
        img_no = int(entry["Image_No"])
        entry["image_file"] = f"{img_no:04d}.jpg"
        entry["Image_No"] = img_no
        # Ensure Final Text is a string
        entry["Final Text"] = str(entry["Final Text"]) if entry["Final Text"] is not None else ""
        rows.append(entry)
    return rows


def load_questionnaire() -> dict:
    """Load pretest.yaml."""
    with open(PRETEST_FILE, encoding="utf-8") as f:
        return yaml.safe_load(f)


ALL_TRIALS: list[dict] = load_trials()
QUESTIONNAIRE: dict = load_questionnaire()

# The app dynamically loads questionnaire sections directly from QUESTIONNAIRE in the route.



# ── Routes ─────────────────────────────────────────────────────────────────────

@app.route("/")
def welcome():
    """Welcome / landing screen."""
    session.clear()
    return render_template("welcome.html")


@app.route("/questionnaire", methods=["GET", "POST"])
def questionnaire():
    """Show (GET) or save (POST) the pretest questionnaire section by section."""
    if "questionnaire_answers" not in session:
        session["questionnaire_answers"] = {}
    if "current_section_index" not in session:
        session["current_section_index"] = 0

    sections = QUESTIONNAIRE["questionnaire"]["sections"]
    current_idx = session["current_section_index"]

    if request.method == "POST":
        # Check if Back button was clicked
        if request.form.get("submit_action") == "back":
            session["current_section_index"] = max(0, current_idx - 1)
            return redirect(url_for("questionnaire"))

        # Otherwise, process the current section's answers
        section = sections[current_idx]
        for q in section["questions"]:
            q_id = q["id"]
            q_type = q["type"]

            # Evaluate condition client-side, but server-side we still check it
            if "condition" in q:
                # e.g., "hospitalized_recently == 'כן'"
                cond_parts = q["condition"].split("==")
                cond_field = cond_parts[0].strip()
                cond_val = cond_parts[1].strip().strip("'").strip('"')
                
                prev_ans = session["questionnaire_answers"].get(cond_field)
                if prev_ans != cond_val:
                    if q_id in session["questionnaire_answers"]:
                        del session["questionnaire_answers"][q_id]
                    continue

            if q_type == "multiple_choice":
                answers = request.form.getlist(q_id)
                session["questionnaire_answers"][q_id] = answers
            elif q_type in ("matrix_single_choice", "matrix_scale"):
                matrix_answers = {}
                for idx_item, item in enumerate(q["items"]):
                    val = request.form.get(f"{q_id}_{idx_item}")
                    if val is not None:
                        matrix_answers[item] = val
                session["questionnaire_answers"][q_id] = matrix_answers
            else:
                val = request.form.get(q_id)
                if val is not None:
                    if q_type == "number":
                        try:
                            val = int(val)
                        except ValueError:
                            pass
                    session["questionnaire_answers"][q_id] = val

        # Advance to next section or complete
        next_idx = current_idx + 1
        if next_idx >= len(sections):
            # Save the full results and start AR trials
            session["questionnaire"] = session["questionnaire_answers"]
            trial_order = list(range(len(ALL_TRIALS)))
            random.shuffle(trial_order)
            session["session_id"] = str(uuid.uuid4())
            session["started_at"] = datetime.now().isoformat()
            session["trial_order"] = trial_order
            session["trial_index"] = 0
            session["trials"] = []
            return redirect(url_for("ar_view"))
        else:
            session["current_section_index"] = next_idx
            return redirect(url_for("questionnaire"))

    if current_idx >= len(sections):
        session["current_section_index"] = 0
        current_idx = 0

    return render_template(
        "questionnaire.html",
        section=sections[current_idx],
        section_index=current_idx + 1,
        total_sections=len(sections),
    )


@app.route("/skip_questionnaire")
def skip_questionnaire():
    """Bypass the questionnaire and start the AR trials directly."""
    session["questionnaire"] = {}
    trial_order = list(range(len(ALL_TRIALS)))
    random.shuffle(trial_order)
    session["session_id"] = str(uuid.uuid4())
    session["started_at"] = datetime.now().isoformat()
    session["trial_order"] = trial_order
    session["trial_index"] = 0
    session["trials"] = []
    return redirect(url_for("ar_view"))


@app.route("/ar")
def ar_view():
    """Display the current trial image + AR overlay."""
    if "trial_order" not in session:
        return redirect(url_for("welcome"))

    idx = session.get("trial_index", 0)
    order = session["trial_order"]

    if idx >= len(order):
        return redirect(url_for("done"))

    trial = ALL_TRIALS[order[idx]]
    total = len(order)

    return render_template(
        "ar_view.html",
        trial=trial,
        trial_index=idx + 1,
        total=total,
    )


@app.route("/next", methods=["POST"])
def next_trial():
    """Record response, advance trial, return next trial data as JSON.

    Returns a JSON object with either:
      {done: true, redirect: '/done'}       — when all trials are finished
      {done: false, trial: {...}, progress} — next trial data for in-place update
    """
    if "trial_order" not in session:
        return jsonify({"done": True, "redirect": url_for("welcome")}), 200

    data = request.get_json(silent=True) or {}
    response = data.get("response", "")
    response_time_ms = data.get("response_time_ms", 0)

    idx = session["trial_index"]
    order = session["trial_order"]
    trial = ALL_TRIALS[order[idx]]

    # Record this trial
    record = {
        "trial_index": idx + 1,
        "image_no": trial["Image_No"],
        "food_name": trial.get("name", ""),
        "final_text": trial["Final Text"],
        "question_type": trial.get("Question", ""),
        "response": response,
        "response_time_ms": response_time_ms,
    }
    trials = session.get("trials", [])
    trials.append(record)
    session["trials"] = trials
    session["trial_index"] = idx + 1

    next_idx = idx + 1
    total = len(order)

    if next_idx >= total:
        _save_session()
        return jsonify({"done": True, "redirect": url_for("done")}), 200

    # Return next trial data so the frontend can update in-place
    next_trial_data = ALL_TRIALS[order[next_idx]]
    return jsonify({
        "done": False,
        "trial_index": next_idx + 1,
        "total": total,
        "image_url": url_for("serve_image", filename=next_trial_data["image_file"]),
        "final_text": next_trial_data["Final Text"],
        "food_name": next_trial_data.get("name", ""),
        "progress_pct": round((next_idx + 1) / total * 100, 1),
    }), 200


@app.route("/finish", methods=["POST"])
def finish_early():
    """Allow researcher to end the session early."""
    _save_session()
    return jsonify({"redirect": url_for("done")}), 200


@app.route("/done")
def done():
    """Thank-you / completion screen."""
    completed = len(session.get("trials", []))
    total = len(session.get("trial_order", ALL_TRIALS))
    session_id = session.get("session_id", "")
    return render_template("done.html", completed=completed, total=total, session_id=session_id)


@app.route("/images/<path:filename>")
def serve_image(filename):
    """Serve food images."""
    return send_from_directory(IMAGES_DIR, filename)


# ── Helpers ────────────────────────────────────────────────────────────────────

def _save_session():
    """Persist the current session to a JSON file in results/."""
    sid = session.get("session_id", str(uuid.uuid4()))
    payload = {
        "session_id": sid,
        "timestamp": session.get("started_at", datetime.now().isoformat()),
        "saved_at": datetime.now().isoformat(),
        "questionnaire": session.get("questionnaire", {}),
        "trials": session.get("trials", []),
    }
    out_path = RESULTS_DIR / f"session_{sid}.json"
    with open(out_path, "w", encoding="utf-8") as f:
        json.dump(payload, f, ensure_ascii=False, indent=2)


if __name__ == "__main__":
    app.run(debug=True, port=5000)
