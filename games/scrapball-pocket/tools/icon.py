"""Draws the app icon, 48 fat pixels across. Run: python3 tools/icon.py (needs Pillow)"""
from math import hypot
from pathlib import Path
from PIL import Image

N = 48
im = Image.new("RGB", (N, N))
sky = ["7b4470", "a54d68", "cf6a63", "ee8a5e", "f7ae62", "fbd07a", "fdeaa8"]
rgb = lambda h: tuple(int(h[i:i + 2], 16) for i in (0, 2, 4))
for y in range(N):
    for x in range(N):
        band = y / N * 7.5 + (0.5 if (x + y) % 2 else 0) * 0.8  # the checkerboard softens each stripe into the next
        c = sky[min(6, int(band))]
        if y > 37: c = "3f8a4a" if (x // 6 + y // 3) % 2 else "2f6b47"
        d = hypot(x - 23.5, y - 23.5)
        if d < 15.5: c = "140f1f"
        if d < 14: c = "fff6dc"
        if d < 14 and (x - 23.5) + (y - 23.5) * 1.1 > 9: c = "d9b48f"
        for side in (-1, 1):  # two rows of stitches
            s = hypot(x - 23.5 - side * 17, y - 23.5)
            if d < 14 and abs(s - 12) < 0.8: c = "b93232"
            if d < 14 and abs(s - 12) < 2.4 and y % 4 == 0: c = "b93232"
        im.putpixel((x, y), rgb(c))
out = Path(__file__).parent.parent / "web/icons"
im.resize((192, 192), 0).quantize(16).save(out / "icon-192.png")
im.resize((528, 528), 0).crop((8, 8, 520, 520)).quantize(16).save(out / "icon-512.png")
