# Kurukshetra: The Last Duel

A hand-drawn 2D fighting game for the browser. Bhima and Duryodhana settle the war with maces at Samantapanchaka, the altar of Brahma, with Krishna, Arjuna, Yudhishthira and Balarama looking on. The opening and the ending follow the Shalya Parva.

## Play

```
npm install
npm run dev
```

| Action | Player one | Player two |
| --- | --- | --- |
| Move, jump, crouch | A D, W, S | Arrow keys |
| Dash | A A or D D | Left or right twice |
| Low hop, full leap | tap W, hold W | tap up, hold up |
| Light, heavy, kick | J, K, L | Comma, full stop, slash |
| Guard (tap late to parry) | Space or I | Right Shift |
| Charge (a third of fury) | U | Quote |
| Full fury move | S + U | Down + quote |
| Forbidden blow | S + K | Down + full stop |
| Grab, or break a grab | guard + light | guard + light |
| Rising strike (beats a leap) | S + J | Down + comma |

Gamepads and touch buttons also work. Escape pauses, M mutes, F2 shows performance figures.

## Rules of the fight

**Winning.** Best of three rounds. Each fighter starts a round with 1000 health and has 75 seconds. Empty the other's health, or have more when time runs out. An exact tie gives both a round. Fury and lost honour carry over between rounds.

**Blow, grab, guard.** Each beats the next:

- A blow beats a grab. Every light blow is faster than a grab, and if both land together the blow wins.
- A grab beats a guard. No guard stops it.
- A guard beats a blow. It lets through 8% of the damage, and after a blocked ground blow the attacker recovers last.

**Grabs.** A grab takes about 0.2 seconds to reach. It then holds for 0.27 seconds before the throw, and guard + light in that time breaks free with no damage. Two grabs at once cancel out. You cannot grab someone who is in the air, slipping back in a dash, hit, blocking a blow or getting up, or for 0.1 seconds after a block or a hit.

**Guard and parry.** Hold guard to block. Press it no more than 0.13 seconds before a blow lands to parry, which leaves the attacker open for 0.7 seconds. A press can only parry if guard has not been pressed in the last half second, so rapid tapping blocks but does not parry. After a successful parry the next one is ready at once.

**High and low.** A standing or crouching guard stops most blows. A leaping smash must be guarded standing, and the forbidden blow must be guarded crouching.

**Leaps.** The rising strike ducks under leaping blows from just after it starts until the swing is spent. It is slow to recover, so a missed or blocked one can be punished.

**Damage.** Hitting someone in the middle of their own swing does 20% more. Each further hit in a combo does 14% less than the one before, down to 35%. A fighter who is down or getting up cannot be hit.

**Fury.** Landing and taking blows fills it. The charge costs a third and the full fury move costs all of it. Both shrug off one blow on the way in, at half damage, though not a grab or the other fighter's full fury move.

**The law of the mace.** A blow below the navel is forbidden. It hits hard and fills fury quickly, but costs one of three points of honour. Each point lost makes you take 12% more damage for the rest of the match.

**The last blow.** The loser of the match is left swaying for seven seconds. Down + fury in that time plays the winner's ending, and it is free. For Bhima, that is the vow he swore in the dice hall. If nobody strikes, the match simply ends.

These rules live in `src/sim`. The tests check them, and also play 14 one-trick tactics, such as grabbing over and over, against the computer. None may win more than 50% against Warrior or 30% against Legend.

## The story

The scenes are composed from complete 2D plates. You can skip any of them.

**Opening.** Duryodhana hides under the lake, its water made hard by his own power. Yudhishthira calls him out, and he rises wounded with his mace on his shoulder. Balarama returns from 42 days of pilgrimage and leads everyone to Samantapanchaka, where a warrior who falls in battle reaches heaven.

**Bhima's ending.** Arjuna strikes his own left thigh as a sign. Bhima breaks Duryodhana's thighs, then sets a foot on his head until Yudhishthira stops him. Balarama runs at Bhima with his plough and Krishna holds him back. Duryodhana accuses Krishna, flowers fall from the sky, and the victors stand ashamed.

**Duryodhana's ending.** The epic has no such ending, and the game says so on screen.

The speeches are shortened retellings, not quotations. The sections used are listed in [CREDITS.md](CREDITS.md).

## How it moves

The movement follows [Second Nature](https://secondnature.sunilpai.dev), a guide to game feel. Every number, with its unit, is in `src/sim/feel.ts`, and each pattern has its own switch there. Add `?feel=off` to the address to compare with the old movement.

- Walking takes 80 ms to reach full speed, 55 ms to stop, and turns twice as fast.
- A dash can be cut short with a blow, a jump or a guard, and passes some speed on. Blows miss for the first 130 ms of a back dash.
- A tap hops and a hold leaps. The fall is faster than the rise, with a short float at the top and some steering in the air.
- A press up to 150 ms early is remembered. Light blows let you leave halfway through their recovery; heavy ones do not.
- With both directions held, the newest wins.

## How it is built

- `src/sim`: the rules at a fixed 60 steps a second, with no rendering code. Tests run it directly.
- `src/render`: Canvas 2D. Key drawings for each move, inked mace strokes, comic impact bursts, and the ground in moving layers.
- `src/render/puppet.ts` and `face.ts`: figures built from drawn parts on joints, with faces drawn in code. `plates.ts` bakes the four supporting characters into fixed 2D plates once, while Bhima and Duryodhana use their fight drawings. `story-poses.ts` lists those plates, and `crowd.ts` gives each onlooker his own reaction sequence during the fight.
- `src/cine.ts`: the opening and both endings, sequenced from those plates and timed to the recorded narration. `src/audio/speech.ts` holds the discrete mouth frames for spoken lines.
- `src/audio`: all effects and drums are synthesised. Narration is recorded.
- `public/art`: 36 drawings per fighter, the jointed parts, the grounds and the title, in a large and a small size.
- `tools`: scripts that cut the drawings out, match their scale and pack them (`cut_art.py`, `key_art.py`, `pack_art.py`, then `pack_rigs.py` for the jointed parts), `lab.html`, which compares a drawn fighter with a jointed one, and a browser test runner (`play.mjs`). The full-size source sheets are not in this repository.

`npm test` checks the rules. `npm run build` type-checks and bundles.

Sources and licences are in [CREDITS.md](CREDITS.md).
