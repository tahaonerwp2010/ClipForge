"""A small dark rain cloud with falling drops (for indoor/outdoor rain). spec: at [x, y, z_cloud], width (3), show.
Drops loop forever; use "show" to make it appear at the right moment."""
import random

import bpy
from __main__ import box, empty, mat, prim


def build(spec):
    x, y, z = spec["at"][0], spec["at"][1], (spec["at"][2] if len(spec["at"]) > 2 else 3.6)
    w = spec.get("width", 3.0); rng = random.Random(7)
    r = empty("raincloud", (x, y, z))
    for k in range(6):
        prim("ico", "puff", (rng.uniform(-w / 2, w / 2), rng.uniform(-0.5, 0.5), rng.uniform(-0.15, 0.2)), mat("#5d6472", 1.0), r,
             subdivisions=2, radius=rng.uniform(0.45, 0.7), scale=(1.3, 1, 0.8))
    drop_mat = mat("#7fb8ff", 0.1, 0.6, 0.7)
    for k in range(55):
        d = box("drop", (0.025, 0.025, 0.22), (rng.uniform(-w / 2, w / 2), rng.uniform(-0.6, 0.6), -0.3), drop_mat, 0.0, r)
        period = rng.randint(16, 24); off = rng.randint(0, period)
        d.location.z = -0.3; d.keyframe_insert("location", index=2, frame=1 + off)
        d.location.z = -z; d.keyframe_insert("location", index=2, frame=1 + off + period)
        for fc in (d.animation_data.action.fcurves if hasattr(d.animation_data.action, "fcurves") else []):
            for kp in fc.keyframe_points:
                kp.interpolation = "LINEAR"
            fc.modifiers.new("CYCLES")
        try:                                          # Blender 4.4+ layered actions
            for layer in d.animation_data.action.layers:
                for strip in layer.strips:
                    for cb in strip.channelbags:
                        for fc in cb.fcurves:
                            for kp in fc.keyframe_points:
                                kp.interpolation = "LINEAR"
                            if not fc.modifiers:
                                fc.modifiers.new("CYCLES")
        except AttributeError:
            pass
    return r
