"""Render frames from projects/<slug>/<slug>.blend.

Run:  blender --background projects/<slug>/<slug>.blend --python blender/render_frames.py -- <slug> <mode> [frames...]
modes:
  stills  : the given frame numbers (or every shot's middle) at half size  -> projects/<slug>/stills/
  preview : every frame at half size, fewer samples                          -> projects/<slug>/frames_preview/
  final   : every frame at full size                                         -> projects/<slug>/frames_final/
Optional extra args: --start N --end N (render a range only, for re-doing one part).
"""
import bpy
import json
import sys
from pathlib import Path

argv = sys.argv[sys.argv.index("--") + 1:]
SLUG, MODE = argv[0], argv[1]
rest = argv[2:]
KIT = Path(__file__).resolve().parent.parent
PROJ = Path(SLUG) if Path(SLUG).is_absolute() else KIT / "projects" / SLUG
WORLD = json.loads((KIT / "config" / "world.json").read_text(encoding="utf-8"))
scene = bpy.context.scene
r = scene.render


def opt(name, default=None):
    if name in rest:
        i = rest.index(name); v = rest[i + 1]; del rest[i:i + 2]; return int(v)
    return default


QUAL = None
if "--q" in rest:
    _i = rest.index("--q"); QUAL = rest[_i + 1]; del rest[_i:_i + 2]
start, end = opt("--start"), opt("--end")
frames = [int(x) for x in rest if x.lstrip("-").isdigit()]


def set_samples(n):
    for attr in ("taa_render_samples",):
        try:
            setattr(scene.eevee, attr, n)
        except Exception:
            pass
    if r.engine == "CYCLES":
        scene.cycles.samples = n
        scene.cycles.use_denoising = True


if r.engine == "CYCLES":
    try:
        prefs = bpy.context.preferences.addons["cycles"].preferences
        for dev in ("OPTIX", "CUDA", "HIP", "METAL", "ONEAPI"):
            try:
                prefs.compute_device_type = dev; prefs.get_devices()
                if any(d.type == dev for d in prefs.devices):
                    for d in prefs.devices:
                        d.use = True
                    scene.cycles.device = "GPU"; break
            except Exception:
                continue
    except Exception:
        pass

r.image_settings.file_format = "PNG"
r.image_settings.color_mode = "RGB"
r.use_file_extension = True

if MODE == "stills":
    r.resolution_percentage = 50
    set_samples(int(WORLD.get("still_samples", 16)))
    out = PROJ / "stills"; out.mkdir(exist_ok=True)
    for f in out.glob("*.png"):
        f.unlink()
    if not frames:
        frames = []
        ms = sorted(scene.timeline_markers, key=lambda m: m.frame)
        for i, m in enumerate(ms):
            nxt = ms[i + 1].frame if i + 1 < len(ms) else scene.frame_end
            frames += [int(m.frame + (nxt - m.frame) * 0.4), int(m.frame + (nxt - m.frame) * 0.85)]
    for f in sorted(set(frames)):
        scene.frame_set(f)
        r.filepath = str(out / f"f{f:05d}.png")
        bpy.ops.render.render(write_still=True)
    print(f"STILLS OK: {len(set(frames))} -> {out}")
else:
    final = MODE == "final"
    r.resolution_percentage = 100 if final else 50
    set_samples(int(WORLD.get("samples", 64)) if final else int(WORLD.get("preview_samples", 8)))
    out = PROJ / ("frames_final" if final else "frames_preview"); out.mkdir(exist_ok=True)
    if QUAL:   # the app picks size + quality; frames always go to frames_final
        w, h, smp = {"draft": (540, 960, 4), "good": (720, 1280, 14), "best": (1080, 1920, 32)}.get(QUAL, (720, 1280, 14))
        r.resolution_x, r.resolution_y, r.resolution_percentage = w, h, 100
        set_samples(smp); out = PROJ / "frames_final"; out.mkdir(exist_ok=True)
        r.image_settings.file_format = "JPEG"; r.image_settings.quality = 93; r.image_settings.color_mode = "RGB"
    if start is None and end is None:
        for f in out.glob("*.png"):
            f.unlink()
    scene.frame_start = start or scene.frame_start
    scene.frame_end = end or scene.frame_end
    r.filepath = str(out) + "/"
    bpy.ops.render.render(animation=True)
    print(f"RENDER OK: frames {scene.frame_start}-{scene.frame_end} -> {out}")
