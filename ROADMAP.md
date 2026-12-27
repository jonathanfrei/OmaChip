# OmaChip roadmap

## Second circuit — delivered in 0.2

- **Levels 11–20:** Heat Sink, Flip Side, Thin Trace, Twin Ports, Cross Traffic,
  Live Cargo, Cold Storage, One Way Out, Vault Shift and Final Relay. Four
  compact advanced rooms (11–14) ease players into combining the new rules;
  the larger scrolling rooms (15–20) demand routing, resource order and timing.
- **Heat and coolant:** flames block the route until a pickup clears them.
  Coolant is consumed, so it doubles as a routing puzzle.
- **Toggle panels and spirals:** switches reshape the map; paired pads create
  a small hub-and-spoke routing puzzle.
- **Cracked tiles:** players must leave themselves a dry route back.
- **Vertical sentries:** a second patrol axis makes timing lanes dangerous.
- **Larger rooms:** 17 × 15 maps scroll within a 13 × 9 viewport with edge
  indicators. The same Blood rules drive the Qt desktop app and Safari build.
- **Sound:** separate overheat, coolant, toggle and collapse cues; ten more
  original loops. Progress keeps the highest cleared level, so existing saves
  open up level 11 immediately after 10 is cleared.

## Playtesting and accessibility follow-up

1. **Observe real play:** record where playtesters pause or fail, and whether
   the new tiles are understood without a hint. Add brief, dismissible first-use
   callouts for flame/coolant, toggles, spirals and cracked tiles rather than a
   text wall. Measure attempts and time remaining at completion (opt-in/local).
2. **Fairness pass:** check routes with one-tile input tolerance, revisit the
   timing windows in Cross Traffic and Final Relay, and ensure colour is never
   the only clue. The shapes are distinct; keep that rule for new sprites.
3. **Quality of life:** level selection now labels circuits. Add a small map-overview
   toggle for scrolling rooms, redo/undo one last move, and optional reduced
   motion and high-contrast modes. Confirm each action by keyboard, touch and
   screen reader, and test on a physical iPhone.

## Third circuit — implemented

Levels 21–30 introduce three mechanics. Each has a Blood rule, a distinct
sprite, an audio cue and a focused rule test. There are ten new music loops.

- **Foldaway** teaches the portable bridge kit. Boots preserve a carried kit.
- **Split Signal** adds a diamond lane alongside the spiral pair. Re-enter
  either pad to return; arrival never retriggers a jump.
- **Six Seconds** introduces hourglasses, timed bars and a visible meter.
- **Two Rivers, Freight Line, Phase Return and Delay Line** combine the new
  tools with locks, crate transport, toggles and ice.
- **Watch Channel, Reserve Power and Last Junction** require longer return
  trips and planning across scrolling rooms.

### Other candidates for future circuits

- **Patrol switches:** a crate on a pressure plate opens a specific gate for
  one corridor; another gate could lock, forcing order-of-operations choices.
- **Thief / repair collector:** one patrol that takes a carried key when it
  touches the player without ending the run, turning pursuit into a puzzle.
- **Clone / decoy:** a deployable double that parks on a plate or distracts a
  drone. Prototype in Blood first as an independent actor register.

Ideas deliberately left out for now: invisible hazards, random unavoidable
failures, strict real-time action and hidden timers. They tend to make new
players bounce; chess-like readable decisions are the target.

## Seeded level generation — Daily and on-demand Endless

Daily uses an offline generator and a bundled pool of 256 verified rooms.
Endless generates a fresh puzzle locally from a seed and a difficulty slider.
Both clients verify its winning route through Blood before starting play.
[Design notes and commands](LEVELS.md#generating-and-verifying-challenges)
cover regeneration, search bounds, allowed mechanics and the sharing format.
The difficulty targets below still need human playtesting.

A seeded generator is a search-and-selection tool, not a replacement for
handcrafted puzzle design. A random arrangement is easy; a *fun, solvable,
appropriately difficult* arrangement needs a verifier and a scoring loop.

### Inputs

- **Seed + difficulty band + allowed mechanics.** Same seed and version should
  produce the same level and soundtrack. Store the generator version with the
  seed so improvements do not silently invalidate shared runs.
- **Mechanic grammar:** small rooms built from hand-designed chunks (one crate
  + one cross + one gate; one coolant + one flame; one cracked island; one
  patrol lane; one teleport detour). Combine chunks into rooms, then mutate
  walls, keys, chips and item placement from the seed.

### Daily generation pipeline

1. **Construct** a bounded board with guaranteed connectivity, a start, an
   exit, and a quota of chip types. Use weighted rules by difficulty:
   dense walls early, then longer resource chains and tighter timing.
2. **Constrain** invariants before solving: exactly one start/exit, correct
   pad parity, no unreachable required item, no forced instant fail at spawn,
   enough coolant for every reachable flame, and enough keys for locks.
   Reject boards with cheap unintended bypasses or unsolvable crate deadlocks.
3. **Solve.** Breadth-first search over the authoritative Blood state
   transition for small boards; an A* search with an admissible heuristic
   (the longest relaxed lower bound through a remaining chip) for larger ones.
   The solver must prove *at least one* winning route; it is the primary
   quality gate. Keep the solver and generator outside the shipped runtime.
4. **Score for difficulty.** Use shortest winning route, number of turns,
   distinct mechanics required, tool switches, number of safe versus risky
   choices at decision points, and slack against the timer. Aim for the
   median human attempt to succeed after two to four tries—not maximum path
   length. A level requiring a single accidental route is not automatically
   hard.
5. **Accept and cache.** Generate many candidates per seed, discard boring or
   unfair ones, keep the best score. Replay the accepted solution in the game
   tests. Save the final map, seed, version and route so a daily challenge is
   reproducible.

### Product shape

- **Daily seed:** UTC selects the same room and scoring rules on both
  platforms. The local top three use move count and elapsed ticks. The
  bundled deck works independently of a daily service.
- **Endless mode:** five slider settings control board size, chip count and
  gate placement. Generate and Next stage use fresh seeds. Retry keeps the
  same board. Campaign unlocks stay separate.
- **Sharing:** export a compact seed/replay string. Import does not need a
  server. Keep leaderboards out until anti-cheat and moderation matter.

### Why this order

The handcrafted third circuit supplies tested mechanics and good chunk
templates. A fast authoritative solver supplies the guarantee that generated
content is winnable. Only then should generation become player-facing. The
milestone is not “infinite levels”; it is *a random level worth retrying*.
