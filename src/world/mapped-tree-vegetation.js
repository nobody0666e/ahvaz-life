// Render transforms for individually mapped OSM trees. Missing dimensions are conservative estimates.
function blocked(point,footprints,clearance) {
 for(const item of footprints||[]) {
  const polygon=item?.points||item;if(!Array.isArray(polygon)||polygon.length<3)continue;
  let inside=false;
  for(let i=0,j=polygon.length-1;i<polygon.length;j=i++) {
   const a=polygon[i],b=polygon[j],dx=b.x-a.x,dz=b.z-a.z,len2=dx*dx+dz*dz;
   if(len2>0){const t=Math.max(0,Math.min(1,((point.x-a.x)*dx+(point.z-a.z)*dz)/len2));if(Math.hypot(point.x-a.x-dx*t,point.z-a.z-dz*t)<clearance)return true;}
   if((a.z>point.z)!==(b.z>point.z)&&point.x<(b.x-a.x)*(point.z-a.z)/(b.z-a.z+Number.EPSILON)+a.x)inside=!inside;
  }
  if(inside)return true;
 }
 return false;
}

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
    if(blocked(point,buildingFootprints,clearance))continue;
    const tags=tree.tags||{};
    const species=String(tags.species||'').toLowerCase();
    const palm=String(tags.leaf_type||'').toLowerCase()==='palm'||/palm|date|dactylifera/.test(species);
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
