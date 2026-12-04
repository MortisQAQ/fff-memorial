import { assignPlaces, placeFor } from './visitor-places.js';

let layerSerial = 0;
const svgNS = 'http://www.w3.org/2000/svg';

export function mountFallbackVisitors(container) {
  const layer = document.createElementNS(svgNS, 'svg');
  layer.setAttribute('viewBox', '0 0 1080 820');
  layer.setAttribute('preserveAspectRatio', 'xMidYMid meet');
  layer.setAttribute('aria-hidden', 'true');
  layer.setAttribute('focusable', 'false');
  layer.style.cssText = 'position:absolute;inset:0;width:100%;height:100%;pointer-events:none';
  const figureId = 'garden-silhouette-' + ++layerSerial;
  layer.innerHTML = `<defs>
    <radialGradient id="${figureId}-shadow"><stop stop-color="#273932" stop-opacity=".64"/>
      <stop offset="1" stop-color="#273932" stop-opacity="0"/></radialGradient>
    <g id="${figureId}" opacity=".90">
      <ellipse cx="4" cy="0" rx="30" ry="8" fill="url(#${figureId}-shadow)"/>
      <path fill="#304240" d="m-12-48 13 1-3 28-2 17-8 1-1-3 3-18zm13 0 13-1-3 26-2 20-8 3-2-3 4-22z"/>
      <path fill="#435450" d="m-8-98 5-5 8 1 4 4 8 4 4 15 2 24-5 2-5-20 2 28-10 4-19-1 1-34-5 22-5-2 4-28 4-10z"/>
      <path fill="#324642" d="m11-92 6 4 3 35-5-1-4-21 2 30-9 1 3-24z"/>
      <path fill="#53615c" d="m-6-104-3-9 1-9 4-4 8 1 6 4 1 7-2 8-4 5-7 1z"/>
      <path fill="#3d504c" d="m2-125 6 4 3 8-3 10-4 3-2-4 3-8z"/>
    </g>
  </defs>`;
  container.append(layer);
  const slots = new Map(), nodes = new Map();
  function setVisitors(ids) {
    if (!assignPlaces(slots, ids)) return;
    for (const [id, node] of nodes) {
      if (slots.has(id)) continue;
      node.remove();
      nodes.delete(id);
    }
    for (const [id, slot] of slots) {
      if (nodes.has(id)) continue;
      const { x, z, scale } = placeFor(slot);
      // Project the ground plane into the orthographic 1080 × 820 garden still.
      const px = 525.33 + 103.16 * x - 38.83 * z;
      const py = 529.53 + 15.30 * x + 40.65 * z;
      const node = document.createElementNS(svgNS, 'use');
      node.setAttribute('href', '#' + figureId);
      node.setAttribute('transform', `translate(${px} ${py}) scale(${x > 0.79 ? -scale : scale} ${scale})`);
      nodes.set(id, node);
      layer.append(node);
    }
  }
  function dispose() {
    layer.remove();
    slots.clear();
    nodes.clear();
  }
  return { setVisitors, dispose };
}
