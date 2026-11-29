// Procedural PBR surfaces for AHVAZ LIFE. Textures are generated locally for reliable offline fallbacks.
function seededRandom(seed) {
  let value = seed >>> 0;
  return () => { value = (value * 1664525 + 1013904223) >>> 0; return value / 4294967296; };
}

function makeAlbedoTexture(THREE, kind, repeatX, repeatY) {
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = 1024;
  const ctx = canvas.getContext('2d');
  const palettes = {
    asphalt: ['#30363a','#45494a','#252b2e','#555858'],
    concrete: ['#b9b3a7','#d0c9bc','#99958c'],
    sand: ['#bba47d','#d0b98e','#a78f68'],
    plaster: ['#c5bca9','#ded4c0','#aaa18f'],
    brick: ['#8c5944','#a66d54','#754936']
  };
  const colors = palettes[kind] || palettes.concrete;
  const random = seededRandom(kind.length * 971 + 37);
  ctx.fillStyle = colors[0];
  ctx.fillRect(0,0,1024,1024);
  const count = kind === 'asphalt' ? 10500 : kind === 'sand' ? 7200 : 5200;
  for (let i=0;i<count;i++) {
    ctx.globalAlpha = .10 + random()*.30;
    ctx.fillStyle = colors[Math.floor(random()*colors.length)];
    const size = kind === 'asphalt' ? .45 + random()*2.2 : .7 + random()*2.8;
    ctx.fillRect(random()*1024,random()*1024,size,size);
  }
  ctx.globalAlpha = 1;
  if (kind === 'concrete' || kind === 'plaster') {
    ctx.strokeStyle = kind === 'concrete' ? '#77736b' : '#81786a';
    ctx.globalAlpha = .16;
    ctx.lineWidth = 2;
    for (let i=1;i<9;i++) {
      const p=i*128;
      ctx.beginPath();ctx.moveTo(p,0);ctx.lineTo(p,1024);ctx.moveTo(0,p);ctx.lineTo(1024,p);ctx.stroke();
    }
  }
  if (kind === 'asphalt') {
    ctx.strokeStyle = '#171b1d';ctx.globalAlpha=.28;ctx.lineWidth=1.6;
    for(let i=0;i<14;i++){
      let x=random()*1024,y=random()*1024;
      ctx.beginPath();ctx.moveTo(x,y);
      for(let j=0;j<4;j++){x+=(random()-.5)*24;y+=(random()-.5)*24;ctx.lineTo(x,y);}
      ctx.stroke();
    }
  }
  if (kind === 'brick') {
    ctx.globalAlpha=.45;ctx.strokeStyle='#4b342b';ctx.lineWidth=4;
    for(let row=0;row<8;row++){
      const y=row*128;ctx.beginPath();ctx.moveTo(0,y);ctx.lineTo(1024,y);ctx.stroke();
      for(let col=0;col<4;col++){const x=col*256+(row%2)*64;ctx.beginPath();ctx.moveTo(x,y);ctx.lineTo(x,y+64);ctx.stroke();}
    }
  }
  ctx.globalAlpha=1;
  const texture = new THREE.CanvasTexture(canvas);
  texture.wrapS = texture.wrapT = THREE.RepeatWrapping;
  texture.repeat.set(repeatX,repeatY);
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.anisotropy = Math.min(16, THREE?.Texture?.DEFAULT_ANISOTROPY || 16);
  texture.needsUpdate = true;
  return texture;
}

function makeHeightTexture(THREE, kind, repeatX, repeatY) {
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = 1024;
  const ctx = canvas.getContext('2d');
  const random = seededRandom(kind.length * 1877 + 91);
  ctx.fillStyle = '#888888';ctx.fillRect(0,0,1024,1024);
  const count = kind === 'asphalt' ? 46000 : 24800;
  for(let i=0;i<count;i++){
    const v=Math.floor(92+random()*76);
    ctx.fillStyle='rgb('+v+','+v+','+v+')';
    const size=kind==='asphalt'?.8+random()*3.2:1+random()*4;
    ctx.fillRect(random()*1024,random()*1024,size,size);
  }
  if(kind==='asphalt'){
    ctx.strokeStyle='#555555';ctx.globalAlpha=.45;ctx.lineWidth=1;
    for(let i=0;i<12;i++){let x=random()*1024,y=random()*1024;ctx.beginPath();ctx.moveTo(x,y);for(let j=0;j<3;j++){x+=(random()-.5)*22;y+=(random()-.5)*22;ctx.lineTo(x,y);}ctx.stroke();}
  }
  ctx.globalAlpha=1;
  const texture=new THREE.CanvasTexture(canvas);
  texture.wrapS=texture.wrapT=THREE.RepeatWrapping;
  texture.repeat.set(repeatX,repeatY);
  texture.anisotropy=Math.min(16, THREE?.Texture?.DEFAULT_ANISOTROPY || 16);
  texture.needsUpdate=true;
  return texture;
}

export function createRealisticCityMaterials(THREE) {
  const asphaltMap=makeAlbedoTexture(THREE,'asphalt',18,18);
  const concreteMap=makeAlbedoTexture(THREE,'concrete',5,5);
  const sandMap=makeAlbedoTexture(THREE,'sand',14,14);
  const plasterMap=makeAlbedoTexture(THREE,'plaster',2,3);
  const brickMap=makeAlbedoTexture(THREE,'brick',2,2);
  const asphaltHeight=makeHeightTexture(THREE,'asphalt',18,18);
  const concreteHeight=makeHeightTexture(THREE,'concrete',5,5);
  const plasterHeight=makeHeightTexture(THREE,'plaster',2,3);
  const asphalt=new THREE.MeshStandardMaterial({color:0xffffff,map:asphaltMap,bumpMap:asphaltHeight,bumpScale:.11,roughness:.96,roughnessMap:asphaltHeight});
  const sidewalk=new THREE.MeshStandardMaterial({color:0xffffff,map:concreteMap,bumpMap:concreteHeight,bumpScale:.07,roughness:.92,roughnessMap:concreteHeight});
  const sand=new THREE.MeshStandardMaterial({color:0xffffff,map:sandMap,roughness:1});
  const facade=new THREE.MeshStandardMaterial({color:0xffffff,map:plasterMap,bumpMap:plasterHeight,bumpScale:.04,roughness:.88});
  const brick=new THREE.MeshStandardMaterial({color:0xffffff,map:brickMap,bumpMap:plasterHeight,bumpScale:.04,roughness:.9});
  const water=new THREE.MeshPhysicalMaterial({color:0x287f91,roughness:.2,metalness:.08,clearcoat:.65,clearcoatRoughness:.16});
  const glass=new THREE.MeshPhysicalMaterial({color:0x6796a5,roughness:.18,metalness:.18,transparent:true,opacity:.78,clearcoat:1});
  const window=new THREE.MeshStandardMaterial({color:0x263f4c,roughness:.2,metalness:.15,emissive:0x182b38,emissiveIntensity:.16});
  const trunk=new THREE.MeshStandardMaterial({color:0x745139,roughness:1});
  const leaf=new THREE.MeshStandardMaterial({color:0x426b4c,roughness:.9,side:THREE.DoubleSide});
  const white=new THREE.MeshStandardMaterial({color:0xe6dfcf,roughness:.78});
  const yellow=new THREE.MeshStandardMaterial({color:0xe2bd67,roughness:.65});
  const dark=new THREE.MeshStandardMaterial({color:0x27323a,roughness:.7,metalness:.12});
  const roof=new THREE.MeshStandardMaterial({color:0x77766f,map:concreteMap,bumpMap:concreteHeight,bumpScale:.04,roughness:.95});
  const roadLine=new THREE.MeshStandardMaterial({color:0xe6dfc9,roughness:.8});
  const metal=new THREE.MeshStandardMaterial({color:0x555d61,roughness:.42,metalness:.72});
  return {asphalt,sidewalk,sand,water,glass,trunk,leaf,white,yellow,dark,facade,brick,window,roof,roadLine,metal};
}
