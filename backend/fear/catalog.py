"""Load and validate the countries / regions / topics catalog."""

from __future__ import annotations

from functools import lru_cache
from pathlib import Path
from typing import Any, Dict, List, Optional, Set

import yaml

CATALOG_PATH = Path(__file__).resolve().parent / "config" / "regions.yaml"
REQUIRED_TOPICS = {
    "war",
    "tariffs",
    "inflation",
    "central_banks",
    "banking_stress",
    "elections",
}


class CatalogError(ValueError):
    pass


def _load_yaml(path: Path) -> Dict[str, Any]:
    with path.open("r", encoding="utf-8") as handle:
        data = yaml.safe_load(handle)
    if not isinstance(data, dict):
        raise CatalogError("catalog must be a mapping")
    return data


def validate_catalog(data: Dict[str, Any]) -> None:
    languages = data.get("languages") or []
    countries = data.get("countries") or {}
    topics = data.get("topics") or {}
    regions = data.get("regions") or {}
    if len(countries) < 12:
        raise CatalogError("catalog needs at least 12 countries")
    if len(set(languages)) < 6:
        raise CatalogError("catalog needs at least 6 languages")
    missing_topics = REQUIRED_TOPICS - set(topics)
    if missing_topics:
        raise CatalogError("missing topics: " + ",".join(sorted(missing_topics)))
    lang_set = set(languages)
    for iso, meta in countries.items():
        if not isinstance(iso, str) or len(iso) != 2 or iso != iso.upper():
            raise CatalogError("country keys must be ISO-3166 alpha-2")
        for key in ("name", "region", "languages", "gdelt_fips"):
            if key not in meta:
                raise CatalogError(f"{iso} missing {key}")
        if not set(meta["languages"]) <= lang_set:
            raise CatalogError(f"{iso} uses a language outside the catalog")
    for topic, meta in topics.items():
        keywords = meta.get("keywords") or {}
        missing_langs = lang_set - set(keywords)
        if missing_langs:
            raise CatalogError(f"topic {topic} missing languages")
    for region, meta in regions.items():
        members = meta.get("members") or []
        unknown = [m for m in members if m not in countries]
        if unknown:
            raise CatalogError(f"region {region} has unknown members")


@lru_cache(maxsize=1)
def load_catalog(path: Optional[str] = None) -> Dict[str, Any]:
    catalog_path = Path(path) if path else CATALOG_PATH
    data = _load_yaml(catalog_path)
    validate_catalog(data)
    fips_to_iso = {meta["gdelt_fips"]: iso for iso, meta in data["countries"].items()}
    tld_to_iso = {}
    for iso, meta in data["countries"].items():
        for tld in meta.get("tlds") or []:
            tld_to_iso[tld.lower()] = iso
    data["_fips_to_iso"] = fips_to_iso
    data["_tld_to_iso"] = tld_to_iso
    data["_iso_set"] = set(data["countries"]) | set(data.get("regions") or {})
    data["_topic_set"] = set(data["topics"]) | {"ALL"}
    return data


def allowed_isos(catalog: Optional[Dict[str, Any]] = None) -> Set[str]:
    cat = catalog or load_catalog()
    return set(cat["_iso_set"])


def allowed_topics(catalog: Optional[Dict[str, Any]] = None) -> Set[str]:
    cat = catalog or load_catalog()
    return set(cat["_topic_set"])


def members_for(iso: str, catalog: Optional[Dict[str, Any]] = None) -> List[str]:
    cat = catalog or load_catalog()
    if iso in cat["countries"]:
        return [iso]
    region = (cat.get("regions") or {}).get(iso)
    if not region:
        raise CatalogError("unknown iso")
    return list(region["members"])


def fips_to_iso(code: str, catalog: Optional[Dict[str, Any]] = None) -> Optional[str]:
    cat = catalog or load_catalog()
    return cat["_fips_to_iso"].get(code)


def tld_to_iso(domain: str, catalog: Optional[Dict[str, Any]] = None) -> Optional[str]:
    cat = catalog or load_catalog()
    host = (domain or "").lower().rstrip(".")
    if "." not in host:
        return None
    tld = host.rsplit(".", 1)[-1]
    return cat["_tld_to_iso"].get(tld)
