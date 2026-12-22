"""Turns a ClipForge story plan (plan.json) into the kit's scene.json + timeline.json, then builds the .blend.

Run inside Blender:  blender -b --factory-startup --python director.py -- <project folder>
plan.json (written by the app): {fps, total, cast:{id:{name,gender,look}}, shots:[{t0,t1,a0,a1,set,cam,move,orbitDir,chars,speaker,emotion,act,fx,prop,deco,text,time}], crowd, look:{time}}
"""
import json
import math
import random
import runpy
import sys
from pathlib import Path

HERE = Path(__file__).resolve().parent
KIT = HERE / "kit"
PROJ = Path(sys.argv[sys.argv.index("--") + 1]).resolve()
sys.path.insert(0, str(KIT / "tools"))
from shotkit import *  # noqa: E402,F401,F403
import shotkit as sk  # noqa: E402

PLAN = json.loads((PROJ / "plan.json").read_text(encoding="utf-8"))
LOOKS = json.loads((KIT / "config" / "looks.json").read_text(encoding="utf-8"))
FPS = int(PLAN.get("fps", 30))
R = random.Random(7)

# ---------------------------------------------------------------- sets: blocky name -> kit set, where people stand, which light
#   stand = (dx, dy, z) from the set origin; indoor sets use the "indoor" light
SETS = {
    "street": ("street", {}, (0, 4.8, 0.16), "day"), "classroom": ("classroom", {}, (-1.3, 3.0, 0), "indoor"), "library": ("library", {}, (0, 1.7, 0), "indoor"),
    "forest": ("forest", {}, (0, -0.5, 0), "day"),
}
for _n in ("bedroom", "livingroom", "kitchen", "office", "store", "restaurant", "hospital", "gym", "lab", "bank", "jail", "castle"):
    SETS[_n] = ("room", {"theme": _n}, (0, 0.2 if _n not in ("restaurant", "kitchen") else 0.0, 0), "indoor")
for _n in ("park", "beach", "farm", "mountain", "desert", "snow", "rooftop", "ship", "cave", "space", "underwater", "volcano", "stadium", "carnival", "graveyard", "spooky"):
    SETS[_n] = ("field", {"theme": _n}, (0, 1.5 if _n not in ("rooftop", "ship", "space") else 0.5, 0.5 if _n == "rooftop" else 0), "day")
LIGHT = {"cave": "dim", "volcano": "dim", "space": "night", "graveyard": "night", "spooky": "night", "jail": "dim"}
GAP = 100.0

HAIR = {"short": "messy", "spiky": "spiky", "long": "long", "bun": "bun", "pigtails": "pigtails", "curly": "messy", "afro": "messy", "mohawk": "spiky", "ponytail": "ponytail", "bald": "bald"}
HAT = {"cop": "police", "wizard": "wizard", "chef": "chef", "crown": "crown", "helmet": "helmet", "cap": "cap", "beanie": "beanie", "hood": "hood", "headband": "headband", "witch": "witch"}
FACE = {"neutral": "flat", "happy": "smile", "laugh": "laugh", "sad": "sad", "shock": "shock", "scared": "scared", "angry": "angry", "sleepy": "flat", "smirk": "sly", "shy": "worried"}

# blocky act -> one of the kit's motion primitives
ACT = {"idle": "idle", "talk": "talk", "walk": "walk", "run": "run", "sneak": "sneak", "wave": "wave", "jump": "jump", "cheer": "cheer", "dance": "dance", "scared": "scared",
       "sad": "sad", "cry": "sad", "laugh": "laugh", "point": "point", "angry": "angry", "shrug": "shrug", "fall": "fall", "hit": "hit", "die": "fall", "faint": "fall", "sleep": "sleep",
       "punch": "punch", "kick": "kick", "shoot": "shoot", "cast": "shoot", "throw": "throw", "hug": "hug", "dodge": "dodge", "fly": "fly", "sit": "sit", "eat": "handface", "drink": "handface",
       "read": "read", "write": "read", "kneel": "kneel", "propose": "kneel", "clap": "clap", "salute": "salute", "bow": "bow", "flex": "flex", "karate": "punch", "swim": "swim", "climb": "climb",
       "dig": "dig", "phone": "handface", "selfie": "handface", "facepalm": "handface", "think": "think", "peek": "sneak",
       "sword": "punch", "slash": "punch", "dash": "run", "spin": "dance", "backflip": "jump", "panic": "scared", "shiver": "scared", "celebrate": "cheer", "tired": "sad", "meditate": "sit",
       "sing": "talk", "guitar": "dance", "carry": "walk", "march": "walk", "crawl": "sneak", "pray": "kneel", "shush": "point", "drive": "sit"}
ATTACK = {"punch", "kick", "shoot", "throw", "hit", "fall", "dodge"}   # acts that need an opponent in front of the character


def clean_look(lk, gender):
    lk = lk or {}
    sleeves = "long" if lk.get("extra") == "labcoat" else "short"
    out = {"skin": lk.get("skin", "#f2c48d"), "hair": HAIR.get(lk.get("hair", "short"), "messy"), "hairColor": lk.get("hairColor", "#3a2a1a"),
           "top": {"pattern": "plain", "color": "#f4f4f4" if lk.get("extra") == "labcoat" else lk.get("shirt", "#3b82f6"), "sleeves": sleeves},
           "bottom": {"pattern": "plain", "color": lk.get("pants", "#334155")}, "shoes": "#f1f1f1", "extras": []}
    if lk.get("extra") in ("tie", "badge", "apron"):
        out["extras"].append(lk["extra"])
    if lk.get("extra") == "vest":
        out["extras"].append("suspenders")
    if lk.get("extra") == "cape":
        out["cape"] = lk.get("shirt", "#7c3aed")
    if lk.get("hat") in HAT:
        out["hat"] = HAT[lk["hat"]]; out["hatColor"] = lk.get("hatColor", "#d33333")
    for k in ("glasses", "beard", "mask"):
        if lk.get(k):
            out[k] = True
    if lk.get("ghost"):
        out["ghost"] = lk.get("ghostColor", "#bfe9ff")
    if gender == "f" and out["hair"] in ("long", "pigtails", "bun", "ponytail"):
        out["dress"] = True; out["bottom"] = {"skin": True}
    return out


# ---------------------------------------------------------------- placement
set_at, set_order = {}, []
for sh in PLAN["shots"]:
    if sh["set"] not in set_at:
        set_at[sh["set"]] = (len(set_order) * GAP, 0.0); set_order.append(sh["set"])
sets_out = []
for name in set_order:
    kind, opts, _stand, _lt = SETS.get(name, SETS["street"])
    sets_out.append({"type": kind, "at": list(set_at[name]), **opts})
    if kind == "street":
        sets_out[-1].update({"length": 60, "houses": True, "cars": True})


def slots(n, dx0):
    gap = 1.35 if n > 1 else 0
    return [dx0 + (i - (n - 1) / 2) * gap for i in range(n)]


C, shots_out, props_out, sounds_out = [], [], [], []
LINES = []
cast = PLAN["cast"]
facing_scale = {k: 1.0 for k in cast}
by_id = {}
last_set = None
for i, sh in enumerate(PLAN["shots"]):
    ln = f"L{i + 1}"
    LINES.append({"id": ln, "type": "line", "text": sh.get("text", ""), "start": round(sh["t0"], 3), "end": round(sh["t1"], 3),
                  "words": [{"text": w["w"], "start": round(w["t0"], 3), "end": round(w["t1"], 3)} for w in PLAN.get("words", []) if sh["t0"] - 0.01 <= w["t0"] <= sh["t1"] + 0.01]})
    kit_set, _o, stand, lt = SETS.get(sh["set"], SETS["street"])
    ox, oy = set_at[sh["set"]]
    cx, cy, cz = ox + stand[0], oy + stand[1], stand[2]
    ids = list(sh["chars"])
    xs = slots(len(ids), 0)
    # a fight: attackers on the left, the ones they hit on the right, facing each other, so the action is seen from the side
    pair_fx = [f for f in (sh.get("fx") or []) if f.get("from") and f.get("to")]
    acts_ = {cid: ACT.get((sh.get("act") or {}).get(cid, "idle"), "idle") for cid in ids}
    fight = len(ids) > 1 and (bool(pair_fx) or sum(1 for a_ in acts_.values() if a_ in ATTACK) >= 1)
    place = {}
    tw_ = 0.0
    if fight:
        att = [c for c in ids if any(f["from"] == c for f in pair_fx) or (acts_[c] in ("punch", "kick", "shoot", "throw") and not any(f["to"] == c for f in pair_fx))]
        if not att:
            att = [sh["speaker"]] if sh.get("speaker") in ids else [ids[0]]
        tgt = [c for c in ids if c not in att]
        if not tgt:
            tgt = [att.pop()] if len(att) > 1 else []
        if tgt:
            tw_ = min(0.45, 0.8 / dur)
            for k, c in enumerate(att):
                place[c] = (-1.35 - 0.2 * (k % 2), (k - (len(att) - 1) / 2) * 1.0, 90)
            for k, c in enumerate(tgt):
                place[c] = (1.35 + 0.2 * (k % 2), (k - (len(tgt) - 1) / 2) * 1.0, -90)
        else:
            fight = False
    dur = max(0.3, sh["t1"] - sh["t0"])
    span_ = {"from": {"line": ln, "t": 0.0}, "to": {"line": ln, "t": 1.0}}
    members = []
    for k, cid in enumerate(ids):
        c = cast.get(cid, {}); lk = clean_look(c.get("look"), c.get("gender"))
        emo = FACE.get((sh.get("emotion") or {}).get(cid, "neutral"), "flat")
        act = ACT.get((sh.get("act") or {}).get(cid, "idle"), "idle")
        rot = max(-28, min(28, -xs[k] * 9)) if len(ids) > 1 else 0
        px_, py_ = xs[k], 0.0
        if fight and cid in place:
            px_, py_, rot = place[cid]
        spec = {"id": f"{cid}_s{i}", "look": lk, "at": [round(cx + px_, 3), round(cy + py_, 3)], "rot": rot, "z": cz, "face": emo, "show": [span_],
                "act": act, "actFrom": {"line": ln, "t": 0.0}, "actTo": {"line": ln, "t": 1.0}, "emo": emo,
                "speak": [{"line": ln, "t": 0.0}, {"line": ln, "t": 1.0}] if sh.get("speaker") == cid else None}
        if sh.get("speaker") == cid:
            a0 = (sh.get("a0", sh["t0"]) - sh["t0"]) / dur; a1 = (sh.get("a1", sh["t1"]) - sh["t0"]) / dur
            spec["speak"] = [{"line": ln, "t": round(max(0, a0), 3)}, {"line": ln, "t": round(min(1, a1), 3)}]
        if fight and cid in place and tw_ > 0:
            if place[cid][2] == 90 and act in ("punch", "kick"):      # the attacker runs in, then strikes
                spec["walk"] = [{"from": {"line": ln, "t": 0.0}, "to": {"line": ln, "t": round(tw_, 3)}, "start": [round(cx + px_ - 2.6, 3), round(cy + py_, 3)], "end": [round(cx + px_, 3), round(cy + py_, 3)], "step": 5, "amp": 44}]
                spec["actFrom"] = {"line": ln, "t": round(tw_, 3)}
            elif place[cid][2] == -90 and act in ("fall", "hit"):     # the one who is hit reacts at the moment of impact and is thrown back
                spec["actFrom"] = {"line": ln, "t": round(min(0.8, tw_ + 0.1), 3)}; spec["knock"] = True
        if lk.get("cape"):
            spec["cape"] = lk["cape"]
        C.append(spec); members.append(spec)
    # crowd in the background (idle people behind the cast)
    for j in range(int(PLAN.get("crowd", 0))):
        lk = clean_look(PLAN.get("crowdLooks", [{}])[j % max(1, len(PLAN.get("crowdLooks", [{}])))] if PLAN.get("crowdLooks") else {}, "m")
        bx = cx + (j - (PLAN.get("crowd", 0) - 1) / 2) * 2.3 + R.uniform(-0.4, 0.4); by = cy + 2.6 + (j % 2) * 1.2
        if kit_set in ("room", "classroom", "library") or sh["set"] in ("rooftop", "ship"):
            by = cy + 1.9 + (j % 2) * 0.9
        C.append({"id": f"crowd{j}_s{i}", "look": lk, "at": [round(bx, 3), round(by, 3)], "rot": R.uniform(-12, 12), "z": cz, "face": R.choice(["flat", "smile"]), "show": [span_], "act": "idle", "scale": 0.97})
    # camera
    m = members[0] if members else None
    spk = next((x for x in members if sh.get("speaker") and x["id"].startswith(sh["speaker"] + "_")), m)
    other = next((x for x in members if x is not spk), None)
    sk.CHARS.update({x["id"]: x for x in members})
    cam, lt2 = sh.get("cam", "medium"), sh.get("time") or PLAN.get("look", {}).get("time", "day")
    tm = LIGHT.get(sh["set"]) or (lt if lt == "indoor" else {"night": "night", "sunset": "dawn", "day": "day"}.get(lt2, "day"))
    if lt == "indoor" and lt2 == "night":
        tm = "dim"
    if kit_set in ("street", "forest", "field") and lt2 == "night":
        tm = "night"
    ang = 14 * sh.get("orbitDir", 1)
    mv = sh.get("move", "push")
    push = {"push": 0.22, "pull": -0.2, "dolly": 0.08, "crane": 0.1, "orbit": 0.1, "pan": 0.06, "tilt": 0.08}.get(mv, 0.1)

    def mk(kind):
        if fight and len(members) > 1 and kind in ("medium", "over", "low", "high", "wide"):
            L_ = next(x for x in members if x["at"][0] < cx); Rr = next((x for x in reversed(members) if x["at"][0] > cx), members[-1])
            return sk.two_shot(L_, Rr, ln, 0.0, dist=6.8 + 0.3 * len(members), lens=28, push=min(push, 0.06), time=tm)
        if kind == "wide" or not members:
            return sk.wide((cx, cy, 1.2), ln, 0.0, back=(6.6 if fight else 7.0), height=1.7, lens=26, push=push, time=tm, angle=ang)
        if kind == "high":
            return sk.wide((cx, cy, 0.8), ln, 0.0, back=6.0, height=5.0, lens=26, push=push, time=tm, angle=ang)
        if kind == "close":
            return sk.closeup(spk, ln, 0.0, dist=2.2, lens=38, side=ang * 0.6, push=max(push, 0.1), time=tm)
        if kind == "low":
            s = sk.medium(spk, ln, 0.0, dist=3.6, lens=28, side=ang * 0.7, push=push, time=tm); s["cam"][2] = round(s["cam"][2] - 0.9, 3); return s
        if kind == "over" and other is not None:
            return sk.over_shoulder(other, spk, ln, 0.0, lens=40, push=push, time=tm)
        if kind == "insert":
            return sk.insert((cx, cy - 0.4, cz + 1.2), ln, 0.0, dist=2.3, lens=36, push=max(push, 0.1), time=tm)
        if len(members) > 1:
            return sk.two_shot(members[0], members[-1], ln, 0.0, dist=3.7 + 0.5 * len(members), lens=30, push=push, time=tm)
        return sk.medium(spk, ln, 0.0, dist=3.6, lens=32, side=ang * 0.5, push=push, time=tm)
    s1 = mk(cam)
    px, py = s1["cam"][0] - s1["look"][0], s1["cam"][1] - s1["look"][1]
    nrm = math.hypot(px, py) or 1.0
    side = (-py / nrm, px / nrm)
    if mv == "orbit":
        s1["drift"] = [round(side[0] * 1.6 * sh.get("orbitDir", 1), 3), round(side[1] * 1.6 * sh.get("orbitDir", 1), 3), 0.0]
    elif mv == "dolly":
        s1["drift"] = [round(side[0] * 1.3 * sh.get("orbitDir", 1), 3), round(side[1] * 1.3 * sh.get("orbitDir", 1), 3), 0.0]; s1["lookDrift"] = s1["drift"]
    elif mv == "pan":
        s1["lookDrift"] = [round(side[0] * 1.2 * sh.get("orbitDir", 1), 3), round(side[1] * 1.2 * sh.get("orbitDir", 1), 3), 0.0]
    elif mv == "crane":
        s1["drift"] = [0.0, 0.0, 1.3]
    elif mv == "tilt":
        s1["lookDrift"] = [0.0, 0.0, 0.5]
    if sh.get("shake"):
        s1["shake"] = float(sh["shake"])
    shots_out.append(s1)
    # a second angle in the middle of long shots (cuts every ~2 s keep the pace of the reference reels)
    if dur > 3.4 and cam not in ("insert",) and members:
        alt = {"wide": "medium", "medium": "close", "close": "medium", "low": "medium", "high": "wide", "over": "close"}.get(cam, "medium")
        saved = cam; cam = alt
        s2 = mk(alt); s2["from"] = 0.55; s2["push"] = -0.12 if alt == "close" else 0.12; shots_out.append(s2); cam = saved
    # background story props (insert shots) + decorations
    pr = sh.get("prop")
    if pr:
        props_out.append({"type": "story_props", "kind": pr["type"], "text": pr.get("text", ""), "at": [round(cx, 3), round(cy - 0.4, 3), round(cz + 1.2, 3)], "show": [span_]})
    for d in sh.get("deco", []) or []:
        props_out.append({"type": "story_props", "kind": "deco_" + d["type"], "text": d.get("text", ""), "at": [round(cx, 3), round(cy + 3.6, 3), round(cz, 3)], "show": [span_]})
    for f in sh.get("fx", []) or []:
        at_t = max(0.0, min(dur, float(f.get("at", 0.3))))
        if fight and tw_ > 0 and f["type"] == "punch":
            at_t = min(dur, tw_ * dur + 0.05)
        fr = next((x for x in members if x["id"].startswith(str(f.get("from")) + "_")), members[0] if members else None)
        to = next((x for x in members if x["id"].startswith(str(f.get("to")) + "_")), other or fr)
        a = fr["at"] if fr else [cx, cy]; b = to["at"] if to else [cx, cy]
        props_out.append({"type": "fx", "kind": f["type"], "from": [a[0], a[1], cz + 1.3], "to": [b[0], b[1], cz + 1.3], "at": [cx, cy, cz], "start": {"line": ln, "t": round(at_t / dur, 3)},
                          "end": {"line": ln, "t": round(min(1.0, (at_t + 1.6) / dur), 3)}, "miss": bool(f.get("miss")), "color": f.get("color"), "emote": f.get("emote")})
    if sh.get("sfx") == "whoosh" or (last_set and last_set != sh["set"]):
        s1["whoosh"] = True
    last_set = sh["set"]

# first shot: make sure the picture starts exactly at line 1
total = round(float(PLAN.get("speechEnd", PLAN["total"])) + 0.35, 3)
(PROJ / "timeline.json").write_text(json.dumps({"total": total, "lines": LINES, "voice": {}}), encoding="utf-8")
scene = {"fps": FPS, "sets": sets_out, "props": props_out, "characters": C, "shots": shots_out, "sounds": [], "ambience": [], "music": "", "time": "day"}
(PROJ / "scene.json").write_text(json.dumps(scene), encoding="utf-8")

# ---------------------------------------------------------------- build the .blend with the kit's builder
import bpy  # noqa: E402
sys.argv = ["blender", "--", str(PROJ)]
runpy.run_path(str(KIT / "blender" / "build_town.py"), run_name="__main__")
