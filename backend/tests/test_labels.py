import pytest

from fear.labels import ALLOWED_LABELS, attach_label, freshness_seconds, reject_live_unless_binance_tape


def test_allowed_labels_include_daily_and_context():
    assert {"LIVE", "DELAYED", "DAILY", "CONTEXT", "REF"} <= set(ALLOWED_LABELS)


def test_attach_label_requires_as_of_and_freshness():
    payload = attach_label(
        {"countries": []},
        label="DAILY",
        as_of="2026-12-31T00:30:00Z",
        captured_at="2026-12-31T00:00:00Z",
        now="2026-12-31T00:31:40Z",
    )
    assert payload["label"] == "DAILY"
    assert payload["as_of"] == "2026-12-31T00:30:00Z"
    assert payload["freshness_s"] == 1900
    assert payload["disclaimer"]


def test_live_label_rejected_unless_binance_tape():
    with pytest.raises(ValueError):
        reject_live_unless_binance_tape("LIVE", source="gdelt_gkg")
    reject_live_unless_binance_tape("LIVE", source="binance_tape")
    reject_live_unless_binance_tape("CONTEXT", source="gdelt_gkg")


def test_fear_payload_cannot_be_labeled_live():
    with pytest.raises(ValueError):
        attach_label(
            {"index": 1.2},
            label="LIVE",
            as_of="2026-12-31T00:30:00Z",
            captured_at="2026-12-31T00:00:00Z",
            source="gdelt_gkg",
        )


def test_freshness_seconds_never_negative():
    assert freshness_seconds("2026-12-31T01:00:00Z", now="2026-12-31T00:00:00Z") == 0
