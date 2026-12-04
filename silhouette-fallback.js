import { placeFor } from './visitor-places.js?v=mist';
import { createMistCanvas, MIST_HEIGHT } from './visitor-mist.js?v=mist';

let serial = 0;
const ns = 'http://www.w3.org/2000/svg';

export function mountFallbackVisitors(container) {
  const canvas = createMistCanvas();
  const layer = document.createElementNS(ns, 'svg');
  layer.setAttribute('viewBox', '0 0 1080 820');
  layer.setAttribute('preserveAspectRatio', 'xMidYMid meet');
  layer.setAttribute('aria-hidden', 'true');
  layer.setAttribute('focusable', 'false');
  layer.style.cssText = 'position:absolute;inset:0;width:100%;height:100%;pointer-events:none';

  const defs = document.createElementNS(ns, 'defs');
  const portrait = document.createElementNS(ns, 'image');
  const name = 'visitor-mist-' + ++serial;
  portrait.setAttribute('id', name);
  portrait.setAttribute('href', canvas.toDataURL());
  portrait.setAttribute('x', '-0.5');
  portrait.setAttribute('y', '-1');
  portrait.setAttribute('width', '1');
  portrait.setAttribute('height', '1');
  portrait.setAttribute('preserveAspectRatio', 'none');
  defs.append(portrait);
  layer.append(defs);
  container.append(layer);
  const nodes = new Map();
  function setVisitors(ids) {
    const present = new Set(ids);
    for (const [id, node] of nodes) {
      if (present.has(id)) continue;
      node.remove();
      nodes.delete(id);
    }
    for (const id of present) {
      if (nodes.has(id)) continue;
      const { x, z, scale, widthScale, flip } = placeFor(id);
      // Pixel projection from the still camera, including foreshortening of vertical distances.
      const px = 525.33 + 103.16 * x - 38.83 * z;
      const py = 529.53 + 15.30 * x + 40.65 * z - 1.8;
      const height = MIST_HEIGHT * scale;
      const width = 110.22 * height * canvas.width / canvas.height * widthScale;
      const node = document.createElementNS(ns, 'use');
      node.setAttribute('href', '#' + name);
      node.dataset.depth = String(py);
      node.setAttribute('transform', `translate(${px} ${py}) scale(${flip * width} ${101.3 * height})`);
      nodes.set(id, node);
    }
    // Paint distant veils first even when the same visitors joined in a different order.
    const ordered = [...nodes].sort(([idA, a], [idB, b]) =>
      Number(a.dataset.depth) - Number(b.dataset.depth) || idA.localeCompare(idB));
    layer.append(...ordered.map(([, node]) => node));
  }
  function dispose() {
    layer.remove();
    nodes.clear();
  }
  return { setVisitors, dispose };
}
