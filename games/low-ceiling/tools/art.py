"""Makes every picture in the game with Blender. Nothing is downloaded.

  python3 -m venv .art && .art/bin/pip install bpy pillow fonttools brotli
  .art/bin/python tools/art.py              everything (about an hour)
  .art/bin/python tools/art.py people       just the characters
  .art/bin/python tools/art.py city         the open city, cut into tiles (about half an hour)
  .art/bin/python tools/art.py m3 --draft   one map, quick and rough
"""
import os, sys
import bpy, addon_utils
from PIL import Image

HERE = os.path.dirname(os.path.abspath(__file__)); sys.path.insert(0, HERE)
OUT = os.path.join(HERE, "..", "public", "art"); os.makedirs(OUT, exist_ok=True)
import people, city

DRAFT = "--draft" in sys.argv
want = [a for a in sys.argv[1:] if not a.startswith("-")]

def fresh():
    bpy.ops.wm.read_factory_settings(use_empty=True)
    addon_utils.enable("cycles"); people._mesh.clear()
    s = bpy.context.scene; s.render.engine = "CYCLES"; s.cycles.device = "CPU"
    s.cycles.use_denoising = True; s.cycles.max_bounces = 5
    s.view_settings.view_transform = "Standard"
    s.render.image_settings.file_format = "PNG"
    return s

def render(name, samples, quality):
    def go(path_unused=None):
        s = bpy.context.scene; s.cycles.samples = 6 if DRAFT else samples
        if DRAFT and name[0] == "m": s.render.resolution_percentage = 50
        s.render.image_settings.color_mode = "RGBA" if s.render.film_transparent else "RGB"
        png = os.path.join(OUT, name + ".png"); s.render.filepath = png
        bpy.ops.render.render(write_still=True)
        im = Image.open(png); im.save(os.path.join(OUT, name + ".webp"), quality=quality, method=6); os.remove(png)
        print("drew", name, im.size, flush=True)
    return go

CHUNK, SLAB, EDGE = 1040, (2340, 2580), 48  # CHUNK must match src/view/project.ts
def big(path):
    """The city is far too wide for one picture. Paint it in slabs, glue them together, then cut it into tiles the game loads as you walk."""
    W, H = city.size(path); whole = Image.new("RGB", (W, H))
    for y in range(0, H, SLAB[1]):
        for x in range(0, W, SLAB[0]):
            l, t, r, b = max(0, x - EDGE), max(0, y - EDGE), min(W, x + SLAB[0] + EDGE), min(H, y + SLAB[1] + EDGE)  # a spare edge hides the joins
            fresh(); city.draw(path, render("mslab", 20, 100), (l, t, r, b))
            im = Image.open(os.path.join(OUT, "mslab.webp")).resize((r - l, b - t)); whole.paste(im.crop((x - l, y - t, min(W, x + SLAB[0]) - l, min(H, y + SLAB[1]) - t)), (x, y))
    os.remove(os.path.join(OUT, "mslab.webp"))
    for j, y in enumerate(range(0, H, CHUNK)):
        for i, x in enumerate(range(0, W, CHUNK)): whole.crop((x, y, min(W, x + CHUNK), min(H, y + CHUNK))).save(os.path.join(OUT, f"city-{i}-{j}.webp"), quality=82, method=6)
    whole.resize((1460, round(1460 * H / W)), Image.LANCZOS).save(os.path.join(OUT, "city-map.webp"), quality=80, method=6)
    print("drew city", whole.size, flush=True)

for name in people.SHEETS:
    if not want or name in want or "people" in want: fresh(); people.sheet(name, None, render(name, 24, 90))
if not want or "people" in want or "things" in want:
    fresh(); people.drone(None, render("drone", 32, 90))
    fresh(); people.trees(None, render("trees", 32, 88))
for f in sorted(os.listdir(os.path.join(HERE, "..", "src", "levels"))):
    name = f[:-4]
    if f == "city.tmj":
        if not want or "city" in want or "maps" in want: big(os.path.join(HERE, "..", "src", "levels", f))
    elif f.endswith(".tmj") and (not want or name in want or "maps" in want): fresh(); city.draw(os.path.join(HERE, "..", "src", "levels", f), render(name, 24, 84))
import cover
if not want or "title" in want: fresh(); cover.title(render("title", 48, 86))
if not want or "icon" in want:
    fresh(); cover.icon(render("icon", 64, 95)); im = Image.open(os.path.join(OUT, "icon.webp")); os.remove(os.path.join(OUT, "icon.webp"))
    for n in (512, 192, 180): im.resize((n, n), Image.LANCZOS).save(os.path.join(OUT, "..", f"icon-{n}.png"), optimize=True)
