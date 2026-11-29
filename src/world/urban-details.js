// Procedural street furniture and road-detail pass for AHVAZ LIFE.
// These assets are generated locally at runtime, so no external model downloads are required.
export function createUrbanDetails(T, scene, materials, box, mat) {
  const white = mat(0xe6e0cf, 0.9);
  const lane = mat(0xd6c7a2, 0.92);
  const metal = mat(0x414b50, 0.62);
  const concrete = mat(0x8f8b80, 0.95);
  const glass = new T.MeshStandardMaterial({ color: 0x80a9b3, roughness: 0.22, metalness: 0.18, transparent: true, opacity: 0.42 });
  const darkGlass = new T.MeshStandardMaterial({ color: 0x263e48, roughness: 0.28, metalness: 0.2 });
  const leaf = mat(0x426b49, 0.92);
  const trunk = mat(0x77583c, 0.96);
  const signMat = new T.MeshStandardMaterial({ color: 0xf0d49a, roughness: 0.8, emissive: 0x30200a });
  const detailGroup = new T.Group();
  detailGroup.name = 'AhvazUrbanDetails';
  scene.add(detailGroup);

  const add = (w,h,d,x,y,z,m,cast=false) => {
    const o = new T.Mesh(new T.BoxGeometry(w,h,d), m);
    o.position.set(x,y+h/2,z);
    o.castShadow = cast;
    o.receiveShadow = true;
    detailGroup.add(o);
    return o;
  };
  const cylinder = (r1,r2,h,x,y,z,m,segments=8) => {
    const o = new T.Mesh(new T.CylinderGeometry(r1,r2,h,segments),m);
    o.position.set(x,y+h/2,z);
    o.castShadow = true;
    detailGroup.add(o);
    return o;
  };
  const makeSign = (label, x, y, z, width=3.2) => {
    const canvas = document.createElement('canvas');
    canvas.width = 512; canvas.height = 128;
    const ctx = canvas.getContext('2d');
    ctx.fillStyle = '#263b43'; ctx.fillRect(0,0,512,128);
    ctx.strokeStyle = '#d8b36b'; ctx.lineWidth = 9; ctx.strokeRect(5,5,502,118);
    ctx.fillStyle = '#f7e8c6'; ctx.font = 'bold 54px Tahoma, Arial';
    ctx.textAlign = 'center'; ctx.textBaseline = 'middle'; ctx.fillText(label,256,66);
    const tex = new T.CanvasTexture(canvas);
    tex.colorSpace = T.SRGBColorSpace;
    const material = new T.MeshStandardMaterial({ map: tex, roughness: 0.72, emissive: 0x171008 });
    const mesh = new T.Mesh(new T.PlaneGeometry(width, width*0.25), material);
    mesh.position.set(x,y,z);
    detailGroup.add(mesh);
    return mesh;
  };

  // Lane separators and zebra crossings make the broad grid read as actual streets.
  for (let road=-160; road<=160; road+=40) {
    for (let p=-280; p<=280; p+=14) {
      if (Math.abs(p%40)<9) continue;
      add(5,0.025,0.16,p,0.095,road,lane);
      add(0.16,0.025,5,road,0.095,p,lane);
    }
    for (let k=-1;k<=1;k++) {
      for (let n=-4;n<=4;n++) {
        add(1.15,0.035,0.72,road+n*1.65,0.105,k*2.15+road-9,white);
        add(0.72,0.035,1.15,road-9,0.105,road+n*1.65,white);
      }
    }
  }

  // Raised curbs and tactile paving at selected crossings.
  for (let road=-160;road<=160;road+=40) {
    add(600,0.22,0.34,0,0.12,road-6.15,concrete);
    add(600,0.22,0.34,0,0.12,road+6.15,concrete);
    add(0.34,0.22,600,road-6.15,0.12,0,concrete);
    add(0.34,0.22,600,road+6.15,0.12,0,concrete);
  }

  // Date palms, planted in the pedestrian strips, with individually modelled fronds.
  function palm(x,z,scale=1) {
    cylinder(0.22*scale,0.34*scale,4.8*scale,x,0,z,trunk,7);
    const crownY=4.65*scale;
    for (let i=0;i<9;i++) {
      const a=i*Math.PI*2/9;
      const frond=new T.Mesh(new T.ConeGeometry(0.19*scale,3.3*scale,5),leaf);
      frond.position.set(x+Math.sin(a)*1.15*scale,crownY+0.35*scale,z+Math.cos(a)*1.15*scale);
      frond.rotation.z=Math.cos(a)*0.95;
      frond.rotation.x=Math.sin(a)*0.95;
      frond.castShadow=true;
      detailGroup.add(frond);
    }
    const dates=new T.Mesh(new T.SphereGeometry(0.24*scale,7,6),mat(0x8b542c));
    dates.position.set(x,crownY-0.35*scale,z); detailGroup.add(dates);
  }
  for(let z=-145;z<=145;z+=29) {
    palm(-14,z,0.82); palm(14,z+8,0.78);
    if(z%58===0) palm(91,z+12,0.88);
  }

  // Benches, litter bins and planter boxes along the main pedestrian routes.
  function bench(x,z,rot=0) {
    const g=new T.Group(); g.position.set(x,0,z); g.rotation.y=rot; detailGroup.add(g);
    const seat=new T.Mesh(new T.BoxGeometry(2.1,0.14,0.58),mat(0x88623f));
    seat.position.y=0.62; g.add(seat);
    const back=new T.Mesh(new T.BoxGeometry(2.1,0.72,0.12),mat(0x88623f));
    back.position.set(0,1.02,-0.23); g.add(back);
    for(const xx of [-0.78,0.78]) {
      const leg=new T.Mesh(new T.BoxGeometry(0.12,0.62,0.48),metal);
      leg.position.set(xx,0.31,0); g.add(leg);
    }
  }
  for(let z=-120;z<=120;z+=60) {
    bench(-19,z,Math.PI/2);
    cylinder(0.42,0.48,0.95,19,0,z,metal,10);
    add(2.2,0.48,1.1,-19,0,z+3.1,materials.sidewalk);
  }

  // Bus shelters: roof, transparent side panels, bench and a Persian stop sign.
  for(const z of [-120,0,120]) {
    const x=31;
    add(5.8,0.18,2.5,x,3.05,z,metal,true);
    for(const dx of [-2.65,2.65]) for(const dz of [-1.05,1.05]) cylinder(0.07,0.07,3.0,x+dx,0,z+dz,metal,8);
    const panel=new T.Mesh(new T.BoxGeometry(5.2,2.3,0.06),glass);
    panel.position.set(x,1.65,z-1.05); detailGroup.add(panel);
    add(4.5,0.12,0.58,x,0.72,z+0.45,mat(0x775b43));
    makeSign('ایستگاه اتوبوس',x,2.45,z+1.32,4.6);
  }

  // Small street kiosks and shopfront accents give the blocks a lived-in scale.
  const shopColors=[0x9b5c43,0x4c7180,0x9a8755,0x647b5a];
  for(let z=-120;z<=120;z+=60) {
    const x=-34;
    const color=mat(shopColors[(Math.abs(z/60))%shopColors.length]);
    add(5.2,3.3,4.2,x,0,z,color,true);
    add(5.35,0.24,4.35,x,3.3,z,metal);
    add(4.2,1.65,0.12,x,0.72,z+2.16,darkGlass);
    add(4.6,0.12,0.65,x,2.65,z+2.32,signMat);
    makeSign(z===0?'سوپرمارکت':'فروشگاه',x,2.9,z+2.43,4.0);
    for(const dx of [-1.4,1.4]) add(0.18,2.1,0.18,x+dx,0,z+2.28,metal);
  }

  // Traffic lights at selected junctions.
  for(const [x,z] of [[-40,-40],[40,40],[-80,80],[80,-80]]) {
    cylinder(0.09,0.09,5.4,x+8,0,z+8,metal,9);
    add(0.48,1.45,0.42,x+7.76,4.25,z+8,metal);
    for(let i=0;i<3;i++) {
      const bulb=new T.Mesh(new T.SphereGeometry(0.13,9,7),mat([0xd94a3e,0xe0b84d,0x4f9b63][i]));
      bulb.position.set(x+8,5.42-i*0.43,z+8.23); detailGroup.add(bulb);
    }
  }

  // River promenade railing and low waterfront lights.
  for(let z=-180;z<=180;z+=8) {
    cylinder(0.045,0.045,1.15,115,0.1,z,metal,7);
    if(z%16===0) add(30,0.07,0.07,130,0.72,z,metal);
  }
  return detailGroup;
}
