Original prompt: Go with option 1, hand-drawn 2D fighters, and redraw the lake and onlookers to match.

- Done: both fighters, onlookers, lake and nine story panels redrawn; 3D renderer replaced with Canvas 2D; rules unchanged except the finisher, which now accepts an early or held press.
- Balance over 200 computer matches per pairing: Bhima wins about 45% against Duryodhana.
- Not measured: frame rate on a real graphics card or phone, a physical gamepad. Sound was checked for errors only.
- Next: more fighters, more story chapters, in-between drawings for smoother swings.

Follow-up prompt: add game mechanics best practices from Second Nature so that movement is a little better.

- Done: speed ramps, dash and back dash, variable jump with air steering, longer input memory, early exits from light blows, newest direction wins, body lean, landing give, dust, one sliding thumb pad on phones, bot uses dashes. Numbers are in `src/sim/feel.ts`.
- Balance over 80 computer matches: Bhima wins 38. Legend beats novice in 56 of 60.
- Not judged: how it feels in the hand. Tune `src/sim/feel.ts` after a person has played it.

Follow-up prompt: go ahead with items 1 to 4 of the self check and state the rules of the fight in the README.

- Done: slower grabs that can be broken, parry rest of half a second, rising strike that ducks leaping blows, a computer opponent that answers grabs, leaps and repeated light blows, and tests that fail if a one-trick tactic wins.
- Still open: practice mode, button remapping, controller vibration, shake setting, sound variety. Novice can still be beaten by repeating light blows, on purpose.

Follow-up prompt: Shalya Parva opening and ending, Samantapanchaka as the ground, onlookers who do not feel like an image roll; explore fighters moved by code.

- Done: live opening (10 shots) and endings, new ground, onlookers with their own reactions, 17 narration lines, old panels and onlooker drawings removed.
- Explored only: `tools/lab.html` runs a jointed Bhima beside the drawn one on the same rules. The fight still uses the drawings.
- Not judged: narration by ear, a real phone. Robed figures have one-piece bodies, so they glide when they walk. Nakula and Sahadeva are not shown.
