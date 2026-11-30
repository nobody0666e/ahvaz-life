# Occupation uniforms and animation setup

The source Blender file currently tracked in this repository is:
`Assets/Art/Environment/Buildings/Vocations and Uniforms.blend`

It is a source asset, not a Unity-ready runtime model. The Unity scaffold currently has no generated Unity project settings, scenes, prefabs, or configured Animator Controller, so this feature is supplied as an integration component and still needs in-Editor asset setup.

## Runtime component

Attach `OccupationOutfitAnimator` to an NPC root. Assign:
- The NPC's Animator.
- One outfit root GameObject per occupation.
- The exact Animator state names for each outfit's idle and work animations.

The component activates only the selected outfit root and cross-fades the Animator to the configured state. The NPC job system can call `SetOccupation(...)` when the citizen's occupation changes, and call `PlayWorkAnimation()` / `PlayIdleAnimation()` as its schedule changes.

## Required asset preparation

1. Open the Blender source in Blender and inspect its collections, meshes, armature, materials, and actions.
2. Export each usable character/outfit to FBX with its required armature and textures. Do not assume the source contains animation clips until its Actions/NLA tracks have been inspected.
3. Ensure outfit meshes are skinned to the same skeleton and bind pose as the target NPC. If they are separate character rigs, retarget or re-skin them before use.
4. Import FBX files and textures into Unity. Create/configure an Animator Controller with the state names used by the component (for example `Idle` and `Work`).
5. Add the component to an NPC prefab, assign the outfit roots, then test transitions in Play Mode.

## Current limitations

- The Blender source has not been opened or exported by Unity/Blender in this environment.
- No outfit mesh, rig, animation clip, Animator Controller, or NPC prefab has yet been wired in a Unity Editor.
- The component is not proof of a playable in-game implementation until those assets are imported and tested in Unity.
