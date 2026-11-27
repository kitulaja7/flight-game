# MERPATI AIR — Pertempuran Kepulauan

[![make.fun](https://make.fun/badge/best-flight-game-20261126-0057.svg)](https://make.fun/bounty/best-flight-game-20261126-0057)
[![rank](https://make.fun/badge/best-flight-game-20261126-0057/kitulaja7/flight-game/rank.svg)](https://make.fun/bounty/best-flight-game-20261126-0057)
[![reward](https://make.fun/badge/best-flight-game-20261126-0057/kitulaja7/flight-game/reward.svg)](https://make.fun/bounty/best-flight-game-20261126-0057)

A bush floatplane defends a tropical archipelago from a fictional raider
force. Fly three combat sorties from Merpati Field: a dogfight against
five raiders, a strafing run on boats and shore guns, and an intercept
of a wave inbound for the base — then bring her home.

- **Chase + cockpit views** over recognisable terrain: five islands, a
  volcano, beaches, two runways, with a live HUD (altitude, speed,
  heading, throttle, fuel, hull, cannon heat) and a minimap that marks
  raiders, targets and the base.
- **Flight-simulator instruments**: an artificial horizon with pitch
  ladder and bank scale in both views, vertical speed, radar altitude
  above the terrain, a velocity-vector flight-path marker, angle of
  attack next to the stall warning, a lock-on box with range to the
  nearest raider ahead (green outside gun range, red with LOCK inside
  it), plus G-force and RPM readouts — all computed from the live
  flight state, nothing faked. The floatplane has no flaps or gear,
  and the HUD does not pretend it does.
- **Real flying decisions**: throttle and bank discipline, a stall below
  17 m/s, fuel that burns with throttle, guns that overheat if you hold
  the trigger, hard landings that damage the hull, water landings on
  the floats, and raiders that shoot back.
- **Three missions** with different goals, clocks, scores and par times;
  landings and crashes read as what happened.

## Aircraft model

The floatplane is "Floatplane" by vinish.dev
(https://vinish.dev/free-3d-models/propeller-planes), CC BY 4.0
(https://creativecommons.org/licenses/by/4.0/), recoloured to the red-white
PK-MRP livery. The raiders fly the same model, recoloured dark grey-green.
Everything else — terrain, missions, HUD, code — is
original work for this game. The conflict is fictional: no real country,
no real military markings, no borrowed names.

## Play

Serve `game/` with any static server (for example `node serve.ts`, then
open http://localhost:8080) and fly with the keyboard and mouse:

- **Arrow keys** pitch and bank · **W / S** throttle · **Space** fire the
  guns (hold — watch the heat) · **C** camera · **P** pause · **R** restart · **M** menu.
- Hold the **mouse button and drag** to steer.

## Hand in

`main.ts` (Node 22, standard library only) copies `game/` and
`screenshots/` to `/output` and writes `/output/dossier.json` with the
vendored make.fun library.
