// Procedural city bus for AHVAZ LIFE traffic scenes.
// Local geometry keeps the bus available when external vehicle assets are offline.
export function createProceduralCityBus(THREE, options = {}) {
  if (!THREE?.Group || !THREE?.Mesh || !THREE?.BoxGeometry || !THREE?.CylinderGeometry) {
    throw new TypeError('Three.js mesh primitives are required to create the city bus.');
  }

  const group = new THREE.Group();
  const passengerDoors = [];
  group.name = 'AHVAZ_PROCEDURAL_CITY_BUS';
  const bodyMaterial = new THREE.MeshStandardMaterial({
    color: options.bodyColor ?? 0xe7d8b8, roughness: 0.72, metalness: 0.04
  });
  const lowerMaterial = new THREE.MeshStandardMaterial({ color: 0x315e69, roughness: 0.68, metalness: 0.08 });
  const glassMaterial = new THREE.MeshStandardMaterial({
    color: 0x385b68, roughness: 0.2, metalness: 0.12, transparent: true, opacity: 0.88
  });
  const tireMaterial = new THREE.MeshStandardMaterial({ color: 0x171b1e, roughness: 0.94 });
  const hubMaterial = new THREE.MeshStandardMaterial({ color: 0x9ca5a7, roughness: 0.42, metalness: 0.68 });
  const lightMaterial = new THREE.MeshStandardMaterial({
    color: 0xffe6a8, emissive: 0xffc15c, emissiveIntensity: 0.45
  });
  const redLightMaterial = new THREE.MeshStandardMaterial({
    color: 0xb8342c, emissive: 0x4b0907, emissiveIntensity: 0.18
  });

  function addBox(name, width, height, depth, x, y, z, material) {
    const mesh = new THREE.Mesh(new THREE.BoxGeometry(width, height, depth), material);
    mesh.name = name;
    mesh.position.set(x, y, z);
    mesh.castShadow = true;
    mesh.receiveShadow = true;
    group.add(mesh);
    return mesh;
  }

  addBox('BUS_LOWER_BODY', 2.48, 1.12, 9.35, 0, 1.18, 0, lowerMaterial);
  // Keep the passenger cabin open behind the glazing: solid side slabs would
  // hide every seat and rider from the camera.
  addBox('BUS_FRONT_UPPER_PANEL', 2.4, 1.42, 0.18, 0, 2.43, 4.32, bodyMaterial);
  addBox('BUS_REAR_UPPER_PANEL', 2.4, 1.42, 0.18, 0, 2.43, -4.36, bodyMaterial);
  addBox('BUS_ROOF', 2.42, 0.13, 8.92, 0, 3.21, -0.02, bodyMaterial);
  for (const side of [-1, 1]) {
    addBox('BUS_WINDOW_SILL_' + side, 0.12, 0.22, 8.55, side * 1.16, 1.86, -0.02, bodyMaterial);
    addBox('BUS_WINDOW_HEADER_' + side, 0.12, 0.18, 8.55, side * 1.16, 3.06, -0.02, bodyMaterial);
    for (let index = 0; index < 6; index++) {
      addBox('BUS_WINDOW_PILLAR_' + side + '_' + index, 0.12, 1.05, 0.13,
        side * 1.16, 2.48, -3.79 + index * 1.3, bodyMaterial);
    }
  }
  addBox('BUS_FRONT_WINDSHIELD', 2.08, 0.98, 0.055, 0, 2.58, 4.405, glassMaterial);
  addBox('BUS_REAR_GLASS', 1.72, 0.72, 0.055, 0, 2.52, -4.43, glassMaterial);

  for (const side of [-1, 1]) {
    const x = side * 1.222;
    for (let index = 0; index < 7; index++) {
      const z = -3.25 + index * 1.08;
      addBox('BUS_SIDE_WINDOW_' + side + '_' + index, 0.045, 0.83, 0.88, x, 2.57, z, glassMaterial);
    }
    // Rotate the door around its forward edge, not its center.
    // The pivot stays fixed to the body while the glass panel swings outward.
    const passengerDoor = new THREE.Group();
    passengerDoor.name = 'BUS_PASSENGER_DOOR_' + side;
    passengerDoor.position.set(side * 1.247, 1.94, 3.83);
    passengerDoor.userData.openAngle = -side * 0.92;
    const doorPanel = new THREE.Mesh(new THREE.BoxGeometry(0.055, 1.12, 0.92), glassMaterial);
    doorPanel.name = 'BUS_PASSENGER_DOOR_PANEL_' + side;
    doorPanel.position.set(0, 0, -0.46);
    doorPanel.castShadow = true;
    doorPanel.receiveShadow = true;
    passengerDoor.add(doorPanel);
    group.add(passengerDoor);
    passengerDoors.push(passengerDoor);
    addBox('BUS_SIDE_STRIPE_' + side, 0.035, 0.16, 8.7, side * 1.255, 1.56, -0.05, bodyMaterial);
    const mirror = addBox('BUS_MIRROR_' + side, 0.12, 0.14, 0.36, side * 1.42, 2.82, 4.0, lowerMaterial);
    mirror.castShadow = false;
  }

  const wheelGeometry = new THREE.CylinderGeometry(0.47, 0.47, 0.28, 14);
  const hubGeometry = new THREE.CylinderGeometry(0.22, 0.22, 0.3, 12);
  for (const x of [-1.25, 1.25]) {
    for (const z of [-3.15, 3.15]) {
      const tire = new THREE.Mesh(wheelGeometry, tireMaterial);
      tire.name = 'BUS_TIRE';
      tire.rotation.z = Math.PI / 2;
      tire.position.set(x, 0.55, z);
      tire.castShadow = true;
      group.add(tire);
      const hub = new THREE.Mesh(hubGeometry, hubMaterial);
      hub.name = 'BUS_WHEEL_HUB';
      hub.rotation.z = Math.PI / 2;
      hub.position.set(x + (x < 0 ? -0.015 : 0.015), 0.55, z);
      group.add(hub);
    }
  }

  for (const x of [-0.82, 0.82]) {
    addBox('BUS_HEADLIGHT', 0.38, 0.2, 0.07, x, 1.58, 4.72, lightMaterial);
    addBox('BUS_TAILLIGHT', 0.32, 0.36, 0.07, x, 1.58, -4.72, redLightMaterial);
  }
  addBox('BUS_FRONT_BUMPER', 2.35, 0.18, 0.18, 0, 0.72, 4.73, hubMaterial);
  addBox('BUS_REAR_BUMPER', 2.35, 0.18, 0.18, 0, 0.72, -4.73, hubMaterial);

  const seatMaterial = new THREE.MeshStandardMaterial({ color: 0x536d65, roughness: 0.88 });
  const passengerMaterial = new THREE.MeshStandardMaterial({ color: 0x35434a, roughness: 0.92 });
  const skinMaterial = new THREE.MeshStandardMaterial({ color: 0xc58e68, roughness: 0.9 });
  // Two compact seat banks leave a central aisle and keep riders visible
  // through the side windows without adding a heavy character rig.
  for (const side of [-1, 1]) {
    for (let row = 0; row < 6; row++) {
      const z = -2.85 + row * 1.08;
      addBox('BUS_PASSENGER_SEAT_' + side + '_' + row, 0.58, 0.48, 0.62,
        side * 0.66, 1.93, z, seatMaterial);
      addBox('BUS_PASSENGER_SEAT_BACK_' + side + '_' + row, 0.58, 0.58, 0.12,
        side * 0.66, 2.36, z - 0.24, seatMaterial);
    }
  }
  const passengerVisuals = [];
  for (let index = 0; index < 30; index++) {
    const rider = new THREE.Group();
    rider.name = 'BUS_PASSENGER_VISUAL_' + index;
    const seated = index < 12;
    // The first twelve proxies occupy the actual two seat banks. Remaining
    // proxies stand in the aisle, with compact spacing along the cabin.
    const x = seated ? (index % 2 === 0 ? -0.66 : 0.66) : 0;
    const z = seated
      ? -2.85 + Math.floor(index / 2) * 1.08
      : -3.55 + (index - 12) * 0.41;
    rider.position.set(x, 0, z);
    const torso = new THREE.Mesh(new THREE.BoxGeometry(0.34, seated ? 0.42 : 0.52, 0.26), passengerMaterial);
    torso.name = 'BUS_PASSENGER_TORSO';
    torso.position.set(0, seated ? 2.25 : 2.38, 0.02);
    const head = new THREE.Mesh(new THREE.BoxGeometry(0.22, 0.24, 0.22), skinMaterial);
    head.name = 'BUS_PASSENGER_HEAD';
    head.position.set(0, seated ? 2.56 : 2.78, 0.02);
    rider.add(torso, head);
    rider.userData = { slotIndex: index, pose: seated ? 'seated' : 'standing', citizen: null, citizenId: null };
    rider.visible = false;
    group.add(rider);
    passengerVisuals.push(rider);
  }

  group.userData = {
    vehicleType: 'city-bus',
    procedural: true,
    lengthMeters: 9.5,
    widthMeters: 2.5,
    heightMeters: 3.35,
    passengerCapacity: 30,
    passengerCount: 0,
    visiblePassengerCount: 0,
    passengers: [],
    passengerDoors,
    passengerVisuals,
    doorState: 'closed'
  };
  return group;
}
