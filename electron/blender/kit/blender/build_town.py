"""Build projects/<slug>/<slug>.blend from scene.json + timeline.json.

Run:  blender --background --factory-startup --python blender/build_town.py -- <project folder>
(normally through: python tools/run.py <project> build)

Extending the library: drop a file in blender/sets/<name>.py (a location) or blender/props/<name>.py (an object).
Each file defines  build(spec)  and can use every helper in this file via  `from __main__ import *`
(box, prim, text, tex_mat, ground_mat, mat, house, tree, bush, fence, lamp_post, car, sign, jar, empty, ...).
A set's spec is its entry in scene.json "sets" (spec["at"] = [x, y]); a prop's spec is its entry in "props".

Everything is made from code (our own Roblox-STORY style, no Roblox assets):
  characters  rounded-cylinder heads with drawn expressions, sculpted chunky hair, textured clothes with wrinkles
  sets        street, party, stage, factory, library, townhall, jarroom, mayorhouse, forest
  lighting    per-shot "time": "day" | "night" | "dawn"
Times in scene.json are {"line": "L2", "t": 0.5} (half-way through line L2) or {"at": 3.2} (seconds).
"""
import bmesh
import bpy
import json
import math
import random
import sys
from pathlib import Path

from mathutils import Vector

argv = sys.argv[sys.argv.index("--") + 1:]
PROJ = Path(argv[0]).resolve()
KIT = Path(__file__).resolve().parent.parent
WORLD = json.loads((KIT / "config" / "world.json").read_text())
SCENE = json.loads((PROJ / "scene.json").read_text())
TL = json.loads((PROJ / "timeline.json").read_text())
FPS = int(SCENE.get("fps", WORLD.get("fps", 30)))
LINES = {l["id"]: l for l in TL["lines"]}
FACE_DIR = KIT / "assets" / "faces"
CLOTH_DIR = KIT / "assets" / "cloth"
FONT = KIT / "fonts" / "ArchivoBlack-Regular.ttf"
warnings = []
RNG = random.Random(5)


def sec(ref):
    if isinstance(ref, (int, float)):
        return float(ref)
    if "at" in ref:
        return float(ref["at"])
    L = LINES[ref["line"]]
    return L["start"] + ref.get("t", 0) * (L["end"] - L["start"])


def frame(ref):
    return max(1, int(round(sec(ref) * FPS)) + 1)


# ------------------------------------------------------------------ scene reset + render settings
bpy.ops.wm.read_factory_settings(use_empty=True)
sc = bpy.context.scene
for eng in ("BLENDER_EEVEE", "BLENDER_EEVEE_NEXT"):
    try:
        sc.render.engine = eng; break
    except TypeError:
        continue
sc.render.resolution_x, sc.render.resolution_y = 1080, 1920
sc.render.fps = FPS
sc.frame_start, sc.frame_end = 1, int(math.ceil(TL["total"] * FPS))
sc.view_settings.view_transform = "Standard"
sc.view_settings.look = "None"
try:
    sc.eevee.taa_render_samples = int(WORLD.get("samples", 32))
    sc.eevee.use_shadows = True
    sc.eevee.shadow_ray_count = 1
    sc.eevee.shadow_step_count = 4
except Exception:
    pass


# ------------------------------------------------------------------ helpers: animation curves
def fcurves_of(action):
    try:
        return list(action.fcurves)
    except Exception:
        pass
    out = []
    for layer in action.layers:
        for strip in layer.strips:
            for cb in strip.channelbags:
                out += list(cb.fcurves)
    return out


def set_interp(idb, kind, path=None):
    ad = getattr(idb, "animation_data", None)
    if not ad or not ad.action:
        return
    for fc in fcurves_of(ad.action):
        if path is None or fc.data_path.startswith(path):
            for kp in fc.keyframe_points:
                kp.interpolation = kind


# ------------------------------------------------------------------ materials
def _use_nodes(idb):
    try:
        idb.use_nodes = True
    except Exception:
        pass


def hexrgb(h):
    h = h.lstrip("#")
    if len(h) == 3:
        h = "".join(ch * 2 for ch in h)
    h = (h + "000000")[:6]
    c = [int(h[i:i + 2], 16) / 255 for i in (0, 2, 4)]
    return [x / 12.92 if x <= 0.04045 else ((x + 0.055) / 1.055) ** 2.4 for x in c] + [1.0]


def sock(node, ident):
    for s in list(node.inputs) + list(node.outputs):
        if s.identifier == ident:
            return s
    raise KeyError(ident)


def mixrgb(nt, a, b, fac=1.0, blend="MULTIPLY"):
    m = nt.nodes.new("ShaderNodeMix"); m.data_type = "RGBA"; m.blend_type = blend
    sock(m, "Factor_Float").default_value = fac
    for ident, v in (("A_Color", a), ("B_Color", b)):
        if isinstance(v, (list, tuple)):
            sock(m, ident).default_value = v
        else:
            nt.links.new(v, sock(m, ident))
    return sock(m, "Result_Color")


_mats, _imgs = {}, {}


def img(path):
    p = str(path)
    if p not in _imgs:
        _imgs[p] = bpy.data.images.load(p, check_existing=True)
    return _imgs[p]


def mat(color, rough=0.75, emit=0.0, alpha=1.0):
    key = (color, rough, emit, alpha)
    if key in _mats:
        return _mats[key]
    m = bpy.data.materials.new(f"m_{color}"); _use_nodes(m)
    b = m.node_tree.nodes["Principled BSDF"]
    b.inputs["Base Color"].default_value = hexrgb(color)
    b.inputs["Roughness"].default_value = rough
    if emit:
        b.inputs["Emission Color"].default_value = hexrgb(color)
        b.inputs["Emission Strength"].default_value = emit
    if alpha < 1:
        b.inputs["Alpha"].default_value = alpha
        try:
            m.surface_render_method = "BLENDED"
        except Exception:
            pass
    _mats[key] = m
    return m


TINTED = {"plain", "stripes", "dots", "denim", "siding", "shingles", "bricks"}


def tex_mat(pattern, color="#ffffff", scale=2.0, wrinkle=0.18, rough=0.85):
    """Box-projected pattern (assets/cloth) tinted with `color`, plus noise wrinkles/marks for fabric realism."""
    key = ("tex", pattern, color, scale, wrinkle)
    if key in _mats:
        return _mats[key]
    m = bpy.data.materials.new(f"t_{pattern}_{color}"); _use_nodes(m); nt = m.node_tree
    b = nt.nodes["Principled BSDF"]; b.inputs["Roughness"].default_value = rough
    tc = nt.nodes.new("ShaderNodeTexCoord"); mp = nt.nodes.new("ShaderNodeMapping")
    mp.inputs["Scale"].default_value = (scale, scale, scale)
    nt.links.new(tc.outputs["Object"], mp.inputs["Vector"])
    t = nt.nodes.new("ShaderNodeTexImage"); t.image = img(CLOTH_DIR / f"{pattern}.png")
    t.projection = "BOX"; t.projection_blend = 0.25
    nt.links.new(mp.outputs["Vector"], t.inputs["Vector"])
    col = t.outputs["Color"]
    if pattern in TINTED:
        col = mixrgb(nt, col, hexrgb(color), 1.0, "MULTIPLY")
    elif color.lower() != "#ffffff":
        col = mixrgb(nt, col, hexrgb(color), 0.35, "MULTIPLY")
    if wrinkle:
        nz = nt.nodes.new("ShaderNodeTexNoise"); nz.inputs["Scale"].default_value = 2.2; nz.inputs["Detail"].default_value = 3.0
        try:
            nz.inputs["Distortion"].default_value = 0.6
        except Exception:
            pass
        nt.links.new(tc.outputs["Object"], nz.inputs["Vector"])
        cr = nt.nodes.new("ShaderNodeValToRGB")
        cr.color_ramp.elements[0].position = 0.3; cr.color_ramp.elements[0].color = (1 - wrinkle * 0.9,) * 3 + (1,)
        cr.color_ramp.elements[1].position = 0.6; cr.color_ramp.elements[1].color = (1, 1, 1, 1)
        nt.links.new(nz.outputs["Fac"], cr.inputs["Fac"])
        col = mixrgb(nt, col, cr.outputs["Color"], 1.0, "MULTIPLY")
        bump = nt.nodes.new("ShaderNodeBump"); bump.inputs["Strength"].default_value = 0.25
        nt.links.new(nz.outputs["Fac"], bump.inputs["Height"]); nt.links.new(bump.outputs["Normal"], b.inputs["Normal"])
    nt.links.new(col, b.inputs["Base Color"])
    _mats[key] = m
    return m


def ground_mat(color, scale=0.6, var=0.12):
    """Grass / asphalt / wood: colour with large-scale noise variation."""
    key = ("ground", color, scale, var)
    if key in _mats:
        return _mats[key]
    m = bpy.data.materials.new(f"g_{color}"); _use_nodes(m); nt = m.node_tree
    b = nt.nodes["Principled BSDF"]; b.inputs["Roughness"].default_value = 0.95
    tc = nt.nodes.new("ShaderNodeTexCoord")
    nz = nt.nodes.new("ShaderNodeTexNoise"); nz.inputs["Scale"].default_value = scale; nz.inputs["Detail"].default_value = 6
    nt.links.new(tc.outputs["Object"], nz.inputs["Vector"])
    cr = nt.nodes.new("ShaderNodeValToRGB")
    c = hexrgb(color)
    cr.color_ramp.elements[0].color = [x * (1 - var) for x in c[:3]] + [1]
    cr.color_ramp.elements[1].color = [min(1, x * (1 + var)) for x in c[:3]] + [1]
    nt.links.new(nz.outputs["Fac"], cr.inputs["Fac"]); nt.links.new(cr.outputs["Color"], b.inputs["Base Color"])
    _mats[key] = m
    return m


def decal_mat(path):
    key = ("decal", str(path))
    if key in _mats:
        return _mats[key]
    m = bpy.data.materials.new(f"d_{Path(path).stem}"); _use_nodes(m); nt = m.node_tree
    b = nt.nodes["Principled BSDF"]
    t = nt.nodes.new("ShaderNodeTexImage"); t.image = img(path); t.extension = "CLIP"
    nt.links.new(t.outputs["Color"], b.inputs["Base Color"]); nt.links.new(t.outputs["Alpha"], b.inputs["Alpha"])
    b.inputs["Roughness"].default_value = 0.6
    try:
        m.surface_render_method = "DITHERED"
    except Exception:
        pass
    _mats[key] = m
    return m


# ------------------------------------------------------------------ mesh helpers
def link(ob):
    sc.collection.objects.link(ob)
    return ob


def empty(name, loc=(0, 0, 0), rot=0, parent=None):
    e = link(bpy.data.objects.new(name, None)); e.location = loc; e.rotation_euler.z = math.radians(rot)
    if parent:
        e.parent = parent
    return e


def box(name, size, loc=(0, 0, 0), material="#cccccc", bevel=0.03, parent=None, origin_top=False, rot=(0, 0, 0), taper=None):
    me = bpy.data.meshes.new(name); bm = bmesh.new()
    bmesh.ops.create_cube(bm, size=1.0)
    sx, sy, sz = size
    for v in bm.verts:
        if taper and v.co.z < 0:                              # wider at the bottom (skirts, roofs)
            v.co.x *= taper; v.co.y *= taper
        v.co.x *= sx; v.co.y *= sy; v.co.z *= sz
        if origin_top:
            v.co.z -= sz / 2
    bm.to_mesh(me); bm.free()
    ob = link(bpy.data.objects.new(name, me)); ob.location = loc
    ob.rotation_euler = [math.radians(a) for a in rot]
    ob.data.materials.append(material if isinstance(material, bpy.types.Material) else mat(material))
    if bevel:
        md = ob.modifiers.new("bevel", "BEVEL"); md.width = bevel; md.segments = 3; md.limit_method = "NONE"
        try:
            md.harden_normals = True
        except Exception:
            pass
    for p in ob.data.polygons:
        p.use_smooth = True
    if parent:
        ob.parent = parent
    return ob


def prim(kind, name, loc, material, parent=None, rot=(0, 0, 0), scale=(1, 1, 1), smooth=True, **kw):
    ops = {"cyl": bpy.ops.mesh.primitive_cylinder_add, "cone": bpy.ops.mesh.primitive_cone_add,
           "sphere": bpy.ops.mesh.primitive_uv_sphere_add, "torus": bpy.ops.mesh.primitive_torus_add,
           "ico": bpy.ops.mesh.primitive_ico_sphere_add}
    ops[kind](location=(0, 0, 0), **kw)
    ob = bpy.context.active_object; ob.name = name
    ob.data.materials.append(material if isinstance(material, bpy.types.Material) else mat(material))
    if smooth:
        for p in ob.data.polygons:
            p.use_smooth = True
    if parent:
        ob.parent = parent
    ob.location = loc; ob.rotation_euler = [math.radians(a) for a in rot]; ob.scale = scale
    return ob


_font = None


def text(body, loc, size, color, rot=(90, 0, 0), extrude=0.02, parent=None, emit=0.0):
    global _font
    cu = bpy.data.curves.new("txt", "FONT"); cu.body = body
    try:
        _font = _font or bpy.data.fonts.load(str(FONT), check_existing=True); cu.font = _font
    except Exception:
        pass
    cu.size = size; cu.extrude = extrude; cu.align_x = "CENTER"; cu.align_y = "CENTER"
    ob = link(bpy.data.objects.new("text", cu)); ob.location = loc
    ob.rotation_euler = [math.radians(a) for a in rot]
    ob.data.materials.append(mat(color, 0.5, emit))
    if parent:
        ob.parent = parent
    return ob


def plane_decal(name, path, size, loc, parent, rot=(90, 0, 0)):
    me = bpy.data.meshes.new(name); hs = size / 2
    me.from_pydata([(-hs, -hs, 0), (hs, -hs, 0), (hs, hs, 0), (-hs, hs, 0)], [], [(0, 1, 2, 3)])
    me.uv_layers.new()
    for k, uv in enumerate([(0, 0), (1, 0), (1, 1), (0, 1)]):
        me.uv_layers[0].data[k].uv = uv
    ob = link(bpy.data.objects.new(name, me)); ob.parent = parent; ob.location = loc
    ob.rotation_euler = [math.radians(a) for a in rot]
    ob.data.materials.append(decal_mat(path))
    return ob


# ------------------------------------------------------------------ visibility + lighting keys
def show_keys(ob, spans):
    """spans: [{"from": ref, "to": ref}] -> visible only inside those spans (instant on/off via scale)."""
    base = tuple(ob.scale)
    ob.scale = (0, 0, 0); ob.keyframe_insert("scale", frame=1)
    for s in spans:
        f0 = frame(s["from"]) if "from" in s else 1
        f1 = frame(s["to"]) if "to" in s else sc.frame_end + 1
        ob.scale = base; ob.keyframe_insert("scale", frame=f0)
        ob.scale = (0, 0, 0); ob.keyframe_insert("scale", frame=f1)
    set_interp(ob, "CONSTANT", "scale")


LAMPS = []
TIMES = {
    "day":   {"sun": 3.2, "sunc": "#fff3dc", "rot": (48, 12, -35), "hor": "#d6ecff", "zen": "#5aa8f0", "bg": 1.0, "lamp": 0},
    "night": {"sun": 2.6, "sunc": "#b4c0ff", "rot": (55, -20, 60), "hor": "#46569c", "zen": "#1a2250", "bg": 1.5, "lamp": 220},
    "dim":   {"sun": 1.3, "sunc": "#ffcf99", "rot": (50, 15, -30), "hor": "#4a3a2c", "zen": "#20170f", "bg": 0.7, "lamp": 0},
    "dawn":  {"sun": 2.4, "sunc": "#ffb27a", "rot": (78, 8, -70), "hor": "#ffc49a", "zen": "#7fa8e0", "bg": 0.9, "lamp": 20},
    "indoor": {"sun": 2.0, "sunc": "#ffe9c8", "rot": (40, 10, -30), "hor": "#e9dccb", "zen": "#c9b9a5", "bg": 0.8, "lamp": 0},
}


# ------------------------------------------------------------------ world
SKY = {}


def make_world():
    w = bpy.data.worlds.new("sky"); sc.world = w; _use_nodes(w)
    nt = w.node_tree; bg = nt.nodes["Background"]
    tc = nt.nodes.new("ShaderNodeTexCoord"); sep = nt.nodes.new("ShaderNodeSeparateXYZ")
    ramp = nt.nodes.new("ShaderNodeValToRGB")
    ramp.color_ramp.elements[1].position = 0.42
    nt.links.new(tc.outputs["Generated"], sep.inputs[0]); nt.links.new(sep.outputs["Z"], ramp.inputs["Fac"])
    nt.links.new(ramp.outputs["Color"], bg.inputs["Color"])
    sun = bpy.data.lights.new("sun", "SUN"); sun.angle = math.radians(8)
    so = link(bpy.data.objects.new("sun", sun))
    SKY.update(ramp=ramp, bg=bg, sun=sun, so=so)
    g = box("ground", (900, 160, 0.2), (300, 30, -0.1), ground_mat("#5fb84a", 0.35, 0.16), 0)
    # clouds
    for k in range(40):
        x = -60 + k * 17 + RNG.uniform(-5, 5); y = 70 + RNG.uniform(0, 40); z = 26 + RNG.uniform(0, 10)
        for j in range(3):
            prim("ico", "cloud", (x + j * 3.2, y, z + RNG.uniform(-0.6, 0.6)), mat("#ffffff", 1.0, 0.25), subdivisions=2,
                 radius=2.6 + RNG.uniform(0, 1.2), scale=(1.4, 1, 0.7))
    # moon
    prim("sphere", "moon", (300, 160, 60), mat("#e8ecff", 1.0, 3.0), radius=4)


def apply_time(f, t):
    p = TIMES.get(t, TIMES["day"])
    SKY["sun"].energy = p["sun"]; SKY["sun"].keyframe_insert("energy", frame=f)
    SKY["sun"].color = hexrgb(p["sunc"])[:3]; SKY["sun"].keyframe_insert("color", frame=f)
    SKY["so"].rotation_euler = [math.radians(a) for a in p["rot"]]; SKY["so"].keyframe_insert("rotation_euler", frame=f)
    e0, e1 = SKY["ramp"].color_ramp.elements
    e0.color = hexrgb(p["hor"]); e0.keyframe_insert("color", frame=f)
    e1.color = hexrgb(p["zen"]); e1.keyframe_insert("color", frame=f)
    SKY["bg"].inputs["Strength"].default_value = p["bg"]; SKY["bg"].inputs["Strength"].keyframe_insert("default_value", frame=f)
    for L in LAMPS:
        L.energy = p["lamp"]; L.keyframe_insert("energy", frame=f)


def finish_time_keys():
    for idb in (SKY["sun"], SKY["so"], sc.world.node_tree, *LAMPS):
        set_interp(idb, "CONSTANT")


# ------------------------------------------------------------------ props & set pieces
HOUSE = [("#f1e3c6", "#7a4b3a"), ("#bcd4e6", "#3d4f66"), ("#f6c9a4", "#6b3f2a"), ("#d9e8c8", "#4f5d3a"),
         ("#fff1b8", "#8b3a3a"), ("#e6d0ee", "#4a3a5e"), ("#ffffff", "#2f3b4f")]


def lamp_post(x, y):
    box("lamp", (0.14, 0.14, 3.4), (x, y, 1.7), "#2d2d2d", 0.02)
    box("lamparm", (0.7, 0.1, 0.1), (x + 0.3, y, 3.35), "#2d2d2d", 0.02)
    box("lamphead", (0.42, 0.42, 0.22), (x + 0.6, y, 3.25), mat("#ffe7a3", 0.4, 1.5), 0.04)
    L = bpy.data.lights.new("lamp", "POINT"); L.color = hexrgb("#ffcf80")[:3]; L.shadow_soft_size = 0.3
    lo = link(bpy.data.objects.new("lamp", L)); lo.location = (x + 0.6, y, 3.0)
    LAMPS.append(L)


def tree(x, y, s=1.0, dark=False):
    box("trunk", (0.38 * s, 0.38 * s, 2.0 * s), (x, y, 1.0 * s), tex_mat("plain", "#6b4226", 1.5, 0.25), 0.04)
    c = ["#3f8f3a", "#4ea345", "#357a32"] if not dark else ["#1e4a2a", "#24563a", "#183d24"]
    for k in range(4):
        prim("ico", "leaves", (x + RNG.uniform(-0.6, 0.6) * s, y + RNG.uniform(-0.6, 0.6) * s, (2.5 + RNG.uniform(0, 1.0)) * s),
             ground_mat(RNG.choice(c), 2.5, 0.18), subdivisions=2, radius=(0.95 + RNG.uniform(0, 0.4)) * s)


def bush(x, y, s=1.0):
    for k in range(3):
        prim("ico", "bush", (x + (k - 1) * 0.45 * s, y + RNG.uniform(-0.2, 0.2), 0.35 * s), ground_mat("#3f9b3a", 3, 0.2),
             subdivisions=2, radius=0.45 * s)
    if RNG.random() < 0.6:
        for k in range(4):
            prim("ico", "flower", (x + RNG.uniform(-0.6, 0.6) * s, y - 0.35, 0.55 * s + RNG.uniform(0, 0.2)),
                 RNG.choice(["#ff6b8b", "#ffd23f", "#ffffff", "#c77dff"]), subdivisions=1, radius=0.08)


def car(x, y, color, rot=0):
    r = empty("car", (x, y, 0), rot)
    box("body", (3.8, 1.7, 0.75), (0, 0, 0.65), tex_mat("plain", color, 1, 0.08, 0.35), 0.12, r)
    box("cabin", (2.1, 1.55, 0.7), (-0.2, 0, 1.3), color, 0.15, r)
    for sx in (-0.95, 0.75):
        box("win", (0.75 if sx > 0 else 0.9, 1.6, 0.5), (sx * 0.55 - 0.2, 0, 1.33), mat("#2a3550", 0.15), 0.06, r)
    for wx in (-1.25, 1.25):
        for wy in (-0.8, 0.8):
            prim("cyl", "wheel", (wx, wy, 0.38), "#1b1b1b", r, rot=(90, 0, 0), radius=0.38, depth=0.3, vertices=20)
    box("lightF", (0.06, 0.4, 0.15), (1.9, 0.55, 0.75), mat("#fff6c8", 0.3, 1.0), 0.02, r)
    return r


def mailbox(x, y):
    box("mbpost", (0.1, 0.1, 1.0), (x, y, 0.5), "#5b3a1e", 0.01)
    box("mb", (0.3, 0.5, 0.3), (x, y, 1.1), "#2a5bd7", 0.06)
    box("flag", (0.03, 0.15, 0.2), (x + 0.17, y + 0.1, 1.25), "#e63946", 0.0)


def fence(x0, x1, y, color="#ffffff"):
    n = int((x1 - x0) / 0.5)
    for k in range(n + 1):
        box("picket", (0.12, 0.06, 1.0), (x0 + k * 0.5, y, 0.5), color, 0.02)
    for z in (0.35, 0.75):
        box("rail", (x1 - x0, 0.05, 0.08), ((x0 + x1) / 2, y + 0.04, z), color, 0.01)


def house(x, y, i=0, w=6.0, d=5.0, h=3.4, rot=0, porch=False, garage=None, fancy=False):
    wall, roofc = HOUSE[i % len(HOUSE)]
    root = empty(f"house{i}", (x, y, 0), rot)
    box("walls", (w, d, h), (0, 0, h / 2), tex_mat("siding", wall, 1.2, 0.05), 0.03, root)
    box("trim", (w + 0.1, d + 0.1, 0.18), (0, 0, h), "#ffffff", 0.02, root)
    me = bpy.data.meshes.new("roof"); bm = bmesh.new(); rh = 1.8
    vs = [bm.verts.new(v) for v in [(-w / 2 - .35, -d / 2 - .4, 0), (w / 2 + .35, -d / 2 - .4, 0), (w / 2 + .35, d / 2 + .4, 0),
                                    (-w / 2 - .35, d / 2 + .4, 0), (-w / 2 - .35, 0, rh), (w / 2 + .35, 0, rh)]]
    for f in [(0, 1, 5, 4), (2, 3, 4, 5), (0, 4, 3), (1, 2, 5), (0, 3, 2, 1)]:
        bm.faces.new([vs[k] for k in f])
    bm.to_mesh(me); bm.free()
    roof = link(bpy.data.objects.new("roof", me)); roof.parent = root; roof.location = (0, 0, h + 0.05)
    roof.data.materials.append(tex_mat("shingles", roofc, 1.5, 0.05))
    door_x = -w / 4 if garage else 0
    box("door", (1.0, 0.12, 2.1), (door_x, -d / 2 - 0.02, 1.05), "#7a3b2e" if i % 2 else "#2f4858", 0.03, root)
    box("doorframe", (1.25, 0.06, 2.3), (door_x, -d / 2 + 0.02, 1.15), "#ffffff", 0.01, root)
    box("knob", (0.09, 0.09, 0.09), (door_x + 0.32, -d / 2 - 0.1, 1.05), "#f1c232", 0.02, root)
    wins = [w / 3.2, -w / 3.2] if not garage else [w / 3.5]
    for wx in wins:
        for wz in ([1.7] if h < 4 else [1.6, 3.6]):
            box("win", (1.2, 0.1, 1.0), (wx, -d / 2 - 0.03, wz), mat("#3b5f86", 0.12), 0.02, root)
            box("winframe", (1.36, 0.06, 1.16), (wx, -d / 2 + 0.0, wz), "#ffffff", 0.01, root)
            box("mullion", (0.06, 0.12, 1.0), (wx, -d / 2 - 0.06, wz), "#ffffff", 0.0, root)
            for sx in (-0.78, 0.78):
                box("shutter", (0.28, 0.08, 1.1), (wx + sx, -d / 2 - 0.03, wz), roofc, 0.01, root)
    if garage:
        box("garage", (2.6, 0.12, 2.2), (w / 4 + 0.2, -d / 2 - 0.02, 1.1), tex_mat("siding", "#ffffff", 2.5, 0.04), 0.02, root)
        box("driveway", (2.8, 4.5, 0.04), (w / 4 + 0.2, -d / 2 - 2.25, 0.02), ground_mat("#b9b9b9", 1.5, 0.08), 0, root)
        for k in range(RNG.randint(0, 3)):
            box("mbox", (0.6, 0.5, 0.45), (w / 4 + RNG.uniform(-0.5, 1.0), -d / 2 - 0.6 - RNG.uniform(0, 0.4), 0.23 + k * 0.45),
                tex_mat("plain", "#c49a6c", 2, 0.3), 0.02, root)
    if porch or fancy:
        box("porch", (w * 0.7, 1.8, 0.3), (0, -d / 2 - 0.9, 0.15), ground_mat("#b08860", 2, 0.1), 0.02, root)
        for px in (-w * 0.33, w * 0.33) if not fancy else (-w * 0.33, -w * 0.11, w * 0.11, w * 0.33):
            box("post", (0.2, 0.2, h - 0.3), (px, -d / 2 - 1.7, 0.3 + (h - 0.3) / 2), "#ffffff", 0.02, root)
        box("porchroof", (w * 0.72, 2.0, 0.18), (0, -d / 2 - 0.95, h), "#ffffff", 0.02, root)
        box("step", (1.4, 0.5, 0.15), (0, -d / 2 - 2.05, 0.075), "#c9c9c9", 0.01, root)
    return root


def street(ox, length=60, houses=True, oy=0, cars=True):
    box("road", (length, 7, 0.05), (ox, oy, 0.02), ground_mat("#45464c", 3.0, 0.1), 0)
    for k in range(int(length / 4)):
        box("dash", (1.6, 0.18, 0.02), (ox - length / 2 + 2 + k * 4, oy, 0.055), "#f4f4f4", 0)
    for sy in (4.5, -4.5):
        box("curb", (length, 2.0, 0.16), (ox, oy + sy, 0.08), ground_mat("#cfcfcf", 1.2, 0.06), 0.02)
        for k in range(int(length / 2)):
            box("joint", (0.04, 2.0, 0.01), (ox - length / 2 + k * 2, oy + sy, 0.165), "#b5b5b5", 0)
    if not houses:
        return
    n = int(length / 9)
    for k in range(n):
        x = ox - length / 2 + 4.5 + k * 9
        house(x, oy + 11, k + int(ox), garage=(k % 2 == 0), porch=(k % 2 == 1))
        mailbox(x - 2.6, oy + 5.9)
        bush(x + 2.8, oy + 8.2, 0.9); bush(x - 2.8, oy + 8.2, 0.8)
        if k % 2 == 0:
            tree(x + 4.4, oy + 6.6, 1.0)
        if k % 3 == 1:
            lamp_post(x + 1.0, oy + 5.7)
        if cars and k % 3 == 0:
            car(x + 1.2, oy + 2.0, RNG.choice(["#c0392b", "#2e86de", "#f5f6fa", "#27ae60", "#f39c12"]))
        fence(x - 4.4, x - 3.0, oy + 7.6)
    for k in range(n):
        x = ox - length / 2 + 6 + k * 9
        tree(x, oy - 7.5, 1.1); bush(x + 3, oy - 6.5)


def sign(x, y, body, rot=0, style="law"):
    root = empty("sign", (x, y, 0), rot)
    if style == "limit":
        box("post1", (0.12, 0.12, 2.4), (-0.8, 0.05, 1.2), "#7a7a7a", 0.02, root)
        box("post2", (0.12, 0.12, 2.4), (0.8, 0.05, 1.2), "#7a7a7a", 0.02, root)
        box("board", (2.3, 0.1, 1.15), (0, 0, 2.2), "#1e7a3c", 0.04, root)
        box("border", (2.15, 0.1, 1.0), (0, -0.01, 2.2), "#ffffff", 0.03, root)
        box("boardin", (2.0, 0.1, 0.85), (0, -0.02, 2.2), "#1e7a3c", 0.03, root)
        text(body, (0, -0.09, 2.2), 0.27, "#ffffff", parent=root)
    else:
        box("post", (0.14, 0.14, 2.2), (0, 0.05, 1.1), "#555555", 0.02, root)
        box("board", (1.9, 0.1, 1.2), (0, 0, 2.5), "#d62828", 0.03, root)
        box("boardin", (1.7, 0.1, 1.0), (0, -0.03, 2.5), "#ffffff", 0.02, root)
        text(body, (0, -0.1, 2.5), 0.32, "#d62828", parent=root)
    return root


def party(ox, oy, cake=0.6):
    box("lawn", (16, 9, 0.02), (ox, oy + 1, 0.01), ground_mat("#69c24f", 0.8, 0.12), 0)
    box("cloth", (3.4, 1.4, 0.06), (ox, oy, 0.82), tex_mat("dots", "#ff9ecf", 3), 0.01)
    box("table", (3.2, 1.3, 0.8), (ox, oy, 0.4), "#8b5a2b", 0.02)
    cx = ox + cake
    prim("cyl", "cake", (cx, oy, 1.02), "#ffffff", radius=0.38, depth=0.34, vertices=32)
    prim("cyl", "cake2", (cx, oy, 1.30), "#f4a6c8", radius=0.26, depth=0.24, vertices=32)
    for k in range(3):
        prim("cyl", "candle", (cx - 0.12 + k * 0.12, oy, 1.5), "#7ec8e3", radius=0.025, depth=0.18, vertices=8)
        prim("sphere", "flame", (cx - 0.12 + k * 0.12, oy, 1.62), mat("#ffb000", 0.5, 4.0), radius=0.035)
    for k in range(4):
        prim("cyl", "cup", (ox - 1.3 + k * 0.5, oy - 0.35, 0.92), RNG.choice(["#e63946", "#4361ee", "#2a9d8f"]), radius=0.06, depth=0.16, vertices=12)
    box("giftA", (0.5, 0.5, 0.4), (ox - 2.2, oy + 0.2, 0.2), "#4361ee", 0.02)
    box("giftB", (0.4, 0.4, 0.5), (ox - 2.6, oy - 0.3, 0.25), "#ffd60a", 0.02)
    for k, c in enumerate(["#e63946", "#4361ee", "#ffd60a", "#2a9d8f", "#9b5de5"]):
        bx = ox - 2.2 + k * 1.1; bz = 2.9 + (k % 2) * 0.4
        prim("sphere", "balloon", (bx, oy + 1.3, bz), mat(c, 0.25), radius=0.32, scale=(1, 1, 1.18))
        box("string", (0.015, 0.015, bz - 0.9), (bx, oy + 1.3, (bz + 0.9) / 2 - 0.2), "#eeeeee", 0)
    box("bannerbg", (3.8, 0.06, 0.6), (ox, oy + 1.6, 3.9), "#fff3b0", 0.02)
    text("HAPPY BIRTHDAY", (ox, oy + 1.55, 3.9), 0.36, "#e63946")
    fence(ox - 7, ox + 7, oy + 3.2)
    house(ox - 3, oy + 9, 3, garage=True); house(ox + 4, oy + 9, 5, porch=True)
    tree(ox + 5.5, oy + 1.5, 1.0); tree(ox - 6, oy + 1.5, 0.9)


def stage(ox, oy):
    """Comedy club: back wall, curtains, stage, mic, spotlight, rows of empty chairs."""
    box("floor", (14, 14, 0.1), (ox, oy, 0.05), ground_mat("#5a3b2a", 4, 0.15), 0)
    box("backwall", (14, 0.4, 7), (ox, oy + 5.5, 3.5), tex_mat("bricks", "#7a2e2e", 1.2, 0.1), 0)
    for sx in (-1, 1):
        box("sidewall", (0.4, 14, 7), (ox + sx * 7, oy, 3.5), tex_mat("bricks", "#6b2828", 1.2, 0.1), 0)
    box("stage", (7, 3.6, 0.8), (ox, oy + 3.4, 0.4), ground_mat("#3a2418", 3, 0.12), 0.03)
    for sx in (-1, 1):
        for k in range(5):
            box("curtain", (0.35, 0.3, 5.5), (ox + sx * (3.0 + k * 0.32), oy + 5.0, 3.55), mat("#a4161a", 0.6), 0.12)
    box("valance", (7.5, 0.4, 0.8), (ox, oy + 5.0, 6.2), mat("#a4161a", 0.6), 0.1)
    box("micstand", (0.05, 0.05, 1.5), (ox + 0.6, oy + 2.6, 1.55), "#222222", 0.0)
    prim("sphere", "mic", (ox + 0.6, oy + 2.6, 2.35), "#333333", radius=0.07)
    box("sign_bg", (3.4, 0.08, 0.7), (ox, oy + 5.25, 5.2), mat("#111111", 0.5), 0.02)
    text("COMEDY NIGHT", (ox, oy + 5.18, 5.2), 0.4, "#ffd60a", emit=2.0)
    for r in range(3):
        for c in range(6):
            cx = ox - 3.75 + c * 1.5; cy = oy - 0.5 - r * 1.6
            box("seat", (0.9, 0.8, 0.12), (cx, cy, 0.55), "#2b2d42", 0.03)
            box("back", (0.9, 0.12, 0.8), (cx, cy - 0.4, 0.95), "#2b2d42", 0.03)
            for lx in (-0.35, 0.35):
                box("leg", (0.06, 0.06, 0.5), (cx + lx, cy, 0.25), "#111111", 0)
    L = bpy.data.lights.new("spot", "SPOT"); L.energy = 900; L.spot_size = math.radians(30); L.color = hexrgb("#fff1c8")[:3]
    so = link(bpy.data.objects.new("spot", L)); so.location = (ox, oy - 3, 6.5)
    so.rotation_euler = (math.radians(55), 0, 0)


def factory(ox, oy):
    street(ox, 40, houses=False, oy=oy - 9)
    box("factory", (16, 9, 8), (ox, oy + 4, 4), tex_mat("bricks", "#6d6d72", 0.8, 0.12), 0.04)
    box("roofline", (16.4, 9.4, 0.4), (ox, oy + 4, 8.1), "#3d3d42", 0.03)
    for cx in (-5, 3.5):
        prim("cyl", "chimney", (ox + cx, oy + 6, 10), tex_mat("bricks", "#5a5a60", 1, 0.1), radius=0.8, depth=5, vertices=20)
        for k in range(5):
            prim("ico", "smoke", (ox + cx + k * 0.6, oy + 6.3 + k * 0.3, 12.8 + k * 1.1), mat("#8d8d95", 1.0), subdivisions=2,
                 radius=0.9 + k * 0.35)
    box("signbg", (9, 0.15, 1.5), (ox, oy - 0.6, 6.4), "#222222", 0.04)
    text("FROWN FACTORY", (ox, oy - 0.72, 6.4), 0.85, "#d62828", emit=1.5)
    box("gate", (3.5, 0.15, 3.2), (ox, oy - 0.55, 1.6), "#2a2a2a", 0.02)
    for k in range(10):
        box("bar", (0.08, 0.1, 3.0), (ox - 1.6 + k * 0.36, oy - 0.7, 1.5), "#555555", 0)
    for k in range(13):
        if abs(k - 6) > 2:
            box("spike", (0.1, 0.1, 2.4), (ox - 9 + k * 1.5, oy - 1.3, 1.2), "#333333", 0.01)
    box("fencewire", (19, 0.05, 0.08), (ox, oy - 1.3, 2.2), "#333333", 0)
    for wx in (-6, -3, 3, 6):
        for wz in (2.2, 5.0):
            box("fwin", (1.4, 0.1, 1.1), (ox + wx, oy - 0.53, wz), mat("#2a2f3a", 0.2), 0.02)


def library(ox, oy):
    box("floor", (12, 12, 0.1), (ox, oy, 0.05), ground_mat("#8a5a36", 5, 0.15), 0)
    box("rug", (4, 3, 0.02), (ox, oy + 0.5, 0.11), tex_mat("plaid", "#ffffff", 1.2, 0.05), 0)
    box("backwall", (12, 0.3, 6), (ox, oy + 5, 3), tex_mat("plain", "#e8dcc4", 1, 0.05), 0)
    for sx in (-1, 1):
        box("sidewall", (0.3, 12, 6), (ox + sx * 6, oy, 3), tex_mat("plain", "#e1d3b8", 1, 0.05), 0)
    for k in range(4):
        bx = ox - 4.5 + k * 3
        box("shelf", (2.6, 0.6, 3.6), (bx, oy + 4.6, 1.8), "#5b3a1e", 0.02)
        box("books", (2.4, 0.1, 3.4), (bx, oy + 4.28, 1.8), tex_mat("books", "#ffffff", 0.42, 0.0, 0.7), 0)
    box("table", (2.6, 1.4, 0.1), (ox, oy + 0.5, 0.85), "#6b4226", 0.02)
    for lx in (-1.1, 1.1):
        for ly in (-0.55, 0.55):
            box("tleg", (0.1, 0.1, 0.8), (ox + lx, oy + 0.5 + ly, 0.4), "#5b3a1e", 0)
    box("lampbase", (0.2, 0.2, 0.5), (ox + 0.9, oy + 0.8, 1.15), "#2d6a4f", 0.02)
    box("lampshade", (0.45, 0.45, 0.3), (ox + 0.9, oy + 0.8, 1.5), mat("#ffe599", 0.4, 1.2), 0.04)
    L = bpy.data.lights.new("desklamp", "POINT"); L.energy = 60; L.color = hexrgb("#ffd59a")[:3]
    link(bpy.data.objects.new("desklamp", L)).location = (ox + 0.9, oy + 0.6, 1.6)
    for k in range(6):
        box("stack", (0.4, 0.3, 0.08), (ox - 1.0, oy + 0.7, 0.95 + k * 0.08), RNG.choice(["#a4161a", "#1d3557", "#2a9d8f"]), 0.01,
            rot=(0, 0, RNG.uniform(-12, 12)))


def book(ox, oy, z, pages, show=None):
    """Big open law book. pages: [{"left": "...", "right": "...", "show": {...}}]"""
    root = empty("book", (ox, oy, z))
    box("cover", (1.5, 1.0, 0.04), (0, 0, 0), "#7a1f1f", 0.01, root)
    for sx in (-1, 1):
        box("page", (0.7, 0.92, 0.05), (sx * 0.37, 0, 0.04), "#fbf3df", 0.005, root, rot=(0, -sx * 4, 0))
    for p in pages:
        grp = empty("pagetext", (0, 0, 0), 0, root)
        if p.get("left"):
            text(p["left"], (-0.37, 0.0, 0.075), 0.062, "#2b2b2b", rot=(0, 0, 0), extrude=0.0, parent=grp)
        if p.get("right"):
            text(p["right"], (0.37, 0.0, 0.075), 0.062, "#2b2b2b", rot=(0, 0, 0), extrude=0.0, parent=grp)
        if p.get("show"):
            show_keys(grp, p["show"])
    return root


def townhall(ox, oy):
    street(ox, 36, houses=False, oy=oy - 10)
    box("hall", (14, 8, 7), (ox, oy + 4, 3.5), tex_mat("bricks", "#efe6d2", 1.0, 0.05), 0.04)
    box("pediment", (15, 8.6, 0.5), (ox, oy + 4, 7.2), "#ffffff", 0.04)
    me = bpy.data.meshes.new("tri"); bm = bmesh.new()
    vs = [bm.verts.new(v) for v in [(-7.5, 0, 0), (7.5, 0, 0), (0, 0, 2.2), (-7.5, 0.6, 0), (7.5, 0.6, 0), (0, 0.6, 2.2)]]
    for f in [(0, 1, 2), (3, 5, 4), (0, 3, 4, 1), (1, 4, 5, 2), (2, 5, 3, 0)]:
        bm.faces.new([vs[k] for k in f])
    bm.to_mesh(me); bm.free()
    tri = link(bpy.data.objects.new("tri", me)); tri.location = (ox, oy - 0.4, 7.45); tri.data.materials.append(mat("#ffffff"))
    for k in range(6):
        prim("cyl", "column", (ox - 5.5 + k * 2.2, oy - 1.0, 3.5), mat("#fafafa", 0.5), radius=0.35, depth=6.8, vertices=24)
    for k in range(3):
        box("steps", (12 - k * 0.5, 1.2 - k * 0.3, 0.25), (ox, oy - 1.4 - (2 - k) * 0.4, 0.125 + k * 0.25), "#d9d9d9", 0.01)
    box("door", (2.2, 0.15, 3.4), (ox, oy - 0.02, 1.7), "#5b3a1e", 0.03)
    text("TOWN HALL", (ox, oy - 0.48, 6.4), 0.9, "#1d3557")
    box("flagpole", (0.1, 0.1, 6), (ox + 8.5, oy - 2, 3), "#bbbbbb", 0)
    box("flag", (1.6, 0.04, 1.0), (ox + 9.35, oy - 2, 5.4), tex_mat("stripes", "#e63946", 2.5, 0.02), 0.01)
    bush(ox - 6, oy - 1.6); bush(ox + 6, oy - 1.6); tree(ox - 9, oy + 1, 1.1); tree(ox + 10.5, oy + 2, 1.0)


JAR_FACES = ["smile", "grin", "smile_fr", "grin_fr"]


def jar(loc, parent=None, face="smile", scale=1.0):
    r = empty("jar", loc, 0, parent); r.scale = (scale,) * 3
    prim("cyl", "glass", (0, 0, 0.25), mat("#cfe8ff", 0.05, 0.0, 0.35), r, radius=0.2, depth=0.5, vertices=24)
    prim("cyl", "lid", (0, 0, 0.53), "#c9a227", r, radius=0.21, depth=0.07, vertices=24)
    plane_decal("jarsmile", FACE_DIR / f"{face}.png", 0.34, (0, 0, 0.25), r, rot=(90, 0, 0))
    return r


def jarroom(ox, oy):
    box("floor", (10, 10, 0.1), (ox, oy, 0.05), ground_mat("#4a3b30", 4, 0.15), 0)
    box("backwall", (10, 0.3, 5.5), (ox, oy + 4, 2.75), tex_mat("bricks", "#5a4636", 1.2, 0.1), 0)
    for sx in (-1, 1):
        box("sidewall", (0.3, 10, 5.5), (ox + sx * 5, oy, 2.75), tex_mat("bricks", "#544233", 1.2, 0.1), 0)
    for row in range(4):
        z = 0.6 + row * 1.0
        box("shelfboard", (8.6, 0.7, 0.08), (ox, oy + 3.5, z), "#6b4a2b", 0.01)
        for k in range(14):
            jar((ox - 4.0 + k * 0.62, oy + 3.45, z + 0.04), face=RNG.choice(JAR_FACES), scale=0.9)
    box("desk", (2.4, 1.2, 0.9), (ox + 1.2, oy + 0.6, 0.45), "#5b3a1e", 0.03)
    for k in range(3):
        jar((ox + 0.6 + k * 0.5, oy + 0.5, 0.9), face=JAR_FACES[k])
    L = bpy.data.lights.new("bulb", "POINT"); L.energy = 700; L.color = hexrgb("#ffb860")[:3]
    link(bpy.data.objects.new("bulb", L)).location = (ox, oy + 1.0, 4.5)
    prim("sphere", "bulbmesh", (ox, oy + 1.0, 4.6), mat("#ffd68a", 0.3, 6.0), radius=0.12)
    box("cord", (0.02, 0.02, 0.9), (ox, oy + 1.0, 5.1), "#111111", 0)


def mayorhouse(ox, oy):
    street(ox, 30, houses=False, oy=oy - 11)
    house(ox, oy, 6, w=9, d=6, h=6.0, fancy=True)
    box("path", (1.6, 5, 0.04), (ox, oy - 6.5, 0.03), ground_mat("#c9b79c", 1.5, 0.08), 0)
    for sx in (-1, 1):
        for k in range(4):
            bush(ox + sx * (2.2 + k * 1.6), oy - 4.6, 0.8)
        tree(ox + sx * 7.5, oy - 3, 1.2)
    fence(ox - 9, ox - 1.2, oy - 8.5, "#2b2b2b"); fence(ox + 1.2, ox + 9, oy - 8.5, "#2b2b2b")


def forest(ox, oy):
    box("dirt", (20, 14, 0.03), (ox, oy, 0.02), ground_mat("#3d2f24", 2, 0.2), 0)
    for k in range(22):
        tree(ox + RNG.uniform(-9, 9), oy + RNG.uniform(1.5, 7), RNG.uniform(1.0, 1.5), dark=True)
    for k in range(8):
        prim("ico", "rock", (ox + RNG.uniform(-8, 8), oy + RNG.uniform(-2, 2), 0.2), ground_mat("#6b6b70", 3, 0.2), subdivisions=1,
             radius=RNG.uniform(0.3, 0.7), scale=(1.3, 1, 0.6))


# ------------------------------------------------------------------ characters
U = 0.4
R_HEAD, H_HEAD = 0.62 * U, 1.2 * U
LOOKS = {}


def head_mesh(name):
    """Rounded cylinder head (Roblox-style) with a UV map that spreads the face over the front."""
    me = bpy.data.meshes.new(name); bm = bmesh.new()
    bmesh.ops.create_cone(bm, cap_ends=True, cap_tris=False, segments=32, radius1=R_HEAD, radius2=R_HEAD, depth=H_HEAD)
    uv = bm.loops.layers.uv.new()
    span = math.radians(118)
    for f in bm.faces:
        for lp in f.loops:
            co = lp.vert.co
            ang = math.atan2(co.x, -co.y)
            lp[uv].uv = (0.5 + ang / span, (co.z + H_HEAD / 2) / H_HEAD * 0.98 + 0.01)
    bm.to_mesh(me); bm.free()
    for p in me.polygons:
        p.use_smooth = True
    return me


def head_material(cid, skin, faces):
    """Skin + every face this character uses, layered. A Value node per face (keyed 0/1) picks the visible one."""
    m = bpy.data.materials.new(f"head_{cid}"); _use_nodes(m); nt = m.node_tree
    b = nt.nodes["Principled BSDF"]; b.inputs["Roughness"].default_value = 0.55
    col = hexrgb(skin); out = None
    uvn = nt.nodes.new("ShaderNodeUVMap")
    vis = {}
    for f in faces:
        t = nt.nodes.new("ShaderNodeTexImage"); p = FACE_DIR / f"{f}.png"
        if not p.exists():
            warnings.append(f"face '{f}' missing"); p = FACE_DIR / "flat.png"
        t.image = img(p); t.extension = "CLIP"
        nt.links.new(uvn.outputs["UV"], t.inputs["Vector"])
        v = nt.nodes.new("ShaderNodeValue"); v.label = f; v.outputs[0].default_value = 0.0
        mul = nt.nodes.new("ShaderNodeMath"); mul.operation = "MULTIPLY"
        nt.links.new(t.outputs["Alpha"], mul.inputs[0]); nt.links.new(v.outputs[0], mul.inputs[1])
        mx = nt.nodes.new("ShaderNodeMix"); mx.data_type = "RGBA"
        nt.links.new(mul.outputs[0], sock(mx, "Factor_Float"))
        if out is None:
            sock(mx, "A_Color").default_value = col
        else:
            nt.links.new(out, sock(mx, "A_Color"))
        nt.links.new(t.outputs["Color"], sock(mx, "B_Color"))
        out = sock(mx, "Result_Color"); vis[f] = v
    if out is None:
        b.inputs["Base Color"].default_value = col
    else:
        nt.links.new(out, b.inputs["Base Color"])
    return m, vis


def hair_cap(parent, color, front=0.12, back=-0.21, top_scale=1.0):
    """Hair shell hugging the head: front edge at forehead height `front`, back edge at `back` (head-local z)."""
    me = bpy.data.meshes.new("haircap"); bm = bmesh.new()
    bmesh.ops.create_uvsphere(bm, u_segments=28, v_segments=16, radius=R_HEAD * 1.1)
    for v in bm.verts:
        v.co.z *= 1.15 * top_scale; v.co.z += 0.02
    kill = []
    for v in bm.verts:
        f = -v.co.y / (R_HEAD * 1.1)                      # 1 = front, -1 = back
        thr = front * (f + 1) / 2 + back * (1 - f) / 2
        if v.co.z < thr:
            kill.append(v)
    bmesh.ops.delete(bm, geom=kill, context="VERTS")
    bm.to_mesh(me); bm.free()
    ob = link(bpy.data.objects.new("haircap", me)); ob.parent = parent
    ob.data.materials.append(color)
    sd = ob.modifiers.new("solid", "SOLIDIFY"); sd.thickness = 0.02
    for p in ob.data.polygons:
        p.use_smooth = True
    return ob


def spike(parent, m, at, direction, length=0.16, radius=0.06, verts=5):
    d = Vector(direction).normalized()
    c = prim("cone", "spike", Vector(at) + d * length / 2, m, parent, radius1=radius, radius2=0.0, depth=length, vertices=verts)
    c.rotation_mode = "QUATERNION"; c.rotation_quaternion = Vector((0, 0, 1)).rotation_difference(d)
    return c


def build_hair(head, style, color):
    if not style or style == "none":
        return
    hm = tex_mat("plain", color, 6, 0.22, 0.6)
    top = H_HEAD / 2
    if style == "bald":
        me_band = hair_cap(head, hm, front=-0.02, back=-0.2)
        bm = bmesh.new(); bm.from_mesh(me_band.data)
        bmesh.ops.delete(bm, geom=[v for v in bm.verts if v.co.z > 0.02 or v.co.y < 0], context="VERTS")
        bm.to_mesh(me_band.data); bm.free()
        return
    hair_cap(head, hm, front=0.12 if style not in ("buzz",) else 0.15, back=-0.22 if style != "long" else -0.3)
    r = random.Random(hash(style) % 97 + int(color[1:3], 16))
    if style in ("messy", "spiky"):
        spiky = style == "spiky"
        n = 6 if not spiky else 9
        for k in range(n):
            a = -math.pi * 0.85 + k * (1.7 * math.pi / max(1, n - 1)) + r.uniform(-0.2, 0.2)
            el = r.uniform(0.75, 1.3)
            p = Vector((math.sin(a) * R_HEAD * 0.95 * math.cos(el), -math.cos(a) * R_HEAD * 0.95 * math.cos(el), top * 0.75 + math.sin(el) * 0.1))
            dirv = (p.x * (0.8 if spiky else 0.5), p.y * (0.8 if spiky else 0.5) + 0.12, 0.55 if spiky else 0.32)
            spike(head, hm, p, dirv, length=r.uniform(0.14, 0.2) * (1.35 if spiky else 1.0), radius=r.uniform(0.07, 0.095), verts=6)
        box("fringe", (0.36, 0.08, 0.07), (0.02, -R_HEAD * 0.98, top * 0.82), hm, 0.03, head, rot=(25, 0, 8))   # swept fringe
    if style in ("bangs", "pigtails", "ponytail", "long"):
        for k in range(5):                                  # bang panels (chunky strips hanging over the forehead)
            a = math.radians(-48 + k * 24)
            x, y = math.sin(a) * R_HEAD * 1.1, -math.cos(a) * R_HEAD * 1.1
            box("bang", (0.105, 0.045, 0.14), (x, y, top * 0.76), hm, 0.012, head, rot=(r.uniform(-6, 6), 0, math.degrees(a)), taper=0.75)
        for sx in (-1, 1):                                  # side locks
            box("lock", (0.06, 0.12, 0.3), (sx * R_HEAD * 1.05, -0.03, 0.0), hm, 0.025, head)
    if style == "pigtails":
        for sx in (-1, 1):
            prim("sphere", "tail", (sx * 0.34, 0.06, 0.05), hm, head, radius=0.1, scale=(0.9, 0.9, 1.5))
            prim("sphere", "bow", (sx * 0.29, 0.02, 0.2), "#ff4fa0", head, radius=0.05, scale=(1.6, 0.8, 1))
    if style == "ponytail":
        spike(head, hm, (0, R_HEAD * 0.9, 0.12), (0, 0.6, -0.8), length=0.38, radius=0.11, verts=8)
        prim("sphere", "tie", (0, R_HEAD * 1.02, 0.12), "#e63946", head, radius=0.05)
    if style == "long":
        box("back", (0.5, 0.12, 0.55), (0, R_HEAD * 0.95, -0.15), hm, 0.05, head)
    if style == "bun":
        prim("sphere", "bun", (0, 0.1, top + 0.08), hm, head, radius=0.13)


def build_hat(head, hat, color=None):
    top = H_HEAD / 2
    if hat == "police":
        prim("cyl", "cap", (0, 0, top + 0.06), "#1d2d6b", head, radius=R_HEAD * 1.08, depth=0.14, vertices=28)
        prim("cyl", "captop", (0, 0.02, top + 0.15), "#1d2d6b", head, radius=R_HEAD * 1.18, depth=0.06, vertices=28, scale=(1, 1.05, 1))
        box("brim", (0.4, 0.2, 0.03), (0, -R_HEAD - 0.06, top - 0.01), "#0f1636", 0.01, head, rot=(-12, 0, 0))
        box("capbadge", (0.08, 0.02, 0.08), (0, -R_HEAD * 1.1, top + 0.08), mat("#f1c232", 0.3), 0.01, head)
    elif hat == "tophat":
        prim("cyl", "brim", (0, 0, top + 0.02), "#111111", head, radius=R_HEAD * 1.45, depth=0.03, vertices=28)
        prim("cyl", "crown", (0, 0, top + 0.22), "#111111", head, radius=R_HEAD * 0.95, depth=0.4, vertices=28)
        prim("cyl", "band", (0, 0, top + 0.08), "#a4161a", head, radius=R_HEAD * 0.97, depth=0.06, vertices=28)
    elif hat == "partyhat":
        prim("cone", "partyhat", (0, 0, top + 0.2), color or "#ff5d8f", head, radius1=0.16, depth=0.38, vertices=24)
        prim("sphere", "pom", (0, 0, top + 0.41), "#ffffff", head, radius=0.05)
    elif hat == "cap":
        prim("cyl", "capd", (0, 0, top + 0.03), color or "#d97706", head, radius=R_HEAD * 1.08, depth=0.16, vertices=28)
        box("capbrim", (0.42, 0.26, 0.03), (0, -R_HEAD - 0.1, top - 0.02), color or "#d97706", 0.01, head, rot=(-8, 0, 0))
    elif hat == "beanie":
        prim("sphere", "beanie", (0, 0, top - 0.05), color or "#111827", head, radius=R_HEAD * 1.1, scale=(1, 1, 0.8))
        prim("sphere", "pompom", (0, 0, top + 0.25), "#ffffff", head, radius=0.07)
    elif hat == "hood":
        prim("sphere", "hood", (0, 0.03, top - 0.12), color or "#475569", head, radius=R_HEAD * 1.28, scale=(1, 1.05, 1.0))
    elif hat == "helmet":
        prim("sphere", "helmet", (0, 0, top - 0.04), color or "#facc15", head, radius=R_HEAD * 1.14, scale=(1, 1, 0.85))
        box("helmetbrim", (0.62, 0.34, 0.03), (0, -0.04, top - 0.12), color or "#facc15", 0.01, head)
    elif hat == "crown":
        prim("cyl", "crownband", (0, 0, top + 0.06), "#f1c232", head, radius=R_HEAD * 0.82, depth=0.14, vertices=20)
        for k in range(5):
            a_ = k / 5 * 6.283
            prim("cone", "crownspike", (math.cos(a_) * R_HEAD * 0.72, math.sin(a_) * R_HEAD * 0.72, top + 0.2), "#f1c232", head, radius1=0.06, radius2=0.01, depth=0.2, vertices=6)
    elif hat == "wizard":
        prim("cyl", "wizbrim", (0, 0, top + 0.02), color or "#5b21b6", head, radius=R_HEAD * 1.5, depth=0.03, vertices=28)
        prim("cone", "wizcone", (0, 0, top + 0.5), color or "#5b21b6", head, radius1=R_HEAD * 0.95, radius2=0.02, depth=0.95, vertices=24)
    elif hat == "chef":
        prim("cyl", "chefband", (0, 0, top + 0.05), "#ffffff", head, radius=R_HEAD * 1.0, depth=0.12, vertices=24)
        prim("sphere", "chefpuff", (0, 0, top + 0.3), "#ffffff", head, radius=R_HEAD * 0.95, scale=(1, 1, 0.9))
    elif hat == "witch":
        prim("cyl", "witbrim", (0, 0, top + 0.02), "#14101a", head, radius=R_HEAD * 1.6, depth=0.03, vertices=28)
        prim("cone", "witcone", (0, 0, top + 0.5), "#14101a", head, radius1=R_HEAD * 0.9, radius2=0.03, depth=0.95, vertices=24)
        prim("cyl", "witband", (0, 0, top + 0.1), "#7c3aed", head, radius=R_HEAD * 0.92, depth=0.07, vertices=24)
    elif hat == "headband":
        prim("cyl", "hband", (0, 0, top - 0.1), color or "#ef4444", head, radius=R_HEAD * 1.06, depth=0.1, vertices=24)


def build_face_extras(head, lk):
    """glasses / beard / mask drawn on the head."""
    if lk.get("glasses"):
        for sx in (-1, 1):
            prim("torus", "lens", (sx * 0.14, -R_HEAD - 0.01, 0.03), "#1b1b1b", head, rot=(90, 0, 0), major_radius=0.1, minor_radius=0.015)
        box("bridge", (0.1, 0.02, 0.02), (0, -R_HEAD - 0.01, 0.04), "#1b1b1b", 0, head)
    if lk.get("beard"):
        box("beard", (0.46, 0.14, 0.26), (0, -R_HEAD * 0.82, -0.2), lk.get("hairColor", "#8a8a8a"), 0.05, head)
    if lk.get("mask"):
        box("mask", (0.52, 0.06, 0.15), (0, -R_HEAD - 0.012, 0.06), "#111111", 0.02, head)


def look_of(spec):
    lk = dict(LOOKS.get(spec.get("like"), {}))
    lk.update(spec.get("look", {}))
    return lk


class Char:
    def __init__(self, spec):
        self.spec = spec
        if spec.get("kind") == "dog":
            self.build_dog(); return
        lk = look_of(spec); self.look = lk
        s = spec.get("scale", lk.get("scale", 1.0)); self.z = spec.get("z", 0.0)
        self.root = empty(spec["id"], (*spec["at"], self.z), spec.get("rot", 0)); self.root.scale = (s, s, s)
        skin = lk.get("skin", "#f2c48d")
        top = lk.get("top", {}); bot = lk.get("bottom", {})
        topm = tex_mat(top.get("pattern", "plain"), top.get("color", "#3d7be0"), top.get("scale", 3.0), 0.18)
        botm = mat(skin, 0.55) if bot.get("skin") else tex_mat(bot.get("pattern", "denim" if not bot.get("color") else "plain"), bot.get("color", "#3f5f9f"), 3.0, 0.15)
        shoes = lk.get("shoes", "#f1f1f1")
        self.torso = box("torso", (2 * U, U, 2 * U), (0, 0, 3 * U), topm, 0.035, self.root)
        self.legs = []
        for k, side in enumerate((-1, 1)):
            lg = box(f"leg{k}", (U * 0.98, U, 2 * U), (side * U / 2, 0, 2 * U), botm, 0.03, self.root, origin_top=True)
            box("shoe", (U * 1.02, U * 1.15, 0.32 * U), (0, -0.04 * U, -1.85 * U), tex_mat("plain", shoes, 4, 0.1, 0.5), 0.03, lg)
            self.legs.append(lg)
        if lk.get("dress"):
            sk = box("skirt", (2.05 * U, 1.05 * U, 0.9 * U), (0, 0, 1.75 * U), topm, 0.03, self.root, taper=1.25)
            box("lace", (2.6 * U, 1.35 * U, 0.12 * U), (0, 0, 1.32 * U), mat("#ffffff", 0.6), 0.02, self.root)
        self.arms = []
        sleeves = top.get("sleeves", "short")
        for k, side in enumerate((-1, 1)):
            arm = box(f"arm{k}", (U * 0.98, U, 2 * U), (side * 1.5 * U, 0, 4 * U), topm if sleeves == "long" else mat(skin, 0.55), 0.03,
                      self.root, origin_top=True)
            if sleeves == "long":
                box("hand", (U * 1.0, U * 1.02, 0.45 * U), (0, 0, -1.8 * U), mat(skin, 0.55), 0.03, arm)
            else:
                box("sleeve", (U * 1.04, U * 1.06, 0.85 * U), (0, 0, -0.42 * U), topm, 0.03, arm)
            self.arms.append(arm)
        box("collar", (0.7 * U, 0.15 * U, 0.12 * U), (0, -0.48 * U, 3.95 * U), topm, 0.02, self.root)
        for ex in lk.get("extras", []):
            self.extra(ex, skin)
        self.neck = empty("neck", (0, 0, 4 * U), 0, self.root)
        faces = list(dict.fromkeys([spec.get("face", "flat")] + [k["face"] for k in spec.get("faces", [])] + (["talk"] if spec.get("speak") else [])))
        fr = "_fr" if lk.get("freckles") else ""
        faces = [f if f.startswith("mayor") or f.endswith("_fr") else f + fr for f in faces]
        self.face_names = faces
        hm, self.vis = head_material(spec["id"], skin, faces)
        self.head = link(bpy.data.objects.new("head", head_mesh("head")))
        self.head.parent = self.neck; self.head.location = (0, 0, 0.62 * U + 0.02)
        self.head.data.materials.append(hm)
        bv = self.head.modifiers.new("bevel", "BEVEL"); bv.width = 0.05; bv.segments = 5; bv.limit_method = "ANGLE"
        build_hair(self.head, lk.get("hair", "messy"), lk.get("hairColor", "#3a2416"))
        if lk.get("hat"):
            build_hat(self.head, lk["hat"], lk.get("hatColor"))
        build_face_extras(self.head, lk)
        if spec.get("cape") or lk.get("cape"):
            box("cape", (2.0 * U, 0.12 * U, 3.2 * U), (0, 0.62 * U, 3.0 * U), spec.get("cape") or lk.get("cape"), 0.03, self.root, taper=1.15)
        if lk.get("ghost"):
            gm = mat(lk["ghost"], 0.2, 0.9, 0.55)
            for ob in self.root.children_recursive:
                if ob.type == "MESH" and ob is not self.head and ob.parent is not self.head:
                    ob.data.materials.clear(); ob.data.materials.append(gm)
        self.props(spec.get("hold"))
        if spec.get("show"):
            show_keys(self.root, spec["show"])

    def extra(self, ex, skin):
        U4 = U
        if ex == "tie":
            box("tie", (0.22 * U4, 0.05, 1.3 * U4), (0, -0.52 * U4, 3.3 * U4), tex_mat("stripes", "#c1121f", 6, 0.05), 0.01, self.root, taper=1.3)
        elif ex == "suspenders":
            for sx in (-0.45, 0.45):
                box("strap", (0.16 * U4, 1.04 * U4, 2.0 * U4), (sx * U4, 0, 3 * U4), "#3b2a20", 0.005, self.root)
        elif ex == "badge":
            box("badge", (0.3 * U4, 0.05, 0.36 * U4), (-0.5 * U4, -0.52 * U4, 3.45 * U4), mat("#f1c232", 0.3), 0.01, self.root)
            box("belt", (2.04 * U4, 1.04 * U4, 0.25 * U4), (0, 0, 2.15 * U4), "#111111", 0.02, self.root)
        elif ex == "pocket":
            box("pocket", (0.45 * U4, 0.04, 0.45 * U4), (0.45 * U4, -0.51 * U4, 3.4 * U4), self.torso.data.materials[0], 0.01, self.root)
        elif ex == "lapels":
            for sx in (-1, 1):
                box("lapel", (0.35 * U4, 0.04, 1.4 * U4), (sx * 0.3 * U4, -0.52 * U4, 3.35 * U4), "#111111", 0.01, self.root,
                    rot=(0, sx * 12, 0))
            box("shirtv", (0.4 * U4, 0.03, 1.2 * U4), (0, -0.5 * U4, 3.4 * U4), "#ffffff", 0.01, self.root, taper=0.2)
        elif ex == "apron":
            box("apron", (1.6 * U4, 0.04, 1.8 * U4), (0, -0.52 * U4, 2.6 * U4), tex_mat("plain", "#f5f5f5", 3, 0.2), 0.01, self.root)
        elif ex == "glasses":
            pass

    def props(self, hold):
        if not hold:
            return
        arm = self.arms[1]; end = -2 * U
        if hold == "magnifier":
            ring = prim("torus", "lensring", (0, 0, end - 0.39), "#333333", arm, major_radius=0.22, minor_radius=0.03)
            prim("cyl", "glass", (0, 0, end - 0.39), mat("#d8f0ff", 0.05, 0, 0.4), arm, radius=0.2, depth=0.01, vertices=32)
            box("handle", (0.07, 0.07, 0.2), (0, 0, end - 0.08), "#5b3a1e", 0.01, arm)
        elif hold == "jar":
            jar((0, -0.05, end - 0.3), arm, face="smile", scale=0.8).rotation_euler.x = math.radians(90)
        elif hold == "emptyjar":
            r = empty("jar", (0, -0.05, end - 0.3), 0, arm); r.scale = (0.8,) * 3; r.rotation_euler.x = math.radians(90)
            prim("cyl", "glass", (0, 0, 0.25), mat("#cfe8ff", 0.05, 0.0, 0.35), r, radius=0.2, depth=0.5, vertices=24)
            prim("cyl", "lid", (0, 0, 0.53), "#c9a227", r, radius=0.21, depth=0.07, vertices=24)
        elif hold == "shovel":
            box("shaft", (0.06, 0.06, 1.3), (0, 0, end + 0.1), "#7a4b2a", 0.01, arm)
            box("blade", (0.3, 0.04, 0.35), (0, 0, end - 0.6), "#9a9a9a", 0.01, arm)
        elif hold == "paper":
            box("paper", (0.4, 0.02, 0.55), (0, -0.1, end - 0.1), "#fbf3df", 0.0, arm, rot=(90, 0, 0))
        elif hold == "book":
            box("hbook", (0.45, 0.12, 0.6), (0, -0.08, end - 0.05), "#7a1f1f", 0.02, arm)

    def build_dog(self):
        sp = self.spec; s = sp.get("scale", 1.0)
        col = sp.get("look", {}).get("color", "#c68642"); dm = tex_mat("plain", col, 5, 0.15)
        self.root = empty(sp["id"], (*sp["at"], sp.get("z", 0.0)), sp.get("rot", 0)); self.root.scale = (s, s, s)
        box("body", (0.45, 0.9, 0.42), (0, 0, 0.55), dm, 0.08, self.root)
        self.head = box("dhead", (0.42, 0.42, 0.4), (0, -0.55, 0.85), dm, 0.08, self.root)
        box("snout", (0.24, 0.22, 0.18), (0, -0.28, -0.08), dm, 0.04, self.head)
        box("nose", (0.08, 0.05, 0.06), (0, -0.4, -0.02), "#111111", 0.02, self.head)
        for sx in (-1, 1):
            box("eye", (0.06, 0.03, 0.07), (sx * 0.1, -0.21, 0.06), "#111111", 0.015, self.head)
            box("ear", (0.12, 0.08, 0.22), (sx * 0.2, 0.0, 0.14), sp.get("look", {}).get("ear", "#7a4b2a"), 0.03, self.head, rot=(0, sx * 25, 0))
        for lx in (-0.14, 0.14):
            for ly in (-0.3, 0.3):
                box("dleg", (0.13, 0.13, 0.38), (lx, ly, 0.19), dm, 0.03, self.root)
        box("collar", (0.47, 0.47, 0.06), (0, -0.48, 0.66), "#e63946", 0.02, self.root)
        self.tail = empty("tailpivot", (0, 0.45, 0.68), 0, self.root)
        box("tail", (0.08, 0.08, 0.32), (0, 0.06, 0.14), dm, 0.03, self.tail, rot=(-30, 0, 0))
        self.legs = self.arms = []; self.vis = {}; self.neck = self.head; self.z = sp.get("z", 0.0); self.torso = None
        if sp.get("show"):
            show_keys(self.root, sp["show"])

    # ---------------- act library (idle talk walk run wave jump cheer dance scared sad laugh point angry shrug fall sleep punch kick shoot throw hug dodge fly sit kneel clap salute bow flex swim climb dig read handface think)
    def kx(self, ob, f, x=None, y=None, z=None):
        if x is not None:
            ob.rotation_euler.x = math.radians(x); ob.keyframe_insert("rotation_euler", index=0, frame=f)
        if y is not None:
            ob.rotation_euler.y = math.radians(y); ob.keyframe_insert("rotation_euler", index=1, frame=f)
        if z is not None:
            ob.rotation_euler.z = math.radians(z); ob.keyframe_insert("rotation_euler", index=2, frame=f)

    def kloc(self, f, x=None, y=None, z=None):
        for i, v in enumerate((x, y, z)):
            if v is not None:
                self.root.location[i] = v; self.root.keyframe_insert("location", index=i, frame=f)

    def act_motion(self, sp):
        act = sp["act"]
        if act == "idle":
            return
        f0, f1 = frame(sp["actFrom"]), frame(sp["actTo"]); n = max(2, f1 - f0)
        x0, y0 = sp["at"][0], sp["at"][1]; z0 = self.z; rot = math.radians(sp.get("rot", 0))
        fwd = (math.sin(rot), -math.cos(rot))                # the way the character faces
        lg0, lg1 = self.legs[0], self.legs[1]; ar0, ar1 = self.arms[0], self.arms[1]; nk = self.neck
        step = 6
        def osc(a, b, per=step):
            return [(f, a if (k % 2 == 0) else b) for k, f in enumerate(range(f0, f1 + 1, per))]
        if act in ("walk", "run", "sneak"):
            amp, per = (34, 6) if act == "walk" else (48, 4) if act == "run" else (18, 10)
            dist = {"walk": 2.4, "run": 4.8, "sneak": 1.4}[act]
            self.kloc(f0, x0 - fwd[0] * dist, y0 - fwd[1] * dist, z0); self.kloc(f1, x0, y0, z0)
            for k, f in enumerate(range(f0, f1 + 1, per)):
                s_ = 1 if k % 2 == 0 else -1
                self.kx(lg0, f, s_ * amp); self.kx(lg1, f, -s_ * amp); self.kx(ar0, f, -s_ * amp * 0.8); self.kx(ar1, f, s_ * amp * 0.8)
            self.kx(lg0, f1 + 3, 0); self.kx(lg1, f1 + 3, 0); self.kx(ar0, f1 + 3, 0); self.kx(ar1, f1 + 3, 0)
            if self.root.animation_data:
                set_interp(self.root, "LINEAR", "location")
        elif act == "talk":
            for k, f in enumerate(range(f0, f1 + 1, 9)):
                self.kx(nk, f, 4 if k % 2 else -3)
                self.kx(ar1, f, -28 if k % 3 == 1 else (-12 if k % 3 == 0 else 0)); self.kx(ar0, f, -16 if k % 4 == 2 else 0)
        elif act == "wave":
            self.kx(ar1, f0, 0)
            for f, v in osc(-165, -135, 7):
                self.kx(ar1, f, v)
        elif act in ("jump", "cheer", "dance"):
            amp = 0.95 if act == "jump" else 0.4 if act == "cheer" else 0.18
            per = 14 if act == "jump" else 9
            for k, f in enumerate(range(f0, f1 + 1, per)):
                self.kloc(f, None, None, z0); self.kloc(min(f1, f + per // 2), None, None, z0 + amp)
                self.kx(ar0, f, -150 if k % 2 == 0 else -120); self.kx(ar1, f, -120 if k % 2 == 0 else -150)
            if act == "dance":
                for f, v in osc(18, -18, 7):
                    self.kx(self.root, f, None, None, math.degrees(rot) + v)
            self.kloc(f1 + 2, None, None, z0)
        elif act == "scared":
            for k, f in enumerate(range(f0, f1 + 1, 3)):
                self.kx(self.root, f, None, None, math.degrees(rot) + (6 if k % 2 else -6)); self.kx(ar0, f, -110); self.kx(ar1, f, -110)
            self.kx(nk, f0, -12)
        elif act in ("sad", "think"):
            self.kx(nk, f0, 0); self.kx(nk, f0 + 10, 28 if act == "sad" else 12)
            if act == "think":
                self.kx(ar1, f0, 0); self.kx(ar1, f0 + 10, -130)
        elif act == "laugh":
            for k, f in enumerate(range(f0, f1 + 1, 5)):
                self.kx(nk, f, -18 if k % 2 else -4); self.kloc(f, None, None, z0 + (0.07 if k % 2 else 0)); self.kx(ar0, f, -20); self.kx(ar1, f, -20)
        elif act in ("point", "shoot", "throw", "punch"):
            tgt = -90
            self.kx(ar1, f0, 0)
            if act == "throw":
                self.kx(ar1, f0 + 4, -170); self.kx(ar1, f0 + 9, -30)
            elif act == "punch":
                for f, v in osc(-95, -20, 5):
                    self.kx(ar1, f, v); self.kx(ar0, f, -v * 0.3)
            elif act == "shoot":
                self.kx(ar1, f0 + 5, -90); self.kx(ar0, f0 + 5, -90)
            else:
                self.kx(ar1, f0 + 6, tgt)
        elif act == "kick":
            for f, v in osc(-70, 0, 7):
                self.kx(lg1, f, v)
        elif act == "angry":
            self.kx(ar0, f0 + 4, -35); self.kx(ar1, f0 + 4, -35); self.kx(nk, f0 + 4, 14)
            for k, f in enumerate(range(f0, f1 + 1, 4)):
                self.kx(self.root, f, None, None, math.degrees(rot) + (2.5 if k % 2 else -2.5))
        elif act == "shrug":
            self.kx(ar0, f0 + 5, -35); self.kx(ar1, f0 + 5, -35); self.kx(nk, f0 + 5, 0, 0, 8)
        elif act in ("fall", "hit", "sleep"):
            drop = f0 + (int(0.4 * FPS) if act != "sleep" else 4)
            self.kx(self.root, f0, 0 if act != "hit" else 0); self.kx(self.root, drop if act != "hit" else f0 + 5, -90 if act != "hit" else -14)
            self.kloc(f0, None, None, z0); self.kloc(drop if act != "hit" else f0 + 5, None, None, z0 + (0.2 if act != "hit" else 0))
            if act == "hit":
                self.kx(self.root, f0 + 12, -4); self.kx(nk, f0 + 5, -20)
            if sp.get("knock"):                              # thrown back, away from the one who hit
                dd = 2.6 if act != "hit" else 0.8; fe = (drop if act != "hit" else f0 + 5) + 6
                self.kloc(f0, x0, y0, None); self.kloc(fe, x0 - fwd[0] * dd, y0 - fwd[1] * dd, None)
        elif act == "dodge":
            self.kloc(f0, x0, None, None); self.kloc(f0 + 6, x0 + 1.1, None, None); self.kloc(min(f1, f0 + 24), x0 + 1.1, None, None)
            self.kx(self.root, f0 + 6, None, 14 if False else None, None); self.kx(self.root, f0 + 6, 0, 0, math.degrees(rot) - 20)
        elif act == "hug":
            for ar in (ar0, ar1):
                self.kx(ar, f0 + 6, -75)
        elif act == "fly":
            self.kloc(f0, None, None, z0); self.kloc(f0 + 10, None, None, z0 + 1.6); self.kx(self.root, f0 + 10, -75)
            self.kx(ar0, f0 + 10, -170); self.kx(ar1, f0 + 10, -170)
        elif act == "sit":
            self.kloc(f0, None, None, z0 - 0.42); self.kx(lg0, f0, -88); self.kx(lg1, f0, -88); self.kx(ar0, f0, -25); self.kx(ar1, f0, -25)
        elif act == "kneel":
            self.kloc(f0, None, None, z0 - 0.62); self.kx(lg0, f0, -92); self.kx(lg1, f0, 12); self.kx(ar1, f0, -70)
        elif act == "clap":
            for k, f in enumerate(range(f0, f1 + 1, 5)):
                v = -75 if k % 2 == 0 else -55; self.kx(ar0, f, v); self.kx(ar1, f, v)
        elif act == "salute":
            self.kx(ar1, f0 + 4, -150)
        elif act == "bow":
            self.kx(nk, f0 + 4, 55); self.kx(nk, f1 - 4, 55); self.kx(nk, f1, 0); self.kx(self.torso, f0 + 4, 0)
        elif act == "flex":
            self.kx(ar0, f0 + 5, -95); self.kx(ar1, f0 + 5, -95)
        elif act in ("swim", "climb"):
            for k, f in enumerate(range(f0, f1 + 1, 7)):
                self.kx(ar0, f, -160 if k % 2 == 0 else -60); self.kx(ar1, f, -60 if k % 2 == 0 else -160)
                if act == "climb":
                    self.kx(lg0, f, -50 if k % 2 == 0 else 0); self.kx(lg1, f, 0 if k % 2 == 0 else -50)
        elif act in ("dig", "read", "handface"):
            for k, f in enumerate(range(f0, f1 + 1, 9)):
                if act == "dig":
                    self.kx(ar0, f, -100 if k % 2 else -50); self.kx(ar1, f, -100 if k % 2 else -50); self.kx(nk, f, 20)
                elif act == "read":
                    self.kx(ar0, f, -70); self.kx(ar1, f, -70); self.kx(nk, f, 22)
                else:
                    self.kx(ar1, f, -135 if k % 2 == 0 else -125)

    # ---------------- animation
    def key_pose(self, f, legs=(0, 0), arms=(0, 0)):
        for ob, a in zip(self.legs + self.arms, list(legs) + list(arms)):
            ob.rotation_euler.x = math.radians(a)
            ob.keyframe_insert("rotation_euler", index=0, frame=f)

    def animate(self):
        sp = self.spec
        walks = sp.get("walk", [])
        for w in walks:
            f0, f1 = frame(w["from"]), frame(w["to"])
            self.root.location = (*w["start"], self.z); self.root.keyframe_insert("location", frame=f0)
            self.root.location = (*w["end"], self.z); self.root.keyframe_insert("location", frame=f1)
            step = int(w.get("step", 7)); amp = w.get("amp", 32); ph = sp.get("phase", 0)
            if sp.get("sneak"):
                amp, step = 18, 10
            for k, f in enumerate(range(f0, f1 + 1, step)):
                sgn = 1 if (k + ph) % 2 == 0 else -1
                self.key_pose(f, (sgn * amp, -sgn * amp), (-sgn * amp * 0.8, sgn * amp * 0.8))
            self.key_pose(f1 + 4, (0, 0), (0, 0))
        if walks:
            set_interp(self.root, "LINEAR", "location")
        elif self.legs:
            self.key_pose(1)
        for r in sp.get("armRaise", []):
            arm = self.arms[r.get("arm", 1)]; f = frame(r["at"])
            arm.rotation_euler.x = math.radians(r.get("fromAngle", 0)); arm.keyframe_insert("rotation_euler", index=0, frame=max(1, f - int(0.2 * FPS)))
            arm.rotation_euler.x = math.radians(r.get("angle", -85)); arm.keyframe_insert("rotation_euler", index=0, frame=f)
        if sp.get("wave"):                                   # celebrating: both arms up and down
            for wv in sp["wave"]:
                f0, f1 = frame(wv["from"]), frame(wv["to"])
                for k, f in enumerate(range(f0, f1, 8)):
                    for a in self.arms:
                        a.rotation_euler.x = math.radians(-150 if k % 2 == 0 else -110); a.rotation_euler.y = math.radians(0)
                        a.keyframe_insert("rotation_euler", index=0, frame=f)
        for t in sp.get("turns", []):
            f = frame(t["at"]); d = max(1, int(t.get("dur", 0.3) * FPS))
            self.root.keyframe_insert("rotation_euler", index=2, frame=f)
            self.root.rotation_euler.z = math.radians(t["rot"])
            self.root.keyframe_insert("rotation_euler", index=2, frame=f + d)
        for h in sp.get("head", []):
            f = frame(h["at"]); d = max(1, int(h.get("dur", 0.25) * FPS))
            self.neck.keyframe_insert("rotation_euler", frame=f)
            self.neck.rotation_euler = (math.radians(h.get("x", 0)), math.radians(h.get("y", 0)), math.radians(h.get("z", 0)))
            self.neck.keyframe_insert("rotation_euler", frame=f + d)
        if sp.get("act") and self.torso is not None:
            self.act_motion(sp)
        for hop in sp.get("hops", []):                       # little jumps (excited / scared)
            f0, f1 = frame(hop["from"]), frame(hop["to"])
            for k, f in enumerate(range(f0, f1, 6)):
                self.root.location.z = self.z + (0.18 if k % 2 else 0.0); self.root.keyframe_insert("location", index=2, frame=f)
            self.root.location.z = self.z; self.root.keyframe_insert("location", index=2, frame=f1)
        if self.spec.get("kind") == "dog":
            wag_spans = sp.get("wag", [])
            self.tail.rotation_euler.y = 0; self.tail.keyframe_insert("rotation_euler", index=1, frame=1)
            for wv in wag_spans:
                f0, f1 = frame(wv["from"]), frame(wv["to"])
                for k, f in enumerate(range(f0, f1, 3)):
                    self.tail.rotation_euler.y = math.radians(35 if k % 2 else -35); self.tail.keyframe_insert("rotation_euler", index=1, frame=f)
                self.tail.rotation_euler.y = 0; self.tail.keyframe_insert("rotation_euler", index=1, frame=f1)
            return
        if not walks and self.torso is not None:
            off = sum(map(ord, sp["id"])) % 20
            for f in range(1 + off % 7, sc.frame_end + 30, 30):
                self.torso.scale = (1, 1, 1.0); self.torso.keyframe_insert("scale", index=2, frame=f)
                self.torso.scale = (1, 1, 1.025); self.torso.keyframe_insert("scale", index=2, frame=f + 15)
        fr = "_fr" if self.look.get("freckles") else ""
        fix = lambda f: f if f.startswith("mayor") or f.endswith("_fr") else f + fr
        timeline = [(1, fix(sp.get("face", "flat")))] + [(frame(k["at"]), fix(k["face"])) for k in sp.get("faces", [])]
        if sp.get("speak"):
            f0, f1 = frame(sp["speak"][0]), frame(sp["speak"][1]); base = fix(sp.get("emo", sp.get("face", "flat")))
            for k, f in enumerate(range(f0, f1, 6)):
                timeline.append((f, fix("talk") if k % 2 == 0 else base))
            timeline.append((f1, base))
            timeline.sort(key=lambda x: x[0])
        for f, name in timeline:
            for n, v in self.vis.items():
                v.outputs[0].default_value = 1.0 if n == name else 0.0
                v.outputs[0].keyframe_insert("default_value", frame=f)
        mtl = self.head.data.materials[0]
        set_interp(mtl.node_tree, "CONSTANT")


# ------------------------------------------------------------------ moving props (smile flying into a jar, sign moving)
def flyface(p):
    r = empty("flyface", tuple(p["from"]), p.get("rot", 0))
    plane_decal("flysmile", FACE_DIR / f"{p.get('face', 'smile')}.png", p.get("size", 0.45), (0, 0, 0), r)
    f0, f1 = frame(p["start"]), frame(p["end"])
    r.location = p["from"]; r.keyframe_insert("location", frame=f0)
    r.location = p["to"]; r.keyframe_insert("location", frame=f1)
    r.scale = (1, 1, 1); r.keyframe_insert("scale", frame=f0)
    r.scale = (0.4, 0.4, 0.4); r.keyframe_insert("scale", frame=f1)
    show_keys(r.children[0], [{"from": p["start"], "to": p.get("hide", p["end"])}])


# ------------------------------------------------------------------ camera + shots
def make_camera():
    cd = bpy.data.cameras.new("cam"); cd.sensor_width = 36; cd.clip_end = 600
    cam = link(bpy.data.objects.new("cam", cd)); sc.camera = cam
    tgt = link(bpy.data.objects.new("cam_target", None))
    c = cam.constraints.new("TRACK_TO"); c.target = tgt; c.track_axis = "TRACK_NEGATIVE_Z"; c.up_axis = "UP_Y"
    shots = SCENE["shots"]; markers = []; last_time = None
    for i, sh in enumerate(shots):
        f0 = frame({"line": sh["line"], "t": sh.get("from", 0)})
        nxt = shots[i + 1] if i + 1 < len(shots) else None
        f1 = (frame({"line": nxt["line"], "t": nxt.get("from", 0)}) - 1) if nxt else sc.frame_end
        if f1 <= f0:
            warnings.append(f"shot {i + 1} ({sh['line']}) has no length"); f1 = f0 + 1
        p0, look = Vector(sh["cam"]), Vector(sh["look"])
        push = sh.get("push", 0.08)
        p1 = p0 + (look - p0) * push + Vector(sh.get("drift", (0, 0, 0)))
        for f, p in ((f0, p0), (f1, p1)):
            cam.location = p; cam.keyframe_insert("location", frame=f)
            tgt.location = look + (Vector(sh.get("lookDrift", (0, 0, 0))) if f == f1 else Vector()); tgt.keyframe_insert("location", frame=f)
            cd.lens = sh.get("lens", 35); cd.keyframe_insert("lens", frame=f)
        t = sh.get("time", SCENE.get("time", "day"))
        if t != last_time:
            apply_time(f0, t); last_time = t
        if sh.get("shake"):                                   # handheld: small random wobble every few frames
            rr = random.Random(i * 31 + 5); amp = 0.05 + 0.12 * float(sh["shake"])
            for f in range(f0 + 2, f1, 3):
                cam.location = p0.lerp(p1, (f - f0) / max(1, f1 - f0)) + Vector((rr.uniform(-amp, amp), rr.uniform(-amp, amp), rr.uniform(-amp, amp) * 0.6))
                cam.keyframe_insert("location", frame=f)
        sc.timeline_markers.new(f"S{i + 1}", frame=f0)
        markers.append((f0, f1))
    set_interp(cam, "LINEAR"); set_interp(tgt, "LINEAR"); set_interp(cd, "CONSTANT")
    return markers


# ------------------------------------------------------------------ build
make_world()
SETS = {"street": lambda st: street(st["at"][0], st.get("length", 60), st.get("houses", True), st["at"][1] if len(st["at"]) > 1 else 0,
                                    st.get("cars", True)),
        "party": lambda st: party(*st["at"], cake=st.get("cake", 0.6)), "stage": lambda st: stage(*st["at"]),
        "factory": lambda st: factory(*st["at"]), "library": lambda st: library(*st["at"]), "townhall": lambda st: townhall(*st["at"]),
        "jarroom": lambda st: jarroom(*st["at"]), "mayorhouse": lambda st: mayorhouse(*st["at"]), "forest": lambda st: forest(*st["at"]),
        "house": lambda st: house(st["at"][0], st["at"][1], st.get("style", 0), rot=st.get("rot", 0), porch=st.get("porch", False),
                                  garage=st.get("garage"), fancy=st.get("fancy", False)),
        "tree": lambda st: tree(st["at"][0], st["at"][1], st.get("scale", 1.0))}
import importlib.util


def _load_ext(folder):
    mods = {}
    for f in sorted((KIT / "blender" / folder).glob("*.py")):
        if f.name.startswith("_"):
            continue
        spec = importlib.util.spec_from_file_location(f"ext_{folder}_{f.stem}", f)
        m = importlib.util.module_from_spec(spec); spec.loader.exec_module(m)
        if hasattr(m, "build"):
            mods[f.stem] = m.build
    return mods


EXT_SETS, EXT_PROPS = _load_ext("sets"), _load_ext("props")
for st in SCENE.get("sets", []):
    if st["type"] in EXT_SETS:
        EXT_SETS[st["type"]](st)
    elif st["type"] in SETS:
        SETS[st["type"]](st)
    else:
        warnings.append(f"unknown set '{st['type']}' (add blender/sets/{st['type']}.py)")
for p in SCENE.get("props", []):
    ob = None
    if p["type"] in EXT_PROPS:
        ob = EXT_PROPS[p["type"]](p)
    elif p["type"] == "sign":
        ob = sign(p["at"][0], p["at"][1], p["text"], p.get("rot", 0), p.get("style", "law"))
    elif p["type"] == "text":
        ob = text(p["text"], p["at"], p.get("size", 0.5), p.get("color", "#ffffff"))
    elif p["type"] == "book":
        ob = book(p["at"][0], p["at"][1], p["at"][2], p["pages"])
    elif p["type"] == "jar":
        ob = jar(tuple(p["at"]), face=p.get("face", "smile"), scale=p.get("scale", 1.0))
    elif p["type"] == "car":
        ob = car(p["at"][0], p["at"][1], p.get("color", "#c0392b"), p.get("rot", 0))
    elif p["type"] == "flyface":
        flyface(p)
    elif p["type"] == "lamp":
        lamp_post(p["at"][0], p["at"][1])
    if ob is not None and p.get("show"):
        show_keys(ob, p["show"])

LOOKS.update(json.loads((KIT / "config" / "looks.json").read_text()) if (KIT / "config" / "looks.json").exists() else {})
LOOKS.update(SCENE.get("looks", {}))
chars = [Char(c) for c in SCENE["characters"]]
for c in chars:
    c.animate()
shots = make_camera()
finish_time_keys()

out = PROJ / f"{PROJ.name}.blend"
bpy.ops.wm.save_as_mainfile(filepath=str(out))
(PROJ / "build_report.json").write_text(json.dumps({"fps": FPS, "frames": sc.frame_end, "shots": shots, "warnings": warnings,
                                                   "characters": [c.spec["id"] for c in chars]}, indent=2))
for w_ in warnings:
    print("WARN:", w_)
print(f"OK: built {out.name}: {len(chars)} characters, {len(shots)} shots, {sc.frame_end} frames")
