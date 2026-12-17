// Approximate ground-shadow query for mapped street trees.
const clamp=(value,min,max)=>Math.max(min,Math.min(max,value));

export function getAhvazTreeShadeAt(point,trees,sunDirection={x:0,y:1,z:0},options={}) {
  if(!point||!Number.isFinite(point.x)||!Number.isFinite(point.z))return {isShaded:false,treeId:null,shadowLength:0};
  const sx=Number(sunDirection.x)||0,sy=Number(sunDirection.y)||0,sz=Number(sunDirection.z)||0;
  const horizontal=Math.hypot(sx,sz);
  if(sy<=0.04||!horizontal)return {isShaded:false,treeId:null,shadowLength:0};
  const awayX=-sx/horizontal,awayZ=-sz/horizontal;
  const maxShadow=Number.isFinite(options.maxShadowLength)?clamp(options.maxShadowLength,2,60):32;
  for(const tree of Array.isArray(trees)?trees:[]) {
    if(!tree||!Number.isFinite(tree.x)||!Number.isFinite(tree.z)||!Number.isFinite(tree.height))continue;
    const dx=point.x-tree.x,dz=point.z-tree.z;
    const along=dx*awayX+dz*awayZ;
    const across=Math.abs(dx*awayZ-dz*awayX);
    const canopyRadius=Number.isFinite(tree.crownRadius)?Math.max(.5,tree.crownRadius):1.5;
    const shadowLength=clamp(tree.height*horizontal/sy,canopyRadius, maxShadow);
    const width=tree.kind==='palm'?Math.max(1.05,canopyRadius):Math.max(1.5,canopyRadius*1.25);
    const withinCanopy=Math.hypot(dx,dz)<=canopyRadius;
    if(withinCanopy||(along>=0&&along<=shadowLength&&across<=width)) {
      return {isShaded:true,treeId:tree.id??null,shadowLength:Math.round(shadowLength*10)/10,along,across};
    }
  }
  return {isShaded:false,treeId:null,shadowLength:0};
}
