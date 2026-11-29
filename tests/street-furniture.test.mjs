import test from 'node:test';
import assert from 'node:assert/strict';
import { buildAhvazStreetLightTransforms } from '../src/world/street-furniture.js';

const arterial={highway:'primary',width:14};
test('street lights are placed on both sides of long major roads',()=>{
 const lights=buildAhvazStreetLightTransforms([{way:arterial,a:{x:0,z:0},b:{x:120,z:0}}]);
 assert.ok(lights.length>=4);
 const firstPair=lights.slice(0,2);
 assert.ok(firstPair[0].z*firstPair[1].z<0);
});
test('minor roads, bridges, tunnels and short segments do not receive lights',()=>{
 assert.deepEqual(buildAhvazStreetLightTransforms([{way:{highway:'residential'},a:{x:0,z:0},b:{x:120,z:0}}]),[]);
 assert.deepEqual(buildAhvazStreetLightTransforms([{way:{...arterial,bridge:true},a:{x:0,z:0},b:{x:120,z:0}}]),[]);
 assert.deepEqual(buildAhvazStreetLightTransforms([{way:arterial,a:{x:0,z:0},b:{x:5,z:0}}]),[]);
});
test('street light generation is deterministic and bounded',()=>{
 const segments=[{way:arterial,a:{x:0,z:0},b:{x:1000,z:0}}];
 const first=buildAhvazStreetLightTransforms(segments,{maxTotal:7});
 assert.deepEqual(first,buildAhvazStreetLightTransforms(segments,{maxTotal:7}));
 assert.equal(first.length,7);
});
