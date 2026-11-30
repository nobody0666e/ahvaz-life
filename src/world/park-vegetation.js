// Deterministic, bounded palm placement inside mapped OSM green-space polygons.
// Placement is procedural and is not a survey of individual real-world trees.
function hashText(value) {
  let hash=2166136261;
  for(const char of String(value)){hash^=char.charCodeAt(0);hash=Math.imul(hash,16777619);}
  return hash>>>0;
}
function random01(seed) {
  let value=(seed+0x6D2B79F5)>>>0;
  value=Math.imul(value^(value>>>15),value|1);
  value^=value+Math.imul(value^(value>>>7),value|61);
  return ((value^(value>>>14))>>>0)/4294967296;
}
function inside(point,polygon) {
  let result=false;
  for(let i=0,j=polygon.length-1;i<polygon.length;j=i++){
    const a=polygon[i],b=polygon[j];
    if(((a.z>point.z)!==(b.z>point.z))&&point.x<(b.x-a.x)*(point.z-a.z)/(b.z-a.z+Number.EPSILON)+a.x)result=!result;
  }
  return result;
}
function blocked(point,footprints,clearance) {
  for(const item of footprints){
    const poly=item?.points||item;
    if(!Array.isArray(poly)||poly.length<3)continue;
    if(inside(point,poly))return true;
    for(let i=0;i<poly.length;i++){
      const a=poly[i],b=poly[(i+1)%poly.length],dx=b.x-a.x,dz=b.z-a.z,len2=dx*dx+dz*dz;
      if(len2<1e-8)continue;
      const t=Math.max(0,Math.min(1,((point.x-a.x)*dx+(point.z-a.z)*dz)/len2));
      if(Math.hypot(point.x-a.x-dx*t,point.z-a.z-dz*t)<clearance)return true;
    }
  }
  return false;
}
export function buildAhvazParkPalmTransforms(parks,buildingFootprints=[],options={}) {
  const spacing=Number.isFinite(options.spacing)?Math.max(7,options.spacing):16;
  const clearance=Number.isFinite(options.buildingClearance)?Math.max(.5,options.buildingClearance):3;
  const maxTotal=Number.isInteger(options.maxTotal)?Math.max(0,options.maxTotal):320;
  const maxPerPark=Number.isInteger(options.maxPerPark)?Math.max(0,options.maxPerPark):80;
  const trees=[];
  const heightAt=typeof options.heightAt==='function'?options.heightAt:null;
  for(const park of Array.isArray(parks)?parks:[]){
    const points=park?.points||[];
    if(points.length<3||maxTotal===0)continue;
    const xs=points.map(p=>p.x),zs=points.map(p=>p.z);
    const minX=Math.min(...xs),maxX=Math.max(...xs),minZ=Math.min(...zs),maxZ=Math.max(...zs);
    if(![minX,maxX,minZ,maxZ].every(Number.isFinite)||maxX-minX<spacing||maxZ-minZ<spacing)continue;
    const seed=hashText(park.id||String(minX)+':'+String(minZ));
    let parkCount=0,cell=0;
    for(let x=minX+spacing/2;x<maxX-spacing/2&&parkCount<maxPerPark&&trees.length<maxTotal;x+=spacing){
      for(let z=minZ+spacing/2;z<maxZ-spacing/2&&parkCount<maxPerPark&&trees.length<maxTotal;z+=spacing){
        const localSeed=(seed+Math.imul(++cell,2654435761))>>>0;
        const point={x:x+(random01(localSeed)-.5)*spacing*.55,z:z+(random01(localSeed^0x9e3779b9)-.5)*spacing*.55};
        if(!inside(point,points)||blocked(point,buildingFootprints,clearance))continue;
        const baseY=heightAt?heightAt(point):0;
        if(!Number.isFinite(baseY))continue;
        trees.push({x:point.x,z:point.z,baseY,height:3.8+random01(localSeed^0x85ebca6b)*2.1,yaw:random01(localSeed^0xc2b2ae35)*Math.PI*2,fronds:6});
        parkCount++;
      }
    }
  }
  return trees;
}
