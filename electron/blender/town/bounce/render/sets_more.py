"""24 more places for the town engine (ClipForge), described as data: a floor, a back wall (rooms) or a horizon (open places) and a list of pieces.
Stage rule as everywhere: actors near the origin, camera from +y, x -20..20 and y -3..8 stay clear.
piece: ("b", x, y, w, d, h, color[, yaw]) box standing on the floor | ("c", x, y, r, h, color) cylinder | ("k", x, y, r, h, color) cone | ("g", x, y, w, d, h, color) glowing box |
       ("row", n, x0, dx, y, piece-template with {x}) | ("trees", n, y0, y1, leaf) scattered round trees | ("pines", n, y0, y1, leaf)"""
import math

import sets as S
from sets import Batch, mat, emit_mat, plane, _noise_mat
import sets_extra as X

# name: (floor colour, floor2, back wall colour or None for open, sky/ground kind, pieces)
def row(n, x0, dx, f):
    return [f(x0 + i * dx, i) for i in range(n)]


def sk(y, cols, n=12, w=14, hmin=30, hmax=90):
    return [("b", -90 + i * 17, y, w, w, hmin + (i * 37) % (hmax - hmin), cols[i % len(cols)]) for i in range(n)]


SPECS = {
    "city_street": dict(floor=("#4b4f57", "#555a63"), wall=None, pieces=[("b", 0, -18, 200, 0.2, 0.2, "#d9d9d9"), ("b", 0, -30, 200, 16, 0.3, "#9ca3ad")] + sk(-70, ["#6b7280", "#8a8fa3", "#5b6b8c", "#9a8f86"]) + [("b", -26 + 13 * i, -28, 9, 9, 10 + (i % 3) * 4, ["#c9a27a", "#b9bec6", "#d4846a"][i % 3]) for i in range(5)] + [("c", -20 + 10 * i, -22, 0.3, 8, "#495057") for i in range(5)]),
    "supermarket": dict(floor=("#e9ecef", "#dee2e6"), wall="#f8f9fa", pieces=[("b", -24 + 12 * i, -10, 9, 2.2, 6, ["#e03131", "#2f9e44", "#fab005", "#1c7ed6"][i % 4]) for i in range(5)] + [("b", -24 + 12 * i, -10, 9.4, 0.5, 0.5, "#868e96") for i in range(5)] + [("b", 14, -3, 6, 2.4, 3, "#adb5bd"), ("g", 0, -17.5, 40, 0.3, 3, "#ffe066")]),
    "gym": dict(floor=("#b08968", "#a47148"), wall="#364fc7", pieces=[("b", -15 + 7 * i, -10, 4, 1.6, 0.6, "#212529") for i in range(5)] + [("c", -15 + 7 * i, -10, 0.2, 5, "#adb5bd") for i in range(5)] + [("b", -20, -4, 6, 1.5, 1.2, "#e03131"), ("b", 20, -4, 6, 1.5, 1.2, "#e03131"), ("g", 0, -17.5, 40, 0.3, 4, "#74c0fc")]),
    "hospital": dict(floor=("#e7f5ff", "#d0ebff"), wall="#f1f3f5", pieces=[("b", -14, -10, 7, 3.4, 1.8, "#f8f9fa"), ("b", -14, -10, 6.6, 3, 0.4, "#74c0fc"), ("b", 14, -10, 7, 3.4, 1.8, "#f8f9fa"), ("b", 0, -16, 0.6, 0.4, 5, "#adb5bd"), ("b", 0, -17.4, 3, 0.2, 3, "#2f9e44"), ("g", 0, -17.5, 4, 0.2, 0.8, "#40c057")]),
    "bank": dict(floor=("#d9d2c3", "#c9c1ae"), wall="#e9e3d3", pieces=[("b", 0, -12, 30, 2, 3.6, "#7a5c3a"), ("b", 0, -12, 30, 0.4, 7, "#74c0fc"), ("b", 0, -17, 12, 1, 9, "#868e96"), ("c", 0, -17.5, 4, 0.5, "#fcc419"), ("b", -22, -10, 3, 3, 12, "#e9e3d3"), ("b", 22, -10, 3, 3, 12, "#e9e3d3")]),
    "jail": dict(floor=("#6c757d", "#5f676f"), wall="#868e96", pieces=[("b", -9 + 2.4 * i, -8, 0.4, 0.4, 9, "#343a40") for i in range(8)] + [("b", 0, -8, 20, 0.4, 0.5, "#343a40"), ("b", 0, -8, 20, 0.4, 9.5, "#343a40"), ("b", -22, -12, 7, 3.4, 1.6, "#adb5bd"), ("g", 0, -17.5, 3, 0.3, 1, "#ffd43b")]),
    "courtroom": dict(floor=("#8d6e63", "#795548"), wall="#a1887f", pieces=[("b", 0, -13, 12, 4, 4, "#5d4037"), ("b", 0, -15, 6, 1.4, 6.4, "#4e342e"), ("b", -14, -8, 8, 2.6, 2, "#6d4c41"), ("b", 14, -8, 8, 2.6, 2, "#6d4c41"), ("b", 0, -3, 6, 2, 3, "#6d4c41"), ("b", 22, -14, 0.5, 6, 2.5, "#8d6e63")]),
    "lab": dict(floor=("#dee2e6", "#ced4da"), wall="#e7f5ff", pieces=[("b", -18, -10, 10, 3, 3, "#f8f9fa"), ("b", 18, -10, 10, 3, 3, "#f8f9fa"), ("c", -20, -10, 0.5, 2, "#69db7c"), ("c", -16, -10, 0.4, 2.4, "#ff8787"), ("c", 17, -10, 0.5, 2, "#74c0fc"), ("g", 0, -12, 10, 0.3, 5, "#4dabf7"), ("b", 0, -16, 14, 0.8, 6, "#343a40")]),
    "stadium": dict(floor=("#37b24d", "#2f9e44"), wall=None, pieces=[("b", 0, -28, 130, 4, 4, "#adb5bd")] + [("b", 0, -34 - 4 * i, 130, 5, 4 + 4 * i, ["#e03131", "#1c7ed6", "#fcc419", "#f8f9fa"][i % 4]) for i in range(5)] + [("b", -32, 0, 0.5, 0.5, 6, "#f8f9fa"), ("b", 32, 0, 0.5, 0.5, 6, "#f8f9fa"), ("b", 0, 4, 80, 0.3, 0.1, "#f8f9fa")]),
    "farm": dict(floor=("#74b816", "#66a80f"), wall=None, pieces=[("b", -24, -22, 16, 12, 9, "#c92a2a"), ("k", -24, -22, 11, 6, "#8d5524"), ("c", -4, -26, 3, 14, "#ced4da"), ("k", -4, -26, 3.2, 3, "#868e96")] + [("b", -30 + 4 * i, -8, 0.4, 0.4, 2.2, "#a47148") for i in range(16)] + [("b", 0, -8, 70, 0.3, 0.4, "#a47148"), ("trees", 8, -30, -18, "#37b24d")] + [("c", 12 + 3 * i, -14, 1.4, 1.2, "#fab005") for i in range(4)]),
    "volcano": dict(floor=("#3b2a22", "#4a342a"), wall=None, pieces=[("k", 0, -60, 60, 70, "#3b2f2f"), ("k", 0, -60, 18, 20, "#ff6b00"), ("g", 0, -60, 30, 0.3, 0.3, "#ff6b00")] + [("g", -26 + 8 * i, -12 - (i % 3) * 4, 5, 3, 0.2, "#ff6b00") for i in range(7)] + [("k", -30 + 9 * i, -24, 3, 5 + i % 3, "#2b2b2b") for i in range(8)]),
    "underwater": dict(floor=("#e3cf9b", "#d6bf86"), wall=None, pieces=[("c", -30 + 6 * i, -14 - (i % 3) * 5, 0.5, 5 + (i % 4) * 2, ["#ff6b9d", "#fab005", "#69db7c", "#da77f2"][i % 4]) for i in range(11)] + [("k", -22 + 11 * i, -22, 3, 6, "#ff8787") for i in range(5)] + [("b", 0, -80, 400, 2, 80, "#0b5d94")]),
    "snow": dict(floor=("#f8f9fa", "#e9ecef"), wall=None, pieces=[("pines", 50, -80, -14, "#2b8a3e"), ("k", -30, -50, 30, 28, "#dee2e6"), ("k", 30, -60, 40, 36, "#ced4da"), ("c", -12, -9, 1.6, 4.5, "#f8f9fa"), ("b", 12, -8, 3, 3, 3.4, "#74c0fc")]),
    "bridge": dict(floor=("#6b7078", "#5d626a"), wall=None, pieces=[("b", 0, -10, 200, 2, 1.2, "#adb5bd")] + [("b", -60 + 10 * i, -10, 0.8, 0.8, 18, "#e03131") for i in range(13)] + [("b", 0, -10, 130, 0.5, 0.6, "#e03131"), ("b", 0, -60, 400, 100, 0.1, "#1c7ed6")]),
    "arena": dict(floor=("#c2a27a", "#b59468"), wall=None, pieces=[("b", 0, -30, 160, 5, 12, "#adb5bd"), ("b", 0, -34, 160, 8, 22, "#868e96")] + [("b", -60 + 12 * i, -28, 4, 4, 18, "#ced4da") for i in range(11)] + [("g", -18, -26, 1, 1, 1, "#ffa94d"), ("g", 18, -26, 1, 1, 1, "#ffa94d")]),
    "spaceship": dict(floor=("#495057", "#3d4349"), wall="#343a40", pieces=[("g", 0, -17.5, 34, 0.3, 7, "#1864ab"), ("b", -18, -12, 8, 3, 3, "#adb5bd"), ("b", 18, -12, 8, 3, 3, "#adb5bd")] + [("g", -16 + 4 * i, -12, 0.8, 0.5, 0.2, ["#40c057", "#ff6b6b", "#ffd43b", "#74c0fc"][i % 4]) for i in range(9)] + [("b", 0, -9, 5, 3, 1.4, "#212529")]),
    "haunted": dict(floor=("#3d3330", "#342b28"), wall="#4a3f45", pieces=[("b", -20, -12, 4, 2, 7, "#2b2024"), ("g", -20, -10.9, 2, 0.1, 3, "#ffe066"), ("b", 20, -12, 4, 2, 7, "#2b2024"), ("c", 0, -12, 0.15, 12, "#868e96"), ("b", -8, -16, 3, 0.3, 9, "#212529"), ("g", 8, -17.5, 4, 0.3, 6, "#9775fa")] + [("k", -14 + 7 * i, -9, 0.5, 1.4, "#fff3bf") for i in range(5)]),
    "circus": dict(floor=("#e8b86d", "#d8a85d"), wall=None, pieces=[("k", 0, -30, 34, 24, "#e03131"), ("c", 0, -30, 34, 12, "#f8f9fa"), ("b", -24, -10, 6, 6, 1.4, "#1c7ed6"), ("c", 20, -12, 3, 3, "#fab005"), ("c", 20, -12, 2.4, 3.4, "#e03131")] + [("g", -30 + 6 * i, -22, 1, 1, 1, ["#ff6b6b", "#ffd43b", "#74c0fc"][i % 3]) for i in range(11)]),
    "pirateship": dict(floor=("#8d5524", "#7a4a1e"), wall=None, pieces=[("b", 0, -4, 36, 0.6, 3, "#5c3b1a"), ("c", -8, 0, 0.8, 36, "#4a2f14"), ("b", -8, 0, 0.3, 14, 20, "#f1f3f5"), ("c", 12, 0, 0.7, 28, "#4a2f14"), ("b", 12, 0, 0.3, 11, 14, "#f1f3f5"), ("b", 0, -60, 400, 100, 0.1, "#1c7ed6"), ("b", 18, -5, 3, 3, 3, "#6b4423")]),
    "trainstation": dict(floor=("#adb5bd", "#9aa1a8"), wall=None, pieces=[("b", 0, -18, 200, 6, 1, "#495057"), ("b", 0, -22, 200, 0.4, 0.4, "#6b4423"), ("b", 0, -26, 28, 9, 4, "#e03131"), ("b", 0, -14, 70, 5, 0.4, "#495057")] + [("c", -30 + 10 * i, -14, 0.4, 9, "#495057") for i in range(7)] + [("b", -14, -2, 6, 1.4, 1.6, "#a47148"), ("c", 14, -4, 0.3, 8, "#212529"), ("c", 14, -4.1, 1.4, 1.4, "#f8f9fa")]),
    "airport": dict(floor=("#dee2e6", "#ced4da"), wall="#e7f5ff", pieces=[("g", 0, -17.5, 60, 0.3, 9, "#a5d8ff"), ("b", -22, -10, 8, 2, 2.4, "#495057"), ("b", 22, -10, 8, 2, 2.4, "#495057"), ("g", 0, -16, 10, 0.4, 1.4, "#212529")] + [("b", -14 + 7 * i, -4, 2.4, 1.2, 1.4, "#1c7ed6") for i in range(5)]),
    "library": dict(floor=("#a1887f", "#8d6e63"), wall="#7a5c3a", pieces=[("b", -30 + 10 * i, -15, 8, 1.4, 12, "#5d4037") for i in range(7)] + [("b", -30 + 10 * i + j * 1.1, -14.2, 0.8, 0.6, 1.4 + (j % 3) * 0.3, ["#e03131", "#1c7ed6", "#2f9e44", "#fab005"][(i + j) % 4]) for i in range(7) for j in range(6)] + [("b", 0, -6, 8, 3, 2.4, "#8d5524"), ("g", 0, -6, 1.2, 1.2, 3.4, "#ffe066")]),
    "kitchen": dict(floor=("#e9ecef", "#dee2e6"), wall="#fff3bf", pieces=[("b", 0, -15, 40, 2.4, 3.2, "#868e96"), ("b", 0, -15, 40, 2.6, 0.3, "#212529"), ("b", -10, -15.5, 40, 1.4, 3, "#f8f9fa"), ("b", 12, -14.8, 5, 2.6, 6, "#ced4da"), ("g", -8, -14.6, 5, 0.2, 2.2, "#ff922b"), ("b", 0, -8, 12, 3.6, 3.2, "#a47148")]),
    "policestation": dict(floor=("#adb5bd", "#9aa1a8"), wall="#4263eb", pieces=[("b", 0, -12, 20, 3, 3, "#495057"), ("g", 0, -17.5, 14, 0.3, 4, "#f8f9fa"), ("b", -22, -12, 8, 6, 5, "#868e96"), ("b", 22, -12, 8, 6, 5, "#868e96"), ("g", -3, -11, 1, 1, 0.5, "#fa5252"), ("g", 3, -11, 1, 1, 0.5, "#339af0")]),
    "village": dict(floor=("#8ce99a", "#69db7c"), wall=None, pieces=[("b", -26 + 13 * i, -20 - 6 * (i % 2), 8, 7, 5, ["#ffd8a8", "#ffc9c9", "#d0ebff", "#e9ecef"][i % 4]) for i in range(5)] + [("k", -26 + 13 * i, -20 - 6 * (i % 2), 7, 4, "#c92a2a") for i in range(5)] + [("trees", 18, -50, -12, "#40c057"), ("b", 0, -9, 90, 3, 0.1, "#dec9a0"), ("c", 10, -14, 2, 1.6, "#868e96")]),
    "swamp": dict(floor=("#5c7c3a", "#4f6d33"), wall=None, pieces=[("b", -30, -14, 40, 24, 0.1, "#2b5d34"), ("b", 18, -16, 34, 22, 0.1, "#2b5d34")] + [("c", -34 + 8 * i, -18 - (i % 3) * 6, 1, 10 + (i % 4) * 2, "#5c4a32") for i in range(9)] + [("trees", 24, -60, -16, "#3b6b32")] + [("c", -20 + 9 * i, -9, 0.8, 0.2, "#69db7c") for i in range(5)]),
}


def _wallkit(B, d, wall, floor_col):
    if not wall:
        return
    W = mat("mw_wall", wall, 0.85)
    B.box((0, -18, 6), (120.0, 0.6, 12.0), W)
    B.box((0, -18, 0.3), (120.0, 0.7, 0.6), mat("mw_trim", "#ffffff", 0.6))


def build_spec(name, rng, lk):
    d = SPECS[name]
    night = X._night(lk)
    c1, c2 = d["floor"]
    if night:
        c1, c2 = (S.hexcol(c1) and c1), c2
    plane("mw_floor", -900, -900, 900, 900, 0.0, _noise_mat("mw_floor", c1, c2, scale=22.0, rough=0.85))
    B = Batch("mw_" + name)
    _wallkit(B, d, d["wall"], c1)
    cache = {}
    def M(col, glow=False):
        k = (col, glow)
        if k not in cache:
            cache[k] = emit_mat("mwg" + col, col, 2.5) if glow else mat("mw" + col, col, 0.7)
        return cache[k]
    for p in d["pieces"]:
        k = p[0]
        if k == "b":
            _, x, y, w, dd, h, col = p[:7]
            B.box((x, y, h / 2.0), (w, dd, h), M(col), p[7] if len(p) > 7 else 0.0)
        elif k == "g":
            _, x, y, w, dd, h, col = p[:7]
            B.box((x, y, h / 2.0 + 1.0), (w, dd, h), M(col, True))
        elif k == "c":
            _, x, y, r, h, col = p
            B.cone((x, y, 0.0), r, r, h, M(col), 12)
        elif k == "k":
            _, x, y, r, h, col = p
            B.cone((x, y, 0.0), r, 0.3, h, M(col), 10)
        elif k in ("trees", "pines"):
            _, n, y0, y1, leaf = p
            lm, tm = M(leaf), M("#6b4423")
            for _ in range(n):
                x, y = rng.uniform(-70, 70), rng.uniform(y0, y1)
                if -26 < x < 26 and y > -12:
                    continue
                s = rng.uniform(1.6, 2.8)
                if k == "pines":
                    S.lowpoly_pine(B, x, y, s, lm, tm)
                else:
                    import sets_school as K
                    K._round_tree(B, x, y, s, lm, tm, rng)
    B.build()
    X._lights(lk, 3, 650 if night else 260)
