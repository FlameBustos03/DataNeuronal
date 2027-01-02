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


def test_parse_lastupdate_supports_translation_feed():
    text = (
        "1 a http://data.gdeltproject.org/gdeltv2/20270102014500.translation.export.CSV.zip\n"
        "1 b http://data.gdeltproject.org/gdeltv2/20270102014500.translation.mentions.CSV.zip\n"
        "1 c http://data.gdeltproject.org/gdeltv2/20270102014500.translation.gkg.csv.zip\n"
    )
    files = parse_lastupdate(text)
    assert files["gkg"] == "https://data.gdeltproject.org/gdeltv2/20270102014500.translation.gkg.csv.zip"


def test_ingest_latest_fetches_english_and_translation_feeds_and_dedupes(tmp_path):
    from fear.ingest.gdelt import (
        LASTUPDATE_TRANSLATION_URL,
        LASTUPDATE_URL,
        GdeltClient,
        ingest_latest,
    )

    eng_gkg_url = "https://data.gdeltproject.org/gdeltv2/20270102020000.gkg.csv.zip"
    trans_gkg_url = "https://data.gdeltproject.org/gdeltv2/20270102014500.translation.gkg.csv.zip"

    eng_lastupdate = (
        f"1 a http://data.gdeltproject.org/gdeltv2/20270102020000.export.CSV.zip\n"
        f"1 b http://data.gdeltproject.org/gdeltv2/20270102020000.mentions.CSV.zip\n"
        f"1 c http://data.gdeltproject.org/gdeltv2/20270102020000.gkg.csv.zip\n"
    ).encode("utf-8")
    trans_lastupdate = (
        f"1 a http://data.gdeltproject.org/gdeltv2/20270102014500.translation.export.CSV.zip\n"
        f"1 b http://data.gdeltproject.org/gdeltv2/20270102014500.translation.mentions.CSV.zip\n"
        f"1 c http://data.gdeltproject.org/gdeltv2/20270102014500.translation.gkg.csv.zip\n"
    ).encode("utf-8")

    def _row(ext_id, url, domain, loc, tone, translation_info, title):
        cols = [""] * 27
        cols[0] = ext_id
        cols[1] = "20270102014500"
        cols[2] = "1"
        cols[3] = domain
        cols[4] = url
        cols[7] = "ECON_INFLATION"
        cols[10] = loc
        cols[15] = tone
        cols[25] = translation_info
        cols[26] = f"<PAGE_TITLE>{title}</PAGE_TITLE>"
        return "\t".join(cols)

    eng_tsv = "\n".join([
        _row("20270102020000-1", "https://example.com/us", "example.com", "1#United States#US#", "-3.0,1.0,4.0", "", "US inflation fears"),
        _row("20270102020000-DUP", "https://example.com/dup", "example.com", "1#United States#US#", "-2.0,1.0,3.0", "", "Shared item"),
    ])
    trans_tsv = "\n".join([
        _row("20270102014500-T1", "https://eluniversal.com.mx/nota", "eluniversal.com.mx", "1#Mexico#MX#", "-4.0,1.0,5.0", "srclc:spa;eng:Moses 2.1.1", "Temor por aranceles"),
        _row("20270102014500-T2", "https://news.cn/item", "news.cn", "1#China#CH#", "-2.5,1.0,3.5", "srclc:zho;eng:GT-ZHO 1.0", "Market slowdown"),
        _row("20270102014500-T3", "https://dn.se/nyhet", "dn.se", "1#Sweden#SW#", "-1.5,1.0,2.5", "srclc:swe;eng:GT-SWE 1.0", "Nordic rates"),
        _row("20270102020000-DUP", "https://example.com/dup", "example.com", "1#United States#US#", "-2.0,1.0,3.0", "srclc:spa;eng:Moses", "Shared item duplicate"),
    ])

    responses = {
        LASTUPDATE_URL: eng_lastupdate,
        LASTUPDATE_TRANSLATION_URL: trans_lastupdate,
        eng_gkg_url: _zip_bytes(eng_tsv),
        trans_gkg_url: _zip_bytes(trans_tsv),
    }

    class FakeFetcher:
        def __init__(self):
            self.requested = []

        def get(self, url):
            self.requested.append(url)
            return responses[url]

    fetcher = FakeFetcher()
    client = GdeltClient(fetcher=fetcher)
    store = PointInTimeStore(tmp_path / "trans.sqlite")
    stats = ingest_latest(store=store, client=client)

    assert LASTUPDATE_URL in fetcher.requested
    assert LASTUPDATE_TRANSLATION_URL in fetcher.requested
    assert eng_gkg_url in fetcher.requested
    assert trans_gkg_url in fetcher.requested
    assert stats["inserted"] == 5
    assert stats["skipped"] == 1
    assert stats["parsed"] == 6
    assert set(stats["urls"]) == {eng_gkg_url, trans_gkg_url}

    rows = {r["external_id"]: r for r in store.raw_items_as_of("2027-01-03T00:00:00Z")}
    assert len(rows) == 5
    assert rows["20270102020000-1"]["language"] == "en"
    assert rows["20270102014500-T1"]["language"] == "es"
    assert rows["20270102014500-T2"]["language"] == "zh"
    assert rows["20270102014500-T3"]["language"] == "sv"
    store.close()
