"""Room: an indoor set open toward -Y (camera side), 14 x 12 m. spec = {"type": "room", "theme": "...", "at": [ox, oy]}.
Themes: bedroom livingroom kitchen office store restaurant hospital gym lab bank jail castle.
STANDING SPOTS (relative to at): characters stand around (ox, oy+0.5) facing the camera (rot 0); keep y < oy-3 free for cameras.
Furniture sits at y >= oy+2.4 (back) and x = +-5 (sides).
"""
import bpy
from __main__ import LAMPS, box, hexrgb, link, mat, prim, tex_mat, text, ground_mat

THEMES = {
    "bedroom": ("#cfe3f5", "#b98b5e"), "livingroom": ("#f0dcc0", "#a9774a"), "kitchen": ("#f6efe0", "#d9d2c3"), "office": ("#e6ebf2", "#8c96a6"),
    "store": ("#f7e9c8", "#c9c2b0"), "restaurant": ("#8e2f2f", "#6b4a32"), "hospital": ("#eef6f8", "#cfdde2"), "gym": ("#2f3b4f", "#4a4f57"),
    "lab": ("#dfe9ef", "#b9c3cc"), "bank": ("#e8dcc0", "#7b6a52"), "jail": ("#8d8f94", "#5b5d63"), "castle": ("#9a9aa6", "#6f6f7a"),
}


def table(x, y, w=1.6, d=1.0, h=0.78, col="#8b5a2b"):
    box("tabletop", (w, d, 0.07), (x, y, h), col, 0.015)
    for lx in (-1, 1):
        for ly in (-1, 1):
            box("tleg", (0.07, 0.07, h), (x + lx * (w / 2 - 0.08), y + ly * (d / 2 - 0.08), h / 2), "#5b3a1e", 0)


def chair(x, y, col="#b5651d", rot=0):
    box("seat", (0.5, 0.5, 0.06), (x, y, 0.48), col, 0.02)
    box("back", (0.5, 0.06, 0.5), (x, y + (0.22 if rot == 0 else -0.22), 0.75), col, 0.02)
    for lx in (-1, 1):
        for ly in (-1, 1):
            box("cleg", (0.05, 0.05, 0.46), (x + lx * 0.2, y + ly * 0.2, 0.23), "#3b2a20", 0)


def shelf(x, y, w=2.2, rows=4, h=2.2, items=True, col="#8b5a2b"):
    box("shelf_back", (w, 0.08, h), (x, y + 0.3, h / 2), col, 0.01)
    for r in range(rows + 1):
        box("shelf_board", (w, 0.6, 0.06), (x, y, 0.05 + r * (h - 0.05) / rows), col, 0.01)
    if items:
        cols = ["#e63946", "#2a9d8f", "#f4a261", "#3a86ff", "#ffd166", "#8338ec"]
        for r in range(rows):
            for k in range(int(w / 0.4)):
                box("item", (0.28, 0.3, 0.3 + 0.1 * ((k + r) % 3)), (x - w / 2 + 0.3 + k * 0.4, y, 0.2 + r * (h - 0.05) / rows + 0.15), cols[(k * 2 + r) % 6], 0.02)


def bed(x, y):
    box("bedframe", (2.0, 2.6, 0.4), (x, y, 0.25), "#6b4226", 0.03)
    box("mattress", (1.9, 2.5, 0.3), (x, y, 0.55), "#ffffff", 0.08)
    box("blanket", (1.95, 1.6, 0.25), (x, y - 0.4, 0.72), tex_mat("stripes", "#3a86ff", 5, 0.1), 0.06)
    box("pillow", (1.2, 0.5, 0.18), (x, y + 1.0, 0.8), "#ffe9c7", 0.08)
    box("headboard", (2.1, 0.12, 1.0), (x, y + 1.3, 0.7), "#6b4226", 0.03)


def sofa(x, y, col="#c1121f"):
    box("sofabase", (2.6, 1.0, 0.45), (x, y, 0.3), col, 0.1)
    box("sofaback", (2.6, 0.3, 0.8), (x, y + 0.45, 0.75), col, 0.1)
    for s in (-1, 1):
        box("sofaarm", (0.3, 1.0, 0.65), (x + s * 1.15, y, 0.5), col, 0.1)
    for s in (-0.6, 0.6):
        box("cushion", (1.0, 0.8, 0.2), (x + s, y - 0.05, 0.6), "#e86a6a", 0.08)


def window(x, y, z=2.6, w=1.8, h=1.5):
    box("win", (w, 0.08, h), (x, y, z), mat("#bfe3ff", 0.1, 0.5), 0.02)
    box("winframe", (w + 0.15, 0.06, h + 0.15), (x, y + 0.03, z), "#ffffff", 0.01)
    box("winbar", (0.05, 0.1, h), (x, y - 0.02, z), "#ffffff", 0)
    box("winbar2", (w, 0.1, 0.05), (x, y - 0.02, z), "#ffffff", 0)


def computer(x, y, z):
    box("screen", (0.7, 0.05, 0.45), (x, y, z + 0.4), "#10141f", 0.02)
    box("screenglow", (0.62, 0.02, 0.38), (x, y - 0.03, z + 0.4), mat("#6ec1ff", 0.3, 1.2), 0.01)
    box("keyb", (0.6, 0.22, 0.03), (x, y - 0.4, z + 0.02), "#222831", 0.01)


def furnish(t, ox, oy):
    if t == "bedroom":
        bed(ox - 4.2, oy + 3.6); box("nightstand", (0.6, 0.5, 0.55), (ox - 2.7, oy + 4.8, 0.3), "#8b5a2b", 0.02)
        prim("cyl", "lampbase", (ox - 2.7, oy + 4.8, 0.7), "#ffd166", radius=0.1, depth=0.25); prim("cone", "lampshade", (ox - 2.7, oy + 4.8, 0.98), "#ffe9a8", radius1=0.24, radius2=0.12, depth=0.28)
        box("desk", (1.8, 0.8, 0.75), (ox + 3.4, oy + 4.9, 0.4), "#a9774a", 0.02); computer(ox + 3.4, oy + 5.0, 0.78); chair(ox + 3.4, oy + 3.9, "#3a86ff", 1)
        window(ox, oy + 5.9); box("rug", (3.4, 2.4, 0.02), (ox + 0.3, oy + 1.2, 0.12), tex_mat("stripes", "#ff9ec4", 3, 0.05), 0.0)
        for k, c in enumerate(["#ef476f", "#06d6a0", "#ffd166"]): box("poster", (0.8, 0.04, 1.1), (ox + 2.4 + k * 1.0, oy + 5.82, 3.3), c, 0.01)
    elif t == "livingroom":
        sofa(ox, oy + 4.2); box("tvstand", (2.4, 0.5, 0.5), (ox - 4.8, oy + 3.0, 0.3), "#3b2a20", 0.02)
        box("tv", (0.1, 2.0, 1.2), (ox - 4.85, oy + 3.0, 1.2), "#0d0f14", 0.03); box("tvglow", (0.04, 1.85, 1.05), (ox - 4.78, oy + 3.0, 1.2), mat("#7ac8ff", 0.3, 0.8), 0.01)
        table(ox, oy + 1.6, 1.8, 0.9, 0.4, "#7a4b2a"); box("rug", (4.4, 3.0, 0.02), (ox, oy + 1.8, 0.12), tex_mat("dots", "#7aa6c9", 3, 0.05), 0.0)
        window(ox + 4.0, oy + 5.9); prim("cyl", "pot", (ox + 5.6, oy + 4.8, 0.3), "#b5651d", radius=0.3, depth=0.6); prim("ico", "plant", (ox + 5.6, oy + 4.8, 1.0), "#2f9e44", subdivisions=2, radius=0.6)
    elif t == "kitchen":
        box("counter", (7, 0.8, 0.95), (ox, oy + 5.3, 0.48), "#f2f2f2", 0.02); box("counttop", (7, 0.9, 0.06), (ox, oy + 5.3, 0.96), "#3b3b44", 0.01)
        box("cabinets", (7, 0.45, 1.1), (ox, oy + 5.75, 3.2), "#c9a227", 0.03); box("fridge", (1.2, 1.0, 2.5), (ox + 5.2, oy + 4.8, 1.25), "#e8eef2", 0.06)
        prim("cyl", "pot1", (ox - 1.0, oy + 5.2, 1.15), "#9aa0a6", radius=0.25, depth=0.3); table(ox, oy + 2.2, 2.2, 1.2, 0.78, "#d9a066")
        for s in (-1, 1): chair(ox + s * 1.4, oy + 2.2, "#c0392b")
        box("fruitbowl", (0.4, 0.4, 0.12), (ox, oy + 2.2, 0.86), "#ffd166", 0.05)
    elif t == "office":
        for k in range(3):
            x = ox - 4 + k * 4; box("desk", (2.0, 0.9, 0.75), (x, oy + 3.4, 0.4), "#9aa7b8", 0.02); computer(x, oy + 3.6, 0.78); chair(x, oy + 2.4, "#2d3a4f", 1)
        box("whiteboard", (4, 0.08, 1.8), (ox, oy + 5.85, 2.6), "#ffffff", 0.02); text("Q4 GOALS", (ox - 1.2, oy + 5.78, 2.9), 0.3, "#d62828", extrude=0.0)
        shelf(ox + 5.3, oy + 5.2, 1.8, 3, 2.0, True, "#6c7a89"); window(ox - 5.6, oy + 5.9)
    elif t == "store":
        for k in range(3): shelf(ox - 4 + k * 4, oy + 5.0, 3.2, 4, 2.2)
        box("regcounter", (3.0, 0.9, 1.0), (ox + 3.0, oy + 1.8, 0.5), "#8b5a2b", 0.03); box("register", (0.5, 0.4, 0.35), (ox + 3.0, oy + 1.8, 1.2), "#2b2d42", 0.03)
        text("OPEN", (ox + 5.2, oy + 5.7, 3.6), 0.5, "#ff3b3b", extrude=0.0, emit=2.0); box("awning", (14, 0.5, 0.5), (ox, oy + 5.7, 4.3), tex_mat("stripes", "#e63946", 6, 0.05), 0.02)
    elif t == "restaurant":
        for k in range(3):
            for r in range(2):
                x = ox - 4.2 + k * 4.2; y = oy + 1.2 + r * 2.6; table(x, y, 1.2, 1.2, 0.76, "#f5f0e6")
                chair(x - 0.9, y, "#8e2f2f", 1); chair(x + 0.9, y, "#8e2f2f", 1); prim("sphere", "candle", (x, y, 0.88), mat("#ffd166", 0.3, 2.0), radius=0.05)
        box("bar", (6, 0.9, 1.1), (ox, oy + 5.2, 0.55), "#3b2a20", 0.03); box("menu", (2, 0.06, 1.0), (ox, oy + 5.85, 3.0), "#1b1b1b", 0.02); text("MENU", (ox - 0.5, oy + 5.78, 3.1), 0.35, "#ffd166", extrude=0.0)
    elif t == "hospital":
        for k in range(2):
            x = ox - 3.5 + k * 4.5; box("hbed", (1.1, 2.2, 0.5), (x, oy + 4.2, 0.5), "#f4f4f4", 0.05); box("hbedtop", (1.0, 1.6, 0.2), (x, oy + 4.5, 0.8), "#a8d8ea", 0.06); box("hpillow", (0.7, 0.35, 0.14), (x, oy + 5.0, 0.95), "#ffffff", 0.06)
            box("monitor", (0.5, 0.1, 0.4), (x + 0.9, oy + 5.3, 1.6), "#10141f", 0.02); box("pulse", (0.42, 0.02, 0.28), (x + 0.9, oy + 5.23, 1.6), mat("#3dff8f", 0.3, 1.5), 0.0)
        box("redcross", (0.9, 0.05, 0.3), (ox, oy + 5.85, 3.6), "#e63946", 0.0); box("redcross2", (0.3, 0.05, 0.9), (ox, oy + 5.85, 3.6), "#e63946", 0.0)
        box("curtain", (3, 0.06, 2.6), (ox + 2.2, oy + 3.0, 1.5), tex_mat("plain", "#9fd8e0", 4, 0.1), 0.02)
    elif t == "gym":
        box("mirror", (8, 0.06, 2.4), (ox, oy + 5.85, 2.1), mat("#cfe8ff", 0.05, 0.4), 0.02)
        for k in range(3):
            x = ox - 3 + k * 3; box("bench", (1.8, 0.5, 0.4), (x, oy + 3.4, 0.25), "#222831", 0.04); box("bar", (2.4, 0.06, 0.06), (x, oy + 3.4, 1.0), "#cfd3d8", 0.0)
            for s in (-1, 1): prim("cyl", "plate", (x + s * 1.1, oy + 3.4, 1.0), "#e63946", rot=(0, 90, 0), radius=0.3, depth=0.1)
        box("mat", (5, 3, 0.04), (ox - 1, oy + 0.6, 0.13), "#3a86ff", 0.01)
        for k in range(4): prim("cyl", "dumbbell", (ox + 4.8, oy + 3.0 + k * 0.5, 0.3), "#555b66", rot=(0, 90, 0), radius=0.12, depth=0.5)
    elif t == "lab":
        for k in range(2):
            x = ox - 3 + k * 6; box("bench", (4, 1.2, 0.95), (x, oy + 4.0, 0.48), "#e8eef2", 0.02); box("benchtop", (4.1, 1.3, 0.05), (x, oy + 4.0, 0.97), "#2b2d42", 0.01)
            for j, c in enumerate(["#80ed99", "#ff5d8f", "#4cc9f0", "#ffd166"]):
                prim("cyl", "beaker", (x - 1.3 + j * 0.8, oy + 4.0, 1.25), mat(c, 0.1, 0.5, 0.85), radius=0.15, depth=0.5); prim("sphere", "flaskbulb", (x - 1.3 + j * 0.8, oy + 4.0, 1.6), mat(c, 0.1, 0.5), radius=0.1)
        box("labboard", (4, 0.08, 2.0), (ox, oy + 5.85, 2.6), "#24463a", 0.02); text("H2O + X = ?", (ox - 1.4, oy + 5.78, 2.7), 0.3, "#f5f5f5", extrude=0.0)
    elif t == "bank":
        box("bankcounter", (9, 0.9, 1.1), (ox, oy + 3.4, 0.55), "#6b4a2b", 0.03); box("glass", (9, 0.05, 1.2), (ox, oy + 3.5, 1.7), mat("#d8f0ff", 0.05, 0.3, 0.35), 0.0)
        prim("cyl", "vault", (ox, oy + 5.8, 2.0), "#9aa0a6", rot=(90, 0, 0), radius=1.5, depth=0.3); prim("cyl", "vaultwheel", (ox, oy + 5.6, 2.0), "#cfd3d8", rot=(90, 0, 0), radius=0.5, depth=0.12)
        text("BANK", (ox - 1.0, oy + 5.7, 4.2), 0.7, "#c9a227", extrude=0.04)
        for k in range(3): box("moneybag", (0.5, 0.5, 0.55), (ox - 4.6 + k * 0.7, oy + 2.0, 0.3), "#7a6a3a", 0.18)
    elif t == "jail":
        for k in range(15): box("bar", (0.08, 0.08, 4.4), (ox - 4.5 + k * 0.65, oy + 3.0, 2.2), "#2b2b30", 0.0)
        box("crossbar", (9.5, 0.08, 0.08), (ox, oy + 3.0, 1.4), "#2b2b30", 0); box("crossbar2", (9.5, 0.08, 0.08), (ox, oy + 3.0, 3.6), "#2b2b30", 0)
        box("cot", (2.2, 0.9, 0.4), (ox + 3.4, oy + 5.0, 0.3), "#7a6a52", 0.03); box("cotmat", (2.1, 0.85, 0.12), (ox + 3.4, oy + 5.0, 0.55), "#9aa0a6", 0.05)
        box("celldoor", (1.0, 0.08, 2.6), (ox - 2.6, oy + 3.0, 1.3), mat("#1a1a20", 0.6), 0.0)
        box("cellwin", (0.8, 0.06, 0.6), (ox - 3.0, oy + 5.8, 3.4), mat("#fff2b8", 0.2, 1.4), 0.0)
    elif t == "castle":
        for s in (-1, 1):
            for k in range(3):
                box("col", (0.8, 0.8, 4.6), (ox + s * (3.5 + 1.2 * 0) , oy + 1.0 + k * 2.2, 2.3), "#b4b4c0", 0.06)
        box("carpet", (2.4, 9, 0.03), (ox, oy + 1.5, 0.12), "#a4161a", 0.0)
        box("throne", (1.4, 1.0, 2.6), (ox, oy + 5.0, 1.3), "#c9a227", 0.08); box("thronecushion", (1.0, 0.7, 0.3), (ox, oy + 4.9, 0.9), "#a4161a", 0.06)
        for s in (-1, 1): box("banner", (0.9, 0.05, 2.4), (ox + s * 3.0, oy + 5.85, 3.1), "#a4161a", 0.02)
        prim("cyl", "torch", (ox - 4.8, oy + 5.7, 2.6), "#6b4226", radius=0.06, depth=0.8); prim("sphere", "flame", (ox - 4.8, oy + 5.7, 3.1), mat("#ff9f1c", 0.3, 4.0), radius=0.14)


def build(spec):
    ox, oy = spec["at"][0], spec["at"][1]; t = spec.get("theme", "livingroom"); wc, fc = THEMES.get(t, THEMES["livingroom"])
    box("floor", (14, 12, 0.1), (ox, oy, 0.05), ground_mat(fc, 5, 0.1), 0)
    if t in ("kitchen", "hospital", "bank", "lab", "gym", "store"):
        box("tiles", (14, 12, 0.01), (ox, oy, 0.105), tex_mat("bricks", fc, 0.3, 0.04), 0)
    box("backwall", (14, 0.3, 5), (ox, oy + 6, 2.5), tex_mat("plain", wc, 1, 0.04), 0)
    for sx in (-1, 1):
        box("sidewall", (0.3, 12, 5), (ox + sx * 7, oy, 2.5), tex_mat("plain", wc, 1, 0.04), 0)
    box("skirting", (14, 0.34, 0.25), (ox, oy + 5.98, 0.13), "#ffffff" if t not in ("jail", "castle", "gym") else "#44464c", 0.01)
    furnish(t, ox, oy)
    L = bpy.data.lights.new("roomlight", "AREA"); L.energy = 320; L.size = 9; L.color = hexrgb("#fff1d6" if t not in ("jail", "gym") else "#dfe6ff")[:3]
    lo = link(bpy.data.objects.new("roomlight", L)); lo.location = (ox, oy + 1, 4.8); LAMPS.append(L)
