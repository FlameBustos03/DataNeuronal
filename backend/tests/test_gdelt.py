import io
import zipfile
from pathlib import Path

from data.store.pit import PointInTimeStore
from fear.ingest.gdelt import (
    ingest_gkg_text,
    ingest_gkg_zip,
    parse_gkg_tsv,
    parse_lastupdate,
)
from fear.ingest.xml_safe import parse_xml

FIXTURE = Path(__file__).resolve().parent / "fixtures" / "gdelt" / "sample.gkg.tsv"


def _zip_bytes(text: str) -> bytes:
    buf = io.BytesIO()
    with zipfile.ZipFile(buf, "w") as archive:
        archive.writestr("sample.gkg.csv", text)
    return buf.getvalue()


def test_parse_lastupdate_rewrites_https():
    text = (
        "1 a http://data.gdeltproject.org/gdeltv2/20270101030000.export.CSV.zip\n"
        "1 b http://data.gdeltproject.org/gdeltv2/20270101030000.mentions.CSV.zip\n"
        "1 c http://data.gdeltproject.org/gdeltv2/20270101030000.gkg.csv.zip\n"
    )
    files = parse_lastupdate(text)
    assert files["gkg"].startswith("https://data.gdeltproject.org/")


def test_parse_gkg_keeps_metadata_not_full_text():
    items = parse_gkg_tsv(FIXTURE.read_text(encoding="utf-8"))
    assert len(items) == 13
    mexico = next(i for i in items if i["external_id"] == "20261229001500-2")
    assert mexico["language"] == "es"
    assert "MX" in mexico["countries"]
    assert mexico["source_country"] == "MX"
    assert mexico["title"]
    assert "Persons" not in mexico
    japan = next(i for i in items if "JA" in i["countries"] or i["language"] == "ja")
    assert japan["language"] == "ja"


def test_ingest_is_idempotent(tmp_path):
    store = PointInTimeStore(tmp_path / "pit.sqlite")
    text = FIXTURE.read_text(encoding="utf-8")
    first = ingest_gkg_text(
        store,
        text,
        first_seen_at="2026-12-31T12:00:00Z",
        ingested_at="2026-12-31T12:00:00Z",
    )
    second = ingest_gkg_zip(
        store,
        _zip_bytes(text),
        first_seen_at="2026-12-31T12:05:00Z",
    )
    rows = store.raw_items_as_of("2026-12-31T23:59:59Z")
    assert first["inserted"] == 13
    assert second["inserted"] == 0
    assert second["skipped"] == 13
    assert len(rows) == 13
    assert all(row["title"] is None or len(row["title"]) <= 240 for row in rows)


def test_safe_xml_parser_reads_rss_item():
    xml = b"""<?xml version="1.0"?><rss><channel><item><title>Hi</title></item></channel></rss>"""
    root = parse_xml(xml)
    assert root.findtext("./channel/item/title") == "Hi"
