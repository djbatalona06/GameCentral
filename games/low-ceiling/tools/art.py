"""Makes every picture in the game with Blender. Nothing is downloaded.

  python3 -m venv .art && .art/bin/pip install bpy pillow fonttools brotli
  .art/bin/python tools/art.py              everything (about 15 minutes)
  .art/bin/python tools/art.py people       just the characters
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

for name in people.SHEETS:
    if not want or name in want or "people" in want: fresh(); people.sheet(name, None, render(name, 24, 90))
if not want or "people" in want or "things" in want:
    fresh(); people.drone(None, render("drone", 32, 90))
    fresh(); people.trees(None, render("trees", 32, 88))
for f in sorted(os.listdir(os.path.join(HERE, "..", "src", "levels"))):
    name = f[:-4]
    if f.endswith(".tmj") and (not want or name in want or "maps" in want): fresh(); city.draw(os.path.join(HERE, "..", "src", "levels", f), render(name, 24, 84))
import cover
if not want or "title" in want: fresh(); cover.title(render("title", 48, 86))
if not want or "icon" in want:
    fresh(); cover.icon(render("icon", 64, 95)); im = Image.open(os.path.join(OUT, "icon.webp")); os.remove(os.path.join(OUT, "icon.webp"))
    for n in (512, 192, 180): im.resize((n, n), Image.LANCZOS).save(os.path.join(OUT, "..", f"icon-{n}.png"), optimize=True)
