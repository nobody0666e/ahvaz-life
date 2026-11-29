# AHVAZ LIFE — Engineering Audit
Date: 2026-11-29
Repository: https://github.com/nobody0666e/ahvaz-life
Audited commit: fc7caad81ec9de30fd340fb850383ef57fd26e26

## Executive status

The existing repository is a browser-based Three.js prototype with modular JavaScript files, GitHub Pages deployment, Node test workflow, and a release workflow. It is not yet a production-scale open-world life simulator. The next development work must extend this repository rather than replace it.

## Verified project stack

- Runtime: browser JavaScript ES modules, Three.js (confirmed by the source entry point and module imports).
- Package metadata: private ESM package, version 0.1.0; only npm script is `node --test`. No dependency manifest currently pins a complete local build toolchain.
- Deployment: GitHub Pages workflow uploads the repository root as the site.
- Release: GitHub Actions creates a ZIP containing `index.html`, `README.md`, `src/core`, `src/world`, and `src/systems`. It does not currently include a bundled full city asset pack.
- Tests: Node's built-in test runner, including save migration, camera movement, graphics settings, OSM helpers, social memory, economy, law, and source integration checks.
- Current graphics settings include Low/Medium/High/Ultra presets, ACES filmic tone mapping, PCF soft shadows, and a 4096 shadow-map setting for Ultra. This is a renderer configuration, not proof of photorealistic asset quality.

## Existing modules observed

- Core: save system, graphics settings, camera controller.
- World: OSM world construction, MapLibre map view, urban detail hooks, generated street asset, community vehicle assets, procedural city materials.
- Simulation: citizen AI, NPC social memory, traffic AI, law, life simulation.
- The NPC AI source references Yuka 0.7.8 through a browser CDN import. NPC dialogue is not verified as connected to a server-side LLM.
- Current save system is browser-local; no verified account system, cloud persistence, or server-side offline simulation was found in the inspected project documentation.

## Geographic data audit

### User-supplied GeoPackage archive

File: `planet_48.375_31.082_5b3e4c7f.osm.geopackage.zip` (5,458,105 bytes).

The archive README identifies an Ahvaz extract with bounding rectangle:
- West 48.288, South 30.959
- East 49.066, North 31.656

The archive claims a GeoPackage payload of 12,066,816 bytes. The downloaded ZIP fails its CRC/decompression test for that GeoPackage member (`invalid compressed data to inflate`). The extracted partial SQLite/GeoPackage file reports database corruption and cannot be enumerated with GDAL/pyogrio. Therefore its internal layers, feature counts, CRS metadata, and feature geometries are NOT verified in this audit. Do not silently treat this archive as valid GIS input. A clean re-export/re-upload is required before importing its layers.

### Separate user-supplied PBF

File: `planet_48.142_30.956_3e90d175.osm (1).pbf` (6,251,739 bytes). GDAL recognizes the OSM PBF driver and identifies these layers: `points`, `lines`, `multilinestrings`, `multipolygons`, and `other_relations`. All report CRS EPSG:4326 and the file extent is approximately 47.934E–50.035E, 29.583N–31.960N, which includes Ahvaz. However, reading features from every layer fails near byte 5,497,663 with a PBF parsing error. Feature counts and full geometry content therefore remain unverified; this is also a damaged/truncated input, not a clean source for a complete city build.

### User-supplied GLB map bundle

The separate map bundle contains a 12,408,124-byte GLB and a build script/README. The README describes an OSM-derived blockout with:
- 3,559 building footprint pieces after road-corridor subtraction
- 13,192 road ways
- 163 bridge-tagged ways
- 777 waterway ways
- 990 park/green-area ways

The README also explicitly warns that road widths, some building heights, river width, and bridge elevation are approximations; terrain/elevation rasters and photogrammetry textures were not included. It is a useful geographic blockout, not a photorealistic asset set. The GLB is in the user's file library but is not confirmed as included in the public repository or release ZIP.

### Current web map coverage

The repository README describes the live in-game OSM area as approximately 580 × 580 metres around 48.6900E, 31.3300N. The MapLibre map view is centered around 48.6842E, 31.31901N and uses OpenFreeMap vector tiles. This is not full-city coverage and should not be described as a complete Ahvaz reconstruction.

## Verified capabilities vs. unfinished requirements

### Present in source (not all independently browser-verified)
- Three.js scene and browser entry point.
- OSM-derived road/building/water/green-space loading hooks.
- First-person/third-person camera controller and player movement.
- Vehicle assets and traffic simulation module.
- NPC scheduling/navigation module and social-memory persistence structures.
- Local save/load and life-simulation/economy functions.
- Property/business purchase logic and law/court state functions.
- MapLibre map panel.
- Graphics quality presets.

### Not verified as complete / still required
- City-wide GIS layer import and a validated OSM/GeoPackage processing pipeline.
- Survey-grade terrain/elevation, true riverbank geometry, and manually authored landmark models (including accurate bridges).
- Photorealistic buildings, detailed interiors, PBR texture asset packs, and high-quality character/vehicle models.
- Complete vehicle physics, collision response, lane-level traffic lights, parking persistence, and full pedestrian navmesh.
- Server-backed NPC dialogue, account system, cloud saves, true offline world progression, and multiplayer.
- Fully integrated jobs, staffing, stock/inventory, bank transactions, phone/SIM/data packages, delivery and marketplace loops.
- Automated crime detection and a complete justice/law enforcement simulation.
- Production QA across mobile browsers and desktop browsers, including performance/memory budgets.

## Architecture recommendation

Keep the existing browser-first Three.js architecture for the current playable web target. Do not mix Unity/Unreal into this runtime. Introduce explicit TypeScript/build tooling only as a controlled migration after tests and module boundaries are stable. Separate the project into:
1. Geography/data pipeline (GIS ingestion, validation, coordinate transforms, tile/chunk export).
2. World streaming (spatial chunks, LOD, culling, asset manifests).
3. Rendering/assets (PBR materials, lighting, environment, landmarks).
4. Player/vehicle controllers and physics.
5. NPC simulation (nearby full simulation, distant abstract simulation).
6. Economy/inventory/property/jobs.
7. Persistence/backend APIs and account security.
8. UI/phone/interaction.
9. Automated tests and browser-based acceptance tests.

## Immediate blockers and next steps

1. Obtain a clean GeoPackage or source PBF and validate its integrity before extracting layers.
2. Integrate the supplied 12.4 MB GLB into a controlled asset-loading pipeline, with a reproducible repository-hosted or versioned asset location and attribution.
3. Replace the tiny central-area-only runtime map with chunked GIS-derived city coverage, starting with a clearly bounded playable district.
4. Build a high-quality vertical slice: one accurate street block, one detailed enterable building, one fully controllable vehicle, one player character with both camera modes, and measured performance.
5. Only after the vertical slice passes browser tests should the project scale up the city and expand simulation systems.

## Quality and reporting policy

A feature is VERIFIED only after an automated or repeatable manual acceptance test demonstrates its behavior. A visible menu, placeholder model, or renderer setting does not count as completion. Never claim full-city coverage, photorealism, persistent cloud simulation, or production readiness without corresponding assets, data, and tests.
