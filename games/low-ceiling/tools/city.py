"""Paints one map: reads the Tiled file and builds the same boxes in 3D, then renders it from the game's camera.

Because the picture and the rules come from the same file, a wall you can see is always a wall you can touch.
"""
import bpy, json, math, os, random, tempfile
from people import PITCH, T, R, S, mat, mesh
from mathutils import Vector

PX = 80            # pixels per map square, must match src/view/project.ts
HEAD = 3.8         # extra squares above the map so tall roofs at the back fit, must match project.ts
LEVEL = 1.5
NEON = {"magenta": "ff2f92", "teal": "1fe0c8", "amber": "ffa31f"}
FONT = os.path.join(tempfile.gettempdir(), "krona-one.ttf")

def unpack_font():  # Blender cannot read .woff2, so make a plain copy
    from fontTools.ttLib import TTFont
    f = TTFont(os.path.join(os.path.dirname(os.path.abspath(__file__)), "..", "node_modules/@fontsource/krona-one/files/krona-one-latin-400-normal.woff2"))
    f.flavor = None; f.save(FONT)

def rgb(h): return [((v / 255) ** 2.2) for v in bytes.fromhex(h)] + [1]

def surface(name, a, b, scale=3, rough=(.35, .7), kind="noise", bump=.15, line="1c2126", size=(.5, .25), axis="wall"):
    """A two-tone material in world space: noise blotches, or bricks/planks/tiles with dark joints."""
    m = bpy.data.materials.get(name)
    if m: return m
    m = bpy.data.materials.new(name); m.use_nodes = True; t = m.node_tree; N = t.nodes.new; L = t.links.new
    out = next(n for n in t.nodes if n.type == "BSDF_PRINCIPLED")
    geo = N("ShaderNodeNewGeometry"); noise = N("ShaderNodeTexNoise"); noise.inputs["Scale"].default_value = scale; noise.inputs["Detail"].default_value = 6
    L(geo.outputs["Position"], noise.inputs["Vector"])
    ramp = N("ShaderNodeValToRGB"); ramp.color_ramp.elements[0].position = .36; ramp.color_ramp.elements[1].position = .64
    ramp.color_ramp.elements[0].color = rgb(a); ramp.color_ramp.elements[1].color = rgb(b); L(noise.outputs[0], ramp.inputs[0])
    color, height = ramp.outputs[0], noise.outputs[0]
    if kind == "brick":
        sep = N("ShaderNodeSeparateXYZ"); com = N("ShaderNodeCombineXYZ"); L(geo.outputs["Position"], sep.inputs[0])
        if axis == "wall":
            add = N("ShaderNodeMath"); L(sep.outputs[0], add.inputs[0]); L(sep.outputs[1], add.inputs[1]); L(add.outputs[0], com.inputs[0]); L(sep.outputs[2], com.inputs[1])
        else: L(sep.outputs[0], com.inputs[0]); L(sep.outputs[1], com.inputs[1])
        br = N("ShaderNodeTexBrick"); L(com.outputs[0], br.inputs["Vector"]); br.inputs["Scale"].default_value = 1
        br.inputs["Brick Width"].default_value, br.inputs["Row Height"].default_value = size; br.inputs["Mortar Size"].default_value = .012
        L(ramp.outputs[0], br.inputs["Color1"]); br.inputs["Color2"].default_value = rgb(b); br.inputs["Mortar"].default_value = rgb(line)
        color = br.outputs[0]
    L(color, out.inputs["Base Color"])
    big = N("ShaderNodeTexNoise"); big.inputs["Scale"].default_value = .55; L(geo.outputs["Position"], big.inputs["Vector"])
    mr = N("ShaderNodeMapRange"); mr.inputs[1].default_value = .4; mr.inputs[2].default_value = .62; mr.inputs[3].default_value, mr.inputs[4].default_value = rough
    L(big.outputs[0], mr.inputs[0]); L(mr.outputs[0], out.inputs["Roughness"])
    if bump:
        bp = N("ShaderNodeBump"); bp.inputs["Strength"].default_value = bump; bp.inputs["Distance"].default_value = .05; L(height, bp.inputs["Height"]); L(bp.outputs[0], out.inputs["Normal"])
    return m

WALLS = {
    "brick": lambda: surface("w_brick", "8a4a3c", "a8604b", 5, (.5, .8), "brick", .1, "4a3430", (.34, .13)),
    "concrete": lambda: surface("w_conc", "7b858a", "98a1a3", 2, (.5, .85), "brick", .15, "646d72", (2.2, .75)),
    "cedar": lambda: surface("w_cedar", "8d5b36", "b27a4a", 6, (.45, .75), "brick", .1, "4a3020", (.17, 9)),
    "glass": lambda: surface("w_glass", "1f5560", "2b7480", 1, (.08, .2), "brick", 0, "9fb9bd", (1.0, .75)),
    "metal": lambda: surface("w_metal", "4d6a80", "64849b", 3, (.3, .55), "brick", .1, "33485a", (.26, 9)),
}
ROOFS = {
    "brick": lambda: surface("r_brick", "4c545c", "5f6870", 9, (.3, .8), bump=.35),
    "concrete": lambda: surface("r_conc", "7f8b8c", "95a09c", 1.6, (.3, .8), "brick", .2, "6b7677", (1.5, 1.5), "roof"),
    "cedar": lambda: surface("r_cedar", "4a7048", "6d9258", 4, (.7, .95), bump=.7),
    "glass": lambda: surface("r_glass", "8fa5a9", "a5babb", 1.2, (.2, .5), "brick", .1, "6b8287", (1, 1), "roof"),
    "metal": lambda: surface("r_metal", "6f8fa6", "86a5b9", 3, (.2, .45), "brick", .1, "4f6c81", (.3, 60), "roof"),
}
TRIM = {"brick": "d9c3a5", "concrete": "cfd6d2", "cedar": "e3c08c", "glass": "d5ecec", "metal": "c2d8e4"}

class Town:
    def box(self, x, y, z, w, h, d, m, kind="box", rot=None, taper=1.0):
        """x,y = top-left on the map, z = bottom; w,h on the map, d = height."""
        o = bpy.data.objects.new("b", mesh_sharp() if kind == "box" else mesh(kind, taper))
        self.link(o); mtx = T(x + w / 2, -(y + h / 2), z + d / 2)
        if rot: mtx = mtx @ R(*rot)
        o.matrix_world = mtx @ S(w, h, d); self.paint(o, m); return o
    def link(self, o): bpy.context.scene.collection.objects.link(o)
    def paint(self, o, m):
        if not o.data.materials: o.data.materials.append(None)
        o.material_slots[0].link = "OBJECT"; o.material_slots[0].material = m
    def light(self, kind, x, y, z, color, power, size=.5, aim=None, cone=None, shape=None):
        l = bpy.data.lights.new("l", kind); l.color = rgb(color)[:3]; l.energy = power
        if kind == "AREA": l.size = size; 
        if kind == "AREA" and shape: l.shape = "RECTANGLE"; l.size_y = shape
        if kind == "SPOT": l.spot_size = cone; l.spot_blend = .35; l.shadow_soft_size = size
        o = bpy.data.objects.new("l", l); o.location = (x, -y, z)
        if aim: o.rotation_euler = aim
        self.link(o)

def mesh_sharp():
    d = bpy.data.meshes.get("sharp")
    if d: return d
    bpy.ops.mesh.primitive_cube_add(size=1); o = bpy.context.object; d = o.data; d.name = "sharp"; bpy.data.objects.remove(o); return d

def sign(t, text, color, cx, y, z, room):
    c = NEON[color]; cu = bpy.data.curves.new("sign", "FONT"); cu.body = text; cu.align_x = "CENTER"; cu.align_y = "CENTER"; cu.size = .5; cu.extrude = .02
    cu.font = bpy.data.fonts.load(FONT, check_existing=True)
    o = bpy.data.objects.new("sign", cu); t.link(o); bpy.context.view_layer.update()
    fit = min(1, (room - .7) / max(.1, o.dimensions.x)); o.scale = (fit, fit, 1); w = o.dimensions.x * fit
    o.rotation_euler = (math.pi / 2, 0, 0); o.location = (cx, -(y + .13), z); cu.materials.append(mat("n_" + color, c, glow=7))
    t.box(cx - w / 2 - .25, y, z - .36, w + .5, .08, .72, mat("signback", "141a22", .4))
    t.light("AREA", cx, y + .5, z, c, 26 + 9 * w, w, (math.pi / 2 - .75, 0, 0), shape=.4)

def building(t, o, p, rnd, pipes):
    x, y, w, h = o["x"], o["y"], o["width"], o["height"]; top = p["levels"] * LEVEL; skin = p["skin"]
    t.box(x, y, 0, w, h, top, WALLS[skin]()); t.box(x + .02, y + .02, top - .02, w - .04, h - .04, .03, ROOFS[skin]())
    trim = mat("trim" + skin, TRIM[skin], .6)
    for a in ((x, y, w, .1), (x, y + h - .1, w, .1), (x, y, .1, h), (x + w - .1, y, .1, h)): t.box(a[0], a[1], top - .03, a[2], a[3], .11, trim)
    f = y + h
    lit = [mat("lit0", "ffc877", glow=2.6), mat("lit1", "ffe0a8", glow=1.9), mat("lit2", "9fe8e0", glow=1.3)]; dark = mat("pane", "1b2a33", .08); frame = mat("frame" + skin, TRIM[skin], .6)
    text = p.get("sign"); sx, room = x + w / 2, w
    for px in pipes:  # hang the sign on whichever side of the ladder has more wall
        left = px - x > x + w - px; room = (px - x if left else x + w - px) - .3; sx = x + room / 2 if left else x + w - room / 2
    for lv in range(p["levels"]):
        z = lv * LEVEL
        if skin == "glass":
            for i in range(int(w)):
                if rnd.random() < .3: t.box(x + i + .06, f - .02, z + .1 + .75 * rnd.randint(0, 1), .88, .04, .58, rnd.choice(lit))
        elif skin != "metal":
            n = max(1, int((w - .4) / 1.25)); gap = w / n
            for i in range(n):
                wx = x + gap * (i + .5) - .34
                if lv == 0 and i == (0 if p["levels"] == 1 else n // 2) and not any(abs(px - wx - .34) < .8 for px in pipes): # front door
                    t.box(wx - .06, f - .02, 0, .8, .07, 1.12, frame); t.box(wx + .02, f, 0, .64, .07, 1.04, mat("door", "23424a", .4)); t.box(wx + .1, f + .04, .5, .48, .05, .42, lit[0]); t.box(wx - .3, f, 1.14, 1.28, .5, .06, mat("awn%d" % (int(x) % 3), ("1f7f7a", "b0486b", "c98a2c")[int(x) % 3], .5)); continue
                if text and lv == p["levels"] - 1 and abs(wx + .34 - sx) < min(room / 2, len(text) * .26 + .3) + .3: continue
                t.box(wx - .05, f - .02, z + .4, .78, .06, .82, frame); t.box(wx, f, z + .45, .68, .06, .72, rnd.choice(lit) if rnd.random() < .42 else dark); t.box(wx - .09, f, z + .34, .86, .13, .06, frame)
        else:
            if lv == 0:
                n = max(1, int(w / 3))
                for i in range(n): t.box(x + w * (i + .5) / n - .8, f - .02, 0, 1.6, .05, 1.1, mat("shutter", "c98a2c" if i % 2 else "3a4f60", .5)); t.box(x + w * (i + .5) / n - .06, f, 1.2, .5, .1, .08, lit[1])
        if lv: t.box(x, f - .02, z - .05, w, .07, .1, trim)
    if text: sign(t, text, p.get("signColor", "teal"), sx, f, top - .5, room)
    # moss, puddles and clutter that nobody trips over
    moss = surface("moss", "5a8a4e", "7fae5c", 8, (.9, 1), bump=.8); wet = mat("wet", "56666e", .04)
    for _ in range(int(w * h / 18)):
        q = .4 + rnd.random() * .7; t.box(x + .3 + rnd.random() * (w - .6 - q), y + .3 + rnd.random() * max(.1, h - .6 - q), top + .004, q, q * .6, .02, moss if rnd.random() < .5 else wet, "cyl")

def leaves(t, x, y, z, w, h, rnd, tall=.35):
    tones = [mat("leaf%d" % i, c, .8) for i, c in enumerate(("3f7a48", "5a9a4f", "2f6650", "8bb35a"))]
    for _ in range(int(16 * w * h) + 8):
        q = .16 + rnd.random() * .2; t.box(x + rnd.random() * (w - q), y + rnd.random() * (h - q), z + rnd.random() * tall - .08, q, q, q, rnd.choice(tones), "ball")

def prop(t, o, p, rnd):
    x, y, w, h = o["x"], o["y"], o["width"], o["height"]; z = p.get("z", 0) * LEVEL; d = p["tall"]; k = o["name"]; B = t.box
    steel, dark, wood, amber = mat("steel", "9fb0b8", .4, metal=.3), mat("dark", "27323b", .5), surface("crate", "a87443", "c48f58", 5, (.5, .8), "brick", .1, "5a3d24", (3, .28)), mat("amb", "ffb347", glow=4)
    if k == "crate": B(x, y, z, w, h, d, wood); B(x, y, z + d - .06, w, .08, .07, dark); B(x, y + h - .08, z + d - .06, w, .08, .07, dark)
    elif k == "dumpster": B(x, y, z + .08, w, h, d - .16, mat("bin", "2f8f7c", .45)); B(x - .03, y - .03, z + d - .1, w + .06, h + .06, .1, mat("binlid", "1d5e53", .4)); B(x + .1, y + h, z + .45, w - .2, .04, .12, mat("binstripe", "e9f2d8", .5)); [B(x + i, y + h - .1, z, .1, .1, .1, dark) for i in (.1, w - .2)]
    elif k == "hedge": B(x, y, z, w, h, .3, mat("pot", "b9a48b", .7)); B(x + .06, y + .06, z + .25, w - .12, h - .12, d - .4, mat("hedgein", "2c5a3c", .9)); leaves(t, x + .02, y + .02, z + .4, w - .04, h - .04, rnd, d - .5); leaves(t, x + .02, y + .02, z + d - .3, w - .04, h - .04, rnd, .15)
    elif k == "planter": B(x, y, z, w, h, .42, surface("plank", "8d5b36", "a9744a", 5, (.6, .8), "brick", .1, "4a3020", (3, .14))); leaves(t, x + .05, y + .05, z + .42, w - .1, h - .1, rnd, d - .5)
    elif k == "ac": B(x, y, z, w, h, d, steel); B(x + w * .2, y + h * .18, z + d, w * .6, h * .6, .04, dark, "cyl"); [B(x + .1, y + h, z + .15 + i * .15, w - .2, .03, .06, dark) for i in range(int(d / .17) - 1)]
    elif k == "vent": B(x + .1, y + .1, z, w - .2, h - .2, d - .2, steel, "cyl"); B(x, y, z + d - .3, w, h, .28, steel, "ball")
    elif k == "tank": B(x, y, z + .35, w, h, d - .55, surface("tank", "8d5b36", "a9744a", 5, (.6, .8), "brick", .1, "3a2617", (.16, 9)), "cyl"); B(x - .05, y - .05, z + d - .25, w + .1, h + .1, .25, mat("tanktop", "3f5561", .5), "cyl", None, .1); [B(x + i * (w - .12), y + j * (h - .12), z, .12, .12, .4, dark) for i in (0, 1) for j in (0, 1)]
    elif k == "skylight": B(x, y, z, w, h, d - .1, steel); B(x + .1, y + .1, z + d - .1, w - .2, h - .2, .06, mat("sky", "ffd9a0", glow=1.6)); [B(x + w * i / 4 - .03, y + .05, z + d - .06, .06, h - .1, .06, dark) for i in (1, 2, 3)]
    elif k == "solar":
        n = max(1, int(w / 1.1))
        for i in range(n): B(x + i * w / n + .04, y, z + .18, w / n - .08, h, .05, surface("pv", "1b3f78", "24549a", 2, (.05, .12), "brick", 0, "8fb2d8", (.25, .25), "roof"), "box", (.22, 0, 0))
        B(x, y + h / 2, z, w, .08, .22, dark)
    elif k == "greenhouse":
        B(x, y, z, w, h, .25, steel); leaves(t, x + .2, y + .2, z + .35, w - .4, h - .4, rnd, .7)
        g = bpy.data.materials.get("gh")
        if not g: g = mat("gh", "bff0dc", .05); b = next(n for n in g.node_tree.nodes if n.type == "BSDF_PRINCIPLED"); b.inputs["Alpha"].default_value = .22; b.inputs["Emission Color"].default_value = rgb("8dffc8"); b.inputs["Emission Strength"].default_value = .25
        B(x + .05, y + .05, z + .25, w - .1, h - .1, d - .3, g)
        for i in range(int(w) + 1): B(x + i * (w - .07) / int(w), y, z + .2, .07, h, d - .2, None or steel) if False else [B(x + i * (w - .07) / int(w), yy, z + .2, .07, .07, d - .2, steel) for yy in (y, y + h - .07)] and B(x + i * (w - .07) / int(w), y, z + d - .07, .07, h, .07, steel)
        B(x, y, z + d - .07, w, .07, .07, steel); B(x, y + h - .07, z + d - .07, w, .07, .07, steel); t.light("AREA", x + w / 2, y + h / 2, z + 1.1, "9dffd0", 60, w * .7)
    elif k == "stall":
        c = ("1f9c92", "d8efe9") if p.get("skin") == "teal" else ("d1447a", "f6e3cf")
        B(x + .1, y + .1, z, w - .2, h - .2, .8, wood); n = 6
        for i in range(n): B(x + i * w / n, y, z + d - .12, w / n, h, .12, mat("cl" + c[i % 2], c[i % 2], .7)); B(x + i * w / n, y + h - .02, z + d - .3, w / n, .06, .22, mat("cl" + c[i % 2], c[i % 2], .7))
        [B(x + i, y + h - .12, z, .08, .08, d, dark) for i in (.04, w - .12)]
        for i in range(7): B(x + .25 + i * (w - .6) / 6, y + h - .3, z + .8, .2, .2, .16, mat("fr%d" % (i % 4), ("ff8c42", "e9d758", "7fc96b", "e2556e")[i % 4], .5), "ball")
        B(x + .2, y + h - .06, z + 1.08, w - .4, .05, .06, amber); t.light("AREA", x + w / 2, y + h + .3, z + 1.1, "ffb768", 45, w, (0, 0, 0), shape=.4)
    elif k in ("van", "tram"):
        c = ("1f8f96", "e8f3ee") if p.get("skin") == "teal" else ("c9452f", "f3e6d0") if k == "tram" else ("4b6a86", "dfe8ea")
        B(x, y, z + .15, w, h, d * .5, mat("ca" + c[0], c[0], .25)); B(x, y, z + .15 + d * .5, w, h, d * .5 - .2, mat("ca" + c[1], c[1], .3)); B(x + .06, y + .06, z + d - .06, w - .12, h - .12, .06, mat("carroof" + c[0], c[0], .35))
        n = int(w / .8)
        for i in range(n): B(x + .12 + i * (w - .2) / n, y + h - .02, z + d * .56, (w - .2) / n - .1, .05, d * .28, mat("tw", "ffdca0", glow=1.5) if k == "tram" and rnd.random() < .6 else mat("pane", "1b2a33", .08))
        [B(x + w * i - .3, y + h - .1, z, .5, .12, .32, dark, "cyl", (math.pi / 2, 0, 0)) for i in (.2, .8)]
        if k == "tram": B(x + w * .3, y + h * .3, z + d, w * .12, h * .4, .08, dark); B(x + w * .6, y + h * .3, z + d, w * .12, h * .4, .08, dark)
        B(x + w - .03, y + h * .15, z + .4, .05, .3, .14, amber); B(x + w - .03, y + h * .7, z + .4, .05, .3, .14, amber)
    elif k == "wall": B(x, y, z, w, h, d, surface("w_yard", "6f7f86", "8b989c", 3, (.5, .8), "brick", .1, "55636a", (.9, .5))); B(x - .04, y - .04, z + d - .08, w + .08, h + .08, .1, mat("cap", "d3dbd6", .6))
    elif k == "catwalk":
        long = w > h; B(x, y, z, w, h, d, surface("grate", "8a99a0", "a4b2b6", 8, (.3, .5), "brick", .1, "4c5a62", (.22, .22), "roof"))
        for i in range(int(max(w, h) / .5) + 1): B(x + (i * .5 if long else 0), y + (0 if long else i * .5), z + d, .1 if long else .06, .06 if long else .1, .02, amber)
        B(x, y + h - .05, z, w, .06, d + .04, mat("cwedge", "ffb020", .5))
    elif k == "turbine": B(x, y, z, w, h, d * .55, mat("turb", "2f6f8f", .4)); B(x + .1, y + .05, z + d * .3, w - .2, h - .1, d * .7, mat("turb2", "5fa3bd", .3), "box"); B(x + w / 2 - .4, y + h - .02, z + .5, .8, .06, .5, amber); [B(x + .3 + i * .5, y + .04, z + d - .03, .1, h - .08, .05, dark) for i in range(int((w - .4) / .5))]
    elif k == "statue": B(x, y, z, w, h, .7, WALLS["concrete"]()); B(x + .5, y + .3, z + .7, w - 1, h - .6, d - .7, mat("bronze", "4f9a86", .35, metal=.5), "ball"); B(x + .8, y + .5, z + .9, .35, .5, .75, mat("bronze", "4f9a86", .35), "ball")
    elif k == "bench": B(x, y, z + d - .1, w, h, .1, wood); [B(x + i, y + .05, z, .1, h - .1, d - .1, dark) for i in (.15, w - .25)]
    elif k == "rock":
        for i in range(5): q = .55 + rnd.random() * .4; B(x + rnd.random() * w * (1 - q), y + rnd.random() * h * (1 - q), z - .1, w * q, h * q, d * (.55 + rnd.random() * .4), surface("rock", "5d6a66", "7f8c84", 3, (.4, .8), bump=.6), "ball")
        B(x + w * .06, y + h * .06, z, w * .88, h * .88, d - .06, surface("rock", "5d6a66", "7f8c84"), "cyl", None, .8); B(x + w * .14, y + h * .14, z + d - .08, w * .72, h * .72, .08, surface("moss", "5a8a4e", "7fae5c", 8, (.9, 1), bump=.8), "cyl")
    elif k == "boat":
        hull = mat("hull%d" % (int(y) % 3), ("c9452f", "1f8f96", "e8b23a")[int(y) % 3], .4); deck = surface("deck", "b98d5e", "d0a574", 5, (.4, .7), "brick", .1, "6b4a2c", (3, .16))
        B(x, y, z - .1, w * .82, h, d + .02, hull); t.paint(t.box(x + w * .64, y + h * .15, z - .1, h * .7, h * .7, d + .02, hull, "box", (0, 0, math.pi / 4)), hull)
        B(x + .1, y + .12, z + d - .08, w * .8, h - .24, .08, deck); B(x, y, z + d - .06, w * .82, .1, .08, mat("gunwale", "f3e6d0", .5)); B(x, y + h - .1, z + d - .06, w * .82, .1, .08, mat("gunwale", "f3e6d0", .5)); B(x + .3, y + h, z + d * .5, w * .5, .03, .08, amber)
    elif k == "log":
        bark = surface("bark", "5a4230", "7a5a40", 9, (.7, .95), bump=.7); q = min(h, d)
        t.paint(t.box(x + w / 2 - q / 2, y + h / 2 - q / 2, z + d / 2 - w / 2, q, q, w, bark, "cyl", (0, math.pi / 2, 0)), bark)
        for e in (x - .02, x + w - .03): B(e, y + h / 2 - q * .42, z + d / 2 - q * .42, .05, q * .84, q * .84, mat("ring", "d9b07a", .8))
        B(x + w * .2, y + .04, z + d - .04, w * .4, h - .1, .05, surface("moss", "5a8a4e", "7fae5c", 8, (.9, 1), bump=.8), "cyl")
    elif k == "bough":  # a branch wide enough to stand on, with planks nailed across it
        B(x, y + h / 2 - .1, z - .06, w, .2, .18, surface("bark", "5a4230", "7a5a40", 9, (.7, .95), bump=.7)); n = max(3, int(w / .34))
        for i in range(n): B(x + i * w / n + .03, y + .08, z + d - .08, w / n - .06, h - .16, .07, wood)
        leaves(t, x - .1, y - .12, z - .15, w + .2, .3, rnd, .3); leaves(t, x - .1, y + h - .2, z - .3, w + .2, .3, rnd, .25)
    elif k == "shelter": B(x, y, z + d - .08, w, h + .7, .08, mat("shroof", "1f9c92", .2)); B(x, y, z, w, .08, d, mat("shglass", "7fc6c4", .05)); [B(x + i, y + h, z, .08, .08, d, dark) for i in (0, w - .08)]; B(x + .3, y + .1, z + .3, w - .6, .05, .8, mat("ad", "ff7ab8", glow=1.6)); t.light("AREA", x + w / 2, y + .8, z + 1.2, "ffb0d0", 30, w)
    else: raise SystemExit(f"tools/city.py does not know how to draw a prop called {k}")

def size(path):
    m = json.load(open(path)); return round(m["width"] * PX), round((m["height"] * math.sin(PITCH) + HEAD) * PX)

def draw(path, render, view=None):
    """view = (left, top, right, bottom) in pixels draws just that part of a big map, and only builds what is near it."""
    unpack_font()
    m = json.load(open(path)); u = m["tilewidth"]; W, H = m["width"], m["height"]; t = Town(); rnd = random.Random(len(path) + W * H)
    objs = []
    for layer in m["layers"]:
        for o in layer["objects"]:
            for k in ("x", "y", "width", "height"): o[k] /= u
            objs.append((o, {q["name"]: q["value"] for q in o.get("properties", [])}))
    if view:
        a, b = view[0] / PX - 7, view[2] / PX + 7; c, d = (view[1] / PX - HEAD) / math.sin(PITCH) - 7, (view[3] / PX - HEAD) / math.sin(PITCH) + 12
        objs = [(o, p) for o, p in objs if o["x"] < b and o["x"] + o["width"] > a and o["y"] < d and o["y"] + o["height"] > c]
    s = bpy.context.scene
    pave = surface("pave", "68757a", "7d898b", 2, (.14, .5), "brick", .12, "4f5b61", (1, 1), "roof"); road = surface("road", "2d3840", "3a464e", 7, (.05, .42), bump=.12)
    t.box(-6, -6, -.1, W + 12, H + 12, .1, pave)
    paint = mat("paint", "c9d6d2", .5); amberp = mat("amberp", "d99a2b", .5)
    for o, p in objs:
        if o["type"] == "road":
            x, y, w, h = o["x"], o["y"], o["width"], o["height"]; t.box(x, y, 0, w, h, .008, road)
            if w > h and h < 6:
                for i in range(int(w / 1.6)): t.box(x + .4 + i * 1.6, y + h / 2 - .04, .008, .8, .08, .004, amberp)
            t.box(x, y, .008, w, .07, .004, paint); t.box(x, y + h - .07, .008, w, .07, .004, paint)
    for o, p in objs:
        x, y, w, h, k = o["x"], o["y"], o["width"], o["height"], o["type"]
        if view: rnd = random.Random(o["id"])  # the same window is lit whichever part it is seen from
        if k == "building": building(t, o, p, rnd, [q["x"] for q, _ in objs if q["type"] == "pipe" and abs(q["y"] - y - h) < .9 and x < q["x"] < x + w])
        elif k == "prop": prop(t, o, p, rnd)
        elif k == "water":
            t.box(x, y, .0, w, h, .02, surface("water", "0f4a55", "1b6a70", 1.4, (.02, .08), bump=.5)); kerb = mat("kerb", "c5cec8", .6)
            for a in ((x - .1, y, .12, h), (x + w - .02, y, .12, h), (x, y - .1, w, .12), (x, y + h - .02, w, .12)): t.box(a[0], a[1], 0, a[2], a[3], .09, kerb)
        elif k == "puddle": t.box(x, y, p.get("z", 0) * LEVEL + .002, w, h, .016, mat("puddle", "26343d", .015), "cyl")
        elif k == "crowd":  # patterned paving marks a place where people gather
            tile = surface("tact", "b98d4e", "cda262", 5, (.3, .6), "brick", .1, "7a5c33", (.3, .3), "roof"); z = p.get("z", 0) * LEVEL
            t.box(x, y, z + .005, w, h, .008, surface("plaza", "8b7a6a", "a3907c", 3, (.2, .5), "brick", .1, "6b5c4f", (.5, .5), "roof"))
            for a in ((x, y, w, .16), (x, y + h - .16, w, .16), (x, y, .16, h), (x + w - .16, y, .16, h)): t.box(a[0], a[1], z + .008, a[2], a[3], .01, tile)
        elif k == "light":
            z = p.get("z", 0) * LEVEL; high = 3.2; t.light("SPOT", x + w / 2, y + h / 2, z + high, "ffb35a", 420 * (w / 4) ** 2, .15, (0, 0, 0), 2 * math.atan(w / 2 / high))
        elif k == "pipe":
            roofs = [(q["x"], q["y"], q["width"], q["height"], r["levels"] * LEVEL) for q, r in objs if q["type"] == "building"]
            bx, by, bw, bh, top = min(roofs, key=lambda b: math.hypot(x - max(b[0], min(b[0] + b[2], x)), y - max(b[1], min(b[1] + b[3], y))))
            nx, ny = max(bx, min(bx + bw, x)), max(by, min(by + bh, y)); dx, dy = (x > nx) - (x < nx), (y > ny) - (y < ny); yel = mat("yel", "ffc21a", .35, glow=.35)
            px, py = nx + dx * .1, ny + dy * .1
            for off in (-.17, .17):
                qx, qy = px + (off if dy else 0), py + (off if dx else 0); t.box(qx - .045, qy - .045, 0, .09, .09, top + .3, yel, "cyl")
            for i in range(int((top + .2) / .3)): t.box(px - (.17 if dy else .04), py - (.17 if dx else .04), .2 + i * .3, .34 if dy else .08, .34 if dx else .08, .05, yel)
            t.box(px - dx * .45 - .22, py - dy * .45 - .22, top + .03, .44, .44, .015, yel)
    # low grey daylight with a cool sky: bright enough to read every ledge
    fwd = Vector((0, math.cos(PITCH), -math.sin(PITCH))); up = Vector((0, math.sin(PITCH), math.cos(PITCH)))
    tall = H * math.sin(PITCH) + HEAD
    l, top, r, bottom = view or (0, 0, round(W * PX), round(tall * PX))
    s.render.film_transparent = False; s.render.resolution_x, s.render.resolution_y = r - l, bottom - top
    cam = bpy.data.cameras.new("c"); cam.type = "ORTHO"; cam.ortho_scale = max(r - l, bottom - top) / PX if view else max(W, tall); cam.clip_end = 800
    c = bpy.data.objects.new("c", cam); t.link(c); s.camera = c; c.rotation_euler = (math.pi / 2 - PITCH, 0, 0)
    c.location = Vector(((l + r) / 2 / PX if view else W / 2, 0, 0)) + up * (HEAD - (top + bottom) / 2 / PX if view else HEAD - tall / 2) - fwd * 200
    sun = bpy.data.lights.new("sun", "SUN"); sun.energy = 1.25; sun.color = (.8, .9, 1); sun.angle = .5; so = bpy.data.objects.new("sun", sun); so.rotation_euler = (.75, .5, 0); t.link(so)
    w = bpy.data.worlds.new("w"); s.world = w; w.use_nodes = True; bg = next(n for n in w.node_tree.nodes if n.type == "BACKGROUND"); bg.inputs[0].default_value = (.2, .36, .46, 1); bg.inputs[1].default_value = .7
    render(path)
