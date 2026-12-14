# Deep Rut

A mobile-first 3D off-road mud-trucking game that runs in the browser. You build up a fleet of six original trucks and haul cargo across the Kova valley: a river that splits the map and has to be forded, bogs lying across the roads, a lake, steep logging roads with worn ruts, rocky trails and a switchback climb to a snowy radio mast.

## Play

Serve the folder over HTTP and open `index.html`. The game uses classic scripts, so any static server works:

```sh
python3 -m http.server 8080
# then open http://localhost:8080 on your phone or desktop
```

It's also a PWA (`manifest.webmanifest`): on a phone, "Add to Home Screen" gives a full-screen landscape app.

## Controls

| Touch | Keyboard | Action |
| --- | --- | --- |
| Slider, bottom left | A / D or arrow keys | Steer |
| Gas pedal (press higher = more throttle) | W / ↑ | Throttle |
| Brake pedal (hold when stopped to reverse) | S / ↓ | Brake / reverse |
| | Space | Handbrake |
| AWD | F | All-wheel drive on/off |
| Diff lock | X | Lock differentials (if the truck has them) |
| Gear | G | Auto → Low → Reverse |
| Winch, then hold Reel | Q, then hold E | Hook the nearest tree, post or truck and pull |
| Drag the screen / pinch | Mouse drag / wheel | Orbit and zoom the camera |
| Lights / View / Switch | L / C / V | Headlights, cab view, next truck |
| Action buttons | Enter / \ | Load, deliver, repair, refuel, take the wheel, start a trial |
| ☰ | Esc or M | Map, contracts, garage, records, settings |
| | R | Recover the truck where it is |

## Career

- **Trucks:** Otter swamp buggy (balloon tyres, floats), Hare soft-top 4x4, Badger 4x4 cargo truck, Beaver forestry tractor (four-wheel steering, dozer blade), Moose 6x6 logger and Bear 8x8 hauler. Each has its own weight, power, grip, fuel tank, winch, cargo bed and engine sound. You start with the Hare and the Moose. Buy the others in the garage menu, or find the two abandoned ones and drive them home.
- **Cargo:** logs, stone blocks, planks, fuel barrels and supply crates. Heavy cargo makes a truck sink deeper. Rolling over spills the load.
- **Contracts:** 15 jobs that open one after another: scouting lookouts, hauling across the river, recovering trucks, and a season finale. Endless side jobs pay by distance and weight, and a route line on the map shows the way by road.
- **Money and ranks:** contracts, caches, trials and achievements pay money and XP. Higher ranks unlock trucks, upgrades and harder contracts.
- **Upgrades:** tyres, engine, fuel tank, snorkel, winch and diff lock, fitted in the depot yard, plus free paint schemes for the Hare and the Moose.
- **Timed trials:** four point-to-point runs with gold, silver and bronze times, including a river crossing and the mast climb.
- **Supply caches:** 36 crates hidden off the roads.
- **Achievements:** 16 to collect.
- **Weather:** rain comes and goes. Wet ground is slicker and softer, and it stays wet for a while after the rain stops.

The career saves to localStorage automatically.

## How it works

- `js/terrain.js`: a 768 m heightfield (with a shader for wheel-worn roads, gravel, lumpy wet mud and puddles that fill in the rain) at 0.5 m resolution with materials (grass, dirt, mud, deep mud, rock, gravel, moss, snow). Tyres sink, push berms and dig ruts that stay.
- `js/world.js`: the Kova valley plan and its procedural generation (river and lake, mountains, a switchback climb, roads solved for grade with cuttings and embankments, fords, bogs and mud pits, ponds, forest, camps, caches), seeded so it's the same every time.
- `js/vehicle.js`: specs, upgrades and custom rigid-body physics at 120 Hz, with raycast suspension, slip-based tyre forces with load sensitivity, dampers that resist rebound more than bump, anti-roll, an engine torque curve with flywheel inertia and a power limit (heavy trucks crawl up long grades), open and locked differentials, auto (with timed shifts), low and reverse gears, mud suction and tyre clogging, buoyancy, water intake, the winch rope (to trees or other trucks), collisions and damage.
- `js/models.js`: detailed truck models with working suspension, steering, wipers, beacons and winch drums. Cabs rock on their mounts, loads shift against their straps, whip antennas swing and tyres squash under load. Mud creeps up the body with drips and splatter, wet and shiny when fresh.
- `js/progress.js`, `js/menu.js`: contracts, ranks, trials, caches, achievements, the garage and the save data.
- `js/scenery.js`, `js/fx.js`: forest, sky, river and ponds, rain, mud clods, spray and drips, and synthesised sound (a diesel engine with injector clatter and turbo, gear shifts, air brakes, suspension clunks and rattles, gravel crunch, mud squelch, water and a reverse beeper).
- `js/ui.js`, `js/main.js`: touch HUD, minimap with fog of war, camera, fleet, game loop and weather.

Graphics presets (Low, Medium, High) change resolution, shadows, grass, rain density and view distance. The game also adjusts resolution on the fly to hold the frame rate.

Rendering uses [three.js](https://threejs.org) r160 (MIT license, vendored in `js/lib`).
