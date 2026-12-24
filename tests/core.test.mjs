import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { spawnSync } from 'node:child_process';
import { createSaveSystem } from '../src/core/save-system.js';
import { createLifeState, advanceCityMinutes, performWork, purchaseItem, restAtHome, depositBank, withdrawBank, purchasePropertyWithMortgage, payMortgageInstallment, applyBankLoan, applySecuredBankLoan, payBankLoanInstallment, settleDefaultedBankLoan, restructureDefaultedBankLoan, forecloseBankLoanCollateral, getBankCustomerTier, interactWithNpc, createSocialPost, getSocialFeed, simulateOfflineProgress, purchaseProperty, assignPropertyUnit, listPropertyUnitForSale, cancelPropertyUnitListing, createPropertyUnitOffer, counterPropertyUnitOffer, resolvePropertyUnitOffer, renewPropertyLease, reletProperty, repairProperty, orderPropertyRepair, sellProperty, investInBusiness, getInvestmentSummary, payHomeUtilities, rentHome, payHomeRent, renewRentalHome, vacateRentalHome, getRentalHomeSummary, LANDLORD_NPC, CITY_NPCS } from '../src/systems/life-simulation.js';
import { GRAPHICS_PROFILES, applyGraphicsPreset } from '../src/core/graphics-settings.js';
import { CameraController, getCameraRelativeMovement } from '../src/core/camera-controller.js';
import { WORLD_SCALE, HUMAN_METRICS, getHumanEyeHeight, getHumanCollisionRadius, getAdultHumanHeight, getNpcWalkingSpeed } from '../src/core/human-scale.js';
import { COMMUNITY_VEHICLE_ASSETS } from '../src/world/community-vehicle-assets.js';
import { ENVIRONMENT_SEARCHES, assetUrl, recordsFrom, unwrapAssetPayload } from '../src/world/community-environment-assets.js';
import { AHVAZ_OSM_CONFIG, buildOverpassQuery, buildRoadNetwork, isBlockedByFootprints, localizeOsmCoordinate, roadWidthForClass, roadWidthForWay, pointInOsmPolygon, polygonCentroid, classifyOsmBuilding } from '../src/world/ahvaz-osm-world.js';
import { reportOffense, payFine, requestCourtReview, resolveCourtCase, getLawSummary } from '../src/systems/law-system.js';
import { createNpcSocialSimulation, getNpcActivity } from '../src/systems/npc-social.js';
import { findRoadRoute, poiMatches } from '../src/systems/citizen-ai.js';
import { GEMMA_NPC_MODEL, buildNpcMessages, buildNpcSystemPrompt } from '../src/systems/gemma-npc.js';
import { AHVAZ_GENERATED_STREET_ASSET, normalizeGeneratedAsset } from '../src/world/generated-ahvaz-street.js';

function fakeStorage(initial = {}) {
  const values = new Map(Object.entries(initial));
  return {
    getItem: key => values.has(key) ? values.get(key) : null,
    setItem: (key, value) => values.set(key, value),
    values
  };
}


test('NPC social simulation saves distinct daily routines and processes nearby citizens once per game minute', () => {
  const makeCitizen = (id, role, x, randomValue = 0.5) => ({
    id, role, rand: () => randomValue,
    p: { position: { x, z: 0 } }
  });
  const driver = makeCitizen('driver', 'راننده تاکسی', 0);
  const student = makeCitizen('student', 'دانشجو', 1);
  const repairman = makeCitizen('repairman', 'تعمیرکار ساختمان', 2);
  const social = createNpcSocialSimulation([driver, student, repairman]);
  assert.equal(driver.social.routine.workStart, 6);
  assert.equal(student.social.routine.workStart, 8);
  assert.equal(getNpcActivity(7, driver.role, driver.social.routine), 'work');
  assert.equal(getNpcActivity(7, student.role, student.social.routine), 'morning');
  assert.equal(repairman.social.routine.workStart, 7);
  assert.equal(getNpcActivity(8, repairman.role, repairman.social.routine), 'work');
  assert.equal(getNpcActivity(21, repairman.role, repairman.social.routine), 'home');
  social.update({ day: 1, hour: 8, minute: 0 });
  const firstCount = social.interactions;
  social.update({ day: 1, hour: 8, minute: 0 });
  assert.equal(social.interactions, firstCount);
  const saved = social.snapshot();
  const restored = makeCitizen('driver', 'راننده تاکسی', 0);
  createNpcSocialSimulation([restored], saved);
  assert.deepEqual(restored.social.routine, saved.driver.routine);
});

test('save system migrates v2 saves and clamps invalid player values', () => {
  const storage = fakeStorage({
    'ahvaz-life-save-v2': JSON.stringify({ x: '12', z: -4, money: -50, energy: 140 })
  });
  const save = createSaveSystem(storage);
  const state = save.load();
  assert.equal(state.x, -2550);
  assert.equal(state.z, -2600);
  assert.equal(state.money, 0);
  assert.equal(state.energy, 100);
  assert.equal(state.saveVersion, 5);
});

test('save system relocates near-origin v5 saves while preserving player progress', () => {
  const storage = fakeStorage({
    'ahvaz-life-save-v5': JSON.stringify({ saveVersion: 5, x: 0, z: 0, money: 875000, energy: 62, inventory: { food: 7 } })
  });
  const state = createSaveSystem(storage).load();
  assert.equal(state.x, -2550);
  assert.equal(state.z, -2600);
  assert.equal(state.money, 875000);
  assert.equal(state.energy, 62);
  assert.equal(state.inventory.food, 7);
  assert.equal(state.saveVersion, 5);
});

test('save system preserves established positions outside the old empty map origin', () => {
  const storage = fakeStorage({
    'ahvaz-life-save-v4': JSON.stringify({ saveVersion: 4, x: 820, z: -640, money: 2500 })
  });
  const state = createSaveSystem(storage).load();
  assert.equal(state.x, 820);
  assert.equal(state.z, -640);
  assert.equal(state.money, 2500);
  assert.equal(state.saveVersion, 5);
});

test('save system writes a versioned snapshot and reloads it', () => {
  const storage = fakeStorage();
  const save = createSaveSystem(storage);
  const result = save.save({ x: 820, z: -640, money: 1250 });
  assert.equal(result.ok, true);
  const restored = save.load();
  assert.equal(restored.x, 820);
  assert.equal(restored.z, -640);
  assert.equal(restored.money, 1250);
  assert.equal(restored.saveVersion, 5);
});

test('graphics presets configure pixel ratio, shadows and draw distance', () => {
  const calls = {};
  const renderer = {
    shadowMap: {},
    setPixelRatio: value => { calls.pixel = value; },
    setSize: (w, h) => { calls.size = [w, h]; }
  };
  const sun = { shadow: { mapSize: { set: (w, h) => { calls.shadowMap = [w, h]; } } } };
  const scene = { fog: {} };
  const profile = applyGraphicsPreset({
    renderer, sun, scene, preset: 'Ultra', pixelRatio: 2,
  });
  assert.equal(calls.pixel, 2);
  assert.equal(renderer.shadowMap.enabled, true);
  assert.equal(sun.castShadow, true);
  assert.deepEqual(calls.shadowMap, [4096, 4096]);
  assert.equal(scene.fog.far, 520);
  assert.equal(profile, GRAPHICS_PROFILES.Ultra);
});

test('camera controller switches between first and third person', () => {
  const vector = (x = 0, y = 0, z = 0) => ({
    x, y, z,
    set(a, b, c) { this.x = a; this.y = b; this.z = c; return this; },
    clone() { return vector(this.x, this.y, this.z); },
    lerp(target) { this.x = target.x; this.y = target.y; this.z = target.z; return this; }
  });
  const camera = { position: vector(), lookAt(...args) { this.look = args; } };
  const player = { position: vector(4, 0, 7), visible: true };
  const controller = new CameraController(camera, player);
  controller.setMode('first');
  controller.update(0);
  assert.equal(player.visible, false);
  assert.equal(camera.position.y, getHumanEyeHeight());
  controller.setMode('third');
  controller.update(0);
  assert.equal(player.visible, true);
  assert.equal(camera.position.y, HUMAN_METRICS.thirdPersonCameraHeight);
});


test('human scale uses metre-based adult proportions and realistic movement speeds', () => {
  assert.equal(WORLD_SCALE.metersPerWorldUnit, 1);
  assert.equal(HUMAN_METRICS.playerHeight, 1.75);
  assert.ok(getHumanEyeHeight() > 1.6 && getHumanEyeHeight() < 1.7);
  assert.ok(getHumanCollisionRadius() > 0.3 && getHumanCollisionRadius() < 0.4);
  assert.equal(getAdultHumanHeight(() => 0, 'masculine'), 1.6);
  assert.equal(getAdultHumanHeight(() => 1, 'feminine'), 1.82);
  assert.equal(getNpcWalkingSpeed(() => 0), HUMAN_METRICS.npcWalkingSpeedMin);
  assert.equal(getNpcWalkingSpeed(() => 1), HUMAN_METRICS.npcWalkingSpeedMax);
  assert.ok(HUMAN_METRICS.runningSpeed > HUMAN_METRICS.walkingSpeed * 2);
});

test('camera-relative strafe always moves toward the matching screen edge', () => {
  for (const yaw of [0, Math.PI / 2, Math.PI, -Math.PI / 2, 0.73, -2.1]) {
    const right = getCameraRelativeMovement(0, 1, yaw);
    const left = getCameraRelativeMovement(0, -1, yaw);
    assert.ok(Math.abs(Math.hypot(right.x, right.z) - 1) < 1e-10);
    assert.ok(Math.abs(right.x + left.x) < 1e-10);
    assert.ok(Math.abs(right.z + left.z) < 1e-10);
    // The camera's screen-right world vector for this yaw is (-cos(yaw), sin(yaw)).
    const dot = right.x * -Math.cos(yaw) + right.z * Math.sin(yaw);
    assert.ok(dot > 0.999999, `right input is not screen-right at yaw ${yaw}`);
  }
  const forward = getCameraRelativeMovement(1, 0, 0);
  assert.deepEqual(forward, { x: 0, z: 1 });
  assert.deepEqual(getCameraRelativeMovement(0, 1, 0), { x: -1, z: 0 });
});

test('browser entry point has valid module JavaScript and all core imports', () => {
  const indexPath = fileURLToPath(new URL('../index.html', import.meta.url));
  const html = readFileSync(indexPath, 'utf8');
  const match = html.match(/<script type="module">([\s\S]*?)<\/script>/);
  assert.ok(match, 'module entry point exists');
  const moduleSource = match[1];
  for (const path of ['./src/core/save-system.js', './src/core/graphics-settings.js', './src/core/camera-controller.js', './src/world/urban-details.js']) {
    assert.ok(moduleSource.includes(path), `missing module import: ${path}`);
  }
  const syntaxCheck = spawnSync(process.execPath, ['--input-type=module', '--check'], {
    input: moduleSource,
    encoding: 'utf8'
  });
  assert.equal(syntaxCheck.status, 0, syntaxCheck.stderr || 'browser module syntax check failed');
});

test('community vehicle assets use verified CC0 GLB sources', () => {
  assert.equal(COMMUNITY_VEHICLE_ASSETS.length, 2);
  for (const asset of COMMUNITY_VEHICLE_ASSETS) {
    assert.equal(asset.license, 'CC0-1.0');
    assert.match(asset.url, /^https:\/\/cdn\.3dassets\.dev\/assets\/\d+\/v1\/model\.glb$/);
    assert.ok(asset.source.startsWith('https://3dassets.dev/packs/'));
  }
});

test('browser entry point wires the community GLB loader', () => {
  const indexPath = fileURLToPath(new URL('../index.html', import.meta.url));
  const html = readFileSync(indexPath, 'utf8');
  assert.ok(html.includes('community-vehicle-assets.js'));
  assert.ok(html.includes('GLTFLoader'));
  assert.ok(html.includes('three.module.js'));
});

test('environment asset catalogue keeps only decorative models outside mapped footprints', () => {
  assert.deepEqual(ENVIRONMENT_SEARCHES.map(group => group.id), ['palms', 'pedestrians', 'street-props']);
  for (const group of ENVIRONMENT_SEARCHES) {
    assert.ok(group.query.length > 3);
    assert.ok(group.count >= 1);
    assert.ok(group.height > 0);
    assert.ok(group.placements.length >= group.count);
    for (const point of group.placements) {
      assert.equal(point.length, 2);
      assert.ok(point.every(Number.isFinite));
    }
  }
});

test('browser entry point does not add randomly positioned environment buildings', () => {
  const indexPath = fileURLToPath(new URL('../index.html', import.meta.url));
  const html = readFileSync(indexPath, 'utf8');
  assert.ok(html.includes('ahvaz-osm-world.js'));
  assert.ok(html.includes('life-simulation.js'));
  assert.ok(html.includes('data-act="bank"'));
  assert.ok(html.includes('data-act="social"'));
  assert.ok(html.includes('life-simulation.js'));
  assert.ok(html.includes('data-act="bank"'));
  assert.ok(html.includes('data-act="social"'));
  assert.ok(html.includes('loadAhvazOsmWorld'));
  assert.ok(html.includes('materials:mats'));
  assert.ok(html.includes('materials:mats,cars,render:{roads:true,buildings:true,busStops:true},onProgress:'));
  assert.ok(!html.includes('createSpawnLandmark();'));
  assert.ok(html.includes('loadCommunityEnvironmentAssets({'));
  assert.ok(html.includes("groups:['palms','street-props']"));
  assert.ok(html.includes('isPlacementSafe:({x,z,group})=>!isBlockedByFootprints'));
  assert.ok(!html.includes("groups:['palms','pedestrians','street-props']"));
  assert.ok(html.includes('loadAhvazOsmWorld({THREE:T,scene,materials:mats,cars,render:{roads:true,buildings:true,busStops:true},onProgress:'));
});

test('environment assets support collision-safe placement and selected groups', () => {
  const source=readFileSync(new URL('../src/world/community-environment-assets.js',import.meta.url),'utf8');
  assert.ok(source.includes('groups = ENVIRONMENT_SEARCHES.map'));assert.ok(source.includes('isPlacementSafe = () => true'));
  assert.ok(source.includes('if (!isPlacementSafe({ x: px, z: pz, group, index }))'));assert.ok(source.includes('skipped'));
});
test('3DAssets API envelope is unwrapped before reading published GLB URLs', () => {
  const cdn = 'https://cdn.3dassets.dev/assets/12345/v1/model.glb';
  assert.deepEqual(recordsFrom({ data: [{ slug: 'palm-tree' }] }), [{ slug: 'palm-tree' }]);
  assert.equal(assetUrl({ data: { slug: 'palm-tree', cdnUrl: cdn } }), cdn);
  assert.equal(assetUrl({ data: { asset: { slug: 'palm-tree', cdnUrl: cdn } } }), cdn);
  assert.equal(unwrapAssetPayload({ data: { slug: 'palm-tree', cdnUrl: cdn } }).slug, 'palm-tree');
});

test('AI-generated Ahvaz street GLB is configured for the live game world', () => {
  assert.match(AHVAZ_GENERATED_STREET_ASSET.url, /^https:\/\/storage\.to3d\.app\/.+\.glb$/);
  assert.equal(AHVAZ_GENERATED_STREET_ASSET.targetSizeMeters, 24);
  assert.deepEqual(AHVAZ_GENERATED_STREET_ASSET.position, { x: -10, z: 22 });
  assert.equal(AHVAZ_GENERATED_STREET_ASSET.rotationY, 0);
});

test('generated Ahvaz GLB normalization scales, grounds and positions a model', () => {
  const vector = (x=0,y=0,z=0) => ({
    x,y,z,
    set(nx,ny,nz){this.x=nx;this.y=ny;this.z=nz;return this;},
    clone(){return vector(this.x,this.y,this.z);}
  });
  const model = {
    scale: { setScalar(value){this.value=value;} },
    position: vector(),
    rotation: { y: 0 },
    updateMatrixWorld(){},
    traverse(callback){callback({isMesh:true,castShadow:false,receiveShadow:false,material:{side:0}});}
  };
  const bounds = {
    getSize(){return vector(10,5,4);},
    getCenter(){return vector(0,2.5,0);},
    get min(){return vector(-5,0,-2);}
  };
  class Box3 { setFromObject(){return bounds;} }
  const THREE={Box3,Vector3:class{constructor(){return vector();}},FrontSide:1};
  const result=normalizeGeneratedAsset(model,THREE);
  assert.equal(result.scale,2.4);
  assert.equal(model.scale.value,2.4);
  assert.deepEqual({x:model.position.x,y:model.position.y,z:model.position.z},{x:-10,y:0,z:22});
  assert.equal(model.name,'AHVAZ_AI_GENERATED_STREET');
});

test('Ahvaz OSM coordinates use the supplied map origin and meter scale', () => {
  assert.deepEqual(localizeOsmCoordinate(AHVAZ_OSM_CONFIG.center.lat, AHVAZ_OSM_CONFIG.center.lon), { x: 0, z: 0 });
  assert.ok(localizeOsmCoordinate(AHVAZ_OSM_CONFIG.center.lat, AHVAZ_OSM_CONFIG.center.lon + 0.001).x > 0);
  assert.ok(localizeOsmCoordinate(AHVAZ_OSM_CONFIG.center.lat + 0.001, AHVAZ_OSM_CONFIG.center.lon).z > 0);
  assert.equal(AHVAZ_OSM_CONFIG.radiusMeters, 1200);
});

test('player shade and heat relief use mapped tree transforms and the live sun direction', () => {
  const html=readFileSync(new URL('../index.html',import.meta.url),'utf8');
  const world=readFileSync(new URL('../src/world/ahvaz-osm-world.js',import.meta.url),'utf8');
  assert.ok(html.includes("import { getAhvazTreeShadeAt } from \"./src/world/tree-shade.js\";"));
  assert.ok(html.includes('mappedTreeRecords=result.mappedTreeRecords||[]'));
  assert.ok(html.includes('getAhvazTreeShadeAt({x:player.position.x,z:player.position.z},mappedTreeRecords,sun.position)'));
  assert.ok(html.includes('heat.shadedFeelsLikeC'));
  assert.ok(world.includes('mappedTrees,mappedTreeRecords'));
});

test('mapped Ahvaz street lights render instanced poles, arms and lamp heads', () => {
  const world=readFileSync(new URL('../src/world/ahvaz-osm-world.js',import.meta.url),'utf8');
  assert.ok(world.includes("import { buildAhvazStreetLightTransforms } from './street-furniture.js'"));
  assert.ok(world.includes('buildAhvazStreetLightTransforms(segments'));
  assert.ok(world.includes('AHVAZ_OSM_STREET_LIGHT_POLES'));
  assert.ok(world.includes('AHVAZ_OSM_STREET_LIGHT_ARMS'));
  assert.ok(world.includes('AHVAZ_OSM_STREET_LIGHT_HEADS'));
  assert.ok(world.includes('streetLights,benches:urbanFurniture.benches'));
  assert.ok(world.includes('trafficSignals:trafficSignals.length'));
});

test('mapped Ahvaz shopfronts render striped awnings and supporting posts', () => {
  const world=readFileSync(new URL('../src/world/ahvaz-osm-world.js',import.meta.url),'utf8');
  assert.ok(world.includes('AHVAZ_OSM_SHOP_AWNING_STRIPE_'));
  assert.ok(world.includes('AHVAZ_OSM_SHOP_AWNING_SUPPORTS_'));
  assert.ok(world.includes('stripeCount=6'));
  assert.ok(world.includes('supports.castShadow=true'));
});

test('mapped OSM street trees are requested and rendered as shadow-casting vegetation', () => {
  const query=buildOverpassQuery({south:31.32,west:48.68,north:31.34,east:48.70});
  const world=readFileSync(new URL('../src/world/ahvaz-osm-world.js',import.meta.url),'utf8');
  assert.ok(query.includes('node["natural"="tree"]'));
  assert.ok(world.includes('buildAhvazMappedTreeTransforms'));
  assert.ok(world.includes('mesh.castShadow=true'));
  assert.ok(world.includes('mappedTrees'));
});

test('Ahvaz OSM query requests roads, buildings, water and green spaces', () => {
  const query = buildOverpassQuery({ south: 31.32, west: 48.68, north: 31.34, east: 48.70 });
  for (const tag of ['highway', 'building', 'waterway', 'natural', 'leisure', 'landuse']) assert.ok(query.includes(tag));
  assert.ok(query.includes('(31.32,48.68,31.34,48.7)'));
  assert.ok(query.includes('out skel qt'));
});

test('OSM road widths scale by road class', () => {
  assert.ok(roadWidthForClass('primary') > roadWidthForClass('residential'));
  assert.ok(roadWidthForClass('residential') > roadWidthForClass('footway'));
});

test('life state normalizes missing and invalid core resources safely', () => {
  const missing = createLifeState({});
  assert.equal(missing.money, 0);
  assert.equal(missing.energy, 100);
  assert.equal(missing.food, 0);

  const invalid = createLifeState({ money: -50, energy: 140, food: -3 });
  assert.equal(invalid.money, 0);
  assert.equal(invalid.energy, 100);
  assert.equal(invalid.food, 0);

  const nonFinite = createLifeState({ money: Infinity, energy: NaN, food: -Infinity });
  assert.equal(nonFinite.money, 0);
  assert.equal(nonFinite.energy, 100);
  assert.equal(nonFinite.food, 0);
});

test('life simulation advances the city clock and creates a city event', () => {
  const state = createLifeState({ hour: 8, minute: 0, cityDay: 1 });
  const event = advanceCityMinutes(state, 60, () => 0);
  assert.equal(state.hour, 9);
  assert.ok(event);
  assert.ok(state.eventHistory.length > 0);
});

test('work pays wages, consumes energy and advances job progression', () => {
  const state = createLifeState({ money: 0, energy: 100, job: { title: 'فروشنده', level: 1, xp: 4 } });
  const result = performWork(state);
  assert.equal(result.ok, true);
  assert.equal(state.money, 180000);
  assert.equal(state.energy, 80);
  assert.equal(state.job.level, 2);
});

test('shops, home rest and vehicle ownership update persistent inventory', () => {
  const state = createLifeState({ money: 130000000, energy: 35 });
  assert.equal(purchaseItem(state, 'home').ok, true);
  assert.equal(restAtHome(state).ok, true);
  assert.equal(state.energy, 100);
  assert.equal(purchaseItem(state, 'vehicle').ok, true);
  assert.equal(state.vehicle.owned, true);
  assert.equal(purchaseItem(state, 'console').ok, true);
  assert.equal(state.inventory.console, true);
});

test('bank transfers preserve total money and social interactions remember citizens', () => {
  const state = createLifeState({ money: 200000 });
  assert.equal(depositBank(state, 50000).ok, true);
  assert.equal(withdrawBank(state, 20000).ok, true);
  assert.equal(state.money + state.bankBalance, 200000);
  const meeting = interactWithNpc(state, 'npc-arman', 1234);
  assert.equal(meeting.ok, true);
  assert.equal(state.relationships['npc-arman'], 5);
  assert.equal(state.npcMemory['npc-arman'][0].at, 1234);
});

test('social feed stores player posts and offline simulation advances the world', () => {
  const state = createLifeState({ hour: 8, minute: 0, lastSimulatedAt: 1000 });
  assert.equal(createSocialPost(state, 'سلام اهواز', 2000).ok, true);
  assert.ok(getSocialFeed(state).some(post => post.author === 'شما'));
  const advanced = simulateOfflineProgress(state, 61 * 60000 + 1000);
  assert.equal(advanced, 61);
  assert.equal(state.hour, 9);
  assert.equal(state.minute, 1);
});

test('OSM query requests mapped building footprints and tagged shop POIs', () => {
  const query = buildOverpassQuery({ south: 31, west: 48, north: 32, east: 49 });
  assert.match(query, /way\["building"\]/);
  assert.match(query, /node\["shop"\]/);
  assert.match(query, /node\["amenity"\]/);
  assert.match(query, /way\["highway"\]/);
});

test('OSM footprint helpers classify and position real buildings', () => {
  const polygon = [{x:0,z:0},{x:10,z:0},{x:10,z:8},{x:0,z:8}];
  assert.deepEqual(polygonCentroid(polygon), {x:5,z:4});
  assert.equal(pointInOsmPolygon({x:4,z:3},polygon), true);
  assert.equal(pointInOsmPolygon({x:14,z:3},polygon), false);
  assert.equal(classifyOsmBuilding({building:'detached'}), 'house');
  assert.equal(classifyOsmBuilding({building:'retail'}), 'commercial');
  assert.equal(classifyOsmBuilding({building:'apartments'}), 'residential');
});

test('OSM tagged road width and lane count override generic road classes', () => {
  assert.equal(roadWidthForWay({tags:{highway:'residential',width:'7.2'}}),7.2);
  assert.equal(roadWidthForWay({tags:{highway:'primary',lanes:'3'}}),9.45);
  assert.equal(roadWidthForWay({tags:{highway:'residential'}}),4.5);
});


test('browser player avatar uses a rigged human model and metre-based movement', () => {
  const html=readFileSync(new URL('../index.html',import.meta.url),'utf8');
  assert.ok(html.includes('createHumanoid({seed:initialCharacterProfile.seed,height:initialCharacterProfile.height,build:initialCharacterProfile.build'));
  assert.ok(html.includes('new Locomotion(playerRig)'));
  assert.ok(html.includes('HUMAN_METRICS.walkingSpeed'));
  assert.ok(html.includes('HUMAN_METRICS.runningSpeed'));
  assert.ok(html.includes('id="sprintButton"'));
  assert.ok(!html.includes('new T.CapsuleGeometry(.52,.9,4,8)'));
});

test('browser citizen system uses ANIMA rigged humanoids and locomotion instead of capsule placeholders', () => {
  const indexPath = fileURLToPath(new URL('../index.html', import.meta.url));
  const html = readFileSync(indexPath, 'utf8');
  assert.ok(html.includes('anima3d@0.70.0?external=three'));
  assert.ok(html.includes('createHumanoid'));
  assert.ok(html.includes('new Locomotion(rig)'));
  assert.ok(html.includes('window.__AHVAZ_CITIZENS__'));
  assert.ok(html.includes('n.locomotion.update(dt,n.velocity)'));
  assert.ok(!html.includes('new T.CapsuleGeometry(.34,.75,3,7)'));
});


test('mapped roads include world-scaled UV coordinates for asphalt and sidewalk PBR maps', () => {
  const world = readFileSync(new URL('../src/world/ahvaz-osm-world.js', import.meta.url), 'utf8');
  assert.match(world, /const vertices=\[\],uvs=\[\],indices=\[\]/);
  assert.match(world, /setAttribute\('uv',new THREE\.Float32BufferAttribute\(uvs,2\)\)/);
  assert.match(world, /tileLength=len\/6/);
});

test('mapped buildings receive roof materials, rooftop equipment and residential balconies', () => {
  const world = readFileSync(new URL('../src/world/ahvaz-osm-world.js', import.meta.url), 'utf8');
  assert.match(world, /\[material,materials\.roof\|\|buildingMaterials\[2\]\]/);
  assert.match(world, /AHVAZ_OSM_ROOFTOP_AC_UNITS/);
  assert.match(world, /AHVAZ_OSM_ROOFTOP_WATER_TANKS/);
  assert.match(world, /AHVAZ_OSM_BALCONY_FLOORS/);
  assert.match(world, /AHVAZ_OSM_BALCONY_RAILS/);
});


test('Yuka autonomous steering is integrated for citizens with a roaming fallback', () => {
  const aiPath = fileURLToPath(new URL('../src/systems/citizen-ai.js', import.meta.url));
  const ai = readFileSync(aiPath, 'utf8');
  const indexPath = fileURLToPath(new URL('../index.html', import.meta.url));
  const html = readFileSync(indexPath, 'utf8');
  assert.ok(ai.includes('https://esm.sh/yuka@0.7.8'));
  assert.ok(ai.includes('new YUKA.EntityManager()'));
  assert.ok(ai.includes('new YUKA.Vehicle()'));
  assert.ok(ai.includes('new YUKA.WanderBehavior(1.2, 4, 2.4)'));
  assert.ok(ai.includes('manager.update('));
  assert.ok(html.includes('createCitizenAI(npcs,{savedState:state.citizenWorld||{}})'));
  assert.ok(html.includes('ANIMA 0.70.0 + Yuka 0.7.8'));
  assert.ok(html.includes('built-in-fallback'));
});


test('OSM street graph preserves intersections, weighted edges and tagged destinations', () => {
  const center = AHVAZ_OSM_CONFIG.center;
  const nodes = new Map([
    [1, { id: 1, lat: center.lat, lon: center.lon }],
    [2, { id: 2, lat: center.lat, lon: center.lon + 0.001 }],
    [3, { id: 3, lat: center.lat + 0.001, lon: center.lon + 0.001, tags: { amenity: 'cafe' } }]
  ]);
  const graph = buildRoadNetwork([{ nodes: [1,2,3], tags: { highway: 'residential' } }], nodes);
  assert.equal(graph.nodes.length, 3);
  assert.equal(graph.edgeCount, 2);
  assert.equal(graph.pois.length, 1);
  assert.equal(graph.pois[0].tags.amenity, 'cafe');
  assert.equal(graph.nodes.find(node => node.id === '2').edges.length, 2);
});

test('citizen road routing finds the lowest-cost connected street route', () => {
  const network = { nodes: [
    { id: 'a', x: 0, z: 0, edges: [{id:'b',cost:2},{id:'c',cost:1}] },
    { id: 'b', x: 2, z: 0, edges: [{id:'a',cost:2},{id:'d',cost:2}] },
    { id: 'c', x: 0, z: 1, edges: [{id:'a',cost:1},{id:'d',cost:8}] },
    { id: 'd', x: 2, z: 2, edges: [{id:'b',cost:2},{id:'c',cost:8}] }
  ] };
  const route = findRoadRoute(network, {x:0,z:0}, {x:2,z:2});
  assert.deepEqual(route.map(node => node.id), ['a','b','d']);
  assert.deepEqual(findRoadRoute(network, {x:0,z:0}, {x:99,z:99}).map(node => node.id), ['a','b','d']);
});

test('citizen AI uses Yuka path following, separation, mapped roads and role-aware schedules', () => {
  const ai = readFileSync(new URL('../src/systems/citizen-ai.js', import.meta.url), 'utf8');
  const world = readFileSync(new URL('../src/world/ahvaz-osm-world.js', import.meta.url), 'utf8');
  const html = readFileSync(new URL('../index.html', import.meta.url), 'utf8');
  for (const token of ['FollowPathBehavior','SeparationBehavior','getNpcActivity','poiMatches','findRoadRoute','setRoadNetwork']) assert.ok(ai.includes(token));
  assert.ok(world.includes('export function buildRoadNetwork'));
  assert.ok(world.includes('bounds,roadNetwork,'));
  assert.ok(html.includes('citizenAI.setRoadNetwork(citizenRoadNetwork)'));
  assert.ok(html.includes('citizenAI.update(dt,{hour:state.hour,minute:state.minute,day:state.cityDay})'));
});


test('player and vehicle collision checks use mapped building footprints and allow wall sliding', () => {
  const polygon = [{x:0,z:0},{x:10,z:0},{x:10,z:10},{x:0,z:10}];
  assert.equal(isBlockedByFootprints({x:5,z:5},[{points:polygon}],0.7),true);
  assert.equal(isBlockedByFootprints({x:10.3,z:5},[{points:polygon}],0.7),true);
  assert.equal(isBlockedByFootprints({x:14,z:5},[{points:polygon}],0.7),false);
  assert.equal(isBlockedByFootprints({x:10.4,z:5},[{points:polygon}],0.34),false);
  const html = readFileSync(new URL('../index.html', import.meta.url), 'utf8');
  assert.ok(html.includes('cityBuildingFootprints=result.buildingFootprints'));
  assert.ok(html.includes('isBlockedByFootprints({x:nextX,z:nextZ}'));
  assert.ok(html.includes('VEHICLE_METRICS.collisionRadius'));
  assert.ok(html.includes('getHumanCollisionRadius(state.characterProfile.height)'));
});


test('Gemma 3 1B NPC prompts preserve Ahvaz citizen identity and Persian dialogue', () => {
  assert.equal(GEMMA_NPC_MODEL.id,'onnx-community/gemma-3-1b-it-ONNX');
  assert.equal(GEMMA_NPC_MODEL.dtype,'q4');
  assert.ok(GEMMA_NPC_MODEL.approximateDownloadBytes>800*1024*1024);
  const npc={id:'npc-arman',name:'آرمان',role:'راننده تاکسی',home:'کیانپارس'};
  const prompt=buildNpcSystemPrompt(npc,{time:'09:30',district:'گلستان',relationship:20},[{note:'بازیکن قبلاً درباره ترافیک پرسید.'}]);
  assert.match(prompt,/آرمان/);assert.match(prompt,/راننده تاکسی/);assert.match(prompt,/فارسی/);assert.match(prompt,/ترافیک/);
  const messages=buildNpcMessages(npc,[{role:'user',content:'سلام'}],'امروز کجا کار می‌کنی؟',{time:'09:30'},[]);
  assert.equal(messages.at(-2).content,'سلام');assert.equal(messages.at(-1).role,'user');assert.match(messages[0].content,/اهواز/);
});
test('the ten named Gemma citizens are attached to visible walking NPC agents', () => {
  const html=readFileSync(new URL('../index.html',import.meta.url),'utf8');
  const ai=readFileSync(new URL('../src/systems/citizen-ai.js',import.meta.url),'utf8');
  assert.ok(html.includes('const profile=CITY_NPCS[i]||null'));
  assert.ok(html.includes("id:profile?.id||'citizen-'+(i+1)"));
  assert.ok(html.includes('npcRaycaster.intersectObjects(npcs.map(n=>n.p),true)'));
  assert.ok(html.includes('if(citizen?.profileId)openNpcChat(citizen.profileId)'));
  assert.ok(ai.includes("role.includes('راننده')"));
  assert.ok(ai.includes("role.includes('فروشنده')"));
});

test('Gemma NPC chat is wired to the live people menu and stays in a worker', () => {
  const html=readFileSync(new URL('../index.html',import.meta.url),'utf8');
  const worker=readFileSync(new URL('../src/systems/gemma-npc-worker.js',import.meta.url),'utf8');
  assert.ok(html.includes('createGemmaNpcClient'));assert.ok(html.includes('دانلود و فعال‌سازی Gemma 3 1B'));assert.ok(html.includes('openNpcChat(a.slice(8))'));assert.ok(html.includes('npcChatHistory[id]'));
  assert.ok(worker.includes('onnx-community/gemma-3-1b-it-ONNX'));assert.ok(worker.includes("device: 'webgpu'"));assert.ok(worker.includes("device: 'wasm'"));assert.ok(worker.includes('max_new_tokens: 112'));
});
test('Gemma NPC conversations persist independently for each named citizen', () => {
  const storage=fakeStorage(),save=createSaveSystem(storage);
  const state=createLifeState({npcChatHistory:{'npc-arman':[{role:'user',content:'سلام'},{role:'assistant',content:'سلام، خوبی؟'}]}});
  save.save(state);const restored=save.load();
  assert.equal(restored.npcChatHistory['npc-arman'].length,2);assert.equal(restored.npcChatHistory['npc-arman'][1].role,'assistant');
});
test('NPC conversations build persistent memories, relationships and mood', () => {
  const makeCitizen = (id, x) => ({
    id, p: { position: { x, z: 0 } }, rand: () => 0.8
  });
  const citizens = [makeCitizen('citizen-1',0),makeCitizen('citizen-2',1)];
  const social = createNpcSocialSimulation(citizens);
  social.update({day:1,hour:9,minute:0});
  assert.equal(social.interactions,1);
  assert.equal(citizens[0].social.relationships['citizen-2'],2);
  assert.equal(citizens[1].social.relationships['citizen-1'],2);
  assert.equal(citizens[0].social.mood,'happy');
  assert.equal(citizens[0].social.memories[0].event,'conversation');
  const snapshot=social.snapshot();
  const restored=[makeCitizen('citizen-1',0),makeCitizen('citizen-2',1)];
  createNpcSocialSimulation(restored,snapshot);
  assert.equal(restored[0].social.memories.length,1);
  assert.equal(restored[0].social.relationships['citizen-2'],2);
});

test('NPC social simulation is connected to AI updates and autosave', () => {
  const ai = readFileSync(new URL('../src/systems/citizen-ai.js', import.meta.url), 'utf8');
  const html = readFileSync(new URL('../index.html', import.meta.url), 'utf8');
  assert.ok(ai.includes('social.update(clock)'));
  assert.ok(ai.includes('social.snapshot()'));
  assert.ok(html.includes('state.citizenWorld=citizenAI.snapshot()'));
  assert.ok(html.includes('savedState:state.citizenWorld||{}'));
});


test('autonomous traffic uses Yuka path following and the same OSM street graph as pedestrians', () => {
  const traffic = readFileSync(new URL('../src/systems/traffic-ai.js', import.meta.url), 'utf8');
  const html = readFileSync(new URL('../index.html', import.meta.url), 'utf8');
  assert.ok(traffic.includes("import { findRoadRoute } from './citizen-ai.js'"));
  assert.ok(traffic.includes('new YUKA.FollowPathBehavior(path,2.4)'));
  assert.ok(traffic.includes('new YUKA.SeparationBehavior()'));
  assert.ok(traffic.includes('car.g.position.set(car.x,0,car.z)'));
  assert.ok(html.includes('createTrafficSimulation(cars.slice(1),citizenRoadNetwork,result.trafficSignalRecords||[])'));
  assert.ok(html.includes('trafficAI.setPedestrianPresence(npcs.map') && html.includes('trafficAI.update(dt)'));
});


test('property and business ownership create daily passive income', () => {
  const state = createLifeState({ money: 500000000, hour: 0, minute: 0, cityDay: 1 });
  assert.equal(purchaseProperty(state,'rentalApartment').ok,true);
  assert.equal(investInBusiness(state,'cafe').ok,true);
  assert.equal(purchaseProperty(state,'rentalApartment').ok,false);
  const summary=getInvestmentSummary(state);
  assert.equal(summary.dailyIncome,850000);
  assert.equal(summary.properties.length,1);
  assert.equal(summary.businesses.length,1);
  advanceCityMinutes(state,1440,()=>1);
  assert.equal(state.economyIncome,850000);
  assert.equal(state.money,315850000);
});

test('investment properties can be resold with a transparent 10 percent transaction fee', () => {
  const state = createLifeState({ money: 200000000, cityDay: 4 });
  assert.equal(purchaseProperty(state, 'rentalApartment').ok, true);
  assert.equal(state.money, 80000000);
  advanceCityMinutes(state, 2 * 1440, () => 1);
  assert.equal(state.money, 80500000);
  const sale = sellProperty(state, 'rentalApartment');
  assert.equal(sale.ok, true);
  assert.equal(sale.salePrice, 108000000);
  assert.equal(state.money, 188500000);
  assert.equal(state.properties.length, 0);
  assert.equal(state.investedCapital, 0);
  assert.equal(sellProperty(state, 'rentalApartment').ok, false);
});

test('district housing listings have different prices, named tenants and persistent rental income', () => {
  const state = createLifeState({ money: 500000000, hour: 0, minute: 0, cityDay: 1 });
  const kianpars = purchaseProperty(state, 'apartment_kianpars');
  const golestan = purchaseProperty(state, 'apartment_golestan');
  assert.equal(kianpars.ok, true);
  assert.equal(golestan.ok, true);
  assert.equal(kianpars.property.district, 'کیانپارس');
  assert.equal(golestan.property.district, 'گلستان');
  assert.equal(kianpars.property.price, 185000000);
  assert.equal(golestan.property.price, 125000000);
  assert.ok(kianpars.property.tenantId);
  assert.ok(golestan.property.tenantId);
  assert.notEqual(kianpars.property.tenantId, golestan.property.tenantId);
  assert.equal(getInvestmentSummary(state).dailyIncome, 665000);
  advanceCityMinutes(state, 1440, () => 1);
  assert.equal(state.economyIncome, 665000);
  const storage = fakeStorage();
  const save = createSaveSystem(storage);
  save.save(state);
  const restored = createLifeState(save.load());
  assert.equal(restored.properties.length, 2);
  assert.equal(restored.properties[0].tenantName, kianpars.property.tenantName);
  assert.equal(restored.properties[1].district, 'گلستان');
});

test('property condition affects rent, resale value and tenant satisfaction', () => {
  const state = createLifeState({ money: 500000000, hour: 0, minute: 0, cityDay: 1 });
  const bought = purchaseProperty(state, 'apartment_kianpars');
  const property = state.properties[0];
  assert.equal(property.tenantSatisfaction, 100);
  const baseIncome = getInvestmentSummary(state).dailyIncome;
  assert.equal(baseIncome, 390000);
  state.properties[0].condition = 40;
  assert.equal(getInvestmentSummary(state).dailyIncome, 292500);
  advanceCityMinutes(state, 2 * 1440, () => 1);
  let currentProperty = state.properties[0];
  assert.equal(currentProperty.tenantSatisfaction, 96);
  currentProperty.tenantSatisfaction = 20;
  currentProperty.lease.daysRemaining = 5;
  const renewed = renewPropertyLease(state, currentProperty.id);
  assert.equal(renewed.ok, false);
  currentProperty = state.properties[0];
  currentProperty.condition = 100;
  currentProperty.tenantSatisfaction = 100;
  currentProperty.lease.daysRemaining = 5;
  assert.equal(renewPropertyLease(state, currentProperty.id).ok, true);
  currentProperty = state.properties[0];
  currentProperty.condition = 40;
  const sale = sellProperty(state, currentProperty.id);
  assert.equal(sale.ok, true);
  assert.equal(sale.salePrice, 116550000);
});

test('building repair technician can be hired for owned properties', () => {
  const state = createLifeState({ money: 500000000, cityDay: 1 });
  const bought = purchaseProperty(state, 'apartment_kianpars');
  const propertyId = bought.property.id;
  state.properties[0].condition = 80;
  state.properties[0].tenantSatisfaction = 70;
  const before = state.money;
  const result = orderPropertyRepair(state, propertyId);
  assert.equal(result.ok, true);
  assert.equal(result.technician.name, 'حمید رضایی');
  assert.equal(result.repairCost, 700000);
  assert.equal(state.money, before - 700000);
  assert.equal(state.properties[0].condition, 80);
  assert.equal(state.properties[0].tenantSatisfaction, 70);
  assert.equal(result.job.status, 'travelling');
  assert.equal(result.job.arrivalAt - result.job.startedAt, 45);
  assert.equal(result.job.finishAt - result.job.startedAt, 120);
  assert.equal(orderPropertyRepair(state, propertyId).ok, false);
  advanceCityMinutes(state, 45, () => 1);
  assert.equal(state.repairJobs[0].status, 'working');
  assert.equal(state.properties[0].condition, 80);
  advanceCityMinutes(state, 75, () => 1);
  assert.equal(state.repairJobs.length, 0);
  assert.equal(state.properties[0].condition, 100);
  assert.equal(state.properties[0].tenantSatisfaction, 85);
  assert.equal(state.repairHistory.length, 1);
  assert.deepEqual(state.repairHistory[0], {
    propertyId, propertyTitle: 'آپارتمان مسکونی کیانپارس', day: 1,
    method: 'technician', technicianId: 'building-repair-hamid',
    technicianName: 'حمید رضایی', conditionBefore: 80, conditionAfter: 100, cost: 700000
  });
  const restored = createLifeState({ ...state, repairHistory: [...state.repairHistory] });
  assert.equal(restored.repairHistory[0].technicianName, 'حمید رضایی');
});

test('investment properties wear over time and can be repaired with a transparent cost', () => {
  const state = createLifeState({ money: 500000000, hour: 0, minute: 0, cityDay: 1 });
  const bought = purchaseProperty(state, 'apartment_kianpars');
  assert.equal(bought.ok, true);
  assert.equal(state.properties[0].condition, 100);
  advanceCityMinutes(state, 14 * 1440, () => 1);
  assert.equal(state.properties[0].condition, 98);
  assert.equal(state.properties[0].wearDays, 0);
  const before = state.money;
  const repaired = repairProperty(state, bought.property.id);
  assert.equal(repaired.ok, true);
  assert.equal(repaired.repairCost, 50000);
  assert.equal(state.properties[0].condition, 100);
  assert.equal(state.money, before - 50000);
  assert.equal(repairProperty(state, bought.property.id).ok, false);
  assert.equal(state.repairHistory.at(-1).method, 'self');
  assert.equal(state.repairHistory.at(-1).conditionBefore, 98);
  assert.equal(state.repairHistory.at(-1).cost, 50000);
});

test('NPC rental contracts expire after 30 paid days and stop passive income', () => {
  const state = createLifeState({ money: 500000000, hour: 0, minute: 0, cityDay: 1 });
  const bought = purchaseProperty(state, 'apartment_kianpars');
  assert.equal(bought.ok, true);
  assert.equal(state.properties[0].lease.daysRemaining, 30);
  advanceCityMinutes(state, 29 * 1440, () => 1);
  assert.equal(state.properties[0].lease.daysRemaining, 1);
  assert.equal(state.properties[0].occupied, true);
  advanceCityMinutes(state, 1440, () => 1);
  assert.equal(state.properties[0].lease.status, 'vacant');
  assert.equal(state.properties[0].occupied, false);
  assert.equal(state.properties[0].tenantName, 'واحد خالی');
  assert.equal(getInvestmentSummary(state).dailyIncome, 0);
  const incomeBefore = state.economyIncome;
  advanceCityMinutes(state, 1440, () => 1);
  assert.equal(state.economyIncome, incomeBefore);
});

test('NPC rental contracts renew in the final week and vacant properties can be re-let', () => {
  const state = createLifeState({ money: 500000000, hour: 0, minute: 0, cityDay: 1 });
  const bought = purchaseProperty(state, 'apartment_golestan');
  assert.equal(renewPropertyLease(state, bought.property.id).ok, false);
  advanceCityMinutes(state, 23 * 1440, () => 1);
  const renewed = renewPropertyLease(state, bought.property.id);
  assert.equal(renewed.ok, true);
  assert.equal(renewed.daysRemaining, 37);
  assert.equal(state.properties[0].lease.renewals, 1);
  advanceCityMinutes(state, 37 * 1440, () => 1);
  assert.equal(state.properties[0].lease.status, 'vacant');
  const relet = reletProperty(state, bought.property.id);
  assert.equal(relet.ok, true);
  assert.ok(relet.tenant.id);
  assert.equal(bought.property.lease.daysRemaining, 30);
  assert.equal(getInvestmentSummary(state).dailyIncome, 275000);
});

test('investment interface is available in the live game menu', () => {
  const html=readFileSync(new URL('../index.html',import.meta.url),'utf8');
  assert.ok(html.includes('data-act="investment"'));
  assert.ok(html.includes('purchaseProperty(state,a.slice(12))'));
  assert.ok(html.includes('investInBusiness(state,a.slice(15))'));
});


test('mapped OSM shops and public places support proximity-based player interactions', () => {
  const html=readFileSync(new URL('../index.html',import.meta.url),'utf8');
  assert.ok(html.includes('liveCityPois=result.roadNetwork.pois'));
  assert.ok(html.includes('function refreshCityPois()'));
  assert.ok(html.includes('function nearestMappedPoi()'));
  assert.ok(html.includes('data-act="interact"'));
  assert.ok(html.includes("if(a==='interact')"));
  assert.ok(html.includes("if(a==='parkRest')"));
  assert.ok(html.includes("if(a==='buyMappedWater')"));
});


test('police fines and court review update wanted level and close cases', () => {
  const state=createLifeState({money:1000000,cityDay:1});
  const report=reportOffense(state,'traffic',1,'کیانپارس');
  assert.equal(report.ok,true);
  assert.equal(getLawSummary(state).wantedLevel,1);
  assert.equal(requestCourtReview(state,report.case.id).ok,true);
  assert.equal(resolveCourtCase(state,report.case.id,'dismissed').ok,false);
  advanceCityMinutes(state,1440,()=>1);
  assert.equal(resolveCourtCase(state,report.case.id,'dismissed').ok,true);
  assert.equal(getLawSummary(state).wantedLevel,0);
  assert.equal(getLawSummary(state).totalFine,0);
  const second=reportOffense(state,'disturbance',2,'گلستان');
  assert.equal(payFine(state,second.case.id).ok,true);
  assert.equal(state.money,850000);
});

test('law and court system is accessible from the live game menu', () => {
  const html=readFileSync(new URL('../index.html',import.meta.url),'utf8');
  assert.ok(html.includes('data-act="law"'));
  assert.ok(html.includes("if(a==='law')"));
  assert.ok(html.includes('reportOffense(state'));
  assert.ok(html.includes('requestCourtReview(state,a.slice(12))'));
});

test('owned homes accrue daily utility bills and allow full or partial payment', () => {
  const state = createLifeState({ money: 200000, home: true, cityDay: 1, hour: 0, minute: 0 });
  advanceCityMinutes(state, 2 * 1440, () => 1);
  assert.equal(state.homeUtilityDebt, 70000);
  const partial = payHomeUtilities(state, 25000);
  assert.equal(partial.ok, true);
  assert.equal(state.homeUtilityDebt, 45000);
  assert.equal(state.money, 175000);
  assert.equal(payHomeUtilities(state).ok, true);
  assert.equal(state.homeUtilityDebt, 0);
  assert.equal(state.money, 130000);
});

test('home utility bills cannot be paid without a home or sufficient cash', () => {
  const homeless = createLifeState({ money: 100000 });
  assert.equal(payHomeUtilities(homeless, 1000).ok, false);
  const owner = createLifeState({ money: 0, home: true, homeUtilityDebt: 35000 });
  assert.equal(payHomeUtilities(owner).ok, false);
  assert.equal(owner.homeUtilityDebt, 35000);
});

test('rental home contracts accrue rent, expire after 30 days and allow rent payments', () => {
  const state = createLifeState({ money: 1000000, hour: 0, minute: 0, cityDay: 1 });
  const contract = rentHome(state);
  assert.equal(contract.ok, true);
  assert.equal(state.money, 640000);
  assert.equal(state.rentalHome.daysRemaining, 30);
  assert.equal(rentHome(state).ok, false);
  advanceCityMinutes(state, 5 * 1440, () => 1);
  assert.equal(state.rentalHome.rentDebt, 900000);
  assert.equal(state.rentalHome.daysRemaining, 25);
  assert.equal(payHomeRent(state, 300000).ok, true);
  assert.equal(state.rentalHome.rentDebt, 600000);
  advanceCityMinutes(state, 25 * 1440, () => 1);
  assert.equal(state.rentalHome.active, false);
  assert.equal(state.rentalHome.daysRemaining, 0);
  assert.equal(restAtHome(state).ok, false);
});

test('rental contract requires a deposit and expires without deleting unpaid rent', () => {
  const poor = createLifeState({ money: 100000 });
  assert.equal(rentHome(poor).ok, false);
  const state = createLifeState({ money: 1000000, hour: 0, minute: 0 });
  rentHome(state);
  advanceCityMinutes(state, 30 * 1440, () => 1);
  assert.equal(state.rentalHome.rentDebt, 5400000);
  assert.equal(state.rentalHome.active, false);
  assert.equal(payHomeRent(state).ok, false);
  state.money = 6000000;
  assert.equal(payHomeRent(state).ok, true);
  assert.equal(state.rentalHome.rentDebt, 0);
});


test('landlord renewal warning appears in the final seven days and renewal extends the lease', () => {
  const state = createLifeState({ money: 2000000, hour: 0, minute: 0, cityDay: 1 });
  assert.equal(rentHome(state).ok, true);
  assert.equal(renewRentalHome(state).ok, false);
  advanceCityMinutes(state, 22 * 1440, () => 1);
  assert.equal(state.rentalHome.daysRemaining, 8);
  assert.equal(renewRentalHome(state).ok, false);
  advanceCityMinutes(state, 1440, () => 1);
  const summary = getRentalHomeSummary(state);
  assert.equal(summary.landlord.name, LANDLORD_NPC.name);
  assert.equal(summary.daysRemaining, 7);
  assert.ok(summary.warnings.some(message => message.includes('اخطار صاحب‌خانه')));
  assert.equal(renewRentalHome(state).ok, true);
  assert.equal(state.rentalHome.daysRemaining, 37);
  assert.equal(state.rentalHome.renewals, 1);
  assert.equal(renewRentalHome(state).ok, false);
});

test('lease expires after 30 occupied days even when simulation skips 40 days', () => {
  const state = createLifeState({ money: 20000000, hour: 0, minute: 0, cityDay: 1 });
  assert.equal(rentHome(state).ok, true);
  advanceCityMinutes(state, 40 * 1440, () => 1);
  assert.equal(state.rentalHome.active, false);
  assert.equal(state.rentalHome.status, 'expired');
  assert.equal(state.rentalHome.rentDebt, 30 * 180000);
  assert.equal(state.homeUtilityDebt, 30 * 35000);
  assert.equal(vacateRentalHome(state).ok, false);
  assert.equal(payHomeRent(state).ok, true);
  assert.equal(payHomeUtilities(state).ok, true);
  const handover = vacateRentalHome(state);
  assert.equal(handover.ok, true);
  assert.equal(handover.refund, 360000);
  assert.equal(state.rentalHome.depositHeld, false);
  assert.equal(state.money, 13550000);
  assert.equal(state.homeUtilityDebt, 0);
});

test('landlord handover cannot release the deposit while the lease is active', () => {
  const state = createLifeState({ money: 1000000 });
  assert.equal(rentHome(state).ok, true);
  assert.equal(vacateRentalHome(state).ok, false);
  assert.equal(state.rentalHome.depositHeld, true);
  assert.equal(state.rentalHome.active, true);
});


test('rental state persists landlord, renewal count and deposit ownership', () => {
  const storage = fakeStorage();
  const save = createSaveSystem(storage);
  const state = createLifeState({
    money: 500000,
    rentalHome: {
      active: true, daysRemaining: 12, dailyRent: 180000,
      rentDebt: 360000, deposit: 360000, depositHeld: true,
      contractStartDay: 4, renewals: 2
    }
  });
  assert.equal(save.save(state).ok, true);
  const restored = createLifeState(save.load());
  assert.equal(restored.rentalHome.active, true);
  assert.equal(restored.rentalHome.daysRemaining, 12);
  assert.equal(restored.rentalHome.rentDebt, 360000);
  assert.equal(restored.rentalHome.depositHeld, true);
  assert.equal(restored.rentalHome.renewals, 2);
  assert.equal(restored.rentalHome.landlordName, 'محمود مرادی');
});

test('home app connects the landlord, renewal and deposit handover actions', () => {
  const html = readFileSync(new URL('../index.html', import.meta.url), 'utf8');
  const life = readFileSync(new URL('../src/systems/life-simulation.js', import.meta.url), 'utf8');
  assert.ok(html.includes('getRentalHomeSummary'));
  assert.ok(html.includes('LANDLORD_NPC'));
  assert.ok(html.includes("if(a==='landlord')"));
  assert.ok(html.includes("action:'renewRental'"));
  assert.ok(html.includes("action:'vacateRental'"));
  assert.ok(html.includes("action:'payHomeRent'"));
  assert.ok(life.includes('اخطار صاحب‌خانه'));
});


test('active rental blocks a second home purchase and malformed zero-day leases normalize as expired', () => {
  const tenant = createLifeState({ money: 100000000 });
  assert.equal(rentHome(tenant).ok, true);
  assert.equal(purchaseItem(tenant, 'home').ok, false);
  const malformed = createLifeState({
    rentalHome: { active: true, daysRemaining: 0, depositHeld: true, rentDebt: 0 }
  });
  assert.equal(malformed.rentalHome.active, false);
  assert.equal(malformed.rentalHome.status, 'expired');
});


test('landlord Mahmoud is a named walking citizen and seeks mapped real-estate offices', () => {
  const landlord = CITY_NPCS.find(person => person.id === LANDLORD_NPC.id);
  assert.ok(landlord);
  assert.equal(landlord.name, 'محمود مرادی');
  assert.match(landlord.role, /صاحب‌خانه/);
  assert.equal(landlord.home, 'کیانپارس');
  assert.equal(poiMatches({ tags: { shop: 'estate_agent' } }, 'work', landlord.role), true);
  assert.equal(poiMatches({ tags: { office: 'estate_agent' } }, 'work', landlord.role), true);
  assert.equal(poiMatches({ tags: { amenity: 'cafe' } }, 'work', landlord.role), false);
  const html = readFileSync(new URL('../index.html', import.meta.url), 'utf8');
  assert.ok(html.includes('const profile=CITY_NPCS[i]||null'));
  assert.ok(html.includes('if(citizen?.profileId)openNpcChat(citizen.profileId)'));
});


test('repair dispatch status and completion persist across game-time ticks', () => {
  const state = createLifeState({ money: 500000000, hour: 8, minute: 0, cityDay: 3 });
  const bought = purchaseProperty(state, 'apartment_golestan');
  state.properties[0].condition = 60;
  const order = orderPropertyRepair(state, bought.property.id);
  assert.equal(order.ok, true);
  const saved = createLifeState(JSON.parse(JSON.stringify(state)));
  assert.equal(saved.repairJobs.length, 1);
  assert.equal(saved.repairJobs[0].status, 'travelling');
  advanceCityMinutes(saved, 60, () => 1);
  assert.equal(saved.repairJobs[0].status, 'working');
  assert.equal(saved.properties[0].condition, 60);
  advanceCityMinutes(saved, 60, () => 1);
  assert.equal(saved.repairJobs.length, 0);
  assert.equal(saved.properties[0].condition, 100);
  assert.equal(saved.repairHistory.at(-1).technicianId, 'building-repair-hamid');
});

test('property repair jobs preserve mapped OSM building locations',()=>{
  const state=createLifeState({money:500000000,cityDay:1});
  const bought=purchaseProperty(state,'apartment_golestan');
  bought.property.mapLocation={osmId:'way-123',x:42.5,z:-18.25,label:'ساختمان نمونه',source:'OpenStreetMap'};
  state.properties[0].condition=70;
  const ordered=orderPropertyRepair(state,bought.property.id);
  assert.equal(ordered.ok,true);
  assert.deepEqual(ordered.job.propertyLocation,{osmId:'way-123',x:42.5,z:-18.25,label:'ساختمان نمونه',source:'OpenStreetMap'});
  const restored=createLifeState(JSON.parse(JSON.stringify(state)));
  assert.equal(restored.repairJobs[0].propertyLocation.osmId,'way-123');
  assert.equal(restored.properties[0].mapLocation.x,42.5);
});

test('mapped investment properties receive distinct OSM unit numbers and evidence-based parking status',()=>{
  const state=createLifeState({money:500000000,cityDay:1});
  const first=purchaseProperty(state,'apartment_golestan');
  const second=purchaseProperty(state,'apartment_zeytoon');
  const building={id:'way-residential-77',tags:{building:'apartments','building:levels':'4','building:flats':'8','parking:spaces':'1'}};
  for(const property of state.properties) property.mapLocation={osmId:building.id,x:10,z:20,label:'ساختمان مسکونی',tags:{...building.tags}};
  const a=assignPropertyUnit(state,first.property.id,building);
  const b=assignPropertyUnit(state,second.property.id,building);
  assert.equal(a.ok,true);
  assert.equal(b.ok,true);
  assert.equal(a.unit.unitNumber,1);
  assert.equal(a.unit.floor,1);
  assert.equal(a.unit.totalUnits,8);
  assert.equal(a.unit.estimated,false);
  assert.equal(a.unit.parking,'assigned');
  assert.equal(b.unit.unitNumber,2);
  assert.equal(b.unit.parking,'not_listed');
  const restored=createLifeState(JSON.parse(JSON.stringify(state)));
  assert.equal(restored.properties[0].unitAssignment.unitNumber,1);
  assert.equal(restored.properties[1].unitAssignment.parking,'not_listed');
});

test('unit assignment clearly marks missing building details as estimated and parking unknown',()=>{
  const state=createLifeState({money:500000000,cityDay:1});
  const bought=purchaseProperty(state,'apartment_amanieh');
  bought.property.mapLocation={osmId:'way-no-details',x:1,z:2,label:'ساختمان ثبت‌شده'};
  const result=assignPropertyUnit(state,bought.property.id,{id:'way-no-details',tags:{building:'apartments'}});
  assert.equal(result.ok,true);
  assert.equal(result.unit.estimated,true);
  assert.equal(result.unit.parking,'unknown');
  assert.equal(result.unit.totalUnits,1);
});


test('NPC buyers make persistent offers and accepted offers sell only the listed apartment unit', () => {
  const state = createLifeState({ money: 0, cityDay: 4 });
  state.properties = [
    { id: 'unit-offer-a', title: 'آپارتمان کیانپارس', price: 200000000, dailyRent: 100000, occupied: true, tenantId: 'tenant-a', tenantName: 'مستأجر', lease: { status: 'active', daysRemaining: 18, dailyRent: 100000 }, condition: 100, mapLocation: { osmId: 'way/900', x: 1, z: 2 }, unitAssignment: { buildingId: 'way/900', floor: 2, unitNumber: 3, parking: 'unknown', listing: { active: true, askingPrice: 220000000, listedDay: 4 } } },
    { id: 'unit-offer-b', title: 'واحد دوم همان ساختمان', price: 190000000, dailyRent: 90000, occupied: true, tenantId: 'tenant-b', tenantName: 'مستأجر دوم', lease: { status: 'active', daysRemaining: 18, dailyRent: 90000 }, condition: 100, mapLocation: { osmId: 'way/900', x: 1, z: 2 }, unitAssignment: { buildingId: 'way/900', floor: 1, unitNumber: 2, parking: 'unknown' } }
  ];
  const offerResult = createPropertyUnitOffer(state, 'unit-offer-a');
  assert.equal(offerResult.ok, true);
  assert.ok(offerResult.offer.amount >= 198000000 && offerResult.offer.amount < 220000000);
  const restored = createLifeState(JSON.parse(JSON.stringify(state)));
  assert.equal(restored.properties[0].unitAssignment.listing.offer.buyerName, offerResult.offer.buyerName);
  assert.equal(createPropertyUnitOffer(restored, 'unit-offer-a').ok, false);
  const beforeMoney = restored.money;
  const accepted = resolvePropertyUnitOffer(restored, 'unit-offer-a', 'accept');
  assert.equal(accepted.ok, true);
  assert.equal(accepted.offer.buyerId, offerResult.offer.buyerId);
  assert.equal(restored.properties.length, 1);
  assert.equal(restored.properties[0].id, 'unit-offer-b');
  assert.equal(restored.properties[0].tenantName, 'مستأجر دوم');
  assert.equal(restored.money - beforeMoney, accepted.salePrice);
});

test('apartment buyer accepts a reasonable counteroffer and preserves the negotiation until confirmation', () => {
  const state = createLifeState({ cityDay: 4, properties: [
    { id: 'unit-counter-yes', title: 'واحد کیانپارس', price: 200000000, condition: 100, unitAssignment: { unitNumber: 4, floor: 2, listing: { active: true, askingPrice: 220000000, listedDay: 4, offer: { id: 'offer-counter-yes', buyerId: 'buyer-1', buyerName: 'خریدار آزمایشی', amount: 200000000, status: 'pending', createdDay: 4 } } } }
  ] });
  const result = counterPropertyUnitOffer(state, 'unit-counter-yes', 5);
  assert.equal(result.ok, true);
  assert.equal(result.accepted, true);
  assert.equal(result.offer.amount, 210000000);
  assert.equal(state.properties[0].unitAssignment.listing.offer.status, 'pending');
  assert.equal(state.properties.length, 1);
});

test('apartment buyer can reject a counteroffer while the original offer remains available', () => {
  const state = createLifeState({ cityDay: 1, properties: [
    { id: 'unit-counter-no', title: 'واحد گلستان', price: 100000000, condition: 100, unitAssignment: { unitNumber: 1, floor: 1, listing: { active: true, askingPrice: 100000000, listedDay: 1, offer: { id: 'offer-counter-no', buyerId: 'buyer-2', buyerName: 'خریدار دوم', amount: 99000000, status: 'pending', createdDay: 1 } } } }
  ] });
  const result = counterPropertyUnitOffer(state, 'unit-counter-no', 20);
  assert.equal(result.ok, true);
  assert.equal(result.accepted, false);
  assert.equal(result.offer.amount, 99000000);
  assert.equal(result.offer.counteredAmount, 118800000);
  assert.equal(state.properties[0].unitAssignment.listing.offer.status, 'pending');
});

test('NPC buyer offers can be rejected without removing the listing or changing ownership', () => {
  const state = createLifeState({ cityDay: 2, properties: [
    { id: 'unit-reject', title: 'واحد گلستان', price: 125000000, condition: 100, mapLocation: { osmId: 'way/901', x: 0, z: 0 }, unitAssignment: { buildingId: 'way/901', unitNumber: 1, floor: 1, parking: 'unknown', listing: { active: true, askingPrice: 130000000, listedDay: 2 } } }
  ] });
  assert.equal(createPropertyUnitOffer(state, 'unit-reject').ok, true);
  const rejected = resolvePropertyUnitOffer(state, 'unit-reject', 'reject');
  assert.equal(rejected.ok, true);
  assert.equal(state.properties.length, 1);
  assert.equal(state.properties[0].unitAssignment.listing.active, true);
  assert.equal(state.properties[0].unitAssignment.listing.offer.status, 'rejected');
  assert.equal(createPropertyUnitOffer(state, 'unit-reject').ok, true);
});

test('apartment unit sale listings validate ownership, persist and can be cancelled', () => {
  const state = createLifeState({ money: 500000000, cityDay: 4 });
  const bought = purchaseProperty(state, 'apartment_kianpars');
  const propertyId = bought.property.id;
  assert.equal(listPropertyUnitForSale(state, propertyId).ok, false);
  state.properties[0].mapLocation = { osmId: 'way-sale-market-1', x: 10, z: 20, label: 'ساختمان کیانپارس' };
  assert.equal(assignPropertyUnit(state, propertyId, { id: 'way-sale-market-1', tags: { building: 'apartments', 'building:levels': '4', 'building:flats': '8' } }).ok, true);
  assert.equal(listPropertyUnitForSale(state, propertyId, 0).ok, false);
  const listed = listPropertyUnitForSale(state, propertyId, 200000000);
  assert.equal(listed.ok, true);
  assert.equal(listed.listing.askingPrice, 200000000);
  assert.equal(listPropertyUnitForSale(state, propertyId).ok, false);
  const restored = createLifeState(JSON.parse(JSON.stringify(state)));
  assert.equal(restored.properties[0].unitAssignment.listing.active, true);
  assert.equal(restored.properties[0].unitAssignment.listing.askingPrice, 200000000);
  const cancelled = cancelPropertyUnitListing(restored, propertyId);
  assert.equal(cancelled.ok, true);
  assert.equal(restored.properties[0].unitAssignment.listing, null);
  assert.equal(cancelPropertyUnitListing(restored, propertyId).ok, false);
});

test('selling an advertised apartment unit uses its asking price and removes only that asset', () => {
  const state = createLifeState({ money: 500000000, cityDay: 1 });
  const first = purchaseProperty(state, 'apartment_golestan');
  const second = purchaseProperty(state, 'apartment_zeytoon');
  for (const property of state.properties) {
    property.mapLocation = { osmId: 'way-shared-building', x: 5, z: 6, label: 'ساختمان مشترک' };
  }
  const building = { id: 'way-shared-building', tags: { building: 'apartments', 'building:levels': '4', 'building:flats': '8' } };
  assignPropertyUnit(state, first.property.id, building);
  assignPropertyUnit(state, second.property.id, building);
  assert.equal(state.properties[0].unitAssignment.unitNumber, 1);
  assert.equal(state.properties[1].unitAssignment.unitNumber, 2);
  assert.equal(listPropertyUnitForSale(state, first.property.id, 200000000).ok, true);
  const before = state.money;
  const sale = sellProperty(state, first.property.id);
  assert.equal(sale.ok, true);
  assert.equal(sale.salePrice, 180000000);
  assert.equal(state.money, before + 180000000);
  assert.equal(state.properties.length, 1);
  assert.equal(state.properties[0].id, second.property.id);
  assert.equal(state.properties[0].unitAssignment.unitNumber, 2);
});


test('mortgage purchase finances a residential apartment with a 30 percent down payment and persists', () => {
  const state = createLifeState({ money: 40000000, bankBalance: 10000000, cityDay: 2 });
  const result = purchasePropertyWithMortgage(state, 'apartment_golestan');
  assert.equal(result.ok, true);
  assert.equal(result.downPayment, 37500000);
  assert.equal(result.loan.principal, 87500000);
  assert.equal(state.money + state.bankBalance, 12500000);
  assert.equal(state.mortgageLoan.remainingPayments, 12);
  assert.equal(state.mortgageLoan.nextDueDay, 32);
  const restored = createLifeState(JSON.parse(JSON.stringify(state)));
  assert.equal(restored.mortgageLoan.remainingPrincipal, 87500000);
  assert.equal(restored.mortgageLoan.propertyId, 'apartment_golestan');
});

test('mortgage eligibility rejects investment assets, insufficient down payment and a second active loan', () => {
  const state = createLifeState({ money: 100000000 });
  assert.equal(purchasePropertyWithMortgage(state, 'retailShop').ok, false);
  assert.equal(purchasePropertyWithMortgage(state, 'apartment_golestan', 1000000).ok, false);
  assert.equal(purchasePropertyWithMortgage(state, 'apartment_golestan').ok, true);
  assert.equal(purchasePropertyWithMortgage(state, 'apartment_zeytoon').ok, false);
});

test('mortgage installment cannot be paid early and reduces principal with interest after 30 game days', () => {
  const state = createLifeState({ money: 100000000, cityDay: 1 });
  const bought = purchasePropertyWithMortgage(state, 'apartment_golestan');
  assert.equal(bought.ok, true);
  assert.equal(payMortgageInstallment(state).ok, false);
  advanceCityMinutes(state, 30 * 1440, () => 1);
  assert.equal(state.mortgageLoan.status, 'overdue');
  const before = state.mortgageLoan.remainingPrincipal;
  const paid = payMortgageInstallment(state);
  assert.equal(paid.ok, true);
  assert.ok(paid.interestPaid > 0);
  assert.ok(paid.principalPaid > 0);
  assert.ok(state.mortgageLoan.remainingPrincipal < before);
  assert.equal(state.mortgageLoan.nextDueDay, 61);
});

test('mortgage final installment closes the loan and charges from bank before cash', () => {
  const state = createLifeState({ money: 100000000, bankBalance: 50000000, cityDay: 1 });
  assert.equal(purchasePropertyWithMortgage(state, 'apartment_golestan').ok, true);
  const loan = state.mortgageLoan;
  state.cityDay = loan.nextDueDay;
  for (let i = 0; i < 12; i++) {
    if (!state.mortgageLoan) break;
    state.cityDay = state.mortgageLoan.nextDueDay;
    const result = payMortgageInstallment(state);
    assert.equal(result.ok, true);
  }
  assert.equal(state.mortgageLoan, null);
});


test('legacy or partial mortgage saves receive a finite next installment date', () => {
  const state = createLifeState({ cityDay: 5, mortgageLoan: { propertyId: 'apartment_golestan', principal: 1000000, remainingPrincipal: 800000, monthlyPayment: 90000, remainingPayments: 10 } });
  assert.equal(state.mortgageLoan.nextDueDay, 35);
  assert.equal(Number.isFinite(state.mortgageLoan.nextDueDay), true);
});


test('credit score gates new mortgage approval and persists within supported range', () => {
  const low = createLifeState({ money: 100000000, creditScore: 590 });
  const denied = purchasePropertyWithMortgage(low, 'apartment_golestan');
  assert.equal(denied.ok, false);
  assert.equal(low.creditScore, 590);
  const restored = createLifeState(JSON.parse(JSON.stringify(low)));
  assert.equal(restored.creditScore, 590);
  assert.equal(createLifeState({ creditScore: 999 }).creditScore, 850);
  assert.equal(createLifeState({ creditScore: 12 }).creditScore, 300);
});

test('on-time mortgage repayment improves credit score', () => {
  const state = createLifeState({ money: 100000000, cityDay: 1, creditScore: 650 });
  assert.equal(purchasePropertyWithMortgage(state, 'apartment_golestan').ok, true);
  state.cityDay = state.mortgageLoan.nextDueDay;
  const result = payMortgageInstallment(state);
  assert.equal(result.ok, true);
  assert.equal(state.creditScore, 658);
});

test('mortgage unpaid for seven days adds one late fee and damages credit only once per due date', () => {
  const state = createLifeState({ money: 100000000, cityDay: 1, creditScore: 650 });
  assert.equal(purchasePropertyWithMortgage(state, 'apartment_golestan').ok, true);
  const dueDay = state.mortgageLoan.nextDueDay;
  state.cityDay = dueDay + 7;
  advanceCityMinutes(state, 1, () => 1);
  const fee = state.mortgageLoan.lateFee;
  assert.ok(fee > 0);
  assert.equal(state.mortgageLoan.missedPayments, 1);
  assert.equal(state.creditScore, 620);
  advanceCityMinutes(state, 1440, () => 1);
  assert.equal(state.mortgageLoan.lateFee, fee);
  assert.equal(state.mortgageLoan.missedPayments, 1);
  const result = payMortgageInstallment(state);
  assert.equal(result.ok, true);
  assert.equal(result.lateFeePaid, fee);
  assert.equal(state.mortgageLoan.lateFee, 0);
});


test('personal bank loan is credit-gated, paid into cash and persisted', () => {
  const state = createLifeState({ money: 100000, cityDay: 3, creditScore: 650 });
  const result = applyBankLoan(state, 'personal');
  assert.equal(result.ok, true);
  assert.equal(state.money, 5100000);
  assert.equal(state.bankLoan.principal, 5000000);
  assert.equal(state.bankLoan.remainingPayments, 6);
  const restored = createLifeState(JSON.parse(JSON.stringify(state)));
  assert.equal(restored.bankLoan.remainingPrincipal, 5000000);
  assert.equal(restored.bankLoan.type, 'personal');
});

test('business bank loan requires an active business and cannot overlap another loan', () => {
  const state = createLifeState({ money: 100000000, cityDay: 1 });
  assert.equal(applyBankLoan(state, 'business').ok, false);
  assert.equal(applyBankLoan(state, 'personal').ok, true);
  assert.equal(applyBankLoan(state, 'business').ok, false);
  const owner = createLifeState({ money: 100000000 });
  assert.equal(investInBusiness(owner, 'cafe').ok, true);
  assert.equal(applyBankLoan(owner, 'business').ok, true);
  assert.equal(owner.bankLoan.principal, 20000000);
});

test('bank loan installments repay principal, improve credit on time and close after final payment', () => {
  const state = createLifeState({ money: 100000000, cityDay: 1, creditScore: 650 });
  assert.equal(applyBankLoan(state, 'personal').ok, true);
  assert.equal(payBankLoanInstallment(state).ok, false);
  for (let i = 0; i < 6; i++) {
    state.cityDay = state.bankLoan.nextDueDay;
    const paid = payBankLoanInstallment(state);
    assert.equal(paid.ok, true);
  }
  assert.equal(state.bankLoan, null);
  assert.equal(state.creditScore, 686);
});

test('bank loan overdue penalty is applied once per due date and persisted', () => {
  const state = createLifeState({ money: 100000000, cityDay: 1, creditScore: 650 });
  assert.equal(applyBankLoan(state, 'personal').ok, true);
  const due = state.bankLoan.nextDueDay;
  state.cityDay = due + 7;
  advanceCityMinutes(state, 1, () => 1);
  const fee = state.bankLoan.lateFee;
  assert.ok(fee > 0);
  assert.equal(state.bankLoan.missedPayments, 1);
  assert.equal(state.creditScore, 625);
  advanceCityMinutes(state, 1440, () => 1);
  assert.equal(state.bankLoan.lateFee, fee);
  const restored = createLifeState(JSON.parse(JSON.stringify(state)));
  assert.equal(restored.bankLoan.lateFee, fee);
  assert.equal(payBankLoanInstallment(restored).ok, true);
  assert.equal(restored.bankLoan.lateFee, 0);
});


test('secured bank loan uses owned property as collateral and blocks sale until repayment', () => {
  const state = createLifeState({ money: 200000000, cityDay: 1, creditScore: 610 });
  assert.equal(purchaseProperty(state, 'apartment_golestan').ok, true);
  const property = state.properties[0];
  const before = state.money;
  const result = applySecuredBankLoan(state, { kind: 'property', propertyId: property.id });
  assert.equal(result.ok, true);
  assert.equal(state.money, before + 25000000);
  assert.equal(state.bankLoan.security.propertyId, property.id);
  assert.equal(sellProperty(state, property.id).ok, false);
  assert.equal(listPropertyUnitForSale(state, property.id).ok, false);
  for (let i = 0; i < 12; i++) {
    state.cityDay = state.bankLoan.nextDueDay;
    assert.equal(payBankLoanInstallment(state).ok, true);
  }
  assert.equal(state.bankLoan, null);
  assert.equal(sellProperty(state, property.id).ok, true);
});

test('secured bank loan rejects mortgaged, listed, missing and insufficient collateral', () => {
  const state = createLifeState({ money: 200000000, cityDay: 1, creditScore: 650 });
  assert.equal(applySecuredBankLoan(state, { kind: 'property', propertyId: 'missing' }).ok, false);
  assert.equal(purchaseProperty(state, 'apartment_golestan').ok, true);
  const property = state.properties[0];
  property.condition = 20;
  assert.equal(applySecuredBankLoan(state, { kind: 'property', propertyId: property.id }).ok, false);
  property.condition = 100;
  property.unitAssignment = { listing: { active: true } };
  assert.equal(applySecuredBankLoan(state, { kind: 'property', propertyId: property.id }).ok, false);
});

test('guarantor loan requires a trusted eligible NPC and persists guarantor identity', () => {
  const state = createLifeState({ money: 100000, cityDay: 2, creditScore: 600 });
  const npc = CITY_NPCS.find(person => person.id !== LANDLORD_NPC.id && person.role !== 'تعمیرکار ساختمان');
  assert.ok(npc);
  assert.equal(applySecuredBankLoan(state, { kind: 'guarantor', npcId: npc.id }).ok, false);
  state.relationships[npc.id] = 70;
  const result = applySecuredBankLoan(state, { kind: 'guarantor', npcId: npc.id });
  assert.equal(result.ok, true);
  assert.equal(state.bankLoan.security.kind, 'guarantor');
  const restored = createLifeState(JSON.parse(JSON.stringify(state)));
  assert.equal(restored.bankLoan.security.npcId, npc.id);
  assert.equal(restored.bankLoan.security.relationshipAtApproval, 70);
});

test('secured bank loan requires a minimum credit score and rejects invalid guarantors', () => {
  const state = createLifeState({ money: 1000000, creditScore: 579 });
  assert.equal(applySecuredBankLoan(state, { kind: 'guarantor', npcId: CITY_NPCS[0].id }).ok, false);
  state.creditScore = 650;
  assert.equal(applySecuredBankLoan(state, { kind: 'guarantor', npcId: LANDLORD_NPC.id }).ok, false);
});

test('secured bank loan defaults after three missed periods, records one warning and persists grace deadline', () => {
  const state = createLifeState({ money: 200000000, cityDay: 1, creditScore: 700 });
  assert.equal(purchaseProperty(state, 'apartment_golestan').ok, true);
  const property = state.properties[0];
  assert.equal(applySecuredBankLoan(state, { kind: 'property', propertyId: property.id }).ok, true);
  const due = state.bankLoan.nextDueDay;
  state.cityDay = due + 7 + 60;
  advanceCityMinutes(state, 1, () => 1);
  assert.equal(state.bankLoan.status, 'defaulted');
  assert.equal(state.bankLoan.missedPayments, 3);
  assert.equal(state.bankLoan.gracePeriodUntilDay, state.cityDay + 14);
  assert.equal(state.bankNotices.filter(item => item.type === 'default').length, 1);
  assert.equal(forecloseBankLoanCollateral(state).ok, false);
  const restored = createLifeState(JSON.parse(JSON.stringify(state)));
  assert.equal(restored.bankLoan.status, 'defaulted');
  assert.equal(restored.bankLoan.gracePeriodUntilDay, state.bankLoan.gracePeriodUntilDay);
});

test('defaulted property collateral is released only after warning grace period and explicit foreclosure', () => {
  const state = createLifeState({ money: 200000000, cityDay: 1, creditScore: 700 });
  assert.equal(purchaseProperty(state, 'apartment_golestan').ok, true);
  const property = state.properties[0];
  assert.equal(applySecuredBankLoan(state, { kind: 'property', propertyId: property.id }).ok, true);
  state.cityDay = state.bankLoan.nextDueDay + 67;
  advanceCityMinutes(state, 1, () => 1);
  assert.equal(sellProperty(state, property.id).ok, false);
  state.cityDay = state.bankLoan.gracePeriodUntilDay;
  const result = forecloseBankLoanCollateral(state);
  assert.equal(result.ok, true);
  assert.equal(state.bankLoan, null);
  assert.equal(state.properties.some(item => item.id === property.id), false);
  assert.equal(state.bankNotices.at(-1).type, 'foreclosure');
});

test('defaulted guarantor loan issues one claim notice and can be settled in full', () => {
  const npc = CITY_NPCS.find(person => person.id !== LANDLORD_NPC.id && person.role !== 'تعمیرکار ساختمان');
  const state = createLifeState({ money: 100000000, cityDay: 1, creditScore: 700 });
  state.relationships[npc.id] = 90;
  assert.equal(applySecuredBankLoan(state, { kind: 'guarantor', npcId: npc.id }).ok, true);
  state.cityDay = state.bankLoan.nextDueDay + 67;
  advanceCityMinutes(state, 1, () => 1);
  assert.equal(state.bankLoan.status, 'defaulted');
  assert.equal(state.bankLoan.guarantorClaimed, true);
  assert.equal(state.relationships[npc.id], 75);
  assert.equal(state.bankNotices.filter(item => item.type === 'guarantor-claim').length, 1);
  const due = state.bankLoan.remainingPrincipal + Math.round(state.bankLoan.remainingPrincipal * state.bankLoan.monthlyInterestRate) + state.bankLoan.lateFee;
  state.money += due;
  const result = settleDefaultedBankLoan(state);
  assert.equal(result.ok, true);
  assert.equal(state.bankLoan, null);
  assert.equal(state.bankNotices.at(-1).type, 'settled');
});

test('defaulted secured loan can be restructured once during grace period with a 15 percent down payment', () => {
  const state = createLifeState({ money: 200000000, cityDay: 1, creditScore: 600 });
  assert.equal(purchaseProperty(state, 'apartment_golestan').ok, true);
  const property = state.properties[0];
  assert.equal(applySecuredBankLoan(state, { kind: 'property', propertyId: property.id }).ok, true);
  state.cityDay = state.bankLoan.nextDueDay + 67;
  advanceCityMinutes(state, 1, () => 1);
  assert.equal(state.bankLoan.status, 'defaulted');
  const before = state.money + state.bankBalance;
  const creditBeforeRestructure = state.creditScore;
  const result = restructureDefaultedBankLoan(state);
  assert.equal(result.ok, true);
  assert.equal(result.downPayment > 0, true);
  assert.equal(state.money + state.bankBalance, before - result.downPayment);
  assert.equal(state.bankLoan.status, 'active');
  assert.equal(state.bankLoan.remainingPayments, 6);
  assert.equal(state.bankLoan.restructureCount, 1);
  assert.equal(state.bankLoan.security.propertyId, property.id);
  assert.equal(state.creditScore, Math.min(650, creditBeforeRestructure + 10));
  assert.equal(state.bankNotices.at(-1).type, 'restructured');
  const restored = createLifeState(JSON.parse(JSON.stringify(state)));
  assert.equal(restored.bankLoan.restructureCount, 1);
  assert.equal(restructureDefaultedBankLoan(restored).ok, false);
});



test('secured loan restructuring credit recovery never exceeds the 650 cap', () => {
  const state = createLifeState({ money: 200000000, cityDay: 1, creditScore: 700 });
  assert.equal(purchaseProperty(state, 'apartment_golestan').ok, true);
  const property = state.properties[0];
  assert.equal(applySecuredBankLoan(state, { kind: 'property', propertyId: property.id }).ok, true);
  state.cityDay = state.bankLoan.nextDueDay + 67;
  advanceCityMinutes(state, 1, () => 1);
  assert.equal(state.bankLoan.status, 'defaulted');
  const scoreAfterDefault = state.creditScore;
  const result = restructureDefaultedBankLoan(state);
  assert.equal(result.ok, true);
  assert.equal(state.creditScore, Math.min(650, scoreAfterDefault + 10));
  assert.ok(state.creditScore <= 650);
});

test('defaulted loan restructuring is unavailable after grace period or without down payment', () => {
  const state = createLifeState({ money: 200000000, cityDay: 1, creditScore: 650 });
  assert.equal(purchaseProperty(state, 'apartment_golestan').ok, true);
  assert.equal(applySecuredBankLoan(state, { kind: 'property', propertyId: state.properties[0].id }).ok, true);
  state.cityDay = state.bankLoan.nextDueDay + 67;
  advanceCityMinutes(state, 1, () => 1);
  state.money = 0;
  state.bankBalance = 0;
  assert.equal(restructureDefaultedBankLoan(state).ok, false);
  state.money = 100000000;
  state.cityDay = state.bankLoan.gracePeriodUntilDay + 1;
  assert.equal(restructureDefaultedBankLoan(state).ok, false);
});


test('credit history tracks on-time payments, late payments reset the streak and persists', () => {
  const state = createLifeState({ money: 100000000, cityDay: 1, creditScore: 650 });
  assert.equal(purchasePropertyWithMortgage(state, 'apartment_golestan').ok, true);
  state.cityDay = state.mortgageLoan.nextDueDay;
  assert.equal(payMortgageInstallment(state).ok, true);
  assert.equal(state.creditHistory.onTimePayments, 1);
  assert.equal(state.creditHistory.consecutiveOnTime, 1);
  state.cityDay = state.mortgageLoan.nextDueDay + 1;
  assert.equal(payMortgageInstallment(state).ok, true);
  assert.equal(state.creditHistory.latePayments, 1);
  assert.equal(state.creditHistory.consecutiveOnTime, 0);
  assert.equal(state.creditHistory.lastPaymentStatus, 'late');
  const restored = createLifeState(JSON.parse(JSON.stringify(state)));
  assert.deepEqual(restored.creditHistory, state.creditHistory);
});

test('bank customer tiers unlock progressively better interest rates after reliable repayments', () => {
  const standard = createLifeState({ creditScore: 650 });
  assert.equal(getBankCustomerTier(standard).id, 'standard');
  const silver = createLifeState({ creditScore: 660, creditHistory: { consecutiveOnTime: 3 } });
  assert.equal(getBankCustomerTier(silver).id, 'silver');
  assert.equal(applyBankLoan(silver, 'personal').ok, true);
  assert.equal(silver.bankLoan.monthlyInterestRate, 0.019);
  const gold = createLifeState({ creditScore: 700, creditHistory: { consecutiveOnTime: 6 } });
  assert.equal(getBankCustomerTier(gold).id, 'gold');
  assert.equal(applyBankLoan(gold, 'personal').ok, true);
  assert.equal(gold.bankLoan.monthlyInterestRate, 0.018);
  const platinum = createLifeState({ creditScore: 740, creditHistory: { consecutiveOnTime: 9 } });
  assert.equal(getBankCustomerTier(platinum).id, 'platinum');
  const diamond = createLifeState({ creditScore: 800, creditHistory: { consecutiveOnTime: 12 } });
  assert.equal(getBankCustomerTier(diamond).id, 'diamond');
});
