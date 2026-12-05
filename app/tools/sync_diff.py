#!/usr/bin/env python3
"""Compare two copies of the game app by file content. Read-only: it never copies or edits.
Usage: python tools/sync_diff.py A B [--all] [--show REL_PATH]
A and B are paths or the names: merged, preview, remote, real.
Skips node_modules, dist, test-results, .git, release."""
import difflib, hashlib, sys
from pathlib import Path

sys.stdout.reconfigure(encoding="utf-8", errors="replace")
APP = Path(__file__).resolve().parent.parent
ROOT = APP.parent.parent
NAMES = {
    "merged": APP,
    "preview": ROOT / "vfx-studio" / "pilot" / "game-preview",
    "remote": ROOT / "luxury-online-remote" / "app",
    "real": ROOT / "luxury-online-app" / "app",
}
SKIP = {"node_modules", "dist", "test-results", ".git", "release", "__pycache__", "tools"}


def resolve(a):
    p = NAMES.get(a) or Path(a)
    if not p.is_dir():
        sys.exit(f"not a folder: {a}")
    return p.resolve()


def files(base):
    out = {}
    for p in base.rglob("*"):
        rel = p.relative_to(base)
        if p.is_file() and not (set(rel.parts) & SKIP):
            out[rel.as_posix()] = p
    return out


def digest(p):
    return hashlib.sha1(p.read_bytes()).hexdigest()


def main():
    args = [a for a in sys.argv[1:] if not a.startswith("--")]
    show = sys.argv[sys.argv.index("--show") + 1] if "--show" in sys.argv else None
    if show:
        args = [a for a in args if a != show]
    if len(args) != 2:
        sys.exit(__doc__)
    a, b = resolve(args[0]), resolve(args[1])
    fa, fb = files(a), files(b)
    only_a = sorted(set(fa) - set(fb))
    only_b = sorted(set(fb) - set(fa))
    diff = sorted(r for r in set(fa) & set(fb) if digest(fa[r]) != digest(fb[r]))
    same = len(set(fa) & set(fb)) - len(diff)
    lim = None if "--all" in sys.argv else 15
    print(f"A {a}\nB {b}")
    print(f"identical {same}, different {len(diff)}, only in A {len(only_a)}, only in B {len(only_b)}")
    for title, lst in (("different", diff), ("only in A", only_a), ("only in B", only_b)):
        if lst:
            print(f"{title}:")
            for r in lst[:lim]:
                print("  ", r)
            if lim and len(lst) > lim:
                print(f"   ... {len(lst) - lim} more (use --all)")
    if show:
        if show not in fa or show not in fb:
            print(f"--show: {show} is not in both copies")
        else:
            try:
                x = fa[show].read_text(encoding="utf-8").splitlines()
                y = fb[show].read_text(encoding="utf-8").splitlines()
            except UnicodeDecodeError:
                print("binary file")
                return 0
            d = list(difflib.unified_diff(x, y, "A/" + show, "B/" + show, lineterm="", n=1))
            print("\n".join(d[:200]) + (f"\n... {len(d) - 200} more lines" if len(d) > 200 else ""))
    return 0


sys.exit(main())
