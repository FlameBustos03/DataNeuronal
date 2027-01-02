import os
import sys

# Allow `from indicators...` / `from analysis...` like app.py
BACKEND = os.path.abspath(os.path.join(os.path.dirname(__file__), '..'))
if BACKEND not in sys.path:
    sys.path.insert(0, BACKEND)

# Provide a random test-only key for existing tests that import the application.
if not os.environ.get("SECRET_KEY"):
    import secrets
    os.environ["SECRET_KEY"] = secrets.token_hex(32)
