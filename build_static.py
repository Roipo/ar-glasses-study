import json
from pathlib import Path
from jinja2 import Environment, FileSystemLoader

# Import directly from app.py to avoid code duplication
from app import load_trials, load_questionnaire

# Paths
BASE_DIR = Path(__file__).parent
OUTPUT_HTML = BASE_DIR / "index.html"
TEMPLATES_DIR = BASE_DIR / "templates"

def mock_url_for(endpoint, **values):
    """Mocks Flask's url_for for local static asset loading."""
    if endpoint == 'static':
        return f"static/{values.get('filename')}"
    elif endpoint == 'serve_image':
        return f"images/{values.get('filename')}"
    return values.get('filename', '')

def build():
    print("Loading trials from app.py...")
    trials = load_trials()
    total_images = len(trials)
    
    print("Loading questionnaire from app.py...")
    questionnaire = load_questionnaire()
    
    trials_json = json.dumps(trials, ensure_ascii=False, indent=2)
    questionnaire_json = json.dumps(questionnaire, ensure_ascii=False, indent=2)
    
    # Initialize Jinja2 Environment pointing to templates folder
    env = Environment(loader=FileSystemLoader(str(TEMPLATES_DIR)))
    
    # Render the main static SPA template directly, passing all required context variables
    print("Compiling static_spa.html...")
    spa_template = env.get_template("static_spa.html")
    
    html_content = spa_template.render(
        is_static=True,
        total_images=total_images,
        total_sections=len(questionnaire['questionnaire']['sections']),
        all_sections=questionnaire['questionnaire']['sections'],
        trials_json=trials_json,
        questionnaire_json=questionnaire_json,
        url_for=mock_url_for
    )
    
    # Write to output file
    with open(OUTPUT_HTML, "w", encoding="utf-8") as f:
        f.write(html_content)
        
    print("Successfully built static index.html from source templates!")

if __name__ == "__main__":
    build()
