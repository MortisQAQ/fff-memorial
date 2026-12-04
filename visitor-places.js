// A visit ID is already random. Seeding a small generator with the entire ID lets
// both renderers recreate its clearing and proportions without exchanging coordinates.
function visitRandom(id) {
  let seed = 2166136261;
  for (const char of id) {
    seed = Math.imul(seed ^ char.charCodeAt(0), 16777619);
  }
  return () => {
    seed = (seed + 0x6d2b79f5) >>> 0;
    let value = Math.imul(seed ^ (seed >>> 15), seed | 1);
    value ^= value + Math.imul(value ^ (value >>> 7), value | 61);
    return ((value ^ (value >>> 14)) >>> 0) / 4294967296;
  };
}

// Only the grassy banks towards the viewer are usable. Leave a margin along
// the jagged island rim, tree roots, bench, offerings and winding stone path.
function isClearing(x, z) {
  if ((x / 3.38) ** 2 + (z / 2.25) ** 2 > 1) return false;
  if (z < 0.62 && x > -1.04 && x < 2.18) return false;
  if (Math.hypot(x + 1.88, z + 0.64) < 1.05) return false;
  if (z < 0.12 && x > 1.93) return false;
  const pathCenter = 1.12 - 0.72 * z;
  return z < 0.32 || Math.abs(x - pathCenter) > 0.68;
}

export function placeFor(visitorId) {
  const random = visitRandom(visitorId);
  let x, z;
  do {
    x = (random() * 2 - 1) * 3.38;
    z = -0.38 + random() * 2.63;
  } while (!isClearing(x, z));

  return {
    x, z,
    scale: 0.80 + 0.40 * random(),
    widthScale: 0.92 + 0.16 * random(),
    flip: random() < 0.5 ? -1 : 1
  };
}
