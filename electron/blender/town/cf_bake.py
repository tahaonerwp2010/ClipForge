"""ClipForge driver: clip folder (plan.json + timings.json) -> bake.json per beat (+ manifest.json).
Runs inside Blender's Python (numpy is bundled) or plain python:  blender -b --python cf_bake.py -- <clipdir>"""
import json, os, sys
HERE = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, os.path.join(HERE, "bounce", "tools"))
argv = sys.argv[sys.argv.index("--") + 1:] if "--" in sys.argv else sys.argv[1:]
clip = os.path.abspath(argv[0])
import plan_story, anim  # noqa: E402
FPS, SEGMENTS, frames_of, build = plan_story.load(clip)
man = []
problems = []
for i, seg in enumerate(SEGMENTS):
    name, t0, t1, set_name = seg[:4]
    f0, f1 = frames_of(t0, t1)
    d = os.path.join(clip, "segs", str(i)); os.makedirs(d, exist_ok=True)
    bp = os.path.join(d, "bake.json")
    if not os.path.exists(bp):
        try:
            S = build(i)
            anim.save(S.bake(FPS), bp)
        except Exception as e:                       # one bad beat must not kill the video: stage it plainly
            import traceback; problems.append("beat %d: %s" % (i, e)); traceback.print_exc()
            try:
                plan = plan_story.Plan(clip); b = plan.p["beats"][i]
                for k in ("do", "shots", "bus", "props"): b.pop(k, None)
                b["set"] = b.get("set", "baseplate")
                S = plan_story.build_beat(plan, i); anim.save(S.bake(FPS), bp)
            except Exception as e2:
                problems.append("beat %d again: %s" % (i, e2)); continue
    n = len(json.load(open(bp))["frames"])
    man.append(dict(i=i, name=name, f0=f0, f1=f1, frames=n, set=set_name))
# ---- foley (footsteps per surface, body falls, cloth, whooshes at place changes) -> foley.wav (mono, 44.1 kHz)
foley_path = None
try:
    import wave
    import numpy as np
    import foley
    SR = 44100
    fx, prev = [], None
    for m in man:
        bake = json.load(open(os.path.join(clip, "segs", str(m["i"]), "bake.json")))
        e, _amb = foley.segment(bake, m["f0"] / FPS, m["set"], prev)
        fx += e
        prev = m["set"]
        for ef in bake.get("effects", []):
            if ef.get("kind") == "sfx":
                fx.append([round(m["f0"] / FPS + ef["t"], 3), ef["name"], ef.get("gain", 1.0), ef.get("dur")])
    total = (man[-1]["f1"] if man else 0) / FPS + 1.0
    out = np.zeros(int(total * SR) + SR)
    cache = {}
    import glob, random
    LIB = os.path.join(HERE, "assets", "sfx")
    ALIAS = {"thud": "hit_soft", "pop": "ui_pop", "tick": "ui_toggle"}

    def load(f):
        w = wave.open(f)
        raw = np.frombuffer(w.readframes(w.getnframes()), dtype=np.int16).astype(np.float32) / 32768
        if w.getnchannels() > 1:
            raw = raw.reshape(-1, w.getnchannels()).mean(1)
        if w.getframerate() != SR:
            raw = np.interp(np.arange(int(len(raw) * SR / w.getframerate())) * w.getframerate() / SR, np.arange(len(raw)), raw)
        return raw

    def sample(name, t):
        name = ALIAS.get(name, name)
        if name not in cache:
            fs = sorted(glob.glob(os.path.join(LIB, name + "_[0-9]*.wav"))) or sorted(glob.glob(os.path.join(LIB, name + ".wav")))
            cache[name] = []
            for f in fs:
                try:
                    cache[name].append(load(f))
                except Exception:
                    pass
        v = cache[name]
        return v[int(t * 1000 + 7) % len(v)] if v else None
    n_fx = 0
    for ev in sorted(fx, key=lambda e: e[0]):
        t, name, gain = ev[:3]
        x = sample(name, t)
        if x is None:
            continue
        if len(ev) > 3 and ev[3]:
            L = int(ev[3] * SR)
            if L < len(x):
                x = x[:L].copy(); f = min(L // 2, int(0.25 * SR)); x[-f:] *= np.linspace(1, 0, f)
        i = int(max(0, t) * SR); k = min(len(x), len(out) - i)
        if k > 0:
            out[i:i + k] += x[:k] * gain * 0.55; n_fx += 1
    if n_fx:
        foley_path = os.path.join(clip, "foley.wav")
        w = wave.open(foley_path, "w"); w.setnchannels(1); w.setsampwidth(2); w.setframerate(SR)
        w.writeframes((np.clip(out, -1, 1) * 32767).astype(np.int16).tobytes()); w.close()
except Exception as e:                                # sound is a bonus: never stop the picture
    import traceback; traceback.print_exc(); problems.append("foley: %s" % e)
json.dump(dict(fps=FPS, segs=man, problems=problems, foley=foley_path), open(os.path.join(clip, "manifest.json"), "w"))
print("BAKED", len(man), "of", len(SEGMENTS), "problems", len(problems))
