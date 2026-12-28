"""The title picture and the app icon, built from the same buildings and people as the game."""
import bpy, math, random
from mathutils import Vector
from people import CAST, IDLE, R, T, mat, person
import city

def haze(t, at, w, h, color, strength, flat=False, seed=0):
    """A sheet of mist: see-through, patchy, faintly lit."""
    m = bpy.data.materials.new("haze"); m.use_nodes = True; n = m.node_tree; n.nodes.clear(); N = n.nodes.new; L = n.links.new
    out, mix, clear, glow = N("ShaderNodeOutputMaterial"), N("ShaderNodeMixShader"), N("ShaderNodeBsdfTransparent"), N("ShaderNodeEmission")
    geo, noise, ramp = N("ShaderNodeNewGeometry"), N("ShaderNodeTexNoise"), N("ShaderNodeMapRange")
    glow.inputs[0].default_value = city.rgb(color); noise.noise_dimensions = "4D"; noise.inputs["W"].default_value = seed; noise.inputs["Scale"].default_value = .09; noise.inputs["Detail"].default_value = 5
    ramp.inputs[1].default_value, ramp.inputs[2].default_value = .3, .7; ramp.inputs[3].default_value, ramp.inputs[4].default_value = strength * (.25 if flat else .8), strength
    L(geo.outputs["Position"], noise.inputs["Vector"]); L(noise.outputs[0], ramp.inputs[0]); L(ramp.outputs[0], mix.inputs[0]); L(clear.outputs[0], mix.inputs[1]); L(glow.outputs[0], mix.inputs[2]); L(mix.outputs[0], out.inputs[0])
    bpy.ops.mesh.primitive_plane_add(size=1); o = bpy.context.object; o.scale = (w, h, 1); o.location = at; o.rotation_euler = (0 if flat else math.pi / 2, 0, 0); o.data.materials.append(m)
    o.visible_shadow = False; o.visible_diffuse = False; o.visible_glossy = False

def camera(t, at, look, lens, w, h):
    s = bpy.context.scene; s.render.resolution_x, s.render.resolution_y = w, h; s.render.film_transparent = False
    cam = bpy.data.cameras.new("c"); cam.lens = lens; cam.clip_end = 500; c = bpy.data.objects.new("c", cam); t.link(c); s.camera = c
    c.location = at; c.rotation_euler = (Vector(look) - Vector(at)).to_track_quat("-Z", "Y").to_euler()

def sky(color, power):
    w = bpy.data.worlds.new("w"); bpy.context.scene.world = w; w.use_nodes = True; bg = next(n for n in w.node_tree.nodes if n.type == "BACKGROUND"); bg.inputs[0].default_value = city.rgb(color); bg.inputs[1].default_value = power

def title(render):
    city.unpack_font(); t = city.Town(); rnd = random.Random(12); bpy.context.scene.cycles.transparent_max_bounces = 24
    t.box(-80, -140, -.2, 160, 170, .1, city.surface("water", "0f4a55", "1b6a70", 1.4, (.02, .08), bump=.5)) # the flooded streets
    build = lambda x, y, w, h, levels, skin, **k: city.building(t, dict(x=x, y=y, width=w, height=h), dict(levels=levels, skin=skin, **k), rnd, [])
    # The roof Wren stands on, with a few things on it
    build(2.6, 3, 11, 9, 4, "brick"); city.prop(t, dict(x=8.2, y=3.6, width=1.8, height=1.8, name="tank"), dict(z=4, tall=2.4), rnd); city.prop(t, dict(x=5.6, y=3.5, width=1.5, height=.9, name="planter"), dict(z=4, tall=.8), rnd)
    # The street below, then towers all the way back
    row = [(-15, -3, 7, 6, 2, "cedar", "OYSTERS", "teal"), (-6.6, -5, 6, 7, 3, "brick", "FERRY", "magenta"), (.8, -7, 7, 7, 3, "concrete", "RAMEN", "amber"), (9.4, -6, 7, 7, 5, "glass", None, None), (-22, -12, 7, 7, 5, "concrete", None, None),
           (-13, -15, 6, 7, 6, "glass", None, None), (-5, -17, 6, 7, 4, "brick", "HOTEL", "teal"), (3, -19, 6, 8, 8, "glass", None, None), (11, -18, 8, 8, 6, "concrete", None, None)]
    for x, y, w, h, lv, skin, text, tone in row: build(x, y, w, h, lv, skin, **(dict(sign=text, signColor=tone) if text else {}))
    for i in range(34): build(-60 + (i % 12) * 10 + rnd.random() * 3, -34 - (i // 12) * 16 - rnd.random() * 5, 5 + rnd.random() * 3, 7, rnd.randint(5, 13), rnd.choice(["glass", "concrete", "glass", "brick"]))
    for x, y in ((-9, 3), (-4.4, 4), (-13, 5), (.2, 2.6), (-18, 2)): city.leaves(t, x, y, -.1, 1.6, 1.2, rnd, 1.2)
    person(T(4.05, -3.75, 6.08) @ R(0, 0, math.radians(207)), CAST["wren"], dict(IDLE[0], legs=(.12, -.16), arms=(-.12, .1), head=-.5))
    for i, d in enumerate((-9, -14, -26, -42, -62, -90)): haze(t, (0, -d, 14), 260, 60, "6f939f" if i < 4 else "8aa9b1", (.1, .16, .3, .42, .5, .7)[i], seed=i)
    for i, z in enumerate((8.6, 9.4, 10.4, 11.6)): haze(t, (0, 60, z), 300, 130, "b8cbd0", .5, True, 9 + i)       # the low ceiling itself
    t.light("AREA", 1, 5.6, 9, "ffb35a", 170, 2, (.5, -.5, 0)); t.light("AREA", 9, 7, 8.2, "ff4fa0", 60, 2, (.9, .9, 0)); sky("6d95a8", .55)
    camera(t, (1.9, -8.9, 7.75), (2.75, 6, 6.95), 34, 1920, 1080); render()

def icon(render):
    t = city.Town(); t.box(-6, -3, -3, 12, .1, 9, mat("back", "1f7f86", .6)); sky("9fc4d2", .7)
    person(T(0, 0, 0) @ R(0, 0, .45), CAST["wren"], dict(IDLE[0], head=.15))
    t.light("AREA", 2, 3, 3.4, "ffe2b8", 160, 1.5, (.8, .4, 0)); t.light("AREA", -2, 1.4, 1.4, "ff4fa0", 90, 1, (1.2, -1, 0))
    camera(t, (0, -4.4, 1.62), (.01, 0, 1.27), 165, 512, 512); render()
