# Designing a circuit

Append a block to `src/levels.txt`, separated by one blank line. Start with
a short name and a one-line hint. Then draw nine rows of thirteen ASCII
characters. Keep the outer wall solid. Level order determines unlocks, so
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
| `!` | Optional single horizontal patrol, initially heading right |

Append a solution to `tests/solutions.txt` in the same order. The example
above takes `RRRR`. Each `U`, `R`, `D`, `L` issues one move followed by
a 125 ms tick. A dot waits one tick. Both platforms replay the same routes.
Run `bin/test` and `bin/web` before publishing with `bin/release`.

New levels default to 60 seconds after the first ten. Change `seconds` in
`engine/game.blood` to tune that. Tracks cycle when there are more levels
than compositions. Add a tune to `src/score.cpp` for a unique soundtrack.

For a new mechanic, edit the Blood rules in `engine/game.blood` and draw
its tile in `src/Pixels.js`. Both builds use those sources. Update the tile
validator in `web/engine.mjs` for new symbols. Changes to the 128-byte state
layout also need matching reads in `src/backend.cpp` and `web/app.js`.
Keep audio event numbers aligned with `Audio::Cue` in `src/audio.h`. The
web build exports the desktop synthesizer's samples and music automatically.
