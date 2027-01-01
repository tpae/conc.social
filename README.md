# conc.social

A browser conc-jump game in Three.js, with its own characters, weapons, sounds, art and HUD. It plays one map, which is built in: `snwconc_r`, by Pikapoke. Reach the exit portal as fast as you can, with everyone else who is there.

```bash
npm install
npm start
```

Then open http://localhost:8000.

## One shared world

Everyone who opens the page is in the same world straight away: no rooms, no lobby, no account. You see the other divers and their names. You cannot push, block, hurt or message each other: each browser runs only its own diver and draws the rest. When 150 people are in, the next ones open a second world.

Divers report where they are 15 times a second while someone could see them and twice a second otherwise. In a crowd of more than 60 the rate drops, so one world never takes more than about 900 messages a second.

### The finishers board

Everyone who reaches the end is kept on one board, with their best time. There are no accounts: a random key in the browser says it is the same player, so clearing site data starts a new row. The server follows each run by the positions it receives. A run counts when it starts at the start, passes every stage, has no impossible jumps and ends at the exit. The server's own clock decides if the browser's time is more than a second shorter. This stops simple cheating, not a program that plays a believable run. Stages are never skippable.

On Cloudflare the board is a Durable Object with a small database. On Node it is `data/board.db` (set `BOARD` to move it): back it up, and give Docker a volume for `/app/data`.

### On phones

Three kinds of help are on for touch screens, and can be turned off in the menu under Touch controls. The landing ring shows where a launch or flight will end, by running the game's own movement ahead. Launch help presses Jump just before a held conc bursts. Air steering presses A or D while you turn in the air. The last two only press buttons a player could press, so the physics, conc limits and stages are the same for everyone. A best time set with help is marked "assisted" on the finishers board. The browser reports this, so it is a courtesy and not proof.

### Put it on the internet

- **Cloudflare** (fits the free plan while small): `npm run deploy`, or connect the repository under Workers & Pages. `wrangler.jsonc` and `worker.mjs` are ready.
- **Any Node host with WebSockets**: use the `Dockerfile` (not built or tested yet).
- **Your own network**: `npm run host`. `npm start` alone only accepts connections from this computer.

Settings for Node: `PORT`, `HOST`, `BOARD`. On claude.ai the page uses the artifact's live room instead of a server.

## The map

`src/map.js` holds the original `snwconc_r.zip`, unchanged, author's notes included. After replacing the file in `maps/`, run `npm run bake`.

## Rules and where they come from

- Speeds, health, armour and grenade counts: `cl_dll/tf_defs.h` in Valve's Half-Life SDK (Scout and Medic)
- Jump, hop limit, crouch and water: `pm_shared.c` in the same SDK
- Conc launch, fuse, fall damage: Fortress Forever's source, whose authors measured TFC
- Bags: what the map's own entities say (4 of each, back after half a second)
- Not confirmed: throw speed and arc, how long you stay dizzy, and the Rigger's limit of 4 canisters

## Files

- `src/sea.js`: the shared world on the server, run by `serve.mjs` (Node) or `worker.mjs` (Cloudflare)
- `src/board.js`: the finishers board and how runs are checked
- `src/crowd.js`, `src/wire.js`: the other divers, smooth movement, connections, message format
- `src/progress.js`: the map of the climb, with everyone on it
- `src/touch.js`: the thumbstick, buttons and tilt for phones and tablets; `src/assist.js`: launch and steering help; `src/foresee.js`: where you will land; `src/arrange.js`: moving and resizing the buttons
- `src/ink.js`: the comic look: pen lines, flat light, light shafts under water, outlines and shouts. Its shadows, lit divers and mirrored water come from `src/pbr.js`. This is the look everyone plays in
- `src/pbr.js`: light, shadows and reflections for the comic look, and an unused realistic look (`conc.view.style('real')` when running locally): colour, relief, roughness and metal for every surface, made on the graphics chip, with reflections captured from the map and soft shadows from everyone who moves
- `src/coach.js`: the first-dive lesson
- `src/diver.js`, `src/dress.js`: the divers' shapes and animation, and what they can wear
- `src/bsp.js`: reads zip, BSP v30 and WAD3; collision, lightmaps, map entities
- `src/game.js`: movement, weapons, concs, stages (and an unused two-crew match mode with bots)
- `src/paint.js`: low-res stand-in textures; `src/water.js`: water surface, underwater fog, caustics and wobble
- `src/nav.js`: bot pathfinding, used only by that match mode
- `src/view.js`, `src/audio.js`: generated art and sound
- `art/`: icons, link preview picture (`og.jpg`) and app manifest. The link preview tags in `index.html` point at https://conc.social, so change them if the game lives elsewhere
- `npm test`: engine checks (some on a second map, `test/2fort_conc.zip`, which is not in the repository; the test says where to get it), and 60 divers on a real server
