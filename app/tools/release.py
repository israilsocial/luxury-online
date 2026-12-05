#!/usr/bin/env python3
"""Build dist, audit it, and zip the upload-only files. Never uploads anything.
Usage: python tools/release.py [--no-build]
Output zip: ../release/luxuryonline-v<major>-<minor>-<patch>.zip"""
import json, re, struct, subprocess, sys, zipfile
from pathlib import Path

sys.stdout.reconfigure(encoding="utf-8", errors="replace")
APP = Path(__file__).resolve().parent.parent
DIST = APP / "dist"
problems, notes = [], []


def fail(msg):
    problems.append(msg)


def webp_size(path):
    """Read width/height from a WebP header (VP8, VP8L, VP8X). Returns None if unknown."""
    d = path.read_bytes()[:40]
    if d[:4] != b"RIFF" or d[8:12] != b"WEBP":
        return None
    kind = d[12:16]
    if kind == b"VP8X":
        return 1 + int.from_bytes(d[24:27], "little"), 1 + int.from_bytes(d[27:30], "little")
    if kind == b"VP8L":
        b = int.from_bytes(d[21:25], "little")
        return 1 + (b & 0x3FFF), 1 + ((b >> 14) & 0x3FFF)
    if kind == b"VP8 ":
        return struct.unpack("<HH", d[26:30])[0] & 0x3FFF, struct.unpack("<HH", d[26:30])[1] & 0x3FFF
    return None


def main():
    if "--no-build" not in sys.argv:
        p = subprocess.run("npm run build --silent", cwd=APP, shell=True, capture_output=True, text=True, encoding="utf-8", errors="replace")
        if p.returncode:
            print("BUILD FAIL\n" + (p.stdout + p.stderr)[-1500:])
            return 1
    if not DIST.is_dir():
        print("no dist folder")
        return 1

    # version and catalog name
    pub = (APP.parent / "pubspec.yaml").read_text(encoding="utf-8")
    ver = re.search(r"^version:\s*(\d+)\.(\d+)\.(\d+)", pub, re.M)
    if not ver:
        print("no version in pubspec.yaml")
        return 1
    cat_name = f"android-luxuryonline-v{ver[1]}-{ver[2]}-{ver[3]}.json"
    cat = DIST / cat_name
    plain = DIST / "catalog.json"
    if not cat.exists():
        fail(f"missing {cat_name}")
    elif cat.read_bytes() != plain.read_bytes():
        fail(f"{cat_name} differs from catalog.json")

    # CSP
    html = (DIST / "index.html").read_text(encoding="utf-8")
    m = re.search(r'Content-Security-Policy"\s+content="([^"]+)"', html)
    if not m:
        fail("index.html has no CSP")
    else:
        csp = m[1]
        for need in ("default-src 'none'", "script-src 'self'", "style-src 'self'", "connect-src 'self'"):
            if need not in csp:
                fail(f"CSP lacks {need}")
        if "unsafe-inline" in csp or "unsafe-eval" in csp:
            fail("CSP allows unsafe-inline or unsafe-eval")
        if re.search(r"https?://", csp):
            fail("CSP allows a remote origin")
    for ref in re.findall(r'(?:src|href)="(https?://[^"]+)"', html):
        fail(f"index.html loads remote file {ref}")

    # catalog references
    data = json.loads(plain.read_text(encoding="utf-8"))
    refs = {data["banner"]["banner_image"], data["banner"]["banner_url"]}
    for g in data["all_games"]:
        refs |= {g["url"], g["icon"], g["game_data"]}
    for r in sorted(refs):
        if not (DIST / r).exists():
            fail(f"catalog points to missing file {r}")
    ids = [g["game_id"] for g in data["all_games"]]
    if len(ids) != len(set(ids)):
        fail("duplicate game_id")
    for key in ("featured_games", "recommended_games"):
        for i in data[key]:
            if i not in ids:
                fail(f"{key} lists unknown game_id {i}")

    # motion sheets
    mf = json.loads((APP / "src" / "motion-manifest.json").read_text(encoding="utf-8"))
    sheets = mf.get("clips", mf)
    total_mb = 0
    for f in sorted((DIST / "assets").glob("motion-*.webp")):
        sz = webp_size(f)
        mb = sz[0] * sz[1] * 4 / 1e6 if sz else 0
        total_mb += mb
        notes.append(f"  {f.name:34} {f.stat().st_size / 1024:6.0f} KB  {sz[0]}x{sz[1]}  ~{mb:4.1f} MB decoded" if sz else f"  {f.name} size unknown")
    if not notes:
        fail("no motion sheets in dist/assets")

    # junk that must not ship
    for pat in ("*.map", "*.ts", "node_modules", "*.py", "*.mjs"):
        for hit in DIST.rglob(pat):
            fail(f"dist contains {hit.relative_to(DIST)}")

    # size
    files = [f for f in DIST.rglob("*") if f.is_file()]
    total = sum(f.stat().st_size for f in files)
    big = sorted(files, key=lambda f: -f.stat().st_size)[:5]

    print(f"version {ver[1]}.{ver[2]}.{ver[3]}  catalog {cat_name}")
    print(f"dist {len(files)} files, {total / 1e6:.1f} MB")
    print("largest:", ", ".join(f"{f.name} {f.stat().st_size / 1e6:.1f} MB" for f in big))
    print("motion sheets:")
    print("\n".join(notes))
    print(f"  all sheets decoded together ~{total_mb:.0f} MB (only some load at once)")

    if problems:
        print("RESULT FAIL, no zip made")
        for p in problems:
            print("  -", p)
        return 1
    out = APP.parent / "release"
    out.mkdir(exist_ok=True)
    zp = out / f"luxuryonline-v{ver[1]}-{ver[2]}-{ver[3]}.zip"
    with zipfile.ZipFile(zp, "w", zipfile.ZIP_DEFLATED) as z:
        for f in files:
            z.write(f, f.relative_to(DIST).as_posix())
    print(f"RESULT PASS  zip {zp} ({zp.stat().st_size / 1e6:.1f} MB). Not uploaded.")
    return 0


sys.exit(main())
