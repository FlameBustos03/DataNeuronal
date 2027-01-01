from fear.catalog import (
    allowed_isos,
    allowed_topics,
    fips_to_iso,
    load_catalog,
    members_for,
    tld_to_iso,
    validate_catalog,
)
import pytest
from fear.catalog import CatalogError


def test_catalog_covers_twelve_countries_and_six_languages():
    catalog = load_catalog()
    assert len(catalog["countries"]) >= 12
    assert len(catalog["languages"]) >= 6
    for iso in ("US", "GB", "JP", "CN", "BR", "IN", "MX", "DE"):
        assert iso in catalog["countries"]
    assert "EZ" in catalog["regions"]
    assert set(catalog["topics"]) >= {
        "war",
        "tariffs",
        "inflation",
        "central_banks",
        "banking_stress",
        "elections",
    }


def test_fips_and_tld_maps():
    assert fips_to_iso("UK") == "GB"
    assert fips_to_iso("JA") == "JP"
    assert fips_to_iso("CH") == "CN"
    assert fips_to_iso("GM") == "DE"
    assert tld_to_iso("www.asahi.co.jp") == "JP"
    assert tld_to_iso("folha.com.br") == "BR"


def test_eurozone_members_and_whitelists():
    assert members_for("EZ") == ["DE", "FR", "IT", "ES", "NL"]
    assert "MX" in allowed_isos()
    assert "EZ" in allowed_isos()
    assert "ALL" in allowed_topics()
    assert "inflation" in allowed_topics()


def test_validate_rejects_short_catalog():
    with pytest.raises(CatalogError):
        validate_catalog({"languages": ["en"], "countries": {}, "topics": {}, "regions": {}})
