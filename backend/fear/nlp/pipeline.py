"""Lightweight multilingual NLP with optional XLM-R.

Default backend is lexicon + GDELT theme matching so the desk runs on CPU
without model downloads. Set FEAR_NLP_BACKEND=xlmr to opt into a local
XLM-R sentiment model when transformers/torch are installed.
"""

from __future__ import annotations

import os
import re
import unicodedata
from functools import lru_cache
from typing import Any, Dict, Iterable, List, Optional, Sequence

from fear.catalog import load_catalog

SCRIPT_LANGS = (
    ("ja", re.compile(r"[\u3040-\u30ff]")),
    ("zh", re.compile(r"[\u4e00-\u9fff]")),
)
STOPWORDS = {
    "en": {"the", "and", "of", "to", "in", "for", "on"},
    "es": {"el", "la", "los", "las", "de", "del", "que", "y", "en"},
    "pt": {"o", "a", "os", "as", "de", "do", "da", "que", "em", "para"},
    "de": {"der", "die", "das", "und", "den", "von", "zu", "mit"},
    "fr": {"le", "la", "les", "des", "une", "et", "dans", "pour"},
    "it": {"il", "la", "di", "che", "per", "una", "del", "della"},
    "nl": {"de", "het", "een", "van", "en", "voor", "op", "met"},
}


def _fold(text: str) -> str:
    normalized = unicodedata.normalize("NFKD", text or "")
    stripped = "".join(ch for ch in normalized if not unicodedata.combining(ch))
    return stripped.casefold()


def detect_language(text: str, hinted: Optional[str] = None) -> str:
    if hinted:
        hint = hinted.lower()[:2]
        if hint:
            return hint
    sample = text or ""
    for lang, pattern in SCRIPT_LANGS:
        if pattern.search(sample):
            if lang == "zh" and re.search(r"[\u3040-\u30ff]", sample):
                return "ja"
            return lang
    tokens = set(re.findall(r"[a-zA-Z]+", _fold(sample)))
    scores = {lang: len(tokens & words) for lang, words in STOPWORDS.items()}
    best = max(scores, key=scores.get)
    return best if scores[best] else "en"


def _contains_keyword(text: str, keyword: str) -> bool:
    hay = _fold(text)
    needle = _fold(keyword)
    if not needle:
        return False
    if re.search(r"[\u3040-\u30ff\u4e00-\u9fff]", keyword):
        return keyword in (text or "")
    return needle in hay


class LexiconBackend:
    name = "lexicon"

    def __init__(self, catalog: Optional[Dict[str, Any]] = None):
        self.catalog = catalog or load_catalog()

    def sentiment(self, text: str, language: str, tone: Optional[float] = None) -> Dict[str, Any]:
        lexicon = self.catalog.get("fear_lexicon") or {}
        words = list(lexicon.get(language) or []) + list(lexicon.get("en") or [])
        hits = [w for w in words if _contains_keyword(text, w)]
        score = 0.0
        if tone is not None:
            score = max(-1.0, min(1.0, float(tone) / 10.0))
        if hits:
            score = min(score, -0.35) if score else -0.45
        label = "negative" if score < -0.15 or hits else "neutral" if abs(score) <= 0.15 else "positive"
        return {"score": round(score, 4), "label": label, "fear_hits": hits[:8], "backend": self.name}

    def topics(self, text: str, language: str, themes: str = "") -> List[str]:
        found = []
        theme_blob = (themes or "").upper()
        for topic, meta in self.catalog["topics"].items():
            theme_hit = any(theme in theme_blob for theme in meta.get("gdelt_themes") or [])
            keywords = list((meta.get("keywords") or {}).get(language) or [])
            keywords += list((meta.get("keywords") or {}).get("en") or [])
            key_hit = any(_contains_keyword(text, kw) for kw in keywords)
            if theme_hit or key_hit:
                found.append(topic)
        return found


class XlmrBackend:
    name = "xlmr"

    def __init__(self):
        self._pipe = None

    def _load(self):
        if self._pipe is not None:
            return self._pipe
        from transformers import pipeline  # lazy optional dependency

        model_id = os.environ.get(
            "FEAR_XLMR_MODEL",
            "cardiffnlp/twitter-xlm-roberta-base-sentiment",
        )
        self._pipe = pipeline("sentiment-analysis", model=model_id, tokenizer=model_id)
        return self._pipe

    def sentiment(self, text: str, language: str, tone: Optional[float] = None) -> Dict[str, Any]:
        pipe = self._load()
        raw = pipe((text or "")[:256])[0]
        label = str(raw.get("label") or "").lower()
        mapping = {"negative": -0.7, "neutral": 0.0, "positive": 0.7, "label_0": -0.7, "label_1": 0.0, "label_2": 0.7}
        score = mapping.get(label, 0.0)
        polar = "negative" if score < 0 else "positive" if score > 0 else "neutral"
        return {"score": score, "label": polar, "fear_hits": [], "backend": self.name}


@lru_cache(maxsize=1)
def get_backend(name: Optional[str] = None):
    chosen = (name or os.environ.get("FEAR_NLP_BACKEND") or "lexicon").strip().lower()
    if chosen == "xlmr":
        try:
            backend = XlmrBackend()
            backend._load()
            return backend
        except Exception:
            return LexiconBackend()
    return LexiconBackend()


class NlpPipeline:
    def __init__(self, backend=None, catalog=None):
        self.catalog = catalog or load_catalog()
        self.lexicon = LexiconBackend(self.catalog)
        self.backend = backend or get_backend()

    def analyze(
        self,
        text: str,
        language: Optional[str] = None,
        themes: str = "",
        tone: Optional[float] = None,
    ) -> Dict[str, Any]:
        lang = detect_language(text, hinted=language)
        if getattr(self.backend, "name", "") == "xlmr":
            sentiment = self.backend.sentiment(text, lang, tone=tone)
        else:
            sentiment = self.lexicon.sentiment(text, lang, tone=tone)
        topics = self.lexicon.topics(text, lang, themes=themes)
        fear = sentiment["label"] == "negative" or bool(sentiment.get("fear_hits"))
        return {
            "language": lang,
            "sentiment": sentiment,
            "topics": topics,
            "fear": fear,
        }


def analyze_item(item: Dict[str, Any], pipeline: Optional[NlpPipeline] = None) -> Dict[str, Any]:
    pipe = pipeline or NlpPipeline()
    text = item.get("title") or item.get("themes") or ""
    result = pipe.analyze(
        text=text,
        language=item.get("language"),
        themes=item.get("themes") or "",
        tone=item.get("tone"),
    )
    out = dict(item)
    out["nlp"] = result
    return out


def f1_score(y_true: Sequence[str], y_pred: Sequence[str], positive: str = "negative") -> float:
    tp = fp = fn = 0
    for truth, pred in zip(y_true, y_pred):
        if pred == positive and truth == positive:
            tp += 1
        elif pred == positive and truth != positive:
            fp += 1
        elif pred != positive and truth == positive:
            fn += 1
    if tp == 0:
        return 0.0
    precision = tp / (tp + fp)
    recall = tp / (tp + fn)
    return 2 * precision * recall / (precision + recall)


def evaluate_labeled(rows: Iterable[Dict[str, Any]], pipeline: Optional[NlpPipeline] = None) -> Dict[str, float]:
    pipe = pipeline or NlpPipeline()
    by_lang: Dict[str, List[Dict[str, Any]]] = {}
    for row in rows:
        by_lang.setdefault(row["language"], []).append(row)
    report = {}
    for lang, items in sorted(by_lang.items()):
        truth = [item["sentiment"] for item in items]
        pred = [pipe.analyze(item["text"], language=lang, tone=item.get("tone"))["sentiment"]["label"] for item in items]
        report[lang] = round(f1_score(truth, pred), 4)
    return report
