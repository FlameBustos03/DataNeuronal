"""Regression tests for BT-2027-004 (path traversal & CORS) and BT-2027-010 (XXE & NaN/Inf floats)."""

from __future__ import annotations

import http.client
import socketserver
import sys
import threading
from pathlib import Path

import pytest
from defusedxml.common import EntitiesForbidden

REPO_ROOT = Path(__file__).resolve().parents[2]
if str(REPO_ROOT) not in sys.path:
    sys.path.insert(0, str(REPO_ROOT))
BACKEND_ROOT = REPO_ROOT / "backend"
if str(BACKEND_ROOT) not in sys.path:
    sys.path.insert(0, str(BACKEND_ROOT))

import server as frontend_server
from fear.ingest.xml_safe import parse_xml
from input_validation import parse_finite_float


# --- BT-2027-004: Path traversal & wildcard CORS removal ---
def test_bt_2027_004_resolve_static_path_blocks_traversal(tmp_path):
    public_dir = tmp_path / "public"
    public_dir.mkdir()
    (public_dir / "index.html").write_text("<html>ok</html>", encoding="utf-8")
    (tmp_path / "secret.env").write_text("SECRET=1", encoding="utf-8")

    # Symlink escaping public_dir
    escape_link = public_dir / "escape.env"
    escape_link.symlink_to(tmp_path / "secret.env")

    assert frontend_server.resolve_static_path("/index.html", public_dir) == (public_dir / "index.html").resolve()
    assert frontend_server.resolve_static_path("/../secret.env", public_dir) is None
    assert frontend_server.resolve_static_path("/%2e%2e/secret.env", public_dir) is None
    assert frontend_server.resolve_static_path("/..\\secret.env", public_dir) is None
    assert frontend_server.resolve_static_path("/escape.env", public_dir) is None
    assert frontend_server.resolve_static_path("/index.html%00.png", public_dir) is None


def test_bt_2027_004_http_server_blocks_traversal_and_omits_wildcard_acao(tmp_path, monkeypatch):
    public_dir = tmp_path / "public"
    public_dir.mkdir()
    (public_dir / "index.html").write_text("<html>ok</html>", encoding="utf-8")
    (tmp_path / ".env").write_text("SECRET=topsecret", encoding="utf-8")
    monkeypatch.setattr(frontend_server, "PUBLIC_DIR", public_dir)

    httpd = socketserver.TCPServer(("127.0.0.1", 0), frontend_server.ProxyHandler)
    port = httpd.server_address[1]
    t = threading.Thread(target=httpd.serve_forever, daemon=True)
    t.start()
    try:
        conn = http.client.HTTPConnection("127.0.0.1", port, timeout=5)
        conn.request("GET", "/../.env")
        resp = conn.getresponse()
        body = resp.read()
        assert resp.status == 403
        assert b"topsecret" not in body
        assert resp.getheader("Access-Control-Allow-Origin") is None
        conn.close()

        conn = http.client.HTTPConnection("127.0.0.1", port, timeout=5)
        conn.request("GET", "/index.html")
        resp = conn.getresponse()
        body = resp.read()
        assert resp.status == 200
        assert b"ok" in body
        assert resp.getheader("Access-Control-Allow-Origin") is None
        conn.close()
    finally:
        httpd.shutdown()
        httpd.server_close()


# --- BT-2027-010: Safe XML parsing (defusedxml) & finite float validation ---
def test_bt_2027_010_parse_xml_rejects_xxe_entities():
    xxe = b"""<?xml version="1.0"?>
    <!DOCTYPE foo [ <!ENTITY xxe SYSTEM "file:///etc/passwd"> ]>
    <rss><channel><item><title>&xxe;</title></item></channel></rss>"""
    with pytest.raises(EntitiesForbidden):
        parse_xml(xxe)


def test_bt_2027_010_parse_finite_float_rejects_nan_infinity_and_out_of_range():
    assert parse_finite_float(None, 10.0, min_val=0.0, max_val=100.0) == 10.0
    assert parse_finite_float("12.5", 10.0, min_val=0.0, max_val=100.0) == 12.5

    for bad in ["nan", "NaN", "inf", "-inf", "Infinity", "-Infinity", "abc", "-1", "101"]:
        with pytest.raises(ValueError):
            parse_finite_float(bad, 10.0, min_val=0.0, max_val=100.0, name="cost_bps")
