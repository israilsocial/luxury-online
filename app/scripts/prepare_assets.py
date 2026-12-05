"""Generate the game wordmarks and reel illustrations with Pillow."""
import json
from pathlib import Path

from PIL import Image, ImageDraw, ImageFont

APP = Path(__file__).resolve().parents[1]
ART = APP / "assets"
TITLES = json.loads((APP / "src" / "game-titles.json").read_text(encoding="utf-8-sig"))
COLORS = ["#69d2e9", "#c7a1ff", "#ffb66a", "#9cee84", "#ff91bc",
          "#99d9ff", "#efa36f", "#86f4d6", "#aebafa"]


def font(family, size):
    return ImageFont.truetype(str(ART / (family + ".ttf")), size)


def label(draw, xy, text, family, size, color):
    draw.text(xy, text, anchor="mm", font=font(family, size), fill=color)


for index, title in enumerate(TITLES):
    tint = COLORS[index]
    mark = Image.new("RGBA", (640, 170))
    draw = ImageDraw.Draw(mark)
    label(draw, (320, 76), title, "cinzel", 55, "#fff1bf")
    draw.line((124, 129, 516, 129), fill=tint, width=3)
    mark.save(ART / f"wordmark-{index}.webp", lossless=True)

# Recreate the foreground fruit and seven with a consistent stroke and original silhouettes.
for symbol in range(5):
    sprite = Image.new("RGBA", (512, 512))
    draw = ImageDraw.Draw(sprite)
    edge = "#281a38"
    if symbol == 0:
        draw.line([(204, 279), (253, 111), (339, 257)], fill="#634630", width=22, joint="curve")
        draw.ellipse((246,100,342,149),fill="#71a844",outline=edge,width=7)
        for x,y in [(163,306),(338,289)]:
            draw.ellipse((x-88,y-84,x+88,y+84),fill="#9d1e5a",outline=edge,width=9)
            draw.ellipse((x-75,y-73,x+76,y+55),fill="#e63465")
            draw.ellipse((x-54,y-46,x-19,y-14),fill="#ffc0bb")
    elif symbol in (1, 2):
        shell, face, gleam = (("#c88b16","#ffd957","#fff5ab") if symbol == 1 else ("#582a7a","#9250c6","#efaefd"))
        draw.line((273,151,310,80),fill="#694436",width=21)
        draw.ellipse((269,83,403,151),fill="#6f9c57",outline=edge,width=8)
        draw.ellipse((73,140,429,398),fill=shell,outline=edge,width=10)
        draw.ellipse((89,151,413,366),fill=face)
        draw.ellipse((129,191,217,233),fill=gleam)
    elif symbol == 3:
        draw.pieslice((54,65,458,435),5,175,fill="#3f8959",outline=edge,width=9)
        draw.pieslice((75,83,437,399),6,174,fill="#ed606d")
        for x,y in [(137,290),(188,324),(242,272),(289,319),(346,292),(220,355),(315,351)]:
            draw.ellipse((x-6,y-11,x+7,y+8),fill="#4e2646")
    else:
        path = [(99,121),(427,121),(427,174),(253,404),(132,404),(286,208),(99,208)]
        draw.polygon(path, fill="#b1315d", outline=edge, width=13)
        draw.line([(114,138),(400,138),(400,163),(244,385)], fill="#ffd097", width=15, joint="curve")
    sprite.resize((256,256), Image.Resampling.LANCZOS).save(ART / f"reel-{symbol}.webp", quality=94)
