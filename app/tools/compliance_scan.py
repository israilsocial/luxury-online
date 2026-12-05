#!/usr/bin/env python3
"""Compliance text scan. Flags risky wording and checks required statements exist.
It only flags. A person decides. It is not legal advice.
Scans: src/*.ts string literals, index.html text, catalog.json, games/**/*.json.
Add more files (store listing draft, etc.) with --extra FILE. Use --verbose to list negated hits.
Usage: python tools/compliance_scan.py [--extra FILE ...] [--verbose]
Exit 1 only when a REQUIRED statement is missing."""
import html, json, re, sys
from pathlib import Path

sys.stdout.reconfigure(encoding="utf-8", errors="replace")
APP = Path(__file__).resolve().parent.parent
VERBOSE = "--verbose" in sys.argv

# (label, regex, why). Hits not negated in the same sentence are REVIEW.
RISKY = [
    ("real money", r"real[- ]money|real cash|real prizes?|real rewards?", "implies real-money play or payout"),
    ("cash out", r"cash[- ]?out|withdraw\w*|redeem\w*|payouts? to your", "implies money leaves the app"),
    ("deposit", r"deposit\w*|top[- ]?up|add funds", "implies paid funds"),
    ("purchase", r"\bbuy\b|purchas\w+|in-app purchase|checkout", "implies paid coins"),
    ("gambling", r"gambl\w+|wager\w*|\bcasino\b|\bbetting\b", "store rules treat these terms with care"),
    ("earn money", r"earn (real )?(money|cash)|make money|\bprofit\w*|get rich|win big money", "income claim"),
    ("guarantee", r"guarantee\w*|\bsure win|always win|can'?t lose|risk[- ]free", "outcome claim"),
    ("odds claim", r"best odds|high(est)? (rtp|payout)|loose slots?|hot streak due", "odds or RTP claim"),
    ("urgency", r"limited time|last chance|hurry|act now|don'?t miss|only today|expires? (in|soon)", "pressure wording"),
    ("child appeal", r"\bkids?\b|\bchild(ren)?\b|toddler|\bbaby\b", "child appeal conflicts with an adult-only app"),
    ("free money", r"free money|free cash|free prizes?", "implies real value"),
]
NEGATORS = r"\b(no|not|never|without|cannot|can'?t|don'?t|doesn'?t|do not|does not|nor|none|neither|isn'?t|aren'?t|unable)\b"

# (label, regex, level, why)
REQUIRED = [
    ("adults only (18+)", r"18\+|18 or older|18 years|aged 18|18 and older", "REQUIRED", "age statement"),
    ("no real-money rewards", r"no real[- ]money|no monetary value|not real money|no cash value", "REQUIRED", "credits are not money"),
    ("entertainment only", r"entertainment", "REQUIRED", "purpose statement"),
    ("no real-money gambling", r"no real[- ]money gambling|does not offer real|simulated", "REQUIRED", "simulated play statement"),
    ("no purchases stated", r"no purchases?|no in-app purchases?|cannot buy|cannot be (purchased|bought)|nothing to buy|no payments?|free to play", "RECOMMENDED", "state if true"),
    ("success disclaimer", r"success at (social|simulated|this)|does not (imply|guarantee)|past (success|results)", "RECOMMENDED", "industry-standard social casino line"),
    ("help resource", r"problem gambling|1-800-gambler|begambleaware|gamblinghelp|gamcare|helpline|help line", "RECOMMENDED", "responsible play support"),
]
ROUTES = ["privacy", "terms", "responsible-play", "support", "account-deletion", "how-to-play"]

corpus = []  # (file, line, text)


def line_of(src, pos):
    return src.count("\n", 0, pos) + 1


def add_ts(path):
    src = path.read_text(encoding="utf-8")
    pat = re.compile(r"(//[^\n]*|/\*[\s\S]*?\*/)|('(?:\\.|[^'\\\n])*'|\"(?:\\.|[^\"\\\n])*\"|`(?:\\.|[^`\\])*`)")
    for m in pat.finditer(src):
        if m.group(1) or not m.group(2):
            continue
        s = m.group(2)[1:-1]
        s = re.sub(r"\$\{[^{}]*(?:\{[^{}]*\}[^{}]*)*\}", " ", s)
        s = html.unescape(re.sub(r"<[^>]+>", " ", s))
        s = re.sub(r"\s+", " ", s).strip()
        if len(s) > 2 and (" " in s or s[0].isupper()) and not re.fullmatch(r"[\w./#:%-]+", s):
            corpus.append((str(path.relative_to(APP)), line_of(src, m.start()), s))


def add_html(path):
    src = path.read_text(encoding="utf-8")
    body = re.sub(r"<(script|style)[\s\S]*?</\1>", " ", src)
    for m in re.finditer(r'(?:content|alt|title|aria-label)="([^"]{3,})"', body):
        if "Content-Security" not in body[max(0, m.start() - 40):m.start()]:
            corpus.append((str(path.relative_to(APP)), line_of(src, m.start()), html.unescape(m.group(1))))
    text = html.unescape(re.sub(r"\s+", " ", re.sub(r"<[^>]+>", " ", body))).strip()
    if text:
        corpus.append((str(path.relative_to(APP)), 1, text))


def add_json(path):
    def walk(v):
        if isinstance(v, str):
            yield v
        elif isinstance(v, dict):
            for k, x in v.items():
                if not re.search(r"url|icon|image|path|id$|data$", k):
                    yield from walk(x)
        elif isinstance(v, list):
            for x in v:
                yield from walk(x)
    for s in walk(json.loads(path.read_text(encoding="utf-8"))):
        if " " in s:
            corpus.append((str(path.relative_to(APP)), 1, s))


def add_plain(path):
    for i, line in enumerate(path.read_text(encoding="utf-8", errors="replace").splitlines(), 1):
        if line.strip():
            corpus.append((str(path), i, line.strip()))


def collect(extra):
    for p in sorted((APP / "src").glob("*.ts")):
        add_ts(p)
    add_html(APP / "index.html")
    add_json(APP / "catalog.json")
    for p in sorted((APP / "games").rglob("*.json")):
        add_json(p)
    for e in extra:
        p = Path(e).resolve()
        (add_html if p.suffix == ".html" else add_json if p.suffix == ".json" else add_plain)(p) if p.exists() else print(f"missing --extra file {e}")


def main():
    extra = [sys.argv[i + 1] for i, a in enumerate(sys.argv) if a == "--extra" and i + 1 < len(sys.argv)]
    collect(extra)
    review, negated = [], 0
    for f, ln, text in corpus:
        for label, rx, why in RISKY:
            for m in re.finditer(rx, text, re.I):
                start = max(text.rfind(c, 0, m.start()) for c in ".!?;") + 1
                if re.search(NEGATORS, text[start:m.start()], re.I):
                    negated += 1
                    if VERBOSE:
                        review.append(("ok ", f, ln, label, text, m.start(), m.end(), why))
                else:
                    review.append(("REVIEW", f, ln, label, text, m.start(), m.end(), why))
    shown = [r for r in review if r[0] == "REVIEW"]
    print(f"scanned {len(corpus)} text strings in {len({c[0] for c in corpus})} files")
    print(f"risky wording: {len(shown)} to review, {negated} negated (for example 'no real-money gambling')")
    for lvl, f, ln, label, text, a, b, why in review:
        snip = ("..." if a > 40 else "") + text[max(0, a - 40):b + 40] + ("..." if len(text) > b + 40 else "")
        print(f"  {lvl} {f}:{ln} [{label}] {snip!r}  ({why})")

    allt = "\n".join(t for _, _, t in corpus)
    missing_req = 0
    print("required statements:")
    for label, rx, level, why in REQUIRED:
        m = re.search(rx, allt, re.I)
        hit = next(((f, ln) for f, ln, t in corpus if re.search(rx, t, re.I)), None)
        state = f"found {hit[0]}:{hit[1]}" if m else f"MISSING ({level.lower()})"
        print(f"  {'ok ' if m else '!! '} {label}: {state}")
        if not m and level == "REQUIRED":
            missing_req += 1

    main_src = (APP / "src" / "main.ts").read_text(encoding="utf-8")
    dist = APP / "dist"
    print("policy pages:")
    for r in ROUTES:
        routed = f"'{r}'" in main_src
        built = (dist / r / "index.html").exists() if dist.is_dir() else None
        ok = routed and built is not False
        print(f"  {'ok ' if ok else '!! '} {r}: route {'yes' if routed else 'NO'}, dist {'yes' if built else 'NO' if built is False else 'n/a'}")
        if not ok and r in ("privacy", "terms", "responsible-play", "support", "account-deletion"):
            missing_req += 1

    print("RESULT", "FAIL, required item missing" if missing_req else f"PASS (no missing required items; {len(shown)} wording hit(s) need a person)")
    return 1 if missing_req else 0


sys.exit(main())
