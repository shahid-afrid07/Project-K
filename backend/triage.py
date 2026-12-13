"""Classification, urgency, sentiment, extraction."""
from typing import List, Tuple, Optional
from datetime import datetime, timezone
from schemas import Category, Urgency, Sentiment
from database import Email
import re
import os
import csv
from sklearn.feature_extraction.text import TfidfVectorizer
from sklearn.linear_model import LogisticRegression
from sklearn.pipeline import Pipeline


# ---- Category classification ----

# Keyword rules for each category (used as fallback and for reason_tags)
CATEGORY_KEYWORDS = {
    Category.bug: [
        "bug", "error", "crash", "broken", "not working", "issue", "problem",
        "fail", "failure", "exception", "traceback", "500", "404", "glitch",
        "defect", "malfunction", "doesn't work", "does not work", "stuck",
        "freeze", "hang", "slow", "lag", "timeout", "site down", "outage",
        "rate limit", "rate limited", "429", "blocking", "critical", "down",
        "production down", "unavailable", "not responding", "503", "502",
        "gateway", "connection refused", "connection timeout",
    ],
    Category.refund: [
        "refund", "charge", "charged", "billing", "money back",
        "return", "cancel subscription", "dispute", "overcharged", "double charge",
        "charged twice", "unauthorized", "refund request", "reimburse",
        "prorated", "reimbursement", "chargeback",
    ],
    Category.inquiry: [
        "question", "ask", "how to", "how do i", "where is", "when will",
        "information", "details", "clarify", "explain", "guide", "help",
        "support", "assist", "wondering", "curious", "need to know",
    ],
    Category.spam: [
        "promotion", "offer", "discount", "sale", "buy now", "limited time",
        "click here", "free", "winner", "congratulations", "prize",
        "marketing", "newsletter", "unsubscribe", "viagra", "casino",
    ],
}

# ML model cache
_classifier = None
_vectorizer = None


def _get_classifier():
    """Load or train the TF-IDF + Logistic Regression classifier."""
    global _classifier, _vectorizer

    if _classifier is not None:
        return _classifier, _vectorizer

    training_path = os.path.join(os.path.dirname(__file__), "training_data.csv")
    if not os.path.exists(training_path):
        return None, None

    with open(training_path, newline="", encoding="utf-8") as source:
        rows = [row for row in csv.DictReader(source) if row.get("text", "").strip() and row.get("category", "").strip()]
    rows = [row for row in rows if row["category"] in {category.value for category in Category}]
    if len(rows) < 4 or len({row["category"] for row in rows}) < 2:
        return None, None

    texts = [row["text"].strip() for row in rows]
    labels = [row["category"].strip() for row in rows]

    _vectorizer = TfidfVectorizer(
        max_features=5000,
        ngram_range=(1, 2),
        stop_words="english",
        min_df=1,
    )
    X = _vectorizer.fit_transform(texts)

    _classifier = LogisticRegression(
        max_iter=1000,
        class_weight="balanced",
        random_state=42,
    )
    _classifier.fit(X, labels)

    return _classifier, _vectorizer


def _contains_phrase(text: str, phrase: str) -> bool:
    """Match a keyword or phrase only at whole-word boundaries."""
    return re.search(r"(?<!\w)" + re.escape(phrase) + r"(?!\w)", text, re.IGNORECASE) is not None


def classify_email(
    sender_name: str,
    sender_email: str,
    subject: str,
    body: str,
) -> Tuple[Category, float, List[str]]:
    """
    Classify email into category with confidence and reason_tags.
    Combines keyword rules + TF-IDF/LogisticRegression (trained on training_data.csv).
    Returns (category, confidence, reason_tags).
    """
    text = f"{subject} {body}"
    critical_matches = [phrase for phrase in ("cannot log in", "security breach") if _contains_phrase(text, phrase)]
    if critical_matches:
        return Category.bug, 0.99, critical_matches


    # Get keyword matches for reason_tags
    matched_keywords = []
    keyword_scores = {}
    for cat, keywords in CATEGORY_KEYWORDS.items():
        count = sum(1 for kw in keywords if _contains_phrase(text, kw))
        if count > 0:
            keyword_scores[cat] = count
            matched_keywords.extend([kw for kw in keywords if _contains_phrase(text, kw)])

    # Try ML classifier
    clf, vec = _get_classifier()
    ml_cat = None
    ml_confidence = 0.0

    if clf is not None and vec is not None:
        try:
            X = vec.transform([text])
            ml_cat = clf.predict(X)[0]
            proba = clf.predict_proba(X)[0]
            ml_confidence = max(proba)
            ml_cat = Category(ml_cat)
        except Exception:
            ml_cat = None

    # Combine: prefer ML if confident, else keyword rules
    if ml_cat is not None and ml_confidence > 0.5:
        best_cat = ml_cat
        confidence = ml_confidence
    elif keyword_scores:
        best_cat = max(keyword_scores, key=keyword_scores.get)
        confidence = min(0.5 + keyword_scores[best_cat] * 0.1, 0.95)
    else:
        best_cat = Category.inquiry
        confidence = 0.3
        matched_keywords = ["no keywords matched"]

    # Deduplicate reason_tags
    reason_tags = list(dict.fromkeys(matched_keywords))[:10]

    return best_cat, confidence, reason_tags


# ---- Urgency scoring ----

URGENCY_BASE = {
    Category.bug: Urgency.medium,
    Category.refund: Urgency.medium,
    Category.inquiry: Urgency.low,
    Category.spam: Urgency.low,
}

CRITICAL_KEYWORDS = [
    "site down", "data loss", "security breach", "all users", "cannot log in",
    "production down", "outage", "breach", "hacked", "leak", "password leak",
    "data breach", "ransomware", "compromised",
]

URGENT_KEYWORDS = [
    "urgent", "immediately", "asap", "today", "right now", "emergency",
    "critical", "blocking", "showstopper", "deadline", "escalate",
]


def compute_urgency(
    category: Category,
    subject: str,
    body: str,
    sentiment: Sentiment,
    current_urgency: Urgency = Urgency.low,
) -> Urgency:
    """
    Compute urgency from base + keywords + sentiment.
    Rules:
    - Base: bug=medium, refund=medium, inquiry=low, spam=low
    - Critical keywords -> critical (for bugs)
    - Urgent words -> raise one level
    - Angry sentiment -> raise one level
    - Never exceed critical. Spam stays low.
    """
    if category == Category.spam:
        return Urgency.low

    text = f"{subject} {body}"
    urgency = URGENCY_BASE.get(category, Urgency.low)

    # Critical keywords for bugs
    if category == Category.bug:
        for kw in CRITICAL_KEYWORDS:
            if _contains_phrase(text, kw):
                return Urgency.critical

    # Urgent words -> raise one level
    for kw in URGENT_KEYWORDS:
        if _contains_phrase(text, kw):
            urgency = _raise_urgency(urgency)
            break

    # Angry sentiment -> raise one level
    if sentiment == Sentiment.angry:
        urgency = _raise_urgency(urgency)

    return urgency


def _raise_urgency(level: Urgency, steps: int = 1) -> Urgency:
    """Raise urgency by N steps, capped at critical."""
    order = [Urgency.low, Urgency.medium, Urgency.high, Urgency.critical]
    idx = order.index(level)
    return order[min(idx + steps, len(order) - 1)]


# ---- Sentiment ----

ANGRY_PHRASES = (
    "angry", "furious", "unacceptable", "terrible", "worst", "hate",
    "frustrated", "frustrating", "disappointed", "ridiculous", "fed up",
    "upset", "unacceptable service",
)
HAPPY_PHRASES = (
    "thank", "great", "excellent", "happy", "love", "amazing",
    "wonderful", "perfect", "appreciate", "pleased", "glad",
)

def compute_sentiment(text: str) -> Sentiment:
    """
    Use VADER polarity, with explicit anger language required for angry sentiment.
    Routine negative issue reports should not be mistaken for customer anger.
    """
    try:
        from vaderSentiment.vaderSentiment import SentimentIntensityAnalyzer
        analyzer = SentimentIntensityAnalyzer()
        score = analyzer.polarity_scores(text)["compound"]
        has_anger_language = any(_contains_phrase(text, phrase) for phrase in ANGRY_PHRASES)
        if score <= -0.4 and has_anger_language:
            return Sentiment.angry
        elif score >= 0.4 and any(_contains_phrase(text, phrase) for phrase in HAPPY_PHRASES):
            return Sentiment.happy
        return Sentiment.neutral
    except Exception:
        # Fallback: simple keyword check
        text_lower = text.lower()
        if any(_contains_phrase(text_lower, phrase) for phrase in ANGRY_PHRASES):
            return Sentiment.angry
        if any(_contains_phrase(text_lower, phrase) for phrase in HAPPY_PHRASES):
            return Sentiment.happy
        return Sentiment.neutral


# ---- Extraction ----

ORDER_ID_PATTERNS = [
    r"ORD-\d+",
    r"order\s*#?\s*(\d+)",
    r"order\s*id\s*[:#]?\s*(\d+)",
    r"order\s*number\s*[:#]?\s*(\d+)",
    r"order\s*no\.?\s*(\d+)",  # "order no. 4521" or "order no 4521"
]

ACCOUNT_ID_PATTERNS = [
    r"ACC-\d+",
    r"ACC\d+",  # "ACC789" without dash
    r"account\s*#?\s*(\d+)",
    r"account\s*id\s*[:#]?\s*(\d+)",
    r"account\s*number\s*[:#]?\s*(\d+)",
]


def extract_entities(
    sender_email: str,
    subject: str,
    body: str,
) -> Tuple[Optional[str], Optional[str], str, str]:
    """
    Extract order_id, account_id, summary, requested_action.
    Returns (order_id, account_id, summary, requested_action).
    """
    text = f"{subject} {body}"

    order_id = _extract_order_id(text)
    account_id = _extract_account_id(text)
    summary = _extract_summary(text)
    requested_action = _extract_action(text)

    return order_id, account_id, summary, requested_action


def _extract_order_id(text: str) -> Optional[str]:
    for pattern in ORDER_ID_PATTERNS:
        match = re.search(pattern, text, re.IGNORECASE)
        if match:
            if match.groups():
                return f"ORD-{match.group(1)}"
            return match.group(0).upper()
    return None


def _extract_account_id(text: str) -> Optional[str]:
    for pattern in ACCOUNT_ID_PATTERNS:
        match = re.search(pattern, text, re.IGNORECASE)
        if match:
            if match.groups():
                return f"ACC-{match.group(1)}"
            # Normalize ACC789 to ACC-789
            matched = match.group(0).upper()
            if matched.startswith("ACC") and not matched.startswith("ACC-"):
                num = matched[3:]
                if num.isdigit():
                    return f"ACC-{num}"
            return matched
    return None


def _extract_summary(text: str) -> str:
    """First meaningful sentence (skip greetings, signatures)."""
    # Split into sentences
    sentences = re.split(r"[.!?]+", text)
    skip_starts = ["hi", "hello", "dear", "hey", "thanks", "thank you", "regards", "sincerely", "best"]

    for s in sentences:
        s = s.strip()
        if len(s) < 10:
            continue
        first_word = s.split()[0].lower() if s.split() else ""
        if first_word in skip_starts:
            continue
        return s[:200] + ("..." if len(s) > 200 else "")

    # Fallback: first 200 chars
    return text[:200] + ("..." if len(text) > 200 else "")


def _extract_action(text: str) -> str:
    """Find requested action from keywords."""
    text_lower = text.lower()
    actions = [
        "refund", "fix", "cancel", "update", "change", "investigate", "look into",
        "resolve", "escalate", "contact", "call", "email", "send", "replace",
        "return", "exchange", "upgrade", "downgrade", "activate", "deactivate",
    ]

    for action in actions:
        if action in text_lower:
            return action.capitalize()

    # Default based on question marks
    if "?" in text:
        return "Answer question"

    return "Review"
