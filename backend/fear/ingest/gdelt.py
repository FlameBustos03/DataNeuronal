"""GDELT GKG / DOC connector.

Stores URL, domain, source country, language, tone, themes and a short title.
Never stores full article text, person names, or author identifiers.
"""

from __future__ import annotations

import io
import json
import os
import re
import zipfile
from datetime import datetime, timezone
from html import unescape
from pathlib import Path
from typing import Any, Dict, Iterable, List, Optional, Tuple
from urllib.parse import urlencode

from data.store.pit import PointInTimeStore, to_utc_z, utc_now
from fear.catalog import fips_to_iso, tld_to_iso
from fear.ingest.http_safe import FetchError, SafeFetcher

LASTUPDATE_URL = "https://data.gdeltproject.org/gdeltv2/lastupdate.txt"
LASTUPDATE_TRANSLATION_URL = "https://data.gdeltproject.org/gdeltv2/lastupdate-translation.txt"
DOC_URL = "https://api.gdeltproject.org/api/v2/doc/doc"
SOURCE_NAME = "gdelt_gkg"
MAX_UNCOMPRESSED = 80 * 1024 * 1024
TITLE_RE = re.compile(r"<PAGE_TITLE>(.*?)</PAGE_TITLE>", re.IGNORECASE | re.DOTALL)
TAG_RE = re.compile(r"<[^>]+>")
LANG3 = {
    "eng": "en",
    "spa": "es",
    "por": "pt",
    "deu": "de",
    "ger": "de",
    "fra": "fr",
    "fre": "fr",
    "jpn": "ja",
    "zho": "zh",
    "chi": "zh",
    "ita": "it",
    "nld": "nl",
    "dut": "nl",
    "hin": "hi",
    "rus": "ru",
    "ara": "ar",
    "kor": "ko",
    "tur": "tr",
    "pol": "pl",
    "ukr": "uk",
    "swe": "sv",
    "nor": "no",
    "dan": "da",
    "fin": "fi",
    "ces": "cs",
    "cze": "cs",
    "ell": "el",
    "gre": "el",
    "heb": "he",
    "ind": "id",
    "vie": "vi",
    "tha": "th",
    "ron": "ro",
    "rum": "ro",
    "hun": "hu",
    "fas": "fa",
    "per": "fa",
    "cat": "ca",
    "msa": "ms",
    "may": "ms",
    "bul": "bg",
    "hrv": "hr",
    "srp": "sr",
    "slk": "sk",
    "slo": "sk",
    "slv": "sl",
    "lit": "lt",
    "lav": "lv",
    "est": "et",
}


def default_store_path() -> Path:
    env = os.environ.get("FEAR_STORE_PATH")
    if env:
        return Path(env)
    return Path(__file__).resolve().parents[2] / "data" / "store" / "fear.sqlite"


def https_gdelt_url(url: str) -> str:
    text = (url or "").strip()
    if text.startswith("http://data.gdeltproject.org/"):
        return "https://" + text[len("http://") :]
    if text.startswith("http://api.gdeltproject.org/"):
        return "https://" + text[len("http://") :]
    return text


def parse_lastupdate(text: str) -> Dict[str, str]:
    files = {}
    for line in text.splitlines():
        parts = line.split()
        if len(parts) < 3:
            continue
        url = https_gdelt_url(parts[2])
        if url.endswith(".gkg.csv.zip"):
            files["gkg"] = url
        elif url.endswith(".export.CSV.zip"):
            files["export"] = url
        elif url.endswith(".mentions.CSV.zip"):
            files["mentions"] = url
    if "gkg" not in files:
        raise FetchError("gkg file missing from lastupdate")
    return files


def _parse_gkg_datetime(value: str) -> str:
    dt = datetime.strptime(value[:14], "%Y%m%d%H%M%S").replace(tzinfo=timezone.utc)
    return dt.isoformat().replace("+00:00", "Z")


def _language(translation_info: str) -> str:
    info = translation_info or ""
    marker = "srclc:"
    if marker in info:
        code = info.split(marker, 1)[1].split(";", 1)[0].strip().lower()
        return LANG3.get(code, code[:2] if code else "en")
    return "en"


def _countries_from_locations(locations: str) -> List[str]:
    found = []
    seen = set()
    for chunk in (locations or "").split(";"):
        parts = chunk.split("#")
        if len(parts) < 3:
            continue
        iso = fips_to_iso(parts[2].strip())
        if iso and iso not in seen:
            seen.add(iso)
            found.append(iso)
    return found


def _tone_pair(v2tone: str) -> Tuple[Optional[float], Optional[float]]:
    bits = (v2tone or "").split(",")
    try:
        tone = float(bits[0]) if bits and bits[0] else None
    except ValueError:
        tone = None
    try:
        negative = float(bits[2]) if len(bits) > 2 and bits[2] else None
    except ValueError:
        negative = None
    return tone, negative


def _short_title(extras: str) -> Optional[str]:
    match = TITLE_RE.search(extras or "")
    if not match:
        return None
    text = unescape(TAG_RE.sub("", match.group(1))).strip()
    text = " ".join(text.split())
    return text[:240] if text else None


def parse_gkg_tsv(text: str) -> List[Dict[str, Any]]:
    items = []
    for line in text.splitlines():
        if not line.strip():
            continue
        cols = line.split("\t")
        if len(cols) < 16:
            continue
        collection = cols[2].strip()
        url = cols[4].strip()
        if collection != "1" or not url.startswith(("http://", "https://")):
            continue
        domain = cols[3].strip().lower()
        locations = cols[10] if len(cols) > 10 and cols[10] else cols[9]
        countries = _countries_from_locations(locations)
        source_country = tld_to_iso(domain) or (countries[0] if countries else None)
        tone, negative = _tone_pair(cols[15] if len(cols) > 15 else "")
        extras = cols[26] if len(cols) > 26 else ""
        items.append(
            {
                "external_id": cols[0].strip(),
                "published_at": _parse_gkg_datetime(cols[1].strip()),
                "url": url[:500],
                "domain": domain[:200],
                "source_country": source_country,
                "language": _language(cols[25] if len(cols) > 25 else ""),
                "tone": tone,
                "negative_tone": negative,
                "themes": (cols[7] or "")[:2000],
                "countries": ",".join(countries),
                "title": _short_title(extras),
            }
        )
    return items


def unzip_gkg(blob: bytes) -> str:
    with zipfile.ZipFile(io.BytesIO(blob)) as archive:
        names = [n for n in archive.namelist() if n.endswith(".csv") or n.endswith(".gkg.csv")]
        if not names:
            names = archive.namelist()
        if not names:
            raise FetchError("empty gkg archive")
        info = archive.getinfo(names[0])
        if info.file_size > MAX_UNCOMPRESSED:
            raise FetchError("gkg archive too large")
        with archive.open(names[0]) as handle:
            data = handle.read(MAX_UNCOMPRESSED + 1)
        if len(data) > MAX_UNCOMPRESSED:
            raise FetchError("gkg archive too large")
        return data.decode("utf-8", errors="replace")


def ingest_gkg_text(
    store: PointInTimeStore,
    text: str,
    first_seen_at: Optional[str] = None,
    ingested_at: Optional[str] = None,
) -> Dict[str, int]:
    store.upsert_source(SOURCE_NAME, "gkg", "https://data.gdeltproject.org/")
    seen = first_seen_at or utc_now()
    ingested = ingested_at or seen
    inserted = 0
    skipped = 0
    for item in parse_gkg_tsv(text):
        ok = store.insert_raw_item(
            source_name=SOURCE_NAME,
            external_id=item["external_id"],
            url=item["url"],
            domain=item["domain"],
            source_country=item["source_country"],
            language=item["language"],
            published_at=item["published_at"],
            first_seen_at=seen,
            ingested_at=ingested,
            tone=item["tone"],
            negative_tone=item["negative_tone"],
            themes=item["themes"],
            countries=item["countries"],
            title=item["title"],
        )
        if ok:
            inserted += 1
        else:
            skipped += 1
    return {"inserted": inserted, "skipped": skipped, "parsed": inserted + skipped}


def ingest_gkg_zip(
    store: PointInTimeStore,
    blob: bytes,
    first_seen_at: Optional[str] = None,
) -> Dict[str, int]:
    return ingest_gkg_text(store, unzip_gkg(blob), first_seen_at=first_seen_at)


class GdeltClient:
    def __init__(self, fetcher: Optional[SafeFetcher] = None):
        self.fetcher = fetcher or SafeFetcher()

    def latest_gkg_url(self, translation: bool = False) -> str:
        manifest_url = LASTUPDATE_TRANSLATION_URL if translation else LASTUPDATE_URL
        raw = self.fetcher.get(manifest_url).decode("utf-8", errors="replace")
        return parse_lastupdate(raw)["gkg"]

    def fetch_gkg_zip(
        self,
        url: Optional[str] = None,
        translation: bool = False,
    ) -> Tuple[str, bytes]:
        target = https_gdelt_url(url or self.latest_gkg_url(translation=translation))
        return target, self.fetcher.get(target)

    def fetch_doc_artlist(
        self,
        query: str,
        maxrecords: int = 50,
        timespan: str = "1d",
    ) -> Dict[str, Any]:
        if not re.fullmatch(r"[A-Za-z0-9 _:+-]{1,80}", query or ""):
            raise FetchError("invalid doc query")
        maxrecords = max(1, min(int(maxrecords), 75))
        if timespan not in {"1d", "7d", "1w"}:
            raise FetchError("invalid timespan")
        params = urlencode(
            {
                "query": query,
                "mode": "artlist",
                "format": "json",
                "maxrecords": str(maxrecords),
                "timespan": timespan,
            }
        )
        blob = self.fetcher.get(f"{DOC_URL}?{params}")
        try:
            payload = json.loads(blob.decode("utf-8", errors="replace"))
        except json.JSONDecodeError as exc:
            raise FetchError("doc api returned non-json") from exc
        articles = []
        for art in payload.get("articles") or []:
            articles.append(
                {
                    "url": str(art.get("url") or "")[:500],
                    "domain": str(art.get("domain") or "")[:200],
                    "language": str(art.get("language") or "")[:16],
                    "sourcecountry": str(art.get("sourcecountry") or "")[:32],
                    "seendate": str(art.get("seendate") or "")[:32],
                    "title": str(art.get("title") or "")[:240],
                }
            )
        return {"articles": articles}


def ingest_latest(
    store: Optional[PointInTimeStore] = None,
    client: Optional[GdeltClient] = None,
    include_translation: bool = True,
) -> Dict[str, Any]:
    own_store = store is None
    store = store or PointInTimeStore(default_store_path())
    client = client or GdeltClient()
    seen = utc_now()
    feed_flags = [("english", False)]
    if include_translation:
        feed_flags.append(("translation", True))
    total = {"inserted": 0, "skipped": 0, "parsed": 0}
    urls: List[str] = []
    feeds: Dict[str, Dict[str, Any]] = {}
    try:
        for label, is_trans in feed_flags:
            url, blob = client.fetch_gkg_zip(translation=is_trans)
            feed_stats = ingest_gkg_zip(store, blob, first_seen_at=seen)
            urls.append(url)
            feeds[label] = {**feed_stats, "url": url}
            total["inserted"] += feed_stats["inserted"]
            total["skipped"] += feed_stats["skipped"]
            total["parsed"] += feed_stats["parsed"]
    finally:
        if own_store:
            store.close()
    return {
        **total,
        "url": urls[0] if urls else None,
        "urls": urls,
        "feeds": feeds,
    }


if __name__ == "__main__":
    print(json.dumps(ingest_latest(), indent=2))
