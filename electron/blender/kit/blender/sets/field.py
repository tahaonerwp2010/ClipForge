"""Field: an outdoor set with its own ground. spec = {"type": "field", "theme": "...", "at": [ox, oy]}.
Themes: park beach farm mountain desert snow rooftop ship cave space underwater volcano stadium carnival graveyard spooky.
STANDING SPOTS: characters stand around (ox, oy+0.5) facing the camera (rot 0); cameras stay at y < oy-3. Scenery is behind y = oy+3.
"""
import math
import random

import bpy
from __main__ import LAMPS, box, bush, ground_mat, hexrgb, link, mat, prim, tex_mat, text, tree

GROUND = {"park": "#62b84a", "beach": "#f0d9a0", "farm": "#7bbf4a", "mountain": "#6f7f5a", "desert": "#e6b86a", "snow": "#f3f8ff", "rooftop": "#6c7380",
          "ship": "#8a5a32", "cave": "#4a4046", "space": "#2b2f4a", "underwater": "#e8d29a", "volcano": "#2f2523", "stadium": "#3f9a3a", "carnival": "#c9a66b",
          "graveyard": "#3f4a38", "spooky": "#35402f"}


def pine(x, y, s=1.0, snow=False):
    box("ptrunk", (0.3 * s, 0.3 * s, 1.0 * s), (x, y, 0.5 * s), "#5a3a22", 0.03)
    for k in range(3):
        prim("cone", "pinecone", (x, y, (1.2 + k * 0.9) * s), "#ffffff" if snow and k == 2 else "#1f6b3a", radius1=(1.1 - k * 0.28) * s, radius2=0.05, depth=1.2 * s, vertices=12)


def rock(x, y, s=1.0, col="#7a7a80"):
    prim("ico", "rock", (x, y, 0.3 * s), ground_mat(col, 3, 0.2), subdivisions=1, radius=0.6 * s, scale=(1.3, 1, 0.75))


def tomb(x, y, s=1.0, rot=0):
    box("tomb", (0.8 * s, 0.2 * s, 1.1 * s), (x, y, 0.55 * s), "#9a9aa0", 0.1); prim("cyl", "tombtop", (x, y, 1.1 * s), "#9a9aa0", rot=(90, 0, 0), radius=0.4 * s, depth=0.2 * s)
    box("tombmound", (0.8 * s, 1.4 * s, 0.15), (x, y + 0.8 * s, 0.1), "#4a3a2a", 0.06)


def build(spec):
    ox, oy = spec["at"][0], spec["at"][1]; t = spec.get("theme", "park"); R = random.Random(sum(map(ord, t)))
    box("fieldground", (70, 50, 0.06), (ox, oy + 8, 0.03), ground_mat(GROUND.get(t, "#62b84a"), 0.5, 0.14), 0)
    if t == "park":
        box("path", (3, 40, 0.02), (ox, oy + 8, 0.07), "#d8c9a8", 0.0)
        for k in range(10): tree(ox + R.choice([-1, 1]) * R.uniform(5, 14), oy + R.uniform(3, 16), R.uniform(1.0, 1.5))
        for s in (-1, 1): box("bench", (1.8, 0.5, 0.1), (ox + s * 3.2, oy + 3.5, 0.55), "#8b5a2b", 0.02); box("benchback", (1.8, 0.08, 0.5), (ox + s * 3.2, oy + 3.8, 0.85), "#8b5a2b", 0.02)
        for k in range(6): bush(ox + R.uniform(-9, 9), oy + R.uniform(4, 10), 0.9)
        prim("cyl", "fountainbase", (ox + 6.5, oy + 7, 0.3), "#b8c0c8", radius=1.6, depth=0.5); prim("cyl", "fountainwater", (ox + 6.5, oy + 7, 0.55), mat("#6ec1ff", 0.1, 0.3), radius=1.35, depth=0.1)
    elif t == "beach":
        box("sea", (70, 24, 0.1), (ox, oy + 24, 0.06), mat("#2ec4f0", 0.1, 0.25), 0); box("foam", (70, 0.8, 0.12), (ox, oy + 12.2, 0.08), "#ffffff", 0.0)
        for k in range(3):
            x = ox - 5 + k * 5.5; box("palmtrunk", (0.3, 0.3, 4), (x, oy + 6.0 + k, 2.0), "#8b5a2b", 0.06)
            for j in range(6): prim("cone", "palmleaf", (x + math.cos(j) * 0.9, oy + 6.0 + k + math.sin(j) * 0.9, 4.0), "#2f9e44", rot=(math.sin(j) * 70, math.cos(j) * 70, 0), radius1=0.25, radius2=0.02, depth=1.8)
        for k in range(2):
            x = ox + 3 + k * 3; box("umbpole", (0.06, 0.06, 2.2), (x, oy + 4.5, 1.1), "#eee", 0); prim("cone", "umbrella", (x, oy + 4.5, 2.3), ["#e63946", "#ffd23f"][k], radius1=1.3, radius2=0.05, depth=0.5, vertices=16)
            box("towel", (1.4, 2.0, 0.03), (x, oy + 3.2, 0.09), tex_mat("stripes", "#3a86ff", 5, 0.0), 0)
        for k in range(5): rock(ox + R.uniform(-9, 9), oy + R.uniform(8, 11), 0.4, "#c9b48a")
    elif t == "farm":
        box("barnbody", (6, 4.5, 3.4), (ox - 6, oy + 9, 1.7), "#a4161a", 0.04); prim("cone", "barnroof", (ox - 6, oy + 9, 4.1), "#6b3f2a", radius1=3.4, radius2=0.2, depth=1.6, vertices=4, rot=(0, 0, 45))
        box("barndoor", (1.8, 0.06, 2.4), (ox - 6, oy + 6.7, 1.2), "#f5f5f5", 0.02)
        for k in range(22): box("fencepost", (0.1, 0.1, 1.0), (ox - 10 + k * 0.95, oy + 5.0, 0.5), "#8b5a2b", 0); box("fencerail", (21, 0.06, 0.08), (ox, oy + 5.0, 0.8), "#8b5a2b", 0)
        for k in range(4): prim("cyl", "hay", (ox + 3 + k * 1.8, oy + 7.5 + (k % 2), 0.55), "#d9b44a", radius=0.6, depth=0.9)
        for k in range(5): tree(ox + R.uniform(2, 14), oy + R.uniform(10, 15), 1.1)
        box("crops", (10, 3, 0.4), (ox + 4, oy + 12, 0.2), tex_mat("stripes", "#4ea345", 6, 0.0), 0)
    elif t == "mountain":
        for k in range(7):
            x = ox - 18 + k * 6 + R.uniform(-1, 1); s = R.uniform(1.0, 1.8); prim("cone", "mount", (x, oy + 24 + R.uniform(0, 6), 5 * s), tex_mat("plain", "#7d8b6a", 2, 0.4), radius1=7 * s, radius2=0.2, depth=10 * s, vertices=7)
            prim("cone", "snowcap", (x, oy + 24, 8.6 * s), "#ffffff", radius1=2.2 * s, radius2=0.2, depth=3.3 * s, vertices=7)
        for k in range(10): rock(ox + R.uniform(-10, 10), oy + R.uniform(2, 14), R.uniform(0.6, 1.6))
        for k in range(8): pine(ox + R.uniform(-12, 12), oy + R.uniform(6, 16), R.uniform(1.0, 1.6))
    elif t == "desert":
        for k in range(5): prim("ico", "dune", (ox - 16 + k * 8, oy + 20 + R.uniform(0, 6), 0), ground_mat("#dba95a", 0.6, 0.1), subdivisions=3, radius=8, scale=(1.4, 1, 0.35))
        for k in range(6):
            x = ox + R.uniform(-10, 10); y = oy + R.uniform(5, 14); box("cactus", (0.45, 0.45, 2.2), (x, y, 1.1), "#2f8a3a", 0.18); box("cactusarm", (0.9, 0.3, 0.3), (x + 0.5, y, 1.3), "#2f8a3a", 0.1); box("cactusarm2", (0.3, 0.3, 0.8), (x + 0.9, y, 1.6), "#2f8a3a", 0.1)
        for k in range(6): rock(ox + R.uniform(-10, 10), oy + R.uniform(3, 12), 0.7, "#a67c52")
        prim("sphere", "sun", (ox + 10, oy + 40, 22), mat("#fff2b8", 1.0, 4.0), radius=3)
    elif t == "snow":
        for k in range(12): pine(ox + R.uniform(-13, 13), oy + R.uniform(5, 16), R.uniform(1.0, 1.7), True)
        prim("sphere", "snowman1", (ox + 5, oy + 3.8, 0.7), "#ffffff", radius=0.75); prim("sphere", "snowman2", (ox + 5, oy + 3.8, 1.6), "#ffffff", radius=0.55); prim("sphere", "snowman3", (ox + 5, oy + 3.8, 2.25), "#ffffff", radius=0.38)
        prim("cone", "carrot", (ox + 5, oy + 3.4, 2.25), "#ff8c1a", rot=(90, 0, 0), radius1=0.06, radius2=0.0, depth=0.3)
        for k in range(9): prim("ico", "snowmound", (ox + R.uniform(-12, 12), oy + R.uniform(3, 14), 0.1), "#ffffff", subdivisions=2, radius=R.uniform(0.7, 1.5), scale=(1.4, 1, 0.45))
    elif t == "rooftop":
        box("roof", (44, 28, 0.5), (ox, oy + 4, 0.25), ground_mat("#7a8190", 1, 0.1), 0)
        box("parapetback", (44, 0.4, 1.0), (ox, oy + 17.5, 0.9), "#8a909c", 0.02)
        for s in (-1, 1): box("parapetside", (0.4, 28, 1.0), (ox + s * 22, oy + 4, 0.9), "#8a909c", 0.02)
        TW = []
        for k in range(14):
            w_, d_, h_ = R.uniform(3, 6), R.uniform(3, 6), R.uniform(8, 26); x_, y_ = ox - 40 + k * 6.5, oy + R.uniform(30, 50); TW.append((x_, y_, w_, d_, h_))
            box("tower", (w_, d_, h_), (x_, y_, h_ / 2 - 3), tex_mat("bricks", R.choice(["#9aa7b8", "#b8a89a", "#8d99ae"]), 2, 0.1), 0.0)
        prim("cyl", "watertank", (ox + 5, oy + 6, 1.8), "#8b5a2b", radius=1.1, depth=2.5); box("vent", (1.4, 1.4, 1.0), (ox - 5, oy + 6, 1.0), "#c4c9d0", 0.05); box("door", (1.4, 0.2, 2.2), (ox, oy + 8.2, 1.6), "#3a4a5e", 0.03)
        # a lived-in roof: edge trim, tiles, AC units, pipes, a stairwell hut with a door and a light, crates, antenna, lit windows in the skyline
        for k in range(22): box("roofline", (0.1, 26, 0.02), (ox - 21 + k * 2.0, oy + 4, 0.52), "#656c7a", 0.0)
        for k in range(13): box("roofline2", (42, 0.1, 0.02), (ox, oy - 8 + k * 2.0, 0.52), "#656c7a", 0.0)
        for k in range(3):
            x = ox - 6.2 + k * 1.9; box("acunit", (1.5, 1.1, 0.9), (x, oy + 7.2, 0.95), "#cfd5dc", 0.06); prim("cyl", "acfan", (x, oy + 7.2, 1.42), "#4a505a", radius=0.42, depth=0.06)
        box("pipe", (0.18, 5.0, 0.18), (ox - 6.7, oy + 4.6, 0.75), "#8a6a4a", 0.04); box("pipe2", (6.0, 0.18, 0.18), (ox - 3.7, oy + 7.2 + 0.7, 0.75), "#8a6a4a", 0.04)
        box("hut", (3.2, 2.6, 2.6), (ox + 2.2, oy + 8.8, 1.8), "#a8aeb8", 0.04); box("hutroof", (3.5, 2.9, 0.2), (ox + 2.2, oy + 8.8, 3.2), "#5a606c", 0.03)
        box("hutdoor", (1.1, 0.08, 2.0), (ox + 2.2, oy + 7.46, 1.5), "#3a4a5e", 0.02); box("hutlamp", (0.3, 0.2, 0.2), (ox + 2.2, oy + 7.4, 2.7), "#ffe9a0", 0.03)
        for k in range(3): box("crate", (0.9, 0.9, 0.9), (ox + 6.0 - (k % 2) * 0.4, oy + 3.6 + k * 1.0, 0.95), "#9a6b3c", 0.03)
        box("antenna", (0.12, 0.12, 5.5), (ox + 7.0, oy + 9.2, 3.2), "#6a707a", 0); box("antennabar", (1.6, 0.1, 0.1), (ox + 7.0, oy + 9.2, 5.4), "#6a707a", 0); box("antennabar2", (1.1, 0.1, 0.1), (ox + 7.0, oy + 9.2, 4.7), "#6a707a", 0)
        for (x_, y_, w_, d_, h_) in TW:                       # glowing windows on the skyline
            for r_ in range(int(h_ // 2.4)):
                for c_ in range(max(1, int(w_ // 1.5))):
                    if R.random() < 0.55:
                        box("win", (0.7, 0.12, 0.9), (x_ - w_ / 2 + 0.9 + c_ * 1.5, y_ - d_ / 2 - 0.08, 0.2 + r_ * 2.4), "#ffe6a0", 0.0)
    elif t == "ship":
        box("deck", (16, 18, 0.4), (ox, oy + 6, 0.2), tex_mat("stripes", "#9a6b3c", 14, 0.0), 0); box("sea", (80, 60, 0.1), (ox, oy + 8, -0.4), mat("#1c7fb5", 0.1, 0.15), 0)
        for s in (-1, 1): box("rail", (0.15, 18, 0.9), (ox + s * 8, oy + 6, 0.9), "#f5f5f5", 0.03)
        box("mast", (0.35, 0.35, 11), (ox, oy + 9, 5.5), "#6b4226", 0.05); box("sail", (5, 0.1, 6), (ox, oy + 8.8, 7), "#f5f1e0", 0.05); box("helm", (2.0, 1.4, 1.0), (ox + 4, oy + 12, 0.9), "#6b4226", 0.04)
        prim("torus", "wheel", (ox + 4, oy + 11.2, 1.5), "#8b5a2b", rot=(90, 0, 0), major_radius=0.5, minor_radius=0.06)
        for k in range(4): prim("cyl", "barrel", (ox - 5 + k * 0.9, oy + 8, 0.7), "#7a4b2a", radius=0.38, depth=0.9)
    elif t == "cave":
        box("cavefloor", (30, 24, 0.1), (ox, oy + 5, 0.05), ground_mat("#4a4046", 1, 0.2), 0)
        for k in range(18): prim("ico", "cavewall", (ox + R.uniform(-13, 13), oy + R.choice([9, 10, 11]) + R.uniform(0, 3), R.uniform(0, 4)), ground_mat("#5a4f56", 2, 0.25), subdivisions=1, radius=R.uniform(1.4, 2.6))
        for k in range(8): prim("cone", "stalactite", (ox + R.uniform(-9, 9), oy + R.uniform(2, 9), 5.2), "#6b5f66", radius1=0.4, radius2=0.02, depth=2.0, rot=(180, 0, 0))
        for k in range(6): prim("ico", "crystal", (ox + R.uniform(-8, 8), oy + R.uniform(4, 9), 0.5), mat(R.choice(["#7df9ff", "#c77dff", "#80ed99"]), 0.1, 1.6), subdivisions=1, radius=0.35, scale=(0.6, 0.6, 1.6))
    elif t == "space":
        box("platform", (16, 14, 0.5), (ox, oy + 4, 0.25), mat("#c9ced6", 0.4, 0.0), 0.03)
        for k in range(120): prim("ico", "star", (ox + R.uniform(-50, 50), oy + R.uniform(24, 60), R.uniform(0, 45)), mat("#ffffff", 1.0, 4.0), subdivisions=1, radius=0.12)
        prim("sphere", "planet", (ox + 12, oy + 40, 18), tex_mat("stripes", "#e07a3c", 3, 0.0), radius=7); prim("torus", "ring", (ox + 12, oy + 40, 18), "#f0c27b", rot=(70, 0, 0), major_radius=10, minor_radius=0.3)
        prim("sphere", "earth", (ox - 18, oy + 55, 26), tex_mat("dots", "#2f7de1", 6, 0.0), radius=5)
        for k in range(5): box("light", (0.3, 0.3, 0.2), (ox - 6 + k * 3, oy - 2, 0.6), mat("#6ec1ff", 0.3, 2.5), 0.02)
    elif t == "underwater":
        for k in range(14):
            x = ox + R.uniform(-12, 12); y = oy + R.uniform(3, 16); c = R.choice(["#ff6b8b", "#ffb703", "#c77dff"])
            for j in range(3): prim("cone", "coral", (x + j * 0.3, y, 0.7), c, radius1=0.25, radius2=0.04, depth=1.4 + j * 0.3, rot=(0, (j - 1) * 14, 0))
        for k in range(12): prim("ico", "bubble", (ox + R.uniform(-6, 6), oy + R.uniform(2, 8), R.uniform(0.5, 6)), mat("#dff6ff", 0.05, 0.6, 0.45), subdivisions=1, radius=R.uniform(0.08, 0.2))
        for k in range(5):
            x = ox + R.uniform(-10, 10); y = oy + R.uniform(6, 14); z = R.uniform(1.5, 4.5); prim("ico", "fish", (x, y, z), mat(R.choice(["#ff9f1c", "#2ec4b6", "#ffd23f"]), 0.4), subdivisions=1, radius=0.35, scale=(1.4, 0.4, 0.8)); prim("cone", "fishtail", (x + 0.5, y, z), "#ff9f1c", rot=(0, 90, 0), radius1=0.01, radius2=0.25, depth=0.3)
        box("watercol", (70, 0.1, 30), (ox, oy + 30, 12), mat("#1478a8", 0.1, 0.4), 0)
        for k in range(4): rock(ox + R.uniform(-9, 9), oy + R.uniform(3, 12), 0.9, "#6f7f8a")
    elif t == "volcano":
        prim("cone", "volc", (ox, oy + 26, 7), tex_mat("plain", "#3a2b28", 2, 0.4), radius1=16, radius2=3, depth=14, vertices=12)
        prim("sphere", "lavapool", (ox, oy + 26, 13.8), mat("#ff5a1f", 0.3, 5.0), radius=3, scale=(1, 1, 0.2))
        for k in range(10): prim("ico", "ember", (ox + R.uniform(-6, 6), oy + R.uniform(24, 28), R.uniform(15, 24)), mat("#ff9f1c", 0.3, 4.0), subdivisions=1, radius=0.2)
        for k in range(6): box("lavariver", (0.9, R.uniform(4, 9), 0.05), (ox + R.uniform(-8, 8), oy + R.uniform(8, 16), 0.08), mat("#ff5a1f", 0.3, 3.0), 0)
        for k in range(12): rock(ox + R.uniform(-12, 12), oy + R.uniform(3, 12), R.uniform(0.5, 1.5), "#3b3235")
    elif t == "stadium":
        box("pitchlines", (22, 0.12, 0.02), (ox, oy + 3, 0.09), "#ffffff", 0); box("pitchlines2", (0.12, 12, 0.02), (ox, oy + 3, 0.09), "#ffffff", 0)
        for s in (-1, 1):
            box("goalpost", (0.12, 0.12, 2.4), (ox + s * 10, oy + 3, 1.2), "#ffffff", 0); box("goalbar", (0.12, 3.6, 0.12), (ox + s * 10, oy + 3, 2.4), "#ffffff", 0)
        for r in range(6): box("stand", (36, 1.2, 0.9), (ox, oy + 12 + r * 1.2, 0.5 + r * 0.9), tex_mat("dots", R.choice(["#e63946", "#3a86ff"]), 14, 0.0), 0.0)
        for k in range(4): box("lightpole", (0.3, 0.3, 9), (ox - 12 + k * 8, oy + 20, 4.5), "#8a8f98", 0); box("lightbank", (2.0, 0.3, 1.0), (ox - 12 + k * 8, oy + 20, 9.2), mat("#fff8d6", 0.3, 3.0), 0)
        prim("ico", "ball", (ox + 1, oy + 0.3, 0.25), "#ffffff", subdivisions=2, radius=0.25)
    elif t == "carnival":
        for k in range(3):
            x = ox - 6 + k * 6; prim("cone", "tentroof", (x, oy + 9, 3.6), ["#e63946", "#ffd23f", "#3a86ff"][k], radius1=2.6, radius2=0.1, depth=2.4, vertices=8); prim("cyl", "tent", (x, oy + 9, 1.2), tex_mat("stripes", "#ffffff", 8, 0.0), radius=2.4, depth=2.4, vertices=16)
        prim("torus", "ferris", (ox + 9, oy + 16, 7), "#e8e8ee", rot=(90, 0, 0), major_radius=6, minor_radius=0.2)
        for k in range(8): a = k / 8 * 6.283; prim("sphere", "gondola", (ox + 9 + math.cos(a) * 6, oy + 15.5, 7 + math.sin(a) * 6), ["#ef476f", "#ffd166", "#06d6a0", "#118ab2"][k % 4], radius=0.45)
        box("ferristand", (0.4, 0.4, 7), (ox + 9, oy + 16, 3.5), "#8a8f98", 0.02)
        for k in range(10): prim("sphere", "balloon", (ox - 4 + k * 0.5, oy + 4, 2.6 + (k % 3) * 0.3), ["#ef476f", "#ffd166", "#06d6a0", "#118ab2"][k % 4], radius=0.32)
        text("CARNIVAL", (ox - 3.0, oy + 12, 5.8), 0.9, "#ffd23f", extrude=0.05, rot=(90, 0, 0))
    elif t == "graveyard":
        box("gyfence", (26, 0.1, 1.2), (ox, oy + 4.5, 0.7), "#1d1d22", 0.0)
        for k in range(20): box("gyfencepost", (0.12, 0.12, 1.4), (ox - 12 + k * 1.3, oy + 4.5, 0.7), "#1d1d22", 0)
        for r in range(2):
            for k in range(6): tomb(ox - 8 + k * 3.2 + r * 1.2, oy + 6 + r * 3.0, R.uniform(0.8, 1.2))
        for k in range(6): tree(ox + R.uniform(-13, 13), oy + R.uniform(12, 18), R.uniform(1.0, 1.5), dark=True)
        prim("sphere", "moonbig", (ox + 8, oy + 40, 22), mat("#eef2ff", 1.0, 4.0), radius=4)
    elif t == "spooky":
        box("hbody", (8, 5, 5), (ox, oy + 9, 2.5), tex_mat("siding", "#4a4055", 1.5, 0.06), 0.04); prim("cone", "hroof", (ox, oy + 9, 6.6), "#2b2433", radius1=6.2, radius2=0.2, depth=3.2, vertices=4, rot=(0, 0, 45))
        box("hdoor", (1.3, 0.1, 2.4), (ox, oy + 6.45, 1.2), "#1a1420", 0.02)
        for s in (-1, 1): box("hwin", (1.0, 0.08, 1.2), (ox + s * 2.6, oy + 6.45, 2.8), mat("#ffd166", 0.3, 3.0), 0.02)
        for k in range(6): tree(ox + R.uniform(-13, 13), oy + R.uniform(5, 15), R.uniform(1.0, 1.4), dark=True)
        for k in range(4): tomb(ox - 7 + k * 4.5, oy + 3.6, 0.8)
    L = bpy.data.lights.new("fieldlight", "AREA"); L.energy = 180; L.size = 12; L.color = hexrgb("#ffffff")[:3]
    lo = link(bpy.data.objects.new("fieldlight", L)); lo.location = (ox, oy - 1, 7); LAMPS.append(L)
