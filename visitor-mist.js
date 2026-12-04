export const MIST_HEIGHT = 1.55;

const width = 160, height = 320;
let texture;

// A single bowed gesture, drawn as an ink wash. The two loose ends let the
// surrounding grass show through as the outline dissolves near the ground.
const outline = `
  M75 51 C69 46 65 34 68 24 C71 12 83 9 92 13
  C104 17 108 31 102 44 C99 51 94 55 88 54
  Q85 61 94 65 C108 68 115 78 114 96
  C113 119 108 137 111 157 Q113 169 108 180
  C107 164 99 153 99 138 C96 163 88 184 92 205
  C99 230 91 247 87 264 Q80 287 86 308
  C73 293 72 276 75 248 C72 259 64 273 64 289
  Q57 271 61 252 C69 220 63 203 58 186
  Q52 168 55 144 C52 154 48 174 42 181
  Q46 167 43 156 C40 142 47 123 47 105
  C47 90 47 77 59 69 Q78 60 75 51 Z`;

function ease(low, high, value) {
  const t = Math.max(0, Math.min(1, (value - low) / (high - low)));
  return t * t * (3 - 2 * t);
}

// Two separable passes soften the ink on both sides of the outline. Computing
// the mask once keeps the small texture independent of browser filter support.
function feather(mask, radius) {
  const temp = new Float32Array(mask.length);
  const result = new Float32Array(mask.length);
  const span = 2 * radius + 1;
  for (let y = 0; y < height; y++) {
    let sum = 0;
    const row = y * width;
    for (let x = -radius; x < width; x++) {
      if (x + radius < width) sum += mask[row + x + radius];
      if (x - radius > 0) sum -= mask[row + x - radius - 1];
      if (x >= 0) temp[row + x] = sum / span;
    }
  }
  for (let x = 0; x < width; x++) {
    let sum = 0;
    for (let y = -radius; y < height; y++) {
      if (y + radius < height) sum += temp[(y + radius) * width + x];
      if (y - radius > 0) sum -= temp[(y - radius - 1) * width + x];
      if (y >= 0) result[y * width + x] = sum / span;
    }
  }
  return result;
}

export function createMistCanvas() {
  if (texture) return texture;
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext('2d');
  ctx.fill(new Path2D(outline));
  const image = ctx.getImageData(0, 0, width, height);
  const mask = new Float32Array(width * height);
  for (let i = 0; i < mask.length; i++) mask[i] = image.data[i * 4 + 3] / 255;
  const inner = feather(mask, 3), outer = feather(mask, 8);

  for (let y = 0; y < height; y++) {
    const lower = ease(85, 246, y);
    const fade = 1 - ease(123, 317, y);
    for (let x = 0; x < width; x++) {
      const i = y * width + x;
      const folded = x + 4 * Math.sin(y / 27) + 2 * Math.sin(y / 12);
      const ribbon = (1 + Math.cos((folded - 69) / 7)) * 0.5;
      const veil = (1 - 0.73 * lower * ribbon) * fade;
      // Cool translucent ink gives the form weight against light grass. A
      // narrow, silvery, light-facing edge keeps it visible against dark trees.
      const core = inner[i];
      const halo = Math.max(0, outer[i] - core * 0.38);
      const litEdge = Math.max(0, core - inner[y * width + Math.max(0, x - 10)]);
      const light = Math.min(1, litEdge * 0.78 + halo * 0.66 + ribbon * lower * 0.24);
      image.data[i * 4] = 33 + 172 * light;
      image.data[i * 4 + 1] = 53 + 163 * light;
      image.data[i * 4 + 2] = 56 + 147 * light;
      image.data[i * 4 + 3] = 255 * veil * (0.51 * core + 0.27 * halo);
    }
  }
  ctx.putImageData(image, 0, 0);
  texture = canvas;
  return texture;
}
