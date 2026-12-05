"""Render the game control icons as bevelled image glyphs (original shapes).
Writes assets/ui-<name>.webp. Run: python scripts/make_ui_icons.py"""
import math
from pathlib import Path
from PIL import Image, ImageDraw, ImageFilter, ImageFont, ImageChops

ART = Path(__file__).resolve().parents[1] / "assets"
S = 1024
WHITE = [(0, (255, 255, 255)), (.5, (255, 248, 222)), (1, (233, 200, 128))]
GOLD = [(0, (255, 240, 160)), (.5, (255, 196, 54)), (1, (206, 124, 12))]
EDGE = (34, 12, 62)


def canvas():
    return Image.new("L", (S, S), 0)


def gradient(stops):
    g = Image.new("RGBA", (S, S))
    px = g.load()
    for y in range(S):
        t = y / (S - 1)
        for (t0, c0), (t1, c1) in zip(stops, stops[1:]):
            if t0 <= t <= t1:
                k = (t - t0) / (t1 - t0)
                col = tuple(int(c0[i] + (c1[i] - c0[i]) * k) for i in range(3)) + (255,)
                break
        for x in range(S):
            px[x, y] = col
    return g


def render(mask, stops=WHITE, size=128):
    out = Image.new("RGBA", (S, S))
    outline = mask.filter(ImageFilter.MaxFilter(41))
    shadow = Image.new("RGBA", (S, S))
    shadow.paste((8, 0, 24, 255), mask=outline.filter(ImageFilter.GaussianBlur(14)).point(lambda v: int(v * .7)))
    shifted = Image.new("RGBA", (S, S))
    shifted.paste(shadow, (0, 16))
    out.alpha_composite(shifted)
    edge = Image.new("RGBA", (S, S))
    edge.paste(EDGE + (255,), mask=outline)
    out.alpha_composite(edge)
    fill = Image.new("RGBA", (S, S))
    fill.paste(gradient(stops), mask=mask)
    out.alpha_composite(fill)
    hi = Image.new("L", (S, S))
    ImageDraw.Draw(hi).rectangle((0, 0, S, int(S * .42)), fill=85)
    shine = Image.new("RGBA", (S, S), (255, 255, 255, 255))
    shine.putalpha(ImageChops.multiply(hi, mask))
    out.alpha_composite(shine)
    return out.resize((size, size), Image.Resampling.LANCZOS)


def arrow_arc(d, cx, cy, r, start, end, w):
    """Clockwise arc from start to end degrees (PIL angles) with an arrow head."""
    outer = r + w // 2  # PIL draws the stroke inward from the box, so grow the box to centre it on r
    d.arc((cx - outer, cy - outer, cx + outer, cy + outer), start, end - 6, fill=255, width=w)
    t = math.radians(end)
    px, py = cx + r * math.cos(t), cy + r * math.sin(t)
    tx, ty = -math.sin(t), math.cos(t)
    rx, ry = math.cos(t), math.sin(t)
    base = w * 1.15
    tip = (px + tx * w * 1.25, py + ty * w * 1.25)
    d.polygon([(px + rx * base, py + ry * base), (px - rx * base, py - ry * base), tip], fill=255)
    for ang in (start, end - 6):  # round caps
        a = math.radians(ang)
        d.ellipse((cx + r * math.cos(a) - w / 2, cy + r * math.sin(a) - w / 2, cx + r * math.cos(a) + w / 2, cy + r * math.sin(a) + w / 2), fill=255)


def bolt():
    m = canvas()
    ImageDraw.Draw(m).polygon([(600, 90), (230, 580), (470, 580), (390, 940), (800, 420), (550, 420)], fill=255)
    return m


def spin():
    m = canvas()
    d = ImageDraw.Draw(m)
    arrow_arc(d, 512, 512, 300, 205, 345, 128)
    arrow_arc(d, 512, 512, 300, 25, 165, 128)
    return m


def auto():
    m = canvas()
    d = ImageDraw.Draw(m)
    arrow_arc(d, 512, 512, 335, 205, 345, 96)
    arrow_arc(d, 512, 512, 335, 25, 165, 96)
    font = ImageFont.truetype(str(ART / "inter.ttf"), 360)
    try:
        font.set_variation_by_axes([900])
    except Exception:
        pass
    d.text((512, 520), "A", font=font, fill=255, anchor="mm", stroke_width=16)
    return m


def stop():
    m = canvas()
    ImageDraw.Draw(m).rounded_rectangle((230, 230, 794, 794), radius=110, fill=255)
    return m


def speaker(m):
    d = ImageDraw.Draw(m)
    d.polygon([(120, 390), (300, 390), (520, 200), (520, 824), (300, 634), (120, 634)], fill=255)
    return d


def sound():
    m = canvas()
    d = speaker(m)
    d.arc((380, 330, 700, 694), -48, 48, fill=255, width=80)
    d.arc((300, 220, 860, 804), -52, 52, fill=255, width=80)
    return m


def mute():
    m = canvas()
    d = speaker(m)
    d.line((640, 380, 900, 644), fill=255, width=96)
    d.line((900, 380, 640, 644), fill=255, width=96)
    for x, y in ((640, 380), (900, 644), (900, 380), (640, 644)):
        d.ellipse((x - 48, y - 48, x + 48, y + 48), fill=255)
    return m


def info():
    m = canvas()
    d = ImageDraw.Draw(m)
    d.ellipse((120, 120, 904, 904), outline=255, width=96)
    d.ellipse((512 - 62, 290 - 62, 512 + 62, 290 + 62), fill=255)
    d.rounded_rectangle((512 - 58, 400, 512 + 58, 730), radius=50, fill=255)
    return m


def back():
    m = canvas()
    d = ImageDraw.Draw(m)
    pts = [(640, 170), (330, 512), (640, 854)]
    d.line(pts, fill=255, width=150, joint="curve")
    for x, y in (pts[0], pts[2]):
        d.ellipse((x - 75, y - 75, x + 75, y + 75), fill=255)
    return m


ICONS = {
    "turbo": (bolt, WHITE, 128), "turbo-on": (bolt, GOLD, 128), "spin": (spin, WHITE, 192), "auto": (auto, WHITE, 192),
    "stop": (stop, WHITE, 128), "sound": (sound, WHITE, 128), "mute": (mute, WHITE, 128), "info": (info, WHITE, 128),
    "back": (back, WHITE, 128),
}
for name, (draw, stops, size) in ICONS.items():
    render(draw(), stops, size).save(ART / f"ui-{name}.webp", "WEBP", quality=92, alpha_quality=100, method=6)
print("wrote", ", ".join(f"ui-{n}.webp" for n in ICONS))
