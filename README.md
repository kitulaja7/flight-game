# MERPATI AIR — Island Hopper

[![make.fun](https://make.fun/badge/best-flight-game-20261126-0057.svg)](https://make.fun/bounty/best-flight-game-20261126-0057)
[![rank](https://make.fun/badge/best-flight-game-20261126-0057/kitulaja7/flight-game/rank.svg)](https://make.fun/bounty/best-flight-game-20261126-0057)
[![reward](https://make.fun/badge/best-flight-game-20261126-0057/kitulaja7/flight-game/reward.svg)](https://make.fun/bounty/best-flight-game-20261126-0057)

A bush floatplane in a tropical archipelago. Fly three sorties from Merpati
Field: a 6-ring course over the islands, a medicine drop on a beach, and a
fisherman rescue from a short dirt strip — then bring her home.

- **Chase + cockpit views** over recognisable terrain: five islands, a
  volcano, beaches, two runways and ring courses, with a live HUD
  (altitude, speed, heading, throttle, fuel, hull) and a minimap.
- **Real flying decisions**: throttle and bank discipline, a stall below
  17 m/s, fuel that burns with throttle, hard landings that damage the
  hull, water landings on the floats.
- **Three missions** with different goals, clocks, scores and par times;
  landings and crashes read as what happened.

## Aircraft model

The floatplane is "Floatplane" by vinish.dev
(https://vinish.dev/free-3d-models/propeller-planes), CC BY 4.0
(https://creativecommons.org/licenses/by/4.0/), recoloured to the red-white
PK-MRP livery. Everything else — terrain, missions, HUD, code — is
original work for this game.

## Play

Serve `game/` with any static server (for example `node serve.ts`, then
open http://localhost:8080) and fly with the keyboard and mouse:

- **Arrow keys** pitch and bank · **W / S** throttle · **Space** drop the
  crate · **C** camera · **P** pause · **R** restart · **M** menu.
- Hold the **mouse button and drag** to steer.

## Hand in

`main.ts` (Node 22, standard library only) copies `game/` and
`screenshots/` to `/output` and writes `/output/dossier.json` with the
vendored make.fun library.
