# AHVAZ LIFE Unity Project

This folder is the target Unity project root. The migration is intentionally isolated from the existing Three.js website.

## Target
- Unity 6 LTS
- Universal Render Pipeline (URP)
- C#
- Windows and Android native targets
- Browser build evaluated separately after profiling

## Opening
Create/open this folder as a Unity project from Unity Hub using the agreed Unity 6 LTS editor and URP template. The exact editor patch and package lock should be pinned when the project is first generated in a Unity-capable environment.

## Current source
- `Assets/Scripts/World/GeoReference.cs`: local Ahvaz longitude/latitude to Unity X/Z conversion, with elevation mapped to Y.

## Not yet implemented
No playable Unity scene, player controller, OSM importer, vehicle, NPC, or release build exists in this scaffold yet. Those will be ported and verified in separate steps. The existing browser game remains the working reference during migration.

## Repository hygiene
Commit project source, settings, scenes, and approved assets. Do not commit generated `Library/`, `Temp/`, `Obj/`, or local build output folders.
