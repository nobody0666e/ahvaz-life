// Procedural bridge safety rails and support piers derived from OSM bridge-tagged road segments.
// This is structural visualization inferred from mapped bridge geometry, not surveyed engineering data.
export function buildAhvazBridgeTransforms(segments, options = {}) {
  const maxTotal = Number.isInteger(options.maxTotal) ? Math.max(0, options.maxTotal) : 1600;
  const railOffset = Number.isFinite(options.railOffset) ? Math.max(0.2, options.railOffset) : 0.45;
  const pierSpacing = Number.isFinite(options.pierSpacing) ? Math.max(10, options.pierSpacing) : 24;
  const rails = [], piers = [];
  for (const item of Array.isArray(segments) ? segments : []) {
    const { way, a, b } = item || {};
    if (!way?.bridge || !a || !b || ![a.x,a.z,b.x,b.z].every(Number.isFinite)) continue;
    const dx=b.x-a.x,dz=b.z-a.z,length=Math.hypot(dx,dz);
    if (length < 8) continue;
    const width=Math.max(2.5,Math.min(40,Number(way.width)||6));
    const deckY=Number.isFinite(item.elevation)?item.elevation:Math.max(.65,.45+Math.max(0,Number(way.layer)||0)*.35);
    const yaw=Math.atan2(-dz,dx),nx=-dz/length,nz=dx/length;
    for (const side of [-1,1]) {
      rails.push({x:(a.x+b.x)/2+nx*(width/2+railOffset)*side,z:(a.z+b.z)/2+nz*(width/2+railOffset)*side,yaw,length,height:1.05,deckY});
      if(rails.length>=maxTotal)return {rails:rails.slice(0,maxTotal),piers};
    }
    for(let distance=pierSpacing/2;distance<length-pierSpacing/3;distance+=pierSpacing){
      const height=Math.max(3.2,deckY+3.2);
      piers.push({x:a.x+dx*distance/length,z:a.z+dz*distance/length,height,deckY});
      if(rails.length+piers.length>=maxTotal)return {rails,piers:piers.slice(0,Math.max(0,maxTotal-rails.length))};
    }
  }
  return {rails,piers};
}
