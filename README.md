# Deep Rut

A mobile-first 3D off-road mud-trucking game that runs in the browser. You drive a light 4x4 scout and a heavy 6x6 log hauler through a taiga valley with deformable mud, a river with fords, steep logging trails and a winch.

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
| Diff lock | X | Lock differentials |
| Gear | G | Auto → Low → Reverse |
| Winch, then hold Reel | Q, then hold E | Attach to the nearest tree or rock and pull |
| Drag the screen / pinch | Mouse drag / wheel | Orbit and zoom the camera |
| Lights / View / Switch | L / C / V | Headlights, camera mode, change vehicle |
| Action button | Enter | Repair, refuel, load, unload in a zone |
| ☰ | Esc or M | Map, contract, recover, settings |
| | R | Recover the vehicle where it is |

## The contract

1. Scout the West watchtower and the South watchtower to reveal the map.
2. Load logs at the Log yard with the Bison 6x6.
3. Deliver 4 loads to the Sawmill across the river.

The Garage repairs and the Fuel depot refuels. If you get stuck, use the winch, Low gear and diff lock, or open the menu to recover.

## How it works

- `js/terrain.js`: a 512 m heightfield at 0.5 m resolution with materials (grass, dirt, mud, deep mud, rock, gravel, moss). Tires sink and dig ruts that stay.
- `js/world.js`: procedural valley (river, hills, roads, mud pits, forest, camps), seeded so it's the same every time.
- `js/vehicle.js`: custom rigid-body physics at 120 Hz, with raycast suspension, slip-based tire forces, open and locked differentials, auto, low and reverse gears, mud sinking and drag, buoyancy, water intake, the winch rope, collisions and damage.
- `js/models.js`, `js/scenery.js`, `js/fx.js`: low-poly vehicles, forest, sky, water, particles and WebAudio engine sound.
- `js/ui.js`, `js/main.js`: touch HUD, minimap with fog of war, camera, game loop, objectives, and saves in localStorage.

Graphics presets (Low, Medium, High) change resolution, shadows, grass density and view distance. The game also adjusts resolution on the fly to hold the frame rate.

Rendering uses [three.js](https://threejs.org) r160 (MIT license, vendored in `js/lib`).
