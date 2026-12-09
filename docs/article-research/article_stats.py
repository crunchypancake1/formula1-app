"""Objective stats for an article.md, whatever its layout: word count of the body prose, headline,
standfirst, and any quotation marks (candidates for invented quotes). Usage: article_stats.py <article.md>"""

import json
import re
import sys
from pathlib import Path

text = Path(sys.argv[1]).read_text()
front: dict[str, str] = {}
body = text
if text.startswith("---"):
    _, head, body = text.split("---", 2)
    for line in head.splitlines():
        if ":" in line:
            key, value = line.split(":", 1)
            front[key.strip()] = value.strip().strip("'\"")
lines = body.strip().splitlines()
headline = front.get("headline")
if not headline and lines and lines[0].startswith("# "):
    headline = lines[0][2:].strip()
    lines = lines[1:]
standfirst = front.get("standfirst")
if not standfirst:
    first = next((l for l in lines if l.strip()), "")
    if re.match(r"^\s*[*_>]", first):
        standfirst = first.strip("*_> ").strip()
prose = "\n".join(
    l for l in lines
    if not l.lstrip().startswith(("|", "![", "#", "<")) and l.strip() not in ("---", "***")
)
prose = re.sub(r"\[\[[^\]]+\]\]", "", prose)
words = re.findall(r"[A-Za-z0-9'’-]+", prose)
quotes = re.findall(r"[\"“][^\"”]{3,200}[\"”]", prose)
print(json.dumps({
    "headline": headline,
    "standfirst": standfirst,
    "body_words": len(words),
    "quoted_passages": quotes,
    "tables": sum(1 for l in lines if l.lstrip().startswith("|---") or l.lstrip().startswith("|:")),
    "images": len(re.findall(r"!\[", body)),
}, indent=1, ensure_ascii=False))
