// Procedural PBR surfaces for the AHVAZ LIFE city. Generated locally; no external texture request.
function makeNoiseTexture(THREE, kind, repeatX, repeatY) {
  const canvas = document.createElement('canvas');
  canvas.width = 512;
  canvas.height = 512;
  const ctx = canvas.getContext('2d');
  const palettes = {
    asphalt: ['#30363a','#45494a','#252b2e'],
    concrete: ['#b9b3a7','#d0c9bc','#99958c'],
    sand: ['#bba47d','#d0b98e','#a78f68'],
    plaster: ['#c5bca9','#ded4c0','#aaa18f']
  };
  const colors = palettes[kind] || palettes.concrete;
  ctx.fillStyle = colors[0];
  ctx.fillRect(0,0,512,512);
  let seed = kind.length * 971;
  const random = () => { seed = (seed * 1664525 + 1013904223) >>> 0; return seed / 4294967296; };
  for (let i=0;i<kind==='asphalt'?0:0;i++) {}
  const count = kind === 'asphalt' ? 8500 : kind === 'sand' ? 6500 : 4200;
  for (let i=0;i<count;i++) {
    const shade = colors[Math.floor(random()*colors.length)];
    const size = kind === 'asphalt' ? .4 + random()*2.2 : .7 + random()*2.8;
    ctx.globalAlpha = .12 + random()*.32;
    ctx.fillStyle = shade;
    ctx.fillRect(random()*512,random()*512,size,size);
  }
  ctx.globalAlpha = 1;
  if (kind === 'concrete') {
    ctx.strokeStyle = '#77736b'; ctx.globalAlpha = .2; ctx.lineWidth = 2;
    for (let i=1;i<8;i++) { const p=i*64; ctx.beginPath();ctx.moveTo(p,0);ctx.lineTo(p,512);ctx.moveTo(0,p);ctx.lineTo(512,p);ctx.stroke(); }
  }
  if (kind === 'asphalt') {
    ctx.strokeStyle = '#171b1d';ctx.globalAlpha=.35;ctx.lineWidth=1.5;
    for(let i=0;i<9;i++){let x=random()*512,y=random()*512;ctx.beginPath();ctx.moveTo(x,y);for(let j=0;j<4;j++){x+=(random()-.5)*24;y+=random()*16;ctx.lineTo(x,y)}ctx.stroke()}
  }
  const texture = new THREE.CanvasTexture(canvas);
  texture.wrapS = texture.wrapT = THREE.RepeatWrapping;
  texture.repeat.set(repeatX,repeatY);
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.anisotropy = 8;
  texture.needsUpdate = true;
  return texture;
}

export function createRealisticCityMaterials(THREE) {
  const asphaltMap = makeNoiseTexture(THREE,'asphalt',18,18);
  const concreteMap = makeNoiseTexture(THREE,'concrete',5,5);
  const sandMap = makeNoiseTexture(THREE,'sand',14,14);
  const plasterMap = makeNoiseTexture(THREE,'plaster',2,3);
  const asphalt = new THREE.MeshStandardMaterial({color:0xffffff,map:asphaltMap,roughness:.96});
  const sidewalk = new THREE.MeshStandardMaterial({color:0xffffff,map:concreteMap,roughness:.92});
  const sand = new THREE.MeshStandardMaterial({color:0xffffff,map:sandMap,roughness:1});
  const facade = new THREE.MeshStandardMaterial({color:0xffffff,map:plasterMap,roughness:.88});
  const water = new THREE.MeshPhysicalMaterial({color:0x287f91,roughness:.2,metalness:.08,clearcoat:.65,clearcoatRoughness:.16});
  const glass = new THREE.MeshPhysicalMaterial({color:0x6796a5,roughness:.18,metalness:.18,transparent:true,opacity:.78,clearcoat:1});
  const window = new THREE.MeshStandardMaterial({color:0x263f4c,roughness:.2,metalness:.15,emissive:0x182b38,emissiveIntensity:.16});
  const trunk = new THREE.MeshStandardMaterial({color:0x745139,roughness:1});
  const leaf = new THREE.MeshStandardMaterial({color:0x426b4c,roughness:.9,side:THREE.DoubleSide});
  const white = new THREE.MeshStandardMaterial({color:0xe6dfcf,roughness:.78});
  const yellow = new THREE.MeshStandardMaterial({color:0xe2bd67,roughness:.65});
  const dark = new THREE.MeshStandardMaterial({color:0x27323a,roughness:.7,metalness:.12});
  const roof = new THREE.MeshStandardMaterial({color:0x77766f,map:concreteMap,roughness:.95});
  const roadLine = new THREE.MeshStandardMaterial({color:0xe6dfc9,roughness:.8});
  const metal = new THREE.MeshStandardMaterial({color:0x555d61,roughness:.42,metalness:.72});
  return {asphalt,sidewalk,sand,water,glass,trunk,leaf,white,yellow,dark,facade,window,roof,roadLine,metal};
}
