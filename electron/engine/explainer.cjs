// "Motion Explainer": a script/idea -> a word-synced motion-graphics video (HUD, kinetic scenes, counters, charts, doodles, captions).
// Same idea as the code-driven motion workflow: the voice gives every word a time, each idea becomes a scene, every keyword gets a visual and a sound hit.
const fs = require('fs');
const path = require('path');
const P = require('./paths.cjs');
const AI = require('./ai.cjs');
const TTS = require('./tts.cjs');
const R = require('./render.cjs');
const RES = require('./resume.cjs');
const FONTS = require('./fonts.cjs');
const BR = require('./blocky/render.cjs');
const BOARD = require('./blocky/board.cjs');
const MIX = require('./mixkit.cjs');
const MG = require('./musicgen.cjs');
const { shotWords } = require('./blocky.cjs');
const { run, checkCancel } = require('./proc.cjs');
const ffmpeg = () => P.binOrPath('ffmpeg');
const slug = s => String(s || 'explainer').replace(/[^\w\-]+/g, '_').replace(/^_+|_+$/g, '').slice(0, 40) || 'explainer';

const NEWG = {"T": ["marquee", "typewriter", "sticky", "newspaper", "neon", "billboard", "stamp", "redact", "megaphone", "thought", "speech", "ticket", "receipt", "certificate", "roadsign", "tag", "cinema", "notebook", "breaking", "fortune", "idea", "alarm", "mailbox", "gift", "unlock", "chest", "bullseye", "launch", "magnifier", "clapper", "stage", "award", "envelope"], "L": ["orbit", "bubbles", "ladder", "mountain", "domino", "iceberg", "tiers", "tree", "subway", "conveyor", "filmstrip", "bookshelf", "puzzle", "gears", "bricks", "stones", "stages", "balloons", "fishbone", "carousel", "kanban", "network", "elevator", "signpost", "vending"], "V": ["radar", "pie", "podium", "skyline", "treemap", "wordcloud", "coinstack", "candles", "lollipop", "thermos", "gauges", "waterfall", "stairsup", "area", "bubblechart"], "N": ["battery", "thermometer", "tank", "plant", "rocket", "speedo", "heartbeat", "odometer", "scoreboard", "hourglass", "sunrise", "stopwatch", "waffle", "pizza", "snowball"], "AB": ["balance", "tug", "boxing", "bridge", "doors", "slider", "fork", "swap", "splitscreen", "seesaw", "coinflip", "race"]};
const NEWALL = [].concat(...Object.values(NEWG)), NEWK = n => Object.keys(NEWG).find(k => NEWG[k].includes(n));
const TYPES = ['slam', 'stat', 'list', 'terminal', 'chart', 'quote', 'doodle', 'cta', 'flow', 'compare', 'timeline', 'hub', 'steps', 'phone', 'icons', 'meter', 'countdown', 'pros', 'ranking', 'progress', 'funnel', 'cycle', 'venn', 'matrix', 'globe', 'calendar', 'notify', 'post', 'code', 'price', 'rating', 'toggle', 'search', 'loading', 'alert', 'highlight', 'reactions', 'stats3', 'question', 'tunnel', 'mask', 'shock', 'cards', 'custom'].concat(NEWALL);
const ALIAS = { stack: 'list', checklist: 'list', process: 'flow', vs: 'compare', versus: 'compare', gauge: 'meter', grid: 'icons', chat: 'phone', mindmap: 'hub', roadmap: 'timeline', proscons: 'pros', leaderboard: 'ranking', bars: 'progress', skills: 'progress', pyramid: 'funnel', loop: 'cycle', flywheel: 'cycle', quadrant: 'matrix', map: 'globe', world: 'globe', notifications: 'notify', social: 'post', tweet: 'post', editor: 'code', pricing: 'price', stars: 'rating', switches: 'toggle', settings: 'toggle', google: 'search', download: 'loading', danger: 'alert', text: 'highlight', likes: 'reactions', numbers: 'stats3', quiz: 'question', poll: 'question', timer: 'countdown' };
const ICONS = 'video play scissors ai clock rocket chart money heart fire eye star phone bell lock check cross bolt target globe mic camera user trophy bulb mail cloud gear warning search thumb'.split(' ');
const MINDUR = { custom: 3.4, slam: 1.8, stat: 2.8, list: 3.0, terminal: 3.2, chart: 3.0, quote: 2.6, doodle: 2.8, cta: 3.6, flow: 3.4, compare: 3.6, timeline: 3.4, hub: 3.4, steps: 3.2, phone: 3.4, icons: 3.2, meter: 2.8, countdown: 3.4, pros: 3.6, ranking: 3.4, progress: 3.2, funnel: 3.4, cycle: 3.4, venn: 3.2, matrix: 3.4, globe: 3.4, calendar: 3.2, notify: 3.4, post: 3.6, code: 3.6, price: 3.0, rating: 3.0, toggle: 3.2, search: 3.6, loading: 3.0, alert: 2.8, highlight: 3.0, reactions: 3.0, stats3: 3.6, question: 3.8, tunnel: 3.0, mask: 2.6, shock: 4.0, cards: 3.6 };
NEWALL.forEach(n => { MINDUR[n] = { T: 2.8, L: 3.6, V: 3.4, N: 3.2, AB: 3.2 }[NEWK(n)]; });
const PALETTES = ['signal', 'ice', 'mint', 'paper'];
const LENGTH = { short: [6, 8], medium: [9, 12], long: [13, 17] };
const str = (v, n) => String(v == null ? '' : v).replace(/\s+/g, ' ').trim().slice(0, n);

const SCENE_DOC = `Scene "type" and its "data" (VISUAL variety is the whole point: the viewer must see a different diagram or motion graphic every few seconds, in sync with the narration):
- slam: {"word": "ONE OR TWO WORDS (use \\n for two lines)", "sub": "tiny label", "icon": "name"} - giant word, hooks and big claims
- stat: {"value": number, "prefix": "$", "suffix": "%|M|K|x", "label": "what it measures", "icon": "name"} - ring + count-up, only with a real number from the text
- list: {"title": "optional", "items": ["SHORT","SHORT","SHORT"], "icons": ["name","name","name"], "tags": ["tiny"]} - 2-4 animated cards (max 3 words each)
- flow: {"nodes": [{"label": "STEP", "icon": "name", "sub": "tiny"}, ...3-4 nodes]} - animated process diagram with arrows
- compare: {"a": {"title": "OLD WAY", "items": ["x","y"]}, "b": {"title": "NEW WAY", "items": ["x","y"]}} - versus split, bad vs good
- timeline: {"events": [{"label": "SHORT", "when": "Day 1", "icon": "name"}, ...3-4]} - things that happen in order or over time
- hub: {"center": "MAIN IDEA", "icon": "name", "nodes": [{"label": "PART", "icon": "name"}, ...3-5]} - one thing connected to its parts
- steps: {"items": ["DO THIS","THEN THIS","FINALLY"]} - giant numbered steps that light up one by one
- phone: {"title": "Messages", "messages": [{"from": "them|me", "text": "short"}, ...3-4]} - a chat / comments mock-up
- icons: {"items": [{"label": "WORD", "icon": "name"}, ...4-6]} - grid of icon cards for features, benefits or examples
- meter: {"value": 0-100, "max": 100, "label": "what it measures", "suffix": "%"} - gauge, for levels/scores
- countdown: {"from": 3, "go": "GO!", "label": "tiny"} - a ticking 3-2-1 for urgency or "in 3 seconds"
- pros: {"proTitle": "PROS", "pros": ["x","y","z"], "conTitle": "CONS", "cons": ["x","y"]} - two columns of good vs bad
- ranking: {"title": "TOP", "unit": "", "items": [{"label": "A", "value": 90}, ...3-5]} - leaderboard bars, sorted, trophy for #1 (real numbers only)
- progress: {"items": [{"label": "SKILL", "value": 0-100}, ...2-5]} - filling progress bars
- funnel: {"levels": ["VISITORS","LEADS","BUYERS"], "value": "optional"} - narrowing funnel / pyramid / stages
- cycle: {"center": "LOOP", "nodes": [{"label": "A", "icon": "name"}, ...3-5]} - a repeating loop / flywheel
- venn: {"a": "LEFT", "b": "RIGHT", "center": "OVERLAP"} - two overlapping circles
- matrix: {"x": "EFFORT", "y": "IMPACT", "quads": ["TL","TR","BL","BR"], "pick": 0-3} - 2x2 quadrant, highlight the best
- globe: {"title": "optional", "pins": ["PLACE","PLACE",...2-5]} - spinning world with pins and routes (global, travel, reach)
- calendar: {"title": "30 DAYS", "days": 30, "marks": [optional day numbers]} - days filling in (habits, challenges, deadlines)
- notify: {"items": [{"icon": "name", "title": "SHORT", "text": "tiny"}, ...2-4]} - phone notifications dropping in
- post: {"user": "@name", "text": "short post", "likes": 12000, "comments": 340, "shares": 90} - social post card with counting likes
- code: {"file": "app.js", "lines": ["const x = 1", ...3-6]} - a code editor typing (tech/automation/AI topics)
- price: {"old": 99, "new": 19, "prefix": "$", "label": "tiny"} - old price struck out, new price slams in
- rating: {"value": 4.8, "label": "tiny"} - five stars filling
- toggle: {"items": ["Autopilot","Notifications"]} - settings switches flipping on, one by one
- search: {"query": "how to ...", "results": [{"title": "SHORT", "text": "tiny"}, ...2-3]} - search bar typing + results
- loading: {"label": "RENDERING", "value": 100} - ring loader filling to done
- alert: {"title": "WARNING", "text": "short", "icon": "name"} - pulsing red alert for dangers and mistakes
- highlight: {"text": "a short sentence", "words": ["key","words"]} - a sentence where key words get marker-highlighted as spoken
- reactions: {"value": 12000, "suffix": "", "label": "LIKES", "items": ["heart","fire","thumb"]} - icons floating up with a big counter (viral, popular)
- stats3: {"items": [{"value": 10, "suffix": "x", "label": "WHAT"}, ...3]} - three big count-up numbers
- tunnel: {"words": ["3-6 single words"]} - words rush at the camera one by one, the last one lands (energetic lists of ideas, hooks)
- mask: {"word": "ONE WORD", "sub": "tiny"} - giant word filled with moving colour, a stylish title
- shock: {"title":"tiny","bars":[{"label":"A","value":10},{"label":"B","value":14}],"big":{"label":"C","value":900},"prefix":"","suffix":""} - small bars, then one giant bar forces the axis to rescale (shocking size difference)
- cards: {"items": [{"label":"SHORT","icon":"name"}]} - 3-5 cards slam onto a stack one per spoken idea
- question: {"q": "short question", "options": ["A","B","C"], "answer": 0-2} - quiz: options then the right one lights up
- terminal: {"lines": ["command or step", ...3-5 short lines]} - a "how it works" console
- chart: {"title": "TITLE", "kind": "bars|line|donut", "bars": [{"label": "A", "value": 10}, ...3-6]} - only with real comparable numbers
- quote: {"quote": "a short line", "by": "optional"} - the honest, emotional line
- doodle: {"line": "SHORT PHRASE", "word": "the word to circle", "sub": "tiny label", "icon": "name"} - hand-drawn circle + underline + arrow on one key word
- cta: {"top": "COMMENT", "word": "KEYWORD", "sub": "what they get"}
Any scene may also carry "kicker": a 1-3 word label shown above it (e.g. "STEP ONE", "THE PROBLEM").
Icon names (use ONLY these): ${ICONS.join(', ')}.
PACING (director rules): the hook lands in the first 3 seconds; vary the pace (fast scenes then one slow breath); fewer words per screen rather than faster; use tunnel/mask/shock/cards for energy, and shock only when two numbers differ hugely.
CUSTOM DRAWING (use when NO other scene can show what the sentence describes, e.g. a unique diagram, a scene with objects): type "custom", data {"title":"optional","items":[{"shape":"rect|round|circle|tri|star|arrow|line|icon|text","x":0-1,"y":0-1 (centre, fractions of the screen, 0.5/0.5 = middle),"w":0-1,"h":0-1 (size as fractions of width and height),"color":"acc|acc2|ink|dim|#rrggbb","text":"optional label inside","icon":"name","anim":"pop|slide_l|slide_r|slide_up|slide_down|spin|pulse|grow|float","at":0-0.9 (when it appears in the scene),"rot":degrees}]} with 4-14 items, composed like a poster: shapes first (back to front), then labels. Keep everything inside 0.08-0.92. Phone screens are tall: about 0.5 wide x 0.35 tall for a big block.
MORE SCENES (100 extra, pick by what the sentence describes; "type" is the exact name):
[T] data {"text":"short phrase, max 8 words","sub":"tiny"}: marquee (scrolling banner), typewriter, sticky (post-it), newspaper (headline), neon (neon sign), billboard, stamp (APPROVED-style slam), redact (secret revealed), megaphone (announcement), thought (thought bubble), speech (comic bubble), ticket, receipt, certificate, roadsign, tag (hanging tag), cinema (film subtitle), notebook (handwritten), breaking (breaking news), fortune (fortune cookie), idea (light bulb), alarm (alarm clock), mailbox, gift (unboxing reveal), unlock (lock opening), chest (treasure), bullseye (hit the target), launch (rocket lift-off), magnifier (zoom in on a detail), clapper (movie clapperboard), stage (spotlight reveal), award (medal), envelope (letter opens)
[L] data {"items":[{"label":"1-3 words","icon":"name"}],"center":"optional short"} with 3-6 items: orbit (things around one core, center), bubbles, ladder (levels up), mountain (journey to a goal), domino (chain reaction), iceberg (visible vs hidden: first 2 items on top), tiers (pyramid layers), tree (center root + branches), subway (route of stops), conveyor (pipeline/process items), filmstrip, bookshelf, puzzle (pieces fit), gears (parts working together), bricks (build up), stones (step by step), stages (rocket stages), balloons, fishbone (causes, center = result), carousel, kanban (to do/doing/done), network (connected things, center), elevator (floors), signpost (options/directions), vending (choices)
[V] data {"items":[{"label":"short","value":number}],"unit":""} with 3-6 items: radar (skills profile, 3+), pie (share of a whole), podium (top 3), skyline (city bars), treemap (sizes), wordcloud (sizes), coinstack (money piles), candles (stock ups and downs), lollipop, thermos (several temperatures/levels), gauges (up to 3 dials), waterfall (+/- changes, may be negative), stairsup (growth steps), area (trend over time), bubblechart
[N] data {"value":number,"max":100,"suffix":"%","label":"tiny"}: battery (energy), thermometer (temperature/heat), tank (filling up), plant (growth), rocket (altitude/progress to goal), speedo (speed), heartbeat (value = bpm), odometer (rolling counter), scoreboard, hourglass (time running), sunrise (new day/opportunity), stopwatch (value = seconds), waffle (percent of 100 people), pizza (slice of a share), snowball (snowballing growth)
[AB] data {"a":"short","b":"short","win":"a|b|empty"}: balance (weighing), tug (tug of war), boxing (fight, loser knocked out), bridge (connect A to B), doors (choose a door), slider (before/after), fork (road splits), swap (exchange), splitscreen (VS), seesaw, coinflip (luck), race (who is faster)
VARIETY RULES: use at least 7 different scene types, and choose the scene type that fits what the sentence DESCRIBES (a loop -> cycle, a before/after -> compare, a price -> price, a global thing -> globe, a how-to in code -> code, a danger -> alert, a quiz -> question...); never the same type twice in a row; include at least 2 diagram scenes (flow, compare, timeline, hub, steps, phone, icons, meter) when the topic allows; keep on-screen text minimal (the voice says the details, the picture shows the idea); each scene's items must be named in the spoken text in the same order so they appear on the right word.
Never invent statistics: if the script has no number, do not use stat, meter or chart. `;
async function plan(g, o) {
  const [mn, mx] = LENGTH[o.length] || LENGTH.medium;
  const prompt = `You turn a script into a short, punchy motion-graphics explainer video (vertical, voice-over, kinetic type, no stock footage).
${o.script ? 'SCRIPT FROM THE USER (keep its meaning, tighten the wording for speech):\n"""' + String(o.script).slice(0, 4000) + '"""' : 'TOPIC: ' + (o.idea ? '"' + String(o.idea).slice(0, 600) + '"' : 'pick a surprising, useful idea that people finish watching') + ' - write the script yourself.'}
LANGUAGE of the spoken text: ${o.langName || 'English'}.
${o.ctaWord ? 'End with a call to action: comment the word "' + o.ctaWord + '" (last scene type "cta").' : 'No call to action scene unless it fits.'}
Write ${mn}-${mx} scenes. Each scene is ONE idea spoken in 1-2 short sentences (max 22 words, simple spoken words). The first scene is a hook that creates curiosity in 3 seconds. Leave the best line for a "slam" scene.
${SCENE_DOC}
Each scene also has "text" (the exact spoken words) and "key": [1-3 important words from the text].
Return ONLY JSON: {"title":"under 28 chars","caption":"post caption with 4 hashtags","scenes":[{"type":"slam","data":{},"text":"","key":[]}]}`;
  const r = await AI.generate(g, { prompt, json: true, timeoutMs: 120000 });
  const j = AI.parseJson(r.text);
  if (!j || !Array.isArray(j.scenes) || j.scenes.length < 3) throw new Error('The AI did not return a usable script. Try again.');
  return j;
}

function clean(j, o) {
  let prev = null;
  const scenes = j.scenes.slice(0, 20).map(s => {
    const text = str(s.text, 300); if (!text) return null; let type = TYPES.includes(ALIAS[s.type] || s.type) ? (ALIAS[s.type] || s.type) : 'slam', d = s.data && typeof s.data === 'object' ? s.data : {};
    const arr = x => Array.isArray(x) ? x : [], ico = x => ICONS.includes(String(x)) ? String(x) : undefined, lab = x => str(x && typeof x === 'object' ? (x.label || x.title || x.text) : x, 26);
    const nodes = arr(d.nodes || d.items || d.events), it = arr(d.items);
    if (type === 'stat' && !(isFinite(+d.value) && d.value !== '' && d.value != null)) type = 'slam';
    if (type === 'meter' && !(isFinite(+d.value) && d.value !== '' && d.value != null)) type = 'slam';
    if (type === 'chart' && !(arr(d.bars).filter(b => isFinite(+b.value)).length >= 2)) type = 'quote';
    if (type === 'list' && it.length < 2) type = 'slam';
    if (type === 'steps' && it.length < 2) type = 'slam';
    if (type === 'icons' && it.length < 3) type = it.length >= 2 ? 'list' : 'slam';
    if (['flow', 'hub', 'timeline'].includes(type) && nodes.length < 2) type = 'slam';
    if (type === 'compare' && !(d.a && d.b)) type = 'slam';
    if (type === 'phone' && arr(d.messages).length < 2) type = 'quote';
    if (type === 'terminal' && !(arr(d.lines).length >= 1)) type = 'slam';
    const NK = NEWK(type), itm = arr(d.items || d.nodes || d.pins || d.events).map(x => (x && typeof x === 'object') ? x : { label: x }), vitm = itm.filter(x => isFinite(+x.value));
    if (NK === 'L' && itm.length < 3) type = 'slam';
    if (NK === 'V' && vitm.length < (type === 'radar' ? 3 : 2)) type = 'slam';
    if (NK === 'N' && !(isFinite(+d.value) && d.value !== '' && d.value != null)) type = 'slam';
    if (NK === 'AB' && !(d.a && d.b)) type = 'slam';
    const L2 = x => arr(x).length, bad = {
      pros: !(L2(d.pros) >= 1 && L2(d.cons) >= 1), ranking: !(arr(d.items).filter(x => x && isFinite(+x.value)).length >= 2), progress: !(arr(d.items).filter(x => x && isFinite(+x.value)).length >= 2), funnel: L2(d.levels || d.items) < 2, cycle: nodes.length < 3, venn: !(d.a && d.b), matrix: L2(d.quads) < 4, globe: L2(d.pins || d.items) < 2, notify: it.length < 2,
      post: !d.text, code: L2(d.lines) < 2, price: !(isFinite(+d.old) && isFinite(+d.new)), rating: !isFinite(+d.value), toggle: it.length < 1, search: !d.query, highlight: !d.text, stats3: arr(d.items).filter(x => x && isFinite(+x.value)).length < 2, tunnel: L2(d.words) < 3, mask: !d.word, shock: !(L2(d.bars) >= 1 && d.big && isFinite(+d.big.value)), cards: L2(d.items) < 3, question: !d.q || L2(d.options) < 2, calendar: false, countdown: false, loading: false, alert: false, reactions: false };
    if (bad[type]) type = 'slam';
    if (!o.keepTypes && type === prev && type !== 'cta') type = prev === 'slam' ? 'doodle' : 'slam'; prev = type;
    let data;
    if (type === 'slam') data = { word: str(d.word || text.split(' ').slice(0, 2).join(' '), 30).replace(/\\n/g, '\n'), sub: str(d.sub, 40), icon: ico(d.icon) };
    else if (type === 'stat') data = { value: +d.value, prefix: str(d.prefix, 3), suffix: str(d.suffix, 3), label: str(d.label, 36), icon: ico(d.icon) };
    else if (type === 'meter') data = { value: +d.value, max: +d.max || 100, label: str(d.label, 36), suffix: str(d.suffix, 3) };
    else if (type === 'list' || type === 'steps') data = { title: str(d.title, 24), items: it.slice(0, 4).map(lab), icons: it.slice(0, 4).map((x, i) => ico((x && x.icon) || arr(d.icons)[i])), tags: arr(d.tags).slice(0, 4).map(x => str(x, 18)) };
    else if (type === 'icons') data = { items: it.slice(0, 6).map(x => ({ label: lab(x), icon: ico(x && x.icon) })) };
    else if (type === 'flow') data = { nodes: nodes.slice(0, 4).map(x => ({ label: lab(x), icon: ico(x && x.icon), sub: str(x && x.sub, 24) })) };
    else if (type === 'hub') data = { center: str(d.center || d.title, 16), icon: ico(d.icon), nodes: nodes.slice(0, 5).map(x => ({ label: lab(x), icon: ico(x && x.icon) })) };
    else if (type === 'timeline') data = { events: nodes.slice(0, 4).map(x => ({ label: lab(x), when: str(x && x.when, 14), icon: ico(x && x.icon), sub: str(x && x.sub, 30) })) };
    else if (type === 'compare') { const side = o2 => ({ title: str(o2.title, 14), items: arr(o2.items).slice(0, 3).map(x => str(x, 28)) }); data = { a: side(d.a), b: side(d.b) }; }
    else if (type === 'phone') data = { title: str(d.title || 'Messages', 16), messages: arr(d.messages).slice(0, 5).map(m => ({ from: m && m.from === 'me' ? 'me' : 'them', text: str(m && m.text, 60) })) };
    else if (type === 'countdown') data = { from: +d.from || 3, go: str(d.go || 'GO!', 8), label: str(d.label, 30) };
    else if (type === 'pros') data = { proTitle: str(d.proTitle || 'PROS', 12), conTitle: str(d.conTitle || 'CONS', 12), pros: arr(d.pros).slice(0, 4).map(x => str(x, 34)), cons: arr(d.cons).slice(0, 4).map(x => str(x, 34)) };
    else if (type === 'ranking') data = { title: str(d.title, 24), unit: str(d.unit, 4), items: arr(d.items).filter(x => x && isFinite(+x.value)).slice(0, 5).map(x => ({ label: str(x.label, 16), value: +x.value })) };
    else if (type === 'progress') data = { items: arr(d.items).filter(x => x && isFinite(+x.value)).slice(0, 5).map(x => ({ label: str(x.label, 20), value: +x.value })) };
    else if (type === 'funnel') data = { levels: arr(d.levels || d.items).slice(0, 5).map(x => str(x && x.label || x, 18)), value: str(d.value, 14) };
    else if (type === 'cycle') data = { center: str(d.center, 12), nodes: nodes.slice(0, 5).map(x => ({ label: lab(x), icon: ico(x && x.icon) })) };
    else if (type === 'venn') data = { a: str(d.a, 14), b: str(d.b, 14), center: str(d.center, 16) };
    else if (type === 'matrix') data = { x: str(d.x, 14), y: str(d.y, 14), quads: arr(d.quads).slice(0, 4).map(x => str(x, 22)), pick: Number.isFinite(+d.pick) ? +d.pick : -1 };
    else if (type === 'globe') data = { title: str(d.title, 26), pins: arr(d.pins || d.items).slice(0, 5).map(x => str(x && x.label || x, 14)) };
    else if (type === 'calendar') data = { title: str(d.title || '30 DAYS', 20), days: +d.days || 30, marks: arr(d.marks).map(Number).filter(isFinite).slice(0, 31) };
    else if (type === 'notify') data = { items: it.slice(0, 4).map(x => ({ icon: ico(x && x.icon), title: str(x && x.title || x, 24), text: str(x && x.text, 40) })) };
    else if (type === 'post') data = { user: str(d.user || '@you', 18), text: str(d.text, 120), likes: +d.likes || 0, comments: +d.comments || 0, shares: +d.shares || 0 };
    else if (type === 'code') data = { file: str(d.file || 'main.js', 16), lines: arr(d.lines).slice(0, 7).map(x => str(x, 32)) };
    else if (type === 'price') data = { old: +d.old, new: +d.new, prefix: str(d.prefix || '$', 3), label: str(d.label, 30) };
    else if (type === 'rating') data = { value: +d.value, label: str(d.label, 30) };
    else if (type === 'toggle') data = { items: it.slice(0, 4).map(x => str(x && x.label || x, 22)) };
    else if (type === 'search') data = { query: str(d.query, 40), results: arr(d.results).slice(0, 3).map(x => ({ title: str(x && x.title || x, 24), text: str(x && x.text, 40) })) };
    else if (type === 'loading') data = { label: str(d.label || 'LOADING', 20), value: +d.value || 100 };
    else if (type === 'alert') data = { title: str(d.title || 'WARNING', 18), text: str(d.text, 70), icon: ico(d.icon) };
    else if (type === 'highlight') data = { text: str(d.text, 120), words: arr(d.words).slice(0, 4).map(x => str(x, 16)) };
    else if (type === 'reactions') data = { value: +d.value || 10000, suffix: str(d.suffix, 3), label: str(d.label || 'LIKES', 16), items: arr(d.items).filter(x => ICONS.includes(x)).slice(0, 4) };
    else if (type === 'stats3') data = { items: arr(d.items).filter(x => x && isFinite(+x.value)).slice(0, 3).map(x => ({ value: +x.value, prefix: str(x.prefix, 3), suffix: str(x.suffix, 3), label: str(x.label, 22) })) };
    else if (NEWK(type)) { const k = NEWK(type);
      if (k === 'T') data = { text: str(d.text || d.word || d.quote || text.split(' ').slice(0, 7).join(' '), 64), sub: str(d.sub, 36) };
      else if (k === 'L') data = { items: itm.slice(0, 6).map(x => ({ label: lab(x), icon: ico(x.icon) })), center: str(d.center || d.title, 16), icon: ico(d.icon) };
      else if (k === 'V') data = { items: vitm.slice(0, 6).map(x => ({ label: lab(x), value: +x.value })), unit: str(d.unit, 4) };
      else if (k === 'N') data = { value: +d.value, max: +d.max > 0 ? +d.max : 100, suffix: str(d.suffix, 4), prefix: str(d.prefix, 3), label: str(d.label, 36) };
      else data = { a: str(d.a, 16), b: str(d.b, 16), win: d.win === 'a' || d.win === 'b' ? d.win : '' }; }
    else if (type === 'tunnel') data = { words: arr(d.words).slice(0, 6).map(x => str(x, 14)) };
    else if (type === 'mask') data = { word: str(d.word, 24).replace(/\\n/g, '\n'), sub: str(d.sub, 36) };
    else if (type === 'shock') data = { title: str(d.title, 28), bars: arr(d.bars).filter(b => b && isFinite(+b.value)).slice(0, 3).map(b => ({ label: str(b.label, 10), value: +b.value })), big: { label: str(d.big.label, 10), value: +d.big.value }, prefix: str(d.prefix, 3), suffix: str(d.suffix, 3) };
    else if (type === 'cards') data = { items: arr(d.items).slice(0, 5).map(x => ({ label: lab(x), icon: ico(x && x.icon) })) };
    else if (type === 'question') data = { q: str(d.q, 70), options: arr(d.options).slice(0, 4).map(x => str(x, 24)), answer: Number.isFinite(+d.answer) ? +d.answer : -1 };
    else if (type === 'terminal') data = { lines: d.lines.slice(0, 6).map(x => str(x, 34)) };
    else if (type === 'chart') data = { title: str(d.title, 30), kind: ['bars', 'line', 'donut'].includes(d.kind) ? d.kind : 'bars', bars: d.bars.filter(b => isFinite(+b.value)).slice(0, 6).map(b => ({ label: str(b.label, 10), value: +b.value })) };
    else if (type === 'custom') { const HX = /^#[0-9a-fA-F]{6}$/, c01 = (v, dflt) => Math.max(0, Math.min(1, isFinite(+v) ? +v : dflt));
      data = { title: str(d.title, 30), items: arr(d.items).slice(0, 16).map(x => x && typeof x === 'object' ? ({ shape: ['rect', 'round', 'circle', 'tri', 'star', 'arrow', 'line', 'icon', 'text'].includes(x.shape) ? x.shape : 'rect', x: c01(x.x, 0.5), y: c01(x.y, 0.5), w: c01(x.w, 0.2), h: c01(x.h, 0.1), color: ['acc', 'acc2', 'ink', 'dim'].includes(x.color) || HX.test(x.color || '') ? x.color : 'ink', text: str(x.text, 30), icon: ico(x.icon), font: x.font === 'm' ? 'm' : 'd', anim: ['pop', 'slide_l', 'slide_r', 'slide_up', 'slide_down', 'spin', 'pulse', 'grow', 'float'].includes(x.anim) ? x.anim : 'pop', at: c01(x.at, 0.1), rot: Math.max(-180, Math.min(180, +x.rot || 0)) }) : null).filter(Boolean) };
      if (data.items.length < 2) return null; }
    else if (type === 'quote') data = { quote: str(d.quote || text, 140), by: str(d.by, 30) };
    else if (type === 'doodle') data = { line: str(d.line || d.word || text, 28), word: str(d.word || (d.line || text).split(' ')[0], 18), sub: str(d.sub, 40), icon: ico(d.icon) };
    else data = { top: str(d.top || 'COMMENT', 14), word: str(d.word || o.ctaWord || 'GO', 14), sub: str(d.sub, 44) };
    if (d.kicker) data.kicker = str(d.kicker, 22);
    return { type, data, text, key: Array.isArray(s.key) ? s.key.map(x => str(x, 20)) : [], shock: [] };
  }).filter(Boolean);
  if (scenes.length < (o.minScenes || 3)) throw new Error('The script was too short. Try again.');
  return { title: str(j.title || o.idea || 'Explainer', 28), caption: str(j.caption, 400), scenes };
}

async function runExplainer(job, emit) {
  try { TTS.setKeys({ eleven: job.elevenKey }); } catch {}
  const logBuf = []; let logFile = null;
  const log = (src, msg, kind) => { emit({ type: 'log', src, msg, kind: kind || 'info' }); try { const l = `[${new Date().toISOString().slice(11, 19)}] ${kind || 'info'} ${src}: ${msg}\n`; logFile ? fs.appendFileSync(logFile, l) : logBuf.push(l); } catch {} };
  const stage = (st, pct, msg) => emit({ type: 'progress', stage: st, pct: Math.round(pct), msg });
  const o = Object.assign({ idea: '', script: '', ctaWord: '', handle: '', palette: 'signal', length: 'medium', lang: 'en', voice: '', speed: 5, musicMood: 'none', musicVol: 12, sfx: 'lots', storyboard: true, fps: 30, size: 1080, endText: '', perChunk: 3, caps: true }, job.options || {});
  if (!AI.ready(job.gemini) && !job.testPlan) throw new Error('Motion Explainer needs the free AI key to write the scenes. Add a free Gemini key in Settings, then try again.');
  const stamp = new Date().toISOString().replace(/[-:T]/g, '').slice(0, 12);
  const outDir = path.join(job.clipsBase || path.join(P.userDataDir(), 'out'), 'MotionExplainer', `${slug((o.idea || o.script).split(/\s+/).slice(0, 5).join(' '))}_${stamp}`);
  fs.mkdirSync(outDir, { recursive: true }); logFile = path.join(outDir, 'log.txt'); try { fs.writeFileSync(logFile, logBuf.join('')); } catch {}
  const keep = !!job.resumeId;
  const work = keep ? RES.dirFor('creative_', job.resumeId) : path.join(P.workRoot(), 'expl_' + stamp + '_' + Math.random().toString(36).slice(2, 6)); fs.mkdirSync(work, { recursive: true });
  let finished = false;
  const t00 = Date.now();
  try {
    stage('Writing', 4, 'Writing the scenes');
    const LN = { en: 'English', hi: 'Hindi (Roman letters)', ur: 'Urdu (Roman letters)', es: 'Spanish', fr: 'French', de: 'German', pt: 'Portuguese', ar: 'Arabic', tr: 'Turkish', id: 'Indonesian' };
    const narr = o.voice || TTS.voiceFor(o.lang || 'en', 'm', 0); o.langName = LN[narr.split('-')[0]] || LN[o.lang] || 'English';
    const S = clean(job.testPlan || await (keep ? RES.plan(work, () => plan(job.gemini, o)) : plan(job.gemini, o)), o);
    log('Motion Explainer', `"${S.title}": ${S.scenes.length} scenes`, 'success'); checkCancel();

    const audio = []; let engine = 'edge';
    for (let i = 0; i < S.scenes.length; i++) {
      stage('Voice', 10 + 40 * i / S.scenes.length, `Recording voice ${i + 1} of ${S.scenes.length}`);
      const f = path.join(work, `v${i}.mp3`); const sOpt = { voice: narr, speed: +o.speed, pitch: 0, file: f, log }; const r = keep ? await RES.speak(TTS, work, i, S.scenes[i].text, sOpt) : await TTS.speak(S.scenes[i].text, sOpt); engine = r.engine;
      const info = await R.probe(r.file); if (!(info.duration > 0.2)) throw new Error('A voice line came out empty.'); audio.push({ file: r.file, dur: info.duration, bounds: r.words }); checkCancel();
    }
    if (engine === 'sapi') log('Voice', 'Using the offline Windows voice. Word timing is estimated.', 'warn');

    stage('Planning', 52, 'Building the timeline');
    let t = 0.2; const words = [];
    S.scenes.forEach((sc, i) => { const a = audio[i]; sc.t0 = t; sc.a0 = t + 0.18; sc.a1 = sc.a0 + a.dur; sc.t1 = Math.max(t + (MINDUR[sc.type] || 2), sc.a1 + 0.3); t = sc.t1;
      words.push(...shotWords({ text: sc.text, key: sc.key, shock: [] }, a.bounds, a.dur, sc.a0)); });
    const speechEnd = t, endDur = o.endText ? 1.8 : 0, total = +(speechEnd + endDur).toFixed(2);
    const W = +o.size >= 2160 ? 2160 : +o.size === 720 ? 720 : 1080, H = Math.round(W * 16 / 9), fps = o.fps === 24 ? 24 : 30;

    // voice track: each line starts at its scene's audio start
    const ins = [], parts = []; audio.forEach((a, i) => { ins.push('-i', a.file); const d = (S.scenes[i].t1 - S.scenes[i].t0).toFixed(3); const dl = i === 0 ? 380 : 180; parts.push(`[${i}:a]aresample=44100,aformat=channel_layouts=stereo,adelay=${dl}|${dl},apad=whole_dur=${d},atrim=0:${d}[a${i}]`); });
    const voiceFull = path.join(work, 'voice_full.wav');
    // the first scene starts at 0.2 s and its voice at +0.18 s: first line delay 380 ms covers both
    await run(ffmpeg(), ['-y', ...ins, '-filter_complex', `${parts.join(';')};${audio.map((_, i) => `[a${i}]`).join('')}concat=n=${audio.length}:v=0:a=1,apad=whole_dur=${total}[o]`, '-map', '[o]', '-t', String(total), '-c:a', 'pcm_s16le', voiceFull]);
    // note: first scene's own delay (0.38) already includes its 0.2 s lead, later scenes include 0.18 s after their start

    const sfx = [];
    if (o.sfx !== 'none') {
      let lib = null; try { lib = require('./sfxlib.cjs'); } catch {}
      const ev = []; S.scenes.forEach((sc, i) => { if (i) ev.push({ t: sc.t0, role: 'whoosh' }); if (sc.type === 'slam' || sc.type === 'stat') ev.push({ t: sc.t0 + 0.04, role: 'hit' }); if (sc.type === 'cta') ev.push({ t: sc.t0 + 0.2, role: 'reward' }); if ((['terminal','chart','list','flow','hub','icons','steps','timeline','compare','phone'].includes(sc.type) || NEWALL.includes(sc.type))) ev.push({ t: sc.t0 + 0.3, role: 'pop' }); if (o.sfx === 'lots' && (sc.type === 'slam' || sc.type === 'doodle')) ev.push({ t: Math.max(0, sc.t0 - 0.9), role: 'riser' }); });
      if (o.sfx === 'lots') words.forEach(w => { if (w.k) ev.push({ t: w.t0, role: 'pop' }); });
      ev.sort((a, b) => a.t - b.t); let last = -9; const cnt = {};
      for (const e of ev) { if (e.t - last < 0.35) continue; last = e.t; try { const l = lib ? lib.byRole(e.role) : []; if (!l.length) continue; const p = l[(cnt[e.role] = (cnt[e.role] || 0) + 1) % l.length]; if (p.path && fs.existsSync(p.path)) sfx.push({ t: e.t, file: p.path, gain: p.gainDb || 0 }); } catch {} }
    }

    const fb = FONTS.bundled(), fu = fam => { try { const b = fb.find(f => f.family === fam); const fp = b && P.fontsDir() ? path.join(P.fontsDir(), b.file) : null; return fp && fs.existsSync(fp) ? require('url').pathToFileURL(fp).toString() : null; } catch { return null; } };
    const fonts = {}; [['XDisplay', 'Archivo Black'], ['XUi', 'Space Grotesk Bold'], ['XMono', 'JetBrains Mono ExtraBold'], ['XSerif', 'Playfair Display Black']].forEach(([k, fam]) => { const u = fu(fam); if (u) fonts[k] = u; });
    const planObj = { page: 'explainer.html', W, H, fps, dur: total, handle: o.handle ? '@' + String(o.handle).replace(/^@/, '') : '', title: S.title, palette: PALETTES.includes(o.palette) ? o.palette : 'signal', fonts, perChunk: +o.perChunk || 3, caps: o.caps !== false,
      scenes: S.scenes.map(s => ({ type: s.type, data: s.data, t0: s.t0, t1: s.t1 })), words, end: o.endText ? { t0: speechEnd, text: str(o.endText, 28) } : null };
    try { fs.writeFileSync(path.join(outDir, 'script.json'), JSON.stringify({ title: S.title, caption: S.caption, scenes: S.scenes.map(s => ({ type: s.type, text: s.text, data: s.data })) }, null, 1)); } catch {}

    if (o.storyboard !== false && !job.noBoard) {
      stage('Storyboard', 53, 'Drawing the storyboard');
      await BOARD.review({ plan: planObj, times: S.scenes.map(s => s.t0 + Math.min(1.5, (s.t1 - s.t0) * 0.7)), labels: S.scenes.map((s, i) => `${i + 1}. [${s.type}] ${s.text}`), outDir: work, keepDir: outDir, emit, ffmpegBin: ffmpeg(), run });
    }
    const out = path.join(outDir, 'explainer.mp4'); const inputs = ['-i', voiceFull]; let ai = 2, mus = null;
    const musFile = job.musicPath && fs.existsSync(job.musicPath) ? job.musicPath : (o.musicMood && o.musicMood !== 'none' ? MG.ensure(o.musicMood, path.join(P.userDataDir(), 'music')) : null);
    if (musFile) { inputs.push('-stream_loop', '-1', '-i', musFile); mus = ai++; }
    const s0 = ai; sfx.forEach(s => { inputs.push('-i', s.file); ai++; });
    const af = MIX.mixFilter({ total, voiceIdx: 1, musicIdx: mus, musicVol: +o.musicVol, sfx: sfx.map((x, k) => ({ idx: s0 + k, t: x.t, gain: x.gain })) });
    stage('Rendering', 55, 'Drawing the animation');
    await BR.renderToFfmpeg({ plan: planObj, ffmpegBin: ffmpeg(), inputsExtra: inputs,
      outArgs: () => ['-filter_complex', `[0:v]scale=${W}:${H}:flags=lanczos,format=yuv420p[v];${af}`, '-map', '[v]', '-map', '[aout]', '-t', String(total), '-c:v', 'libx264', '-preset', 'veryfast', '-crf', W >= 2160 ? '20' : '17', '-maxrate', W >= 2160 ? '40M' : W >= 1080 ? '12M' : '6M', '-bufsize', W >= 2160 ? '80M' : '24M', '-r', String(fps), '-c:a', 'aac', '-b:a', '192k', '-movflags', '+faststart', out],
      onFrame: (i, n) => stage('Rendering', 55 + 40 * i / n, `Drawing the animation (${Math.round(100 * i / n)}%)`) });
    checkCancel();
    const thumb = path.join(outDir, 'thumbnail.jpg'); try { await run(ffmpeg(), ['-y', '-ss', String(Math.min(total * 0.25, total - 1)), '-i', out, '-frames:v', '1', '-q:v', '2', thumb]); } catch {}
    fs.writeFileSync(path.join(outDir, 'caption.txt'), `${S.title}\n\n${S.caption}\n`);
    log('Motion Explainer', `Video ready (${((Date.now() - t00) / 1000).toFixed(0)} s)`, 'success');
    const result = { outDir, video: out, thumb: fs.existsSync(thumb) ? thumb : null, duration: total, title: S.title, caption: S.caption, shots: S.scenes.length };
    finished = true; stage('Done', 100, 'Finished'); emit({ type: 'done', result }); return result;
  } finally { if (!keep || finished) { try { fs.rmSync(work, { recursive: true, force: true }); } catch {} } }
}
module.exports = { runExplainer, clean, PALETTES, SCENE_DOC, MINDUR, ICONS, TYPES };
