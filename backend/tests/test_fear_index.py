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


def _insert_us_item(store, ext_id, published_at, first_seen_at, tone, neg_tone, title):
    store.insert_raw_item(
        source_name="gdelt_gkg",
        external_id=ext_id,
        url=f"https://example.com/{ext_id}",
        domain="example.com",
        source_country="US",
        language="en",
        published_at=published_at,
        first_seen_at=first_seen_at,
        ingested_at=first_seen_at,
        tone=tone,
        negative_tone=neg_tone,
        themes="ECON_INFLATION",
        countries="US",
        title=title,
    )


def test_backfill_computed_as_of_now_builds_history_and_zscore(tmp_path):
    store = PointInTimeStore(tmp_path / "backfill.sqlite")
    store.upsert_source("gdelt_gkg", "gkg", "https://data.gdeltproject.org/")
    captured_today = "2027-01-01T15:00:00Z"
    _insert_us_item(store, "d1", "2026-12-28T12:00:00Z", captured_today, -1.0, 2.0, "US prices steady")
    _insert_us_item(store, "d2", "2026-12-29T12:00:00Z", captured_today, -2.0, 3.0, "US inflation concern")
    _insert_us_item(store, "d3", "2026-12-30T12:00:00Z", captured_today, -3.0, 4.0, "US recession worry")
    _insert_us_item(store, "d4", "2026-12-31T12:00:00Z", captured_today, -8.0, 9.0, "US market crash panic")

    rows = compute_index_for_date(store, "2026-12-31", as_of="2027-01-01T16:00:00Z")
    us = next(r for r in rows if r["iso"] == "US" and r["topic"] == "ALL")
    assert us["n_docs"] == 1
    assert us["z_neg_tone"] is not None
    assert us["fear_index"] is not None
    assert us["low_confidence"] is False
    assert us["label"] == "DAILY"
    store.close()


def test_strict_historical_as_of_replay_excludes_later_captured_backfill(tmp_path):
    store = PointInTimeStore(tmp_path / "replay.sqlite")
    store.upsert_source("gdelt_gkg", "gkg", "https://data.gdeltproject.org/")
    captured_today = "2027-01-01T15:00:00Z"
    _insert_us_item(store, "b1", "2026-12-28T12:00:00Z", captured_today, -1.0, 2.0, "US prices steady")
    _insert_us_item(store, "b2", "2026-12-29T12:00:00Z", captured_today, -2.0, 3.0, "US inflation concern")
    _insert_us_item(store, "b3", "2026-12-30T12:00:00Z", captured_today, -3.0, 4.0, "US recession worry")
    _insert_us_item(store, "b4", "2026-12-31T12:00:00Z", captured_today, -8.0, 9.0, "US market crash panic")

    # Strict historical replay as of 2026-12-31 must NOT see items captured on 2027-01-01
    replay = compute_index_for_date(store, "2026-12-31", as_of="2026-12-31T23:59:59Z")
    us_replay = next(r for r in replay if r["iso"] == "US" and r["topic"] == "ALL")
    assert us_replay["n_docs"] == 0
    assert us_replay["fear_index"] is None
    assert us_replay["low_confidence"] is True
    assert us_replay["label"] == "CONTEXT"

    # Now add live-captured items on their own days and verify replay sees only live items
    _insert_us_item(store, "l1", "2026-12-28T10:00:00Z", "2026-12-28T11:00:00Z", -1.0, 2.0, "US steady")
    _insert_us_item(store, "l2", "2026-12-29T10:00:00Z", "2026-12-29T11:00:00Z", -1.5, 2.5, "US mild worry")
    _insert_us_item(store, "l3", "2026-12-30T10:00:00Z", "2026-12-30T11:00:00Z", -2.0, 3.0, "US concern")
    _insert_us_item(store, "l4", "2026-12-31T10:00:00Z", "2026-12-31T11:00:00Z", -5.0, 6.0, "US panic selloff")

    replay_live = compute_index_for_date(store, "2026-12-31", as_of="2026-12-31T23:59:59Z")
    us_live = next(r for r in replay_live if r["iso"] == "US" and r["topic"] == "ALL")
    assert us_live["n_docs"] == 1
    assert us_live["neg_tone"] == 6.0
    assert us_live["fear_index"] is not None
    assert us_live["label"] == "DAILY"

    as_of_now = compute_index_for_date(store, "2026-12-31", as_of="2027-01-01T16:00:00Z")
    us_now = next(r for r in as_of_now if r["iso"] == "US" and r["topic"] == "ALL")
    assert us_now["n_docs"] == 2
    assert us_now["neg_tone"] == 7.5
    store.close()
