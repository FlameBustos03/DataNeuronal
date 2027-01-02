"""Flask signing-key configuration."""

import logging
import os
import secrets
from collections import OrderedDict

# Known public values that must never be used to sign data.
_PUBLIC_KEYS = {
    "dev-secret-key-change-in-production",
    "your-secret-key-change-in-production",
    "changeme",
    "change-me",
}


def _is_development():
    # Development must be explicit. Conflicting environment settings fail closed.
    modes = [
        os.environ[name].strip().lower()
        for name in ("FLASK_ENV", "APP_ENV")
        if name in os.environ
    ]
    return bool(modes) and all(mode in ("development", "dev") for mode in modes)


def load_secret_key():
    configured = os.environ.get("SECRET_KEY", "")
    if configured.strip():
        if configured.strip().lower() in _PUBLIC_KEYS and not _is_development():
            raise RuntimeError(
                "SECRET_KEY is a known placeholder. Generate a new key with: "
                "python -c \"import secrets; print(secrets.token_hex(32))\""
            )
        return configured
    if _is_development():
        logging.getLogger(__name__).warning(
            "SECRET_KEY is unset; using a random per-process key for development only."
        )
        return secrets.token_hex(32)
    raise RuntimeError(
        "SECRET_KEY is required. Set it in the backend process environment "
        "(.env files are not loaded automatically). For local development only, "
        "set FLASK_ENV=development to use a random per-process key."
    )
