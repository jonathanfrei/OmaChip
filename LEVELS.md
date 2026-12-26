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

Append a solution to `tests/solutions.txt` in the same order. The example
above takes `RRRR`. Each `U`, `R`, `D`, `L` issues one move followed by
a 125 ms tick. A dot waits one tick. Both platforms replay the same routes.
A solution must also survive the countdown.
Run `bin/test` and `bin/web` before publishing with `bin/release`.

Level 11 starts at 75 seconds; the second circuit uses 75–120 seconds by
difficulty band. Change `seconds` in `engine/game.blood` to tune that.
Tracks are defined in `src/score.cpp`; every current level has its own tune. Add a tune to `src/score.cpp` for a unique soundtrack.

For a new mechanic, edit the Blood rules in `engine/game.blood` and draw
its tile in `src/Pixels.js`. Both builds use those sources. Update the tile
validator in `web/engine.mjs` for new symbols. The state buffer is 270 bytes: 255 terrain cells followed
by registers. Changes to that layout need matching reads in `src/backend.cpp` and
`web/app.js`, and the allocator sizes in `web/engine.mjs`.
Keep audio event numbers aligned with `Audio::Cue` in `src/audio.h`. The
web build exports the desktop synthesizer's samples and music automatically.
