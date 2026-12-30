"""Turns the Jersey pixel fonts into one small picture the game can copy letters from.
Usage: python3 tools/font.py jersey-10.ttf jersey-15.ttf jersey-25.ttf   (from the npm packages @fontsource/jersey-*)
Writes assets/font.png (white on black) and assets/font.txt (one line per letter: size code x width)."""
import sys
from PIL import Image, ImageDraw, ImageFont

CHARS = [chr(c) for c in range(33, 127)] + list("·×")
rows, lines, y = [], [], 0
for path, upem, grid, cap in zip(sys.argv[1:], (1400, 1350, 1230), (75, 50, 30), (10, 15, 25)):
    font = ImageFont.truetype(path, upem / grid)
    up, down = font.getmetrics()
    high, x, y0 = cap + cap // 2, 0, y
    for c in CHARS:
        wide = round(font.getlength(c))
        if x + wide > 512:
            x, y = 0, y + high
        img = Image.new("L", (wide, high), 0)
        ImageDraw.Draw(img).text((0, cap + cap // 5), c, 255, font=font, anchor="ls")
        rows.append((img.point(lambda v: 255 if v > 127 else 0), x, y))
        lines.append(f"{cap} {ord(c)} {x} {y} {wide}")
        x += wide
    lines.append(f"{cap} 32 0 0 {round(font.getlength(' '))}")
    y += high
sheet = Image.new("L", (512, y), 0)
for img, x, y in rows:
    sheet.paste(img, (x, y))
sheet.convert("1").save("assets/font.png", optimize=True)
open("assets/font.txt", "w").write("\n".join(lines) + "\n")
print(sheet.size, len(lines))
