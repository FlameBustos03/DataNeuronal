from pathlib import Path

import pytest
from flask import Flask

from data.store.pit import PointInTimeStore
from fear.api import fear_bp, register_fear, reset_store_for_tests
from fear.ingest.gdelt import ingest_gkg_text
from fear.security import LIMITER

FIXTURE = Path(__file__).resolve().parent / "fixtures" / "gdelt" / "sample.gkg.tsv"


@pytest.fixture
def client(tmp_path, monkeypatch):
    store_path = tmp_path / "fear.sqlite"
    monkeypatch.setenv("FEAR_STORE_PATH", str(store_path))
    reset_store_for_tests()
    store = PointInTimeStore(store_path)
    ingest_gkg_text(
        store,
        FIXTURE.read_text(encoding="utf-8"),
        first_seen_at="2026-12-31T12:00:00Z",
        ingested_at="2026-12-31T12:00:00Z",
    )
    store.close()
    app = Flask(__name__)
    app.config["TESTING"] = True
    register_fear(app)
    LIMITER._hits.clear()
    with app.test_client() as test_client:
        yield test_client
    reset_store_for_tests()


def _assert_labeled(payload):
    assert payload["label"] in {"DAILY", "CONTEXT"}
    assert payload["label"] != "LIVE"
    assert payload["as_of"]
    assert "freshness_s" in payload
    assert payload["sources"] == ["gdelt_gkg"]
    assert payload["captured_at"]
    assert "disclaimer" in payload


def test_world_endpoint_returns_labeled_fixture_data(client):
    resp = client.get("/api/fear/world?date=2026-12-31&as_of=2026-12-31T23:59:59Z")
    assert resp.status_code == 200
    payload = resp.get_json()
    _assert_labeled(payload)
    isos = {row["iso"] for row in payload["countries"]}
    assert {"US", "MX", "EZ"} <= isos or {"US", "JP"} <= isos
    assert resp.headers["X-Content-Type-Options"] == "nosniff"
    assert resp.headers["X-Frame-Options"] == "DENY"
    assert resp.headers["Referrer-Policy"] == "no-referrer"


def test_country_and_topics_endpoints(client):
    country = client.get("/api/fear/country/MX?from=2026-12-28&to=2026-12-31&as_of=2026-12-31T23:59:59Z")
    topics = client.get("/api/fear/topics?iso=MX&date=2026-12-29&as_of=2026-12-31T23:59:59Z")
    assert country.status_code == 200
    assert topics.status_code == 200
    country_payload = country.get_json()
    topics_payload = topics.get_json()
    _assert_labeled(country_payload)
    _assert_labeled(topics_payload)
    assert country_payload["iso"] == "MX"
    assert any(point["n_docs"] >= 1 for point in country_payload["series"])
    tariff = next(row for row in topics_payload["topics"] if row["topic"] == "tariffs")
    assert tariff["n_docs"] == 1


def test_rejects_unknown_iso_topic_and_long_range(client):
    assert client.get("/api/fear/country/ZZ").status_code == 400
    assert client.get("/api/fear/world?topic=not_a_topic").status_code == 400
    long_range = client.get("/api/fear/country/US?from=2026-01-01&to=2026-12-31")
    assert long_range.status_code == 400
    body = long_range.get_json()
    assert body == {"error": "invalid request"}
    assert "Traceback" not in long_range.get_data(as_text=True)


def test_cors_allowlist_and_no_wildcard(client):
    allowed = client.get(
        "/api/fear/world?date=2026-12-31",
        headers={"Origin": "http://localhost:3000"},
    )
    denied = client.get(
        "/api/fear/world?date=2026-12-31",
        headers={"Origin": "https://evil.example"},
    )
    assert allowed.headers.get("Access-Control-Allow-Origin") == "http://localhost:3000"
    assert denied.headers.get("Access-Control-Allow-Origin") is None
    assert allowed.headers.get("Access-Control-Allow-Origin") != "*"


def test_rate_limit(client, monkeypatch):
    LIMITER.max_calls = 3
    LIMITER._hits.clear()
    codes = [client.get("/api/fear/topics?iso=US&date=2026-12-31").status_code for _ in range(4)]
    LIMITER.max_calls = 60
    assert codes[:3] == [200, 200, 200]
    assert codes[3] == 429


def test_no_write_methods(client):
    assert client.post("/api/fear/world").status_code in {405, 429}


def test_world_endpoint_recomputes_when_newer_raw_items_arrive(tmp_path, monkeypatch):
    store_path = tmp_path / "stale.sqlite"
    monkeypatch.setenv("FEAR_STORE_PATH", str(store_path))
    reset_store_for_tests()
    app = Flask(__name__)
    app.config["TESTING"] = True
    register_fear(app)
    LIMITER._hits.clear()

    with app.test_client() as test_client:
        # First query before any news is ingested
        first = test_client.get("/api/fear/world?date=2026-12-31&as_of=2026-12-31T10:00:00Z")
        assert first.status_code == 200
        first_payload = first.get_json()
        assert all(row["n_docs"] == 0 for row in first_payload["countries"])
        assert first_payload["as_of"] == "2026-12-31T10:00:00Z"

        # Ingest fixture items with a later first_seen_at
        store = PointInTimeStore(store_path)
        ingest_gkg_text(
            store,
            FIXTURE.read_text(encoding="utf-8"),
            first_seen_at="2026-12-31T12:00:00Z",
            ingested_at="2026-12-31T12:00:00Z",
        )
        store.close()

        # Second query at a later as_of must recompute and reflect the new items
        second = test_client.get("/api/fear/world?date=2026-12-31&as_of=2026-12-31T13:00:00Z")
        assert second.status_code == 200
        second_payload = second.get_json()
        assert sum(row["n_docs"] for row in second_payload["countries"]) > 0
        assert second_payload["as_of"] == "2026-12-31T13:00:00Z"
        assert second_payload["captured_at"] == "2026-12-31T12:00:00Z"

        # Earlier vintage must still be preserved (point-in-time history intact)
        replay = test_client.get("/api/fear/world?date=2026-12-31&as_of=2026-12-31T10:00:00Z")
        assert replay.status_code == 200
        replay_payload = replay.get_json()
        assert all(row["n_docs"] == 0 for row in replay_payload["countries"])
        assert replay_payload["as_of"] == "2026-12-31T10:00:00Z"

        # Query at an even later as_of with no new items reuses cached vintage and reports its as_of
        cached = test_client.get("/api/fear/world?date=2026-12-31&as_of=2026-12-31T14:00:00Z")
        assert cached.status_code == 200
        cached_payload = cached.get_json()
        assert cached_payload["as_of"] == "2026-12-31T13:00:00Z"
        assert cached_payload["captured_at"] == "2026-12-31T12:00:00Z"

    reset_store_for_tests()
