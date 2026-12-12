"""Smart ticket routing to teams."""
from typing import Optional
from database import Ticket, SlaConfig
from schemas import Category, Team
import re


def assign_team(
    category: Category,
    order_id: Optional[str] = None,
    account_id: Optional[str] = None,
    refund_amount: Optional[float] = None,
    sla: Optional[SlaConfig] = None,
) -> Team:
    """
    Route ticket to team based on category + rules.
    - bug -> tech
    - refund -> finance (or senior_review if amount >= threshold)
    - inquiry -> support
    - spam -> none
    """
    if category == Category.bug:
        return Team.tech
    elif category == Category.refund:
        # Check if amount exceeds senior review threshold
        threshold = sla.senior_review_amount if sla else 1000.0
        if refund_amount and refund_amount >= threshold:
            return Team.senior_review
        return Team.finance
    elif category == Category.inquiry:
        return Team.support
    elif category == Category.spam:
        return Team.none
    return Team.none


def _extract_refund_amount(text: str) -> Optional[float]:
    """Extract dollar amount from refund request text."""
    # Match $XXX, XXX dollars, XXX.XX, etc.
    amount = r"((?:\d{1,3}(?:,\d{3})+|\d+)(?:\.\d{1,2})?)"
    patterns = [
        r"\$" + amount,
        amount + r"\s*dollars?",
        amount + r"\s*usd",
        r"amount\s*[:$]?\s*" + amount,
        r"charged\s*[:$]?\s*" + amount,
    ]
    for pattern in patterns:
        match = re.search(pattern, text, re.IGNORECASE)
        if match:
            try:
                return float(match.group(1).replace(",", ""))
            except ValueError:
                pass
    return None
