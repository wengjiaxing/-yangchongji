"""WorkBuddy stdio MCP launcher for Game HUD & UI Advisor.

Sets PYTHONPATH to the bundled src/ so the package runs without `pip install -e`,
then starts the read-only stdio MCP server. No network access at runtime.
"""
import os
import sys

ROOT = os.path.dirname(os.path.abspath(__file__))
SRC = os.path.join(ROOT, "src")
sys.path.insert(0, SRC)
os.environ["PYTHONPATH"] = SRC + os.pathsep + os.environ.get("PYTHONPATH", "")

from game_hud_ui_advisor.server import main

if __name__ == "__main__":
    main()
