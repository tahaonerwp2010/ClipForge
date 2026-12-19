"""Automatic shot check (run by: python tools/run.py <project> check, and before every stills/preview).

For every shot, at 60% of its length:
  BLOCKED   something (tree, sign, wall, another character) sits between the camera and the subject
  INSIDE    the camera is inside an object
  AWAY      close-up but the subject's face points away from the camera (more than 65 degrees)
  HIDDEN    the subject is not visible at that moment (check its "show" times)
Writes <project>/shot_check.json and prints one CHECK line per problem.
"""
import bpy
import json
import math
import sys
from pathlib import Path

from mathutils import Vector

PROJ = Path(sys.argv[sys.argv.index("--") + 1]).resolve()
rep = json.loads((PROJ / "build_report.json").read_text())
scene = json.loads((PROJ / "scene.json").read_text())
sc = bpy.context.scene
cam = sc.camera
tgt = bpy.data.objects["cam_target"]
ids = set(rep.get("characters") or [c["id"] for c in scene.get("characters", [])])
roots = {o.name: o for o in bpy.data.objects if o.name in ids}


def root_of(o):
    while o.parent:
        o = o.parent
    return o


problems = []
for i, (f0, f1) in enumerate(rep["shots"]):
    f = int(f0 + (f1 - f0) * 0.6)
    sc.frame_set(f)
    dg = bpy.context.evaluated_depsgraph_get()
    o = cam.matrix_world.translation.copy(); t = tgt.matrix_world.translation.copy()
    sh = scene["shots"][i]; label = f"S{i + 1} ({sh['line']} @{sh.get('from', 0)})"
    # subject = visible character whose head is nearest to the look point
    subj, best = None, 1.3
    for name, r in roots.items():
        if r.matrix_world.to_scale().x < 0.01:
            continue
        head = r.matrix_world @ Vector((0, 0, 1.87))
        d = min((head - t).length, (r.matrix_world.translation + Vector((0, 0, 0.9)) - t).length)
        if d < best:
            subj, best = r, d
    hidden = [n for n, r in roots.items() if r.matrix_world.to_scale().x < 0.01 and (r.matrix_world.translation - t).length < 1.0]
    if subj is None and hidden:
        problems.append({"shot": i + 1, "type": "HIDDEN", "what": hidden[0], "msg": f"{label}: subject '{hidden[0]}' is hidden at this time"})
    dvec = t - o; dist = dvec.length
    hit, loc, nrm, idx, obj, mtx = sc.ray_cast(dg, o, dvec.normalized(), distance=dist * 0.98)
    if hit:
        r = root_of(getattr(obj, "original", obj)); hd = (loc - o).length
        if subj is None or r.name != subj.name:
            if hd < 0.08:
                problems.append({"shot": i + 1, "type": "INSIDE", "what": r.name, "msg": f"{label}: camera is inside '{r.name}'"})
            elif hd < dist * 0.85:
                problems.append({"shot": i + 1, "type": "BLOCKED", "what": r.name,
                                 "msg": f"{label}: view blocked by '{r.name}' {hd:.1f} m from the camera"})
    # every visible character whose head is near the look point must also be reachable (catches partial blocks)
    for name, r in roots.items():
        if r.matrix_world.to_scale().x < 0.01:
            continue
        head = r.matrix_world @ Vector((0, 0, 1.87))
        if (head - t).length > 2.2 or (head - o).length < 0.3:
            continue
        hv = head - o
        h2, loc2, _, _, obj2, _ = sc.ray_cast(dg, o, hv.normalized(), distance=hv.length * 0.97)
        if h2:
            r2 = root_of(getattr(obj2, "original", obj2))
            if r2.name != name and (loc2 - o).length < hv.length * 0.9 and not any(p["shot"] == i + 1 and p["what"] == r2.name for p in problems):
                problems.append({"shot": i + 1, "type": "BLOCKED", "what": r2.name,
                                 "msg": f"{label}: '{name}' is hidden behind '{r2.name}'"})
    if subj is not None and dist < 3.5 and not subj.name.startswith("dog"):
        face = subj.matrix_world.to_3x3() @ Vector((0, -1, 0)); face.z = 0
        to_cam = o - subj.matrix_world.translation; to_cam.z = 0
        if face.length > 1e-6 and to_cam.length > 1e-6:
            ang = math.degrees(face.normalized().angle(to_cam.normalized()))
            if ang > 65:
                problems.append({"shot": i + 1, "type": "AWAY", "what": subj.name,
                                 "msg": f"{label}: close-up but '{subj.name}' faces {ang:.0f} deg away from the camera"})

for p in problems:
    print("CHECK:", p["msg"])
(PROJ / "shot_check.json").write_text(json.dumps(problems, indent=2))
print(f"OK: checked {len(rep['shots'])} shots, {len(problems)} problems")
