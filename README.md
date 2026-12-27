# OmaChip

![Cold Boot in the Starship theme](preview.png)

**[Play in Safari](https://omachip.jonathanfrei.com/)** · [Design levels](LEVELS.md) · [Roadmap](ROADMAP.md) · [Publish updates](#release)

Tap or hold the directional buttons, or swipe the board. Rotate the phone
for side-by-side controls. The first interaction enables audio. Tap
Pause → Settings to change sound effects and music independently. Safari's Share →
Add to Home Screen opens the game with standalone controls. An internet
connection is required to load the game and fetch new music. Safari uses
the Starship palette and stores unlocks and settings in local storage.
Desktop and browser saves are independent. Clearing site data resets the
browser save.

After a relaunch, tap a control to enable Safari audio. If iOS interrupts
playback, Pause → Settings → Restart audio rebuilds the audio session without
restarting the level or changing either sound preference.

Guide a repair bot through thirty timed levels. Collect every chip and reach
the arrow door. The clock starts on the first movement command. Switching
windows pauses play. Clearing a circuit permanently unlocks the next one;
closing the game discards the current attempt. Levels 1–10 are compact
13 × 9 rooms. Later levels grow to 17 × 15 and follow the bot with a
scrolling viewport. Gold ticks at the board edge mark the hidden direction.

| Key | Action |
| --- | --- |
| Arrows / WASD | Move or choose an unlocked circuit |
| Space / Enter | Pause, resume, confirm, retry or advance |
| R | Restart this circuit |
| L | Level selection |
| G | Challenges: Daily, Endless and sharing |
| F2 / comma | Audio settings (also clickable in the footer) |
| ? / F1 | Help |
| Esc | Back or pause |
| Q | Quit |

Round and square keys are single-use. Push crates into water to build a
crossing, or onto a cross to power a gate. Boots let you walk on water.
Ice preserves direction and belts force it. Round patrols reverse at obstacles;
diamond drones sweep vertically.

In the expanded circuits, a coolant cell clears one flame for good. Uncooled
flames overload the bot. Bolts swap striped walls with dotted openings, spiral
pads teleport you, and cracked tiles collapse after you leave them. The
inventory shows remaining coolant; a plate’s gate stays powered while a crate
sits on its cross.

Levels 21–30 add three tools. A ladder kit fills the next water tile you
step into, leaving a permanent crossing. Diamond pads connect to each other
independently of the spirals. Step on an hourglass to open the horizontal
bars for six seconds. The meter above the door and the inventory countdown
show how long you have. Re-enter the hourglass to restart it.

## Challenges

Press **G** on desktop or tap **Levels → Challenges** on the web. Campaign
unlocks are independent. Retry keeps your current room, even across midnight.

- **Daily** changes at 00:00 UTC. Everyone gets the same map, timer and music.
  Your best three clears for the day are stored locally, ranked by movement
  commands, then elapsed ticks. Par is the length of the verified route in
  one-move-or-wait steps.
- **Endless** lets you slide from Easy to Expert and choose **Generate new
  level**. Each request uses a fresh seed. Larger rooms have more chips and
  longer supply chains. The game verifies a winning route before play.
  **Next stage** keeps your difficulty and generates a new room. **Retry**
  keeps the same puzzle. You can return to the slider at any time.
- **Share** a room with **Copy seed**, or a winning run with **Copy replay**
  in Challenges. On desktop, copy a code and choose **Play code from clipboard**.
  On the web, paste it and tap **Play shared code**. Try `OC2-3-ABC` for
  an Endless puzzle or `OC1-1` for a room from the Daily set. Replays
  play automatically; retry to play the room yourself. Shared runs are practice.

Daily rotates through 256 bundled rooms. Endless builds puzzles locally on
demand. No challenge server or account is needed. The web
game still needs its initial assets and streams music on demand.

## Build on Omarchy

Requires Blood 0.0.19, LLD, CMake 3.21+, a C++17 compiler, Qt 6.11+ base,
declarative, multimedia, SVG and Wayland. From the repository root:

```sh
bin/test
cmake --install build --prefix "$HOME/.local"
omachip
```

The Blood engine in `engine/game.blood` compiles to a static library. It
owns collision rules, inventory, actors, the countdown and outcomes.
`src/backend.cpp` loads `src/levels.txt`, bridges the state to Qt and saves
the highest cleared circuit in the XDG data directory under `omachip/progress`.
`src/Main.qml` handles controls and the 125 ms tick. `src/Pixels.js` paints
16-pixel tiles from the active Omarchy palette. The UI is in English.

`src/audio.cpp` synthesizes the effects and mixes them with thirty original
16-bar loops in `src/score.cpp`. The soundtrack pauses when the game loses
focus. Settings pauses the clock and keeps the music audible for preview.
Use Up/Down to choose a row, Space to toggle and Esc to return. Both options
default to on and are saved separately from progress in `omachip/progress.ini`
under the XDG data directory.

Maps use rows of equal width surrounded by walls, from 13 × 9 up to 17 × 15.
The test suite replays a solution for every circuit through the native bridge
and WebAssembly. In those routes, U/R/D/L are movement commands and a dot
waits one tick. [LEVELS.md](LEVELS.md) covers the generator, solver and replay
format. [ROADMAP.md](ROADMAP.md) tracks the remaining playtesting work.

## Release

Run from the checkout on the Omarchy development machine. The web build
also requires `wasm-ld`, Node.js 22+, FFmpeg with libmp3lame, `rsvg-convert`,
and the desktop build dependencies. Publishing requires SSH and rsync to
`Oracle-Free-VPS`. No DNS changes are necessary for routine updates.

| Command | Result |
| --- | --- |
| `bin/test` | Build the native app and run Blood, native campaign and UI tests |
| `bin/web` | Build the static site and replay every solution in WebAssembly |
| `bin/release` | Test, publish and verify the website, then install the desktop build locally |
| `bin/release desktop` | Test and update only the local Omarchy launcher |
| `bin/release web` | Run tests and publish only the website |

The scripts build the working tree, including uncommitted changes. Review
changes before publishing. A new desktop build takes effect on relaunch.
Web assets live at `/r/<content-hash>/`; the root page is uncached.
Reload Safari to update. Open tabs can finish using their original assets.

For local preview, run `python -m http.server 18472 --bind 127.0.0.1 -d build/site`
after `bin/web`. With Playwright and its WebKit browser installed, run
`node tests/mobile.cjs` or `node tests/mobile.cjs https://omachip.jonathanfrei.com/`.
Set `CHROME` or `WEBKIT` to use an alternate browser executable.
`node tests/audio-relaunch.cjs` accepts the same optional URL and exercises
cold relaunch with saved progress, interrupted downloads and audio recovery.

### Hosting and rollback

The VPS uses Docker Compose in `/home/ubuntu/omachip`. Caddy serves `public`
read-only on loopback port 18473. A dedicated Cloudflare Tunnel publishes
only the game hostname. The proxied CNAME points to the tunnel UUID in
`deploy/tunnel.yml` followed by `.cfargotunnel.com`. The credential
`/home/ubuntu/omachip/tunnel.json` stays on the VPS, outside the public tree.
Infrastructure updates are separate from game releases: sync `deploy/`
into that directory and run `docker compose up -d --force-recreate` there.

Publication uploads to `public/r/<hash>` and switches `public/current`
atomically. A failed public check restores the old link. To manually roll
back on the VPS, use the previous hash printed by the release command:

```sh
cd /home/ubuntu/omachip/public
id=REPLACE_WITH_PREVIOUS_HASH
test -f "r/$id/index.html" && ln -s "r/$id" rollback && mv -Tf rollback current
```

Old releases are retained on disk. For a desktop rollback, build the
previous Git revision with `bin/release desktop`.
