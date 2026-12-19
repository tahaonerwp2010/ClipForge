"""Classroom: school room open toward -Y (camera side), 14 x 12 m.
Layout (relative to at=[ox, oy]): chalkboard on the back wall (y=oy+5.6), teacher's desk at (ox+2.6, oy+3.6),
3 rows x 4 student desks at y = oy+1.4, oy-0.4, oy-2.2 (x = ox-3.6, -1.2, 1.2, 3.6), windows on the left wall.
STANDING SPOTS: teacher (ox, oy+4.4) rot 0 in front of the board; students sit/stand behind desks at (desk_x, desk_y+0.55)
rot 0 (facing the camera) or rot 180 (facing the teacher). Leave y < oy-3 free for cameras.
"""
import math

import bpy
from __main__ import LAMPS, box, bush, ground_mat, hexrgb, link, mat, prim, tex_mat, text


def desk(x, y):
    box("desktop", (1.1, 0.7, 0.06), (x, y, 0.78), ground_mat("#c8945a", 4, 0.1), 0.01)
    for lx in (-0.48, 0.48):
        for ly in (-0.28, 0.28):
            box("dleg", (0.05, 0.05, 0.76), (x + lx, y + ly, 0.38), "#555b66", 0)
    box("chair", (0.5, 0.45, 0.06), (x, y + 0.55, 0.5), "#2f6fb5", 0.02)
    box("chairback", (0.5, 0.06, 0.45), (x, y + 0.8, 0.75), "#2f6fb5", 0.02)
    box("book", (0.3, 0.22, 0.05), (x - 0.2, y - 0.05, 0.84), ["#e63946", "#1d3557", "#2a9d8f", "#f4a261"][int(abs(x * 3 + y)) % 4], 0.005)


def build(spec):
    ox, oy = spec["at"][0], spec["at"][1]
    box("floor", (14, 12, 0.1), (ox, oy, 0.05), ground_mat("#b98b5e", 5, 0.12), 0)
    box("tiles", (14, 12, 0.01), (ox, oy, 0.105), tex_mat("bricks", "#d9cbb0", 0.35, 0.05), 0)
    box("backwall", (14, 0.3, 5), (ox, oy + 6, 2.5), tex_mat("plain", "#f2e6c9", 1, 0.04), 0)
    box("wainscot", (14, 0.32, 1.1), (ox, oy + 5.98, 0.55), tex_mat("siding", "#9fc5e8", 1.5, 0.03), 0)
    for sx in (-1, 1):
        box("sidewall", (0.3, 12, 5), (ox + sx * 7, oy, 2.5), tex_mat("plain", "#efe2c4", 1, 0.04), 0)
    box("board", (6.5, 0.1, 2.2), (ox, oy + 5.8, 2.4), mat("#24463a", 0.8), 0.02)
    box("boardframe", (6.8, 0.08, 2.5), (ox, oy + 5.84, 2.4), "#8b5a2b", 0.02)
    text("NO LAUGHING\nIN CLASS", (ox - 1.2, oy + 5.72, 2.6), 0.32, "#f5f5f5", extrude=0.0)
    text("2 + 2 = 4", (ox + 1.9, oy + 5.72, 2.1), 0.26, "#ffe08a", extrude=0.0)
    box("chalktray", (6.5, 0.15, 0.06), (ox, oy + 5.7, 1.28), "#8b5a2b", 0.01)
    box("clockface", (0.6, 0.05, 0.6), (ox + 4.6, oy + 5.82, 3.9), "#ffffff", 0.2)
    box("clockhand", (0.04, 0.02, 0.24), (ox + 4.6, oy + 5.78, 3.98), "#111111", 0)
    for k, (c, t) in enumerate([("#ffd166", "A B C"), ("#06d6a0", "READ!"), ("#ef476f", "MATH")]):
        box("poster", (1.0, 0.04, 1.2), (ox - 5.6 + k * 1.3, oy + 5.82, 3.1), c, 0.01)
        text(t, (ox - 5.6 + k * 1.3, oy + 5.78, 3.1), 0.2, "#222222", extrude=0.0)
    for k in range(3):                                         # windows on the left wall
        y = oy - 3 + k * 3.2
        box("window", (0.1, 1.8, 1.6), (ox - 6.83, y, 2.6), mat("#bfe3ff", 0.1, 0.6), 0.02)
        box("wframe", (0.08, 1.95, 1.75), (ox - 6.8, y, 2.6), "#ffffff", 0.01)
    box("tdesk", (2.2, 1.0, 0.85), (ox + 2.6, oy + 3.6, 0.43), "#7a4b2a", 0.03)
    prim("sphere", "apple", (ox + 2.1, oy + 3.5, 0.95), "#d62828", radius=0.08)
    box("tbooks", (0.5, 0.35, 0.25), (ox + 3.2, oy + 3.6, 0.98), "#1d3557", 0.01)
    for row, y in enumerate((1.4, -0.4, -2.2)):
        for x in (-3.6, -1.2, 1.2, 3.6):
            desk(ox + x, oy + y)
    for k in range(3):
        box("shelfc", (0.4, 2.2, 1.2), (ox + 6.6, oy - 2 + k * 2.4, 0.6), "#8b5a2b", 0.02)
    bush(ox - 6.2, oy + 5.2, 0.7)
    globe = prim("sphere", "globe", (ox + 3.6, oy + 3.4, 1.15), tex_mat("dots", "#3a86ff", 6, 0.0), radius=0.18)
    L = bpy.data.lights.new("classlight", "AREA"); L.energy = 250; L.size = 8; L.color = hexrgb("#fff4dd")[:3]
    lo = link(bpy.data.objects.new("classlight", L)); lo.location = (ox, oy + 1, 4.8)
