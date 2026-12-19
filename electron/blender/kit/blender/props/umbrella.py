"""Open umbrella standing on its tip, slightly tilted. spec: at [x, y] or [x, y, z], color, rot."""
import math

from __main__ import box, empty, prim


def build(spec):
    x, y = spec["at"][0], spec["at"][1]; z = spec["at"][2] if len(spec["at"]) > 2 else 0.0
    r = empty("umbrella", (x, y, z), spec.get("rot", 0)); r.rotation_euler.x = math.radians(spec.get("tilt", 12))
    c = spec.get("color", "#e63946")
    prim("cone", "canopy", (0, 0, 1.05), c, r, radius1=0.62, radius2=0.04, depth=0.32, vertices=8)
    prim("sphere", "tip", (0, 0, 1.24), "#333333", r, radius=0.03)
    box("shaft", (0.03, 0.03, 1.0), (0, 0, 0.5), "#333333", 0.0, r)
    prim("torus", "handle", (0.06, 0, 0.05), "#5b3a1e", r, rot=(90, 0, 0), major_radius=0.06, minor_radius=0.018)
    return r
