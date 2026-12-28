# Kurukshetra: The Last Duel

A hand-drawn 2D fighting game for the browser. Bhima and Duryodhana settle the war with maces beside the Dvaipayana lake at dusk, with Krishna, Arjuna, Yudhishthira and Balarama looking on.

## Play

```
npm install
npm run dev
```

| Action | Player one | Player two |
| --- | --- | --- |
| Move, jump, crouch | A D, W, S | Arrow keys |
| Light, heavy, kick | J, K, L | Comma, full stop, slash |
| Guard (tap late to parry) | Space or I | Right Shift |
| Charge (a third of fury) | U | Quote |
| Full fury move | S + U | Down + quote |
| Forbidden blow | S + K | Down + full stop |
| Grapple | guard + light | guard + light |

Gamepads and touch buttons also work. Escape pauses, M mutes, F2 shows performance figures.

## The law of the mace

A blow below the navel is forbidden. It deals heavy damage and fills the fury bar, but costs a point of honour, and each lost point makes you take 12% more damage for the rest of the match. When the loser sways after the second round, Bhima may keep the vow he swore in the dice hall.

## How it is built

- `src/sim`: the rules at a fixed 60 steps a second, with no rendering code. Tests run it directly.
- `src/render`: Canvas 2D. Key drawings for each move, inked mace strokes, comic impact bursts, the lake in moving layers, and onlookers who react.
- `src/cine.ts`: the opening and both endings.
- `src/audio`: all effects and drums are synthesised. Narration is recorded.
- `public/art`: 36 drawings per fighter, the onlookers, the lake and nine story panels, in a large and a small size.
- `tools`: scripts that cut the drawings out, match their scale and pack them (`cut_art.py`, `key_art.py`, `pack_art.py`), and a browser test runner (`play.mjs`). The full-size source sheets are not in this repository.

`npm test` checks the rules. `npm run build` type-checks and bundles.

Sources and licences are in [CREDITS.md](CREDITS.md).
