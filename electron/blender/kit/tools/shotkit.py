"""Helpers for writing a project's make_scene.py (imported by it). They do the geometry so shots frame correctly:

    from shotkit import *
    me = char("me", "me", (9.0, 6.8), rot=25)                     # id, look preset (config/looks.json), position
    shots.append(closeup(me, line=7))                             # face fills the frame, camera in front of the face
    shots.append(medium(me, line=7, frm=0.5))                     # waist up
    shots.append(two_shot(me, mia, line=8))                       # both characters
    shots.append(wide((4, 5, 1.6), line=1, back=9, height=2.6))   # establishing shot of a place

Conventions (same as the builder):
  - Ground is z = 0, sidewalks z = 0.16. Positions are metres.
  - rot = 0 means the character faces -Y (towards a camera standing at smaller y). rot = 90 faces +X, -90 faces -X.
  - A character is about 2.1 m tall at scale 1 (head centre at z + 1.87*scale). Kids: scale 0.7-0.8.
  - Close-ups put the camera on the line the face points along, so faces never turn away.
"""
import math

CHARS = {}
HEAD = 1.87


def L(n, t=0.0):
    return {"line": f"L{n}", "t": t}


def span(a, b=None):
    return {"from": a, **({"to": b} if b else {})}


def char(id, look, at, rot=0, z=0.0, scale=None, **kw):
    """Register a character; returns the dict that goes into scene['characters']."""
    c = {"id": id, "like": look, "at": list(at), "rot": rot, "z": z, **kw}
    if scale is not None:
        c["scale"] = scale
    CHARS[id] = c
    return c


def head_of(c, scale_default=1.0):
    s = c.get("scale", LOOK_SCALES.get(c.get("like"), scale_default))
    return (c["at"][0], c["at"][1], c.get("z", 0.0) + HEAD * s)


def facing(c, extra=0.0):
    a = math.radians(c.get("rot", 0) + extra)
    return (math.sin(a), -math.cos(a))


LOOK_SCALES = {}


def set_look_scales(looks):
    for k, v in looks.items():
        if "scale" in v:
            LOOK_SCALES[k] = v["scale"]


def _shot(line, frm, cam, look, lens, push, time, **kw):
    return {"line": f"L{line}" if isinstance(line, int) else line, "from": frm, "cam": [round(v, 3) for v in cam],
            "look": [round(v, 3) for v in look], "lens": lens, "push": push, "time": time, **kw}


def closeup(c, line, frm=0.0, dist=1.45, lens=42, side=0.0, push=0.15, time="day", up=0.06):
    """Face close-up. side = degrees to swing around the face (-35..35 keeps the face readable)."""
    hx, hy, hz = head_of(c); fx, fy = facing(c, side)
    return _shot(line, frm, (hx + fx * dist, hy + fy * dist, hz + up), (hx, hy, hz), lens, push, time)


def medium(c, line, frm=0.0, dist=3.2, lens=32, side=0.0, push=0.1, time="day"):
    hx, hy, hz = head_of(c); fx, fy = facing(c, side)
    s = (hz - c.get("z", 0.0)) / HEAD
    return _shot(line, frm, (hx + fx * dist, hy + fy * dist, hz - 0.15 * s), (hx, hy, hz - 0.45 * s), lens, push, time)


def two_shot(a, b, line, frm=0.0, dist=3.6, lens=30, push=0.1, time="day"):
    ax, ay, az = head_of(a); bx, by, bz = head_of(b)
    mx, my, mz = (ax + bx) / 2, (ay + by) / 2, min(az, bz)
    fa, fb = facing(a), facing(b)
    fx, fy = fa[0] + fb[0], fa[1] + fb[1]
    n = math.hypot(fx, fy) or 1.0
    if n < 0.3:                                   # facing each other: look from the side that sees both faces
        fx, fy = (by - ay), -(bx - ax); n = math.hypot(fx, fy) or 1.0
        if fy > 0:
            fx, fy = -fx, -fy
    fx, fy = fx / n, fy / n
    return _shot(line, frm, (mx + fx * dist, my + fy * dist, mz), (mx, my, mz - 0.35), lens, push, time)


def over_shoulder(a, b, line, frm=0.0, lens=40, push=0.1, time="day"):
    """Camera behind a's shoulder looking at b's face."""
    ax, ay, az = head_of(a); bx, by, bz = head_of(b)
    dx, dy = bx - ax, by - ay; n = math.hypot(dx, dy) or 1.0
    px, py = -dy / n * 0.45, dx / n * 0.45
    return _shot(line, frm, (ax - dx / n * 0.9 + px, ay - dy / n * 0.9 + py, az + 0.1), (bx, by, bz), lens, push, time)


def wide(look, line, frm=0.0, back=8.0, height=2.6, lens=24, push=0.1, time="day", angle=0.0):
    """Establishing shot of a place: camera `back` metres in front (-Y side) of the look point."""
    a = math.radians(angle)
    lx, ly, lz = look
    return _shot(line, frm, (lx + math.sin(a) * back, ly - math.cos(a) * back, height), look, lens, push, time)


def insert(point, line, frm=0.0, dist=1.2, lens=40, push=0.12, time="day", from_dir=(0, -1), up=0.3):
    """Close shot of an object (sign, book, jar): camera dist metres away along from_dir, a little above."""
    x, y, z = point; n = math.hypot(*from_dir) or 1.0
    return _shot(line, frm, (x + from_dir[0] / n * dist, y + from_dir[1] / n * dist, z + up), point, lens, push, time)
