from pathlib import Path

from data.store.pit import PointInTimeStore
from fear.index import compute_index_for_date, persist_index
from fear.ingest.gdelt import ingest_gkg_text

FIXTURE = Path(__file__).resolve().parent / "fixtures" / "gdelt" / "sample.gkg.tsv"


def _seed(tmp_path, first_seen="2026-12-31T12:00:00Z"):
    store = PointInTimeStore(tmp_path / "pit.sqlite")
    ingest_gkg_text(
        store,
        FIXTURE.read_text(encoding="utf-8"),
        first_seen_at=first_seen,
        ingested_at=first_seen,
    )
    return store


def test_index_uses_only_items_seen_by_as_of(tmp_path):
    store = _seed(tmp_path, first_seen="2026-12-31T00:30:00Z")
    store.insert_raw_item(
        source_name="gdelt_gkg",
        external_id="future-us",
        url="https://example.com/future",
        domain="example.com",
        source_country="US",
        language="en",
        published_at="2026-12-31T18:00:00Z",
        first_seen_at="2027-01-01T08:00:00Z",
        ingested_at="2027-01-01T08:00:00Z",
        tone=-9.0,
        negative_tone=9.0,
        themes="WAR",
        countries="US",
        title="War panic after the cutoff",
    )
    early = compute_index_for_date(store, "2026-12-31", as_of="2026-12-31T23:59:59Z")
    late = compute_index_for_date(store, "2026-12-31", as_of="2027-01-01T12:00:00Z")
    us_early = next(r for r in early if r["iso"] == "US" and r["topic"] == "ALL")
    us_late = next(r for r in late if r["iso"] == "US" and r["topic"] == "ALL")
    assert us_early["n_docs"] == 2
    assert us_late["n_docs"] == 3


def test_index_is_reproducible_and_labeled(tmp_path):
    store = _seed(tmp_path)
    rows_a = compute_index_for_date(store, "2026-12-31", as_of="2026-12-31T23:59:59Z")
    rows_b = compute_index_for_date(store, "2026-12-31", as_of="2026-12-31T23:59:59Z")
    assert rows_a == rows_b or [
        (r["iso"], r["topic"], r["n_docs"], r["fear_index"], r["label"]) for r in rows_a
    ] == [
        (r["iso"], r["topic"], r["n_docs"], r["fear_index"], r["label"]) for r in rows_b
    ]
    us = next(r for r in rows_a if r["iso"] == "US" and r["topic"] == "ALL")
    assert us["n_docs"] >= 1
    assert us["label"] in {"DAILY", "CONTEXT"}
    persist_index(store, rows_a)
    stored = store.fear_daily_as_of("2026-12-31T23:59:59Z", iso="US", topic="ALL")
    assert stored
    assert stored[0]["n_docs"] >= 1


def test_topic_slice_counts_mexico_tariffs(tmp_path):
    store = _seed(tmp_path)
    rows = compute_index_for_date(store, "2026-12-29", as_of="2026-12-31T23:59:59Z")
    mx = next(r for r in rows if r["iso"] == "MX" and r["topic"] == "tariffs")
    assert mx["n_docs"] == 1
