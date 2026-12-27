## What's new
- Descriptions now come with 11 hashtags and 11 discovery keywords per clip (broad reach, exact topic, related interests, format) so a clip can reach several kinds of viewers; both are saved in the clip sheet.

- Moment finder, from an audit of Shorts that got no views: the AI now follows strict rules (clean single-speaker stretch or the host's setup question, start on a complete punchy sentence, end on the punchline, reject moments that need earlier context or end without a payoff, strong first sentence). Pauses are marked in the transcript as possible speaker changes. Moments that need background are pushed down, strong hooks up, and sensitive topics (health, vaccines, elections) are limited to a third of a batch.
- Starting hook: the AI now picks the one most gripping COMPLETE sentence of each clip for the teaser (checked to be a whole sentence from one stretch of speech, never the first line, never a fragment). The old rule-based pick is only the fallback.

- Studio quality (Blender): the AI now looks at a small picture of every scene before the video is drawn (face turned away, something in the way, empty picture, bodies inside each other) and the scene is staged again with another angle or more space. Needs an AI model that can see pictures; otherwise it is skipped. Can be turned off.
- Studio quality (Blender): "Quick preview" draws only the first 5 seconds at draft quality. The staging is remembered per story, so the full video that follows uses the same staging.
- New free offline narrator voices: Kokoro (13 voices, runs on the computer; the model of about 90 MB downloads once on first use). Run "npm install" once after updating.

- Town (Blender Roblox) engine, learned from a viral Roblox-short workflow: every scene's camera is now checked before drawing (face turned away, someone in the way, camera inside a body, head out of frame) and re-staged automatically when a problem is found.
- Town engine: cuts are faster (about every 1.1–1.5 s instead of 2 s), like the reference shorts.
- Town engine: new "freeze" action (time-stop / "pause" gag): on the exact word the picture flashes with a ding and that character stops dead mid-move while the others keep moving. Flashes from the engine now also reach the final video.

- Starting hook: the teaser is now one short, complete, meaningful sentence (3–6 s) that matches the clip's topic, never a ramble or a filler fragment; if nothing suitable exists, no teaser is added.
- Starting hook: after the transition the clip now gets a short beat (about half a second) before the speaker starts, so it feels like "hook shown, now the clip begins".
- Starting hook: the riser sound now ends exactly at the transition (the file had 0.9 s of silence at the end, so it seemed to play too early), the teaser has only the speaker's voice (background music starts with the main clip), and the long "behind the person" caption word no longer runs off the screen.

- 3D Stickman full test pass (73 places, 75 actions, all effects/cameras/background events): fixed a memory leak (old scenes were never freed, a long story could end with "3D scene did not start"), walking/running with no destination now crosses the stage, big props (house, lighthouse...) stand to the side, crowds arrive in time, rainbow is visible.
- 3D Stickman learned the reference channel's grammar: camera tilt from the sky, punch-in on key moments, dutch roll on drama, new effects (impact, speed, notes, zzz, sweat), and the AI Director/Art director now follow the same rules (literal illustration, reaction before the word, hold still when nothing happens).

- Moment finder: it now searches the whole video (even short ones), remembers which moments it already picked from the same video, avoids them next time and spreads the clips over different parts, so every run gives different moments. 3D Stickman: if no ready-made action fits a line, the AI (any provider you added) now invents the movement itself.
- Blocky Story: one narrator voice all the way (if the online voice fails on some lines it is retried, and if it still fails the whole story uses the same voice). 3D Stickman: a UFO now flies in the sky instead of lying on the ground, new light beam effect, characters can be blown back and fall (fall_back), and chests/props are placed beside the hero instead of in front of his face.

- Blocky Story (3D Stickman): the Director now also writes the background for each line — a fire starts, an explosion, a crowd gathers/runs/cheers, lightning, a UFO or house flying past, a meteor, a rainbow — only while that shot is on.
- **3D Stickman: a living background.** People walk past, cars and trains cross the scene, planes and birds fly, animals wander, leaves/petals/snow fall, ghosts and bats float in haunted places, balloons rise at fairs, clouds drift, the ferris wheel turns, ships and boats rock, lights pulse. Each place gets its own mix. The AI can also give new places their own life.
- **3D Stickman now acts out every line.** A new Director AI plans, for each shot and each character, timed actions (walk or run to a place, wave, salute, open a chest, shiver, dance, look around...), feelings, camera and effects (confetti, sparkles, "!" bubbles, hearts, dust, smoke, splash). It can also add things the line needs (a chest, a cup, a map). The camera follows the people. Landmarks like the lighthouse and ferris wheel now always sit inside the frame. 25 new actions.
- **Fix: 3D Stickman video was black with only captions.** The final step looked for the pictures with the wrong file number length. Fixed; a project that already drew its pictures can be continued without drawing them again.
- **Fix: 3D Stickman "did not start" on installed builds** (a 3D library file was missing from the installer).
- **Starting hook:** the teaser length is now automatic (it follows the powerful sentence), the slider is gone, and it uses a new built-in metallic riser sound that ends right at the transition.
- **Fix: "The 3D scene did not start"** on slower PCs. Places are now loaded one at a time and freed when the story moves on (before, all of them were loaded at once). If it still fails, the message now says why (graphics, missing file, or crash).
- **Logs button** on the Blocky Story / Motion Explainer progress page (top right), with a Copy button.
- **3D Stickman: the AI designs the world from your script.** It now reads every line, picks the best of 70+ places, and when the story needs something new (a lighthouse, a school bus, a spaceship...) it designs a new place and even writes the 3D object code. Each new design is test-drawn first; broken ones are sent back to the AI to fix (2 tries), then replaced by a ready-made place. 36 ready-made 3D objects added (lighthouse, ship, rocket, castle, pyramid, igloo, ferris wheel and more).

- **New render engine: 3D Stickman world** (Blocky Story > Render engine). Cartoon stickmen with thick outlines act inside real, detailed 3D places (60+ places: farm, camp, lake, forests, snow village, desert, canyon, haunted woods, graveyard, railway, old west, market, festival, pirate beach, city and more, day or night, sun, rain, fog or snow) with a flying camera. People walk in, talk with hand gestures, react with faces and move to the story. Based on the stickman-3d-world kit (three.js, MIT code). Nothing extra to install; it works best with a graphics card.

- **ClipForge is now completely free:** the Pro system is switched off. No Pro tags, no Buy Pro button, no trial timer, and every feature (dynamic captions, split screen, 1440p / 4K, Auto Hook, effects, AI reframing) works for everyone.

- **Auto hook size is now safe:** with the size on Auto, each clip's hook is made as big as fits (max 124) and always keeps a gap to the screen sides, so YouTube's upload zoom no longer cuts it off. A size you choose yourself works as before.
- **New "Starting hook":** the strongest sentence of each clip plays first as a teaser, then a riser sound, an impact and a transition lead into the clip from its start. Choose teaser length, transition and sound. It is also in the clip editor.

- **Many more places and things (fast mode):** 74 new sets (bathroom, cafe, airplane, jungle, moon, candy land, pool, dungeon, airport, zoo and more, 106 in total) and 73 new story props (skull, chest, rocket, robot, dragon, guitar, piano, tank, ufo and more). The AI picks from all of them.
- **Studio quality (Blender):** 26 more places (city street, supermarket, jail, stadium, volcano, underwater, spaceship, village, swamp, library, hospital and more) and a ready-made library of 85 things (car, bus, tank, rocket, dragon, robot, ghost, shark, castle, house...). The AI just names a thing, or still draws a new one if it is not in the library.
- Every shot now also maps all 106 places to the closest Studio quality place.

- **Projects: Progress and Result are separate pages now (Blocky Story / Motion Explainer).** Progress always opens the steps page (100% and "View result" when done). Result opens a clean page with the video, title, description, Download and Open folder buttons.
- **Blocky Story Studio quality can build what is missing:** the AI director can now draw new things from simple solids (a dragon, tank, rocket, chest...), act out custom moves, and stage real fights (punch, kick, slap, sword, slam, beam, tackle) with hit reactions, knock-back and camera cuts. Switch "Let the AI build anything missing" on or off in the Studio. If the AI or a key fails, the next key / provider is tried, then the ready-made library is used.
- **Motion Explainer:** new "custom" scene where the AI composes its own animated layout from shapes, text and icons when none of the 130+ ready-made scenes fits.
- **Blocky Story "Studio quality" now uses the Town Story animation engine:** real Roblox-style characters in real clothes (33 to choose from), detailed places (school street, hallway, cafeteria, park, bedroom, playground, doctor office, Christmas village...), springy body animation with falls, runs, jumps, hugs, pointing, sitting, and automatic movie-style camera cuts (a cut every ~2 s, low kick shots on falls, punch-ins on reactions). An AI "director" stages every line so the picture shows what the voice says. The characters and models (about 110 MB) download once on first use; if that is not possible the old Blender scenes are used. Videos in this mode are 24 fps. Also: 9 new places (forest, beach, rooftop, castle, shop, space, cave, desert, graveyard), the camera now always shows the face (never the back of the head) and avoids anyone standing in front of the lens, footsteps / falls / cloth sounds, and a vivid colour grade.
- **Blender scenes with real movement and a lived-in rooftop:** in fights the attacker now runs in and strikes, the one who is hit is thrown back, the beam goes across the picture; the rooftop has a tiled roof, AC units, pipes, a stairwell hut, crates, an antenna and a skyline with lit windows. Wide shots sit lower so more of the place is seen.
- **Blocky Story (Blender) looks and acts much better:** fights now show the attacker and the opponent facing each other, side-on and fully in frame; close-ups are less extreme and never two in a row; wide shots are closer; night scenes are brighter; many actions that used to fall back to standing still (sword, spin, dash, panic, celebrate...) now really animate. The story writer is told to put every opponent in the shot with its own action.
- **Blocky Story / Motion Explainer progress page** now looks like the normal pipeline page: big percent and estimated time on top, every step with its own bar, percent and time, Pause / Continue buttons.
- **Pause and Delete work at once** for these projects (the engine stops in the background; a project that starts right after waits until it is really stopped).
- **Blur background fixed.** The blurred backdrop of Fit and Custom is now made small, blurred and enlarged smoothly, so it looks the same for every kind of video (screen recordings, phone clips, 10-bit) and no odd colours or missing blur can appear. It is also faster.
- **Fonts shown in their own style** in the Blocky Story caption font list.
- **New icons** for Blocky Story and Motion Explainer on the Home page and in their studios.
- **Blocky Story and Motion Explainer are real projects now.** Making a video creates a project in your Projects list with a progress page: steps, percent, time passed and time left. One project runs at a time; the others wait ("Queued") and start by themselves.
- **Continue after a shutdown.** If the app or computer is closed in the middle, the project shows "Paused". Press "Continue where it stopped": the script, the voice lines and the already drawn Blender pictures are reused instead of starting again. Deleting a project also removes its saved work.
- **Home page:** Blocky Story and Motion Explainer are cards like the other options, and they open their studio directly.
- **Same look everywhere:** both studios use the forest background and numbered step cards like the normal studio. Option cards have an icon and glow green when on (Branding, End screen, Voice-over, Blocky, Explainer).
- **Blender mode no longer fills your disk.** Pictures are saved as small JPEGs (about 10 times smaller), stored on the drive with the most free space (for example D: instead of a full C:), checked before the render starts, and deleted when it finishes. Leftovers of old crashed runs are cleaned up. A clear message appears if the disk is really full.

- **Match a reference look** (Video grade tab). Choose any video or picture whose colours you like; the app measures its colours (not a guess) and every clip is coloured towards it, with a strength slider. Free, runs on your computer.

- **New Voice-over option for clips** (Clip editor > Voice-over, and in the video settings). Switch it on, type or paste a text, pick a voice from the searchable list, and choose: *Play over the clip* (the clip keeps running, darker and muted, until the voice-over ends) or *Pause the clip* (the first picture is held, darker, then the clip plays). The voice-over has its own captions with the same style picker (no behind-the-person styles) and its own on/off switch.

- **Blocky Story: new "Studio quality (Blender)" render engine.** Real Roblox-style pictures drawn by Blender (free): soft shadows, detailed faces with mouth movement while talking, 35+ body animations (walk, run, jump, dance, fight, wave, sneak, fall, sit, swim, climb and more), hats, glasses, beards, capes, 20 new places (bedroom, kitchen, office, park, beach, castle, space, graveyard...), story props and effects (rain, fire, blasts, beams, lightning, hearts, confetti, emotes). The app checks if Blender is installed; if not, a button opens the official download page and "I installed it, check again" finds it. Slow (about 1 hour per 90 seconds on a normal laptop); the built-in fast engine is still there.
- **Blocky length option removed.** The video length now follows your script and the voice-over (paste a full script and every line gets its own shots).
- **ElevenLabs: add as many keys as you like** in Settings > Voices. If one runs out of credits the next key is used automatically, then a free voice. Each key can be tested and removed.
- **Voice lists with a play button.** Settings > Voices shows your ElevenLabs voices and all free voices from best to worst, each with a name and a play button that speaks a demo sentence. Search works in both lists.
- **Voice choice is now a searchable dropdown** (voice name + play button) in Blocky Story and Motion Explainer.

- Smarter clip picking: only the moments most likely to get views are kept, each rated honestly out of 10 (no more inflated 90+ scores). Video intros, greetings, sponsor reads and the teaser/preview montage at the start are skipped; the real full moment later in the video is used instead.


- Blocky pacing from a measured reference: default 7 words per shot (faster cuts), a whip-pan swing into new places, and a story shape for "In this town/world..." stories.


- Blocky story rules from the town-story-engine project: first shot is never a still wide opener, the camera angle changes on every cut, and every object a line names must be visible.


- Blocky now looks closer to top Roblox reels: depth-of-field blur at top/bottom, warm colour grade + stronger vignette, glossy 3D gold tube numbers (ages like 13/20/33) with ghost echo, and automatic story props behind the cast (party bunting, birthday table with cake and phone, R.I.P tombstone, clock).


- **Roblox/Blocky story sense** – "I jumped and dodged his beam" now shows the narrator jumping over the beam (beam from the other character, WHOOSH!, nobody knocked down). Dodge / avoid / block / duck / miss wording turns attacks into misses, and the AI is told to show exactly what each sentence says, in order, with no extra consequences.

- **End-screen preview now matches your clip** – the small preview uses the layout you picked in the editor (fit with blur, full crop & pan, or custom zoom/position, with the same blur, corner radius and shadow), so the video looks the way it will in the saved clip.

- **Motion Explainer: 100 new scene types (143 total)** – text props (marquee, typewriter, neon, stamp, receipt, gift, chest, clapperboard…), list scenes (orbit, ladder, mountain, domino, iceberg, gears, kanban, vending…), value charts (radar, pie, podium, skyline, treemap, candles…), single-number scenes (battery, tank, plant, rocket, speedometer, heartbeat, hourglass…) and A-vs-B scenes (balance, tug of war, boxing, bridge, doors, race…). The AI picks the one that matches each sentence.

- **Explainer video quality** – new Size choice: 720p, 1080p HD (now the default) or 4K. Sharper encode (lower CRF, capped bitrate so files stay sensible). 4K is slow and makes big files.

- **Explainer camera + transitions** – every scene now has a smooth eased camera move (push, pull, pan, drift, spiral, rise) with parallax background, plus a quick zoom-punch on every key word. Scenes no longer just cut: push, zoom-through, iris, diamond wipe, blinds, CRT-off, glitch, flash and vertical push transitions blend the outgoing and incoming scene.

- **Explainer: 4 new shot recipes** – flying-words tunnel, text-as-mask title, axis-rescale shock chart (a giant bar forces the scale to change) and a card stack that slams on each spoken idea. The AI is also told to follow director pacing (hook in 3 s, fewer words per screen, vary the pace).

- **Motion Explainer: 43 scene types** – flow, versus, timeline, hub, steps, phone chat, icon grid, gauge, countdown, pros/cons, ranking, progress bars, funnel, cycle/flywheel, venn, 2x2 matrix, spinning globe, calendar, notifications, social post, code editor, price drop, star rating, toggles, search, loader, alert, highlighted sentence, reactions, big-3 stats, quiz… The AI picks the scene that fits what each sentence describes.
- **Blocky effects: 34 types** – blast, beam, fire, lightning, rain, snow, magic, hearts, money, confetti, fireworks, tornado, earthquake, flood, bubbles, UFO, meteor, portal, wind leaves, spotlight, disco, sparks, shield, freeze, heal, speed lines, balloons, bats, fish, emote bubbles (?, !, idea, zzz, anger, sweat, tears, music) and comic words (BOOM!, POW!, ZAP!).
- **Blocky acts: 70+** – eat, drink, read, write, cry, kneel, propose, clap, bow, flex, karate, swim, climb, dig, phone, selfie, facepalm, sneak, peek, faint, spin, shiver, backflip, crawl, march, meditate, drive, guitar, sing, carry, panic, sword, pray, celebrate and more. Matching actions are picked from the script even if the AI forgets.
- **Blocky sets: 23 new places** – office, gym, restaurant, library, lab, bank, jail, hospital, stadium, farm, mountain, desert, snow, space, underwater, volcano, graveyard, carnival, pirate ship, cave.
- **Blocky props: 18 new** – pizza, trophy, bomb, sword, shield, book, laptop, crown, rocket, potion, treasure, flag, camera, coin, light bulb, diamond, car, TV.
- **3D hair and ghost/glass characters**, living backgrounds, cast that matches the story, end-screen preview with your own video, unified switches and independent Show/Hide for option sections (from the previous update).
