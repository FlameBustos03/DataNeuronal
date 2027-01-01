import json
import os
from pathlib import Path

from fear.nlp.pipeline import NlpPipeline, detect_language, evaluate_labeled, get_backend

LABELED = Path(__file__).resolve().parent / "fixtures" / "nlp" / "labeled.json"


def test_detect_language_scripts_and_hints():
    assert detect_language("戦争と停戦") == "ja"
    assert detect_language("通货膨胀上升") == "zh"
    assert detect_language("ignored", hinted="pt") == "pt"


def test_lexicon_topics_and_fear_multilingual():
    pipe = NlpPipeline()
    en = pipe.analyze("US inflation and CPI jump as prices rise", language="en", themes="ECON_INFLATION", tone=-3.2)
    es = pipe.analyze("Aranceles y guerra comercial preocupan a Mexico", language="es", themes="ECON_TRADE", tone=-2.8)
    ja = pipe.analyze("日銀が利上げを検討、政策金利に注目", language="ja", themes="ECON_INTEREST_RATES", tone=-2.4)
    assert "inflation" in en["topics"]
    assert "tariffs" in es["topics"]
    assert "central_banks" in ja["topics"]
    assert en["fear"] is True


def test_default_backend_is_lexicon_and_xlmr_is_opt_in(monkeypatch):
    get_backend.cache_clear()
    monkeypatch.delenv("FEAR_NLP_BACKEND", raising=False)
    backend = get_backend()
    assert backend.name == "lexicon"
    monkeypatch.setenv("FEAR_NLP_BACKEND", "xlmr")
    get_backend.cache_clear()
    fallback = get_backend()
    # transformers is not a required dependency; opt-in falls back cleanly.
    assert fallback.name in {"lexicon", "xlmr"}
    get_backend.cache_clear()


def test_labeled_fixture_reports_f1_by_language():
    rows = json.loads(LABELED.read_text(encoding="utf-8"))
    report = evaluate_labeled(rows)
    assert set(report) >= {"en", "es", "pt", "de", "fr", "ja", "zh"}
    assert report["en"] >= 0.5
    assert all(0.0 <= score <= 1.0 for score in report.values())
