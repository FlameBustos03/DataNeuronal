"""Shared reader for the local OpenBB 5 API on 127.0.0.1:6900.

Flask caches normalized panels. This module never invents prices and
never treats a delayed or context feed as the live Binance tape.
"""

import os

import requests

from data.panel_guard import upstream_slot

OPENBB_BASE = os.environ.get('OPENBB_API_URL', 'http://127.0.0.1:6900').rstrip('/')
REQUEST_TIMEOUT = 40


def num(value):
    if value is None or value == '':
        return None
    try:
        number = float(value)
    except (TypeError, ValueError):
        return None
    if number != number:
        return None
    return number


def read(path, params=None, timeout=None):
    with upstream_slot():
        response = requests.get(
            f'{OPENBB_BASE}{path}',
            params=params or {},
            timeout=timeout or REQUEST_TIMEOUT,
        )
    response.raise_for_status()
    body = response.json()
    if isinstance(body, dict) and 'results' in body:
        return body.get('results')
    return body


def rows(path, params=None, timeout=None):
    payload = read(path, params, timeout=timeout)
    if isinstance(payload, list):
        return payload
    return []


def section_error(exc):
    if isinstance(exc, requests.HTTPError) and exc.response is not None:
        detail = ''
        try:
            detail = str((exc.response.json() or {}).get('detail') or '')
        except ValueError:
            detail = ''
        if 'Missing credential' in detail or 'eia_api_key' in detail:
            return 'Falta la clave de EIA en el proceso de OpenBB.'
        return f'OpenBB respondió {exc.response.status_code}.'
    if isinstance(exc, requests.Timeout):
        return 'OpenBB tardó demasiado en responder.'
    if isinstance(exc, requests.RequestException):
        return 'OpenBB no respondió en el puerto 6900.'
    return 'No se pudo leer esta serie.'


def reachable():
    try:
        response = requests.get(f'{OPENBB_BASE}/docs', timeout=3)
        return response.status_code < 500
    except requests.RequestException:
        return False
