// "Blocky Story": an idea -> a Roblox-style animated short (original blocky characters, 3D scenes, free voices, captions, sound).
// Flow: idea -> story plan (AI) -> one voice line per shot (free TTS) -> timeline + caption words -> frames drawn in a hidden window piped to ffmpeg together with voice / music / effects.
const fs = require('fs');
const path = require('path');
const P = require('./paths.cjs');
const AI = require('./ai.cjs');
const TTS = require('./tts.cjs');
const R = require('./render.cjs');
const RES = require('./resume.cjs');
const BR = require('./blocky/render.cjs');
const MIX = require('./mixkit.cjs');
const MG = require('./musicgen.cjs');
const BOARD = require('./blocky/board.cjs');
const FONTS = require('./fonts.cjs');
const { run, checkCancel } = require('./proc.cjs');
const sleep = ms => new Promise(r => setTimeout(r, ms));
const ffmpeg = () => P.binOrPath('ffmpeg');
const slug = s => String(s || 'story').replace(/[^\w\-]+/g, '_').replace(/^_+|_+$/g, '').slice(0, 40) || 'story';

const SETS = ['street', 'bedroom', 'livingroom', 'kitchen', 'classroom', 'park', 'beach', 'forest', 'castle', 'rooftop', 'spooky', 'store', 'office', 'gym', 'restaurant', 'library', 'lab', 'bank', 'jail', 'hospital', 'stadium', 'farm', 'mountain', 'desert', 'snow', 'space', 'underwater', 'volcano', 'graveyard', 'carnival', 'ship', 'cave'];
SETS.push(...['bathroom', 'garage', 'basement', 'attic', 'nursery', 'barbershop', 'bakery', 'pizzeria', 'cafe', 'cinema', 'stage', 'mall', 'supermarket', 'pharmacy', 'police', 'firestation', 'courtroom', 'tvstudio', 'recording', 'artstudio', 'musicroom', 'dojo', 'boxing', 'airplane', 'train', 'elevator', 'hotel', 'museum', 'workshop', 'toyroom', 'hauntedhouse', 'dungeon', 'wizardtower', 'tavern', 'igloo', 'treehouse', 'lockerroom', 'laundromat', 'airport', 'trainstation', 'subway', 'bridge', 'harbor', 'lighthouse', 'ski', 'jungle', 'swamp', 'savanna', 'zoo', 'pyramids', 'westtown', 'village', 'pirateisland', 'rainstreet', 'highway', 'parking', 'schoolyard', 'playground', 'soccer', 'basketball', 'skatepark', 'pool', 'campsite', 'factory', 'construction', 'junkyard', 'cliff', 'waterfall', 'moon', 'mars', 'aliencity', 'candyland', 'cloudland', 'citynight'].filter(n => !SETS.includes(n)));
const SET_LABEL = { street: 'Street', bedroom: 'Bedroom', livingroom: 'Living room', kitchen: 'Kitchen', classroom: 'Classroom', park: 'Park', beach: 'Beach', forest: 'Forest', castle: 'Castle', rooftop: 'Rooftop', spooky: 'Spooky house', store: 'Store' };
const CAMS = ['wide', 'medium', 'close', 'low', 'high', 'over', 'insert'];
const PROPS = ['phone', 'clock', 'cake', 'tombstone', 'number', 'gift', 'heart', 'money', 'key', 'letter', 'door', 'pizza', 'trophy', 'bomb', 'sword', 'shield', 'book', 'laptop', 'crown', 'rocket', 'potion', 'treasure', 'flag', 'camera', 'coin', 'lightbulb', 'diamond', 'car', 'tv'];
PROPS.push(...['skull', 'ghost', 'pumpkin', 'chest', 'boat', 'plane', 'ufo', 'robot', 'dragon', 'cat', 'dog', 'bone', 'fish', 'apple', 'burger', 'icecream', 'coffee', 'guitar', 'mic', 'drum', 'piano', 'football', 'soccerball', 'basketball', 'dumbbell', 'medal', 'umbrella', 'ladder', 'axe', 'hammer', 'bow', 'gun', 'wand', 'crystal', 'candle', 'lamp', 'flower', 'tree', 'mushroom', 'rock', 'campfire', 'tent', 'mountainprop', 'moon', 'sun', 'cloud', 'star', 'lightning', 'fire', 'tank', 'truck', 'bus', 'bike', 'skateboard', 'balloon', 'mailbox', 'television', 'envelope', 'hourglass', 'magnifier', 'globe', 'anchor', 'rainbow', 'toilet', 'bed', 'chair', 'mirror', 'syringe', 'bag', 'cash', 'safe', 'radio', 'flagpirate'].filter(n => !PROPS.includes(n)));
const EXPR = ['neutral', 'happy', 'laugh', 'sad', 'shock', 'scared', 'angry', 'sleepy', 'smirk', 'shy'];
const ACTS = ['dash', 'slash', 'idle', 'talk', 'walk', 'run', 'wave', 'jump', 'cheer', 'scared', 'sad', 'laugh', 'point', 'dance', 'angry', 'shrug', 'fall', 'think', 'punch', 'kick', 'shoot', 'cast', 'throw', 'hug', 'dodge', 'hit', 'die', 'sleep', 'fly', 'sit', 'eat', 'drink', 'read', 'write', 'cry', 'kneel', 'propose', 'clap', 'salute', 'bow', 'flex', 'karate', 'swim', 'climb', 'dig', 'phone', 'selfie', 'facepalm', 'sneak', 'peek', 'faint', 'spin', 'shiver', 'shush', 'backflip', 'crawl', 'march', 'meditate', 'drive', 'guitar', 'sing', 'carry', 'panic', 'sword', 'tired', 'pray', 'celebrate'];
const FXT = ['blast', 'beam', 'fire', 'smoke', 'sparkle', 'magic', 'lightning', 'rain', 'snow', 'hearts', 'money', 'confetti', 'punch', 'stars', 'fireworks', 'tornado', 'earthquake', 'flood', 'bubbles', 'ufo', 'meteor', 'portal', 'leaves', 'spotlight', 'disco', 'sparks', 'shield', 'freeze', 'heal', 'speed', 'balloons', 'bats', 'fish', 'emote'];
const FX_AUTO = [['blast', /\b(explo\w*|blast\w*|bomb\w*|boom|detonat\w*|grenade|rocket)\b/i], ['beam', /\b(beam|laser|zap\w*|ray|fireball|energy)\b/i], ['lightning', /\b(lightning|thunder\w*|bolt)\b/i], ['fire', /\b(fire|flames?|burn\w*|lava|torch)\b/i], ['tornado', /\b(tornado|hurricane|twister)\b/i], ['earthquake', /\b(earthquake|quake|shaking|collapse\w*)\b/i], ['flood', /\b(flood\w*|tsunami|drown\w*)\b/i], ['ufo', /\b(ufo|aliens?|spaceship|abduct\w*)\b/i], ['meteor', /\b(meteor\w*|asteroid|comet|crash\w*)\b/i], ['portal', /\b(portal|teleport\w*|dimension|warp)\b/i], ['fireworks', /\b(fireworks?|new year)\b/i], ['freeze', /\b(freez\w*|frozen|ice)\b/i], ['shield', /\b(shield\w*|protect\w*|defen[cs]e)\b/i], ['heal', /\b(heal\w*|cure\w*|medicine|recover\w*|doctor)\b/i], ['sparks', /\b(electri\w*|short.?circuit|sparks?)\b/i], ['spotlight', /\b(spotlight|stage|famous|fame)\b/i], ['disco', /\b(disco|nightclub|club)\b/i], ['bats', /\b(bats?|vampire|dracula|haunted)\b/i], ['balloons', /\b(balloons?|birthday)\b/i], ['leaves', /\b(wind\w*|autumn|leaves|breeze)\b/i], ['speed', /\b(fast|speed\w*|race|racing|rush\w*|hurry|zoom\w*)\b/i], ['emote', /\b(why|how|what|confus\w*|wonder\w*)\b|\?/i, { emote: '?' }], ['emote', /\b(idea|aha|eureka|genius|brilliant)\b/i, { emote: 'idea' }], ['emote', /\b(angry|furious|mad|rage|annoy\w*)\b/i, { emote: 'anger' }], ['emote', /\b(nervous|sweat\w*|worried|anxious|awkward)\b/i, { emote: 'sweat' }], ['emote', /\b(sleepy|snor\w*|zzz|dream\w*|asleep)\b/i, { emote: 'zzz' }], ['emote', /\b(cry\w*|tears|sob\w*)\b/i, { emote: 'tears' }], ['emote', /\b(wow|shock\w*|surpris\w*|suddenly)\b|!/i, { emote: '!' }], ['emote', /\b(sing\w*|song|music)\b/i, { emote: 'music' }], ['rain', /\b(rain\w*|storm\w*)\b/i], ['snow', /\b(snow\w*|blizzard|frozen)\b/i], ['hearts', /\b(love\w*|kiss\w*|hearts?|crush|romantic)\b/i], ['money', /\b(money|cash|rich|millionaire|dollars?|gold|treasure|jackpot)\b/i], ['confetti', /\b(party|celebrat\w*|congrat\w*|birthday|winner|won)\b/i], ['magic', /\b(magic\w*|spell|enchant\w*|potion|curse\w*|wizard|witch)\b/i], ['smoke', /\b(smoke|fog|mist)\b/i], ['sparkle', /\b(sparkl\w*|shin(e|ing|y)|glow\w*|diamond|stars?)\b/i], ['punch', /\b(punch\w*|slap\w*|fight\w*|attack\w*|smash\w*|knock\w*|kick\w*|hit)\b/i], ['stars', /\b(dizzy|stunned|faint\w*)\b/i]];
const ACT_AUTO = [['eat', /\b(eat\w*|ate|food|pizza|burger|dinner|lunch|hungry)\b/i], ['drink', /\b(drink\w*|coffee|juice|thirsty)\b/i], ['read', /\b(read\w*|book|study\w*)\b/i], ['write', /\b(wrote|writ\w*|homework|notes?)\b/i], ['cry', /\b(cry\w*|cried|tears|sob\w*)\b/i], ['propose', /\b(propos\w*|marry|marriage)\b/i], ['clap', /\b(clap\w*|applause)\b/i], ['salute', /\bsalut\w*\b/i], ['bow', /\b(bow\w*|respect)\b/i], ['flex', /\b(strong|muscles?|lift\w*|gym|stronger)\b/i], ['karate', /\b(karate|martial|ninja|kung)\b/i], ['swim', /\b(swim\w*|dive|diving)\b/i], ['climb', /\b(climb\w*)\b/i], ['dig', /\b(dig\w*|dug|bury|buried)\b/i], ['selfie', /\bselfie\w*\b/i], ['phone', /\b(phone|call\w*|texted|text)\b/i], ['facepalm', /\b(facepalm|mistake|oops|regret\w*|stupid)\b/i], ['sneak', /\b(sneak\w*|secretly|quietly|tiptoe\w*|thief|stole|steal\w*)\b/i], ['peek', /\b(peek\w*|spy\w*|watching|hiding|hide)\b/i], ['faint', /\b(faint\w*|passed out)\b/i], ['spin', /\b(spin\w*|dizzy|twirl\w*)\b/i], ['shiver', /\b(cold|freezing|shiver\w*|scary|terrif\w*)\b/i], ['shush', /\b(shh+|secret|silence|quiet)\b/i], ['backflip', /\b(flip\w*|stunt\w*|parkour)\b/i], ['crawl', /\b(crawl\w*)\b/i], ['march', /\b(march\w*|soldier\w*|army)\b/i], ['meditate', /\b(meditat\w*|calm|peace\w*|relax\w*|yoga)\b/i], ['drive', /\b(driv\w*|drove|car ride)\b/i], ['guitar', /\b(guitar|band|concert|rock)\b/i], ['sing', /\b(sing\w*|sang|song)\b/i], ['carry', /\b(carry|carried|carrying|deliver\w*)\b/i], ['panic', /\b(panic\w*|chaos|emergency|help)\b/i], ['sword', /\b(sword|battle|duel|knight)\b/i], ['tired', /\b(tired|exhaust\w*|bored|boring|late night)\b/i], ['pray', /\b(pray\w*|hope|wish\w*)\b/i], ['celebrate', /\b(celebrat\w*|won|victory|winner|success\w*)\b/i], ['sleep', /\b(sleep\w*|slept|bed|nap)\b/i], ['sit', /\b(sit|sat|sitting|seat\w*)\b/i], ['fly', /\b(fly|flew|flying|superman|soar\w*)\b/i], ['run', /\b(run|ran|running|chase\w*|escap\w*|fled)\b/i], ['dance', /\b(danc\w*)\b/i], ['laugh', /\b(laugh\w*|funny|joke\w*|lol)\b/i], ['jump', /\b(jump\w*|leap\w*)\b/i], ['fall', /\b(fell|fall\w*|trip\w*|slip\w*)\b/i], ['throw', /\b(throw\w*|threw|toss\w*)\b/i], ['hug', /\b(hug\w*|embrace\w*)\b/i], ['walk', /\b(walk\w*|walked)\b/i]];
const DECOS = ['number', 'bunting', 'table', 'tombstone', 'clock'];
const FX_PAIR = new Set(['blast', 'beam', 'lightning', 'punch']);
const HAIRS = ['short', 'spiky', 'long', 'bun', 'pigtails', 'curly', 'afro', 'mohawk', 'ponytail', 'bald'];
const HATS = ['cap', 'cop', 'wizard', 'chef', 'crown', 'helmet', 'hood', 'beanie', 'headband', 'witch'];
const EXTRAS = ['apron', 'vest', 'tie', 'badge', 'cape', 'labcoat'];
const SFX_ROLES = ['hit', 'whoosh', 'riser', 'pop', 'reward', 'glitch', 'camera', 'fail', 'funny'];
const SKINS = ['#f1c27d', '#e0ac69', '#c68642', '#8d5524', '#ffdbac', '#f5cba7'];

// Ready-made cast (original designs). gender picks the voice.
const PRESETS = [
  { id: 'boy', name: 'Boy', gender: 'm', look: { shirt: '#3b82f6', pants: '#334155', hair: 'short', hairColor: '#3a2a1a' } },
  { id: 'girl', name: 'Girl', gender: 'f', look: { shirt: '#ec4899', pants: '#6366f1', hair: 'pigtails', hairColor: '#7c3f12' } },
  { id: 'teen', name: 'Teen', gender: 'm', look: { shirt: '#475569', pants: '#1e293b', hat: 'hood', hatColor: '#475569', hair: 'short' } },
  { id: 'nurse', name: 'Nurse', gender: 'f', look: { shirt: '#7dd3fc', pants: '#e0f2fe', hair: 'bun', hairColor: '#2b1b0e', hat: 'headband', hatColor: '#ef4444' } },
  { id: 'cop', name: 'Cop', gender: 'm', look: { shirt: '#1e3a8a', pants: '#0f172a', hat: 'cop', extra: 'badge', hair: 'short' } },
  { id: 'firefighter', name: 'Firefighter', gender: 'm', look: { shirt: '#b91c1c', pants: '#78350f', hat: 'helmet', hatColor: '#facc15', extra: 'vest' } },
  { id: 'king', name: 'King', gender: 'm', look: { shirt: '#7c3aed', pants: '#4c1d95', hat: 'crown', extra: 'cape', beard: true, hairColor: '#8a8a8a' } },
  { id: 'queen', name: 'Queen', gender: 'f', look: { shirt: '#db2777', pants: '#831843', hat: 'crown', hair: 'long', hairColor: '#f5d142', extra: 'cape' } },
  { id: 'scientist', name: 'Scientist', gender: 'm', look: { shirt: '#e2e8f0', pants: '#334155', extra: 'labcoat', glasses: true, hair: 'spiky', hairColor: '#cbd5e1' } },
  { id: 'thief', name: 'Thief', gender: 'm', look: { shirt: '#111827', pants: '#111827', hat: 'beanie', hatColor: '#111827', mask: true } },
  { id: 'farmer', name: 'Farmer', gender: 'm', look: { shirt: '#16a34a', pants: '#1d4ed8', hat: 'cap', hatColor: '#d97706', extra: 'vest', beard: true } },
  { id: 'wizard', name: 'Wizard', gender: 'm', look: { shirt: '#4c1d95', pants: '#312e81', hat: 'wizard', hatColor: '#5b21b6', extra: 'cape', beard: true, hairColor: '#d1d5db' } },
  { id: 'chef', name: 'Chef', gender: 'm', look: { shirt: '#f8fafc', pants: '#1f2937', hat: 'chef', extra: 'apron', hair: 'short' } },
  { id: 'witch', name: 'Witch', gender: 'f', look: { shirt: '#14532d', pants: '#111827', hat: 'witch', hair: 'long', hairColor: '#111827' } },
  { id: 'teacher', name: 'Teacher', gender: 'f', look: { shirt: '#a855f7', pants: '#1f2937', glasses: true, hair: 'bun', hairColor: '#4a2c17', extra: 'tie' } },
  { id: 'hero', name: 'Hero', gender: 'm', look: { shirt: '#2563eb', pants: '#dc2626', extra: 'cape', hair: 'spiky', hairColor: '#111827', mask: true } },
];
const presetById = id => PRESETS.find(p => p.id === id);
const hex = (v, d) => (/^#[0-9a-f]{6}$/i.test(String(v || '').trim()) ? String(v).trim() : d);
const pick = (v, list, d) => (list.includes(v) ? v : d);
function cleanLook(raw, preset) {
  const b = Object.assign({}, preset ? preset.look : {}, raw || {}); const out = {};
  out.skin = hex(b.skin, SKINS[0]); out.shirt = hex(b.shirt, '#3b82f6'); out.pants = hex(b.pants, '#334155'); out.hairColor = hex(b.hairColor, '#3a2a1a'); out.hatColor = hex(b.hatColor, b.hat === 'hood' || b.hat === 'beanie' ? out.shirt : '#d33333');
  out.hair = pick(b.hair, HAIRS, 'short'); if (HATS.includes(b.hat)) out.hat = b.hat; if (EXTRAS.includes(b.extra)) out.extra = b.extra;
  if (b.ghost || b.glass) { out.ghost = true; out.ghostColor = hex(b.ghostColor, '#bfe9ff'); } if (b.glasses) out.glasses = true; if (b.beard) out.beard = true; if (b.mask) out.mask = true; return out;
}

const KINDS = { scary: 'a scary, creepy suspense story with a dark twist', heartwarming: 'a heartwarming, emotional feel-good story', funny: 'a funny comedy story with a strong punchline', adventure: 'an exciting adventure story with action and surprise' };
const ENDINGS = { happy: 'a happy ending', punchline: 'a funny punchline ending', cliffhanger: 'a cliffhanger ending that leaves people wanting more', bittersweet: 'a bittersweet ending', bad: 'a bad / dark ending where things go wrong' };
const LENGTH = { short: [8, 10], medium: [11, 14], long: [15, 19] };

async function planStory(g, o, log) {
  const idea = String(o.idea || '').trim(), isScript = idea.split(/\s+/).filter(Boolean).length >= 40;   // a long text is the person's own script: its length decides the video length
  const [mn, mx] = LENGTH.medium;
  const presets = PRESETS.map(p => p.id).join(', ');
  const place = o.place && o.place !== 'auto' && SETS.includes(o.place);
  const prompt = `You write short viral animated stories for TikTok / Reels / Shorts, played by blocky Roblox-style characters.
IDEA FROM THE USER: ${o.idea ? '"' + String(o.idea).slice(0, 6000) + '"' : '(none - invent a fresh, surprising, highly shareable story that people finish watching)'}
${o.kind && o.kind !== 'auto' ? 'STYLE: ' + KINDS[o.kind] + '.' : 'STYLE: pick whatever makes the best story.'}
${o.ending && o.ending !== 'auto' && ENDINGS[o.ending] ? 'ENDING: ' + ENDINGS[o.ending] + '.' : ''}
${o.firstWords ? 'The very first words of the story must be: "' + String(o.firstWords).slice(0, 80) + '".' : 'Open with a hook in the first 3 seconds (a question, a shock, or a strange situation).'}
TELLER: ${o.teller === 'main' ? 'the main character tells it in first person ("I ...")' : 'a narrator tells it in third person; characters can also speak short lines'}.
LANGUAGE of all spoken text: ${o.langName || 'English'}.
${o.follow ? 'The LAST shot must be a short call to action asking viewers to follow for more (spoken text).' : ''}
${o.skipCommon ? 'Avoid story ideas that everyone has already done (no "it was all a dream", no "the monster was the friend").' : ''}
${isScript ? 'The idea above is the person\'s OWN SCRIPT. Keep ITS story, order and wording (only fix obvious typos) and split it into as many shots as it needs, so the video is exactly as long as the script. Do not add, drop or shorten parts of it.' : 'Write ' + mn + '-' + mx + ' shots.'} Each shot is ONE spoken sentence, at most ${o.wordsPerShot || 12} words, simple everyday words, natural speech. The story must make sense, have a clear beginning, a rising problem, and a real payoff.
CAST: 1-4 characters. Give each an id (a, b, c, d), a name, gender "m" or "f", and either "preset" (one of: ${presets}) and/or a "look" with hex colours: skin (any hex colour: natural ones like ${SKINS.join(', ')}, or fantasy ones when the story needs it, e.g. zombie '#8fbf7a', ghost '#dfe6ee', demon '#d9534f', robot '#aab4c0'), shirt, pants, hair (${HAIRS.join('|')}), hairColor, hat (${HATS.join('|')}), extra (${EXTRAS.join('|')}), glasses/beard/mask (true), and "ghost": true for a ghost, spirit or glass/see-through being (it floats, glows and is translucent; optional "ghostColor" hex). ${o.main && o.main !== 'auto' && presetById(o.main) ? 'The main character (id "a") must use preset "' + o.main + '".' : ''}
EACH SHOT: {"text": spoken sentence, "set": one of [${SETS.join(', ')}]${place ? ' (use "' + o.place + '" for every shot)' : ''}, "cam": one of [${CAMS.join(', ')}] (vary them; "wide" to show the place, "close" for emotion or the big reveal), "move": "push"|"pull"|"pan", "speaker": character id who says the line aloud, or null if the narrator says it, "chars": ids of the characters visible in this shot (1-4, every character that is speaking must be included), "emotion": {id: one of [${EXPR.join(', ')}]}, "act": {id: one of [${ACTS.join(', ')}]}, "shake": 1 for a shocking moment else 0, "fx": [{"type": one of [${FXT.join(', ')}], "on": "the exact word in the text where it happens", "from": attacker id (blast/beam/lightning/punch/magic), "to": victim id or omit, "color": optional hex for beam/magic, "kill": false if the target is not defeated}] (visual effects: EVERY thing the story says happens must be SEEN: an explosion = blast, a laser or energy attack = beam, fire/burning = fire, storm = lightning + rain, fight = punch, magic = magic, love = hearts, money = money, party = confetti), "sfx": optional one of [${SFX_ROLES.join(', ')}], "key": [1-2 important words from the text], "shock": [0-1 scary / surprising word from the text]}.
Keep the same place for several shots in a row and change it only when the story moves.
STORYTELLING CRAFT (this is what makes it feel like a real animated short):
- Shot 1 is the hook: show the strangest or most emotional moment first, then the story explains it.
- Use 2-4 "insert" shots: cam "insert" plus "prop": {"type": one of [${PROPS.join(', ')}], "text": optional short text (a number for "number" or "clock", a name for "tombstone", a few words for "letter")}. Show the key object of the story big, right when it is mentioned (the ringing phone, the cake, the number, the gift).
- After every shock or reveal, add a reaction shot: cam "close" on the face (emotion + act) for one short line.
- Use "wide" when the place changes, "over" for a conversation, "low" for power or fear, "high" for a lonely or small moment.
- Escalate: each shot should add a new fact or a bigger problem. The payoff must be clear, then end on a quiet last beat.
- Keep lines short (4-8 words, many of 3-5) so the cuts are fast, about one new shot every 1.5-2 seconds; big event shots may run longer.
- Voice: first person or a dry matter-of-fact narrator, short declarative sentences, parallel sets of two or three, sentences starting with And / But / Then, one plain rule stated in a few words. Plant a detail early and pay it off; the last line calls back to the first third.
- If the idea is an "In this town/world..." story, follow this shape: premise (the law in one line) -> how it works with 2-3 quick examples -> the one rule -> an odd detail that seeds the twist -> who the narrator is and their worst trait -> how others treat them -> "Then came..." the event -> everyone strong fails one by one -> the reframe (the trait is the tool) -> short physical beats, first try falls short, then success -> a present-tense coda with a callback joke.
- Hook (first 2 seconds): show the payoff of the premise, not its setup. Shot 1 must be "medium", "close" or "low" with a clear action (never a still wide establishing shot) and its first words should already be the strangest line.
- Camera changes at least every 3 seconds: never reuse the same cam on two shots in a row.
- Every object, place and action a line names must be visible in that shot (use "prop", "deco", "fx" and "act"); if you cannot show it, rewrite the line.
- Never leave the background empty: keep the story's place consistent so the crowd and set fill the frame. Give each story its own lead characters.
ACTION AND EFFECTS (the video is silent-film clear: what the words say must be visible):
- If the text mentions a blast, explosion, beam, laser, fire, storm, fight, magic, love, money or a party, add the matching "fx" with "on" = that word. Give attacks a "from" and a "to" character (both must be in "chars").
- Also available fx: fireworks, tornado, earthquake, flood, bubbles (underwater), ufo, meteor (crashes and blasts), portal, leaves (wind), spotlight, disco, sparks (electric), shield, freeze, heal, speed (fast movement), balloons, bats, fish and emote (a speech-bubble over a head: set \"emote\" to ?, !, idea, zzz, anger, sweat, love, tears, star or music). Comic words (BOOM!, POW!, ZAP!) are added automatically to blasts, punches and lightning.
- Acts available: ${ACTS.join(', ')}. Pick the one that matches what the character DOES (eat, drink, read, write, cry, kneel, propose, clap, bow, flex, karate, swim, climb, dig, phone, selfie, facepalm, sneak, peek, faint, spin, shiver, shush, backflip, crawl, march, meditate, drive, guitar, sing, carry, panic, sword, tired, pray, celebrate...).
- Sets available: ${SETS.join(', ')}. Pick the set that matches the place in the story (a lab for science, a stadium for sport, underwater for the sea, space for space, a jail for prison, a bank for heists, a farm, a desert, snow, a volcano...).
- STORY SENSE: show exactly what the sentence says, in the same order, inside the same shot. "I" / "my" is the narrator (the speaker); "his" / "her" / "he" is the other character. If someone dodges, avoids, ducks, blocks, jumps over or survives an attack, set "miss": true on that attack fx and give "from" = the attacker and "to" = the one who dodges: they jump aside and are NOT knocked down. Only knock a character down (act hit or die) when the sentence says they were hit, hurt, knocked, beaten or killed. Never show a consequence the sentence does not mention.
- BACKGROUND STORY PROPS: add "deco" (up to 2) to a normal shot to put story objects behind the cast: {"type":"number","text":"13"} big gold floating digits (an age, a year count, a score, a countdown), "bunting" (party flags), "table" (round table with a birthday cake and a red phone), "tombstone" (text = name), "clock" (a wall clock). Use them when the story has a birthday, an age, a phone call, a grave or time passing. Keep the same number on screen across the shots of one scene.
- Use strong acts for action: punch, kick, shoot (arms out for a beam), cast (magic), throw, hug, dodge, hit (got hit), die (knocked down), fly, sleep, sit, run. Do not leave action shots as "idle".
- Keep action shots on "wide" or "medium" so the effect is seen; use "low" for a hero moment.
- FIGHTS AND ACTION SCENES: put EVERY character the sentence names (each enemy, each opponent) in "chars" of that shot, and give each its own act: the attacker punch/kick/shoot/throw, the one who is hit hit/fall/die, the one who avoids it dodge, a scared bystander scared. Always give an attack an fx with "from" and "to". "I dash behind him" = the narrator runs (act run) and the other stands still; "launched off the map" = the other flies/falls (act fall). Never let all the characters just stand and talk while the line describes movement.
- Close-ups ("close", "insert", "low", "over") are only for one reaction or one object, at most 2 in a row never; during a fight stay on "wide" or "medium" so both fighters are visible.
- When the narrator tells the story in first person, the narrator is the "speaker" only on shots where they are visible; the other characters in the scene must still be in "chars" so the scene looks alive and the story is understood.
CAST MATCHES THE STORY: every character must look like who they are in the story (a king has a crown and cape, a zombie has green skin and torn clothes colours, a ghost is pale with a hood, a villain wears dark colours + mask or hood, a robot is grey, a hero has a cape/mask). Keep each character's id and look the same in every shot; never swap who is who.
Also give: "title" (catchy, under 60 chars), "caption" (a post caption with 4 hashtags), "time": "day"|"sunset"|"night" (night for scary stories).
Return ONLY JSON: {"title":"","caption":"","time":"day","cast":[{"id":"a","name":"","gender":"m","preset":"","look":{}}],"shots":[{...}]}`;
  const r = await AI.generate(g, { prompt, json: true, timeoutMs: 120000 });
  const j = AI.parseJson(r.text);
  if (!j || !Array.isArray(j.shots) || j.shots.length < 3) throw new Error('The AI did not return a usable story. Try again.');
  return j;
}

// The "director": every shot gets a camera move that fits it, never the same move twice in a row, with alternating orbit directions.
function direct(shots) {
  const by = { close: ['push', 'orbit', 'tilt'], medium: ['orbit', 'dolly', 'push', 'pan'], wide: ['crane', 'pull', 'dolly', 'pan'], low: ['push', 'tilt', 'orbit'], high: ['crane', 'pull'], over: ['pan', 'push', 'orbit'], insert: ['push', 'orbit', 'pull'] };
  let prev = null, flip = 1;
  shots.forEach((s, i) => {
    const opts = (by[s.cam] || ['push']).filter(m => m !== prev); flip = -flip;
    s.move = opts.includes(s.move) && i % 2 ? s.move : opts[i % opts.length]; prev = s.move; s.orbitDir = flip;
    if (s.shake && i % 2 === 0) s.dutch = flip;
  });
}

function sanitize(j, o) {
  const cast = {}; const order = [];
  (Array.isArray(j.cast) ? j.cast : []).slice(0, 5).forEach((c, i) => {
    const id = String(c.id || String.fromCharCode(97 + i)).slice(0, 8); let pr = presetById(String(c.preset || '').toLowerCase());
    if (i === 0 && o.main && o.main !== 'auto' && presetById(o.main)) pr = presetById(o.main);
    const g = c.gender === 'f' || c.gender === 'm' ? c.gender : (pr ? pr.gender : (i % 2 ? 'f' : 'm'));
    cast[id] = { id, name: String(c.name || (pr && pr.name) || 'Character').slice(0, 24), gender: g, look: cleanLook(c.look, pr) }; order.push(id);
  });
  if (!order.length) { const p = presetById(o.main) || PRESETS[0]; cast.a = { id: 'a', name: p.name, gender: p.gender, look: cleanLook(null, p) }; order.push('a'); }
  const forced = o.place && o.place !== 'auto' && SETS.includes(o.place) ? o.place : null;
  let prevSet = null;
  const shots = j.shots.slice(0, 70).map(s => {
    const text = String(s.text || '').replace(/\s+/g, ' ').trim().slice(0, 260);
    if (!text) return null;
    let set = forced || (SETS.includes(s.set) ? s.set : (prevSet || 'street')); prevSet = set;
    let cam = pick(s.cam, CAMS, 'medium'); if (cam === 'close' && o.closeUps === false) cam = 'medium';
    const pt = s.prop && typeof s.prop === 'object' ? String(s.prop.type || '').toLowerCase() : (typeof s.prop === 'string' ? s.prop.toLowerCase() : '');
    const prop = PROPS.includes(pt) ? { type: pt, text: String((s.prop && s.prop.text) || '').slice(0, 12) } : null;
    if (prop) cam = 'insert'; else if (cam === 'insert') cam = 'medium';
    const chars = [...new Set((Array.isArray(s.chars) ? s.chars : []).map(String).filter(id => cast[id]))].slice(0, 4);
    const speaker = cast[s.speaker] ? String(s.speaker) : null; if (speaker && !chars.includes(speaker)) chars.push(speaker);
    if (!chars.length) chars.push(order[0]);
    const emotion = {}, act = {};
    chars.forEach(id => { emotion[id] = pick(s.emotion && s.emotion[id], EXPR, 'neutral'); act[id] = pick(s.act && s.act[id], ACTS, 'idle'); });
    let fx = (Array.isArray(s.fx) ? s.fx : []).filter(f => f && FXT.includes(f.type)).slice(0, 3).map(f => ({ type: f.type, on: String(f.on || '').slice(0, 30), from: cast[f.from] ? String(f.from) : null, to: cast[f.to] ? String(f.to) : null, emote: ['?', '!', 'idea', 'zzz', 'anger', 'sweat', 'love', 'tears', 'star', 'music'].includes(f.emote) ? f.emote : undefined, color: /^#[0-9a-f]{6}$/i.test(String(f.color || '')) ? f.color : undefined, kill: f.kill === false ? false : undefined, miss: f.miss === true ? true : undefined }));
    if (fx.length < 3) { const have = new Set(fx.map(f => f.type)); for (const [ty, re, ex] of FX_AUTO) { if (fx.length >= 3 || (have.has(ty) && ty !== 'emote') || (ty === 'emote' && have.has('emote'))  || (ty === 'punch' && have.has('beam'))) continue; const m = text.match(re); if (m) { have.add(ty); fx.push(Object.assign({ type: ty, on: m[0], from: null, to: null }, ex || {})); } } }
    fx.forEach(f => { if (FX_PAIR.has(f.type)) { if (!f.from || !chars.includes(f.from)) f.from = speaker && chars.length > 1 ? speaker : chars[0]; if (!f.to || !chars.includes(f.to) || f.to === f.from) f.to = chars.find(c => c !== f.from) || null; if (f.type === 'punch' && !f.to) f.from = null; } });
    fx = fx.filter(f => !(f.type === 'punch' && !f.to));
    // story sense: "I jumped and dodged his beam" must show the speaker AVOIDING the attack, never getting knocked down
    { const MISS_RE = /\b(dodg\w*|avoid\w*|evad\w*|sidestep\w*|duck(?:ed|s|ing)?|miss(?:ed|es)?|jump(?:ed|s)?\s+(?:over|away|aside|out)|leap(?:ed|t)?\s+(?:over|away)|escap\w*|deflect\w*|block(?:ed|s)?|survived|unharmed|unscathed)\b/i;
      if (MISS_RE.test(text)) {
        const first = /\b(I|I'm|I've|I'd|my|me)\b/.test(text), other = speaker ? chars.find(c => c !== speaker) : null;
        fx.forEach(f => { if (!FX_PAIR.has(f.type)) return; f.miss = true; f.kill = false;
          if (first && speaker && other) { f.to = speaker; f.from = other; }
          else if (f.from && f.to && f.from === f.to) f.to = chars.find(c => c !== f.from) || f.to; });
        chars.forEach(id => { if (['hit', 'die', 'fall', 'faint'].includes(act[id])) act[id] = fx.some(f => f.miss && f.to === id) ? (id === speaker ? 'talk' : 'idle') : 'dodge'; });
      } }
    { const who = speaker && chars.includes(speaker) ? speaker : chars[0]; if (who && (act[who] === 'idle' || act[who] === 'talk' || !act[who])) { const m = ACT_AUTO.find(([, re]) => re.test(text)); if (m && !fx.some(f => (f.from === who && FX_PAIR.has(f.type)) || (f.miss && f.to === who))) act[who] = m[0]; } }
    chars.forEach(id => { if (act[id] === 'idle' || act[id] === 'talk') { const f = fx.find(x => x.from === id); if (f) act[id] = f.type === 'beam' ? 'shoot' : f.type === 'punch' ? 'punch' : 'cast'; } });
        let deco = (Array.isArray(s.deco) ? s.deco : []).map(d => (typeof d === 'string' ? { type: d } : d)).filter(d => d && DECOS.includes(String(d.type).toLowerCase())).slice(0, 3).map(d => ({ type: String(d.type).toLowerCase(), text: String(d.text || '').replace(/[^0-9A-Za-z .'-]/g, '').slice(0, 6) }));
    if (!deco.length && !prop) {
      const WN = { one: 1, two: 2, three: 3, four: 4, five: 5, six: 6, seven: 7, eight: 8, nine: 9, ten: 10, eleven: 11, twelve: 12, thirteen: 13, fourteen: 14, fifteen: 15, sixteen: 16, seventeen: 17, eighteen: 18, nineteen: 19, twenty: 20, thirty: 30, forty: 40, fifty: 50, sixty: 60, seventy: 70, eighty: 80, ninety: 90, first: 1, second: 2, third: 3, fifth: 5, eighth: 8, ninth: 9, twelfth: 12, twentieth: 20, thirtieth: 30 };
      const wm = text.toLowerCase().match(/\b((?:twenty|thirty|forty|fifty|sixty|seventy|eighty|ninety)[- ](?:one|two|three|four|five|six|seven|eight|nine)|one|two|three|four|five|six|seven|eight|nine|ten|eleven|twelve|thirteen|fourteen|fifteen|sixteen|seventeen|eighteen|nineteen|twenty|thirty|forty|fifty|sixty|seventy|eighty|ninety|first|second|third|fifth|eighth|ninth|twelfth|twentieth|thirtieth)(?:th|st|nd|rd)?\b[^.]{0,20}?\b(?:birthday|years? old|years)|\b(?:turn(?:ed|s|ing)?|aged?)\s+((?:twenty|thirty|forty|fifty|sixty|seventy|eighty|ninety)[- ]\w+|\w+)\b/);
      const wv = w => { w = String(w || '').trim(); const p2 = w.split(/[- ]/); let v = 0; for (const q of p2) { const k = q.replace(/(th|st|nd|rd)$/, m => (WN[q] != null ? '' : m)); v += WN[q] != null ? WN[q] : (WN[k] != null ? WN[k] : (WN[k + 'e'] != null ? WN[k + 'e'] : (WN[k.replace(/ie$/, 'y')] || 0))); } return v; };
      const wnum = wm ? wv(wm[1] || wm[2]) : 0;
      const nm = text.match(/(?:turn(?:ed|s|ing)?|age[ds]?|years? old|birthday)\D{0,14}?(\d{1,3})\b|\b(\d{1,3})(?:st|nd|rd|th)\b/i);
      if (nm) deco.push({ type: 'number', text: String(nm[1] || nm[2]) }); else if (wnum > 0 && wnum < 200) deco.push({ type: 'number', text: String(wnum) });
      if (/\b(birthday|party|cake|candles?|celebrat\w*)\b/i.test(text)) { deco.push({ type: 'bunting', text: '' }); deco.push({ type: 'table', text: '' }); }
      if (/\b(grave\w*|funeral|tomb\w*|died|dead|rip|buried|cemetery)\b/i.test(text)) deco.push({ type: 'tombstone', text: 'R.I.P' });
      deco = deco.slice(0, 3);
    }
    return { text, deco, set, cam: fx.some(f => ['blast', 'beam', 'lightning', 'punch'].includes(f.type)) && ['close', 'insert', 'over'].includes(cam) ? 'wide' : cam, fx, move: pick(s.move, ['push', 'pull', 'pan'], 'push'), prop, speaker, chars, emotion, act, shake: s.shake ? 1 : 0, sfx: pick(s.sfx, SFX_ROLES, null), key: Array.isArray(s.key) ? s.key.map(String) : [], shock: Array.isArray(s.shock) ? s.shock.map(String) : [] };
  }).filter(Boolean);
  // a number motif (an age, a count) stays on screen through the following shots of the same place, like the age counter in the reference reels
  for (let i = 1; i < shots.length; i++) { const pv = shots[i - 1]; const nb = (pv.deco || []).find(d => d.type === 'number'); if (nb && !shots[i].prop && !(shots[i].deco || []).some(d => d.type === 'number') && shots[i].set === pv.set) shots[i].deco = (shots[i].deco || []).concat([nb]).slice(0, 3); }
  if (shots.length < 3) throw new Error('The story was too short. Try again.');
  // hook + variety (from the town-story-engine rules): no still wide opener, and the camera angle changes on every cut
  if (shots[0].cam === 'wide' && !shots[0].prop && !shots[0].fx.length) shots[0].cam = 'medium';
  for (let i = 1; i < shots.length; i++) { const a = shots[i - 1], b = shots[i]; if (b.cam !== a.cam || b.prop || b.fx.length) continue; b.cam = b.cam === 'wide' ? 'medium' : b.cam === 'close' ? 'medium' : (b.chars.length > 1 ? 'over' : 'low'); }
  // never two close-type shots in a row, and action shots stay wide enough to see the fighters
  { const CLOSE = new Set(['close', 'insert', 'low', 'over']); const ATT = new Set(['punch', 'kick', 'shoot', 'cast', 'throw', 'hit', 'die', 'fall', 'dodge', 'karate', 'sword']);
    shots.forEach((b, i) => { const action = b.chars.some(id => ATT.has(b.act[id])) || b.fx.some(f => FX_PAIR.has(f.type)); if (action && CLOSE.has(b.cam) && !b.prop) b.cam = i % 2 ? 'wide' : 'medium'; else if (i && CLOSE.has(b.cam) && CLOSE.has(shots[i - 1].cam) && !b.prop) b.cam = 'medium'; }); }
  direct(shots);
  return { title: String(j.title || o.idea || 'Blocky story').slice(0, 80), caption: String(j.caption || '').slice(0, 400), time: pick(j.time, ['day', 'sunset', 'night'], 'day'), cast, order, shots };
}

const nrm = w => String(w || '').toLowerCase().replace(/[^\p{L}\p{N}]/gu, '');
// words with times for one shot. Service times when they match the text word for word, otherwise spread by length over the spoken part.
function shotWords(shot, bounds, adur, off) {
  const toks = shot.text.split(/\s+/).filter(Boolean);
  const keySet = new Set(shot.key.map(nrm).filter(Boolean)), shockSet = new Set(shot.shock.map(nrm).filter(Boolean));
  const kind = w => (shockSet.has(nrm(w)) ? 2 : keySet.has(nrm(w)) || (w.length > 2 && w === w.toUpperCase() && /[A-Z]/.test(w)) || /\d/.test(w) ? 1 : 0);
  let times = null;
  const b = (bounds || []).filter(x => x.w && nrm(x.w));
  if (b.length === toks.length && b.every((x, i) => nrm(x.w) === nrm(toks[i]) || true)) times = b.map(x => [x.t0, Math.max(x.t1, x.t0 + 0.12)]);
  if (!times) {
    const wt = toks.map(w => Math.max(1.5, nrm(w).length) + (/[,;:]$/.test(w) ? 2 : 0) + (/[.!?…]$/.test(w) ? 3 : 0)); const sum = wt.reduce((a, c) => a + c, 0); const span = Math.max(0.4, adur - 0.12); let acc = 0;
    times = toks.map((w, i) => { const t0 = acc / sum * span, t1 = (acc + wt[i]) / sum * span; acc += wt[i]; return [t0, t1]; });
  }
  return toks.map((w, i) => ({ w, t0: off + times[i][0], t1: off + times[i][1], k: kind(w) }));
}

async function runBlocky(job, emit) {
  try { TTS.setKeys({ eleven: job.elevenKey }); } catch {}
  const logBuf = []; let logFile = null;
  const log = (src, msg, kind) => { emit({ type: 'log', src, msg, kind: kind || 'info' }); try { const l = `[${new Date().toISOString().slice(11, 19)}] ${kind || 'info'} ${src}: ${msg}\n`; logFile ? fs.appendFileSync(logFile, l) : logBuf.push(l); } catch {} };
  const stage = (st, pct, msg) => emit({ type: 'progress', stage: st, pct: Math.round(pct), msg });
  const o = Object.assign({ idea: '', kind: 'auto', teller: 'narrator', ending: 'auto', firstWords: '', follow: true, skipCommon: true, length: 'medium', lang: 'en', voice: '', charVoices: true, speed: 0, musicVol: 14, sfx: 'some', time: 'auto', place: 'auto', mood: 'clean', blur: false, crowd: 2, blink: true, main: 'auto', wordsPerShot: 7, closeUps: true, shake: 0.5, zoom: 0.5, fps: 30, size: 720, handle: '', end: true, endText: 'THE END', endSub: '', caps: {} }, job.options || {});
  const cp = Object.assign({ show: true, size: 100, normal: '#ffffff', key: '#ffd23f', shock: '#ff3b3b', outline: 9, upper: true, pop: true, bottomPct: 24, font: 'Lilita One', perChunk: 2 }, o.caps || {});
  if (!AI.ready(job.gemini) && !job.testPlan) throw new Error('Blocky Story needs the free AI key to write the story. Add a free Gemini key in Settings, then try again.');
  const stamp = new Date().toISOString().replace(/[-:T]/g, '').slice(0, 12);
  let outDir = path.join(job.clipsBase || path.join(P.userDataDir(), 'out'), 'BlockyStory', `${slug(o.idea.split(/\s+/).slice(0, 5).join(' ') || 'story')}_${stamp}`);
  if (job.resumeId) { const od = path.join(RES.dirFor('creative_', job.resumeId), 'outdir.txt'); try { const prev = fs.readFileSync(od, 'utf8').trim(); if (prev && fs.existsSync(prev)) outDir = prev; } catch {} }
  fs.mkdirSync(outDir, { recursive: true }); if (job.resumeId) { try { fs.mkdirSync(RES.dirFor('creative_', job.resumeId), { recursive: true }); fs.writeFileSync(path.join(RES.dirFor('creative_', job.resumeId), 'outdir.txt'), outDir); } catch {} } logFile = path.join(outDir, 'log.txt'); try { fs.writeFileSync(logFile, logBuf.join('')); } catch {}
  let blenderTmp = null, finished = false;
  const keep = !!job.resumeId;                                    // a project run: keep what is done so the app can continue later
  const work = keep ? RES.dirFor('creative_', job.resumeId) : path.join(P.workRoot(), 'blocky_' + stamp + '_' + Math.random().toString(36).slice(2, 6)); fs.mkdirSync(work, { recursive: true });
  const t00 = Date.now();
  try {
    // 1) story
    stage('Writing', 4, 'Writing the story');
    const LN = { en: 'English', hi: 'Hindi (Roman letters, Hinglish)', ur: 'Urdu (Roman letters)', es: 'Spanish', fr: 'French', de: 'German', pt: 'Portuguese', ar: 'Arabic', tr: 'Turkish', id: 'Indonesian' };
    const vlang = (String(o.voice || '').split('-')[0] || o.lang || 'en'); o.langName = LN[vlang] || LN[o.lang] || 'English';
    let S; { const raw = job.testPlan || await (keep ? RES.plan(work, () => planStory(job.gemini, o, log)) : planStory(job.gemini, o, log)); S = sanitize(raw, o); }
    log('Blocky Story', `"${S.title}": ${S.shots.length} shots, ${S.order.length} character(s)`, 'success'); checkCancel();

    // 2) voices
    const narr = o.voice || TTS.voiceFor(o.lang || 'en', 'm', 0); const vlg = narr.split('-')[0];
    const vmap = {}; let mi = 0, fi = 0; S.order.forEach(id => { const g = S.cast[id].gender; vmap[id] = TTS.voiceFor(vlg, g, g === 'f' ? fi++ : mi++ + 1); });
    if (o.teller === 'main') vmap[S.order[0]] = narr;
    const audio = []; let engine = 'edge';
    for (let i = 0; i < S.shots.length; i++) {
      stage('Voice', 10 + 40 * i / S.shots.length, `Recording voice ${i + 1} of ${S.shots.length}`);
      const sh = S.shots[i]; const vo = (sh.speaker && o.charVoices && vmap[sh.speaker]) ? vmap[sh.speaker] : narr;
      const f = path.join(work, `v${i}.mp3`); const lineSp = sh.speaker && o.charVoices && vo !== narr ? +o.speed + 0 : +o.speed;
      const sOpt = { voice: vo, speed: lineSp, pitch: 0, file: f, log };
      const r = keep ? await RES.speak(TTS, work, i, sh.text, sOpt) : await TTS.speak(sh.text, sOpt);
      engine = r.engine; const info = await R.probe(r.file); const d = info.duration; if (!(d > 0.2)) throw new Error('A voice line came out empty.');
      audio.push({ file: r.file, dur: d, bounds: r.words, engine: r.engine }); checkCancel();
    }
    // one narrator all the way through: if only some lines fell back to the Windows voice, try the online voice again; if it still fails, record every line with the Windows voice
    { const isS = r => r && r.engine === 'sapi', again = async (i, offline) => { const sh = S.shots[i], vo = (sh.speaker && o.charVoices && vmap[sh.speaker]) ? vmap[sh.speaker] : narr, f = path.join(work, `v${i}.mp3`); try { fs.unlinkSync(path.join(work, `v${i}.json`)); } catch {} const r = await TTS.speak(sh.text, { voice: vo, speed: +o.speed, pitch: 0, file: f, log: offline ? undefined : () => {}, offline }); const info = await R.probe(r.file); audio[i] = { file: r.file, dur: info.duration, bounds: r.words, engine: r.engine }; };
      const bad = () => audio.map((a, i) => isS(a) ? i : -1).filter(i => i >= 0);
      let tries = 0; while (bad().length && bad().length < audio.length && tries < 3) { tries++; await sleep(4000 * tries); for (const i of bad()) { stage('Voice', 50, `Retrying the online voice for line ${i + 1}`); try { await again(i, false); } catch {} checkCancel(); } }
      if (bad().length && bad().length < audio.length) { log('Voice', 'The online voice kept failing for some lines, so the whole story uses the same Windows voice.', 'warn'); for (let i = 0; i < audio.length; i++) { if (!isS(audio[i])) { stage('Voice', 50, `Re-recording line ${i + 1} (same voice)`); await again(i, true); checkCancel(); } } }
      engine = audio.some(isS) ? 'sapi' : engine; }
    if (engine === 'sapi') log('Voice', 'Using the offline Windows voice (no internet voices). Word-by-word caption timing is estimated.', 'warn');

    // 3) timeline
    stage('Planning', 52, 'Building the timeline');
    let t = 0.25; const words = [];
    S.shots.forEach((sh, i) => {
      const a = audio[i]; sh.t0 = t; sh.a0 = t + 0.05; sh.a1 = sh.a0 + a.dur; sh.t1 = Math.max(t + 1.3, sh.a1 + (i === S.shots.length - 1 ? 0.5 : 0.28)); t = sh.t1;
      words.push(...shotWords(sh, a.bounds, a.dur, sh.a0));
      const sw = words.filter(w => w.t0 >= sh.a0 - 0.01 && w.t0 <= sh.a1 + 0.01);
      (sh.fx || []).forEach((f, k) => { const m = sw.find(w => f.on && nrm(w.w) && (nrm(f.on).includes(nrm(w.w)) || nrm(w.w).includes(nrm(f.on).split(' ')[0] || '~~'))); f.at = Math.max(0.15, (m ? m.t0 : sh.a0 + (sh.a1 - sh.a0) * (0.35 + 0.15 * k)) - sh.t0 - (f.type === 'beam' ? 0.45 : 0.05)); if (f.type === 'beam' || f.type === 'blast') f.dur = Math.min(f.type === 'beam' ? 1.9 : 2.0, Math.max(1.2, sh.t1 - sh.t0 - f.at)); });
    });
    const speechEnd = t; const endOn = !!o.end; const endDur = endOn ? 2.0 : 0; const total = +(speechEnd + endDur).toFixed(2);
    const W = o.size === 1080 ? 1080 : 720, H = W === 1080 ? 1920 : 1280, fps = (o.fps === 24 || o.engine === 'blender' || o.engine === 'stick3d') ? 24 : 30;

    // 4) voice track
    const ins = [], parts = []; audio.forEach(a => ins.push('-i', a.file));
    const voicePath = path.join(work, 'voice.wav');
audio.forEach((a, i) => { const d = (S.shots[i].t1 - S.shots[i].t0).toFixed(3); parts.push(`[${i}:a]aresample=44100,aformat=channel_layouts=stereo,adelay=50|50,apad=whole_dur=${d},atrim=0:${d}[a${i}]`); });
    await run(ffmpeg(), ['-y', ...ins, '-filter_complex', `${parts.join(';')};${audio.map((_, i) => `[a${i}]`).join('')}concat=n=${audio.length}:v=0:a=1[o]`, '-map', '[o]', '-c:a', 'pcm_s16le', voicePath]);
    // the first shot starts at 0.25 s: put silence in front so voice and video line up
    const voiceFull = path.join(work, 'voice_full.wav');
    await run(ffmpeg(), ['-y', '-i', voicePath, '-af', `adelay=250|250,apad=whole_dur=${total}`, '-t', String(total), voiceFull]);

    // 5) sound effects
    const sfx = [];
    if (o.sfx !== 'none') {
      let lib = null; try { lib = require('./sfxlib.cjs'); } catch {}
      const ev = []; let prev = null;
      S.shots.forEach((sh, i) => {
        if (sh.sfx) ev.push({ t: sh.t0 + 0.05, role: sh.sfx }); else if (sh.shake) ev.push({ t: sh.t0 + 0.05, role: 'hit' });
        if (o.sfx === 'lots') { if (prev && prev !== sh.set) ev.push({ t: sh.t0, role: 'whoosh' }); if (sh.cam === 'close' && !sh.sfx) ev.push({ t: sh.t0, role: 'pop' }); }
        prev = sh.set;
      });
      if (endOn) ev.push({ t: speechEnd, role: 'reward' });
      ev.sort((a, b) => a.t - b.t); let last = -9; const cnt = {};
      for (const e of ev) { if (e.t - last < 0.5) continue; last = e.t; try { const l = lib ? lib.byRole(e.role) : []; if (!l.length) continue; const p = l[(cnt[e.role] = (cnt[e.role] || 0) + 1) % l.length]; if (p.path && fs.existsSync(p.path)) sfx.push({ t: e.t, file: p.path, gain: p.gainDb || 0 }); } catch {} }
    }

    // 6) look + scene plan
    const T = o.time !== 'auto' ? o.time : S.time;
    const fp = (() => { try { const b = FONTS.bundled().find(f => f.family === cp.font) || FONTS.bundled().find(f => f.family === 'Lilita One') || FONTS.bundled()[0]; return b && P.fontsDir() ? path.join(P.fontsDir(), b.file) : null; } catch { return null; } })();
    const fontUrl = fp && fs.existsSync(fp) ? require('url').pathToFileURL(fp).toString() : null;
    const crowdLooks = PRESETS.filter(p => !S.order.some(id => JSON.stringify(S.cast[id].look) === JSON.stringify(cleanLook(null, p)))).slice(0, 8).map(p => cleanLook(Object.assign({}, p.look, { skin: SKINS[(p.id.length) % SKINS.length] })));
    const plan = {
      W, H, fps, dur: total, handle: o.handle ? '@' + String(o.handle).replace(/^@/, '') : '', cast: Object.fromEntries(S.order.map(id => [id, { look: S.cast[id].look }])), crowd: Math.max(0, Math.min(6, +o.crowd || 0)), crowdLooks,
      shots: S.shots.map(s => ({ t0: s.t0, t1: s.t1, a0: s.a0, a1: s.a1, set: s.set, cam: s.cam, move: s.move, orbitDir: s.orbitDir, dutch: s.dutch, prop: s.prop, deco: s.deco, chars: s.chars, speaker: s.speaker, emotion: s.emotion, act: s.act, shake: s.shake, fx: s.fx })), words,
      caps: { show: cp.show !== false, size: +cp.size || 100, normal: cp.normal, key: cp.key, shock: cp.shock, outline: +cp.outline, upper: cp.upper !== false, pop: cp.pop !== false, bottomPct: +cp.bottomPct, perChunk: +cp.perChunk || 2, fontUrl },
      look: { time: T, mood: o.mood }, camera: { zoom: +o.zoom, shake: +o.shake }, end: { show: endOn, t0: speechEnd, text: String(o.endText || 'THE END').slice(0, 40), sub: String(o.endSub || '').slice(0, 60) },
    };
    try { fs.writeFileSync(path.join(outDir, 'story.json'), JSON.stringify({ title: S.title, caption: S.caption, cast: S.cast, shots: S.shots.map(s => ({ text: s.text, set: s.set, cam: s.cam, speaker: s.speaker })) }, null, 1)); } catch {}

    // 7) draw + mux
    const out = path.join(outDir, 'story.mp4');
    const inputs = ['-i', voiceFull]; let ai = 2, mus = -1;
    const musFile = job.musicPath && fs.existsSync(job.musicPath) ? job.musicPath : (o.musicMood && o.musicMood !== 'none' ? MG.ensure(o.musicMood, path.join(P.userDataDir(), 'music')) : null);
    if (musFile) { inputs.push('-stream_loop', '-1', '-i', musFile); mus = ai++; }
    const s0 = ai; sfx.forEach(s => { inputs.push('-i', s.file); ai++; });
    let af = MIX.mixFilter({ total, voiceIdx: 1, musicIdx: mus !== -1 ? mus : null, musicVol: o.musicVol, sfx: sfx.map((x, k) => ({ idx: s0 + k, t: x.t, gain: x.gain })) });
    let outT = total;
    if (o.engine === 'blender' || o.engine === 'stick3d') {
      const ST = o.engine === 'stick3d';
      // Studio quality: Blender draws every picture, then the captions / handle / end card go on top and everything is mixed with the sound
      const BL = require('../blender/locate.cjs'), BRUN = require('../blender/run.cjs');
      stage(ST ? 'Rendering' : 'Blender', 53, ST ? 'Starting the 3D engine' : 'Looking for Blender');
      let det = ST ? { ok: true, path: '' } : (job.blenderPath ? BL.check(job.blenderPath) : null); if (!det || !det.ok) det = BL.detect();
      if (!ST && !det.ok) throw new Error(det.tooOld ? `Your Blender (${det.version}) is too old. Install Blender ${det.minVersion} or newer.` : 'Blender is not installed. Open Blocky Story > Render engine and press "Download Blender".');
      const q = ['draft', 'good', 'best'].includes(o.blenderQuality) ? o.blenderQuality : 'good';
      BRUN.sweep([P.workRoot(), path.join(P.workRoot(), '..')]);
      const need = Math.ceil((speechEnd + 0.35) * fps) * 0.35e6 + 400e6;
      const tmp = BRUN.pickTemp(P.workRoot(), need); BRUN.sweep([tmp.dir]);
      if (!tmp.ok) throw new Error(`Not enough free disk space for the Blender pictures. About ${Math.ceil(need / 1e9 * 10) / 10} GB is needed, the best drive has ${(Math.max(0, tmp.free) / 1e9).toFixed(1)} GB. Free some space and try again.`);
      const projDir = path.join(keep ? BRUN.existingRoot(job.resumeId, tmp.dir) : tmp.dir, keep ? 'creative_bl_' + String(job.resumeId).replace(/[^\w-]/g, '_') : 'blocky_bl_' + stamp + '_' + Math.random().toString(36).slice(2, 5), 'bl'); fs.mkdirSync(projDir, { recursive: true });
      blenderTmp = path.dirname(projDir);
      let fr = null;
      if (ST) { // 3D Stickman: stickmen inside real 3D places
        stage('Rendering', 55, 'Building the 3D world');
        fr = await require('./stick3d.cjs').renderStick({ S, o, gemini: job.gemini, total: speechEnd + 0.35, fps, projDir, quality: q, log: m => log('3D Stickman', m, 'info'), checkCancel,
          onProgress: (f, n, tot) => stage('Rendering', 56 + 34 * f, `Drawing the 3D animation (${n} of ${tot} pictures)`) });
      }
      if (!ST) try { // Town Story engine: Roblox-style avatars, sets and animation
        const TW = require('../blender/town.cjs'), TP = require('./townplan.cjs');
        if (!TW.assetsOk()) stage('Rendering', 54, 'Downloading the animation characters (one time)');
        await TW.ensureAssets({ log: m => log('Animation', m, 'info'), onProgress: (f, g, t) => stage('Rendering', 54 + 1.5 * f, `Downloading the animation characters ${Math.round(f * 100)}%` + (t ? ` (${Math.round(g / 1e6)} of ${Math.round(t / 1e6)} MB)` : '')) });
        checkCancel();
        const clip = path.join(projDir, 'town'); fs.mkdirSync(clip, { recursive: true });
        const pp = path.join(clip, 'plan.json');
        // the staged plan is remembered per story, so a quick preview and the full video (or a re-run) use the SAME staging
        const ck = (() => { try { const dd = path.join(P.userDataDir(), 'town-plans'); fs.mkdirSync(dd, { recursive: true }); return path.join(dd, require('crypto').createHash('sha1').update(JSON.stringify([S.shots.map(s => [s.text, s.set, s.speaker]), S.order, S.order.map(id => S.cast[id].look), o.time, o.place])).digest('hex').slice(0, 20) + '.json'); } catch { return null; } })();
        if (!fs.existsSync(pp) && ck && fs.existsSync(ck)) { try { const cp0 = JSON.parse(fs.readFileSync(ck, 'utf8')); if (cp0 && Array.isArray(cp0.beats) && cp0.beats.length === S.shots.length) fs.writeFileSync(pp, JSON.stringify(cp0)); } catch {} }
        if (!fs.existsSync(pp)) {
          stage('Rendering', 55, 'The director is staging every scene');
          const tp = await TP.planTown({ gemini: job.gemini, S, o, avatars: TW.cast(), log: m => log('Animation', m, 'warn') });
          fs.writeFileSync(pp, JSON.stringify(tp));
          if (ck) try { fs.writeFileSync(ck, JSON.stringify(tp)); const old = fs.readdirSync(path.dirname(ck)).map(n => [n, fs.statSync(path.join(path.dirname(ck), n)).mtimeMs]).sort((a, b) => b[1] - a[1]).slice(30); old.forEach(([n]) => { try { fs.unlinkSync(path.join(path.dirname(ck), n)); } catch {} }); } catch {}
        }
        fs.writeFileSync(path.join(clip, 'timings.json'), JSON.stringify(TP.timings(S, words, +(speechEnd + 0.35).toFixed(3))));
        stage('Rendering', 56, 'Building the animation');
        const REV = require('./townreview.cjs');
        fr = await TW.renderTown({ exe: det.path, clip, quality: q, total: speechEnd + 0.35, fps, maxSec: o.previewFirst ? 5 : 0, log: m => log('Animation', m, 'info'),
          review: (o.aiCheck !== false && job.gemini) ? (ctx => { stage('Rendering', 56, 'The AI is checking a picture of every scene'); return REV.review(ctx, { clip, S, gemini: job.gemini, ffmpegBin: ffmpeg(), run, fps, log: m => log('Animation', m, 'info') }); }) : null,
          onProgress: (f, n, tot) => { checkCancel(); stage('Rendering', 56 + 34 * f, `Drawing the animation (${n} of ${tot} pictures)`); } });
      } catch (e) {
        if (String(e && e.message) === 'CANCELLED' || /cancel/i.test(String(e && e.message))) throw e;
        log('Animation', `The animation engine could not run (${String(e.message || e).slice(0, 300)}). Using the basic Blender scenes instead.`, 'warn');
        fr = null;
      }
      if (!fr && !ST) {
      const bplan = { fps, total, speechEnd, cast: Object.fromEntries(S.order.map(id => [id, { gender: S.cast[id].gender, look: S.cast[id].look }])), shots: plan.shots.map((s, i) => Object.assign({}, s, { text: S.shots[i].text })), words: plan.words, crowd: plan.crowd, crowdLooks: plan.crowdLooks, look: plan.look };
      fs.writeFileSync(path.join(projDir, 'plan.json'), JSON.stringify(bplan));
      stage('Rendering', 55, 'Blender is building the scene');
      fr = await BRUN.renderStory({ exe: det.path, projDir, quality: q, total: speechEnd + 0.35, fps, log: m => log('Blender', m, 'info'),
        onProgress: (f, n, tot) => { checkCancel(); stage('Rendering', 56 + 34 * f, `Blender is drawing the pictures (${n} of ${tot})`); } });
      }
      checkCancel();
      if (fr.foley) { // footsteps, falls and cloth from the animation engine: one extra track, ducked under the voice
        const fi = ai++; inputs.push('-i', fr.foley);
        af = MIX.mixFilter({ total, voiceIdx: 1, musicIdx: mus !== -1 ? mus : null, musicVol: o.musicVol, sfx: sfx.map((x, k) => ({ idx: s0 + k, t: x.t, gain: x.gain })).concat([{ idx: fi, t: 0, gain: 3 }]) });
      }
      stage('Rendering', 91, 'Adding captions and sound');
      if (fr.coverSec) outT = Math.min(total, fr.coverSec);          // quick preview: only the first seconds
      const base = require('url').pathToFileURL(fr.dir + path.sep).toString();
      const plan2 = Object.assign({}, plan, { page: 'blenderfinish.html', frames: { base, pad: fr.pad || 4, count: fr.count, ext: fr.ext }, flashes: fr.flashes || [] }, fr.coverSec ? { dur: outT, end: Object.assign({}, plan.end, { show: false }) } : {});
      await BR.renderToFfmpeg({
        plan: plan2, ffmpegBin: ffmpeg(), inputsExtra: inputs,
        outArgs: (sz) => ['-filter_complex', `[0:v]scale=${W}:${H}:flags=lanczos${fr.foley !== undefined && fr.fps ? ',eq=contrast=1.06:saturation=1.12:gamma=0.96,unsharp=5:5:0.5:5:5:0' : ''},format=yuv420p[v];${af}`, '-map', '[v]', '-map', '[aout]', '-t', String(outT), '-c:v', 'libx264', '-preset', 'veryfast', '-crf', '18', '-r', String(fps), '-c:a', 'aac', '-b:a', '192k', '-movflags', '+faststart', out],
        onFrame: (i, n) => { stage('Rendering', 91 + 8 * i / n, `Putting it together (${Math.round(100 * i / n)}%)`); },
      });
    } else {
    if (o.storyboard !== false && !job.noBoard) {
      stage('Storyboard', 53, 'Drawing the storyboard');
      await BOARD.review({ plan, times: S.shots.map(s => (s.t0 + Math.min(s.t1, s.a1 + 0.1)) / 2 * 0.6 + s.t0 * 0.4), labels: S.shots.map((s, i) => `${i + 1}. ${s.text}`), outDir: work, keepDir: outDir, emit, ffmpegBin: ffmpeg(), run });
    }
    stage('Rendering', 55, 'Drawing the animation');
    await BR.renderToFfmpeg({
      plan, ffmpegBin: ffmpeg(), inputsExtra: inputs,
      outArgs: (sz) => ['-filter_complex', `[0:v]scale=${W}:${H}:flags=lanczos,format=yuv420p[v];${af}`, '-map', '[v]', '-map', '[aout]', '-t', String(total), '-c:v', 'libx264', '-preset', 'veryfast', '-crf', '19', '-r', String(fps), '-c:a', 'aac', '-b:a', '160k', '-movflags', '+faststart', out],
      onFrame: (i, n) => { stage('Rendering', 55 + 40 * i / n, `Drawing the animation (${Math.round(100 * i / n)}%)`); },
    });
    }
    checkCancel();
    const thumb = path.join(outDir, 'thumbnail.jpg');
    try { await run(ffmpeg(), ['-y', '-ss', String(Math.max(0, Math.min(outT * 0.3, outT - 1))), '-i', out, '-frames:v', '1', '-q:v', '2', thumb]); } catch {}
    fs.writeFileSync(path.join(outDir, 'caption.txt'), `${S.title}\n\n${S.caption}\n`);
    log('Blocky Story', `Video ready (${((Date.now() - t00) / 1000).toFixed(0)} s)`, 'success');
    const result = { outDir, video: out, thumb: fs.existsSync(thumb) ? thumb : null, duration: outT, title: S.title, caption: S.caption, shots: S.shots.length, preview: outT < total - 0.5 };
    finished = true; stage('Done', 100, 'Finished'); emit({ type: 'done', result });
    return result;
  } finally { if (!keep || finished) { try { fs.rmSync(work, { recursive: true, force: true }); } catch {} try { if (blenderTmp) fs.rmSync(blenderTmp, { recursive: true, force: true }); } catch {} } }
}
module.exports = { runBlocky, PRESETS, SETS, SET_LABEL, sanitize, shotWords };
