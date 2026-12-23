# OmaChip

![Cold Boot in the Starship theme](preview.png)

Guide a repair bot through ten timed circuits. Collect every chip and reach
the arrow door. The clock starts on the first movement command. Switching
windows pauses play. Clearing a circuit permanently unlocks the next one;
closing the game discards the current attempt.

| Key | Action |
| --- | --- |
| Arrows / WASD | Move or choose an unlocked circuit |
| Space / Enter | Pause, resume, confirm, retry or advance |
| R | Restart this circuit |
| L | Level selection |
| ? / F1 | Help |
| Esc | Back or pause |
| Q | Quit |

Round and square keys are single-use. Push crates into water to build a
crossing, or onto a cross to power a gate. Boots let you walk on water.
Ice preserves direction and belts force it. Patrols reverse at obstacles.

## Build on Omarchy

Requires Blood 0.0.19, LLD, CMake 3.21+, a C++17 compiler, Qt 6 base,
declarative, SVG and Wayland. From the repository root:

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

Maps use nine rows of thirteen cells surrounded by walls. The test suite
replays a solution for every circuit through the native bridge. In those
routes, U/R/D/L are movement commands and a dot waits one tick.
