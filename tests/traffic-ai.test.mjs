import test from 'node:test';
import assert from 'node:assert/strict';
import { getAhvazRouteSpeedLimit, getAhvazTrafficSignalPhase, getAhvazSignalMovementLimit, synchronizeTrafficSignalControllers, getAhvazPedestrianCrossingApproach, getAhvazPedestrianStopLimit, getAhvazPedestrianCrossingId, isAhvazPedestrianCrossingOccupied, shouldAhvazBusWaitAtSignal, getAhvazVehicleFollowingLimit, getAhvazVehicleFollowingSpeed, createAhvazTrafficRandom, getAhvazRouteTurnIntent, getAhvazVehicleLightState, isAhvazVehicleBraking, hasAhvazPlayerCompletedTurn, applyAhvazVehicleLightState, shouldAhvazVehicleRecoverFromStall, getAhvazJunctionYieldDirective, createAhvazTrafficSpatialIndex, getAhvazParkingCapacity, classifyAhvazParkingFacility, createAhvazParkingRegistry, reserveAhvazParkingSpot, releaseAhvazParkingSpot } from '../src/systems/traffic-ai.js';
test('mapped signal phases cycle green, amber, then red',()=>{const signal={phaseOffset:0};assert.equal(getAhvazTrafficSignalPhase(signal,0),'green');assert.equal(getAhvazTrafficSignalPhase(signal,15),'amber');assert.equal(getAhvazTrafficSignalPhase(signal,18),'red');assert.equal(getAhvazTrafficSignalPhase(signal,36),'green');});
test('signal offsets are deterministic and wrap across cycles',()=>{const signal={phaseOffset:7.5};assert.equal(getAhvazTrafficSignalPhase(signal,0),'green');assert.equal(getAhvazTrafficSignalPhase(signal,8),'amber');assert.equal(getAhvazTrafficSignalPhase(signal,11),'red');assert.equal(getAhvazTrafficSignalPhase(signal,28.5),'green');});

test('player vehicle cannot cross a red or amber stop line',()=>{
 assert.equal(getAhvazSignalMovementLimit(8,2,'red'),2);
 assert.ok(Math.abs(getAhvazSignalMovementLimit(4,2,'red')-0.6)<1e-12);
 assert.equal(getAhvazSignalMovementLimit(2,2,'red'),0);
 assert.ok(Math.abs(getAhvazSignalMovementLimit(4,2,'amber')-0.6)<1e-12);
});
test('player vehicle proceeds on green',()=>{
 assert.equal(getAhvazSignalMovementLimit(2,2,'green'),2);
});

test('opposing approaches at one controller receive alternating right-of-way',()=>{
 const signal={phaseOffset:0,axisX:1,axisZ:0};
 assert.equal(getAhvazTrafficSignalPhase(signal,0,{x:1,z:0}),'green');
 assert.equal(getAhvazTrafficSignalPhase(signal,0,{x:0,z:1}),'red');
 assert.equal(getAhvazTrafficSignalPhase(signal,15,{x:1,z:0}),'amber');
 assert.equal(getAhvazTrafficSignalPhase(signal,18,{x:1,z:0}),'red');
 assert.equal(getAhvazTrafficSignalPhase(signal,18,{x:0,z:1}),'green');
 assert.equal(getAhvazTrafficSignalPhase(signal,33,{x:0,z:1}),'amber');
});
test('nearby mapped signal heads share a deterministic junction controller',()=>{
 const input=[{id:'a',x:10,z:10,axisX:1,axisZ:0},{id:'b',x:18,z:12,axisX:0,axisZ:1},{id:'c',x:100,z:100,axisX:1,axisZ:0}];
 const grouped=synchronizeTrafficSignalControllers(input);
 assert.equal(grouped[0].controllerId,grouped[1].controllerId);
 assert.equal(grouped[0].phaseOffset,grouped[1].phaseOffset);
 assert.notEqual(grouped[0].controllerId,grouped[2].controllerId);
 assert.deepEqual(grouped,synchronizeTrafficSignalControllers(input));
 const separated=synchronizeTrafficSignalControllers([{id:'a',x:10,z:10,axisX:1,axisZ:0},{id:'d',x:33,z:12,axisX:1,axisZ:0}]);
 assert.notEqual(separated[0].controllerId,separated[1].controllerId);
});

test('vehicle approaches only aligned mapped pedestrian crossings in its lane',()=>{
 const crossings=[{roadId:'r-1',x:0,z:0,yaw:0,span:6}];
 const approach=getAhvazPedestrianCrossingApproach({x:-12,z:0},{x:1,z:0},crossings,24);
 assert.ok(approach);
 assert.equal(approach.crossingId,getAhvazPedestrianCrossingId(crossings[0]));
 assert.equal(approach.distance,12);
 assert.equal(getAhvazPedestrianCrossingApproach({x:-12,z:8},{x:1,z:0},crossings,24),null);
 assert.equal(getAhvazPedestrianCrossingApproach({x:0,z:-12},{x:0,z:1},crossings,24),null);
});
test('pedestrian requests stop vehicles before zebra stripes but do not stop traffic without a request',()=>{
 assert.equal(getAhvazPedestrianStopLimit(12,2,true),2);
 assert.ok(Math.abs(getAhvazPedestrianStopLimit(5.5,2,true)-0.7)<1e-9);
 assert.equal(getAhvazPedestrianStopLimit(4,2,true),0);
 assert.equal(getAhvazPedestrianStopLimit(4,2,false),2);
});
test('mapped crossing IDs remain stable across streamed chunk reloads',()=>{
 const first={roadId:'way-12',x:10.15,z:-4.24};
 const second={roadId:'way-12',x:10.15,z:-4.24};
 assert.equal(getAhvazPedestrianCrossingId(first),getAhvazPedestrianCrossingId(second));
});

test('vehicles yield while an NPC occupies a mapped crossing',()=>{const crossing={x:10,z:20,span:5};assert.equal(isAhvazPedestrianCrossingOccupied(crossing,[{x:10,z:20}]),true);assert.equal(isAhvazPedestrianCrossingOccupied(crossing,[{x:10,z:25}]),false);assert.equal(isAhvazPedestrianCrossingOccupied(crossing,[]),false);});
test('autonomous buses wait before mapped signals on red and amber, then proceed on green',()=>{
 const directive={distance:7.2,phase:'red',controllerId:'junction-1'};
 assert.equal(shouldAhvazBusWaitAtSignal(directive),true);
 assert.equal(shouldAhvazBusWaitAtSignal({...directive,phase:'amber'}),true);
 assert.equal(shouldAhvazBusWaitAtSignal({...directive,phase:'green'}),false);
 assert.equal(shouldAhvazBusWaitAtSignal({...directive,distance:9}),false);
 assert.equal(shouldAhvazBusWaitAtSignal(null),false);
 assert.equal(shouldAhvazBusWaitAtSignal({distance:2,phase:'red'},0),false);
});

test('autonomous vehicles preserve a safe gap behind a same-lane leader',()=>{
 assert.equal(getAhvazVehicleFollowingLimit(12,2,5.2),2);
 assert.ok(Math.abs(getAhvazVehicleFollowingLimit(6.2,2,5.2)-1)<1e-12);
 assert.equal(getAhvazVehicleFollowingLimit(4,2,5.2),0);
 assert.equal(getAhvazVehicleFollowingLimit(Infinity,2,5.2),2);
 assert.equal(getAhvazVehicleFollowingLimit(8,-1,5.2),0);
});

test('autonomous following speed uses leader speed and a braking-distance envelope',()=>{
 assert.equal(getAhvazVehicleFollowingSpeed(Infinity,0,3.2),3.2);
 assert.equal(getAhvazVehicleFollowingSpeed(5.2,0,3.2),0);
 assert.ok(getAhvazVehicleFollowingSpeed(6.2,0,3.2)<3.2);
 assert.ok(getAhvazVehicleFollowingSpeed(6.2,2,3.2)>getAhvazVehicleFollowingSpeed(6.2,0,3.2));
 assert.equal(getAhvazVehicleFollowingSpeed(20,2,3.2),3.2);
 assert.equal(getAhvazVehicleFollowingSpeed(10,2,-1),0);
});

test('traffic route randomizer is reproducible and stays inside the normalized range',()=>{
 const first=createAhvazTrafficRandom(8675309),second=createAhvazTrafficRandom(8675309);
 const a=Array.from({length:12},()=>first()),b=Array.from({length:12},()=>second());
 assert.deepEqual(a,b);
 assert.ok(a.every(value=>value>=0&&value<1));
 assert.notDeepEqual(a,Array.from({length:12},()=>createAhvazTrafficRandom(7)()));
});

test('route turn intent identifies left and right turns in the road plane',()=>{
 const left=getAhvazRouteTurnIntent([{x:0,z:0},{x:0,z:10},{x:8,z:10}]);
 const right=getAhvazRouteTurnIntent([{x:0,z:0},{x:0,z:10},{x:-8,z:10}]);
 assert.equal(left.direction,'right');
 assert.equal(right.direction,'left');
 assert.ok(left.angle<0);
 assert.ok(right.angle>0);
});
test('route turn intent ignores straight paths and degenerate segments',()=>{
 assert.equal(getAhvazRouteTurnIntent([{x:0,z:0},{x:0,z:10},{x:0,z:20}]),null);
 assert.equal(getAhvazRouteTurnIntent([{x:0,z:0},{x:0,z:0},{x:0,z:10}]),null);
 assert.equal(getAhvazRouteTurnIntent(null),null);
 assert.equal(getAhvazRouteTurnIntent([{x:0,z:0},{x:0,z:10}]),null);
});

test('vehicle light state blinks only the selected turn indicator and keeps brake lights independent',()=>{
 assert.deepEqual(getAhvazVehicleLightState('left',true,0),{turnSignal:'left',turnSignalOn:true,brakeLights:true,headlights:false});
 assert.deepEqual(getAhvazVehicleLightState('right',false,.5,true),{turnSignal:'right',turnSignalOn:false,brakeLights:false,headlights:true});
 assert.deepEqual(getAhvazVehicleLightState(null,true,.9),{turnSignal:null,turnSignalOn:false,brakeLights:true,headlights:false});
 assert.deepEqual(getAhvazVehicleLightState('hazard',false,0),{turnSignal:'hazard',turnSignalOn:true,brakeLights:false,headlights:false});
 assert.deepEqual(getAhvazVehicleLightState('hazard',false,.5),{turnSignal:'hazard',turnSignalOn:false,brakeLights:false,headlights:false});
 assert.equal(getAhvazVehicleLightState('left',false,1.3).turnSignalOn,true);
});

test('vehicle light state drives only the matching 3D lamp materials',()=>{
 const makeLamp=()=>({material:{emissiveIntensity:0}});
 const spots=[{intensity:0},{intensity:0}];
 const car={headlightSpots:spots,lightMeshes:{leftIndicator:makeLamp(),rightIndicator:makeLamp(),leftBrake:makeLamp(),rightBrake:makeLamp(),leftHeadlight:makeLamp(),rightHeadlight:makeLamp()}};
 assert.equal(applyAhvazVehicleLightState(car,{turnSignal:'left',turnSignalOn:true,brakeLights:true}),true);
 assert.equal(car.lightMeshes.leftIndicator.material.emissiveIntensity,2.4);
 assert.equal(car.lightMeshes.rightIndicator.material.emissiveIntensity,.04);
 assert.equal(car.lightMeshes.leftBrake.material.emissiveIntensity,2.1);
 assert.equal(car.lightMeshes.rightBrake.material.emissiveIntensity,2.1);
 assert.equal(car.lightMeshes.leftHeadlight.material.emissiveIntensity,.025);
 assert.deepEqual(spots.map(light=>light.intensity),[0,0]);
 applyAhvazVehicleLightState(car,{turnSignal:'right',turnSignalOn:false,brakeLights:false,headlights:true});
 assert.equal(car.lightMeshes.leftIndicator.material.emissiveIntensity,.04);
 assert.equal(car.lightMeshes.rightIndicator.material.emissiveIntensity,.04);
 applyAhvazVehicleLightState(car,{turnSignal:'hazard',turnSignalOn:true,brakeLights:false,headlights:false});
 assert.equal(car.lightMeshes.leftIndicator.material.emissiveIntensity,2.4);
 assert.equal(car.lightMeshes.rightIndicator.material.emissiveIntensity,2.4);
 assert.equal(car.lightMeshes.leftBrake.material.emissiveIntensity,.035);
 applyAhvazVehicleLightState(car,{turnSignal:'right',turnSignalOn:false,brakeLights:false,headlights:true});
 assert.equal(car.lightMeshes.leftHeadlight.material.emissiveIntensity,2.8);
 assert.equal(car.lightMeshes.rightHeadlight.material.emissiveIntensity,2.8);
 assert.deepEqual(spots.map(light=>light.intensity),[18,18]);
 assert.equal(applyAhvazVehicleLightState({},{}),false);
});

test('player brake lamps respond to brake input and measured speed reduction',()=>{
 assert.equal(isAhvazVehicleBraking(8,8,false),false);
 assert.equal(isAhvazVehicleBraking(8,7.2,false),true);
 assert.equal(isAhvazVehicleBraking(8,7.8,false),false);
 assert.equal(isAhvazVehicleBraking(0,0,true),true);
 assert.equal(isAhvazVehicleBraking(NaN,0,false),false);
});
test('player turn signal can clear after a wrapped heading change',()=>{
 const radians=degrees=>degrees*Math.PI/180;
 assert.equal(hasAhvazPlayerCompletedTurn(radians(10),radians(60)),true);
 assert.equal(hasAhvazPlayerCompletedTurn(radians(350),radians(30)),true);
 assert.equal(hasAhvazPlayerCompletedTurn(radians(10),radians(25)),false);
 assert.equal(hasAhvazPlayerCompletedTurn(NaN,0),false);
});

test('stalled traffic recovery is suppressed during controls and by cooldown',()=>{
 assert.equal(shouldAhvazVehicleRecoverFromStall(5,0,0),true);
 assert.equal(shouldAhvazVehicleRecoverFromStall(4.9,0,0),false);
 assert.equal(shouldAhvazVehicleRecoverFromStall(8,2,0),false);
 assert.equal(shouldAhvazVehicleRecoverFromStall(8,0,.4),false);
 assert.equal(shouldAhvazVehicleRecoverFromStall(NaN,0,0),false);
});

test('traffic spatial index limits neighbor checks to the requested radius', () => {
  const index = createAhvazTrafficSpatialIndex([
    { id: 'near', x: 2, z: 3 }, { id: 'edge', x: 6, z: 0 },
    { id: 'far', x: 40, z: 40 }, { id: 'invalid', x: NaN, z: 0 }
  ], 10);
  assert.deepEqual(index.query({ x: 0, z: 0 }, 6).map(item => item.id).sort(), ['edge', 'near']);
  assert.deepEqual(index.query({ x: NaN, z: 0 }, 6), []);
  assert.deepEqual(index.query({ x: 0, z: 0 }, 0), []);
});

test('unsignalized junction yields to a crossing vehicle approaching from the right',()=>{
 const position={x:0,z:0},direction={x:0,z:1};
 const fromRight={x:3,z:2,direction:{x:-1,z:0}};
 const fromLeft={x:-3,z:2,direction:{x:1,z:0}};
 const junction=[{id:'osm-junction-1',x:1,z:1,edges:[{id:'a'},{id:'b'},{id:'c'}]}];
 assert.equal(getAhvazJunctionYieldDirective(position,direction,[fromRight],7,junction)?.yield,true);
 assert.equal(getAhvazJunctionYieldDirective(position,direction,[fromLeft],7,junction),null);
});
test('junction priority ignores parallel, distant, receding and invalid traffic',()=>{
 const position={x:0,z:0},direction={x:0,z:1};
 const junction=[{id:'osm-junction-1',x:1,z:1,edges:[{id:'a'},{id:'b'},{id:'c'}]}];
 assert.equal(getAhvazJunctionYieldDirective(position,direction,[{x:2,z:2,direction:{x:0,z:1}}],7,junction),null);
 assert.equal(getAhvazJunctionYieldDirective(position,direction,[{x:3,z:12,direction:{x:-1,z:0}}],7,junction),null);
 assert.equal(getAhvazJunctionYieldDirective(position,direction,[{x:3,z:2,direction:{x:1,z:0}}],7,junction),null);
 assert.equal(getAhvazJunctionYieldDirective(position,direction,[{x:3,z:2,direction:{x:0,z:0}}],7,junction),null);
 assert.equal(getAhvazJunctionYieldDirective({x:NaN,z:0},direction,[],7,junction),null);
});
test('right-of-way ignores nearby crossing traffic unless both vehicles approach the same mapped OSM junction',()=>{
 const position={x:0,z:0},direction={x:0,z:1};
 const fromRight={x:3,z:2,direction:{x:-1,z:0}};
 const ordinaryRoadNode=[{id:'degree-two',x:1,z:1,edges:[{id:'a'},{id:'b'}]}];
 const distantJunction=[{id:'far-junction',x:20,z:20,edges:[{id:'a'},{id:'b'},{id:'c'}]}];
 assert.equal(getAhvazJunctionYieldDirective(position,direction,[fromRight]),null);
 assert.equal(getAhvazJunctionYieldDirective(position,direction,[fromRight],7,ordinaryRoadNode),null);
 assert.equal(getAhvazJunctionYieldDirective(position,direction,[fromRight],7,distantJunction),null);
});



test('traffic route speed uses the strictest mapped road segment and converts km/h to m/s', () => {
 const route=[
  {id:'a',edges:[{id:'b',cost:10,speedLimitKmh:50}]},
  {id:'b',edges:[{id:'c',cost:10,speedLimitKmh:20}]},
  {id:'c',edges:[]}
 ];
 assert.ok(Math.abs(getAhvazRouteSpeedLimit(route)-20/3.6)<1e-12);
 assert.ok(Math.abs(getAhvazRouteSpeedLimit([{id:'a'},{id:'b'}])-40/3.6)<1e-12);
 assert.ok(Math.abs(getAhvazRouteSpeedLimit(route,60)-20/3.6)<1e-12);
});


test('parking capacity reads mapped OSM tags and clamps unsafe values',()=>{
 assert.equal(getAhvazParkingCapacity({'parking:spaces':'18'}),18);
 assert.equal(getAhvazParkingCapacity({capacity:'999'}),200);
 assert.equal(getAhvazParkingCapacity({}),4);
});
test('parking facility classification distinguishes mapped lots, garages and street parking',()=>{
 assert.equal(classifyAhvazParkingFacility({amenity:'parking'}),'surface');
 assert.equal(classifyAhvazParkingFacility({amenity:'parking',parking:'underground'}),'underground');
 assert.equal(classifyAhvazParkingFacility({building:'garage'}),'building-garage');
 assert.equal(classifyAhvazParkingFacility({'parking:lane':'parallel'}),'street');
 assert.equal(classifyAhvazParkingFacility({amenity:'cafe'}),null);
});
test('parking reservations are unique, capacity-limited, idempotent and released on exit',()=>{
 const registry=createAhvazParkingRegistry([
  {id:'lot-a',x:0,z:0,tags:{amenity:'parking','parking:spaces':'2'}},
  {id:'not-parking',x:1,z:1,tags:{amenity:'cafe'}}
 ]);
 const first=reserveAhvazParkingSpot(registry,'car-1',{x:0,z:0},30);
 const same=reserveAhvazParkingSpot(registry,'car-1',{x:1,z:1},30);
 assert.equal(first.id,same.id);
 const second=reserveAhvazParkingSpot(registry,'car-2',{x:0,z:0},30);
 assert.ok(second);
 assert.notEqual(first.id,second.id);
 assert.equal(reserveAhvazParkingSpot(registry,'car-3',{x:0,z:0},30),null);
 assert.equal(releaseAhvazParkingSpot(registry,'car-1'),true);
 assert.equal(releaseAhvazParkingSpot(registry,'car-1'),false);
 assert.ok(reserveAhvazParkingSpot(registry,'car-3',{x:0,z:0},30));
});
test('parking registry ignores malformed facilities and respects search radius',()=>{
 const registry=createAhvazParkingRegistry([
  {id:'bad',x:NaN,z:0,tags:{amenity:'parking'}},
  {id:'far',x:100,z:100,tags:{amenity:'parking','parking:spaces':'1'}}
 ]);
 assert.equal(registry.facilities.length,1);
 assert.equal(reserveAhvazParkingSpot(registry,'car',{x:0,z:0},10),null);
 assert.equal(releaseAhvazParkingSpot(registry,'missing'),false);
});
