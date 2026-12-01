#!/usr/bin/env python3
"""Read-only coverage audit of the published GoodWorld news translation archive.

Reports technical completeness only. Machine output is NOT native-language reviewed.
A complete check uses actual published IDs and all three source text fields, not
just the count of entries in a translation JSON file.
"""
import json
import os
import pathlib
import sys
from datetime import datetime, timezone

from translate_news import ROOT, OUT, TARGETS, get_public_feed


def audit():
    feed = get_public_feed()
    published = {story["id"]: story for story in feed}
    results = {}
    for language in TARGETS:
        path = OUT / (language + ".json")
        try:
            document = json.loads(path.read_text(encoding="utf-8"))
            entries = document.get("stories", {})
            if not isinstance(entries, dict):
                raise ValueError("stories is not an object")
            missing = []
            stale = []
            invalid = []
            for story_id, source in published.items():
                entry = entries.get(story_id)
                if not isinstance(entry, dict):
                    missing.append(story_id)
                    continue
                if any(not isinstance(entry.get(field), str) or
                       not entry[field].strip() for field in ("title", "summary", "body")):
                    invalid.append(story_id)
                if any(entry.get("original_" + field) != source.get(field)
                       for field in ("title", "summary", "body")):
                    stale.append(story_id)
            withdrawn = [story_id for story_id in entries if story_id not in published]
            results[language] = {
                "translated": len(published) - len(missing),
                "missing": len(missing),
                "stale": len(stale),
                "invalid": len(invalid),
                "withdrawn_in_file": len(withdrawn),
                "complete": not (missing or stale or invalid or withdrawn),
            }
        except (OSError, ValueError, TypeError) as error:
            results[language] = {
                "translated": 0, "missing": len(published),
                "stale": 0, "invalid": 0, "withdrawn_in_file": 0,
                "complete": False, "error": str(error),
            }
    summary = {
        "checked_at": datetime.now(timezone.utc).isoformat(),
        "published_stories": len(published),
        "target_languages": len(TARGETS),
        "technically_complete_languages": sum(v["complete"] for v in results.values()),
        "missing_or_stale_translations": sum(v["missing"] + v["stale"] for v in results.values()),
        "quality_notice": "Machine-translated content; this audit does not certify native-language editorial quality.",
        "languages": results,
    }
    output = ROOT / "translation-health.json"
    temp = output.with_suffix(".json.tmp")
    temp.write_text(json.dumps(summary, ensure_ascii=False, indent=2) + "\n", encoding="utf-8")
    os.replace(temp, output)
    heading = "| Language | Ready | Missing | Stale | Invalid | Withdrawn in file |\n|---|---:|---:|---:|---:|---:|\n"
    rows = "".join(
        "| " + lang + " | " +
        " | ".join(str(results[lang][field]) for field in
                   ("translated", "missing", "stale", "invalid", "withdrawn_in_file")) + " |\n"
        for lang in TARGETS
    )
    markdown = (
        "## GoodWorld published-story translation coverage\n\n"
        + "English originals: " + str(len(published)) + "\n\n"
        + "Technical completeness only; translation quality requires editorial review.\n\n"
        + heading + rows
    )
    print(markdown, flush=True)
    job_summary = os.environ.get("GITHUB_STEP_SUMMARY")
    if job_summary:
        with open(job_summary, "a", encoding="utf-8") as file:
            file.write(markdown)
    if "--strict" in sys.argv and summary["technically_complete_languages"] != len(TARGETS):
        raise SystemExit("Translation archive has incomplete languages")
    return summary


if __name__ == "__main__":
    audit()
