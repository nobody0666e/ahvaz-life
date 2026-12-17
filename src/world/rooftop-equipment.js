// Procedural rooftop water tanks inspired by common low-rise Iranian urban roofs.
// These are visual estimates, not individually surveyed rooftop assets.
function stableHash(value){
  let hash=2166136261;
  for(const char of String(value??'')){hash^=char.charCodeAt(0);hash=Math.imul(hash,16777619);}
  return hash>>>0;
}
function polygonArea(points){
  let area=0;
  for(let i=0;i<points.length;i++){
    const a=points[i],b=points[(i+1)%points.length];
    area+=a[0]*b[1]-b[0]*a[1];
  }
  return Math.abs(area)*.5;
}
export function buildRooftopWaterTankTransforms(buildings=[],{maxTotal=1200,selectionRate=.62}={}){
  const limit=Number.isFinite(maxTotal)?Math.max(0,Math.floor(maxTotal)):1200;
  const rate=Number.isFinite(selectionRate)?Math.max(0,Math.min(1,selectionRate)):.62;
  const output=[];
  for(const building of buildings||[]){
    if(output.length>=limit)break;
    const points=building?.points||[];
    if(points.length<4)continue;
    const tags=building.tags||{};
    const kind=String(tags.building||'').toLowerCase();
    const eligible=['house','detached','semidetached_house','terrace','bungalow','apartments','residential','dormitory'].includes(kind);
    if(!eligible)continue;
    const roof=String(tags['roof:shape']||'').toLowerCase();
    if(['gabled','hipped','pyramidal','skillion','mansard'].includes(roof))continue;
    const height=Number(building.height);
    if(!Number.isFinite(height)||height<4||height>45)continue;
    const area=polygonArea(points);
    if(area<38||area>1800)continue;
    const hash=stableHash(building.id);
    if(hash/0xffffffff>=rate)continue;
    const center=points.reduce((sum,p)=>({x:sum.x+p[0]/points.length,z:sum.z+p[1]/points.length}),{x:0,z:0});
    const radius=area>450?0.78:0.62;
    output.push({
      id:String(building.id??'unknown'),
      x:center.x+( ((hash>>>8)%101)/100-.5 )*Math.min(1.2,radius),
      z:center.z+( ((hash>>>16)%101)/100-.5 )*Math.min(1.2,radius),
      y:height+0.9,
      radius,
      height:1.55,
      yaw:((hash>>>4)%6283)/1000,
      estimated:true
    });
  }
  return output;
}
