"""Visual effects for the Blocky director (emissive, keyframed, no simulation).
spec: kind, from [x,y,z], to [x,y,z], at [x,y,z] (shot centre), start/end refs, miss, color, emote."""
import math
import random

import bpy
from __main__ import FPS, box, empty, frame, mat, prim, set_interp, show_keys, text

WEATHER = {"rain", "snow", "leaves", "confetti", "hearts", "money", "stars", "bubbles", "balloons", "bats", "fish", "fireworks", "sparkle",
           "fire", "smoke", "disco", "spotlight", "tornado", "flood", "heal", "freeze", "sparks", "shield", "portal", "ufo", "magic"}


def key(ob, path, f, val, idx=None):
    setattr(ob, path, val)
    ob.keyframe_insert(path, frame=f) if idx is None else ob.keyframe_insert(path, index=idx, frame=f)


def move(ob, f0, f1, a, b):
    ob.location = a; ob.keyframe_insert("location", frame=f0)
    ob.location = b; ob.keyframe_insert("location", frame=f1)


def pop(ob, f0, f1, s0, s1, hold=None):
    """scale s0 -> s1 over f0..f1, then (optionally) back to 0 at hold."""
    ob.scale = (s0,) * 3; ob.keyframe_insert("scale", frame=f0)
    ob.scale = (s1,) * 3; ob.keyframe_insert("scale", frame=f1)
    if hold:
        ob.scale = (0, 0, 0); ob.keyframe_insert("scale", frame=hold)


def cyc(r, shape, n, col, f0, f1, area, z0, z1, size, period=(24, 40), drift=0.6, emit=1.5, spin=False, seed=3):
    """n particles looping from z0 to z1 inside a box area (w,d) around (0,0)."""
    rng = random.Random(seed)
    m = mat(col, 0.5, emit) if isinstance(col, str) else None
    for k in range(n):
        c = rng.choice(col) if isinstance(col, (list, tuple)) else col
        mm = mat(c, 0.5, emit) if m is None else m
        s = size * rng.uniform(0.7, 1.3)
        if shape == "box":
            ob = box("p", (s, s * 0.25 if spin else s, s), (0, 0, 0), mm, 0.0, r)
        elif shape == "streak":
            ob = box("p", (s * 0.12, s * 0.12, s * 2.2), (0, 0, 0), mm, 0.0, r)
        else:
            ob = prim("ico", "p", (0, 0, 0), mm, r, subdivisions=1, radius=s * 0.5)
        x0 = rng.uniform(-area[0], area[0]); y0 = rng.uniform(-area[1], area[1]); dx = rng.uniform(-drift, drift)
        per = rng.randint(*period); t = f0 - rng.randint(0, per)
        first = True
        while t < f1:
            a = (x0, y0, z0); b = (x0 + dx, y0, z1)
            ob.location = a; ob.keyframe_insert("location", frame=max(1, t)); ob.location = b; ob.keyframe_insert("location", frame=max(1, t + per - 1))
            if spin:
                ob.rotation_euler = (rng.uniform(0, 6), rng.uniform(0, 6), 0); ob.keyframe_insert("rotation_euler", frame=max(1, t))
                ob.rotation_euler = (rng.uniform(6, 14), rng.uniform(6, 14), 0); ob.keyframe_insert("rotation_euler", frame=max(1, t + per - 1))
            t += per
        set_interp(ob, "LINEAR")


def burst(r, center, n, col, f0, life, speed, size, shape="ico", up=0.0, seed=5, emit=3.0):
    rng = random.Random(seed)
    for k in range(n):
        c = rng.choice(col) if isinstance(col, (list, tuple)) else col
        ob = prim("ico", "b", center, mat(c, 0.4, emit), r, subdivisions=1, radius=size * rng.uniform(0.5, 1.2)) if shape == "ico" else box("b", (size, size * 0.3, size), center, mat(c, 0.4, emit), 0.0, r)
        a = rng.uniform(0, 6.283); e = rng.uniform(-0.2, 1.0); sp = speed * rng.uniform(0.5, 1.2)
        d = (math.cos(a) * math.cos(e) * sp, math.sin(a) * math.cos(e) * sp * 0.6, math.sin(e) * sp + up)
        ob.scale = (1, 1, 1); ob.location = center; ob.keyframe_insert("location", frame=f0); ob.keyframe_insert("scale", frame=f0)
        ob.location = (center[0] + d[0], center[1] + d[1], center[2] + d[2]); ob.keyframe_insert("location", frame=f0 + life)
        ob.scale = (0.01, 0.01, 0.01); ob.keyframe_insert("scale", frame=f0 + life)
        ob.scale = (0, 0, 0); ob.keyframe_insert("scale", frame=f0 + life + 1)
        set_interp(ob, "LINEAR")


def build(spec):
    k = spec.get("kind", "")
    a = tuple(spec.get("from") or spec.get("at")); b = tuple(spec.get("to") or a); cen = tuple(spec.get("at") or a)
    f0 = frame(spec["start"]); f1 = max(f0 + 4, frame(spec["end"]))
    col = spec.get("color")
    r = empty("fx_" + k, (0, 0, 0))
    ok = True
    W = (7.0, 3.0)
    if k == "rain":
        cyc(empty("off", (cen[0], cen[1], 0), 0, r), "streak", 150, "#9ad0ff", f0, f1, W, cen[2] + 6, cen[2] - 1.5, 0.22, (9, 13), 0.3, 1.2)
    elif k in ("snow", "leaves", "confetti", "money", "stars", "sparkle", "sparks", "disco", "balloons", "bubbles", "hearts", "heal", "bats", "fish"):
        cfg = {"snow": ("ico", ["#ffffff"], 70, 6, -1, 0.12, 0.8, False), "leaves": ("box", ["#e07a1f", "#c9a227", "#7a9a2f"], 36, 6, -1, 0.2, 1.8, True),
               "confetti": ("box", ["#ff4d6d", "#ffd166", "#4cc9f0", "#7ee081", "#c77dff"], 90, 6, -0.5, 0.15, 1.0, True), "money": ("box", ["#3fae5a"], 40, 6, -0.5, 0.3, 1.0, True),
               "stars": ("ico", ["#ffe066", "#ffffff"], 28, 0.3, 4, 0.18, 0.5, False), "sparkle": ("ico", ["#fff3a0", "#ffffff"], 34, 0.2, 3, 0.1, 0.5, False),
               "sparks": ("streak", ["#bff0ff", "#ffffff"], 34, 0.5, 2.5, 0.2, 1.0, False), "disco": ("ico", ["#ff4d6d", "#4cc9f0", "#ffd166", "#7ee081"], 40, 3.5, 3.6, 0.2, 2.0, False),
               "balloons": ("ico", ["#ff4d6d", "#ffd166", "#4cc9f0", "#7ee081"], 12, -0.5, 6, 0.55, 0.5, False), "bubbles": ("ico", ["#a8e6ff"], 40, -0.3, 5, 0.18, 0.4, False),
               "hearts": ("ico", ["#ff3b6b", "#ff8fab"], 18, 0.5, 5, 0.3, 0.5, False), "heal": ("box", ["#4cdf7a"], 22, 0.2, 4, 0.2, 0.3, False),
               "bats": ("box", ["#1b1030"], 14, 2.0, 5, 0.3, 3.0, True), "fish": ("box", ["#ff9f1c", "#4cc9f0"], 14, 0.8, 3.2, 0.3, 3.0, False)}[k]
        shape, cols, n, z0, z1, sz, dr, sp = cfg
        top = cen[2] + 6 if k in ("snow", "leaves", "confetti", "money") else None
        cyc(empty("off", (cen[0], cen[1], 0), 0, r), shape, n, cols, f0, f1, W, (top if top else cen[2] + z0), (cen[2] - 0.2 if top else cen[2] + z1), sz, (30, 55), dr, 2.0, sp)
    elif k in ("fire", "smoke"):
        cols = ["#ff7a00", "#ffd000", "#ff3d00"] if k == "fire" else ["#5c5c63", "#7b7b84"]
        for j in range(18):
            c = cols[j % len(cols)]
            ob = prim("ico", "f", b, mat(c, 0.6, 3.5 if k == "fire" else 0.0, 1.0), r, subdivisions=1, radius=0.22 if k == "fire" else 0.3)
            x = b[0] + random.Random(j).uniform(-0.5, 0.5); per = 18 + j % 6; t = f0 - (j * 3) % per
            while t < f1:
                ob.location = (x, b[1], b[2] - 1.1); ob.scale = (1.2, 1.2, 1.2); ob.keyframe_insert("location", frame=max(1, t)); ob.keyframe_insert("scale", frame=max(1, t))
                ob.location = (x + 0.15, b[1], b[2] + 0.9); ob.scale = (0.1, 0.1, 0.1); ob.keyframe_insert("location", frame=max(1, t + per)); ob.keyframe_insert("scale", frame=max(1, t + per))
                t += per
            set_interp(ob, "LINEAR")
    elif k == "blast":
        t0 = f0 + (4 if spec.get("miss") else 0)
        for j, (c, rad) in enumerate((("#fff3a0", 0.9), ("#ff9f1c", 1.4), ("#e63946", 1.9))):
            ob = prim("ico", "bl", b, mat(c, 0.5, 6.0 - j * 1.5, 1.0), r, subdivisions=2, radius=rad)
            pop(ob, t0 + j, t0 + 8 + j * 2, 0.05, 1.0, t0 + 16 + j * 3)
        burst(r, b, 22, ["#ffd166", "#ff9f1c", "#e63946", "#5c5c63"], t0, 22, 2.8, 0.18, up=0.8)
    elif k == "punch":
        ob = prim("ico", "imp", b, mat("#fff3a0", 0.5, 6.0, 1.0), r, subdivisions=1, radius=0.5)
        pop(ob, f0 + 3, f0 + 6, 0.05, 1.0, f0 + 12)
        burst(r, b, 10, ["#ffffff", "#ffd166"], f0 + 3, 10, 1.4, 0.1)
    elif k in ("beam", "magic"):
        c = col or ("#ff3b30" if k == "beam" else "#c77dff")
        dx, dy, dz = b[0] - a[0], b[1] - a[1], b[2] - a[2]
        if spec.get("miss"):
            dx += 3.0 * (1 if dx >= 0 else -1); dz += 0.2
        L = max(0.3, math.sqrt(dx * dx + dy * dy + dz * dz))
        for rad, cc, em in ((0.11, "#ffffff", 8.0), (0.22, c, 5.0)):
            ob = prim("cyl", "bm", (a[0] + dx / 2, a[1] + dy / 2, a[2] + dz / 2), mat(cc, 0.5, em, 1.0), r, radius=rad, depth=L, vertices=12)
            ob.rotation_mode = "XYZ"
            ob.rotation_euler = (0, math.acos(dz / L), math.atan2(dy, dx))
            ob.scale = (0, 0, 1); ob.keyframe_insert("scale", frame=f0)
            ob.scale = (1, 1, 1); ob.keyframe_insert("scale", frame=f0 + 5)
            ob.keyframe_insert("scale", frame=max(f0 + 6, f1 - 5))
            ob.scale = (0, 0, 1); ob.keyframe_insert("scale", frame=f1)
        prim("ico", "orb", a, mat(c, 0.5, 7.0, 1.0), r, subdivisions=2, radius=0.28)
        if not spec.get("miss"):
            burst(r, b, 12, [c, "#ffffff"], f0 + 5, 14, 1.6, 0.1)
    elif k == "lightning":
        rng = random.Random(9); x, y = b[0], b[1]; z = b[2] + 5.5; pts = [(x, y, z)]
        while z > b[2] - 1.0:
            z -= 0.9; x += rng.uniform(-0.5, 0.5); pts.append((x, y, z))
        for i in range(len(pts) - 1):
            p, q = pts[i], pts[i + 1]
            ob = box("lg", (0.09, 0.09, 1.0), ((p[0] + q[0]) / 2, y, (p[2] + q[2]) / 2), mat("#eaf2ff", 0.5, 12.0), 0.0, r)
            ob.rotation_euler.y = math.atan2(q[0] - p[0], 0.9)
            for ff in range(f0, f1, 6):
                ob.scale = (1, 1, 1); ob.keyframe_insert("scale", frame=ff); ob.scale = (0, 0, 0); ob.keyframe_insert("scale", frame=ff + 3)
            set_interp(ob, "CONSTANT", "scale")
    elif k == "emote":
        sym = {"?": "?", "!": "!", "idea": "*", "zzz": "Zzz", "anger": "#", "sweat": "...", "love": "<3", "tears": "T_T", "star": "*", "music": "~"}.get(spec.get("emote") or "!", "!")
        bub = empty("emote", (a[0], a[1] - 0.2, a[2] + 1.25), 0, r)
        prim("sphere", "bb", (0, 0.05, 0), mat("#ffffff", 0.4, 0.6), bub, radius=0.34, scale=(1.1, 0.35, 1.0))
        text(sym, (0, -0.1, 0.0), 0.34, "#e63946", parent=bub, emit=1.0)
        pop(bub, f0, f0 + 4, 0.1, 1.0)
    elif k == "portal":
        for j, (c, rad) in enumerate((("#7a3cff", 1.1), ("#4cc9f0", 0.85))):
            ob = prim("torus", "po", (cen[0], cen[1] - 0.2, cen[2] + 1.3), mat(c, 0.4, 6.0), r, rot=(90, 0, 0), major_radius=rad, minor_radius=0.09)
            ob.rotation_euler.y = 0; ob.keyframe_insert("rotation_euler", frame=f0)
            ob.rotation_euler.y = 6.28 * (2 if j == 0 else -2); ob.keyframe_insert("rotation_euler", frame=f1); set_interp(ob, "LINEAR")
        prim("cyl", "pl", (cen[0], cen[1] - 0.1, cen[2] + 1.3), mat("#1a0a4a", 0.5, 1.5, 1.0), r, rot=(90, 0, 0), radius=0.9, depth=0.02, vertices=24)
    elif k == "ufo":
        u = empty("ufo", (cen[0], cen[1] + 0.5, cen[2] + 5.0), 0, r)
        prim("cyl", "dk", (0, 0, 0), "#aab4c0", u, radius=1.4, depth=0.18, vertices=24)
        prim("sphere", "dm", (0, 0, 0.18), mat("#7be0ff", 0.1, 1.0, 0.8), u, radius=0.55)
        prim("cone", "bm", (0, 0, -2.4), mat("#d8ffd0", 0.5, 2.0, 0.35), u, rot=(180, 0, 0), radius1=1.5, radius2=0.2, depth=4.6, vertices=20)
    elif k == "meteor":
        ob = prim("ico", "mt", (cen[0] + 6, cen[1], cen[2] + 9), mat("#ff7a00", 0.6, 4.0), r, subdivisions=2, radius=0.7)
        move(ob, f0, f0 + 18, (cen[0] + 6, cen[1], cen[2] + 9), (b[0], b[1], b[2])); set_interp(ob, "LINEAR", "location")
        ob.scale = (1, 1, 1); ob.keyframe_insert("scale", frame=f0); ob.keyframe_insert("scale", frame=f0 + 18); ob.scale = (0, 0, 0); ob.keyframe_insert("scale", frame=f0 + 19)
        set_interp(ob, "CONSTANT", "scale")
        bl = prim("ico", "bl", b, mat("#ffb703", 0.5, 6.0), r, subdivisions=2, radius=1.5); pop(bl, f0 + 18, f0 + 26, 0.05, 1.0, f0 + 40)
        burst(r, b, 20, ["#ffd166", "#ff7a00", "#5c5c63"], f0 + 18, 22, 3.0, 0.2, up=1.0)
    elif k == "spotlight":
        prim("cone", "sl", (cen[0], cen[1] - 0.2, cen[2] + 3.1), mat("#fff6c8", 0.5, 1.2, 0.22), r, rot=(180, 0, 0), radius1=1.3, radius2=0.05, depth=6.2, vertices=24)
    elif k == "shield":
        prim("sphere", "sh", (a[0], a[1], a[2] - 0.2), mat("#6fd6ff", 0.1, 1.5, 0.28), r, radius=1.1)
    elif k == "freeze":
        for j in range(10):
            prim("cone", "ic", (b[0] + math.sin(j * 0.63) * 0.6, b[1] - 0.2, b[2] - 1.0 + (j % 3) * 0.5), mat("#bfeaff", 0.1, 0.8, 0.8), r, radius1=0.12, radius2=0.0, depth=0.6 + 0.2 * (j % 3), vertices=5)
    elif k == "tornado":
        for j in range(9):
            ob = prim("torus", "tw", (cen[0] + 2.5, cen[1] + 1.0, cen[2] + 0.4 + j * 0.5), mat("#9aa4b0", 0.9, 0.0, 0.8), r, major_radius=0.3 + j * 0.13, minor_radius=0.12)
            ob.rotation_euler.z = 0; ob.keyframe_insert("rotation_euler", frame=f0); ob.rotation_euler.z = 12.0; ob.keyframe_insert("rotation_euler", frame=f1); set_interp(ob, "LINEAR")
    elif k == "flood":
        ob = box("wt", (22, 12, 0.5), (cen[0], cen[1], cen[2] - 0.3), mat("#2f8fd8", 0.1, 0.2, 0.7), 0.0, r)
        ob.location.z = cen[2] - 0.6; ob.keyframe_insert("location", frame=f0); ob.location.z = cen[2] + 0.55; ob.keyframe_insert("location", frame=f0 + 36)
    elif k in ("fireworks",):
        for j, c in enumerate(("#ff4d6d", "#ffd166", "#4cc9f0")):
            burst(r, (cen[0] + (j - 1) * 3.0, cen[1] + 3, cen[2] + 4.5 + j % 2), 26, [c, "#ffffff"], f0 + j * 9, 26, 2.2, 0.12, up=0.0)
    else:
        ok = False
    show_keys(r, [{"from": spec["start"], "to": spec["end"]}])
    return r
