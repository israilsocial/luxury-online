#!/usr/bin/env python3
"""Validate a remote lobby file with the same rules as acceptRemoteCatalog() in src/main.ts.
The game rejects the whole file if one rule fails, so a failure here means the bundled catalog stays.
Usage: python tools/catalog_check.py [FILE_OR_HTTPS_URL]   (default: dist/android-luxuryonline-v<version>.json)
Also lists which presentation fields differ from the bundled catalog.json. Read-only."""
import json, re, sys, urllib.request
from pathlib import Path

sys.stdout.reconfigure(encoding="utf-8", errors="replace")
APP = Path(__file__).resolve().parent.parent
ART = re.compile(r"^assets/[a-z0-9][a-z0-9._-]*\.(png|webp)$", re.I)


def u16(s):
    return len(s.encode("utf-16-le")) // 2  # JS string length


def text(v, mx):
    return isinstance(v, str) and v.strip() != "" and u16(v) <= mx


def is_id(v):
    return isinstance(v, int) and not isinstance(v, bool)


def default_file():
    pub = (APP.parent / "pubspec.yaml").read_text(encoding="utf-8")
    m = re.search(r"^version:\s*(\d+)\.(\d+)\.(\d+)", pub, re.M)
    return APP / "dist" / f"android-luxuryonline-v{m[1]}-{m[2]}-{m[3]}.json"


def load(src):
    if re.match(r"https://", src):
        with urllib.request.urlopen(src, timeout=8) as r:  # noqa: S310 (https only)
            return json.loads(r.read().decode("utf-8")), src
    p = Path(src)
    return json.loads(p.read_text(encoding="utf-8")), str(p)


def main():
    args = [a for a in sys.argv[1:] if not a.startswith("--")]
    src = args[0] if args else str(default_file())
    try:
        remote, label = load(src)
    except Exception as e:
        print(f"FAIL cannot read {src}: {e}")
        return 1
    bundled = json.loads((APP / "catalog.json").read_text(encoding="utf-8"))
    by_id = {g["game_id"]: g for g in bundled["all_games"]}
    errs, changes = [], []

    def need(ok, msg):
        if not ok:
            errs.append(msg)

    games = remote.get("all_games")
    need(isinstance(games, list) and len(games) == len(by_id), f"all_games must be a list of {len(by_id)} games")
    for key in ("featured_games", "recommended_games"):
        v = remote.get(key)
        need(isinstance(v, list) and len(v) <= 12 and all(is_id(i) and i in by_id for i in v), f"{key}: list of at most 12 known game_ids")
        if isinstance(v, list) and v != bundled.get(key):
            changes.append(f"{key}: {bundled.get(key)} -> {v}")
    b = remote.get("banner") or {}
    need(text(b.get("game_name"), 40), "banner.game_name: 1 to 40 characters")
    need(isinstance(b.get("banner_image"), str) and ART.match(b["banner_image"]), "banner.banner_image: assets/<name>.png or .webp")
    need(any(g["url"] == b.get("banner_url") for g in bundled["all_games"]), "banner.banner_url must equal a bundled game url")
    for k in ("game_name", "banner_image", "banner_url"):
        if b.get(k) != bundled["banner"].get(k):
            changes.append(f"banner.{k}: {bundled['banner'].get(k)!r} -> {b.get(k)!r}")
    seen = set()
    for i, g in enumerate(games if isinstance(games, list) else []):
        gid = g.get("game_id") if isinstance(g, dict) else None
        base = by_id.get(gid) if is_id(gid) else None
        tag = f"all_games[{i}] id {gid}"
        if base is None:
            errs.append(f"{tag}: unknown game_id")
            continue
        seen.add(gid)
        need(g.get("url") == base["url"], f"{tag}: url must stay {base['url']!r}")
        need(g.get("game_data") == base["game_data"], f"{tag}: game_data must stay {base['game_data']!r}")
        need(text(g.get("name"), 40), f"{tag}: name 1 to 40 characters")
        need(text(g.get("description"), 400), f"{tag}: description 1 to 400 characters")
        need(isinstance(g.get("icon"), str) and ART.match(g["icon"]), f"{tag}: icon must be assets/<name>.png or .webp")
        for k in ("name", "description", "icon"):
            if g.get(k) != base.get(k):
                changes.append(f"{base['name']}.{k} changed")
    need(len(seen) == len(by_id), "game_id values must be unique and cover every bundled game")

    # extra, not enforced by the app: art must exist on the server
    dist = APP / "dist"
    if dist.is_dir() and not label.startswith("http"):
        art = {b.get("banner_image")} | {g.get("icon") for g in (games or []) if isinstance(g, dict)}
        for a in sorted(x for x in art if isinstance(x, str)):
            if not (dist / a).exists():
                errs.append(f"{a} is not in dist (the browser would get a 404)")
    print(f"file: {label}")
    print(f"changes from bundled: {len(changes)}")
    for c in changes[:20]:
        print("  -", c)
    if errs:
        print(f"RESULT FAIL, the app would reject this file ({len(errs)} problem(s))")
        for e in errs:
            print("  !!", e)
        return 1
    print("RESULT PASS, the app would accept this file")
    return 0


sys.exit(main())
