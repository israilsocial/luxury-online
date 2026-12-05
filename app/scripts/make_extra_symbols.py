"""Builds the extra reel symbols for games 1 to 8 (original art, drawn here, no outside images):
  new-game-N-6.webp   Free Spin scatter badge (the game's own hero symbol on a glowing hex badge)
  new-game-N-7..10    jewelled J, Q, K, A on a cut gem plate in the game's colour
  new-game-N-11       Wild coin (a gold frame turns into this when it is part of a win)
  timeless-wild       the same Wild coin for Timeless Diamonds, in violet
Each has a -s.webp 128 px copy that is embedded in pixi-preview.js.
Run after scripts/make_game_art.py: python scripts/make_extra_symbols.py"""
from pathlib import Path
import math
import numpy as np
from PIL import Image, ImageDraw, ImageFilter, ImageFont, ImageChops

APP = Path(__file__).resolve().parents[1]
ART = APP / "assets"
BIG = 512
SIZE = 256
SMALL = 128

# hero symbol id (scatter centre) and colours per game: jewel base, jewel light, glow
GAMES = {
    1: dict(hero=5, jewel=(86, 52, 190), light=(170, 140, 255), glow=(143, 107, 255)),
    2: dict(hero=3, jewel=(170, 22, 52), light=(255, 120, 130), glow=(255, 90, 110)),
    3: dict(hero=3, jewel=(12, 140, 120), light=(120, 250, 220), glow=(55, 224, 200)),
    4: dict(hero=5, jewel=(120, 50, 180), light=(220, 160, 255), glow=(197, 139, 255)),
    5: dict(hero=3, jewel=(24, 92, 190), light=(130, 200, 255), glow=(93, 184, 255)),
    6: dict(hero=5, jewel=(190, 98, 12), light=(255, 205, 100), glow=(255, 177, 58)),
    7: dict(hero=3, jewel=(16, 110, 200), light=(120, 230, 255), glow=(71, 168, 255)),
    8: dict(hero=4, jewel=(70, 90, 130), light=(200, 220, 255), glow=(127, 178, 255)),
}
GOLD = [(0, (255, 246, 196)), (.4, (255, 205, 72)), (.75, (205, 128, 24)), (1, (140, 80, 10))]


def vgrad(w, h, stops):
    t = np.linspace(0, 1, h)[:, None]
    out = np.zeros((h, w, 3), np.float32)
    for (t0, c0), (t1, c1) in zip(stops, stops[1:]):
        m = (t >= t0) & (t <= t1)
        k = np.clip((t - t0) / (t1 - t0), 0, 1)
        for ch in range(3):
            out[:, :, ch] = np.where(m, c0[ch] + (c1[ch] - c0[ch]) * k, out[:, :, ch])
    return Image.fromarray(out.astype(np.uint8), "RGB").convert("RGBA")


def radial(w, h, center, radius, inner, outer):
    y, x = np.mgrid[0:h, 0:w].astype(np.float32)
    d = np.clip(np.hypot(x - center[0], y - center[1]) / radius, 0, 1)[:, :, None]
    arr = np.array(inner, np.float32) * (1 - d) + np.array(outer, np.float32) * d
    return Image.fromarray(arr.astype(np.uint8), "RGB").convert("RGBA")


def font(size):
    f = ImageFont.truetype(str(ART / "cinzel.ttf"), size)
    try:
        f.set_variation_by_axes([900])
    except Exception:
        pass
    return f


def polygon_mask(points):
    m = Image.new("L", (BIG, BIG), 0)
    ImageDraw.Draw(m).polygon(points, fill=255)
    return m


def inset(points, amount, center=(BIG / 2, BIG / 2)):
    out = []
    for x, y in points:
        d = math.hypot(x - center[0], y - center[1])
        k = (d - amount) / d
        out.append((center[0] + (x - center[0]) * k, center[1] + (y - center[1]) * k))
    return out


def paste_fill(canvas, fill, mask):
    layer = Image.new("RGBA", canvas.size)
    layer.paste(fill, mask=mask)
    canvas.alpha_composite(layer)


def sparkle(canvas, x, y, r, color=(255, 255, 255)):
    layer = Image.new("RGBA", canvas.size)
    d = ImageDraw.Draw(layer)
    d.polygon([(x, y - r), (x + r * .18, y - r * .18), (x + r, y), (x + r * .18, y + r * .18), (x, y + r), (x - r * .18, y + r * .18), (x - r, y), (x - r * .18, y - r * .18)], fill=color + (240,))
    canvas.alpha_composite(layer.filter(ImageFilter.GaussianBlur(1)))
    canvas.alpha_composite(layer)


def shadow(canvas, mask, offset=(0, 14), blur=14, alpha=170):
    sh = Image.new("RGBA", canvas.size)
    sh.paste((6, 3, 18, alpha), mask=mask)
    sh = sh.filter(ImageFilter.GaussianBlur(blur))
    moved = Image.new("RGBA", canvas.size)
    moved.alpha_composite(sh, offset)
    canvas.alpha_composite(moved)


def gold_text(canvas, text, size, center, outline=10):
    f = font(size)
    mask = Image.new("L", canvas.size)
    edge = Image.new("L", canvas.size)
    ImageDraw.Draw(mask).text(center, text, font=f, fill=255, anchor="mm")
    ImageDraw.Draw(edge).text(center, text, font=f, fill=255, anchor="mm", stroke_width=outline)
    glow = Image.new("RGBA", canvas.size)
    glow.paste((255, 214, 120, 255), mask=edge.filter(ImageFilter.GaussianBlur(10)).point(lambda v: int(v * .55)))
    canvas.alpha_composite(glow)
    drop = Image.new("RGBA", canvas.size)
    drop.paste((12, 4, 28, 255), mask=edge.filter(ImageFilter.GaussianBlur(2)))
    moved = Image.new("RGBA", canvas.size)
    moved.alpha_composite(drop, (0, 6))
    canvas.alpha_composite(moved)
    dark = Image.new("RGBA", canvas.size)
    dark.paste((40, 14, 8, 255), mask=edge)
    canvas.alpha_composite(dark)
    top = center[1] - size // 2
    fill = vgrad(canvas.width, size + 20, GOLD)
    layer = Image.new("RGBA", canvas.size)
    layer.paste(fill, (0, max(0, top - 10)))
    clipped = Image.new("RGBA", canvas.size)
    clipped.paste(layer, mask=mask)
    canvas.alpha_composite(clipped)
    hi = Image.new("L", canvas.size)
    ImageDraw.Draw(hi).rectangle((0, top, canvas.width, top + size * .42), fill=90)
    shine = Image.new("RGBA", canvas.size, (255, 255, 255, 255))
    shine.putalpha(ImageChops.multiply(hi, mask))
    canvas.alpha_composite(shine)


def finish(canvas, name):
    big = canvas.resize((SIZE, SIZE), Image.Resampling.LANCZOS)
    out = ART / f"{name}.webp"
    big.save(out, "WEBP", quality=90, alpha_quality=100, method=6)
    big.resize((SMALL, SMALL), Image.Resampling.LANCZOS).save(ART / f"{name}-s.webp", "WEBP", quality=88, alpha_quality=100, method=6)


def rank_plate(index, letter):
    g = GAMES[index]
    canvas = Image.new("RGBA", (BIG, BIG))
    c = BIG / 2
    half, cut = 214, 78
    octagon = [(c - half + cut, c - half), (c + half - cut, c - half), (c + half, c - half + cut), (c + half, c + half - cut),
               (c + half - cut, c + half), (c - half + cut, c + half), (c - half, c + half - cut), (c - half, c - half + cut)]
    outer = polygon_mask(octagon)
    shadow(canvas, outer)
    paste_fill(canvas, vgrad(BIG, BIG, GOLD), outer)                       # gold frame
    rim = polygon_mask(inset(octagon, 16))
    paste_fill(canvas, vgrad(BIG, BIG, [(0, (120, 70, 12)), (1, (255, 214, 110))]), rim)
    gem_pts = inset(octagon, 30)
    gem = polygon_mask(gem_pts)
    paste_fill(canvas, radial(BIG, BIG, (c - 40, c - 70), 330, g["light"], tuple(int(v * .55) for v in g["jewel"])), gem)
    # table cut facets between the gem edge and an inner octagon
    inner_pts = inset(gem_pts, 74)
    facets = Image.new("RGBA", (BIG, BIG))
    fd = ImageDraw.Draw(facets)
    for i in range(8):
        a, b, a2, b2 = gem_pts[i], gem_pts[(i + 1) % 8], inner_pts[i], inner_pts[(i + 1) % 8]
        tone = (255, 255, 255, 62) if i in (0, 1, 7) else (10, 0, 30, 70) if i in (3, 4, 5) else (255, 255, 255, 22)
        fd.polygon([a, b, b2, a2], fill=tone)
        fd.line([a, a2], fill=(255, 255, 255, 70), width=3)
    clipped = Image.new("RGBA", (BIG, BIG))
    clipped.paste(facets, mask=gem)
    canvas.alpha_composite(clipped)
    ImageDraw.Draw(canvas).polygon(inner_pts, outline=(255, 255, 255, 90), width=3)
    gloss = Image.new("L", (BIG, BIG))
    ImageDraw.Draw(gloss).ellipse((c - 200, c - 250, c + 140, c - 20), fill=70)
    shine = Image.new("RGBA", (BIG, BIG), (255, 255, 255, 255))
    shine.putalpha(ImageChops.multiply(gloss.filter(ImageFilter.GaussianBlur(14)), gem))
    canvas.alpha_composite(shine)
    # the Q has a tail, so it is a little smaller and sits left of centre
    q = letter == "Q"
    gold_text(canvas, letter, 262 if q else 300, (BIG // 2 - (22 if q else 0), BIG // 2 + (0 if q else 8)), outline=12)
    sparkle(canvas, c - 150, c - 150, 34)
    sparkle(canvas, c + 158, c + 140, 22, g["light"])
    return canvas


def hexagon(cx, cy, r, rot=90):
    return [(cx + r * math.cos(math.radians(rot + 60 * i)), cy + r * math.sin(math.radians(rot + 60 * i))) for i in range(6)]


def scatter_badge(index):
    g = GAMES[index]
    canvas = Image.new("RGBA", (BIG, BIG))
    cx, cy = BIG / 2, BIG / 2 - 14
    hexa = hexagon(cx, cy, 222)
    outer = polygon_mask(hexa)
    glow = Image.new("RGBA", (BIG, BIG))
    glow.paste(g["glow"] + (255,), mask=outer.filter(ImageFilter.GaussianBlur(26)).point(lambda v: int(v * .9)))
    canvas.alpha_composite(glow)
    shadow(canvas, outer, offset=(0, 12), blur=12, alpha=150)
    paste_fill(canvas, vgrad(BIG, BIG, [(0, (255, 244, 214)), (.3, g["light"] + ()), (.6, g["glow"]), (1, tuple(int(v * .45) for v in g["jewel"]))]), outer)
    mid = polygon_mask(inset(hexa, 16, (cx, cy)))
    paste_fill(canvas, vgrad(BIG, BIG, GOLD), mid)
    plate = polygon_mask(inset(hexa, 34, (cx, cy)))
    paste_fill(canvas, radial(BIG, BIG, (cx, cy - 30), 250, tuple(int(v * .9) for v in g["jewel"]), (12, 6, 30)), plate)
    rays = Image.new("RGBA", (BIG, BIG))
    rd = ImageDraw.Draw(rays)
    for i in range(12):
        a0 = math.radians(i * 30)
        rd.polygon([(cx, cy), (cx + 260 * math.cos(a0), cy + 260 * math.sin(a0)), (cx + 260 * math.cos(a0 + .2), cy + 260 * math.sin(a0 + .2))], fill=g["light"] + (46,))
    clipped = Image.new("RGBA", (BIG, BIG))
    clipped.paste(rays, mask=plate)
    canvas.alpha_composite(clipped)
    hero = Image.open(ART / f"new-game-{index}-{g['hero']}.webp").convert("RGBA").resize((290, 290), Image.Resampling.LANCZOS)
    canvas.alpha_composite(hero, (int(cx - 145), int(cy - 160)))
    # ribbon
    ribbon = Image.new("RGBA", (BIG, BIG))
    rdw = ImageDraw.Draw(ribbon)
    ry0, ry1 = 352, 440
    rdw.polygon([(54, ry0 + 8), (BIG - 54, ry0 + 8), (BIG - 30, (ry0 + ry1) / 2 + 8), (BIG - 54, ry1 + 8), (54, ry1 + 8), (30, (ry0 + ry1) / 2 + 8)], fill=(10, 4, 24, 150))
    canvas.alpha_composite(ribbon.filter(ImageFilter.GaussianBlur(5)))
    ribbon = Image.new("RGBA", (BIG, BIG))
    rdw = ImageDraw.Draw(ribbon)
    pts = [(54, ry0), (BIG - 54, ry0), (BIG - 28, (ry0 + ry1) / 2), (BIG - 54, ry1), (54, ry1), (28, (ry0 + ry1) / 2)]
    m = polygon_mask(pts)
    paste_fill(canvas, vgrad(BIG, BIG, [(0, (255, 244, 214)), (.2, (255, 205, 72)), (.7, (205, 128, 24)), (1, (150, 84, 10))]), m)
    inner = polygon_mask(inset(pts, 8, (BIG / 2, (ry0 + ry1) / 2)))
    paste_fill(canvas, vgrad(BIG, BIG, [(0, tuple(int(v * .5) for v in g["jewel"])), (1, (14, 6, 34))]), inner)
    tf = font(46)
    d = ImageDraw.Draw(canvas)
    d.text((BIG / 2, (ry0 + ry1) / 2 + 2), "FREE SPINS", font=tf, fill=(255, 226, 140, 255), anchor="mm", stroke_width=2, stroke_fill=(30, 10, 8, 255))
    sparkle(canvas, cx - 150, cy - 130, 30)
    sparkle(canvas, cx + 160, cy - 40, 22, g["light"])
    return canvas


def wild_coin(index):
    g = GAMES[index]
    canvas = Image.new("RGBA", (BIG, BIG))
    c = BIG / 2
    disc = Image.new("L", (BIG, BIG))
    ImageDraw.Draw(disc).ellipse((c - 214, c - 214, c + 214, c + 214), fill=255)
    glow = Image.new("RGBA", (BIG, BIG))
    glow.paste(g["glow"] + (255,), mask=disc.filter(ImageFilter.GaussianBlur(26)).point(lambda v: int(v * .85)))
    canvas.alpha_composite(glow)
    shadow(canvas, disc, offset=(0, 12), blur=12, alpha=150)
    paste_fill(canvas, vgrad(BIG, BIG, GOLD), disc)
    rim = Image.new("L", (BIG, BIG))
    ImageDraw.Draw(rim).ellipse((c - 196, c - 196, c + 196, c + 196), fill=255)
    paste_fill(canvas, vgrad(BIG, BIG, [(0, (120, 70, 12)), (1, (255, 214, 110))]), rim)
    face = Image.new("L", (BIG, BIG))
    ImageDraw.Draw(face).ellipse((c - 176, c - 176, c + 176, c + 176), fill=255)
    paste_fill(canvas, radial(BIG, BIG, (c - 30, c - 60), 300, g["light"], tuple(int(v * .5) for v in g["jewel"])), face)
    rays = Image.new("RGBA", (BIG, BIG))
    rd = ImageDraw.Draw(rays)
    for i in range(16):
        a0 = math.radians(i * 22.5)
        rd.polygon([(c, c), (c + 200 * math.cos(a0), c + 200 * math.sin(a0)), (c + 200 * math.cos(a0 + .16), c + 200 * math.sin(a0 + .16))], fill=(255, 255, 255, 54))
    clipped = Image.new("RGBA", (BIG, BIG))
    clipped.paste(rays, mask=face)
    canvas.alpha_composite(clipped)
    gloss = Image.new("L", (BIG, BIG))
    ImageDraw.Draw(gloss).ellipse((c - 150, c - 200, c + 110, c - 40), fill=80)
    shine = Image.new("RGBA", (BIG, BIG), (255, 255, 255, 255))
    shine.putalpha(ImageChops.multiply(gloss.filter(ImageFilter.GaussianBlur(14)), face))
    canvas.alpha_composite(shine)
    gold_text(canvas, "WILD", 128, (BIG // 2, BIG // 2 + 6), outline=10)
    sparkle(canvas, c - 130, c - 140, 30)
    sparkle(canvas, c + 140, c + 120, 20, g["light"])
    return canvas


if __name__ == "__main__":
    for index in GAMES:
        finish(scatter_badge(index), f"new-game-{index}-6")
        for letter, rank in zip("JQKA", range(7, 11)):
            finish(rank_plate(index, letter), f"new-game-{index}-{rank}")
        finish(wild_coin(index), f"new-game-{index}-11")
    finish(wild_coin(1), "timeless-wild")
    print("extra symbols written")
