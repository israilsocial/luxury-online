#!/usr/bin/env python3
"""Append a dated line to the '## Work log' section of APPROVAL_QUEUE.md. Creates the section if missing.
It only appends. It never edits or removes older text.
Usage: python tools/queue_log.py "text" [--status done|open|blocked|note] [--file PATH]
       python tools/queue_log.py --list"""
import datetime, sys
from pathlib import Path

sys.stdout.reconfigure(encoding="utf-8", errors="replace")
DEFAULT = Path(__file__).resolve().parent.parent.parent.parent / "vfx-studio" / "pilot" / "APPROVAL_QUEUE.md"
HEAD = "## Work log"


def opt(name, default=None):
    return sys.argv[sys.argv.index(name) + 1] if name in sys.argv and sys.argv.index(name) + 1 < len(sys.argv) else default


def main():
    path = Path(opt("--file", str(DEFAULT)))
    body = path.read_text(encoding="utf-8") if path.exists() else ""
    if "--list" in sys.argv:
        i = body.find(HEAD)
        print(body[i:].strip() if i >= 0 else "no work log yet")
        return 0
    skip = {"--status", "--file"}
    words = [a for i, a in enumerate(sys.argv[1:], 1) if not a.startswith("--") and sys.argv[i - 1] not in skip]
    text = " ".join(words).strip()
    status = opt("--status", "done")
    if not text or status not in ("done", "open", "blocked", "note"):
        sys.exit(__doc__)
    if "—" in text:
        text = text.replace("—", ",")  # house rule: no em dashes
    line = f"- {datetime.date.today().isoformat()} [{status}] {text}\n"
    if HEAD not in body:
        body = body.rstrip("\n") + f"\n\n{HEAD}\n\nAppended by tools/queue_log.py. Nothing here approves anything.\n\n"
    elif not body.endswith("\n"):
        body += "\n"
    path.write_text(body + line, encoding="utf-8")
    print(f"appended to {path}:\n{line.strip()}")
    return 0


sys.exit(main())
