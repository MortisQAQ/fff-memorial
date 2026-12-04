import { bouquetPositions, candlePositions } from './offering-places.js';

const svgNamespace = 'http://www.w3.org/2000/svg';
let layerNumber = 0;

// Fixed orthographic projection of garden-still.webp, in its 1080 × 820 viewBox.
function project(x, y, z) {
  return [525.33 + 103.16 * x - 38.83 * z, 529.53 + 15.30 * x + 40.65 * z - 101 * y];
}

function candleArtwork(height, age, id) {
  const h = height * 101 * (1 - 0.94 * age);
  const r = height * 34;
  const flame = 1 - age * 0.76;
  return `<ellipse cx="1.5" cy="0" rx="${r * 1.3}" ry="${r * 0.5}" fill="#484b38" opacity=".32"/>
    <path d="M${-r} ${-h}h${2 * r}V0q${-r} ${r * 0.63} ${-2 * r} 0Z" fill="url(#${id}-wax)"/>
    <ellipse cy="${-h}" rx="${r}" ry="${r * 0.31}" fill="#ead3a2"/>
    <g transform="translate(0 ${-h}) scale(${flame})">
      <circle cy="-6" r="24" opacity="${0.85 * flame}" fill="url(#${id}-light)"/>
      <path d="M0 0l.4-4" stroke="#655742" stroke-width="1.5"/>
      <path d="M.3-2c-5-2-2.6-7 .5-12 0 4.3 4.4 9.9-.5 12Z" fill="#fff0b7"/>
    </g>`;
}

function mixColor(a, b, t) {
  return 'rgb(' + a.map((v, i) => Math.round(v + (b[i] - v) * t)).join(',') + ')';
}

function bouquetArtwork(count, slot, age) {
  const dry = age * age * (3 - 2 * age);
  const petals = mixColor([238, 239, 216], [152, 126, 86], dry);
  const leaves = mixColor([137, 156, 108], [119, 108, 77], dry);
  const center = mixColor([205, 175, 96], [111, 87, 60], dry);
  const stems = [], heads = [];
  for (let k = 0; k < count; k++) {
    const angle = k * 2.4 + slot * 0.8;
    const radius = 18 * Math.sqrt((k + 0.5) / count);
    const x = Math.cos(angle) * radius * (1 + dry * 0.23);
    const freshY = -37 + 0.5 * Math.sin(angle) * radius + 4 * Math.cos(k + slot);
    const y = freshY * (1 - 0.48 * dry);
    stems.push(`<path d="M0 0Q${x * 0.22} ${y * 0.62} ${x} ${y}" fill="none" stroke="${leaves}" stroke-width="1.35"/>
      <path d="M${x * 0.28} ${y * 0.5}q-6-1-8-6 6 1 8 6Z" fill="${leaves}"/>`);
    const spread = 1 - 0.34 * dry;
    const tilt = 0.66 - 0.32 * dry;
    heads.push({y, content: `<g transform="translate(${x} ${y}) rotate(${13 * Math.sin(angle) + 24 * dry}) scale(${spread} ${tilt})">
      <path d="M0 0C-3-1-5-4-4-6c2-1 4 1 5 4 0-3 2-6 4-5 2 2 0 5-2 7 3-2 6-2 7 0-.5 3-4 4-7 3 2 2 2 5 0 6-2-1-3-4-3-6-2 3-6 3-7 1-1-2 3-4 7-4Z" fill="${petals}"/>
      <circle r="1.65" fill="${center}"/></g>`});
  }
  heads.sort((a, b) => a.y - b.y);
  return stems.join('') + heads.map(head => head.content).join('');
}

export function mountFallbackOfferings(container) {
  const layer = document.createElementNS(svgNamespace, 'svg');
  const id = 'garden-offerings-' + ++layerNumber;
  layer.setAttribute('viewBox', '0 0 1080 820');
  layer.setAttribute('preserveAspectRatio', 'xMidYMid meet');
  layer.setAttribute('aria-hidden', 'true');
  layer.setAttribute('focusable', 'false');
  layer.style.cssText = 'position:absolute;inset:0;width:100%;height:100%;pointer-events:none';
  layer.innerHTML = `<defs><radialGradient id="${id}-light"><stop stop-color="#fff0ac" stop-opacity=".93"/>
    <stop offset=".32" stop-color="#ffc972" stop-opacity=".48"/><stop offset="1" stop-color="#ecaf61" stop-opacity="0"/>
    </radialGradient><linearGradient id="${id}-wax"><stop stop-color="#bda47d"/>
    <stop offset=".35" stop-color="#e6d2a6"/><stop offset=".78" stop-color="#d6b98e"/>
    <stop offset="1" stop-color="#b29a77"/></linearGradient></defs>`;
  const slots = [];
  function addSlot(type, index, x, y, z, draw) {
    const [px, py] = project(x, y, z);
    const node = document.createElementNS(svgNamespace, 'g');
    node.setAttribute('transform', `translate(${px} ${py})`);
    slots.push({ type, index, py, node, draw, lastAge: null });
  }
  candlePositions.forEach(([x,y,z,h], i) =>
    addSlot('candles', i, x,y,z, age => candleArtwork(h, age, id)));
  bouquetPositions.forEach(([x,z,n], i) =>
    addSlot('flowers', i, x,.015,z, age => bouquetArtwork(n, i, age)));
  slots.sort((a,b) => a.py - b.py);
  for (const slot of slots) layer.append(slot.node);
  container.prepend(layer);

  function ages(values, limit) {
    if (!Array.isArray(values)) return [];
    return values.filter(v => Number.isFinite(v) && v >= 0 && v < 1).slice(-limit);
  }
  function update(state) {
    const active = {candles: ages(state.candles, candlePositions.length), flowers: ages(state.flowers, bouquetPositions.length)};
    for (const slot of slots) {
      const activeAge = active[slot.type][slot.index];
      const age = activeAge === undefined ? null : Math.floor(activeAge * 100) / 100;
      if (slot.lastAge === age) continue;
      if (age === null) slot.node.replaceChildren();
      else slot.node.innerHTML = slot.draw(age);
      slot.lastAge = age;
    }
  }
  return { update, dispose: () => layer.remove() };
}
