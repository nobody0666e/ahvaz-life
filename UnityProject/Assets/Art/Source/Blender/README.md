# NPC vocation outfits and procedural work animation

## Runtime scripts
- `Assets/Scripts/Citizens/OccupationOutfitAnimator.cs`: selects the visible outfit root for a citizen's occupation and cross-fades configured Animator states.
- `Assets/Scripts/Citizens/ProceduralOccupationAnimation.cs`: adds lightweight procedural upper-body motion for common work activities. It does not require imported animation clips, but does require bone transforms to be assigned.
- `Assets/Scripts/Citizens/CitizenOccupationController.cs`: adapter that receives occupation and schedule-state updates, then coordinates the outfit and procedural animation components.
- `Assets/Scripts/Citizens/CitizenDailySchedule.cs`: evaluates a configurable 24-hour timetable, applies the active occupation/activity, and raises a destination-change event for a separate movement system.\n- `Assets/Scripts/Citizens/CitizenNavMeshDestinationFollower.cs`: listens for schedule destination changes and asks a Unity `NavMeshAgent` to follow the selected Transform.

## Setup in Unity
1. Import the Blender source through Blender export to FBX. Inspect the file first; do not assume it contains a compatible rig or animation actions.
2. Create an NPC prefab with a consistent humanoid skeleton.
3. Add outfit meshes as children. If outfits are skinned meshes, ensure their bones and bind pose match the NPC skeleton.
4. Add `OccupationOutfitAnimator` and assign the Animator and each occupation's outfit root.
5. Add `ProceduralOccupationAnimation`. Assign left/right upper arms, forearms, and optionally head from the NPC rig.
6. Add `CitizenOccupationController` to the same NPC object and assign (or allow it to find) the two presentation components.
7. From the citizen/job schedule, call `ApplySchedule(occupation, activityState)`, or call `SetOccupation` and `SetActivity` when those values change separately.
8. Keep the job and schedule as the source of truth; the occupation controller only updates visual presentation.
9. Add `CitizenDailySchedule` to the NPC, assign its occupation controller and home destination, then add timetable entries in the Inspector. Times are minutes after midnight (e.g. 08:30 = 510, 17:00 = 1020).
10. Connect `DestinationChanged` to the NPC movement/navigation component. The schedule requests a destination but does not move the NPC by itself.
11. Call `EvaluateTime(minuteOfDay)` when the city simulation clock advances to a new minute. Do not call it every rendered frame.

## Motion mapping
- Police, teacher and office worker: choose a suitable idle/gesture or typing behavior.
- Medical: `MedicalWork`
- Shopkeeper: `CashierWork`
- Construction: `ConstructionWork`
- Driver: `Driving`
- General cleaning role: `Sweeping`

The procedural motions are generic placeholders. For production-quality character animation, replace or blend them with licensed, rig-compatible animation clips.

The occupation controller currently maps Medical, Shopkeeper, Construction, Teacher, Driver and OfficeWorker to the closest available procedural motion. Police and Unemployed currently use the idle motion because no dedicated police action exists yet.

## Daily schedule behavior
- Entries use a start-inclusive, end-exclusive interval.
- Overnight intervals are supported (for example 22:00 to 06:00).
- If entries overlap, the first matching entry in the Inspector list wins; keep schedules non-overlapping.
- When no entry matches, the citizen switches to the configured default occupation, OffDuty state, and home destination.
- The movement system remains separate. `CitizenNavMeshDestinationFollower` is a first-pass local NavMesh adapter: it can follow reachable positions over a baked NavMesh, but it does not yet route on the real OSM road graph, select sidewalks, cross streets safely, or understand traffic and pedestrian rules.

## Important validation status
The repository contains the original `Vocations and Uniforms.blend` source (about 12 MB), but it has not been exported or imported into Unity in this environment. The repository currently has no confirmed Unity project root configuration (`Packages/manifest.json` and `ProjectSettings/ProjectVersion.txt` were not found under `UnityProject/`). No Unity Editor, baked NavMesh, Animator Controller, NPC prefab, or in-game runtime test is available here. The scripts are committed integration code, not a claim that the actual clothing asset is already visible in a playable build.
