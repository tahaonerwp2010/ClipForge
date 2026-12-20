## What's new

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
