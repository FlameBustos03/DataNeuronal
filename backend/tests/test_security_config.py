import os
import subprocess
import sys

import pytest

from security_config import load_secret_key

ROOT = os.path.dirname(os.path.dirname(os.path.dirname(os.path.abspath(__file__))))


@pytest.fixture(autouse=True)
def clean_env(monkeypatch):
    for name in ("SECRET_KEY", "FLASK_ENV", "APP_ENV"):
        monkeypatch.delenv(name, raising=False)


@pytest.mark.parametrize("mode", [None, "", "production", "staging", "testing", "unknown"])
@pytest.mark.parametrize("key", [None, "", "   "])
def test_missing_key_fails_closed_outside_development(monkeypatch, mode, key):
    if mode is not None:
        monkeypatch.setenv("FLASK_ENV", mode)
    if key is not None:
        monkeypatch.setenv("SECRET_KEY", key)
    with pytest.raises(RuntimeError, match="SECRET_KEY is required"):
        load_secret_key()


def test_debug_does_not_enable_development_fallback(monkeypatch):
    monkeypatch.setenv("FLASK_DEBUG", "1")
    with pytest.raises(RuntimeError, match="SECRET_KEY is required"):
        load_secret_key()


@pytest.mark.parametrize("envs", [
    {"FLASK_ENV": "development", "APP_ENV": "production"},
    {"FLASK_ENV": "production", "APP_ENV": "development"},
])
def test_conflicting_environments_fail_closed(monkeypatch, envs):
    for name, value in envs.items():
        monkeypatch.setenv(name, value)
    with pytest.raises(RuntimeError):
        load_secret_key()


@pytest.mark.parametrize("mode", ["development", "dev"])
def test_development_generates_random_key(monkeypatch, mode):
    monkeypatch.setenv("FLASK_ENV", mode)
    first = load_secret_key()
    second = load_secret_key()
    assert len(first) == 64
    assert first != second


def test_configured_key_is_used(monkeypatch):
    monkeypatch.setenv("SECRET_KEY", "configured-test-key-" + "x" * 32)
    assert load_secret_key() == "configured-test-key-" + "x" * 32


@pytest.mark.parametrize("key", [
    "dev-secret-key-change-in-production",
    "your-secret-key-change-in-production",
])
def test_public_placeholder_keys_are_rejected(monkeypatch, key):
    monkeypatch.setenv("SECRET_KEY", key)
    with pytest.raises(RuntimeError, match="known placeholder"):
        load_secret_key()


def _start(extra):
    env = dict(os.environ)
    for name in ("SECRET_KEY", "FLASK_ENV", "APP_ENV"):
        env.pop(name, None)
    env.update(extra)
    script = "import sys; sys.path.insert(0, 'backend'); import app; assert app.app.secret_key"
    return subprocess.run(
        [sys.executable, "-c", script], cwd=ROOT, env=env,
        capture_output=True, text=True, timeout=300,
    )


def test_app_startup_fails_without_key():
    proc = _start({})
    assert proc.returncode != 0
    assert "SECRET_KEY is required" in proc.stderr


def test_app_startup_succeeds_with_key():
    proc = _start({"SECRET_KEY": "configured-test-key-" + "x" * 32})
    assert proc.returncode == 0, proc.stderr[-2000:]


def test_app_startup_succeeds_in_development():
    proc = _start({"FLASK_ENV": "development"})
    assert proc.returncode == 0, proc.stderr[-2000:]
