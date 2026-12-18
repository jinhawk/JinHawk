# Deep Rut

A mobile-first 3D off-road mud-trucking game that runs in the browser. You build up a fleet of six trucks and haul cargo across the Kova valley: spruce taiga with logging roads cut into deep, sticky mud, a river that splits the map and has to be forded over river stones, fens of black water and reeds, a lake with a shore ford, rounded granite domes, rock-step trails, a switchback climb to a snowy radio mast, Eagle ledge (a shelf road one truck wide cut into a cliff face), and in the south-east a red-rock desert of sandstone terraces, mesas, dunes and a narrow canyon pass.

## Play

Serve the folder over HTTP and open `index.html`. The game uses classic scripts, so any static server works:

```sh
python3 -m http.server 8080
# then open http://localhost:8080 on your phone or desktop
```

It's also a PWA (`manifest.webmanifest`): on a phone, "Add to Home Screen" gives a full-screen landscape app.

### Android app

`android/` wraps the game in a small native Android app (Android 7.0 and newer): one full-screen,
landscape WebView that plays the game from the APK's own files, offline, with no permissions. The
back button opens and closes the pause menu, and the game saves when the app goes to the
background.

```sh
export ANDROID_SDK_ROOT=~/Android/Sdk   # with "platforms;android-34" and "build-tools;34.0.0"
android/build.sh                        # writes android/DeepRut.apk
```

The build copies the game, bundles three.js and the fonts, compiles the activity with the SDK's own
tools (aapt2, javac, d8, zipalign, apksigner; no Gradle) and signs it with
`android/keystore/deeprut.jks`, making that key the first time. The key and the build output stay
out of git. Keep the key: Android only installs an update over an earlier version (keeping its saved
game) when both are signed with the same key. `android/tools/make-icons.js` redraws the launcher
icons from `icon.svg`.

To install, copy the APK to the phone, open it, and allow installs from that app when Android asks.

On phones the game picks its graphics preset from the device (memory, cores, GPU), caps the frame
rate at 60 (or 30 in Settings, to save battery) on 90 and 120 Hz screens, lowers the resolution when
frames run slow and, if that's not enough, steps down to Low once. Settings also has a HUD size.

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
| Lights / View / Switch | L / C / V | Headlights, camera view (chase, close chase, wide, driver's seat), next truck |
| Air down (with the kit fitted) | P | Drop tyre pressure for sand and mud, pump back up for speed |
| Action buttons | Enter / \ | Load, deliver, repair, refuel, take the wheel, hook or unhook a tow strap, start a trial, open the Customize screen |
| Supplies (box button) | 1 / 2 / 3 | Use a fuel can, a repair kit or recovery boards from the truck's supply slots |
| ☰ | Esc or M | Map, contracts, garage, workshop, records, settings |
| | R | Recover the truck where it is |

## Career

- **Trucks:** Otter swamp buggy (balloon tyres, floats), the Hare short-wheelbase 4x4 (a detailed model with live axles, coil springs, dampers, links and propshafts that all move with the suspension, a turning steering wheel and working lights), Badger 4x4 cargo truck, Beaver forestry tractor (four-wheel steering, dozer blade), Moose 6x6 logger and Bear 8x8 hauler. Each has its own weight, power, grip, fuel tank, winch, cargo bed and engine sound. You start with the Hare and the Moose. Buy the others in the garage menu, or find the two abandoned ones and drive them home.
- **Cargo:** logs, stone blocks, planks, fuel barrels and supply crates. Heavy cargo makes a truck sink deeper. Rolling over spills the load.
- **Contracts:** 16 jobs that open one after another: scouting lookouts, hauling across the river, recovering trucks, a pallet over Eagle ledge, and a season finale. Endless side jobs pay by distance and weight, and a route line on the map shows the way by road.
- **Money and ranks:** contracts, caches, trials and achievements pay money and XP. Higher ranks unlock trucks, upgrades and harder contracts.
- **Khan Bahadar Autos:** a roadside 4x4 workshop just east of the depot, with a lift bay, a lit customizing bay, benches, tool walls and a tyre rack. Drive into its yard and press *Customize at Khan Bahadar Autos*: the truck rolls into the bay and a full-screen Customize screen opens with three tabs, a camera that turns to the part you're looking at, and a description, stats and price for every item.
  - **Body:** steel bumpers and a bullbar, a sun visor with spot lamps, a roof rack or a full expedition cage, a rear rack with jerrycans or a ladder, side steps or rock sliders, mud flaps, skid plates, a light bar, snorkel and winch. Parts add weight, protect the corner they cover from damage and add supply slots.
  - **Chassis:** a long-travel suspension kit (more articulation, more body roll) or heavy-duty springs (sits level when loaded), lifts (+5/+10 cm), oversize tyres (+6/+12 %), five tyre types (all-terrain, mud-terrain, extreme mud, sand paddle, rock crawler, each with its own grip and tread marks), steel, beadlock or five-spoke rims (beadlocks grip better aired down), engine, crawler gears, diff lock, fuel tank and an air-down kit. Lifts, tyres and suspension kits change the physics.
  - **Style:** ten paints, liveries and rim colours (the Hare also takes a roof colour and its retro stripes).
  - **Supplies:** every truck has supply slots (more with racks and cages). Fill them with fuel cans, repair kits and recovery boards; the visible ones ride on the racks. On the trail, a fuel can tops up the tank, a repair kit fixes a quarter of the damage, and recovery boards give the driven tyres a few metres of firm footing to climb out of a bog.
- **Damage:** hits are directional, and the panels dent where the truck strikes a tree, rock or another truck. Repairs at the depot beat the dents out. Fences, crates, barrels, marker posts and saplings break apart when you hit them hard enough, and are rebuilt a few minutes after you leave.
- **People:** mechanics, loggers, farm hands and quarry workers walk their rounds, hammer, check clipboards and carry boxes at the depot, the workshop and the camps. They wave as you pass slowly and jump out of the way of a truck coming at them. Every cab has a driver who turns the wheel.
- **Towing:** park near a stuck truck and press *Tow strap* to hook a stretchy recovery strap between the two. Take up the slack gently and pull; the strap snaps if you yank it.
- **Timed trials:** five point-to-point runs with gold, silver and bronze times, including a river crossing, the mast climb and Eagle ledge.
- **Supply caches:** 36 crates hidden off the roads.
- **Achievements:** 16 to collect.
- **Weather:** rain comes and goes. Wet ground is slicker and softer, and it stays wet for a while after the rain stops.

The career saves to localStorage automatically.

## How it works

- `js/terrain.js`: a 768 m heightfield (with a shader for wheel-worn roads, gravel, lumpy wet mud, puddles that fill in the rain, rippled sand and banded red rock) at 0.5 m resolution with materials (grass, dirt, mud, deep mud, rock, gravel, moss, snow, sand, red rock). Tyres sink, push berms and dig ruts that stay.
- `js/world.js`: the Kova valley plan and its procedural generation (river and lake, mountains, weathered rock domes, a switchback climb, the Eagle ledge shelf road with widened hairpins and bare rock walls, rock steps on the trails, roads solved for grade with cuttings and embankments, fords with river stones, bogs and mud pits, fens of pools, reeds and dead snags, ponds, deadfall across the trails, the red-rock desert with terraces, mesas, dunes, rock gates and the narrows, forest, camps, the workshop yard and the desert outpost, caches), seeded so it's the same every time.
- `js/vehicle.js`: specs, upgrades, the bolt-on parts catalogue and custom rigid-body physics at 120 Hz, with raycast suspension, frame flex on the long trucks (the ladder frame is a torsion spring between the front and rear axles, so crossed axles twist the frame and the wheel loads even out), slip-based tyre forces with load sensitivity, dampers that resist rebound more than bump, anti-roll, an engine torque curve with flywheel inertia and a power limit (heavy trucks crawl up long grades), open and locked differentials, auto (with timed shifts), a belt CVT on the buggy, low and reverse gears, grip that changes with tyre type, tyre pressure and steering wiggle on soft ground, mud suction and tyre clogging, buoyancy, water intake, the winch rope (to trees or other trucks), the elastic tow strap, collisions, breakable props, directional damage with part protection, and supplies.
- `js/models.js`: detailed truck models with working suspension, steering, wipers, beacons and winch drums, the bolt-on parts and supply racks, rims, panels that dent and recover, and a rear frame that twists with the physics. Cabs rock on their mounts, loads shift against their straps, whip antennas swing and tyres squash under load. Mud creeps up the body and gathers in the wheel arches and behind the wheels, wet and shiny when fresh; a per-truck mud map records where clods actually hit, drips run down the panels, and it dries, washes off in water and comes off at the service bay.
- `js/hare.js`, `assets/hare/`: the Hare's detailed model, converted from a supplied 4x4 model: quantized meshes (an HD set and a lighter set for phones) and textures, with third-party badges, lettering and the plate replaced by the game's own. Its paint recolours through a mask so the weathering stays.
- `js/custom.js`: the Customize screen (tabs, categories, items, supply slots).
- `js/people.js`: skinned low-poly people with painted faces, outfits per job, and their poses and routines.
- `js/progress.js`, `js/menu.js`: contracts, ranks, trials, caches, achievements, the garage and the save data.
- `js/scenery.js`, `js/fx.js`: buildings with painted wood, corrugated metal, concrete and stone surfaces, instanced breakable props and their flying debris, spruce taiga (ragged drooping spruces and leafy birches and pines, with a near and a far level of detail), rounded boulders, sky, river and ponds, rain, lit 3D mud clods and textured mud splats that tumble off the tyres and land wet, spray and drips, tyre tracks printed with each tyre's tread that fade over minutes, and synthesised sound. Every truck has its own engine: the oscillator runs at the engine-cycle rate with an exhaust pulse at each firing angle of its cylinder layout (a V-twin buggy on a CVT, a cross-plane V8 Hare, four-, five- and six-cylinder diesels and a V8 diesel hauler), through a load-driven clipper and the exhaust's own resonances, with injector clatter, turbo whistle and surge, an engine brake, a cooling fan, gear shifts, air brakes, suspension clunks, gravel crunch, sand hiss, mud squelch, tread hum, water and a reverse beeper. The driver's seat hears the cab.
- `android/`: the Android app (manifest, `MainActivity.java`, resources, icons, bundled fonts and the build script).
- `js/ui.js`, `js/main.js`: touch HUD (a compact layout on phones held sideways that keeps the middle of the screen clear, and a size setting) with an instrument cluster (tachometer scaled to each engine, speed and gear, a wheel traction display, a tilt meter and dashboard lamps), minimap with fog of war, four camera views, fleet, towing, game loop and weather.

Graphics presets (Low, Medium, High) change resolution, shadows, grass, rain density and view distance. The game also adjusts resolution on the fly to hold the frame rate.

Rendering uses [three.js](https://threejs.org) r160 (MIT license, vendored in `js/lib`).
