import json
from pathlib import Path
import yaml
from openpyxl import load_workbook

# Paths
BASE_DIR = Path(__file__).parent
DATA_FILE = BASE_DIR / "data.xlsx"
PRETEST_FILE = BASE_DIR / "pretest.yaml"
OUTPUT_HTML = BASE_DIR / "index.html"

def load_trials() -> list[dict]:
    wb = load_workbook(DATA_FILE, data_only=True)
    ws = wb.active
    headers = [cell.value for cell in ws[1]]
    rows = []
    for row in ws.iter_rows(min_row=2, values_only=True):
        if row[0] is None:
            continue
        entry = dict(zip(headers, row))
        img_no = int(entry["Image_No"])
        entry["image_file"] = f"{img_no:04d}.jpg"
        entry["Image_No"] = img_no
        entry["Final Text"] = str(entry["Final Text"]) if entry["Final Text"] is not None else ""
        # Keep name clean for JS
        if "name" not in entry and "Food_Name" in entry:
            entry["name"] = entry["Food_Name"]
        elif "name" not in entry and "Food" in entry:
            entry["name"] = entry["Food"]
        elif "name" not in entry:
            entry["name"] = f"מנה {img_no}"
        rows.append(entry)
    return rows

def load_questionnaire() -> dict:
    with open(PRETEST_FILE, encoding="utf-8") as f:
        return yaml.safe_load(f)

def build():
    print("Loading trials...")
    trials = load_trials()
    
    print("Loading questionnaire...")
    questionnaire = load_questionnaire()
    
    trials_json = json.dumps(trials, ensure_ascii=False, indent=2)
    questionnaire_json = json.dumps(questionnaire, ensure_ascii=False, indent=2)
    
    html_template = f"""<!DOCTYPE html>
<html lang="he" dir="rtl">
<head>
  <meta charset="UTF-8">
  <meta name="viewport" content="width=device-width, initial-scale=1.0">
  <title>מחקר משקפי AR — מוקאפ סטטי</title>
  <meta name="description" content="מחקר חווית משתמש למשקפי מציאות רבודה">
  <!-- Google Fonts -->
  <link rel="preconnect" href="https://fonts.googleapis.com">
  <link rel="preconnect" href="https://fonts.gstatic.com" crossorigin>
  <link href="https://fonts.googleapis.com/css2?family=Heebo:wght@300;400;500;700&family=Orbitron:wght@400;600;800&family=Rajdhani:wght@400;600&display=swap" rel="stylesheet">
  <link rel="stylesheet" href="static/style.css">
  
  <!-- Three.js CDN -->
  <script src="https://cdn.jsdelivr.net/npm/three@0.128.0/build/three.min.js"></script>
  <script src="https://cdn.jsdelivr.net/npm/three@0.128.0/examples/js/controls/OrbitControls.js"></script>
  
  <style>
    .hidden-view {{ display: none !important; }}
  </style>
</head>
<body class="lab-theme">

  <!-- ── 1. WELCOME SCREEN ── -->
  <div id="welcome-screen" class="lab-container">
    <h1>מחקר חווית משקפי מציאות רבודה</h1>
    <p>
      ברוך הבא למחקר חווית המשתמש של משקפי ה-AR.<br>
      המחקר כולל שאלון קצר ואז צפייה בתמונות עם הצגת מידע.
    </p>
    <ul class="lab-details">
      <li>משך המחקר: כ-15 דקות</li>
      <li>תוכן: <span class="total-images-placeholder">34</span> תמונות</li>
      <li>פרטיות: אנונימי לחלוטין</li>
    </ul>
    <div class="lab-actions">
      <button class="lab-btn" onclick="startStudy()">התחל מחקר</button>
      <button class="lab-btn lab-btn-secondary" onclick="skipToAR()" style="margin-right: 10px;">דלג על השאלון</button>
    </div>
    <p class="lab-note">
      השתתפותך בלתי אפשרית מבלי הסכמתך. תוכל להפסיק בכל עת.
    </p>
  </div>

  <!-- ── 2. QUESTIONNAIRE SCREEN ── -->
  <div id="questionnaire-screen" class="lab-container hidden-view">
    <div class="lab-header">
      <span class="lab-subtitle" id="q-section-title">פרק 1 מתוך 6</span>
      <span class="lab-progress" id="q-progress-label">פרק 1 מתוך 6</span>
    </div>
    <form id="q-form" onsubmit="handleQuestionnaireSubmit(event)" class="lab-form">
      <div class="lab-questions-list" id="q-questions-container">
        <!-- Rendered dynamically by JS -->
      </div>
      <div class="lab-footer">
        <div class="lab-button-row">
          <button type="button" id="q-back-btn" onclick="prevSection()" class="lab-btn lab-btn-secondary">חזור</button>
          <button type="submit" class="lab-btn">המשך</button>
          <button type="button" class="lab-btn lab-btn-secondary" onclick="skipToAR()" style="margin-right: auto;">דלג על השאלון</button>
        </div>
        <p class="lab-note">
          לאחר השאלון תצפה ב-<span class="total-images-placeholder">34</span> תמונות עם מידע ממשקפי ה-AR
        </p>
      </div>
    </form>
  </div>

  <!-- ── 3. AR VIEW SCREEN ── -->
  <div id="ar-view-screen" class="ar-split-screen hide-3d hidden-view" style="direction: ltr;">
    
    <!-- LEFT PANEL -->
    <div class="ar-left-panel">
      <div class="panel-label">📷 מסך המחשב</div>
      <img src="" alt="" class="ar-food-img-plain" id="ar-food-img" draggable="false">

      <!-- AR HUD text box -->
      <div class="glasses-ar-hud" id="ar-hud">
        <div class="glasses-ar-inner">
          <div class="glasses-ar-message" id="ar-hud-message" dir="rtl"></div>
          <div class="glasses-ar-sub" id="ar-hud-sub"></div>
        </div>
      </div>

      <!-- RESPONSE AREA -->
      <div class="ar-response-area" id="ar-response-area">
        <p class="ar-response-prompt" dir="rtl">עד כמה סביר שתזמין מנה זו? (1 = בכלל לא, 9 = מאוד)</p>
        <div class="ar-response-btns" id="ar-btns-container">
          <!-- 1-9 buttons rendered dynamically -->
        </div>
      </div>

      <!-- End Early -->
      <button class="btn-end-early" onclick="finishEarly()">
        ⏹ סיים מוקדם
      </button>

      <!-- Toggle 3D View -->
      <button class="btn-toggle-3d off" id="btn-toggle-3d" onclick="toggle3DView()">
        🕶 תצוגת תלת-ממד: כבויה
      </button>

      <!-- Progress bar -->
      <div class="ar-progress-bar-container" aria-label="התקדמות">
        <div class="ar-progress-bar-fill" id="ar-progress-fill"></div>
      </div>

      <!-- Transition flash overlay -->
      <div class="ar-transition" id="ar-transition" aria-hidden="true"></div>
    </div>

    <!-- Divider -->
    <div class="ar-panel-divider" aria-hidden="true"></div>

    <!-- RIGHT PANEL -->
    <div class="ar-right-panel" id="ar-right-panel">
      <div class="panel-label">👓 מבט דרך המשקפיים</div>
      <canvas id="three-canvas"></canvas>
      <div class="glasses-overlay">
        <script>
          var GLASS_CFG = {{ x: 200, y: 100, rx: 22, rimWidth: 8, armY: 200, vignette: 0.22 }};
        </script>
        <svg class="glasses-svg" id="glasses-svg" viewBox="0 0 800 480" preserveAspectRatio="xMidYMid slice" aria-hidden="true" xmlns="http://www.w3.org/2000/svg"></svg>
        <script>
          /* Auto-generates the glasses SVG from GLASS_CFG */
          (function (g) {{
            var W = 800, H = 480;
            var lx = g.x, ly = g.y;
            var lw = W - 2 * lx;
            var lh = H - 2 * ly;
            var rx = g.rx;
            var rw = g.rimWidth;
            var ay = g.armY;
            var hi = Math.round(rw / 2 + 1);

            document.getElementById("glasses-svg").innerHTML = [
              "<defs>",
              '  <linearGradient id="rimGrad" x1="0%" y1="0%" x2="0%" y2="100%">',
              '    <stop offset="0%"   stop-color="#c8c8c8"/>',
              '    <stop offset="30%"  stop-color="#e8e8e8"/>',
              '    <stop offset="65%"  stop-color="#909090"/>',
              '    <stop offset="100%" stop-color="#484848"/>',
              "  </linearGradient>",
              '  <linearGradient id="templeGrad" x1="0%" y1="0%" x2="100%" y2="0%">',
              '    <stop offset="0%"   stop-color="#a0a0a0"/>',
              '    <stop offset="100%" stop-color="#383838"/>',
              "  </linearGradient>",
              '  <linearGradient id="stubGrad" x1="100%" y1="0%" x2="0%" y2="0%">',
              '    <stop offset="0%"   stop-color="#909090"/>',
              '    <stop offset="100%" stop-color="#303030"/>',
              "  </linearGradient>",
              '  <filter id="rimShadow" x="-4%" y="-4%" width="108%" height="108%">',
              '    <feDropShadow dx="0" dy="3" stdDeviation="4" flood-color="rgba(0,0,0,0.7)"/>',
              "  </filter>",
              '  <filter id="lensGlow" x="-2%" y="-2%" width="104%" height="104%">',
              '    <feGaussianBlur stdDeviation="2.5" result="blur"/>',
              '    <feMerge><feMergeNode in="blur"/><feMergeNode in="SourceGraphic"/></feMerge>',
              "  </filter>",
              '  <mask id="lensMask">',
              '    <rect width="' + W + '" height="' + H + '" fill="white"/>',
              '    <rect x="' + lx + '" y="' + ly + '" width="' + lw + '" height="' + lh + '" rx="' + rx + '" fill="black"/>',
              "  </mask>",
              "</defs>",
              '<rect width="' + W + '" height="' + H + '" fill="rgba(0,0,0,' + g.vignette + ')" mask="url(#lensMask)"/>',
              '<rect x="' + lx + '" y="' + ly + '" width="' + lw + '" height="' + lh + '" rx="' + rx + '" fill="rgba(60,140,255,0.025)"/>',
              '<rect x="' + lx + '" y="' + ly + '" width="' + lw + '" height="' + lh + '" rx="' + rx + '" fill="none" stroke="url(#rimGrad)" stroke-width="' + rw + '" filter="url(#rimShadow)"/>',
              '<rect x="' + (lx + hi) + '" y="' + (ly + hi) + '" width="' + (lw - 2 * hi) + '" height="' + (lh - 2 * hi) + '" rx="' + Math.max(rx - hi, 0) + '" fill="none" stroke="rgba(255,255,255,0.12)" stroke-width="1.5"/>',
              '<line x1="' + (lx + lw) + '" y1="' + ay + '" x2="' + W + '" y2="' + (ay - 4) + '" stroke="url(#templeGrad)" stroke-width="11" stroke-linecap="round"/>',
              '<circle cx="' + (lx + lw - 2) + '" cy="' + ay + '" r="5" fill="#999" stroke="#555" stroke-width="1.5"/>',
              '<line x1="' + lx + '" y1="' + ay + '" x2="0" y2="' + (ay - 4) + '" stroke="url(#stubGrad)" stroke-width="9" stroke-linecap="round"/>',
              '<circle cx="' + (lx + 2) + '" cy="' + ay + '" r="4" fill="#888" stroke="#444" stroke-width="1.5"/>',
              '<path d="M' + (lx + 30) + ' ' + (ly + 16) + ' Q' + (lx + 186) + ' ' + (ly + 6) + ' ' + (lx + 346) + ' ' + (ly + 12) + '" stroke="rgba(255,255,255,0.18)" stroke-width="3" fill="none" stroke-linecap="round"/>',
              '<path d="M' + (lx + Math.round(lw * 0.5)) + ' ' + ly + ' Q' + (lx + Math.round(lw * 0.85)) + ' ' + (ly - 4) + ' ' + (lx + lw) + ' ' + ly + '" stroke="rgba(0,220,255,0.7)" stroke-width="2.5" fill="none" stroke-linecap="round" filter="url(#lensGlow)"/>',
              '<text x="' + (lx + lw - 9) + '" y="' + (ly + 24) + '" font-family="\'Orbitron\', monospace" font-size="11" fill="rgba(0,210,255,0.85)" text-anchor="end" letter-spacing="1.5">AR \u25CF</text>',
              _corner(lx + 12, ly + 14, lx + 34, ly + 14, lx + 12, ly + 36),
              _corner(lx + lw - 12, ly + 14, lx + lw - 34, ly + 14, lx + lw - 12, ly + 36),
              _corner(lx + 12, ly + lh - 14, lx + 34, ly + lh - 14, lx + 12, ly + lh - 36),
              _corner(lx + lw - 12, ly + lh - 14, lx + lw - 34, ly + lh - 14, lx + lw - 12, ly + lh - 36),
              '<text x="' + (W / 2) + '" y="' + (H - 11) + '" font-family="\'Orbitron\', monospace" font-size="9" fill="rgba(0,180,255,0.35)" text-anchor="middle" letter-spacing="2">DRAG TO ROTATE \u2022 SCROLL TO ZOOM</text>',
            ].join("\n");

            function _corner(ex, ey, ax, ay, bx, by) {{
              return '<path d="M' + ax + ' ' + ay + ' L' + ex + ' ' + ey + ' L' + bx + ' ' + by + '" stroke="rgba(0,200,255,0.45)" stroke-width="2" fill="none" stroke-linecap="round" stroke-linejoin="round"/>';
            }}
          }})(GLASS_CFG);
        </script>
        
        <!-- AR HUD text box placeholder for Three.js view -->
        <!-- moved dynamically between panels -->
      </div>
    </div>

  </div>

  <!-- ── 4. DONE SCREEN ── -->
  <div id="done-screen" class="lab-container hidden-view">
    <h1>תודה רבה!</h1>
    <p>השתתפותך במחקר הושלמה בהצלחה.</p>
    <div class="lab-stats">
      <p>תמונות נצפו: <strong id="stats-completed">0</strong> מתוך <strong id="stats-total">0</strong></p>
    </div>
    <p class="lab-note">
      התוצאות הוצגו בדפדפן. תוכל לסגור דף זה.
    </p>
    <div class="lab-actions">
      <button class="lab-btn" onclick="restartStudy()">התחל סשן חדש</button>
    </div>
  </div>

  <!-- ── DATA FOR MOCKUP ── -->
  <script>
    const QUESTIONNAIRE = {questionnaire_json};
    const ALL_TRIALS = {trials_json};
    window.FOOD_IMAGE_URL = "";
  </script>
  <script src="static/static_app.js"></script>
  <script src="static/scene3d.js"></script>
</body>
</html>
"""
    
    with open(OUTPUT_HTML, "w", encoding="utf-8") as f:
        f.write(html_template)
    
    print("Static index.html generated successfully!")

if __name__ == "__main__":
    build()
