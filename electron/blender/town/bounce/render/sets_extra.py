"""More places for the town engine (ClipForge): forest, beach, rooftop, castle, shop, space, cave, desert, graveyard.
Same rules as setlib: actors stand near the origin, the camera comes from +y, stage x -20..20, y -3..8 stays clear."""
import math

import sets as S
from sets import Batch, mat, emit_mat, plane, point, grass_mat, _noise_mat, cutaway
import sets_school as K


def _lights(lk, n=3, energy=900.0, color="#fff1dc"):
    """soft front fill so faces stay readable"""
    try:
        import bpy
        for (x, y, z) in ((-8.0, 12.0, 9.0), (8.0, 12.0, 9.0), (0.0, 6.0, 7.0))[:n]:
            L = bpy.data.lights.new("xf", "POINT")
            L.energy = energy
            L.color = S.hexcol(color)[:3]
            L.shadow_soft_size = 6.0
            L.use_shadow = False
            ob = bpy.data.objects.new("xf", L)
            bpy.context.scene.collection.objects.link(ob)
            ob.location = (x, y, z)
    except Exception:
        pass


def _night(lk):
    return lk.get("name") == "night" or bool(lk.get("night"))


def _ring(rng, n, r0, r1, fn, keep=None):
    for _ in range(n):
        a = rng.uniform(0, 2 * math.pi)
        r = rng.uniform(r0, r1)
        x, y = math.cos(a) * r, math.sin(a) * r * 0.9
        if keep and keep(x, y):
            continue
        fn(x, y)


def _stage_clear(x, y):
    return -26 < x < 26 and -6 < y < 16


def forest(rng, lk):
    night = _night(lk)
    plane("forest_floor", -900, -900, 900, 900, 0.0, _noise_mat("forest_floor", "#3d7a34" if not night else "#1f3d2b", "#4a8d3d" if not night else "#2a4c36", scale=20.0, rough=0.9, speck="#2e5f2a", bump=0.15))
    leaf = [mat("fl%d" % i, c, 0.8) for i, c in enumerate(("#2f8f3a", "#3aa845", "#277a33") if not night else ("#1d3d33", "#244a3b", "#183329"))]
    trunk = mat("ftrunk", "#6b4630", 0.85)
    B = Batch("forest")
    path = _noise_mat("fpath", "#b99b6b", "#c8ab7c", scale=25.0, rough=0.95, speck="#8f7550", bump=0.1)
    B.box((0, 1.5, 0.03), (300.0, 5.0, 0.06), path)
    B.box((-4.0, -40.0, 0.03), (4.0, 80.0, 0.06), path)

    def tree(x, y):
        K._round_tree(B, x, y, rng.uniform(1.4, 2.6), rng.choice(leaf), trunk, rng)

    def pine(x, y):
        S.lowpoly_pine(B, x, y, rng.uniform(1.4, 2.4), rng.choice(leaf), trunk)
    _ring(rng, 40, 14, 50, lambda x, y: (tree if rng.random() < 0.55 else pine)(x, y), keep=lambda x, y: _stage_clear(x, y) or (-9 < x < 1 and y < 0))
    _ring(rng, 70, 50, 120, lambda x, y: pine(x, y), keep=lambda x, y: -12 < x < 6 and y < -3)
    rock, mush = mat("frock", "#8b8f98", 0.9), mat("fmush", "#e5484d", 0.6)
    for _ in range(26):
        x, y = rng.uniform(-30, 30), rng.uniform(-12, -4)
        B.box((x, y, 0.5), (rng.uniform(1, 2.4), rng.uniform(1, 2.2), rng.uniform(0.8, 1.8)), rock, rng.uniform(0, 90))
    for _ in range(16):
        x, y = rng.uniform(-24, 24), rng.uniform(-9, -4)
        B.box((x, y, 0.35), (0.3, 0.3, 0.7), mat("fstem", "#f1ead6", 0.7))
        B.cone((x, y, 0.7), 0.6, 0.15, 0.35, mush, 8)
    B.build()
    _lights(lk, 3, 700 if night else 250)


def beach(rng, lk):
    night = _night(lk)
    plane("sand", -900, -40, 900, 900, 0.0, _noise_mat("sand", "#efd9a2", "#f6e5b8", scale=18.0, rough=0.95, speck="#d2b878", bump=0.12))
    water = mat("sea", "#2aa6e8" if not night else "#103a66", 0.05)
    plane("sea", -900, -900, 900, -40, 0.0, water)
    plane("wet", -900, -42, 900, -36, 0.02, mat("wetsand", "#c9b27b", 0.4))
    B = Batch("beach")
    foam = mat("foam", "#ffffff", 0.4)
    for k in range(40):
        B.box((-100 + k * 5.2, -39.5 + 0.6 * math.sin(k), 0.06), (4.0, 0.6, 0.06), foam)
    trunk, leaf = mat("ptrunk", "#9a6a3a", 0.8), mat("pleaf", "#2fa84f", 0.7)
    for (x, y, s) in ((-22, -12, 1.3), (-31, -4, 1.0), (22, -14, 1.2), (30, -5, 1.0), (-12, -26, 1.1), (14, -28, 1.3)):
        B.cone((x, y, 0), 0.6 * s, 0.4 * s, 7.5 * s, trunk, 6)
        for k in range(6):
            a = k * math.pi / 3
            B.box((x + math.cos(a) * 2.2 * s, y + math.sin(a) * 2.2 * s, 7.4 * s), (4.4 * s, 0.7 * s, 0.25), leaf, math.degrees(a))
    for (x, y, c) in ((-14, -9, "#ff5d5d"), (16, -8, "#ffd23c"), (-26, -9, "#4fc3ff")):    # umbrellas + towels
        B.box((x, y, 2.2), (0.2, 0.2, 4.4), mat("upole", "#e8e8e8", 0.5))
        B.cone((x, y, 4.2), 3.2, 0.2, 1.2, mat("umb" + c, c, 0.6), 10)
        B.box((x + 3, y + 1, 0.06), (3.2, 5.0, 0.1), mat("towel" + c, c, 0.8))
    for k in range(14):                                                              # distant island + boats
        B.box((-60 + k * 9, -120 - (k % 3) * 20, 5 + (k % 4)), (14, 10, 10 + (k % 5)), mat("isl", "#4f9d6b", 0.9))
    B.build()
    _lights(lk, 3, 500 if night else 200)


def rooftop(rng, lk):
    night = _night(lk)
    W, D = 46.0, 30.0
    plane("roof", -W / 2, -D / 2 - 6, W / 2, D / 2 + 22, 0.0, K.checker_mat("roof_tile", "#8d9199", "#7e828b", 3.0, rough=0.8) if hasattr(K, "checker_mat") else mat("roof", "#888", 0.8))
    plane("far_ground", -900, -900, 900, 900, -60.0, mat("far", "#4a5058", 0.9))
    B = Batch("rooftop")
    par, cap = mat("parapet", "#b9bcc4", 0.7), mat("pcap", "#d6d8de", 0.6)
    B.box((0, -D / 2 - 6, 1.1), (W, 1.2, 2.2), par)
    B.box((-W / 2, -2, 1.1), (1.2, D + 10, 2.2), par)
    B.box((W / 2, -2, 1.1), (1.2, D + 10, 2.2), par)
    ac, grill, pipe = mat("ac", "#d5dae0", 0.5), mat("grill", "#4b5563", 0.6), mat("pipe", "#7a808a", 0.5)
    for (x, y) in ((-17, -14), (-8, -15), (14, -15), (19, -9)):
        B.box((x, y, 1.6), (4.5, 3.2, 3.2), ac)
        B.box((x, y + 1.62, 1.8), (3.4, 0.1, 2.0), grill)
    B.box((0, -D / 2 - 2, 0.4), (36.0, 0.5, 0.5), pipe)
    B.box((6, -20, 3.5), (7, 6, 7), mat("hut", "#a9a7b6", 0.7))
    B.box((6, -16.95, 2.2), (2.2, 0.2, 4.4), mat("hutdoor", "#4f6bd8", 0.6))
    glow = emit_mat("wnd", "#ffe9a8", 3.0 if night else 0.8)
    cols = [mat("tw%d" % i, c, 0.7) for i, c in enumerate(("#6b7280", "#8a8fa3", "#5b6b8c", "#9a8f86"))]
    for _ in range(40):                                                               # skyline towers
        a = rng.uniform(0, 2 * math.pi)
        r = rng.uniform(70, 230)
        x, y = math.cos(a) * r, math.sin(a) * r
        h, w = rng.uniform(40, 130), rng.uniform(14, 30)
        B.box((x, y, h / 2 - 60), (w, w, h + 120), rng.choice(cols))
        for k in range(int(h / 9)):
            for j in range(3):
                if rng.random() < 0.5:
                    B.box((x - w / 4 + j * w / 4, y + (w / 2 + 0.05) * (1 if y < 0 else -1) * 0, h * 0.2 + k * 8 - 60 + 40), (0.1, 0.1, 0.1), glow)
    B.box((-19, -18, 6), (0.3, 0.3, 12), mat("ant", "#55606e", 0.5))
    B.build()
    _lights(lk, 3, 650 if night else 220)


def castle(rng, lk):
    X0, X1, Y0, Y1, H = -26.0, 26.0, -16.0, 18.0, 22.0
    plane("c_floor", X0 - 30, Y0 - 30, X1 + 30, Y1 + 30, 0.0, K.checker_mat("c_floor", "#b9b3a6", "#9b958a", 4.0, rough=0.3))
    stone, dark, gold = mat("c_stone", "#a8a296", 0.85), mat("c_dark", "#7d776c", 0.9), mat("c_gold", "#e0b43a", 0.3)
    red = mat("c_red", "#b3202a", 0.8)
    torch = emit_mat("c_torch", "#ffb347", 6.0)

    def wall(name, center, size, p, n, extra=None):
        B = Batch(name)
        B.box((center[0], center[1], H / 2), (size[0], size[1], H), stone)
        if extra:
            extra(B)
        cutaway(B.build(), p, n)

    def back(B):
        for x in (-18, -6, 6, 18):                           # arched windows + banners
            B.box((x, Y0 + 0.4, 12), (3.6, 0.2, 7.0), emit_mat("c_win", "#bfe0ff", 1.4))
            B.box((x, Y0 + 0.5, 15.8), (3.6, 0.2, 0.8), dark)
            B.box((x + 3.0, Y0 + 0.6, 9), (1.6, 0.1, 6.0), red)
        for x in (-12, 12):
            B.box((x, Y0 + 0.5, 5.0), (0.3, 0.3, 1.4), dark)
            B.box((x, Y0 + 0.5, 6.0), (0.9, 0.9, 0.5), torch)
    wall("c_back", (0, Y0 - 0.5), (X1 - X0, 1.0), (0, Y0, 0), (0, 1, 0), back)
    wall("c_front", (0, Y1 + 0.5), (X1 - X0, 1.0), (0, Y1, 0), (0, -1, 0))
    wall("c_left", (X0 - 0.5, 1), (1.0, Y1 - Y0), (X0, 0, 0), (1, 0, 0))
    wall("c_right", (X1 + 0.5, 1), (1.0, Y1 - Y0), (X1, 0, 0), (-1, 0, 0))
    B = Batch("c_props")
    B.box((0, 1.5, 0.05), (6.0, 36.0, 0.1), red)                                # red carpet
    for x in (-16, 16):
        for y in (-10, 0, 10):
            B.cone((x, y, 0), 1.3, 1.1, 16.0, dark, 8)
            B.cone((x, y, 16.0), 1.6, 1.6, 0.6, stone, 8)
    B.box((0, -13.5, 0.6), (9, 5, 1.2), dark)                                    # throne
    B.box((0, -14.8, 4.0), (3.4, 0.8, 6.0), gold)
    B.box((0, -13.2, 1.8), (2.6, 2.4, 1.2), red)
    B.build()
    try:
        import bpy
        for (x, y) in ((-12, -14), (12, -14), (-16, 4), (16, 4)):
            point((x, y, 7.0), "#ffb347", 1100.0, 0.4)
    except Exception:
        pass
    _lights(lk, 3, 900)


def shop(rng, lk):
    X0, X1, Y0, Y1, H = -26.0, 26.0, -14.0, 16.0, 12.0
    plane("s_floor", X0 - 30, Y0 - 30, X1 + 30, Y1 + 30, 0.0, K.checker_mat("s_floor", "#f2efe8", "#c9d6e2", 3.0, rough=0.25))
    wallc, trim = mat("s_wall", "#fdf3e1", 0.8), mat("s_trim", "#ef4444", 0.6)

    def wall(name, center, size, p, n, extra=None):
        B = Batch(name)
        B.box((center[0], center[1], H / 2), (size[0], size[1], H), wallc)
        B.box((center[0], center[1], 1.2), (size[0] + 0.1, size[1] + 0.1, 0.5), trim)
        if extra:
            extra(B)
        cutaway(B.build(), p, n)

    def back(B):
        cols = [mat("pk%d" % i, c, 0.6) for i, c in enumerate(("#ef4444", "#facc15", "#22c55e", "#3b82f6", "#a855f7", "#fb923c"))]
        for r, z in enumerate((2.5, 5.0, 7.5)):                                  # wall shelves with products
            B.box((0, Y0 + 0.8, z), (X1 - X0 - 2, 1.4, 0.2), mat("shelf", "#9a6b3f", 0.6))
            for k in range(-12, 13):
                B.box((k * 2.0, Y0 + 0.8, z + 0.55), (1.4, 0.9, 0.9), cols[(k + r) % 6])
        B.box((0, Y0 + 0.3, 10.3), (18, 0.2, 2.0), emit_mat("s_sign", "#fff7cc", 1.6))
    wall("s_back", (0, Y0 - 0.5), (X1 - X0, 1.0), (0, Y0, 0), (0, 1, 0), back)
    wall("s_front", (0, Y1 + 0.5), (X1 - X0, 1.0), (0, Y1, 0), (0, -1, 0))
    wall("s_left", (X0 - 0.5, 1), (1.0, Y1 - Y0), (X0, 0, 0), (1, 0, 0))
    wall("s_right", (X1 + 0.5, 1), (1.0, Y1 - Y0), (X1, 0, 0), (-1, 0, 0))
    B = Batch("s_props")
    shelf, metal = mat("s_g", "#e5e7eb", 0.4), mat("s_m", "#cbd5e1", 0.3)
    cols = [mat("gp%d" % i, c, 0.6) for i, c in enumerate(("#ef4444", "#facc15", "#22c55e", "#3b82f6", "#a855f7", "#fb923c"))]
    for x in (-18, 18):                                                          # aisle shelves at the sides
        for z in (1.2, 3.2, 5.2):
            B.box((x, -8, z), (8.0, 1.6, 0.2), shelf)
            for k in range(-3, 4):
                B.box((x + k * 1.1, -8, z + 0.6), (0.9, 0.9, 0.9), cols[(k + int(z)) % 6])
        B.box((x, -8, 3), (8.2, 0.2, 6.4), metal)
    B.box((-4, -10, 1.9), (14, 3, 3.8), mat("counter", "#2dd4bf", 0.5))          # counter + till
    B.box((-4, -10, 3.9), (14.4, 3.4, 0.3), mat("ctop", "#f8fafc", 0.3))
    B.box((0, -10, 4.8), (1.6, 1.2, 1.4), mat("till", "#334155", 0.5))
    B.build()
    _lights(lk, 3, 1100)


def space(rng, lk):
    plane("sp_floor", -26, -26, 26, 26, 0.0, K.checker_mat("sp_floor", "#7c8cff", "#5b6bdc", 4.0, rough=0.3))
    B = Batch("space")
    rim = emit_mat("sp_rim", "#9be7ff", 4.0)
    B.box((0, -26.2, 0.1), (52.4, 0.4, 0.3), rim)
    B.box((0, 26.2, 0.1), (52.4, 0.4, 0.3), rim)
    B.box((-26.2, 0, 0.1), (0.4, 52.4, 0.3), rim)
    B.box((26.2, 0, 0.1), (0.4, 52.4, 0.3), rim)
    cols = ("#ff9a5b", "#7ad7ff", "#f6d365", "#c084fc", "#7ee081")
    for i in range(9):                                                            # planets (hovering far behind)
        a = rng.uniform(-1.3, 1.3)
        r = rng.uniform(90, 200)
        x, y, z = math.sin(a) * r, -math.cos(a) * r, rng.uniform(10, 90)
        c = rng.choice(cols)
        B.cone((x, y, z - 12), 12, 12, 0.1, mat("pl%d" % i, c, 0.5), 14)
        B.box((x, y, z), (22, 22, 22), mat("plb%d" % i, c, 0.45), rng.uniform(0, 90))
    for i in range(24):
        B.box((rng.uniform(-40, 40), rng.uniform(-60, -10), rng.uniform(-1, 3)), (rng.uniform(2, 5), rng.uniform(2, 5), rng.uniform(1, 3)), mat("ast", "#8d8aa8", 0.9), rng.uniform(0, 90))
    B.build()
    _lights(lk, 3, 700)


def cave(rng, lk):
    plane("cv_floor", -200, -200, 200, 200, 0.0, _noise_mat("cv_floor", "#5b5560", "#6a636f", scale=15.0, rough=0.95, speck="#403b45", bump=0.4))
    rock = [mat("cvr%d" % i, c, 0.95) for i, c in enumerate(("#4b4552", "#5a5361", "#3f3a46"))]
    B = Batch("cave")
    for _ in range(70):                                                           # walls of stacked rocks all around
        a = rng.uniform(0, 2 * math.pi)
        r = rng.uniform(26, 60)
        x, y = math.cos(a) * r * 1.1, math.sin(a) * r
        if _stage_clear(x, y) and r < 40:
            continue
        s = rng.uniform(6, 16)
        B.box((x, y, s / 2), (s, s * rng.uniform(0.7, 1.4), s * rng.uniform(1, 2.2)), rng.choice(rock), rng.uniform(0, 90))
    for _ in range(40):                                                           # stalactites
        x, y = rng.uniform(-40, 40), rng.uniform(-40, 6)
        B.cone((x, y, 22), rng.uniform(0.8, 2), 0.1, -rng.uniform(4, 9), rng.choice(rock), 6)
    cr = emit_mat("crystal", "#56e0ff", 5.0)
    for (x, y) in ((-16, -8), (14, -10), (-6, -16), (22, -4)):
        B.cone((x, y, 0), 1.2, 0.1, 4.5, cr, 5)
    B.box((0, 0, 30), (400, 400, 2), rock[2])                                      # ceiling
    B.build()
    for (x, y, c) in ((-16, -8, "#56e0ff"), (14, -10, "#56e0ff"), (0, 6, "#ffb347")):
        point((x, y, 3.0), c, 1500.0, 0.5)
    _lights(lk, 3, 900)


def desert(rng, lk):
    plane("des", -900, -900, 900, 900, 0.0, _noise_mat("des", "#e3b56a", "#ecc57f", scale=30.0, rough=0.95, speck="#c79a50", bump=0.15))
    B = Batch("desert")
    dune, cac = mat("dune", "#e8bb72", 0.95), mat("cactus", "#3f9e57", 0.7)
    for _ in range(30):
        a = rng.uniform(0, 2 * math.pi)
        r = rng.uniform(50, 220)
        x, y = math.cos(a) * r, math.sin(a) * r
        if y > 25 and abs(x) < 40:
            continue
        B.cone((x, y, 0), rng.uniform(18, 40), 2.0, rng.uniform(5, 14), dune, 10)
    for (x, y) in ((-22, -8), (20, -10), (-12, -22), (28, -3), (-30, -3)):
        s = rng.uniform(0.9, 1.4)
        B.cone((x, y, 0), 0.7 * s, 0.6 * s, 6 * s, cac, 8)
        B.cone((x - 1.2 * s, y, 3 * s), 0.4 * s, 0.35 * s, 2.5 * s, cac, 8)
        B.cone((x + 1.2 * s, y, 3.8 * s), 0.4 * s, 0.35 * s, 2.0 * s, cac, 8)
    for _ in range(14):
        B.box((rng.uniform(-30, 30), rng.uniform(-18, -5), 0.6), (rng.uniform(1, 3), rng.uniform(1, 3), rng.uniform(1, 2)), mat("drock", "#a67c52", 0.9), rng.uniform(0, 90))
    B.build()
    _lights(lk, 3, 200)


def graveyard(rng, lk):
    plane("gy", -900, -900, 900, 900, 0.0, _noise_mat("gy", "#2b4a36", "#355a43", scale=20.0, rough=0.95, speck="#1d3326", bump=0.15))
    B = Batch("graveyard")
    stone, dead, iron = mat("tomb", "#9aa0aa", 0.9), mat("dead", "#3a2f2a", 0.9), mat("iron", "#1f2430", 0.6)
    for _ in range(34):
        x, y = rng.uniform(-40, 40), rng.uniform(-30, -5)
        if abs(x) < 4 and y > -9:
            continue
        h = rng.uniform(2.2, 3.8)
        B.box((x, y, h / 2), (rng.uniform(1.6, 2.4), 0.6, h), stone, rng.uniform(-12, 12))
        if rng.random() < 0.4:
            B.box((x, y + 0.1, h + 0.7), (0.4, 0.5, 1.6), stone)
            B.box((x, y + 0.1, h + 1.1), (1.4, 0.5, 0.4), stone)
    for (x, y) in ((-24, -14), (22, -18), (-8, -28), (12, -30), (-34, -6), (34, -8)):
        B.cone((x, y, 0), 0.7, 0.35, 9, dead, 6)
        for k in range(4):
            a = k * math.pi / 2 + rng.uniform(0, 1)
            B.box((x + math.cos(a) * 1.6, y + math.sin(a) * 1.6, 7 + k * 0.5), (3.2, 0.25, 0.25), dead, math.degrees(a))
    for k in range(-16, 17):                                                       # iron fence
        B.box((k * 2.6, -36, 2.0), (0.25, 0.25, 4.0), iron)
    B.box((0, -36, 3.2), (86, 0.2, 0.3), iron)
    B.box((0, -36, 1.0), (86, 0.2, 0.3), iron)
    B.build()
    try:
        point((0, -6, 3.0), "#7cf5c8", 900.0, 0.5)
    except Exception:
        pass
    _lights(lk, 3, 800)
