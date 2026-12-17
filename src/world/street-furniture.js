// Deterministic street-light placement derived from mapped major-road segments.
// Placement is an inferred visual furnishing layer, not a surveyed asset inventory.
import { classifyAhvazRoad } from './ahvaz-road-data.js';

export function buildAhvazStreetLightTransforms(segments, options = {}) {
  const spacing = Number.isFinite(options.spacing) ? Math.max(18, options.spacing) : 38;
  const sidewalkWidth = Number.isFinite(options.sidewalkWidth) ? Math.max(0.8, options.sidewalkWidth) : 1.7;
  const maxTotal = Number.isInteger(options.maxTotal) ? Math.max(0, options.maxTotal) : 1200;
  const result = [];
  for (const item of Array.isArray(segments) ? segments : []) {
    const { way, a, b } = item || {};
    if (!way || !a || !b || ![a.x,a.z,b.x,b.z].every(Number.isFinite)) continue;
    const category = classifyAhvazRoad(way.highway);
    if (!['arterial','collector'].includes(category) || way.bridge || way.tunnel) continue;
    const dx=b.x-a.x,dz=b.z-a.z,length=Math.hypot(dx,dz);
    if (length < spacing) continue;
    const width=Math.max(1,Math.min(45,Number(way.width)||3.5));
    const nx=-dz/length,nz=dx/length;
    const curbWidth=Number.isFinite(options.curbWidth)?Math.max(0.08,options.curbWidth):0.18;
    // Put the pole at the sidewalk center, outside the curb instead of in the roadway.
    const offset=width/2+curbWidth+sidewalkWidth/2;
    for(let distance=spacing/2;distance<length;distance+=spacing){
      const x=a.x+dx*distance/length,z=a.z+dz*distance/length;
      for(const side of [-1,1]){
        result.push({x:x+nx*offset*side,z:z+nz*offset*side,yaw:Math.atan2(-nx*side,-nz*side),height:5.8});
        if(result.length>=maxTotal)return result;
      }
    }
  }
  return result;
}
