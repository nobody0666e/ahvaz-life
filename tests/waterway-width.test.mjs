import test from 'node:test';
import assert from 'node:assert/strict';
import { getAhvazWaterwayWidth } from '../src/world/ahvaz-osm-world.js';

test('Karun river waterways receive a river-scale width instead of a narrow stream strip',()=>{
 assert.equal(getAhvazWaterwayWidth({tags:{waterway:'river'}}),140);
});
test('mapped widths take precedence and are converted from feet',()=>{
 assert.equal(getAhvazWaterwayWidth({tags:{waterway:'river',width:'300'}}),300);
 assert.equal(getAhvazWaterwayWidth({tags:{waterway:'river',width:"100 ft"}}),30.48);
});
test('canals, streams, drains and unknown waterways use bounded class estimates',()=>{
 assert.equal(getAhvazWaterwayWidth({tags:{waterway:'canal'}}),18);
 assert.equal(getAhvazWaterwayWidth({tags:{waterway:'stream'}}),4.5);
 assert.equal(getAhvazWaterwayWidth({tags:{waterway:'drain'}}),2.5);
 assert.equal(getAhvazWaterwayWidth({tags:{waterway:'unknown'}}),5.5);
 assert.equal(getAhvazWaterwayWidth({tags:{waterway:'river',width:'9000'}}),140);
});
