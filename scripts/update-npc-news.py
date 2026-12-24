#!/usr/bin/env python3
"""Refresh same-day Taiwan news headlines for ambient Prontera NPC dialogue."""
from __future__ import annotations

import email.utils
import json
import re
import sys
import urllib.error
import urllib.request
import xml.etree.ElementTree as ET
from datetime import datetime, timezone
from pathlib import Path
from zoneinfo import ZoneInfo

ROOT = Path(__file__).resolve().parents[1]
OUTPUT = ROOT / "ro-survivors-frontend-2026-12-02" / "npc-news.json"
TAIPEI = ZoneInfo("Asia/Taipei")
FEEDS = [
    ("政治", "https://feeds.feedburner.com/rsscna/politics"),
    ("國際", "https://feeds.feedburner.com/rsscna/intworld"),
    ("兩岸", "https://feeds.feedburner.com/rsscna/mainland"),
    ("財經", "https://feeds.feedburner.com/rsscna/finance"),
    ("科技", "https://feeds.feedburner.com/rsscna/technology"),
    ("生活", "https://feeds.feedburner.com/rsscna/lifehealth"),
    ("社會", "https://feeds.feedburner.com/rsscna/social"),
    ("地方", "https://feeds.feedburner.com/rsscna/local"),
    ("文化", "https://feeds.feedburner.com/rsscna/culture"),
    ("運動", "https://feeds.feedburner.com/rsscna/sport"),
    ("娛樂", "https://feeds.feedburner.com/rsscna/stars"),
]


def clean_text(value: str) -> str:
    value = re.sub(r"<[^>]+>", " ", value or "")
    return re.sub(r"\s+", " ", value).strip()


def parse_date(value: str):
    try:
        parsed = email.utils.parsedate_to_datetime(value)
        if parsed.tzinfo is None:
            parsed = parsed.replace(tzinfo=timezone.utc)
        return parsed.astimezone(TAIPEI)
    except (TypeError, ValueError, OverflowError):
        return None


def child(entry, *names):
    for name in names:
        node = entry.find(name)
        if node is not None:
            return node
    return None


def fetch_feed(category: str, url: str, today: str):
    request = urllib.request.Request(
        url,
        headers={"User-Agent": "RO-Survivors-Prontera-NPC-News/1.0"},
    )
    with urllib.request.urlopen(request, timeout=20) as response:
        payload = response.read(2_000_000)
    root = ET.fromstring(payload)
    entries = root.findall(".//item") or root.findall(".//{*}entry")
    found = []
    for entry in entries:
        title_node = child(entry, "title", "{*}title")
        date_node = child(entry, "pubDate", "{*}published", "{*}updated")
        link_node = child(entry, "link", "{*}link")
        title = clean_text("".join(title_node.itertext())) if title_node is not None else ""
        published = parse_date("".join(date_node.itertext())) if date_node is not None else None
        link = ""
        if link_node is not None:
            link = (link_node.text or "").strip() or link_node.attrib.get("href", "")
        if not title or not published or published.date().isoformat() != today:
            continue
        found.append({
            "title": title[:180],
            "category": category,
            "publishedAt": published.isoformat(),
            "url": link,
        })
    return found


def main():
    now = datetime.now(TAIPEI)
    today = now.date().isoformat()
    articles, seen, failures = [], set(), []
    for category, url in FEEDS:
        try:
            for item in fetch_feed(category, url, today):
                if item["title"] not in seen:
                    seen.add(item["title"])
                    articles.append(item)
        except (OSError, ET.ParseError, urllib.error.URLError, TimeoutError) as exc:
            failures.append(f"{category}: {type(exc).__name__}")
    articles.sort(key=lambda item: item["publishedAt"], reverse=True)
    if not articles:
        print("No same-day headlines retrieved; leaving previous data untouched.", file=sys.stderr)
        return 0
    document = {
        "date": today,
        "updatedAt": now.isoformat(),
        "articles": articles[:24],
    }
    OUTPUT.parent.mkdir(parents=True, exist_ok=True)
    rendered = json.dumps(document, ensure_ascii=False, indent=2) + "\n"
    if not OUTPUT.exists() or OUTPUT.read_text(encoding="utf-8") != rendered:
        OUTPUT.write_text(rendered, encoding="utf-8")
        print(f"Updated NPC news with {len(document['articles'])} headlines.")
    else:
        print("NPC news is already current.")
    if failures:
        print("Some feeds were unavailable: " + "; ".join(failures), file=sys.stderr)
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
