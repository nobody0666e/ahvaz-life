// Local fallback avatar rig. Keeps the 3D world playable if the optional Anima CDN is unavailable.
export function createHumanoid(profile = {}) {
  const T = globalThis.THREE;
  if (!T) throw new Error('Three.js must be initialized before creating a humanoid.');
  const height = Math.max(0.9, Math.min(2.2, Number(profile.height) || 1.72));
  const build = Math.max(0.65, Math.min(1.45, Number(profile.build) || 1));
  const root = new T.Group();
  root.name = 'AHVAZ_FALLBACK_HUMANOID';
  const skin = new T.MeshStandardMaterial({ color: profile.bodyType === 'feminine' ? 0xb98268 : 0xc28e70, roughness: 0.86 });
  const clothes = new T.MeshStandardMaterial({ color: 0x315b78, roughness: 0.9 });
  const trousers = new T.MeshStandardMaterial({ color: 0x263746, roughness: 0.92 });
  const shoes = new T.MeshStandardMaterial({ color: 0x171c22, roughness: 0.95 });
  const hair = new T.MeshStandardMaterial({ color: 0x292321, roughness: 1 });
  const sphere = (radius, material, x, y, z) => {
    const mesh = new T.Mesh(new T.SphereGeometry(radius, 12, 10), material);
    mesh.position.set(x, y, z); mesh.castShadow = true; root.add(mesh); return mesh;
  };
  const h = height;
  const torso = new T.Mesh(new T.BoxGeometry(0.34 * build, h * 0.29, 0.19 * build), clothes);
  torso.position.y = h * 0.65; torso.castShadow = true; root.add(torso);
  const pelvis = new T.Mesh(new T.BoxGeometry(0.29 * build, h * 0.12, 0.19 * build), trousers);
  pelvis.position.y = h * 0.445; pelvis.castShadow = true; root.add(pelvis);
  sphere(h * 0.078, skin, 0, h * 0.875, 0);
  const hairCap = new T.Mesh(new T.SphereGeometry(h * 0.081, 12, 8, 0, Math.PI * 2, 0, Math.PI * 0.55), hair);
  hairCap.position.y = h * 0.89; root.add(hairCap);
  const limb = (length, radius, material) => {
    const pivot = new T.Group();
    const mesh = new T.Mesh(new T.CylinderGeometry(radius * 0.78, radius, length, 8), material);
    mesh.position.y = -length / 2; mesh.castShadow = true; pivot.add(mesh);
    return { pivot, length };
  };
  const legLength = h * 0.39, armLength = h * 0.31;
  const leftLeg = limb(legLength, 0.065 * build, trousers);
  const rightLeg = limb(legLength, 0.065 * build, trousers);
  leftLeg.pivot.position.set(-0.085 * build, h * 0.43, 0);
  rightLeg.pivot.position.set(0.085 * build, h * 0.43, 0);
  root.add(leftLeg.pivot, rightLeg.pivot);
  const leftArm = limb(armLength, 0.047, clothes);
  const rightArm = limb(armLength, 0.047, clothes);
  leftArm.pivot.position.set(-0.215 * build, h * 0.77, 0);
  rightArm.pivot.position.set(0.215 * build, h * 0.77, 0);
  root.add(leftArm.pivot, rightArm.pivot);
  const footGeometry = new T.BoxGeometry(0.105, 0.065, 0.19);
  for (const [x, z] of [[-0.085 * build, 0.035], [0.085 * build, 0.035]]) {
    const foot = new T.Mesh(footGeometry, shoes);
    foot.position.set(x, 0.035, z); foot.castShadow = true; root.add(foot);
  }
  return { object: root, joints: { leftLeg: leftLeg.pivot, rightLeg: rightLeg.pivot, leftArm: leftArm.pivot, rightArm: rightArm.pivot }, height: h };
}

export class Locomotion {
  constructor(rig) { this.rig = rig; this.phase = 0; }
  update(dt, velocity) {
    const joints = this.rig?.joints;
    if (!joints) return;
    const speed = Math.hypot(Number(velocity?.x) || 0, Number(velocity?.z) || 0);
    if (speed < 0.035) {
      for (const joint of Object.values(joints)) joint.rotation.x *= 0.78;
      return;
    }
    this.phase += Math.min(0.06, Math.max(0, dt || 0)) * Math.min(speed, 5) * 4.2;
    const swing = Math.sin(this.phase) * Math.min(0.58, 0.12 + speed * 0.12);
    joints.leftLeg.rotation.x = swing;
    joints.rightLeg.rotation.x = -swing;
    joints.leftArm.rotation.x = -swing * 0.72;
    joints.rightArm.rotation.x = swing * 0.72;
  }
}
