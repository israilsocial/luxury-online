"""Procedural, original backdrops for games 1 to 8: assets/bg-N.webp (450x800).
Run: python scripts/make_game_backgrounds.py"""
import math
import random
from pathlib import Path

import numpy as np
from PIL import Image, ImageChops, ImageDraw, ImageFilter

ART = Path(__file__).resolve().parents[1] / "assets"
W, H = 450, 800


def hexrgb(c):
    return tuple(int(c[i:i + 2], 16) for i in (1, 3, 5))


def vgrad(stops):
    ys = np.linspace(0, 1, H)
    out = np.zeros((H, W, 3), np.float32)
    pos = [s[0] for s in stops]
    for ch in range(3):
        col = np.interp(ys, pos, [hexrgb(s[1])[ch] for s in stops])
        out[:, :, ch] = col[:, None]
    return Image.fromarray(out.astype(np.uint8), "RGB").convert("RGBA")


def glow(img, cx, cy, r, color, strength=1.0):
    yy, xx = np.mgrid[0:H, 0:W]
    d = np.sqrt((xx - cx) ** 2 + (yy - cy) ** 2) / r
    a = np.clip(1 - d, 0, 1) ** 2 * strength
    layer = np.zeros((H, W, 4), np.uint8)
    layer[:, :, :3] = hexrgb(color)
    layer[:, :, 3] = (a * 255).astype(np.uint8)
    img.alpha_composite(Image.fromarray(layer, "RGBA"))


def blur_layer(draw_fn, radius):
    layer = Image.new("RGBA", (W, H), (0, 0, 0, 0))
    draw_fn(ImageDraw.Draw(layer))
    return layer.filter(ImageFilter.GaussianBlur(radius))


def stars(img, rng, n, ymax=.6, color=(255, 255, 255)):
    d = ImageDraw.Draw(img)
    for _ in range(n):
        x, y, r = rng.uniform(0, W), rng.uniform(0, H * ymax), rng.choice([.6, .8, 1.1, 1.6])
        a = rng.randint(80, 230)
        d.ellipse((x - r, y - r, x + r, y + r), fill=color + (a,))


def sparkle(d, x, y, r, color):
    d.polygon([(x, y - r), (x + r * .18, y - r * .18), (x + r, y), (x + r * .18, y + r * .18), (x, y + r), (x - r * .18, y + r * .18), (x - r, y), (x - r * .18, y - r * .18)], fill=color)


def ridge(rng, base, amp, rough=.55, pts=129):
    ys = [0.0] * pts
    step = pts - 1
    scale = amp
    while step > 1:
        for i in range(0, pts - 1, step):
            mid = i + step // 2
            ys[mid] = (ys[i] + ys[i + step]) / 2 + rng.uniform(-scale, scale)
        step //= 2
        scale *= rough
    return [(i / (pts - 1) * W, base + ys[i]) for i in range(pts)]


def fill_ridge(img, points, color):
    d = ImageDraw.Draw(img)
    d.polygon(points + [(W, H), (0, H)], fill=color)


def pines(img, rng, points, color, size):
    d = ImageDraw.Draw(img)
    for x, y in points[::2]:
        h = size * rng.uniform(.7, 1.3)
        for k in range(4):
            top = y - h + k * h * .22
            half = h * (.16 + k * .07)
            d.polygon([(x, top), (x - half, top + h * .32), (x + half, top + h * .32)], fill=color)
        d.rectangle((x - 1.5, y - 2, x + 1.5, y + 4), fill=color)


def clouds(img, rng, n, ymin, ymax, color, alpha, size=(70, 150)):
    layer = Image.new("RGBA", (W, H), (0, 0, 0, 0))
    d = ImageDraw.Draw(layer)
    for _ in range(n):
        cx, cy = rng.uniform(-40, W + 40), rng.uniform(ymin, ymax)
        for _ in range(7):
            rx = rng.uniform(*size) * .5
            ry = rx * rng.uniform(.28, .45)
            ox, oy = rng.uniform(-rx, rx), rng.uniform(-ry * .5, ry * .5)
            d.ellipse((cx + ox - rx, cy + oy - ry, cx + ox + rx, cy + oy + ry), fill=color + (alpha,))
    img.alpha_composite(layer.filter(ImageFilter.GaussianBlur(14)))


def bolt(img, rng, x0, y0, x1, y1, color, width=3, forks=2):
    pts = [(x0, y0)]
    n = 12
    for i in range(1, n):
        t = i / n
        pts.append((x0 + (x1 - x0) * t + rng.uniform(-26, 26), y0 + (y1 - y0) * t))
    pts.append((x1, y1))

    def paint(d, w=width, c=color + (255,)):
        d.line(pts, fill=c, width=w, joint="curve")
        for _ in range(forks):
            i = rng.randint(3, n - 3)
            fx, fy = pts[i]
            seg = [(fx, fy)]
            side = rng.choice([-1, 1])
            for k in range(1, 5):
                seg.append((fx + side * k * 16 + rng.uniform(-5, 5), fy + k * 26))
            d.line(seg, fill=c, width=max(1, w - 1), joint="curve")

    img.alpha_composite(blur_layer(lambda d: paint(d, width * 5, color + (150,)), 9))
    layer = Image.new("RGBA", (W, H), (0, 0, 0, 0))
    paint(ImageDraw.Draw(layer))
    img.alpha_composite(layer)
    layer2 = Image.new("RGBA", (W, H), (0, 0, 0, 0))
    paint(ImageDraw.Draw(layer2), 1, (255, 255, 255, 255))
    img.alpha_composite(layer2)


def clover(d, cx, cy, r, color):
    for dx, dy in ((-1, 0), (1, 0), (0, -1), (0, 1)):
        d.ellipse((cx + dx * r * .55 - r * .6, cy + dy * r * .55 - r * .6, cx + dx * r * .55 + r * .6, cy + dy * r * .55 + r * .6), fill=color)
    d.line((cx, cy, cx + r * .5, cy + r * 1.7), fill=color, width=max(2, int(r * .12)))


def bokeh(img, rng, n, colors, rmin=6, rmax=26, alpha=(25, 70)):
    layer = Image.new("RGBA", (W, H), (0, 0, 0, 0))
    d = ImageDraw.Draw(layer)
    for _ in range(n):
        r = rng.uniform(rmin, rmax)
        x, y = rng.uniform(0, W), rng.uniform(0, H)
        d.ellipse((x - r, y - r, x + r, y + r), fill=hexrgb(rng.choice(colors)) + (rng.randint(*alpha),))
    img.alpha_composite(layer.filter(ImageFilter.GaussianBlur(2)))


def vignette(img, strength=.55):
    yy, xx = np.mgrid[0:H, 0:W]
    d = np.sqrt(((xx - W / 2) / (W * .62)) ** 2 + ((yy - H * .42) / (H * .66)) ** 2)
    a = np.clip((d - .55) / .75, 0, 1) ** 1.6 * strength
    layer = np.zeros((H, W, 4), np.uint8)
    layer[:, :, :3] = (6, 4, 16)
    layer[:, :, 3] = (a * 255).astype(np.uint8)
    img.alpha_composite(Image.fromarray(layer, "RGBA"))


def rays(img, cx, cy, color, n=9, alpha=26, spread=.5):
    layer = Image.new("RGBA", (W, H), (0, 0, 0, 0))
    d = ImageDraw.Draw(layer)
    for i in range(n):
        a = math.pi / 2 + (i / (n - 1) - .5) * spread * 2
        w = .05
        d.polygon([(cx, cy), (cx + math.cos(a - w) * 1200, cy + math.sin(a - w) * 1200), (cx + math.cos(a + w) * 1200, cy + math.sin(a + w) * 1200)], fill=hexrgb(color) + (alpha,))
    img.alpha_composite(layer.filter(ImageFilter.GaussianBlur(6)))


def hexgrid(img, color, alpha, size=34):
    layer = Image.new("RGBA", (W, H), (0, 0, 0, 0))
    d = ImageDraw.Draw(layer)
    hh = size * math.sqrt(3) / 2
    for row in range(-1, int(H / hh) + 2):
        for col in range(-1, int(W / (size * 1.5)) + 2):
            cx = col * size * 1.5
            cy = row * hh * 2 / 2 + (hh if col % 2 else 0)
            pts = [(cx + size * math.cos(math.radians(60 * k)), cy + size * math.sin(math.radians(60 * k)) * 1) for k in range(6)]
            d.polygon(pts, outline=hexrgb(color) + (alpha,))
    img.alpha_composite(layer)


def lattice(img, color, alpha, size=48):
    layer = Image.new("RGBA", (W, H), (0, 0, 0, 0))
    d = ImageDraw.Draw(layer)
    for i in range(-20, 40):
        d.line((i * size, 0, i * size + H, H), fill=hexrgb(color) + (alpha,), width=1)
        d.line((i * size, H, i * size + H, 0), fill=hexrgb(color) + (alpha,), width=1)
    img.alpha_composite(layer)


def bg1(rng):  # Diamond Fortunator: violet night with gem facets and light shafts
    img = vgrad([(0, "#3d1b7a"), (.45, "#27104f"), (1, "#0d0620")])
    glow(img, W * .5, H * .16, 330, "#9a6dff", .75)
    rays(img, W * .5, -30, "#c9b0ff", 11, 22, .62)
    layer = Image.new("RGBA", (W, H), (0, 0, 0, 0))
    d = ImageDraw.Draw(layer)
    for _ in range(14):
        cx, cy, r = rng.uniform(0, W), rng.uniform(0, H), rng.uniform(40, 110)
        pts = [(cx + r * math.cos(a), cy + r * .8 * math.sin(a)) for a in np.linspace(0, 2 * math.pi, 7)[:-1]]
        d.polygon(pts, outline=(190, 160, 255, 34), fill=(120, 80, 220, 14))
        for p in pts[::2]:
            d.line((cx, cy, *p), fill=(190, 160, 255, 20), width=1)
    img.alpha_composite(layer)
    spark = Image.new("RGBA", (W, H), (0, 0, 0, 0))
    sd = ImageDraw.Draw(spark)
    for _ in range(30):
        sparkle(sd, rng.uniform(0, W), rng.uniform(0, H), rng.uniform(3, 9), (255, 255, 255, rng.randint(90, 220)))
    img.alpha_composite(spark.filter(ImageFilter.GaussianBlur(.6)))
    return img


def bg2(rng):  # Royal Fortunator: crimson-violet hall, gold lattice, curtain swags
    img = vgrad([(0, "#5a1456"), (.4, "#35103f"), (1, "#14061f")])
    glow(img, W * .5, H * .3, 360, "#d5476e", .45)
    lattice(img, "#e1b45c", 22, 54)
    layer = Image.new("RGBA", (W, H), (0, 0, 0, 0))
    d = ImageDraw.Draw(layer)
    for i in range(5):
        x0, x1 = i * W / 5, (i + 1) * W / 5
        pts = [(x0 + (x1 - x0) * t / 20, 30 + 46 * math.sin(math.pi * t / 20)) for t in range(21)]
        d.polygon([(x0, 0)] + pts + [(x1, 0)], fill=(112, 18, 52, 235))
        d.line(pts, fill=(226, 180, 90, 220), width=3)
    d.rectangle((0, 0, W, 18), fill=(90, 12, 44, 255))
    d.line((0, 18, W, 18), fill=(226, 180, 90, 255), width=3)
    img.alpha_composite(layer.filter(ImageFilter.GaussianBlur(.8)))
    rays(img, W * .5, 0, "#ffd98a", 7, 20, .4)
    bokeh(img, rng, 26, ["#ffd98a", "#ff9ab0"], 3, 11, (40, 110))
    return img


def bg3(rng):  # Charge the Clovers: teal storm garden with glowing clovers
    img = vgrad([(0, "#0b5f86"), (.5, "#0a3a6a"), (1, "#06152e")])
    glow(img, W * .5, H * .5, 380, "#25e0d0", .4)
    layer = Image.new("RGBA", (W, H), (0, 0, 0, 0))
    d = ImageDraw.Draw(layer)
    for _ in range(11):
        clover(d, rng.uniform(0, W), rng.uniform(40, H), rng.uniform(34, 90), (40, 220, 190, rng.randint(24, 52)))
    img.alpha_composite(layer.filter(ImageFilter.GaussianBlur(3)))
    for _ in range(3):
        bolt(img, rng, rng.uniform(40, W - 40), -10, rng.uniform(40, W - 40), rng.uniform(260, 460), (120, 255, 235), 2, 1)
    bokeh(img, rng, 24, ["#7ffff0", "#3bb6ff"], 4, 16, (30, 80))
    return img


def bg4(rng):  # 4 Supercharged Clovers: indigo with crystal shards
    img = vgrad([(0, "#3c2a9c"), (.5, "#1e1a62"), (1, "#080b2a")])
    glow(img, W * .5, H * .22, 360, "#a77bff", .55)
    layer = Image.new("RGBA", (W, H), (0, 0, 0, 0))
    d = ImageDraw.Draw(layer)
    for _ in range(16):
        cx, base = rng.uniform(-20, W + 20), rng.uniform(H * .55, H + 40)
        h, w = rng.uniform(120, 360), rng.uniform(14, 44)
        tilt = rng.uniform(-30, 30)
        pts = [(cx - w, base), (cx - w * .6 + tilt, base - h * .78), (cx + tilt, base - h), (cx + w * .6 + tilt, base - h * .78), (cx + w, base)]
        d.polygon(pts, fill=(150, 130, 255, 26), outline=(205, 190, 255, 70))
        d.line((cx, base, cx + tilt, base - h), fill=(230, 220, 255, 40), width=1)
    img.alpha_composite(layer.filter(ImageFilter.GaussianBlur(1.2)))
    bolt(img, rng, W * .7, -10, W * .6, 300, (190, 160, 255), 2, 2)
    bokeh(img, rng, 28, ["#d8c6ff", "#7fa6ff", "#ff9bf0"], 3, 14, (30, 90))
    return img


def bg5(rng):  # King of the Sky: high-altitude dusk, cloud sea, mountain ridges, eagle
    img = vgrad([(0, "#1b3f7a"), (.38, "#3b79b8"), (.6, "#9cc6df"), (.78, "#e9c79a"), (1, "#3a4a6e")])
    glow(img, W * .5, H * .62, 300, "#ffd9a0", .7)
    clouds(img, rng, 7, 180, 560, (255, 255, 255), 95)
    for base, col, amp in ((560, (74, 96, 138, 255), 34), (640, (45, 62, 100, 255), 30), (720, (24, 34, 66, 255), 24)):
        fill_ridge(img, ridge(rng, base, amp), col)
    clouds(img, rng, 4, 600, 720, (230, 215, 235), 90, (90, 180))
    layer = Image.new("RGBA", (W, H), (0, 0, 0, 0))
    d = ImageDraw.Draw(layer)
    cx, cy = W * .72, 150
    ink = (18, 26, 50, 235)
    for sign in (-1, 1):
        top = [(cx + sign * t * 120, cy - 30 * math.sin(math.pi * min(1, t * .95)) ** .8 + t * 14) for t in np.linspace(0, 1, 18)]
        low = [(x - sign * 2, y + 15 * (1 - t) + 4 + 3 * math.sin(t * 14)) for (x, y), t in zip(top, np.linspace(0, 1, 18))]
        d.polygon(top + low[::-1], fill=ink)
    d.ellipse((cx - 10, cy - 6, cx + 10, cy + 18), fill=ink)
    d.polygon([(cx - 5, cy + 15), (cx + 5, cy + 15), (cx + 2, cy + 40), (cx - 2, cy + 40)], fill=ink)
    d.ellipse((cx - 5, cy - 14, cx + 5, cy - 4), fill=ink)
    img.alpha_composite(layer.filter(ImageFilter.GaussianBlur(.8)))
    return img


def bg6(rng):  # Energy Coins: deep blue power grid with arcs and coin glints
    img = vgrad([(0, "#0e2a8c"), (.5, "#0a1b5c"), (1, "#050b26")])
    glow(img, W * .5, H * .35, 380, "#2f9bff", .6)
    hexgrid(img, "#4aa8ff", 34, 36)
    for _ in range(3):
        bolt(img, rng, rng.uniform(0, W), rng.uniform(-10, 60), rng.uniform(0, W), rng.uniform(280, 700), (110, 210, 255), 2, 1)
    layer = Image.new("RGBA", (W, H), (0, 0, 0, 0))
    d = ImageDraw.Draw(layer)
    for _ in range(18):
        x, y, r = rng.uniform(0, W), rng.uniform(0, H), rng.uniform(6, 20)
        d.ellipse((x - r, y - r, x + r, y + r), outline=(255, 210, 90, 70), width=2, fill=(255, 190, 60, 24))
    img.alpha_composite(layer.filter(ImageFilter.GaussianBlur(1)))
    bokeh(img, rng, 16, ["#ffd36b", "#6fd2ff"], 3, 10, (40, 100))
    return img


def bg7(rng):  # Lightning Clovers: storm clouds, main bolt, rain
    img = vgrad([(0, "#171c4e"), (.45, "#1c2f7a"), (1, "#070b2c")])
    clouds(img, rng, 9, 0, 330, (60, 70, 150), 150, (120, 240))
    clouds(img, rng, 6, 20, 250, (140, 150, 230), 55, (100, 200))
    glow(img, W * .55, H * .2, 330, "#7fb2ff", .55)
    bolt(img, rng, W * .58, 60, W * .46, 560, (150, 215, 255), 4, 3)
    bolt(img, rng, W * .2, 40, W * .12, 300, (150, 215, 255), 2, 1)
    layer = Image.new("RGBA", (W, H), (0, 0, 0, 0))
    d = ImageDraw.Draw(layer)
    for _ in range(170):
        x, y = rng.uniform(-20, W), rng.uniform(0, H)
        d.line((x, y, x - 7, y + 22), fill=(190, 215, 255, rng.randint(22, 60)), width=1)
    img.alpha_composite(layer)
    for _ in range(5):
        clover(ImageDraw.Draw(img), rng.uniform(0, W), rng.uniform(H * .6, H), rng.uniform(30, 60), (60, 200, 150, 22))
    return img


def bg8(rng):  # Wolf Power: moonlit pine forest
    img = vgrad([(0, "#07123a"), (.4, "#143a78"), (.7, "#2a6cae"), (1, "#0a1630")])
    stars(img, rng, 90, .55)
    mx, my = W * .5, 170
    glow(img, mx, my, 330, "#bfe0ff", .75)
    d = ImageDraw.Draw(img)
    d.ellipse((mx - 74, my - 74, mx + 74, my + 74), fill=(238, 247, 255, 255))
    for ox, oy, r in ((-22, -14, 14), (24, 18, 18), (-6, 34, 9), (30, -30, 8)):
        d.ellipse((mx + ox - r, my + oy - r, mx + ox + r, my + oy + r), fill=(205, 222, 240, 255))
    clouds(img, rng, 4, 120, 330, (120, 170, 230), 60, (120, 240))
    far = ridge(rng, 540, 40)
    fill_ridge(img, far, (26, 56, 104, 255))
    mid = ridge(rng, 620, 26, .5)
    fill_ridge(img, mid, (14, 34, 70, 255))
    pines(img, rng, mid[::3], (10, 24, 52, 255), 46)
    near = ridge(rng, 700, 18, .5)
    fill_ridge(img, near, (6, 14, 34, 255))
    pines(img, rng, near[::2], (4, 10, 26, 255), 70)
    mist = vgrad([(0, "#9fc6f2"), (1, "#9fc6f2")])
    mask = Image.new("L", (W, H), 0)
    ImageDraw.Draw(mask).rectangle((0, 560, W, 700), fill=70)
    mist.putalpha(mask.filter(ImageFilter.GaussianBlur(32)))
    img.alpha_composite(mist)
    return img


BUILDERS = [bg1, bg2, bg3, bg4, bg5, bg6, bg7, bg8]
for index, build in enumerate(BUILDERS, 1):
    rng = random.Random(index * 7919)
    img = build(rng)
    vignette(img, .45)
    img.convert("RGB").save(ART / f"bg-{index}.webp", "WEBP", quality=80, method=6)
print("wrote bg-1..bg-8")
