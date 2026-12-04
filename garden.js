import * as THREE from './vendor/three.module.js';
import { candlePositions, bouquetPositions } from './offering-places.js';
import { createSilhouettes } from './silhouettes.js?v=mist';

// The garden is hand-composed, with repeatable natural variation between stems and stones.
function randomSource(seed) {
  return () => {
    seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
    return seed / 4294967296;
  };
}

export function mountGarden(container, initialState = {}, onZoomChange = () => {}) {
  const rand = randomSource(0x5eed);
  const between = (a, b) => a + (b - a) * rand();
  const pick = values => values[Math.floor(rand() * values.length)];
  const V = (x, y, z) => new THREE.Vector3(x, y, z);
  const col = value => new THREE.Color(value);
  const shade = (value, multiplier) => col(value).multiplyScalar(multiplier);
  const tau = Math.PI * 2;
  const renderer = new THREE.WebGLRenderer({ alpha: true, antialias: true, powerPreference: 'low-power' });
  renderer.setClearColor(0x000000, 0);
  renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 1.8));
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = THREE.PCFSoftShadowMap;
  renderer.shadowMap.autoUpdate = false;
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  const canvas = renderer.domElement;
  canvas.style.cssText = 'display:block;width:100%;height:100%;touch-action:pan-y;cursor:grab';
  canvas.setAttribute('aria-label', 'FFF 的纪念园。石碑旁有一棵树，石径通往烛光和白花。可用方向键转动视角，按 Home 回到正面。');
  canvas.tabIndex = 0;
  canvas.setAttribute('role', 'img');
  container.append(canvas);
  const scene = new THREE.Scene();
  const garden = new THREE.Group();
  scene.add(garden);
  const camera = new THREE.OrthographicCamera(-5, 5, 4, -4, 0.1, 55);
  scene.add(new THREE.HemisphereLight(0xe7f5ff, 0x798b73, 1.52));
  const moon = new THREE.DirectionalLight(0xf7f0ce, 2.45);
  moon.position.set(-4, 10, 5);
  moon.castShadow = true;
  Object.assign(moon.shadow.camera, { left: -6.3, right: 6.3, top: 6.3, bottom: -6.3, near: 1, far: 25 });
  moon.shadow.mapSize.set(1024, 1024);
  moon.shadow.bias = -0.0005;
  moon.shadow.normalBias = 0.025;
  scene.add(moon);
  const rim = new THREE.DirectionalLight(0xa5c8ff, 1.1);
  rim.position.set(4, 5, -6);
  scene.add(rim);
  const materials = new Map();
  const material = (color, options = {}) => {
    const k = color + JSON.stringify(options);
    if (!materials.has(k)) materials.set(k, new THREE.MeshStandardMaterial({ color, roughness: 0.91, ...options }));
    return materials.get(k);
  };
  const palettes = {
    rock: ['#404b4d', '#495556', '#66716b', '#555e60', '#586263', '#424f52', '#747970'],
    grass: ['#63775e', '#60775d', '#708266', '#728366', '#6e8064', '#718264'],
    leaves: ['#9ba882', '#a9b48e', '#bcc19e', '#8fa27f', '#99ad8c', '#abb899', '#c1c4a1'],
    blades: ['#8c9972', '#9ea985', '#697e5c', '#758d6c', '#b1b08d'],
    stone: ['#b4b3a0', '#aaa994', '#b6b7a7', '#9fa69b', '#b4b39f']
  };
  const polyMaterial = material('#ffffff', { vertexColors: true, side: THREE.DoubleSide, flatShading: true });
  // Batch the small hand-shaped triangles so grasses, foliage and rock strata cost few draw calls.
  function batch() {
    const positions = [], colors = [];
    return {
      tri(a, b, c, color) {
        for (const v of [a, b, c]) positions.push(v.x, v.y, v.z);
        for (let i = 0; i < 3; i++) colors.push(color.r, color.g, color.b);
      },
      flush(parent = garden, cast = true) {
        const geo = new THREE.BufferGeometry();
        geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
        geo.setAttribute('color', new THREE.Float32BufferAttribute(colors, 3));
        geo.computeVertexNormals();
        const mesh = new THREE.Mesh(geo, polyMaterial);
        mesh.castShadow = cast;
        mesh.receiveShadow = true;
        parent.add(mesh);
        return mesh;
      }
    };
  }
  function mesh(geometry, mat, parent, x, y, z) {
    const obj = new THREE.Mesh(geometry, mat);
    obj.position.set(x, y, z);
    obj.castShadow = obj.receiveShadow = true;
    parent.add(obj);
    return obj;
  }
  function box(parent, x, y, z, w, h, d, color) {
    return mesh(new THREE.BoxGeometry(w, h, d), material(color), parent, x, y, z);
  }
  function tube(out, points, widths, sides, baseColor) {
    const rings = points.map((p, i) => {
      const direction = points[Math.min(points.length - 1, i + 1)].clone().sub(points[Math.max(0, i - 1)]).normalize();
      const side = direction.clone().cross(V(0, 0, 1)).normalize();
      const up = direction.clone().cross(side).normalize();
      return Array.from({ length: sides }, (_, j) => p.clone()
        .addScaledVector(side, Math.cos(tau * j / sides) * widths[i])
        .addScaledVector(up, Math.sin(tau * j / sides) * widths[i]));
    });
    for (let j = 0; j < sides; j++) {
      const bark = shade(baseColor, between(0.80, 1.12));
      const k = (j + 1) % sides;
      for (let i = 1; i < rings.length; i++) {
        out.tri(rings[i-1][j], rings[i-1][k], rings[i][j], bark);
        out.tri(rings[i-1][k], rings[i][k], rings[i][j], bark);
      }
    }
  }
  const terrain = batch();
  const N = 38;
  const rimPoints = Array.from({ length: N }, (_, i) => {
    const a = i * tau / N;
    const r = 1 + 0.046 * Math.cos(3 * a + 1) + 0.036 * Math.sin(7 * a) + between(-0.035, 0.035);
    return V(Math.cos(a) * 3.86 * r, between(-0.06, -0.005), Math.sin(a) * 2.66 * r);
  });
  function joinRings(low, high, palette) {
    for (let i = 0; i < N; i++) {
      const j = (i + 1) % N;
      const h = pick(palette);
      terrain.tri(low[i], high[i], low[j], col(h));
      terrain.tri(low[j], high[i], high[j], shade(h, between(0.82, 1.12)));
    }
  }
  let topRing = rimPoints;
  for (const [scale, depth, variation, palette] of [
    [1.008, -0.16, 0.07, ['#637351', '#6c7658', '#69745a']],
    [0.99, -0.35, 0.09, ['#564f42', '#525547', '#555749']],
    [0.99, -0.42, 0.09, ['#717369', '#77796c', '#59675b']],
    [0.94, -0.94, 0.22, palettes.rock],
    [0.78, -1.38, 0.21, ['#424d50', '#3c484d', '#526064', '#556160']],
    [0.43, -1.66, 0.19, ['#374347', '#465257', '#3f4c4f']],
    [0.035, -1.79, 0.07, ['#414d50', '#38444a']]
  ]) {
    const next = rimPoints.map(v => V(v.x * scale + between(-0.035, 0.035), depth + between(-variation, variation), v.z * scale + between(-0.03, 0.03)));
    joinRings(next, topRing, palette);
    topRing = next;
  }
  topRing = rimPoints;
  for (const s of [0.8, 0.55, 0.30, 0.11]) {
    const next = rimPoints.map(v => V(v.x * s, between(-0.015, 0.012), v.z * s));
    joinRings(topRing, next, palettes.grass);
    topRing = next;
  }
  for (let i = 0; i < N; i++) terrain.tri(V(0, 0, 0), topRing[(i+1)%N], topRing[i], col('#6f8062'));
  terrain.flush();
  // A shallow, chipped stone is built with a slanted bevel and an irregular polygon footprint.
  function slab(out, x, y, z, w, h, d, angle, color, sides = 8) {
    const points = Array.from({length: sides}, (_, i) => {
      const t = i / sides * tau + between(-0.09, 0.09);
      const dx = Math.cos(t) * w * between(0.88, 1.04);
      const dz = Math.sin(t) * d * between(0.88, 1.04);
      return [dx * Math.cos(angle) - dz * Math.sin(angle), dx * Math.sin(angle) + dz * Math.cos(angle)];
    });
    for (let i = 0; i < sides; i++) {
      const [ax,az] = points[i], [bx,bz] = points[(i+1)%sides];
      const a = V(x+ax,y,z+az), b = V(x+bx,y,z+bz);
      const c = V(x+ax*0.90,y+h,z+az*0.90), e = V(x+bx*0.90,y+h,z+bz*0.90);
      const edge = shade(color, between(0.66,0.85));
      out.tri(a,c,b,edge); out.tri(b,c,e,edge);
      out.tri(c,V(x,y+h*1.03,z),e,shade(color,between(0.96,1.04)));
    }
  }
  const stones = batch();
  const path = [[-0.63,2.41,0.46],[-0.33,2.04,0.49],[-0.13,1.63,0.44],[0.24,1.28,0.46],[0.46,0.94,0.43],[0.65,0.59,0.45]];
  for (const [x,z,w] of path) slab(stones,x,0,z,w,between(0.07,0.105),0.19,between(-0.28,0.17),pick(palettes.stone));
  for (let i=0; i<120; i++) {
    const a = rand()*tau, r = between(0.74,0.97);
    const x=3.67*r*Math.cos(a), z=2.54*r*Math.sin(a);
    const s=between(0.032,0.145)*(i%8===0?1.8:1);
    slab(stones,x,-0.012,z,s,0.6*s,s*0.71,rand()*3,pick(['#828a7d','#92978a','#6f7a6b','#a0a18e']),7);
  }
  stones.flush();
  const grove=batch(), leaves=batch();
  const base=V(-1.88,0,-0.64);
  const T=(x,y,z)=>base.clone().add(V(x,y,z));
  const trunk=[T(0,0,0),T(-0.20,0.45,0.04),T(-0.23,0.98,0.04),T(-0.05,1.51,0),T(0.14,1.96,-0.07),T(0.19,2.48,-0.07),T(0.44,2.95,-0.03),T(0.78,3.38,-0.06)];
  tube(grove,trunk,[0.25,0.19,0.147,0.115,0.093,0.067,0.04,0.012],9,'#766f5d');
  for(let i=0;i<9;i++){
    const a=tau*i/9, spread=between(0.45,0.77);
    tube(grove,[T(-0.06,0.32,0),T(Math.cos(a)*0.23,0.085,Math.sin(a)*0.23),T(Math.cos(a)*spread,-0.005,Math.sin(a)*spread)],[0.1,0.085,0.014],6,'#736e58');
  }
  // Each bough ends in a slightly flattened fan of individual, folded leaves.
  function foliage(center, radius) {
    const tint=pick(palettes.leaves);
    const count=Math.round(91*radius+17);
    for(let i=0;i<count;i++){
      const theta=rand()*tau, radial=Math.sqrt(rand());
      const dx=Math.cos(theta)*radial*radius, dz=Math.sin(theta)*radial*radius*0.82;
      const y=center.y+radius*(0.18*(1-radial*radial)+between(-0.14,0.15));
      const p=V(center.x+dx,y,center.z+dz);
      const l=between(0.095,0.215), a=theta+between(-1.7,1.7), w=l*between(0.3,0.51);
      const ex=Math.cos(a)*l, ez=Math.sin(a)*l, wx=-Math.sin(a)*w, wz=Math.cos(a)*w;
      const end=V(p.x+ex,y+between(-0.065,0.06),p.z+ez);
      const mid=p.clone().lerp(end,0.50); mid.y+=0.019;
      const c=shade(rand()<0.7?tint:pick(palettes.leaves),between(0.80,1.12));
      for(const sign of [-1,1]){
        const side=V(mid.x+wx*sign,mid.y-0.011,mid.z+wz*sign);
        leaves.tri(p,side,mid,c);leaves.tri(mid,side,end,c);
      }
    }
  }
  const limbs=[
    [2,-1.42,2.23,0.42],[3,-1.56,2.58,-0.53],[3,-0.92,2.84,0.72],
    [4,-0.82,3.04,-0.28],[4,0.66,2.90,0.73],[5,1.36,3.12,0.27],
    [5,0.54,3.35,-0.83],[6,-0.19,3.60,-0.35],[6,1.10,3.65,0.15],
    [6,0.72,3.83,-0.27],[3,-0.43,2.49,-0.94],[4,0.89,2.64,-0.53]
  ];
  for(const [idx,x,y,z] of limbs) {
    const start=trunk[idx], end=T(x,y,z);
    const mid=start.clone().lerp(end,0.43); mid.y-=0.14;
    const elbow=start.clone().lerp(end,0.75); elbow.y-=0.10;
    tube(grove,[start,mid,elbow,end],[0.085,0.062,0.032,0.011],7,'#7d7560');
    for(let j=0;j<7;j++) {
      const a=j*tau/7+rand()*0.6;
      const origin=mid.clone().lerp(end,between(0.1,1));
      const tip=origin.clone().add(V(Math.cos(a)*between(0.28,0.63),between(0.14,0.43),Math.sin(a)*between(0.27,0.55)));
      const fork=origin.clone().lerp(tip,0.54); fork.y-=0.045;
      tube(grove,[origin,fork,tip],[0.028,0.016,0.006],5,'#877f67');
      foliage(tip,between(0.32,0.64));
    }
  }
  grove.flush(); leaves.flush();

  const monument = new THREE.Group();
  monument.position.set(0.79,0,-0.70);
  monument.rotation.y=0.18;
  garden.add(monument);
  box(monument,0,0.095,0.04,1.90,0.19,1.20,'#858b80');
  box(monument,0,0.23,0.01,1.64,0.15,0.88,'#b0b0a0');
  box(monument,0,0.36,0,1.41,0.14,0.67,'#9a9f90');
  function arch(w, shoulder, rise) {
    const s=new THREE.Shape(), r=w/2;
    s.moveTo(-r,0); s.lineTo(r,0); s.lineTo(r,shoulder);
    s.bezierCurveTo(r,shoulder+rise*0.59,r*0.50,shoulder+rise,0,shoulder+rise);
    s.bezierCurveTo(-r*0.50,shoulder+rise,-r,shoulder+rise*0.59,-r,shoulder);
    s.closePath(); return s;
  }
  const body=arch(1.14,1.35,0.52);
  mesh(new THREE.ExtrudeGeometry(body,{depth:0.32,bevelEnabled:true,bevelThickness:0.055,bevelSize:0.055,bevelSegments:2,curveSegments:15}),material('#b9baac'),monument,0,0.425,-0.18);
  // Paint the recessed panel at high resolution to keep the inscription legible when enlarged.
  const panel=document.createElement('canvas'); panel.width=512; panel.height=860;
  const ctx=panel.getContext('2d');
  function archPath(pad) {
    const l=28+pad,r=484-pad,top=40+pad,bottom=834-pad,shoulder=245;
    ctx.beginPath();ctx.moveTo(l,bottom);ctx.lineTo(r,bottom);ctx.lineTo(r,shoulder);
    ctx.bezierCurveTo(r,top+75,374,top,256,top);ctx.bezierCurveTo(138,top,l,top+75,l,shoulder);ctx.closePath();
  }
  ctx.save();archPath(0);ctx.clip();ctx.fillStyle='#b6b8a9';ctx.fillRect(0,0,512,860);
  for(let i=0;i<24000;i++){
    ctx.fillStyle=rand()<0.5?'rgba(60,62,49,.10)':'rgba(255,252,225,.15)';
    ctx.fillRect(rand()*512,rand()*860,between(0.6,2.2),between(0.5,1.7));
  }
  for (const [offset,color,width] of [[1,'#838679',5],[7,'#d4d6c6',3],[19,'#959889',2]]) {
    archPath(offset);ctx.strokeStyle=color;ctx.lineWidth=width;ctx.stroke();
  }
  ctx.strokeStyle='#7d8271';ctx.lineWidth=3;
  ctx.beginPath();ctx.moveTo(235,280);ctx.quadraticCurveTo(249,251,280,227);ctx.stroke();
  for(let i=0;i<3;i++){
    const px=248+i*8,py=259-i*9;
    ctx.beginPath();ctx.ellipse(px-4,py-6,3.8,10,-0.5,0,tau);ctx.stroke();
    ctx.beginPath();ctx.ellipse(px+7,py+2,9,3.2,-0.4,0,tau);ctx.stroke();
  }
  ctx.textAlign='center';ctx.font='126px Georgia, "Times New Roman", serif';
  ctx.fillStyle='#d6d6c8';ctx.fillText('FFF',258,485);ctx.fillStyle='#585f54';ctx.fillText('FFF',256,482);
  ctx.fillStyle='#747a69';ctx.fillRect(191,545,130,2);
  ctx.restore();
  const panelTexture=new THREE.CanvasTexture(panel);panelTexture.colorSpace=THREE.SRGBColorSpace;
  const face=mesh(new THREE.PlaneGeometry(1.16,1.86),new THREE.MeshStandardMaterial({map:panelTexture,transparent:true,roughness:1,depthWrite:false}),monument,0,1.35,0.201);
  face.castShadow=false;

  const plants=batch();
  const safeToPlant=(x,z)=>!path.some(([px,pz,w])=>Math.hypot((x-px)/w,(z-pz)/0.22)<1.10)&&!(Math.abs(x-.79)<.99&&Math.abs(z+.7)<.71);
  for(let k=0;k<850;k++){
    const a=rand()*tau,r=Math.sqrt(rand())*0.94;
    const x=Math.cos(a)*3.77*r,z=Math.sin(a)*2.57*r;
    if(!safeToPlant(x,z))continue;
    for(let j=0;j<between(3,7);j++){
      const angle=rand()*tau,h=between(0.06,0.205),w=between(0.009,0.018);
      const xx=x+between(-0.045,0.045),zz=z+between(-0.045,0.045);
      const foot=V(xx,0,zz), tip=V(xx+Math.cos(angle)*h*0.57,h,zz+Math.sin(angle)*h*0.57);
      plants.tri(foot,V(xx+w*Math.sin(angle),0,zz-w*Math.cos(angle)),tip,col(pick(palettes.blades)));
    }
  }
  function daisy(out,x,z,h,size) {
    const lean=between(-0.06,0.06),tip=V(x+lean,h,z+lean*0.3);
    out.tri(V(x-0.008,0,z),V(x+0.009,0,z+0.004),tip,col('#78895d'));
    const mid=V(x+lean*0.45,h*0.48,z);
    out.tri(mid,mid.clone().add(V(0.025,0.052,0.004)),mid.clone().add(V(0.09,0.088,0.032)),col('#8d9b73'));
    for(let j=0;j<7;j++) {
      const a=j*tau/7, dx=Math.cos(a),dz=Math.sin(a);
      const outer=V(tip.x+dx*size,h+size*0.24,tip.z+dz*size);
      const l=V(tip.x+(dx*.67-dz*.30)*size,h+size*.22,tip.z+(dz*.67+dx*.30)*size);
      const r=V(tip.x+(dx*.67+dz*.30)*size,h+size*.22,tip.z+(dz*.67-dx*.30)*size);
      const color=col(pick(['#f0efdb','#f6f3e0','#e1e6d4']));
      out.tri(tip,l,outer,color);out.tri(tip,outer,r,color);
    }
    slab(out,tip.x,h+0.003,tip.z,size*0.25,0.008,size*0.25,0,'#d5b86c',6);
  }
  for(const [cx,cz,spread,n] of [[-2.36,.96,.64,35],[-1.59,1.76,.36,13],[2.40,0.35,.48,32],[2.38,-1.46,.40,17],[-0.46,-1.72,.42,17],[-1.50,-.09,.37,21],[1.39,1.43,.43,18]]){
    for(let i=0;i<n;i++){
      const a=rand()*tau,r=Math.sqrt(rand())*spread,x=cx+Math.cos(a)*r,z=cz+Math.sin(a)*r;
      if(safeToPlant(x,z))daisy(plants,x,z,between(0.14,0.31),between(0.035,0.071));
    }
  }
  plants.flush(garden,false);
  // A simple wooden seat at the far edge gives the vigil a human scale.
  const bench=new THREE.Group();bench.position.set(2.47,0,-0.70);bench.rotation.y=-0.66;garden.add(bench);
  for(const x of [-0.47,0.47]){
    box(bench,x,0.16,0.14,0.065,0.32,0.07,'#605e4d');
    box(bench,x,0.35,-0.13,0.065,0.70,0.07,'#676654');
  }
  for(const z of [-0.12,0.005,0.13])box(bench,0,0.33,z,1.19,0.064,0.10,'#9b896a');
  for(const y of [0.54,0.68])box(bench,0,y,-0.145,1.19,0.091,0.056,'#aa9677');

  const glowCanvas=document.createElement('canvas');glowCanvas.width=glowCanvas.height=64;
  const gc=glowCanvas.getContext('2d'),gradient=gc.createRadialGradient(32,32,0,32,32,32);
  gradient.addColorStop(0,'rgba(255,242,182,1)');gradient.addColorStop(.14,'rgba(255,201,112,.76)');gradient.addColorStop(.47,'rgba(255,169,69,.20)');gradient.addColorStop(1,'rgba(255,153,50,0)');
  gc.fillStyle=gradient;gc.fillRect(0,0,64,64);
  const glowMap=new THREE.CanvasTexture(glowCanvas);glowMap.colorSpace=THREE.SRGBColorSpace;
  const haloMaterial=new THREE.SpriteMaterial({map:glowMap,color:0xffe2a7,transparent:true,depthWrite:false,blending:THREE.AdditiveBlending});
  function halo(parent,x,y,z,scale){
    const sprite=new THREE.Sprite(haloMaterial);sprite.position.set(x,y,z);sprite.scale.setScalar(scale);parent.add(sprite);return sprite;
  }
  const candles=[];
  for(const [x,y,z,h] of candlePositions){
    const g=new THREE.Group();g.position.set(x,y,z);garden.add(g);
    const r=h*0.31;
    const wax=mesh(new THREE.CylinderGeometry(r,r*1.04,h,12),material('#e2c990'),g,0,h/2,0);
    const pool=mesh(new THREE.CylinderGeometry(r*1.09,r*1.15,.014,12),material('#d2b57d'),g,0,.007,0);
    const tip=new THREE.Group();g.add(tip);tip.position.y=h;
    mesh(new THREE.CylinderGeometry(r*.91,r*.94,.014,12),material('#bda678'),tip,0,0,0);
    mesh(new THREE.CylinderGeometry(.009,.009,.038,5),material('#74604a'),tip,0,.015,0);
    const flame=mesh(new THREE.SphereGeometry(1,8,6),new THREE.MeshBasicMaterial({color:0xffedb1}),tip,0,.065,0);
    flame.scale.set(.027,.063,.025);flame.castShadow=false;
    candles.push({g, wax, pool, tip, h, flame, glow:halo(tip,0,.06,0,.43), phase:rand()*tau, strength:1});
  }
  const bouquets=[];
  const dryStem=col('#80724c'), dryPetal=col('#ac8c63');
  for(const [x,z,n] of bouquetPositions){
    const g=new THREE.Group(); g.position.set(x,.015,z); garden.add(g);
    const bunch=batch(), wilted=[], dryColors=[];
    for(let j=0;j<n;j++){
      const a=j*tau/n, h=between(.29,.50), dx=Math.cos(a)*between(.035,.18),dz=Math.sin(a)*between(.035,.18);
      let petals=false;
      // Record the same vertices at full wilt. Each stem bends outwards and
      // each petal curls down around its own flower head.
      const stem={
        tri(p,q,r,color) {
          bunch.tri(p,q,r,color);
          const dry=petals?dryPetal:dryStem;
          for(const v of [p,q,r]){
            const bend=h*(Math.min(1,v.y/h)**2);
            const curl=petals?Math.hypot(v.x-dx,v.z-dz)*1.18:0;
            wilted.push(v.x+Math.cos(a)*bend*.34, v.y-bend*.48-curl, v.z+Math.sin(a)*bend*.34);
            dryColors.push(dry.r,dry.g,dry.b);
          }
        }
      };
      tube(stem,[V(0,0,0),V(dx*.30,h*.50,dz*.30),V(dx,h,dz)],[.009,.007,.005],4,'#829265');
      for(const sign of [-1,1]){
        const side=V(dx*.60+sign*.065,h*.46,dz*.64);
        stem.tri(V(dx*.12,h*.16,dz*.14),side,V(dx+sign*.12,h*.73,dz+.035),col('#91a378'));
      }
      petals=true;
      for(let k=0;k<6;k++){
        const angle=k*tau/6, ux=Math.cos(angle),uz=Math.sin(angle),s=.074;
        const root=V(dx,h-.023,dz),edge=V(dx+ux*s,h+s*.75,dz+uz*s);
        const l=V(dx+ux*s*.73-uz*.035,h+s*.38,dz+uz*s*.73+ux*.035);
        const rr=V(dx+ux*s*.73+uz*.035,h+s*.38,dz+uz*s*.73-ux*.035);
        stem.tri(root,l,edge,col('#e7ebd8'));stem.tri(root,edge,rr,col('#f8f6e8'));
      }
    }
    const flowers=bunch.flush(g,false);
    flowers.geometry.morphAttributes.position=[new THREE.Float32BufferAttribute(wilted,3)];
    flowers.geometry.morphAttributes.color=[new THREE.Float32BufferAttribute(dryColors,3)];
    flowers.updateMorphTargets();
    bouquets.push(flowers);
  }
  const fireflies=Array.from({length:17},()=> {
    const a=rand()*tau,r=between(1.1,3.65);
    const home=V(Math.cos(a)*r,between(.32,1.37),Math.sin(a)*r*.65);
    return {sprite:halo(garden,home.x,home.y,home.z,.09),home,phase:rand()*tau};
  });
  const reduced=window.matchMedia('(prefers-reduced-motion: reduce)');
  const target=V(-.13,.92,0),angle=.36,elevation=.405;
  let orbit=0,pitch=0,goalOrbit=0,goalPitch=0;
  function aim(){
    const a=angle+orbit,e=elevation+pitch;
    camera.position.set(target.x+14*Math.sin(a)*Math.cos(e),target.y+14*Math.sin(e),target.z+14*Math.cos(a)*Math.cos(e));
    camera.lookAt(target);camera.updateMatrixWorld();
  }
  aim();garden.updateMatrixWorld(true);
  // Fit the default view to rendered vertices, including the asymmetric canopy and cutaway.
  const bounds=new THREE.Box2(),v=V(0,0,0);
  garden.traverse(obj=>{
    if(!obj.isMesh)return;
    const p=obj.geometry.getAttribute('position');
    for(let i=0;i<p.count;i++){
      v.fromBufferAttribute(p,i).applyMatrix4(obj.matrixWorld).applyMatrix4(camera.matrixWorldInverse);
      bounds.expandByPoint(v);
    }
  });
  const framing=bounds.getSize(new THREE.Vector2()),center=bounds.getCenter(new THREE.Vector2());
  const silhouettes = createSilhouettes(garden);
  const maxZoom = 2.5;
  const pan = new THREE.Vector2();
  const pointers = new Map();
  let halfWidth = 1, halfHeight = 1, zoom = 1;
  let frame=0,last=0,time=0,dirty=true,visible=true,disposed=false,vigil=false;
  function request(){
    if(!frame&&visible&&!disposed&&!document.hidden)frame=requestAnimationFrame(tick);
  }
  function setVisitors(ids) {
    if (disposed || !silhouettes.setVisitors(ids)) return;
    dirty = true;
    request();
  }
  function projectView() {
    // Limit panning to the island, even in a very wide viewport.
    const travel = 1 - 1 / zoom;
    const limitX = Math.min(halfWidth, framing.x * 0.55) * travel;
    const limitY = Math.min(halfHeight, framing.y * 0.55) * travel;
    pan.x = THREE.MathUtils.clamp(pan.x, -limitX, limitX);
    pan.y = THREE.MathUtils.clamp(pan.y, -limitY, limitY);
    camera.left = center.x + pan.x - halfWidth / zoom;
    camera.right = center.x + pan.x + halfWidth / zoom;
    camera.bottom = center.y + pan.y - halfHeight / zoom;
    camera.top = center.y + pan.y + halfHeight / zoom;
    camera.updateProjectionMatrix();
    dirty = true;
    request();
  }
  function resize(){
    const width=container.clientWidth,height=container.clientHeight;
    if(!width||!height)return;
    renderer.setSize(width,height,false);
    const aspect=width/height;
    halfHeight = Math.max(framing.y*0.55, framing.x*0.55/aspect);
    halfWidth = halfHeight * aspect;
    projectView();
  }
  function resetZoom() {
    pan.set(0, 0);
    zoom = 1;
    projectView();
    onZoomChange(zoom, maxZoom);
  }
  // Input anchors are expressed in the original projection's camera-space units.
  // Keeping the same world point under the fingers also permits a two-finger pan.
  function zoomAt(value, before, after = before) {
    if (!vigil) return;
    const next = THREE.MathUtils.clamp(value, 1, maxZoom);
    pan.addScaledVector(before, 1 / zoom).addScaledVector(after, -1 / next);
    zoom = next;
    projectView();
    onZoomChange(zoom, maxZoom);
  }
  function cursorAnchor(x, y) {
    const rect = canvas.getBoundingClientRect();
    return new THREE.Vector2(
      ((x - rect.left) * 2 / rect.width - 1) * halfWidth,
      (1 - (y - rect.top) * 2 / rect.height) * halfHeight
    );
  }
  function stepZoom(direction) {
    const stone = monument.localToWorld(V(0, 1.15, 0)).applyMatrix4(camera.matrixWorldInverse);
    const anchor = new THREE.Vector2(stone.x - center.x - pan.x, stone.y - center.y - pan.y);
    zoomAt(zoom + direction * 0.25, anchor.multiplyScalar(zoom));
  }
  function wheel(e) {
    if (!vigil || !e.deltaY) return;
    e.preventDefault();
    const unit = e.deltaMode === 1 ? 16 : e.deltaMode === 2 ? canvas.clientHeight : 1;
    zoomAt(zoom * Math.exp(-e.deltaY * unit * 0.0018), cursorAnchor(e.clientX, e.clientY));
  }
  const resizeObserver=new ResizeObserver(resize);resizeObserver.observe(container);
  const observer=new IntersectionObserver(([entry])=>{visible=entry.isIntersecting;if(visible){dirty=true;request();}});observer.observe(container);
  function update(state={}){
    const lit=Array.isArray(state.candles)?state.candles.filter(age=>age>=0&&age<1).slice(-candles.length):[];
    candles.forEach((candle,i)=>{
      candle.g.visible=i<lit.length;
      if(!candle.g.visible)return;
      const age=lit[i], remaining=1-.94*age;
      candle.wax.scale.y=remaining;
      candle.tip.position.y=candle.h*remaining;
      candle.wax.position.y=candle.tip.position.y/2;
      candle.pool.scale.set(1+age*.65,1,1+age*.28);
      candle.strength=Math.pow(1-age,.60);
    });
    const stems=Array.isArray(state.flowers)?state.flowers.filter(age=>age>=0&&age<1).slice(-bouquets.length):[];
    bouquets.forEach((flowers,i)=>{
      flowers.visible=i<stems.length;
      if(flowers.visible)flowers.morphTargetInfluences[0]=THREE.MathUtils.smoothstep(stems[i],0,1);
    });
    const nextVigil = Boolean(state.vigil);
    if (nextVigil !== vigil) {
      vigil = nextVigil;
      canvas.style.touchAction = vigil ? 'none' : 'pan-y';
      pointers.clear();
      canvas.style.cursor = 'grab';
      resetZoom();
    }
    renderer.shadowMap.needsUpdate=true;dirty=true;request();
  }
  function tick(now){
    frame=0;
    if(disposed||!visible||document.hidden)return;
    const elapsed=now-last;
    if(!dirty&&elapsed<1000/30){request();return;}
    time+=Math.min(elapsed||0,100)/1000;last=now;
    const motion=reduced.matches?0:time;
    orbit=THREE.MathUtils.lerp(orbit,goalOrbit,reduced.matches?1:.19);
    pitch=THREE.MathUtils.lerp(pitch,goalPitch,reduced.matches?1:.19);
    aim();
    for(const {g,flame,glow,phase,strength} of candles){
      if(!g.visible)continue;
      const t=motion*2.2+phase,s=.98+.055*Math.sin(t*1.33)+.054*Math.sin(t*3.17);
      flame.scale.set(.027*strength,.063*s*strength,.025*strength);
      flame.position.y=.024+.041*strength;
      glow.position.y=flame.position.y;
      glow.scale.setScalar((vigil?.53:.43)*s*strength);
    }
    for(const {sprite,home,phase} of fireflies){
      const t=motion*.36+phase;sprite.position.set(home.x+.14*Math.cos(t),home.y+.11*Math.sin(t*1.3),home.z+.08*Math.cos(t*.77));
      sprite.scale.setScalar(.034+.067*(.5+.5*Math.sin(t*1.5)));
    }
    renderer.render(scene,camera);dirty=false;
    if(!reduced.matches)request();
  }
  function down(e){
    if (e.button !== 0 || pointers.size >= (vigil && e.pointerType === 'touch' ? 2 : 1)) return;
    pointers.set(e.pointerId, new THREE.Vector2(e.clientX, e.clientY));
    canvas.setPointerCapture(e.pointerId);canvas.style.cursor='grabbing';
  }
  function move(e){
    const point = pointers.get(e.pointerId);
    if (!point) return;
    if (pointers.size === 2) {
      const [a, b] = pointers.values();
      const previousDistance = a.distanceTo(b);
      const before = cursorAnchor((a.x + b.x) / 2, (a.y + b.y) / 2);
      point.set(e.clientX, e.clientY);
      if (previousDistance < 2) return;
      const after = cursorAnchor((a.x + b.x) / 2, (a.y + b.y) / 2);
      zoomAt(zoom * a.distanceTo(b) / previousDistance, before, after);
      return;
    }
    goalOrbit=THREE.MathUtils.clamp(goalOrbit-(e.clientX-point.x)*.0055,-.69,.69);
    goalPitch=THREE.MathUtils.clamp(goalPitch+(e.clientY-point.y)*.002,-.10,.15);
    point.set(e.clientX,e.clientY);dirty=true;request();
  }
  function up(e){pointers.delete(e.pointerId);if(!pointers.size)canvas.style.cursor='grab';}
  function key(e){
    switch(e.key){
      case 'ArrowLeft': goalOrbit=Math.max(-.69,goalOrbit-.12);break;
      case 'ArrowRight': goalOrbit=Math.min(.69,goalOrbit+.12);break;
      case 'ArrowUp': goalPitch=Math.min(.15,goalPitch+.04);break;
      case 'ArrowDown': goalPitch=Math.max(-.10,goalPitch-.04);break;
      case 'Home': goalPitch=0;goalOrbit=0;if(vigil)resetZoom();break;
      default:return;
    }
    e.preventDefault();dirty=true;request();
  }
  function wake(){dirty=true;request();}
  canvas.addEventListener('pointerdown',down);canvas.addEventListener('pointermove',move);canvas.addEventListener('lostpointercapture',up);
  canvas.addEventListener('pointerup',up);canvas.addEventListener('pointercancel',up);
  canvas.addEventListener('keydown',key);
  canvas.addEventListener('wheel',wheel,{passive:false});
  document.addEventListener('visibilitychange',wake);reduced.addEventListener('change',wake);
  update(initialState);resize();
  function dispose(){
    disposed=true;cancelAnimationFrame(frame);observer.disconnect();resizeObserver.disconnect();
    canvas.removeEventListener('pointerdown',down);canvas.removeEventListener('pointermove',move);canvas.removeEventListener('lostpointercapture',up);
    canvas.removeEventListener('pointerup',up);canvas.removeEventListener('pointercancel',up);
    canvas.removeEventListener('keydown',key);
    canvas.removeEventListener('wheel',wheel);
    document.removeEventListener('visibilitychange',wake);reduced.removeEventListener('change',wake);
    silhouettes.dispose();
    const geometry=new Set(),mats=new Set();
    garden.traverse(o=>{if(o.isMesh)geometry.add(o.geometry);if(o.material)mats.add(o.material);});
    geometry.forEach(g=>g.dispose());mats.forEach(m=>m.dispose());
    panelTexture.dispose();glowMap.dispose();moon.shadow.map?.dispose();renderer.dispose();canvas.remove();
  }
  return {update, dispose, stepZoom, resetZoom, setVisitors};
}
