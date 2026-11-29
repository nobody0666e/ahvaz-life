# AHVAZ LIFE — Unity Migration

## Decision
Unity 6 with the Universal Render Pipeline (URP) is the target engine for the native game. The existing Three.js browser build remains available during the migration and is not removed or overwritten.

## Targets
- Windows desktop build
- Android build
- A browser-playable build only after a Unity Web build has been profiled and its memory, download-size, input, and platform constraints have been checked

## Migration principles
1. Keep the current `main` branch and GitHub Pages build working while Unity work happens on `unity-migration`.
2. Preserve the OpenStreetMap source data and attribution. Do not silently replace mapped geometry with invented city layouts.
3. Port systems in small, testable slices. A system is not considered migrated until it builds and has an in-engine verification.
4. Keep simulation logic independent from rendering where practical, so NPC schedules, economy, persistence, and traffic can be tested without loading the full city scene.
5. Keep licensed third-party assets and their attribution records with the project. Do not copy protected assets from other games.
6. Treat estimated building heights, bridge structures, and other inferred geometry as estimates, not surveyed measurements.

## Existing browser implementation inventory
The current project uses Three.js in `index.html` and JavaScript modules under `src/`. It already contains:
- OSM-derived road, building, and POI datasets with chunked streaming
- Roadside geometry, street furniture, bridge structures, park vegetation, and building facade helpers
- Player movement, camera controls, vehicle prototypes, and a basic citizen simulation
- Local save data, settings, and a character studio
- A browser-based NPC chat experiment using a local Gemma model

These are source systems to inspect and port. They are not automatically available in Unity merely because this document lists them.

## Unity project layout
The Unity project will live in `UnityProject/` so it can coexist with the current website during migration.

Planned folders:
- `Assets/Scenes` — bootstrap and gameplay scenes
- `Assets/Scripts/Core` — game bootstrap, settings, save interfaces
- `Assets/Scripts/World` — geospatial reference, OSM import, chunk streaming
- `Assets/Scripts/Player` — player controller and camera
- `Assets/Scripts/Vehicles` — vehicle controller and traffic
- `Assets/Scripts/Citizens` — NPC simulation and navigation
- `Assets/Scripts/UI` — HUD, menus, character studio
- `Assets/Art` — original or properly licensed assets
- `Assets/Tests` — EditMode and PlayMode tests

## Porting order
1. **Foundation:** Unity project, coordinate reference, input abstraction, scene bootstrap, build profiles.
2. **City data:** import the existing OSM road/building/POI chunks and verify their geographic alignment against known Ahvaz landmarks.
3. **World streaming:** load and unload 1 km chunks around the player with stable OSM IDs and bounded memory use.
4. **Player and camera:** third-person controller, camera modes, keyboard/gamepad/touch input.
5. **Vehicles and traffic:** drivable vehicle, collision, road graph, traffic rules.
6. **Citizens:** pedestrian navigation, schedules, persistence, then conversational AI as an optional layer.
7. **Life simulation:** inventory, money, jobs, properties, phone, weather, social systems, and offline progression.
8. **Character studio and interiors:** avatar customization, imported licensed models, and enterable buildings.
9. **Quality and release:** profiling, accessibility, save migration, Windows and Android builds, and a separately validated browser build.

## Data and save compatibility
- Preserve OSM feature IDs and source tags wherever possible.
- Keep the current browser save format documented before writing any one-way converter.
- Do not delete the browser save or current website during migration.
- Add explicit versioning to any Unity save format and test migration with sample saves.

## Current status
- [x] Unity migration approved.
- [x] Isolated `unity-migration` branch created.
- [x] Initial geospatial reference utility added.
- [ ] Unity Editor project generation and package resolution.
- [ ] OSM chunk importer and alignment test.
- [ ] First playable Unity city slice.
- [ ] Windows and Android build verification.
- [ ] Browser build performance verification.

## Important limitation
The GitHub repository can hold Unity project source, scenes, settings, and assets, but a real Unity Editor build and device test still need to run in a Unity-capable environment. No Unity executable build is claimed by this initial migration scaffold.
