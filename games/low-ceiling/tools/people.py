"""Draws every character: builds simple 3D figures, poses them, and renders one sprite sheet each.

Rows are poses, columns are the 5 directions S, SE, E, NE, N (the game mirrors the other 3).
Run through tools/art.py. All figures are original and made from basic shapes in this file.
"""
import bpy, math
from mathutils import Matrix, Vector, Euler

PITCH = math.radians(55)      # must match PITCH in src/view/project.ts
PX = 100                      # pixels per map square
CELL = 1.8                    # frame size in map squares
COLS = 15                     # frames per sheet row

def mat(name, color, rough=0.7, glow=0.0, metal=0.0):
    m = bpy.data.materials.get(name)
    if m: return m
    m = bpy.data.materials.new(name); m.use_nodes = True
    b = next(n for n in m.node_tree.nodes if n.type == "BSDF_PRINCIPLED")
    c = [((v / 255) ** 2.2) for v in bytes.fromhex(color)] + [1]
    b.inputs["Base Color"].default_value = c
    b.inputs["Roughness"].default_value = rough
    b.inputs["Metallic"].default_value = metal
    if glow:
        b.inputs["Emission Color"].default_value = c
        b.inputs["Emission Strength"].default_value = glow
    return m

_mesh = {}
def mesh(kind, taper=1.0):
    """Unit shapes, 1 across, centred. 'limb' hangs down from its top."""
    key = (kind, taper)
    if key in _mesh: return _mesh[key]
    if kind == "ball": bpy.ops.mesh.primitive_uv_sphere_add(segments=20, ring_count=12, radius=0.5)
    elif kind == "box": bpy.ops.mesh.primitive_cube_add(size=1)
    elif kind == "cyl": bpy.ops.mesh.primitive_cone_add(vertices=20, radius1=0.5 , radius2=0.5 * taper, depth=1)
    o = bpy.context.object
    if kind == "box":
        b = o.modifiers.new("b", "BEVEL"); b.width = 0.16; b.segments = 3
        bpy.ops.object.modifier_apply(modifier="b")
    for p in o.data.polygons: p.use_smooth = True
    d = o.data; bpy.data.objects.remove(o); _mesh[key] = d
    return d

def T(x=0, y=0, z=0): return Matrix.Translation((x, y, z))
def R(x=0, y=0, z=0): return Euler((x, y, z)).to_matrix().to_4x4()
def S(x, y, z): return Matrix.Diagonal((x, y, z, 1))

class Figure:
    """Places shapes into the scene under one root matrix. Figures face -Y (towards the camera)."""
    def __init__(self, root): self.root = root
    def add(self, m, kind, size, material, taper=1.0):
        o = bpy.data.objects.new("p", mesh(kind, taper).copy() if False else mesh(kind, taper))
        bpy.context.collection.objects.link(o)
        o.matrix_world = self.root @ m @ S(*size)
        o.material_slots or o.data.materials.append(None) if not o.data.materials else None
        o.material_slots[0].link = "OBJECT"; o.material_slots[0].material = material
        return o

# ---- poses -------------------------------------------------------------------------------------
# hip height drop, lean forward, leg swing L/R, knee bend L/R, arm swing L/R, elbow L/R, twist, arm out
def pose(drop=0, lean=0, legs=(0, 0), knees=(0, 0), arms=(0, 0), elbows=(0.25, 0.25), twist=0, out=0.12, lift=0, pitch=0, head=0, tube=0, roll=0):
    return dict(drop=drop, lean=lean, legs=legs, knees=knees, arms=arms, elbows=elbows, twist=twist, out=out, lift=lift, pitch=pitch, head=head, tube=tube, roll=roll)

def cycle(n, stride, knee, arm, lean, bob, drop=0, elbow=0.4):
    out = []
    for i in range(n):
        a = 2 * math.pi * i / n; s = math.sin(a); c = math.cos(a)
        out.append(pose(drop=drop + bob * abs(s) * 0.5, lean=lean, legs=(s * stride, -s * stride),
            knees=(0.12 + knee * max(0, c), 0.12 + knee * max(0, -c)), arms=(-s * arm, s * arm), elbows=(elbow, elbow), twist=s * 0.12))
    return out

IDLE = [pose(lift=0), pose(drop=0.012, elbows=(0.3, 0.3))]
WALK = cycle(8, 0.52, 0.7, 0.45, 0.04, 0.05)
RUN = cycle(8, 0.95, 1.5, 1.0, 0.34, 0.09, elbow=1.5)
SNEAK = cycle(8, 0.42, 0.8, 0.25, 0.55, 0.03, drop=0.2, elbow=0.9)
CROUCH = [pose(drop=0.24, lean=0.5, legs=(0.5, -0.15), knees=(1.1, 1.0), arms=(0.2, 0.1), elbows=(0.9, 0.9))]
AIR = [pose(lean=0.45, legs=(1.0, -0.7), knees=(0.8, 0.5), arms=(1.5, -0.9), elbows=(0.3, 0.3), out=0.5),
       pose(lean=0.2, legs=(0.7, 0.35), knees=(1.1, 0.9), arms=(0.9, 0.7), elbows=(0.5, 0.5), out=0.7)]
CLIMB = [pose(legs=(0.7, 0.1), knees=(1.2, 0.3), arms=(2.7, 1.9), elbows=(0.2, 0.9), out=0.1),
         pose(legs=(0.4, 0.4), knees=(0.8, 0.8), arms=(2.3, 2.3), elbows=(0.6, 0.6), out=0.1),
         pose(legs=(0.1, 0.7), knees=(0.3, 1.2), arms=(1.9, 2.7), elbows=(0.9, 0.2), out=0.1),
         pose(legs=(0.4, 0.4), knees=(0.8, 0.8), arms=(2.3, 2.3), elbows=(0.6, 0.6), out=0.1)]
STRIKE = [pose(lean=0.2, legs=(0.5, -0.3), knees=(0.4, 0.3), arms=(1.9, -0.4), elbows=(0.9, 0.6)),
          pose(lean=0.45, legs=(0.7, -0.5), knees=(0.7, 0.2), arms=(1.35, 0.5), elbows=(0.0, 0.9), twist=0.5)]
USE = [pose(drop=0.06, lean=0.3, legs=(0.2, -0.1), knees=(0.3, 0.3), arms=(1.1, 1.0), elbows=(0.7, 0.8))]
AIM = [pose(legs=(0.2, -0.2), arms=(1.5, 1.35), elbows=(0.05, 0.3), lean=0.05)]
DOWN = [pose(pitch=1.5, drop=0.66, legs=(0.2, -0.1), knees=(0.5, 0.2), arms=(0.9, -0.3), elbows=(0.4, 0.8), out=0.5)]
LOOK = [pose(head=0.6), pose(head=-0.6)]

# Fighting and fancy footwork. tube=1 puts the message tube in the right hand.
JAB = [pose(lean=.1, legs=(.45, -.3), knees=(.4, .3), arms=(1.3, .5), elbows=(1.6, 1.9), twist=-.4), pose(lean=.35, legs=(.7, -.5), knees=(.6, .1), arms=(.9, 1.5), elbows=(1.7, .05), twist=.55)]
SWEEP = [pose(lean=.1, legs=(.4, -.4), knees=(.5, .4), arms=(1.0, -.9), elbows=(1.2, .5), twist=-.8, tube=1), pose(drop=.08, lean=.45, legs=(.8, -.6), knees=(.8, .2), arms=(.3, 1.35), elbows=(.9, .1), twist=.9, out=.4, tube=1)]
KICK = [pose(lean=-.1, legs=(-.1, 1.3), knees=(.2, 1.9), arms=(.7, .5), elbows=(1.5, 1.5)), pose(lean=-.4, legs=(-.35, 1.55), knees=(.15, .05), arms=(.5, -.5), elbows=(1.2, .8), out=.5)]
PARRY = [pose(drop=.06, lean=.05, legs=(.35, -.35), knees=(.5, .4), arms=(1.9, 2.0), elbows=(.9, .8), twist=.2, tube=1)]
ROLL = [pose(drop=.2, lean=.95, legs=(.9, .1), knees=(1.3, 1.2), arms=(1.4, 1.2), elbows=(.6, .6)), pose(drop=.44, lean=1.7, legs=(1.7, 1.5), knees=(2.3, 2.2), arms=(1.6, 1.6), elbows=(1.6, 1.6)), pose(drop=.3, lean=.7, legs=(1.1, .2), knees=(1.7, 1.4), arms=(.4, .8), elbows=(.7, .7))]
THROW = [pose(drop=.08, lean=.2, legs=(.6, -.2), knees=(.7, .4), arms=(1.5, 1.5), elbows=(.5, .5)), pose(drop=.12, lean=.8, legs=(.3, -.6), knees=(.6, .3), arms=(1.2, 1.0), elbows=(.1, .1), twist=1.0)]
SPIN = [pose(lean=.1, legs=(.3, -.3), knees=(.4, .4), arms=(.3, -.5), elbows=(.6, .1), twist=-1.1, out=.9, tube=1), pose(lean=.2, legs=(.7, -.6), knees=(.5, .3), arms=(-.3, 1.4), elbows=(.4, .0), twist=1.0, out=.9, tube=1)]
TRIP = [pose(drop=.3, lean=.35, legs=(1.6, .2), knees=(.1, 1.7), arms=(-.5, .5), elbows=(.3, .6), out=.6)]
HOLD = [pose(lean=.15, legs=(.3, -.3), knees=(.3, .3), arms=(1.6, 1.5), elbows=(1.1, 1.3))]
STOMP = [pose(lean=.3, legs=(1.2, 1.1), knees=(1.5, 1.6), arms=(2.3, 2.1), elbows=(.3, .3), out=.4)]
HANG = [pose(legs=(.1, -.05), knees=(.3, .5), arms=(2.95, 2.95), elbows=(.05, .05), out=.05), pose(legs=(.3, -.15), knees=(.5, .2), arms=(2.75, 3.05), elbows=(.3, .0), out=.15)]
ZIP = [pose(lean=-.15, legs=(.9, .7), knees=(.7, .9), arms=(2.9, 2.9), elbows=(.05, .05), out=-.1)]
SWING = [pose(lean=.35, legs=(-.6, -.5), knees=(.7, .6), arms=(2.8, 2.8), elbows=(.05, .05), out=.05), pose(lean=-.35, legs=(1.1, .9), knees=(.4, .6), arms=(2.7, 2.7), elbows=(.05, .05), out=.05)]
WALLRUN = [pose(lean=.35, legs=(1.0, -.7), knees=(.9, .7), arms=(.4, 1.7), elbows=(1.2, .1), out=.5, roll=.35), pose(lean=.35, legs=(-.7, 1.0), knees=(.7, .9), arms=(.8, 1.5), elbows=(1.2, .1), out=.5, roll=.35)]
# What guards do back.
BLOWS = [pose(lean=-.1, legs=(.3, -.4), knees=(.3, .4), arms=(.8, -1.1), elbows=(.9, .7), twist=-.6), pose(lean=.5, legs=(.7, -.5), knees=(.6, .2), arms=(-.3, 1.3), elbows=(.6, .1), twist=.6),
         pose(lean=-.25, legs=(.35, -.35), knees=(.3, .4), arms=(2.8, 2.9), elbows=(.4, .4), out=.05)]
REEL = [pose(lean=-.45, legs=(-.3, .6), knees=(.5, .3), arms=(1.2, .7), elbows=(.3, .3), out=.8)]
OPEN = [pose(drop=.34, lean=.5, legs=(1.2, -.1), knees=(1.4, 1.7), arms=(.5, .2), elbows=(.3, .3), head=.4)]
SHIELD = [pose(lean=.1, legs=(.3, -.3), knees=(.3, .3), arms=(1.4, 1.6), elbows=(1.0, .9))]
FALL = [pose(pitch=.8, drop=.3, legs=(.8, .3), knees=(.6, .4), arms=(1.6, 1.0), elbows=(.3, .3), out=.8)]
PLAY = [pose(arms=(1.2, 1.0), elbows=(1.3, 1.5), head=.25), pose(arms=(1.2, .8), elbows=(1.3, 1.7), head=-.2, lean=.08)]

GUARD = IDLE + WALK + RUN + AIM + DOWN + LOOK + BLOWS + REEL + OPEN + SHIELD + FALL
SHEETS = {  # new poses go on the end: src/view/scene.ts counts from the front
    "wren": IDLE + WALK + RUN + SNEAK + CROUCH + AIR + CLIMB + STRIKE + USE + DOWN
        + JAB + SWEEP + KICK + PARRY + ROLL + THROW + SPIN + TRIP + HOLD + STOMP + HANG + ZIP + SWING + WALLRUN,
    "walker": GUARD, "auditor": GUARD, "vane": GUARD,
    "spotter": IDLE + AIM + DOWN + LOOK + REEL + OPEN + FALL,
    "folk0": IDLE + WALK + RUN, "folk1": IDLE + WALK + RUN, "folk2": IDLE + WALK + RUN,
    "busker": IDLE + PLAY, "dockhand": IDLE + STRIKE, "runner": IDLE + RUN,
}

def person(root, look, p):
    """One posed figure, about 1.5 units tall."""
    if p["roll"]: root = root @ R(0, p["roll"], 0)
    f = Figure(root); f.tube = p["tube"]; h = look.get("height", 1.0); w = look.get("width", 1.0)
    C = {k: mat("c_" + v, v) for k, v in look["colors"].items()}
    glow = lambda c, s=4: mat("g_" + c, c, glow=s)
    body = T(0, 0, p["lift"]) @ T(0, 0, (0.72 - p["drop"]) * h)
    if p["pitch"]: body = T(0, .05, 0.14) @ R(-p["pitch"], 0, 0) @ T(0, 0, -0.1)
    # legs
    for i, side in enumerate((-1, 1)):
        hip = body @ T(side * 0.105 * w, 0, 0) @ R(-p["legs"][i], 0, 0)
        f.add(hip @ T(0, 0, -0.18 * h), "cyl", (0.17 * w, 0.17 * w, 0.4 * h), C["legs"], 1.15)
        knee = hip @ T(0, 0, -0.36 * h) @ R(p["knees"][i], 0, 0)
        f.add(knee @ T(0, 0, -0.16 * h), "cyl", (0.14 * w, 0.14 * w, 0.36 * h), C["boots"], 1.1)
        f.add(knee @ T(0, -0.05, -0.32 * h), "box", (0.15 * w, 0.27, 0.1), C["boots"])
    chest = body @ R(p["lean"], 0, p["twist"])
    # coat: a flared skirt plus a rounded torso
    sk = look.get("skirt", 0.25)
    f.add(chest @ T(0, 0.01, 0.12 - sk / 2), "cyl", (0.47 * w, 0.38 * w, sk + 0.14), C["coat"], 0.8)
    f.add(chest @ T(0, 0, 0.27 * h), "box", (0.42 * w, 0.29 * w, 0.46 * h), C["coat"])
    f.add(chest @ T(0, 0, 0.44 * h), "ball", (0.46 * w, 0.31 * w, 0.24), C["coat"])
    for i, side in enumerate((-1, 1)):
        sh = chest @ T(side * 0.235 * w, 0, 0.45 * h) @ R(-p["arms"][i], 0, 0) @ R(0, -side * p["out"], 0)
        f.add(sh @ T(0, 0, -0.13 * h), "cyl", (0.135 * w, 0.135 * w, 0.31 * h), C["sleeve"], 1.1)
        el = sh @ T(0, 0, -0.27 * h) @ R(-p["elbows"][i], 0, 0)
        f.add(el @ T(0, 0, -0.11 * h), "cyl", (0.115 * w, 0.115 * w, 0.26 * h), C["sleeve"], 1.1)
        f.add(el @ T(0, 0, -0.26 * h), "ball", (0.12, 0.12, 0.13), C["hands"])
        if side == 1 and p["tube"]: f.add(el @ T(0, -.02, -0.42 * h), "cyl", (.13, .13, .62), C["bag"]); f.add(el @ T(0, -.02, -0.72 * h), "cyl", (.14, .14, .06), mat("tubecap", "ff3d9a", .5, glow=.6))
        if side == 1 and look.get("hold"): look["hold"](f, el @ T(0, 0, -0.27 * h), C, glow)
        if side == -1 and look.get("umbrella") and not p["pitch"]:
            top = root @ T(-0.12, -0.04, 0)
            g = Figure(top)
            g.add(T(0, 0, 1.2), "cyl", (0.02, 0.02, 0.7), C["boots"])
            g.add(T(0, 0, 1.56), "cyl", (0.86, 0.86, 0.2), C["umbrella"], 0.08)
    neck = chest @ R(-p["lean"] * 0.7, 0, p["head"]) @ T(0, -0.01, 0.62 * h)
    f.add(neck @ T(0, 0, -0.03), "cyl", (0.14, 0.14, 0.12), C["skin"])
    f.add(neck @ T(0, 0, 0.12), "ball", (0.27, 0.28, 0.31), C["skin"])
    look["head"](f, neck @ T(0, 0, 0.12), C, glow)
    if look.get("extra"): look["extra"](f, chest, C, glow, h, w)

# ---- the cast ----------------------------------------------------------------------------------
def wren_head(f, m, C, glow):  # big curls under a small courier cap, brim flipped up
    for x, y, z, r in ((-.14, .02, -.03, .16), (.14, .02, -.03, .16), (-.13, .08, .07, .17), (.13, .08, .07, .17), (0, .14, -.03, .22), (-.1, .13, -.07, .16), (.1, .13, -.07, .16), (-.07, -.09, .115, .1), (.06, -.1, .12, .1)): f.add(m @ T(x, y, z), "ball", (r, r, r), C["hair"])
    f.add(m @ T(0, .06, .12), "ball", (.27, .26, .16), C["cap"])
    f.add(m @ T(0, -.055, .165) @ R(-1.0, 0, 0), "box", (.2, .09, .025), C["trim"])
    for x in (-.055, .055): f.add(m @ T(x, -.135, .0), "ball", (.035, .02, .045), C["hair"])
def wren_extra(f, c, C, glow, h, w):  # teal message tube slung across the back
    if not f.tube:
        f.add(c @ T(.03, .2, .3) @ R(0, .75, 0), "cyl", (.15, .15, .56), C["bag"])
        f.add(c @ T(.22, .2, .49) @ R(0, .75, 0), "cyl", (.16, .16, .05), mat("tubecap", "ff3d9a", .5, glow=.6))
    f.add(c @ T(0, -.005, .28) @ R(0, .75, 0), "box", (.07, .33, .58), C["bag"])
    f.add(c @ T(0, -.135, .5) @ R(.5, 0, 0), "box", (.26, .09, .07), C["trim"])

def walker_head(f, m, C, glow):  # round rain helmet with a cyan slit
    f.add(m @ T(0, .01, .05), "ball", (.36, .37, .32), C["helmet"])
    f.add(m @ T(0, .02, .0), "cyl", (.44, .44, .035), C["helmet"])
    f.add(m @ T(0, -.135, .045), "box", (.24, .08, .05), glow("6ff2ff", 5))
def walker_extra(f, c, C, glow, h, w):
    f.add(c @ T(-.12, -.15, .36), "box", (.06, .03, .18), glow("6ff2ff", 3))
    f.add(c @ T(0, 0, .07), "cyl", (.46 * w, .36 * w, .07), C["boots"])
    f.add(c @ T(0, .17, .32), "box", (.24, .1, .28), C["boots"])
def torch(f, m, C, glow):
    f.add(m @ T(0, 0, -.06), "cyl", (.07, .07, .24), C["boots"]); f.add(m @ T(0, 0, -.19), "ball", (.08, .08, .05), glow("fff2c8", 5))

def spotter_head(f, m, C, glow):  # hood and one big lens
    f.add(m @ T(0, .04, .03), "ball", (.38, .38, .4), C["coat"])
    f.add(m @ T(.05, -.17, .02) @ R(1.57, 0, 0), "cyl", (.13, .13, .14), C["boots"]); f.add(m @ T(.05, -.245, .02), "ball", (.1, .03, .1), glow("ff5a4d", 6))
def rifle(f, m, C, glow):
    f.add(m @ T(-.02, 0, -.16), "box", (.05, .07, .72), C["boots"]); f.add(m @ T(-.02, 0, -.52), "ball", (.06, .06, .06), glow("ff5a4d", 5))

def auditor_head(f, m, C, glow):  # flat, wide hat: easy to spot from above
    f.add(m @ T(0, 0, .1), "cyl", (.62, .62, .035), C["hat"]); f.add(m @ T(0, 0, .17), "cyl", (.32, .32, .14), C["hat"], .9)
    f.add(m @ T(0, 0, .125), "cyl", (.335, .335, .04), C["sash"]); f.add(m @ T(0, -.135, .01), "box", (.2, .04, .045), glow("ffb84a", 5))
def auditor_extra(f, c, C, glow, h, w):
    f.add(c @ T(0, -.005, .27) @ R(0, -.7, 0), "box", (.1, .34, .62), C["sash"])
def ledger(f, m, C, glow):
    f.add(m @ T(.02, -.02, -.05), "box", (.05, .22, .3), glow("ffb84a", 1.2))

def vane_head(f, m, C, glow):  # swept silver hair, tall collar
    f.add(m @ T(0, .04, .07), "ball", (.3, .32, .28), C["hair"]); f.add(m @ T(.03, -.07, .14), "ball", (.24, .2, .12), C["hair"])
    f.add(m @ T(0, .04, -.13), "cyl", (.27, .27, .16), C["collar"], 1.25)
def vane_extra(f, c, C, glow, h, w):
    f.add(c @ T(0, -.145, .34), "box", (.09, .04, .3), C["collar"]); f.add(c @ T(.13, -.15, .42), "ball", (.07, .03, .07), glow("ffd36b", 5))

def folk_head(f, m, C, glow): f.add(m @ T(0, .04, .05), "ball", (.31, .32, .31), C["hair"])

# Friends of the Understory. Each has one big, bright shape so you can pick them out of a crowd.
def busker_head(f, m, C, glow): folk_head(f, m, C, glow); f.add(m @ T(0, .02, .16), "ball", (.4, .4, .14), C["hat"]); f.add(m @ T(.12, -.06, .26), "ball", (.12, .06, .2), C["trim"])
def busker_extra(f, c, C, glow, h, w):  # a squeeze-box
    f.add(c @ T(0, -.24, .2), "box", (.42, .16, .28), C["trim"]); f.add(c @ T(0, -.25, .2), "box", (.2, .19, .31), C["hat"]); f.add(c @ T(.16, -.33, .2), "box", (.05, .03, .2), glow("fff2c8", 2))
def dock_head(f, m, C, glow): folk_head(f, m, C, glow); f.add(m @ T(0, 0, .1), "ball", (.36, .37, .24), C["hat"]); f.add(m @ T(0, -.1, -.1), "ball", (.26, .16, .2), C["hair"])
def dock_extra(f, c, C, glow, h, w):
    for z in (.18, .36): f.add(c @ T(0, 0, z), "box", (.45 * w, .32 * w, .05), glow("fff2c8", 1.6))
def runner_head(f, m, C, glow): folk_head(f, m, C, glow); f.add(m @ T(0, .02, .12), "ball", (.33, .34, .2), C["hat"]); f.add(m @ T(0, .2, .16), "ball", (.16, .16, .16), C["trim"])

def folk(coat, hair, skin, umbrella): return dict(head=folk_head, umbrella=True, skirt=.3, colors=dict(coat=coat, sleeve=coat, legs="2c3440", boots="1b2028", hands=skin, skin=skin, hair=hair, umbrella=umbrella))

CAST = {
    "wren": dict(head=wren_head, extra=wren_extra, skirt=.2, height=1.0, colors=dict(coat="f0a628", sleeve="f0a628", trim="ffd98a", legs="33404f", boots="20262f", hands="8a5a3c", skin="8a5a3c", hair="2a1a16", cap="1f7f7a", bag="1c8f86")),
    "walker": dict(head=walker_head, extra=walker_extra, hold=torch, skirt=.3, width=1.12, height=1.04, colors=dict(coat="3d5a80", sleeve="4a6a94", legs="25303f", boots="161c26", hands="222a36", skin="c99b7a", helmet="6d8fb8")),
    "spotter": dict(head=spotter_head, hold=rifle, skirt=.42, height=1.04, colors=dict(coat="6b4a78", sleeve="7d598b", legs="2b2433", boots="17141d", hands="2b2433", skin="b98a6c")),
    "auditor": dict(head=auditor_head, extra=auditor_extra, hold=ledger, skirt=.56, height=1.14, width=1.05, colors=dict(coat="d8d2c4", sleeve="cbc4b4", legs="4a453d", boots="2a2722", hands="3a352e", skin="a87c5f", hat="efe9da", sash="c43d3d")),
    "vane": dict(head=vane_head, extra=vane_extra, skirt=.46, height=1.08, colors=dict(coat="8c1f3f", sleeve="7a1a37", legs="1d1a22", boots="0f0d12", hands="e0b79a", skin="e0b79a", hair="d9dde2", collar="e8e2d2")),
    "busker": dict(head=busker_head, extra=busker_extra, skirt=.3, colors=dict(coat="7a2f8f", sleeve="7a2f8f", legs="2c3440", boots="1b2028", hands="7a4e36", skin="7a4e36", hair="141414", hat="ffd23f", trim="ff5a4d")),
    "dockhand": dict(head=dock_head, extra=dock_extra, skirt=.2, width=1.35, height=1.12, colors=dict(coat="f2672a", sleeve="3b4650", legs="33404f", boots="1b2028", hands="edc2a2", skin="edc2a2", hair="b0572b", hat="26323c")),
    "runner": dict(head=runner_head, skirt=.12, height=.86, width=.92, colors=dict(coat="35d07f", sleeve="35d07f", legs="22303a", boots="ffffff", hands="8a5a3c", skin="8a5a3c", hair="2a1a16", hat="ff4fa0", trim="fff2c8")),
    "folk0": folk("5b7f5e", "3a2a20", "d7a27f", "2aa198"), "folk1": folk("a8566a", "141414", "7a4e36", "d8567f"), "folk2": folk("5a6fa0", "7a5a34", "edc2a2", "e0a030"),
}

def stage(w, h):
    """Camera, lights and render settings shared by all sheets."""
    s = bpy.context.scene
    s.render.film_transparent = True
    s.render.resolution_x, s.render.resolution_y = w, h
    cam = bpy.data.cameras.new("c"); cam.type = "ORTHO"; cam.ortho_scale = max(w, h) / PX; cam.clip_end = 500
    o = bpy.data.objects.new("c", cam); s.collection.objects.link(o); s.camera = o
    o.rotation_euler = (math.pi / 2 - PITCH, 0, 0)
    for rot, power, color, angle in (((.6, .25, 0), 3.6, (1, .93, .84), .2), ((-.9, .5, 0), 2.4, (.5, .85, 1), .3)):
        l = bpy.data.lights.new("sun", "SUN"); l.energy = power; l.color = color; l.angle = angle
        lo = bpy.data.objects.new("sun", l); lo.rotation_euler = rot; s.collection.objects.link(lo)
    world = bpy.data.worlds.new("w"); s.world = world; world.use_nodes = True
    bg = next(n for n in world.node_tree.nodes if n.type == "BACKGROUND")
    bg.inputs[0].default_value = (.42, .58, .7, 1); bg.inputs[1].default_value = 0.5
    return o

def sheet(name, path, render):
    poses = SHEETS[name]; frames = [(p, d) for p in poses for d in range(5)]
    rows = math.ceil(len(frames) / COLS)
    w, h = round(COLS * CELL * PX), round(rows * CELL * PX)
    cam = stage(w, h)
    fwd = Vector((0, math.cos(PITCH), -math.sin(PITCH))); up = Vector((0, math.sin(PITCH), math.cos(PITCH)))
    for i, (p, d) in enumerate(frames):
        cx, cy = (i % COLS + .5) * CELL, -(i // COLS + .7) * CELL   # feet sit 70% of the way down each frame
        at = Vector((cx, 0, 0)) + up * cy
        at -= fwd * (at.z / fwd.z)                                  # slide back onto the ground plane
        # Directions turn from facing the camera towards the right.
        person(T(*at) @ R(0, 0, d * math.pi / 4), CAST[name], p)
    mid = Vector((w / PX / 2, 0, 0)) - up * (h / PX / 2)
    cam.location = mid - fwd * 120
    render(path)

def drone(path, render):
    cam = stage(round(4 * CELL * PX), round(CELL * PX))
    fwd = Vector((0, math.cos(PITCH), -math.sin(PITCH))); up = Vector((0, math.sin(PITCH), math.cos(PITCH)))
    dark, blade = mat("dr", "46607c", .4, metal=.3), mat("bl", "a9c4d8", .5)
    for i in range(4):
        at = Vector(((i + .5) * CELL, 0, 0)) - up * (.5 * CELL); at -= fwd * (at.z / fwd.z)
        f = Figure(T(*at)); f.add(T(0, 0, 0), "ball", (.62, .62, .3), dark); f.add(T(0, -.25, .02), "box", (.2, .12, .08), mat("g_6ff2ff", "6ff2ff", glow=6)); f.add(T(0, 0, -.13), "ball", (.26, .26, .16), mat("g_fff2c8", "fff2c8", glow=6))
        for k in range(4):
            a = math.pi / 4 + k * math.pi / 2; x, y = .52 * math.cos(a), .52 * math.sin(a)
            f.add(T(x / 2, y / 2, .06) @ R(0, 0, a), "box", (.55, .07, .05), dark); f.add(T(x, y, .06), "cyl", (.42, .42, .05), dark)
            f.add(T(x, y, .12) @ R(0, 0, i * math.pi / 8 + k), "box", (.44, .06, .02), blade)
    mid = Vector((2 * CELL, 0, 0)) - up * (.5 * CELL); cam.location = mid - fwd * 60
    render(path)

def trees(path, render):
    """Three firs and a lamp post, in four 3x5.2 frames."""
    W, H = 3, 5.2
    cam = stage(round(4 * W * PX), round(H * PX)); import random
    fwd = Vector((0, math.cos(PITCH), -math.sin(PITCH))); up = Vector((0, math.sin(PITCH), math.cos(PITCH)))
    bark = mat("bark", "4a382c", .9)
    for i in range(4):
        rnd = random.Random(i + 3)
        at = Vector(((i + .5) * W, 0, 0)) - up * (.84 * H); at -= fwd * (at.z / fwd.z); f = Figure(T(*at))
        if i == 3:
            steel = mat("post", "55656f", .5, metal=.5)
            f.add(T(0, 0, 1.5), "cyl", (.1, .1, 3), steel); f.add(T(0, 0, .12), "cyl", (.26, .26, .24), steel, .7); f.add(T(0, -.22, 3), "box", (.12, .62, .08), steel); f.add(T(0, -.42, 2.93), "box", (.2, .3, .06), mat("g_ffc368", "ffc368", glow=9))
            continue
        tall = 4.4 + i * .5
        f.add(T(0, 0, .5), "cyl", (.2, .2, 1.1), bark)
        for k in range(11):
            z = .75 + (tall - .75) * k / 11; r = 1.12 * (1 - k / 11) ** .8 + .1
            for j in range(9):
                a = j * 2 * math.pi / 9 + k * .7 + rnd.random() * .4
                f.add(T(0, 0, z) @ R(0, 0, a) @ R(0, .42, 0) @ T(r * .42, 0, 0), "ball", (r * (.95 + rnd.random() * .3), .34 * r + .1, .17), mat("fir%d" % ((j + k) % 3), ("2c6650", "245444", "3a7a5c")[(j + k) % 3], .85))
        f.add(T(0, 0, tall), "cyl", (.14, .14, .5), mat("fir0", "2c6650"), .05)
    mid = Vector((2 * W, 0, 0)) - up * (H / 2); cam.location = mid - fwd * 60
    render(path)
