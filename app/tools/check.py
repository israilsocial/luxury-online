#!/usr/bin/env python3
"""One-command check: typecheck, engine tests, browser tests. Prints one line per step.
Shows detail only for failures. Known failures live in tools/known-failures.txt.
Usage: python tools/check.py [--no-browser]"""
import json, subprocess, sys, time
from pathlib import Path

sys.stdout.reconfigure(encoding="utf-8", errors="replace")
APP = Path(__file__).resolve().parent.parent
KNOWN = APP / "tools" / "known-failures.txt"


def run(cmd):
    t = time.time()
    p = subprocess.run(cmd, cwd=APP, shell=True, capture_output=True, text=True, encoding="utf-8", errors="replace")
    return p.returncode, p.stdout, p.stderr, time.time() - t


def tail(text, n=25):
    return "\n".join(text.strip().splitlines()[-n:])


def titles(suite, out):
    for s in suite.get("suites", []):
        titles(s, out)
    for spec in suite.get("specs", []):
        status = "ok"
        for t in spec.get("tests", []):
            if t.get("status") == "unexpected":
                status = "fail"
            elif t.get("status") == "flaky" and status == "ok":
                status = "flaky"
        out.append((spec["title"], status))


def main():
    bad = 0
    code, out, err, sec = run("npm run typecheck --silent")
    print(f"typecheck  {'PASS' if code == 0 else 'FAIL'}  {sec:.0f}s")
    if code:
        bad += 1
        print(tail(out + err))

    code, out, err, sec = run("npm test --silent")
    line = next((l for l in out.splitlines() if l.startswith(("# pass", "ℹ pass"))), "")
    print(f"engine     {'PASS' if code == 0 else 'FAIL'}  {sec:.0f}s  {line.strip()}")
    if code:
        bad += 1
        print(tail(out + err))

    if "--no-browser" not in sys.argv:
        code, out, err, sec = run("npx playwright test --reporter=json --retries=1")
        try:
            data = json.loads(out)
        except json.JSONDecodeError:
            print(f"browser    FAIL  {sec:.0f}s  no JSON report")
            print(tail(out + err))
            bad += 1
        else:
            res = []
            for s in data.get("suites", []):
                titles(s, res)
            known = [k.strip() for k in KNOWN.read_text(encoding="utf-8").splitlines() if k.strip() and not k.startswith("#")] if KNOWN.exists() else []
            fails = [t for t, s in res if s == "fail"]
            new = [t for t in fails if not any(k in t for k in known)]
            flaky = [t for t, s in res if s == "flaky"]
            ok = sum(1 for _, s in res if s == "ok")
            print(f"browser    {'PASS' if not new else 'FAIL'}  {sec:.0f}s  {ok}/{len(res)} ok, {len(fails) - len(new)} known, {len(new)} new, {len(flaky)} flaky")
            for t in new:
                print(f"  NEW FAIL: {t}")
            for t in flaky:
                print(f"  flaky: {t}")
            bad += bool(new)
    print("RESULT", "ALL PASS" if not bad else f"{bad} step(s) failed")
    return 1 if bad else 0


sys.exit(main())
