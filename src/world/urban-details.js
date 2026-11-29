// City street furniture is now generated from OSM features in ahvaz-osm-world.js.
// Deliberately do not create a second, invented grid of streets, kiosks or shopfronts here.
export function createUrbanDetails(THREE, scene) {
  const group = new THREE.Group();
  group.name = 'AhvazOsmDrivenUrbanDetails';
  scene.add(group);
  return group;
}
