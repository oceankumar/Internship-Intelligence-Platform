"""Is this job real? Looks the link up on the employer's own board and reads the message for scam signs."""

from __future__ import annotations

import re

from .engine.index import Index
from .ingest.crawl import bare_url

_URL = re.compile(r"https?://[^\s<>\"')]+", re.I)
_BOARDS = re.compile(r"(greenhouse\.io|lever\.co|ashbyhq\.com|smartrecruiters\.com|keka\.com|workable\.com|myworkdayjobs\.com|icims\.com|successfactors\.|oraclecloud\.com|recruitee\.com|zohorecruit\.)", re.I)
_LISTING = re.compile(r"(linkedin\.com|naukri\.com|internshala\.com|indeed\.|glassdoor\.|foundit\.|wellfound\.com|shine\.com|unstop\.com)", re.I)
_SHORT = re.compile(r"(bit\.ly|tinyurl\.com|forms\.gle|docs\.google\.com/forms|t\.me|wa\.me|cutt\.ly|rb\.gy|t\.co/)", re.I)
SIGNS = [
    ("It asks you to pay", r"registration fee|security deposit|training fee|joining fee|processing fee|refundable (?:amount|deposit|fee)|pay (?:rs|₹|inr)\.? ?\d|laptop (?:charge|deposit)", "Employers don't charge people to apply, train or join."),
    ("It asks for an OTP, PIN or bank login", r"\botp\b|upi pin|atm pin|net ?banking|cvv|screen ?shar(?:e|ing) app|anydesk", "No employer needs these."),
    ("The email isn't from a company", r"[\w.+-]+@(?:gmail|yahoo|outlook|hotmail|rediffmail)\.", "Recruiters usually write from the company's own domain."),
    ("It moves you to WhatsApp or Telegram", r"whats ?app|telegram|t\.me/|wa\.me/", "Common in scams, because chats are hard to trace."),
    ("It offers a job without an interview", r"no interview|without (?:any )?interview|direct(?:ly)? (?:selected|joining|selection)|you (?:are|have been) (?:selected|shortlisted) (?:for|without)", "Real offers follow a conversation."),
    ("It pays for small online tasks", r"like (?:youtube )?videos|rate hotels|(?:daily|per day) (?:income|earning|payout)|earn (?:rs|₹|inr|\$)? ?\d[\d,]* (?:daily|per day)|part[- ]time.{0,25}work from (?:home|mobile)", "Often followed by a request for a deposit."),
    ("It rushes you", r"(?:only|last) (?:few|\d+) (?:seats|slots)|limited (?:seats|slots)|(?:reply|pay|confirm) (?:within|in) \d+ (?:hours?|minutes?)|urgent(?:ly)? (?:reply|confirm|join)", "An honest employer gives you time."),
]


def read_message(text: str) -> tuple[list[str], list[dict]]:
    links = [u.rstrip(".,;:!?") for u in _URL.findall(text)]
    return links[:5], [{"sign": sign, "why": why, "quote": m.group(0)[:80]} for sign, pattern, why in SIGNS if (m := re.search(pattern, text, re.I))]


def lookup(index: Index, link: str) -> dict | None:
    table = getattr(index, "by_url", None)
    if table is None:
        table = index.by_url = {bare_url(j["url"]).lower(): j for j in index.jobs}
    return table.get(bare_url(link).lower())


def kind(link: str) -> str:
    return "board" if _BOARDS.search(link) else "listing" if _LISTING.search(link) else "short" if _SHORT.search(link) else "other"
