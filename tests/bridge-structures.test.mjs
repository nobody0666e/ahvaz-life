import test from 'node:test';
import assert from 'node:assert/strict';
import { buildAhvazBridgeTransforms } from '../src/world/bridge-structures.js';

const bridge={highway:'primary',bridge:'yes',width:12};
test('mapped bridges receive two parallel guardrails and support piers',()=>{
 const result=buildAhvazBridgeTransforms([{way:bridge,a:{x:0,z:0},b:{x:120,z:0}}]);
 assert.equal(result.rails.length,2);
 assert.ok(result.rails[0].z*result.rails[1].z<0);
 assert.ok(Math.abs(result.rails[0].yaw)<1e-9,'rail long axis must align with the east-west bridge');
 assert.ok(result.piers.length>=3);
 assert.equal(result.rails[0].deckY,.65);
 assert.ok(result.piers[0].height>result.piers[0].deckY);
});
test('non-bridges, short segments and malformed geometry are ignored',()=>{
 assert.deepEqual(buildAhvazBridgeTransforms([{way:{highway:'primary'},a:{x:0,z:0},b:{x:120,z:0}}]),{rails:[],piers:[]});
 assert.deepEqual(buildAhvazBridgeTransforms([{way:bridge,a:{x:0,z:0},b:{x:3,z:0}}]),{rails:[],piers:[]});
 assert.deepEqual(buildAhvazBridgeTransforms([{way:bridge,a:{x:NaN,z:0},b:{x:120,z:0}}]),{rails:[],piers:[]});
});
test('bridge structure generation is deterministic and bounded',()=>{
 const input=[{way:bridge,a:{x:0,z:0},b:{x:500,z:0}}];
 const first=buildAhvazBridgeTransforms(input,{maxTotal:9});
 assert.deepEqual(first,buildAhvazBridgeTransforms(input,{maxTotal:9}));
 assert.ok(first.rails.length+first.piers.length<=9);
});
