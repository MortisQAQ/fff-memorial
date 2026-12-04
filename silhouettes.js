import * as THREE from './vendor/three.module.js';
import { assignPlaces, placeFor } from './visitor-places.js';

// Low-poly rings describe the coat, limbs and gently bowed head as one shared mesh.
function figureGeometry() {
  const vertices = [], colors = [];
  function form(rings, ink, sides = 10) {
    const tint = new THREE.Color(ink);
    function triangle(a, b, c) {
      vertices.push(...a, ...b, ...c);
      for (let i = 0; i < 3; i++) colors.push(tint.r, tint.g, tint.b);
    }
    const rows = rings.map(([y, width, depth, x = 0, z = 0]) =>
      Array.from({ length: sides }, (_, i) => {
        const a = (i + 0.5) * 2 * Math.PI / sides;
        return [x + width * Math.cos(a), y, z + depth * Math.sin(a)];
      })
    );
    for (let i = 0; i < sides; i++) {
      const j = (i + 1) % sides;
      for (let r = 1; r < rows.length; r++) {
        triangle(rows[r-1][i], rows[r][i], rows[r-1][j]);
        triangle(rows[r-1][j], rows[r][i], rows[r][j]);
      }
      if (i > 0 && i < sides - 1) {
        triangle(rows[0][0], rows[0][i], rows[0][j]);
        triangle(rows.at(-1)[0], rows.at(-1)[j], rows.at(-1)[i]);
      }
    }
  }
  for (const sign of [-1, 1]) {
    const foot = sign * 0.074, step = sign * 0.026;
    form([[0.012,.054,.086,foot,step+.026],[.042,.051,.082,foot,step+.028],
      [.078,.038,.05,foot,step]], '#273735');
    form([[.049,.038,.049,foot,step],[.25,.051,.062,foot,step-.009],
      [.59,.069,.084,foot,0]], '#384848');
  }
  form([[.411,.165,.098,0,-.019],[.49,.16,.103,0,-.015],
    [.71,.127,.093,0,-.004],[.89,.163,.103,0,.008],
    [.94,.143,.092,0,.013],[.978,.062,.063,0,.02]], '#465755');
  for (const sign of [-1, 1]) {
    form([[.509,.033,.038,sign*.155,.055],[.542,.038,.04,sign*.163,.05],
      [.572,.03,.036,sign*.168,.04]], '#3d4a48', 8);
    form([[.554,.046,.047,sign*.167,.044],[.706,.052,.058,sign*.18,.016],
      [.883,.063,.073,sign*.149,.012],[.927,.048,.06,sign*.137,.014]], '#415150', 8);
  }
  form([[.916,.061,.055,0,.018],[1.041,.048,.05,0,.037]], '#485755');
  form([[1.001,.047,.058,0,.041],[1.039,.08,.084,0,.054],
    [1.116,.097,.096,0,.055],[1.176,.087,.091,0,.043],
    [1.217,.049,.065,0,.033],[1.226,.022,.032,0,.032]], '#4c5956', 12);
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.Float32BufferAttribute(vertices, 3));
  geometry.setAttribute('color', new THREE.Float32BufferAttribute(colors, 3));
  geometry.computeVertexNormals();
  return geometry;
}

export function createSilhouettes(parent) {
  const figure = figureGeometry();
  const ink = new THREE.MeshLambertMaterial({ vertexColors: true, transparent: true, opacity: 0.88 });
  const disc = new THREE.PlaneGeometry(1, 1).rotateX(-Math.PI / 2);
  const mask = document.createElement('canvas');
  mask.width = mask.height = 64;
  const ctx = mask.getContext('2d');
  const gradient = ctx.createRadialGradient(32, 32, 0, 32, 32, 31);
  gradient.addColorStop(0, 'rgba(255,255,255,.7)');
  gradient.addColorStop(.45, 'rgba(255,255,255,.42)');
  gradient.addColorStop(1, 'rgba(255,255,255,0)');
  ctx.fillStyle = gradient;
  ctx.fillRect(0, 0, 64, 64);
  const map = new THREE.CanvasTexture(mask);
  const groundInk = new THREE.MeshBasicMaterial({ map, color: 0x273932, transparent: true, depthWrite: false });
  const figureMatrix = new THREE.Object3D(), shadowMatrix = new THREE.Object3D();
  const slots = new Map();
  let bodies, shadows, capacity = 0;
  function clearInstances() {
    if (!bodies) return;
    parent.remove(bodies, shadows);
    bodies.dispose();
    shadows.dispose();
  }
  function setVisitors(ids) {
    if (!assignPlaces(slots, ids)) return false;
    if (slots.size > capacity) {
      clearInstances();
      capacity = Math.max(8, 2 ** Math.ceil(Math.log2(slots.size)));
      bodies = new THREE.InstancedMesh(figure, ink, capacity);
      shadows = new THREE.InstancedMesh(disc, groundInk, capacity);
      bodies.renderOrder = 2;
      shadows.renderOrder = 1;
      parent.add(bodies, shadows);
    }
    let index = 0;
    for (const slot of slots.values()) {
      const { x, z, scale } = placeFor(slot);
      const facing = Math.atan2(.79 - x, -.70 - z);
      figureMatrix.position.set(x, .02, z);
      figureMatrix.rotation.y = facing;
      figureMatrix.scale.setScalar(scale);
      figureMatrix.updateMatrix();
      bodies.setMatrixAt(index, figureMatrix.matrix);
      shadowMatrix.position.set(x + .045, .022, z - .046);
      shadowMatrix.rotation.y = facing;
      shadowMatrix.scale.set(.54 * scale, 1, .74 * scale);
      shadowMatrix.updateMatrix();
      shadows.setMatrixAt(index++, shadowMatrix.matrix);
    }
    for (const mesh of [bodies, shadows]) {
      mesh.count = slots.size;
      mesh.instanceMatrix.needsUpdate = true;
      mesh.computeBoundingSphere();
    }
    return true;
  }
  function dispose() {
    clearInstances();
    slots.clear();
    figure.dispose();
    disc.dispose();
    ink.dispose();
    groundInk.dispose();
    map.dispose();
  }
  return { setVisitors, dispose };
}
