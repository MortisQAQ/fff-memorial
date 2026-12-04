import * as THREE from './vendor/three.module.js';
import { placeFor } from './visitor-places.js?v=mist';
import { MIST_HEIGHT, createMistCanvas } from './visitor-mist.js?v=mist';

// The upright veil turns toward the viewer, but its feet and height stay in world space.
export function createSilhouettes(parent) {
  const image = createMistCanvas();
  const texture = new THREE.CanvasTexture(image);
  texture.colorSpace = THREE.SRGBColorSpace;
  const plane = new THREE.PlaneGeometry(1, 1).translate(0, 0.5, 0);
  const mist = new THREE.ShaderMaterial({
    uniforms: { portrait: { value: texture } },
    transparent: true,
    depthWrite: false,
    vertexShader: `
      varying vec2 portraitUV;
      void main() {
        float width = instanceMatrix[0][0];
        portraitUV = vec2(width < 0.0 ? 1.0 - uv.x : uv.x, uv.y);
        vec4 view = modelViewMatrix * instanceMatrix * vec4(0.0, position.y, 0.0, 1.0);
        view.x += position.x * abs(width);
        gl_Position = projectionMatrix * view;
      }
    `,
    fragmentShader: `
      uniform sampler2D portrait;
      varying vec2 portraitUV;
      void main() {
        gl_FragColor = texture2D(portrait, portraitUV);
        #include <colorspace_fragment>
      }
    `
  });
  const transform = new THREE.Matrix4();
  let figures, roster = '';
  function setVisitors(ids) {
    const visitors = [...new Set(ids)].sort();
    const signature = visitors.join(',');
    if (signature === roster) return false;
    roster = signature;
    if (!figures || visitors.length > figures.instanceMatrix.count) {
      if (figures) { parent.remove(figures); figures.dispose(); }
      figures = new THREE.InstancedMesh(plane, mist, Math.max(8, 2 ** Math.ceil(Math.log2(visitors.length))));
      figures.frustumCulled = false;
      figures.renderOrder = 2;
      parent.add(figures);
    }
    visitors.forEach((id, i) => {
      const { x, z, scale, widthScale, flip } = placeFor(id);
      const height = MIST_HEIGHT * scale;
      const width = height * image.width / image.height * widthScale;
      transform.makeScale(flip * width, height, 1).setPosition(x, .018, z);
      figures.setMatrixAt(i, transform);
    });
    figures.count = visitors.length;
    figures.instanceMatrix.needsUpdate = true;
    return true;
  }
  function dispose() {
    if (figures) { parent.remove(figures); figures.dispose(); }
    plane.dispose();
    mist.dispose();
    texture.dispose();
  }
  return { setVisitors, dispose };
}
