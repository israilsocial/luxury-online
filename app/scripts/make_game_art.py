"""Build reel symbol images and title logos for games 1 to 8 (original art only).
Symbols: games 2 to 8 come from art-source/symbols-384, game 1 (Diamond Fortunator) from assets/diamond-fortunator-*.
Logos: wordmark-N.webp, 640x170, gold lettering with the game's own hero symbol.
Run: python scripts/make_game_art.py"""
import json
from pathlib import Path
from PIL import Image, ImageDraw, ImageFilter, ImageFont, ImageChops

APP = Path(__file__).resolve().parents[1]
ART = APP / "assets"
SRC = APP / "art-source" / "symbols-384"
SIZE = 256
catalog = json.loads((APP / "catalog.json").read_text(encoding="utf-8"))
titles = {g["game_id"] - 1: g["name"] for g in catalog["all_games"]}

# Diamond Fortunator ids follow games/diamond-fortunator/game.json
DF = ["diamond-fortunator-spade.webp", "diamond-fortunator-red-seven.png", "diamond-fortunator-gold-bars.webp",
      "diamond-fortunator-gold-bell.webp", "diamond-fortunator-dice.webp", "diamond-fortunator-diamond.webp"]
# hero symbol id and glow colour per game index
HERO = {1: (5, "#8f6bff"), 2: (3, "#ff5a6e"), 3: (3, "#37e0c8"), 4: (5, "#c58bff"), 5: (3, "#5db8ff"),
        6: (5, "#ffb13a"), 7: (3, "#47a8ff"), 8: (4, "#7fb2ff")}


def save_symbol(im, path):
    im = im.convert("RGBA")
    box = im.getbbox()
    if box:
        im = im.crop(box)
    side = max(im.size)
    sq = Image.new("RGBA", (side, side))
    sq.paste(im, ((side - im.width) // 2, (side - im.height) // 2))
    sq = sq.resize((SIZE, SIZE), Image.Resampling.LANCZOS)
    sq.save(path, "WEBP", quality=88, method=6)


SMALL = 128  # embedded in pixi-preview.js, drawn at 96 px


def small_copy(path):
    Image.open(path).resize((SMALL, SMALL), Image.Resampling.LANCZOS).save(path.with_name(path.stem + "-s.webp"), "WEBP", quality=86, method=6)


for index in range(1, 9):
    for sym in range(6):
        out = ART / f"new-game-{index}-{sym}.webp"
        if index == 1:
            save_symbol(Image.open(ART / DF[sym]), out)
        else:
            src = SRC / f"new-game-{index}-{sym}.webp"
            # keep the same framing as the source, only change size
            Image.open(src).convert("RGBA").resize((SIZE, SIZE), Image.Resampling.LANCZOS).save(out, "WEBP", quality=88, method=6)
        small_copy(out)

FONT = ART / "cinzel.ttf"


def font(size):
    f = ImageFont.truetype(str(FONT), size)
    try:
        f.set_variation_by_axes([900])
    except Exception:
        pass
    return f


def fit(text, width, max_size, min_size=20):
    size = max_size
    while size > min_size:
        f = font(size)
        if f.getlength(text) <= width:
            return f
        size -= 2
    return font(min_size)


def gradient(w, h, stops):
    g = Image.new("RGBA", (w, h))
    px = g.load()
    for y in range(h):
        t = y / max(1, h - 1)
        for (t0, c0), (t1, c1) in zip(stops, stops[1:]):
            if t0 <= t <= t1:
                k = (t - t0) / (t1 - t0)
                col = tuple(int(c0[i] + (c1[i] - c0[i]) * k) for i in range(3)) + (255,)
                break
        for x in range(w):
            px[x, y] = col
    return g


GOLD = [(0, (255, 248, 200)), (.45, (255, 205, 70)), (1, (190, 112, 18))]


def lighten(c, k):
    return tuple(int(v + (255 - v) * k) for v in c)


def logo(index):
    """Stacked, centred lettering: small top line, large bottom line, gold fill,
    dark outline plus a bright rim, with the game's own hero symbol at both ends of the top line."""
    W, H = 640, 170
    name = titles[index].upper()
    sym_id, glow = HERO[index]
    glow = tuple(int(glow[i:i + 2], 16) for i in (1, 3, 5))
    rim = lighten(glow, .55)
    words = name.split()
    lines = [name] if len(words) == 1 else [" ".join(words[:-1]), words[-1]]
    heights = [92] if len(lines) == 1 else [54, 92]
    x0, x1 = 22, W - 22
    fonts = [fit(t, x1 - x0 - (150 if i == 0 and len(lines) > 1 else 0), h) for i, (t, h) in enumerate(zip(lines, heights))]
    gap = -2
    total = sum(f.size for f in fonts) + gap * (len(fonts) - 1)
    y = (H - total) // 2 - 6
    canvas = Image.new("RGBA", (W, H))
    text_mask, dark, bright = (Image.new("L", (W, H)) for _ in range(3))
    d1, d2, d3 = ImageDraw.Draw(text_mask), ImageDraw.Draw(dark), ImageDraw.Draw(bright)
    top_y = y
    for t, f in zip(lines, fonts):
        d1.text((W / 2, y), t, font=f, fill=255, anchor="ma")
        d2.text((W / 2, y), t, font=f, fill=255, anchor="ma", stroke_width=7)
        d3.text((W / 2, y), t, font=f, fill=255, anchor="ma", stroke_width=11)
        y += f.size + gap
    # soft coloured halo, then the bright rim, then the dark outline
    halo = Image.new("RGBA", (W, H))
    halo.paste(glow + (255,), mask=bright.filter(ImageFilter.GaussianBlur(10)).point(lambda v: int(v * .7)))
    canvas.alpha_composite(halo)
    drop = Image.new("RGBA", (W, H))
    drop.paste((6, 3, 20, 255), mask=bright.filter(ImageFilter.GaussianBlur(2)).point(lambda v: int(v * .75)))
    shifted = Image.new("RGBA", (W, H)); shifted.paste(drop, (0, 5)); canvas.alpha_composite(shifted)
    rimlayer = Image.new("RGBA", (W, H)); rimlayer.paste(rim + (255,), mask=bright); canvas.alpha_composite(rimlayer)
    edge = Image.new("RGBA", (W, H)); edge.paste((22, 10, 52, 255), mask=dark); canvas.alpha_composite(edge)
    # gold fill with a darker lower band for a bevelled look
    fill = gradient(W, H, [(0, (255, 250, 214)), (.30, (255, 214, 82)), (.62, (232, 150, 28)), (.80, (255, 205, 70)), (1, (170, 92, 12))])
    layer = Image.new("RGBA", (W, H)); layer.paste(fill, mask=text_mask); canvas.alpha_composite(layer)
    hi = Image.new("L", (W, H))
    ImageDraw.Draw(hi).rectangle((0, 0, W, int(H * .38)), fill=80)
    shine = Image.new("RGBA", (W, H), (255, 255, 255, 255))
    shine.putalpha(ImageChops.multiply(hi, text_mask)); canvas.alpha_composite(shine)
    # hero symbol at both ends of the short top line
    if len(lines) > 1:
        hero = Image.open(ART / f"new-game-{index}-{sym_id}.webp").convert("RGBA").resize((84, 84), Image.Resampling.LANCZOS)
        cy = top_y + fonts[0].size // 2 - 42
        hl = Image.new("RGBA", (W, H)); ImageDraw.Draw(hl).ellipse((W // 2 - 300, cy - 4, W // 2 - 300 + 92, cy + 92), fill=glow + (140,))
        hr = Image.new("RGBA", (W, H)); ImageDraw.Draw(hr).ellipse((W // 2 + 208, cy - 4, W // 2 + 208 + 92, cy + 92), fill=glow + (140,))
        for h_ in (hl, hr):
            canvas.alpha_composite(h_.filter(ImageFilter.GaussianBlur(12)))
        canvas.alpha_composite(hero, (W // 2 - 296, cy)); canvas.alpha_composite(hero, (W // 2 + 212, cy))
    fade = Image.new("L", (W, H), 0)
    ImageDraw.Draw(fade).rectangle((10, 10, W - 11, H - 11), fill=255)
    fade = fade.filter(ImageFilter.GaussianBlur(7))
    canvas.putalpha(ImageChops.multiply(canvas.getchannel("A"), fade))
    canvas.save(ART / f"wordmark-{index}.webp", "WEBP", quality=92, alpha_quality=100, method=6)


if not (ART / "wordmark-1.webp.orig").exists():
    for i in range(1, 9):
        src = ART / f"wordmark-{i}.webp"
        if src.exists():
            (ART / f"wordmark-{i}.webp.orig").write_bytes(src.read_bytes())
for i in range(1, 9):
    logo(i)
print("symbols and logos written")
