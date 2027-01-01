"""Safe XML parsing for future RSS ingest. GDELT GKG itself is TSV."""

from __future__ import annotations

from defusedxml import ElementTree as ET


def parse_xml(data: bytes):
    return ET.fromstring(data)
