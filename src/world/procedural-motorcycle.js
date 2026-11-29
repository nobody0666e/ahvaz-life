// Original procedural motorcycle assembled from primitive geometry. No third-party game assets are reused.
export function createProceduralMotorcycle(THREE) {
  const bike = new THREE.Group();
  bike.name = 'AHVAZ_LIFE_PROCEDURAL_MOTORCYCLE';
  const frame = new THREE.MeshStandardMaterial({ color: 0xb51f2b, metalness: 0.62, roughness: 0.34 });
  const dark = new THREE.MeshStandardMaterial({ color: 0x171b20, metalness: 0.25, roughness: 0.72 });
  const metal = new THREE.MeshStandardMaterial({ color: 0x9ca8b1, metalness: 0.82, roughness: 0.28 });
  const rubber = new THREE.MeshStandardMaterial({ color: 0x101214, roughness: 0.92 });
  const addBox = (w,h,d,x,y,z,material=frame) => {
    const mesh = new THREE.Mesh(new THREE.BoxGeometry(w,h,d), material);
    mesh.position.set(x,y,z); mesh.castShadow = true; mesh.receiveShadow = true; bike.add(mesh); return mesh;
  };
  const addRod = (a,b,radius,material=metal) => {
    const start = new THREE.Vector3(...a), end = new THREE.Vector3(...b);
    const delta = end.clone().sub(start);
    const mesh = new THREE.Mesh(new THREE.CylinderGeometry(radius,radius,delta.length(),8),material);
    mesh.position.copy(start).add(end).multiplyScalar(.5);
    mesh.quaternion.setFromUnitVectors(new THREE.Vector3(0,1,0),delta.normalize());
    mesh.castShadow = true; bike.add(mesh); return mesh;
  };
  for (const z of [-.95,.95]) {
    const wheel = new THREE.Mesh(new THREE.CylinderGeometry(.43,.43,.16,18),rubber);
    wheel.rotation.z = Math.PI/2; wheel.position.set(0,.48,z); wheel.castShadow = true; bike.add(wheel);
    const hub = new THREE.Mesh(new THREE.CylinderGeometry(.13,.13,.19,12),metal);
    hub.rotation.z = Math.PI/2; hub.position.copy(wheel.position); bike.add(hub);
  }
  addRod([0,.5,-.95],[0,1.08,-.28],.055,metal);
  addRod([0,.5,.95],[0,1.05,.25],.055,metal);
  addRod([0,1.05,-.28],[0,.66,.48],.075,frame);
  addRod([0,.66,.48],[0,.52,-.72],.06,frame);
  addBox(.48,.35,.72,0,1.12,-.05,frame);
  addBox(.42,.18,.68,0,1.42,.5,dark);
  addBox(.34,.13,.34,0,1.55,-.52,metal);
  addRod([-.42,1.18,-.34],[.42,1.18,-.34],.035,metal);
  addRod([0,1.18,-.34],[0,1.02,-.52],.035,dark);
  addBox(.1,.12,.12,-.24,.98,.72,metal);
  addBox(.1,.12,.12,.24,.98,.72,metal);
  bike.position.y = 0;
  bike.visible = false;
  return bike;
}
