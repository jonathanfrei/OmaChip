# Designing a circuit

Append a block to `src/levels.txt`, separated by one blank line. Start with
a short name and a one-line hint. Then draw rows of equal width, at least
13 × 9 and at most 17 × 15 (255 tiles).
Keep the outer wall solid. Boards wider or taller than 13 × 9 scroll with the
bot; the edge ticks show which sides have more map. Level order determines unlocks, so
append new levels to keep existing saves meaningful.

```text
First Light
Pick up the chip and walk through the door.
#############
#@.*.E......#
#...........#
#...........#
#...........#
#...........#
#...........#
#...........#
#############
```

| Mark | Meaning |
| --- | --- |
| `@` / `E` | One start and one exit |
| `#` / `.` | Wall and floor |
| `*` | Chip required to open the exit |
| `k` / `K` | Round key and matching lock |
| `b` / `B` | Square key and matching lock |
| `O` / `~` | Pushable crate and water. A crate fills one water tile. |
| `+` / `=` | Empty pressure plate and plate with crate |
| `\|` | Gate powered while any plate holds a crate |
| `u` | Boots for walking on water |
| `i` | Ice; continues the previous movement |
| `>` / `v` | Conveyor to the right or down |
| `!` / `^` | Optional horizontal patrol or vertical diamond drone |
| `c` / `X` | Coolant pickup and flame. One cell clears one flame permanently. |
| `s` / `A` / `a` | Toggle switch, striped wall and dotted opening |
| `p` | Spiral pad. Use exactly zero or two; they swap the player between them. |
| `%` | Cracked tile; becomes a wall after you leave it. |
| `j` | Portable bridge kit. Auto-spent on water without boots; leaves floor. |
| `q` | Diamond pads. Exactly zero or two, independent of `p`. |
| `f` / `F` | Hourglass and timed door. All bars open for 48 ticks on entry to `f`. Expiry blocks entry only. |

Append a solution to `tests/solutions.txt` in the same order. The example
above takes `RRRR`. Each `U`, `R`, `D`, `L` issues one move followed by
a 125 ms tick. A dot waits one tick. Both platforms replay the same routes.
A solution must also survive the countdown.
Run `bin/test` and `bin/web` before publishing with `bin/release`.

Level 11 starts at 75 seconds; the second circuit uses 75–120 seconds by
difficulty band. Levels 21–24 start at 90 seconds, 25–27 at 120 and 28–30
at 150. Change `seconds` in `engine/game.blood` to tune that.
Tracks are defined in `src/score.cpp`; every current level has its own tune. Add a tune to `src/score.cpp` for a unique soundtrack.

For a new mechanic, edit the Blood rules in `engine/game.blood` and draw
its tile in `src/Pixels.js`. Both builds use those sources. Update the tile
validators in `web/engine.mjs` and `src/backend.cpp` for new symbols. The
state buffer is 272 bytes: 255 terrain cells followed by registers. Offsets
270 and 271 hold kit count and fuse ticks. Changes need matching reads in `src/backend.cpp` and
`web/app.js`, and the allocator sizes in `web/engine.mjs`.
Keep audio event numbers aligned with `Audio::Cue` in `src/audio.h`. The
web build exports the desktop synthesizer's samples and music automatically.

## Generating and verifying challenges

### Endless: on-demand puzzles

`src/Endless.js` runs on both clients. A fresh nonzero 32-bit seed and a
difficulty from 1 to 5 determine the layout, pickups, music and timer. The
slider ranges from 13 × 9 with two chips to 17 × 15 with six. Each setting
adds one obstacle and one chip. Retry and imported codes reuse both inputs.

The generator grows a randomized spanning tree from a grid of junctions.
Two breadth-first walks find a longest path for the start and exit. Gates
split that path into sections. The matching supplies go in earlier sections,
preferably down side branches. A depth-first traversal visits required
branches before crossing each gate, so a cracked tile never needs to be
crossed twice. Before starting, the client runs the resulting route against
Blood at one command per tick, preserving the paused state if the check fails.

`OC2-<difficulty>-<base36 seed>[:<replay>]` identifies this algorithm. Codes
are portable between Qt and Safari. Keep its random choices stable when
adding a new generation version.

### Daily: offline generation

Run from the project root with Blood, `wasm-ld` and Node installed:

```sh
bin/generate 123 2          # print one candidate and its winning route
bin/generate 1 0 KB         # restrict the compact room to the two key types
node tools/solve.mjs 21 30 # solve campaign rooms using the WASM built above
bin/generate               # rebuild the complete version 1 deck and test routes
```

Use a positive 32-bit seed, band 0, 1 or 2, and optionally a subset of
the band's gate symbols in `tools/generate.mjs`. Quote shell metacharacters.
Use at least two different gates for compact rooms and three for larger
rooms. `!` allows either patrol axis. A failed search returns an error.

The generator carves four mazes and connects them with gates or matched
pads. It places supplies on the approach side, sometimes several rooms
earlier. A candidate must pass map and resource checks, then win under the
same Blood WebAssembly transitions as the browser. `tools/solve.mjs` uses
breadth-first search on compact maps and A* on larger maps. Its lower bound
uses relaxed distances via each remaining chip, taking the maximum to avoid
double-counting. Forced movement falls back to breadth-first search. The
search keeps patrol phase, inventory and terrain changes; a later arrival
at an equivalent state cannot improve the clock. The search budget rejects
expensive candidates. Selection rewards turns, choices and tool use near
the target length, with a timer margin and required gate checks.

Commit `src/challenges.json` and `tests/challenges.txt` together. Only the
maps and metadata ship. `bin/web` checks every room and route against a
fresh generation; `bin/test` replays the same routes natively. Seeds 1–32,
33–96 and 97–256 correspond to the three bands. Freeze version 1 once
published: keep old maps and track IDs available when adding a new version.

`src/Challenges.js` also supports `OC1-<seed>[:<replay>]` for the original
deck. Both formats use the same replay encoding.
Unlike test routes, uppercase letters here are raw input events, lowercase
letters include one following tick, and a dot or decimal count encodes idle
ticks. This preserves multiple inputs between ticks and pauses without
including any map data or executable code.
