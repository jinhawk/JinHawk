# Deep Rut

A mobile-first 3D off-road mud-trucking game that runs in the browser. You build up a fleet of six trucks and haul cargo through a taiga valley with deformable mud, ponds across the tracks, a river with fords, and snowy mountain switchbacks.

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

- **Trucks:** Ferret buggy, Marten 4x4, Wolf pickup, Ox tractor, Bison 6x6 and Mammoth 8x8. Each has its own weight, grip, fuel tank, winch and cargo bed. You start with the Marten and the Bison. Buy the others at the garage, or find the two abandoned ones and drive them home.
- **Cargo:** logs, stone blocks, planks, fuel barrels and supply crates. Heavy cargo makes a truck sink deeper. Rolling over spills the load.
- **Contracts:** 15 jobs that open one after another: scouting watchtowers, deliveries between camps, recovering trucks, and a season finale.
- **Money and ranks:** contracts, caches, trials and achievements pay money and XP. Higher ranks unlock trucks, upgrades and harder contracts.
- **Upgrades:** tyres, engine, fuel tank, snorkel, winch and diff lock, fitted in the garage yard.
- **Timed trials:** four point-to-point runs with gold, silver and bronze times.
- **Supply caches:** 36 crates hidden off the roads.
- **Achievements:** 16 to collect.
- **Weather:** rain comes and goes. Wet ground is slicker and softer, and it stays wet for a while after the rain stops.

The career saves to localStorage automatically.

## How it works

- `js/terrain.js`: a 768 m heightfield (with a shader for wheel-worn roads, gravel, lumpy wet mud and puddles that fill in the rain) at 0.5 m resolution with materials (grass, dirt, mud, deep mud, rock, gravel, moss, snow). Tyres sink, push berms and dig ruts that stay.
- `js/world.js`: procedural valley (river, mountains, roads, mud pits, ponds, forest, camps, caches), seeded so it's the same every time.
- `js/vehicle.js`: specs, upgrades and custom rigid-body physics at 120 Hz, with raycast suspension, slip-based tyre forces with load sensitivity, dampers that resist rebound more than bump, anti-roll, an engine torque curve with flywheel inertia, open and locked differentials, auto (with timed shifts), low and reverse gears, mud suction and tyre clogging, buoyancy, water intake, the winch rope (to trees or other trucks), collisions and damage.
- `js/models.js`: detailed truck models with working suspension, steering, wipers, beacons and winch drums. Cabs rock on their mounts, loads shift against their straps, whip antennas swing and tyres squash under load. Mud creeps up the body with drips and splatter, wet and shiny when fresh.
- `js/progress.js`, `js/menu.js`: contracts, ranks, trials, caches, achievements, the garage and the save data.
- `js/scenery.js`, `js/fx.js`: forest, sky, river and ponds, rain, mud clods, spray and drips, and synthesised sound (a diesel engine with injector clatter and turbo, gear shifts, air brakes, suspension clunks and rattles, gravel crunch, mud squelch, water and a reverse beeper).
- `js/ui.js`, `js/main.js`: touch HUD, minimap with fog of war, camera, fleet, game loop and weather.

Graphics presets (Low, Medium, High) change resolution, shadows, grass, rain density and view distance. The game also adjusts resolution on the fly to hold the frame rate.

Rendering uses [three.js](https://threejs.org) r160 (MIT license, vendored in `js/lib`).
