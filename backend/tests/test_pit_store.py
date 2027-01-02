from datetime import datetime, timezone

from data.store.pit import PointInTimeStore


def _ts(text):
    return datetime.fromisoformat(text.replace("Z", "+00:00"))


def test_as_of_hides_rows_first_seen_after_t(tmp_path):
    store = PointInTimeStore(tmp_path / "pit.sqlite")
    store.upsert_source("gdelt_gkg", "gkg", "https://data.gdeltproject.org/")
    store.insert_raw_item(
        source_name="gdelt_gkg",
        external_id="early",
        url="https://example.com/a",
        domain="example.com",
        source_country="US",
        language="en",
        published_at="2026-12-30T10:00:00Z",
        first_seen_at="2026-12-30T10:15:00Z",
        ingested_at="2026-12-30T10:16:00Z",
        tone=-1.2,
        negative_tone=3.4,
        themes="ECON_INFLATION",
        countries="US",
        title="Inflation rises",
    )
    store.insert_raw_item(
        source_name="gdelt_gkg",
        external_id="late",
        url="https://example.com/b",
        domain="example.com",
        source_country="US",
        language="en",
        published_at="2026-12-30T11:00:00Z",
        first_seen_at="2026-12-31T00:00:00Z",
        ingested_at="2026-12-31T00:01:00Z",
        tone=-2.0,
        negative_tone=4.0,
        themes="WAR",
        countries="US",
        title="Border clash",
    )

    rows = store.raw_items_as_of("2026-12-30T23:59:59Z")
    ids = {row["external_id"] for row in rows}
    assert ids == {"early"}
    cutoff = _ts("2026-12-30T23:59:59Z")
    assert all(_ts(row["first_seen_at"]) <= cutoff for row in rows)


def test_revision_creates_new_vintage_without_deleting_prior(tmp_path):
    store = PointInTimeStore(tmp_path / "pit.sqlite")
    store.upsert_observation(
        series_key="fear:US:ALL",
        observed_at="2026-12-30",
        value=0.4,
        payload={"n_docs": 10},
        published_at="2026-12-30T23:59:59Z",
        first_seen_at="2026-12-31T00:30:00Z",
        ingested_at="2026-12-31T00:30:00Z",
    )
    store.upsert_observation(
        series_key="fear:US:ALL",
        observed_at="2026-12-30",
        value=0.7,
        payload={"n_docs": 12},
        published_at="2026-12-30T23:59:59Z",
        first_seen_at="2026-12-31T06:00:00Z",
        ingested_at="2026-12-31T06:00:00Z",
    )

    before = store.observations_as_of("fear:US:ALL", "2026-12-31T01:00:00Z")
    after = store.observations_as_of("fear:US:ALL", "2026-12-31T07:00:00Z")
    vintages = store.list_vintages("fear:US:ALL", "2026-12-30")

    assert len(before) == 1
    assert before[0]["value"] == 0.4
    assert before[0]["vintage"] == 1
    assert after[0]["value"] == 0.7
    assert after[0]["vintage"] == 2
    assert [v["vintage"] for v in vintages] == [1, 2]
    assert vintages[0]["value"] == 0.4


def test_raw_item_insert_is_idempotent(tmp_path):
    store = PointInTimeStore(tmp_path / "pit.sqlite")
    store.upsert_source("gdelt_gkg", "gkg", "https://data.gdeltproject.org/")
    kwargs = dict(
        source_name="gdelt_gkg",
        external_id="20270101030000-0",
        url="https://example.com/a",
        domain="example.com",
        source_country="GB",
        language="en",
        published_at="2027-01-01T03:00:00Z",
        first_seen_at="2027-01-01T03:05:00Z",
        ingested_at="2027-01-01T03:05:00Z",
        tone=0.1,
        negative_tone=1.0,
        themes="ELECTION",
        countries="GB",
        title="Vote held",
    )
    first = store.insert_raw_item(**kwargs)
    second = store.insert_raw_item(**kwargs)
    assert first is True
    assert second is False
    assert len(store.raw_items_as_of("2027-01-02T00:00:00Z")) == 1


def test_fear_daily_as_of_picks_latest_first_seen_not_highest_vintage(tmp_path):
    store = PointInTimeStore(tmp_path / "pit.sqlite")
    store.insert_fear_daily(
        {
            "as_of_date": "2026-12-31",
            "iso": "US",
            "topic": "ALL",
            "fear_index": 1.2,
            "n_docs": 10,
            "neg_tone": 4.0,
            "fear_share": 0.5,
            "z_neg_tone": 1.0,
            "z_fear_share": 1.4,
            "label": "DAILY",
            "low_confidence": False,
            "first_seen_at": "2026-12-31T15:00:00Z",
            "ingested_at": "2026-12-31T15:00:00Z",
        }
    )
    # Later insert of an earlier historical replay gets vintage=2
    store.insert_fear_daily(
        {
            "as_of_date": "2026-12-31",
            "iso": "US",
            "topic": "ALL",
            "fear_index": 0.1,
            "n_docs": 2,
            "neg_tone": 1.0,
            "fear_share": 0.1,
            "z_neg_tone": 0.1,
            "z_fear_share": 0.1,
            "label": "CONTEXT",
            "low_confidence": True,
            "first_seen_at": "2026-12-31T10:00:00Z",
            "ingested_at": "2026-12-31T16:00:00Z",
        }
    )

    at_16 = store.fear_daily_as_of("2026-12-31T16:00:00Z", iso="US", topic="ALL")
    assert len(at_16) == 1
    assert at_16[0]["n_docs"] == 10
    assert at_16[0]["first_seen_at"] == "2026-12-31T15:00:00Z"

    at_12 = store.fear_daily_as_of("2026-12-31T12:00:00Z", iso="US", topic="ALL")
    assert len(at_12) == 1
    assert at_12[0]["n_docs"] == 2
    assert at_12[0]["first_seen_at"] == "2026-12-31T10:00:00Z"
    store.close()
