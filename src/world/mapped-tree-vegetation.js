// Render transforms for individually mapped OSM trees. Missing dimensions are conservative estimates.
import { isBlockedByFootprints } from './ahvaz-osm-world.js';

function finiteHeight(value) {
  const parsed=Number.parseFloat(String(value??'').replace(/[^0-9.]/g,''));
  return Number.isFinite(parsed)&&parsed>=2&&parsed<=25?parsed:null;
}
export function buildAhvazMappedTreeTransforms(trees,buildingFootprints=[],options={}) {
  const maxTotal=Number.isInteger(options.maxTotal)?Math.max(0,options.maxTotal):1200;
  const clearance=Number.isFinite(options.buildingClearance)?Math.max(.5,options.buildingClearance):1.6;
  const heightAt=typeof options.heightAt==='function'?options.heightAt:null;
  const result=[];
  for(const tree of Array.isArray(trees)?trees:[]) {
    if(result.length>=maxTotal)break;
    if(!tree||!Number.isFinite(tree.x)||!Number.isFinite(tree.z))continue;
    const point={x:tree.x,z:tree.z};
    if(isBlockedByFootprints(point,buildingFootprints,clearance))continue;
    const tags=tree.tags||{};
    const species=String(tags.species||'').toLowerCase();
    const palm=String(tags.leaf_type||'').toLowerCase()==='palm'||/palm|date/.test(species);
    const height=finiteHeight(tags.height)??(palm?5.8:5.2);
    const baseY=heightAt?heightAt(point):0;
    if(!Number.isFinite(baseY))continue;
    result.push({
      id:String(tree.id??result.length),
      x:point.x,z:point.z,baseY,height,
      crownRadius:palm?1.05:(String(tags.leaf_type||'').toLowerCase()==='needleleaved'?1.25:1.65),
      kind:palm?'palm':'broadleaf',
      yaw:Number.isFinite(tree.yaw)?tree.yaw:((result.length*2.399963229728653)%(Math.PI*2))
    });
  }
  return result;
}
