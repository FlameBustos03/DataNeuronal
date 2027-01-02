"""SQLite point-in-time store.

Every row keeps published_at, first_seen_at and ingested_at in UTC.
Queries with as_of=T never return rows whose first_seen_at is after T.
Revisions append a new vintage; prior vintages stay readable.
"""

from __future__ import annotations

import json
import sqlite3
from datetime import datetime, timezone
from pathlib import Path
from typing import Any, Dict, Iterable, List, Optional, Union

Ts = Union[str, datetime]

SCHEMA = """
CREATE TABLE IF NOT EXISTS sources (
    id INTEGER PRIMARY KEY,
    name TEXT NOT NULL UNIQUE,
    kind TEXT NOT NULL,
    homepage TEXT,
    created_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS raw_items (
    id INTEGER PRIMARY KEY,
    source_id INTEGER NOT NULL REFERENCES sources(id),
    external_id TEXT NOT NULL,
    url TEXT,
    domain TEXT,
    source_country TEXT,
    language TEXT,
    published_at TEXT NOT NULL,
    first_seen_at TEXT NOT NULL,
    ingested_at TEXT NOT NULL,
    tone REAL,
    negative_tone REAL,
    themes TEXT,
    countries TEXT,
    title TEXT,
    UNIQUE(source_id, external_id)
);

CREATE TABLE IF NOT EXISTS observations (
    id INTEGER PRIMARY KEY,
    series_key TEXT NOT NULL,
    observed_at TEXT NOT NULL,
    vintage INTEGER NOT NULL,
    value REAL,
    payload TEXT,
    published_at TEXT,
    first_seen_at TEXT NOT NULL,
    ingested_at TEXT NOT NULL,
    UNIQUE(series_key, observed_at, vintage)
);

CREATE TABLE IF NOT EXISTS vintages (
    id INTEGER PRIMARY KEY,
    observation_id INTEGER NOT NULL REFERENCES observations(id),
    series_key TEXT NOT NULL,
    observed_at TEXT NOT NULL,
    vintage INTEGER NOT NULL,
    value REAL,
    payload TEXT,
    first_seen_at TEXT NOT NULL,
    ingested_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS fear_daily (
    id INTEGER PRIMARY KEY,
    as_of_date TEXT NOT NULL,
    iso TEXT NOT NULL,
    topic TEXT NOT NULL,
    fear_index REAL,
    n_docs INTEGER NOT NULL,
    neg_tone REAL,
    fear_share REAL,
    z_neg_tone REAL,
    z_fear_share REAL,
    label TEXT NOT NULL,
    low_confidence INTEGER NOT NULL DEFAULT 0,
    first_seen_at TEXT NOT NULL,
    ingested_at TEXT NOT NULL,
    vintage INTEGER NOT NULL,
    UNIQUE(as_of_date, iso, topic, vintage)
);

CREATE INDEX IF NOT EXISTS idx_raw_first_seen ON raw_items(first_seen_at);
CREATE INDEX IF NOT EXISTS idx_raw_published ON raw_items(published_at);
CREATE INDEX IF NOT EXISTS idx_obs_series ON observations(series_key, observed_at, first_seen_at);
CREATE INDEX IF NOT EXISTS idx_fear_lookup ON fear_daily(iso, topic, as_of_date, first_seen_at);
"""


def utc_now() -> str:
    return datetime.now(timezone.utc).replace(microsecond=0).isoformat().replace("+00:00", "Z")


def to_utc_z(value: Ts) -> str:
    if isinstance(value, datetime):
        dt = value if value.tzinfo else value.replace(tzinfo=timezone.utc)
        return dt.astimezone(timezone.utc).replace(microsecond=0).isoformat().replace("+00:00", "Z")
    text = str(value).strip()
    if text.endswith("Z"):
        text = text[:-1] + "+00:00"
    dt = datetime.fromisoformat(text)
    if dt.tzinfo is None:
        dt = dt.replace(tzinfo=timezone.utc)
    return dt.astimezone(timezone.utc).replace(microsecond=0).isoformat().replace("+00:00", "Z")


class PointInTimeStore:
    def __init__(self, path: Union[str, Path]):
        self.path = Path(path)
        self.path.parent.mkdir(parents=True, exist_ok=True)
        self._conn = sqlite3.connect(str(self.path), check_same_thread=False)
        self._conn.row_factory = sqlite3.Row
        self._conn.execute("PRAGMA foreign_keys = ON")
        self._conn.execute("PRAGMA journal_mode = WAL")
        self._conn.executescript(SCHEMA)
        self._conn.commit()

    def close(self) -> None:
        self._conn.close()

    def upsert_source(self, name: str, kind: str, homepage: Optional[str] = None) -> int:
        now = utc_now()
        self._conn.execute(
            """
            INSERT INTO sources (name, kind, homepage, created_at)
            VALUES (?, ?, ?, ?)
            ON CONFLICT(name) DO UPDATE SET kind=excluded.kind, homepage=excluded.homepage
            """,
            (name, kind, homepage, now),
        )
        self._conn.commit()
        row = self._conn.execute("SELECT id FROM sources WHERE name = ?", (name,)).fetchone()
        return int(row["id"])

    def insert_raw_item(
        self,
        source_name: str,
        external_id: str,
        url: Optional[str],
        domain: Optional[str],
        source_country: Optional[str],
        language: Optional[str],
        published_at: Ts,
        first_seen_at: Ts,
        ingested_at: Ts,
        tone: Optional[float],
        negative_tone: Optional[float],
        themes: Optional[str],
        countries: Optional[str],
        title: Optional[str] = None,
    ) -> bool:
        source_id = self.upsert_source(source_name, "gkg")
        try:
            self._conn.execute(
                """
                INSERT INTO raw_items (
                    source_id, external_id, url, domain, source_country, language,
                    published_at, first_seen_at, ingested_at, tone, negative_tone,
                    themes, countries, title
                ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
                """,
                (
                    source_id,
                    external_id,
                    url,
                    domain,
                    source_country,
                    language,
                    to_utc_z(published_at),
                    to_utc_z(first_seen_at),
                    to_utc_z(ingested_at),
                    tone,
                    negative_tone,
                    themes,
                    countries,
                    title,
                ),
            )
            self._conn.commit()
            return True
        except sqlite3.IntegrityError:
            return False

    def raw_items_as_of(
        self,
        as_of: Ts,
        published_on: Optional[str] = None,
        published_from: Optional[str] = None,
        published_to: Optional[str] = None,
    ) -> List[Dict[str, Any]]:
        clauses = ["first_seen_at <= ?"]
        params: List[Any] = [to_utc_z(as_of)]
        if published_on:
            clauses.append("substr(published_at, 1, 10) = ?")
            params.append(published_on)
        if published_from:
            clauses.append("published_at >= ?")
            params.append(to_utc_z(published_from) if "T" in published_from else published_from + "T00:00:00Z")
        if published_to:
            end = published_to if "T" in published_to else published_to + "T23:59:59Z"
            clauses.append("published_at <= ?")
            params.append(to_utc_z(end) if "T" in str(end) else end)
        sql = "SELECT * FROM raw_items WHERE " + " AND ".join(clauses) + " ORDER BY published_at, id"
        rows = self._conn.execute(sql, params).fetchall()
        return [dict(row) for row in rows]

    def upsert_observation(
        self,
        series_key: str,
        observed_at: str,
        value: Optional[float],
        payload: Optional[Dict[str, Any]],
        published_at: Optional[Ts],
        first_seen_at: Ts,
        ingested_at: Ts,
    ) -> int:
        current = self._conn.execute(
            """
            SELECT COALESCE(MAX(vintage), 0) AS v
            FROM observations
            WHERE series_key = ? AND observed_at = ?
            """,
            (series_key, observed_at),
        ).fetchone()
        vintage = int(current["v"]) + 1
        payload_text = json.dumps(payload or {}, separators=(",", ":"), sort_keys=True)
        cur = self._conn.execute(
            """
            INSERT INTO observations (
                series_key, observed_at, vintage, value, payload,
                published_at, first_seen_at, ingested_at
            ) VALUES (?, ?, ?, ?, ?, ?, ?, ?)
            """,
            (
                series_key,
                observed_at,
                vintage,
                value,
                payload_text,
                to_utc_z(published_at) if published_at else None,
                to_utc_z(first_seen_at),
                to_utc_z(ingested_at),
            ),
        )
        obs_id = int(cur.lastrowid)
        self._conn.execute(
            """
            INSERT INTO vintages (
                observation_id, series_key, observed_at, vintage, value, payload,
                first_seen_at, ingested_at
            ) VALUES (?, ?, ?, ?, ?, ?, ?, ?)
            """,
            (
                obs_id,
                series_key,
                observed_at,
                vintage,
                value,
                payload_text,
                to_utc_z(first_seen_at),
                to_utc_z(ingested_at),
            ),
        )
        self._conn.commit()
        return vintage

    def observations_as_of(self, series_key: str, as_of: Ts) -> List[Dict[str, Any]]:
        rows = self._conn.execute(
            """
            SELECT o.*
            FROM observations o
            JOIN (
                SELECT observed_at, MAX(vintage) AS vintage
                FROM observations
                WHERE series_key = ? AND first_seen_at <= ?
                GROUP BY observed_at
            ) latest
              ON latest.observed_at = o.observed_at AND latest.vintage = o.vintage
            WHERE o.series_key = ?
            ORDER BY o.observed_at
            """,
            (series_key, to_utc_z(as_of), series_key),
        ).fetchall()
        out = []
        for row in rows:
            item = dict(row)
            item["payload"] = json.loads(item["payload"] or "{}")
            out.append(item)
        return out

    def list_vintages(self, series_key: str, observed_at: str) -> List[Dict[str, Any]]:
        rows = self._conn.execute(
            """
            SELECT * FROM vintages
            WHERE series_key = ? AND observed_at = ?
            ORDER BY vintage
            """,
            (series_key, observed_at),
        ).fetchall()
        out = []
        for row in rows:
            item = dict(row)
            item["payload"] = json.loads(item["payload"] or "{}")
            out.append(item)
        return out

    def insert_fear_daily(self, row: Dict[str, Any]) -> int:
        current = self._conn.execute(
            """
            SELECT COALESCE(MAX(vintage), 0) AS v
            FROM fear_daily
            WHERE as_of_date = ? AND iso = ? AND topic = ?
            """,
            (row["as_of_date"], row["iso"], row["topic"]),
        ).fetchone()
        vintage = int(current["v"]) + 1
        self._conn.execute(
            """
            INSERT INTO fear_daily (
                as_of_date, iso, topic, fear_index, n_docs, neg_tone, fear_share,
                z_neg_tone, z_fear_share, label, low_confidence, first_seen_at,
                ingested_at, vintage
            ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
            """,
            (
                row["as_of_date"],
                row["iso"],
                row["topic"],
                row.get("fear_index"),
                int(row["n_docs"]),
                row.get("neg_tone"),
                row.get("fear_share"),
                row.get("z_neg_tone"),
                row.get("z_fear_share"),
                row["label"],
                1 if row.get("low_confidence") else 0,
                to_utc_z(row["first_seen_at"]),
                to_utc_z(row["ingested_at"]),
                vintage,
            ),
        )
        self._conn.commit()
        return vintage

    def fear_daily_as_of(
        self,
        as_of: Ts,
        iso: Optional[str] = None,
        topic: Optional[str] = None,
        date_from: Optional[str] = None,
        date_to: Optional[str] = None,
    ) -> List[Dict[str, Any]]:
        clauses = ["f.first_seen_at <= ?"]
        params: List[Any] = [to_utc_z(as_of)]
        if iso:
            clauses.append("f.iso = ?")
            params.append(iso)
        if topic:
            clauses.append("f.topic = ?")
            params.append(topic)
        if date_from:
            clauses.append("f.as_of_date >= ?")
            params.append(date_from)
        if date_to:
            clauses.append("f.as_of_date <= ?")
            params.append(date_to)
        sql = f"""
            WITH ranked AS (
                SELECT f.*,
                       ROW_NUMBER() OVER (
                           PARTITION BY f.as_of_date, f.iso, f.topic
                           ORDER BY f.first_seen_at DESC, f.vintage DESC
                       ) AS rn
                FROM fear_daily f
                WHERE {" AND ".join(clauses)}
            )
            SELECT id, as_of_date, iso, topic, fear_index, n_docs, neg_tone,
                   fear_share, z_neg_tone, z_fear_share, label, low_confidence,
                   first_seen_at, ingested_at, vintage
            FROM ranked
            WHERE rn = 1
            ORDER BY as_of_date, iso, topic
        """
        rows = self._conn.execute(sql, params).fetchall()
        return [dict(row) for row in rows]

    def latest_raw_first_seen(self, as_of: Optional[Ts] = None) -> Optional[str]:
        if as_of is None:
            row = self._conn.execute("SELECT MAX(first_seen_at) AS ts FROM raw_items").fetchone()
        else:
            row = self._conn.execute(
                "SELECT MAX(first_seen_at) AS ts FROM raw_items WHERE first_seen_at <= ?",
                (to_utc_z(as_of),),
            ).fetchone()
        return row["ts"] if row and row["ts"] else None

    def latest_raw_ingested_at(self, as_of: Optional[Ts] = None) -> Optional[str]:
        if as_of is None:
            row = self._conn.execute("SELECT MAX(ingested_at) AS ts FROM raw_items").fetchone()
        else:
            row = self._conn.execute(
                "SELECT MAX(ingested_at) AS ts FROM raw_items WHERE first_seen_at <= ?",
                (to_utc_z(as_of),),
            ).fetchone()
        return row["ts"] if row and row["ts"] else None
