"""Compare an Android reference frame or overview crop with a rendered capture."""
import argparse
from PIL import Image, ImageDraw, ImageOps

parser = argparse.ArgumentParser(description=__doc__)
parser.add_argument("reference")
parser.add_argument("capture")
parser.add_argument("output")
parser.add_argument("--crop", type=int, nargs=4, metavar=("LEFT","TOP","RIGHT","BOTTOM"))
args = parser.parse_args()
reference = Image.open(args.reference)
if args.crop:
    reference = reference.crop(tuple(args.crop))
capture = Image.open(args.capture)
board = Image.new("RGB", (680, 700), "#22232c")
draw = ImageDraw.Draw(board)
for index, (label, frame) in enumerate([("Android design reference", reference), ("Running Android app", capture)]):
    preview = ImageOps.contain(frame, (310, 640))
    left = index * 340 + (340 - preview.width) // 2
    draw.text((index * 340 + 18, 12), label, fill="white")
    board.paste(preview, (left, 40))
board.save(args.output)
