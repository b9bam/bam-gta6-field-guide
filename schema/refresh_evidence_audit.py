#!/usr/bin/env python3
"""Rewrite verified cheat passages in evidence_audit.md from data/cheats.json."""
import json
import re
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
AUDIT = Path(__file__).with_name("evidence_audit.md")
LINE = (
    "What was checked on each card: the title, the unlock line, the how or body, and any note. "
    "A number, place, name, step, or condition in those fields has to show up in that passage. "
    "Filing labels that are not a claim about the game world are called out and are not treated as extra facts: "
    "cheat type (Player, Combat, Vehicle, Environment, Screen filter) and the chapter-6 gate shown as Story complete. "
    "The cheat button row is only the D-pad sequence in the quote. Holding LB and RB is a hint on the card, "
    "not part of the cheat data or the verified claim. "
    "A note that says two outlets disagree is allowed only on a single-source row, so those two cheats were demoted."
)

def main():
    cheats = json.loads((ROOT / "data" / "cheats.json").read_text())["cheats"]
    by_id = {row["id"]: row for row in cheats if row.get("verification_status") == "verified" and row["id"].startswith("cheat:")}
    text = AUDIT.read_text()
    lines = text.splitlines()
    if not lines or not lines[4].startswith("What was checked"):
        raise SystemExit("evidence_audit.md line 5 is not the method paragraph")
    lines[4] = LINE
    text = "\n".join(lines) + ("\n" if text.endswith("\n") else "")

    def replace_passage(match):
        cheat_id = match.group(1)
        cheat = by_id.get(cheat_id)
        if not cheat:
            return match.group(0)
        source = next(item for item in cheat["sources"] if item.get("evidence"))
        evidence = source["evidence"].replace('"', "'")
        return f'### {cheat_id}\n\nPassage, {source["source_name"]}: "{evidence}"'

    updated, count = re.subn(
        r"### (cheat:[a-z0-9-]+)\n\nPassage(?:, [^:\n]*)?: \"[^\"]*\"",
        replace_passage,
        text,
    )
    if count != len(by_id):
        raise SystemExit(f"updated {count} passages, expected {len(by_id)}")
    AUDIT.write_text(updated)
    print(f"refreshed {count} cheat passages")

if __name__ == "__main__":
    main()
