"""Story props for the Blocky director: small hero objects shown in insert shots (kind = prop type) and set decorations (kind = deco_*).
spec: kind, at [x, y, z], text (optional label / number), show."""
import math

import bpy
from __main__ import box, empty, mat, prim, text


def _g(r, k, loc, size, col, bevel=0.02, rot=(0, 0, 0)):
    return box(k, size, loc, col, bevel, r, rot=rot)


def phone(r, t):
    _g(r, "body", (0, 0, 0), (0.34, 0.04, 0.62), "#1c1c22", 0.03)
    _g(r, "screen", (0, -0.025, 0), (0.29, 0.01, 0.55), mat("#58b8ff", 0.2, 1.4), 0.01)
    text(t or "CALL", (0, -0.04, 0.0), 0.09, "#ffffff", parent=r, emit=1.0)


def clock(r, t):
    prim("cyl", "face", (0, 0, 0), "#fff7e0", r, rot=(90, 0, 0), radius=0.38, depth=0.07, vertices=28)
    prim("torus", "rim", (0, 0, 0), "#d4a017", r, rot=(90, 0, 0), major_radius=0.38, minor_radius=0.04)
    _g(r, "h1", (0, -0.05, 0.11), (0.04, 0.02, 0.24), "#222222", 0.0)
    _g(r, "h2", (0.1, -0.05, 0.0), (0.2, 0.02, 0.03), "#222222", 0.0)
    for k in range(12):
        a = k * math.pi / 6
        _g(r, "tick", (math.sin(a) * 0.31, -0.045, math.cos(a) * 0.31), (0.03, 0.02, 0.05), "#222222", 0.0)


def cake(r, t):
    prim("cyl", "b1", (0, 0, -0.12), "#f6d7e6", r, radius=0.42, depth=0.28, vertices=24)
    prim("cyl", "b2", (0, 0, 0.14), "#fff3f8", r, radius=0.3, depth=0.26, vertices=24)
    prim("torus", "icing", (0, 0, 0.27), "#ff7aa8", r, major_radius=0.3, minor_radius=0.04)
    for k in range(3):
        _g(r, "can", (-0.1 + k * 0.1, 0, 0.42), (0.03, 0.03, 0.14), "#4cc9f0", 0.0)
        prim("sphere", "fl", (-0.1 + k * 0.1, 0, 0.52), mat("#ffb703", 0.3, 3.0), r, radius=0.03)


def tombstone(r, t):
    _g(r, "slab", (0, 0, 0), (0.62, 0.14, 0.7), "#8d949e", 0.05)
    prim("cyl", "top", (0, 0, 0.35), "#8d949e", r, rot=(90, 0, 0), radius=0.31, depth=0.14, vertices=20)
    text(t or "RIP", (0, -0.085, 0.08), 0.2, "#3b4048", parent=r)


def number(r, t):
    text(str(t or "1"), (0, 0, 0), 0.9, "#ffc21a", extrude=0.16, parent=r, emit=0.15)


def gift(r, t):
    _g(r, "box", (0, 0, 0), (0.5, 0.5, 0.42), "#e63946", 0.03)
    _g(r, "rib1", (0, 0, 0), (0.1, 0.52, 0.44), "#ffd166", 0.0)
    _g(r, "rib2", (0, 0, 0), (0.52, 0.1, 0.44), "#ffd166", 0.0)
    prim("torus", "bow", (0, 0, 0.26), "#ffd166", r, major_radius=0.1, minor_radius=0.035)


def heart(r, t):
    m = mat("#ff3b6b", 0.35, 0.6)
    prim("sphere", "l", (-0.13, 0, 0.1), m, r, radius=0.19)
    prim("sphere", "r", (0.13, 0, 0.1), m, r, radius=0.19)
    prim("cone", "pt", (0, 0, -0.08), m, r, rot=(180, 0, 0), radius1=0.31, radius2=0.0, depth=0.42, vertices=20)


def money(r, t):
    for k in range(3):
        _g(r, "bill", (0, 0, -0.1 + k * 0.07), (0.62, 0.34, 0.05), "#3fae5a", 0.01, rot=(0, 0, (k - 1) * 12))
    _g(r, "band", (0, 0, 0.0), (0.12, 0.36, 0.3), "#f2e9c9", 0.0)
    text("$", (0, -0.2, 0.12), 0.2, "#12351d", parent=r)


def key(r, t):
    m = "#ffc21a"
    prim("torus", "bow", (0, 0, 0.28), m, r, rot=(90, 0, 0), major_radius=0.16, minor_radius=0.05)
    _g(r, "shaft", (0, 0, -0.1), (0.07, 0.07, 0.5), m, 0.01)
    _g(r, "t1", (0.09, 0, -0.28), (0.14, 0.06, 0.07), m, 0.0)
    _g(r, "t2", (0.07, 0, -0.18), (0.1, 0.06, 0.06), m, 0.0)


def letter(r, t):
    _g(r, "env", (0, 0, 0), (0.7, 0.04, 0.46), "#f5f0e1", 0.01)
    _g(r, "flap", (0, -0.025, 0.1), (0.5, 0.01, 0.2), "#e6dcc0", 0.0, rot=(0, 0, 0))
    prim("sphere", "seal", (0, -0.04, 0.0), "#c1121f", r, radius=0.06)


def door(r, t):
    _g(r, "frame", (0, 0.02, 0.0), (0.8, 0.08, 1.4), "#5b3a1e", 0.03)
    _g(r, "leaf", (0, -0.03, 0.0), (0.68, 0.06, 1.3), "#a0693a", 0.02)
    prim("sphere", "knob", (0.25, -0.08, 0.0), "#ffd166", r, radius=0.045)


def pizza(r, t):
    prim("cyl", "base", (0, 0, 0), "#e9b44c", r, rot=(90, 0, 0), radius=0.4, depth=0.05, vertices=28)
    prim("cyl", "cheese", (0, -0.03, 0), "#ffd35a", r, rot=(90, 0, 0), radius=0.34, depth=0.03, vertices=28)
    for k in range(7):
        a = k * 0.9
        prim("cyl", "pep", (math.sin(a) * 0.2, -0.055, math.cos(a) * 0.2), "#c1272d", r, rot=(90, 0, 0), radius=0.05, depth=0.02, vertices=10)


def trophy(r, t):
    m = mat("#ffc21a", 0.25)
    prim("cyl", "cup", (0, 0, 0.14), m, r, radius=0.22, depth=0.34, vertices=18)
    prim("cyl", "stem", (0, 0, -0.1), m, r, radius=0.05, depth=0.2, vertices=10)
    _g(r, "base", (0, 0, -0.26), (0.34, 0.34, 0.1), "#7a5230", 0.02)
    prim("torus", "h1", (-0.23, 0, 0.16), m, r, rot=(90, 0, 0), major_radius=0.08, minor_radius=0.02)
    prim("torus", "h2", (0.23, 0, 0.16), m, r, rot=(90, 0, 0), major_radius=0.08, minor_radius=0.02)


def bomb(r, t):
    prim("sphere", "b", (0, 0, 0), "#1b1b1f", r, radius=0.3)
    _g(r, "cap", (0, 0, 0.3), (0.12, 0.12, 0.08), "#555555", 0.01)
    _g(r, "fuse", (0.04, 0, 0.4), (0.025, 0.025, 0.14), "#c9a46a", 0.0, rot=(0, 25, 0))
    prim("sphere", "spark", (0.08, 0, 0.48), mat("#ffb703", 0.3, 6.0), r, radius=0.05)


def sword(r, t):
    _g(r, "blade", (0, 0, 0.2), (0.07, 0.02, 0.7), mat("#dfe6ee", 0.2), 0.01)
    _g(r, "guard", (0, 0, -0.16), (0.3, 0.05, 0.05), "#ffc21a", 0.01)
    _g(r, "grip", (0, 0, -0.28), (0.05, 0.05, 0.2), "#5b3a1e", 0.01)


def shield(r, t):
    _g(r, "pl", (0, 0, 0.05), (0.56, 0.06, 0.5), "#3a6ea5", 0.04)
    prim("cone", "pt", (0, 0, -0.22), "#3a6ea5", r, rot=(180, 0, 0), radius1=0.28, radius2=0.0, depth=0.3, vertices=4)
    _g(r, "st", (0, -0.04, 0.0), (0.12, 0.02, 0.5), "#ffc21a", 0.0)


def book(r, t):
    _g(r, "cov", (0, 0, 0), (0.5, 0.12, 0.66), "#7b2d26", 0.02)
    _g(r, "pg", (0.02, 0, 0), (0.46, 0.1, 0.6), "#f5f0e1", 0.0)
    text(t or "BOOK", (0, -0.075, 0.0), 0.08, "#ffd166", parent=r)


def laptop(r, t):
    _g(r, "base", (0, 0, -0.18), (0.7, 0.5, 0.04), "#b9bec7", 0.02)
    _g(r, "scr", (0, 0.24, 0.07), (0.7, 0.03, 0.46), "#2a2d33", 0.02, rot=(-8, 0, 0))
    _g(r, "disp", (0, 0.22, 0.07), (0.62, 0.01, 0.38), mat("#6fd6ff", 0.2, 1.5), 0.0, rot=(-8, 0, 0))


def crown(r, t):
    m = mat("#ffc21a", 0.25)
    prim("cyl", "ring", (0, 0, -0.05), m, r, radius=0.26, depth=0.16, vertices=16)
    for k in range(5):
        a = k * 2 * math.pi / 5
        prim("cone", "pt", (math.sin(a) * 0.2, math.cos(a) * 0.2, 0.12), m, r, radius1=0.06, radius2=0.0, depth=0.18, vertices=4)
    prim("sphere", "gem", (0, -0.26, -0.05), "#e63946", r, radius=0.05)


def rocket(r, t):
    prim("cyl", "body", (0, 0, 0), "#f2f2f2", r, radius=0.16, depth=0.7, vertices=14)
    prim("cone", "nose", (0, 0, 0.5), "#e63946", r, radius1=0.16, radius2=0.0, depth=0.32, vertices=14)
    for k in range(3):
        a = k * 2 * math.pi / 3
        _g(r, "fin", (math.sin(a) * 0.2, math.cos(a) * 0.2, -0.28), (0.04, 0.16, 0.2), "#e63946", 0.0, rot=(0, 0, -math.degrees(a)))
    prim("cone", "fl", (0, 0, -0.55), mat("#ffb703", 0.3, 5.0), r, rot=(180, 0, 0), radius1=0.1, radius2=0.0, depth=0.3, vertices=10)
    r.rotation_euler.y = math.radians(30)


def potion(r, t):
    prim("sphere", "fl", (0, 0, -0.05), mat("#7ee081", 0.1, 1.2, 0.85), r, radius=0.26)
    prim("cyl", "nk", (0, 0, 0.24), "#cfe8ff", r, radius=0.07, depth=0.22, vertices=12)
    prim("cyl", "ck", (0, 0, 0.38), "#8b5a2b", r, radius=0.075, depth=0.08, vertices=10)


def treasure(r, t):
    _g(r, "bx", (0, 0, -0.08), (0.7, 0.44, 0.34), "#7a4a1f", 0.03)
    prim("cyl", "lid", (0, 0, 0.1), "#8d5a26", r, rot=(0, 90, 0), radius=0.22, depth=0.7, vertices=14)
    for k in range(7):
        prim("cyl", "coin", (-0.24 + k * 0.08, -0.1, 0.22 + 0.03 * (k % 2)), mat("#ffc21a", 0.25, 0.4), r, rot=(90, 0, 0), radius=0.07, depth=0.02, vertices=12)


def flag(r, t):
    _g(r, "pole", (0, 0, 0), (0.04, 0.04, 1.1), "#dddddd", 0.0)
    _g(r, "cloth", (0.3, 0, 0.38), (0.55, 0.02, 0.36), "#e63946", 0.0)
    text(t or "", (0.3, -0.02, 0.38), 0.12, "#ffffff", parent=r)


def camera(r, t):
    _g(r, "bd", (0, 0, 0), (0.6, 0.28, 0.4), "#2a2a30", 0.04)
    prim("cyl", "ln", (0, -0.2, 0), "#555a64", r, rot=(90, 0, 0), radius=0.14, depth=0.16, vertices=16)
    prim("cyl", "gl", (0, -0.29, 0), mat("#1c3a5c", 0.05), r, rot=(90, 0, 0), radius=0.1, depth=0.02, vertices=16)


def coin(r, t):
    prim("cyl", "c", (0, 0, 0), mat("#ffc21a", 0.25, 0.3), r, rot=(90, 0, 0), radius=0.38, depth=0.06, vertices=24)
    text(t or "$", (0, -0.04, 0), 0.4, "#9a6b00", parent=r)


def lightbulb(r, t):
    prim("sphere", "gl", (0, 0, 0.08), mat("#fff3a0", 0.1, 4.0), r, radius=0.26)
    prim("cyl", "ba", (0, 0, -0.2), "#9aa0a8", r, radius=0.1, depth=0.16, vertices=12)


def diamond(r, t):
    m = mat("#69e3ff", 0.05, 0.8, 0.9)
    prim("cone", "t", (0, 0, 0.1), m, r, radius1=0.3, radius2=0.14, depth=0.16, vertices=8)
    prim("cone", "b", (0, 0, -0.14), m, r, rot=(180, 0, 0), radius1=0.3, radius2=0.0, depth=0.34, vertices=8)


def car_(r, t):
    _g(r, "bd", (0, 0, -0.08), (0.9, 0.42, 0.22), "#e63946", 0.05)
    _g(r, "cb", (0, 0, 0.1), (0.5, 0.38, 0.2), "#cfe8ff", 0.05)
    for sx in (-0.28, 0.28):
        for sy in (-0.2, 0.2):
            prim("cyl", "wh", (sx, sy, -0.2), "#1b1b1f", r, rot=(0, 90, 0) if False else (90, 0, 0), radius=0.1, depth=0.08, vertices=12)


def tv(r, t):
    _g(r, "bd", (0, 0, 0), (0.8, 0.1, 0.52), "#1b1b1f", 0.03)
    _g(r, "sc", (0, -0.06, 0), (0.72, 0.01, 0.44), mat("#7bd0ff", 0.2, 1.4), 0.0)
    text(t or "", (0, -0.075, 0), 0.1, "#0b2a4a", parent=r)


KINDS = {"phone": phone, "clock": clock, "cake": cake, "tombstone": tombstone, "number": number, "gift": gift, "heart": heart, "money": money,
         "key": key, "letter": letter, "door": door, "pizza": pizza, "trophy": trophy, "bomb": bomb, "sword": sword, "shield": shield,
         "book": book, "laptop": laptop, "crown": crown, "rocket": rocket, "potion": potion, "treasure": treasure, "flag": flag,
         "camera": camera, "coin": coin, "lightbulb": lightbulb, "diamond": diamond, "car": car_, "tv": tv}


# ------------------------------------------------------------------ set decorations (behind the cast)
def deco_number(r, t):
    # big gold extruded digits standing behind the cast (reference-reel look)
    t = str(t or "1")[:3]
    for i, ch in enumerate(t):
        text(ch, ((i - (len(t) - 1) / 2) * 2.2, 0, 3.1), 3.2, "#f2b01e", extrude=0.55, parent=r, emit=0.12)
        text(ch, ((i - (len(t) - 1) / 2) * 2.2, 0.0, 3.1), 3.2, "#ffe08a", extrude=0.0, parent=r, emit=0.0).location.y = -0.58


def deco_bunting(r, t):
    cols = ["#e63946", "#ffd166", "#4cc9f0", "#7ee081", "#ff8fab"]
    for k in range(9):
        x = -4.0 + k * 1.0
        z = 4.4 - 0.5 * math.sin(k / 8 * math.pi)
        prim("cone", "fl", (x, 0, z - 0.2), cols[k % 5], r, rot=(180, 0, 0), radius1=0.28, radius2=0.0, depth=0.5, vertices=3, scale=(1, 0.2, 1))
    box("str", (8.4, 0.02, 0.02), (0, 0, 4.3), "#ddd2c0", 0.0, r)


def deco_table(r, t):
    box("top", (3.0, 1.1, 0.12), (0, -0.6, 0.78), "#a0693a", 0.03, r)
    for sx in (-1.3, 1.3):
        box("leg", (0.12, 0.12, 0.74), (sx, -0.6, 0.37), "#7a4a1f", 0.02, r)
    cake(_sub(r, (0, -0.6, 1.3)), "")


def deco_tombstone(r, t):
    for k, x in enumerate((-2.2, 0, 2.2)):
        s = _sub(r, (x, 0.4 * (k % 2), 0.7))
        tombstone(s, "RIP" if k == 1 else "")


def deco_clock(r, t):
    s = _sub(r, (0, 0.2, 3.2)); s.scale = (2.8, 2.8, 2.8)
    clock(s, "")


def _sub(parent, loc):
    e = empty("sub", loc)
    e.parent = parent
    return e


DECO = {"number": deco_number, "bunting": deco_bunting, "table": deco_table, "tombstone": deco_tombstone, "clock": deco_clock}


def build(spec):
    k = spec.get("kind", "")
    x, y, z = spec["at"][0], spec["at"][1], spec["at"][2] if len(spec["at"]) > 2 else 0.0
    r = empty("sp_" + k, (x, y, z))
    if k.startswith("deco_"):
        fn = DECO.get(k[5:])
        if fn:
            fn(r, spec.get("text", ""))
    else:
        fn = KINDS.get(k)
        if fn:
            fn(r, spec.get("text", ""))
            r.rotation_euler.z = math.radians(-18)
            r.rotation_euler.x = math.radians(-6)
    return r
