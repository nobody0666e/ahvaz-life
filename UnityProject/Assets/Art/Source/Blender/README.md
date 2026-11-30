# NPC vocation outfits and procedural work animation

## Runtime scripts
- `Assets/Scripts/Citizens/OccupationOutfitAnimator.cs`: selects the visible outfit root for a citizen's occupation and cross-fades configured Animator states.
- `Assets/Scripts/Citizens/ProceduralOccupationAnimation.cs`: adds lightweight procedural upper-body motion for common work activities. It does not require imported animation clips, but does require bone transforms to be assigned.

## Setup in Unity
1. Import the Blender source through Blender export to FBX. Inspect the file first; do not assume it contains a compatible rig or animation actions.
2. Create an NPC prefab with a consistent humanoid skeleton.
3. Add outfit meshes as children. If outfits are skinned meshes, ensure their bones and bind pose match the NPC skeleton.
4. Add `OccupationOutfitAnimator` and assign the Animator and each occupation's outfit root.
5. Add `ProceduralOccupationAnimation`. Assign left/right upper arms, forearms, and optionally head from the NPC rig.
6. Connect the citizen/job schedule to `SetOccupation` and `SetWorking` / `SetMotion`.

## Motion mapping
- Police, teacher and office worker: choose a suitable idle/gesture or typing behavior.
- Medical: `MedicalWork`
- Shopkeeper: `CashierWork`
- Construction: `ConstructionWork`
- Driver: `Driving`
- General cleaning role: `Sweeping`

The procedural motions are generic placeholders. For production-quality character animation, replace or blend them with licensed, rig-compatible animation clips.

## Important validation status
The repository contains the original `Vocations and Uniforms.blend` source (about 12 MB), but it has not been exported or imported into Unity in this environment. No Unity Editor, Animator Controller, NPC prefab, or in-game runtime test is available here. The scripts are committed integration code, not a claim that the actual clothing asset is already visible in a playable build.
