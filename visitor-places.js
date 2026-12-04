// These clearings sit beside the path, in front of the tree and bench.
const clearings = [
  [-.88,1.32], [1.85,1.12], [-2.51,.57], [.64,1.86], [2.97,.25],
  [-1.82,1.46], [2.36,-1.47], [-.85,-.27], [1.50,1.73], [-2.94,-.64],
];

export function placeFor(slot) {
  if (slot < clearings.length) {
    const [x, z] = clearings[slot];
    return { x, z, scale: 1 - (slot % 3) * .045 };
  }
  // Distribute larger gatherings across the foreground, away from the stone and bench.
  const n = slot - clearings.length + 1;
  const angle = Math.PI * ((n * 0.61803398875) % 1);
  const r = Math.sqrt(0.23 + 0.77 * ((n * 0.41421356237) % 1));
  return { x: 3.38 * Math.cos(angle) * r, z: 0.42 + 1.82 * Math.sin(angle) * r, scale: .82 };
}

// Leave each visitor in their clearing when somebody else arrives or departs.
export function assignPlaces(slots, ids) {
  const present = new Set(ids);
  if (present.size === slots.size && [...present].every(id => slots.has(id))) return false;
  for (const id of slots.keys()) if (!present.has(id)) slots.delete(id);
  const taken = new Set(slots.values());
  let nextSlot = 0;
  for (const id of present) {
    if (slots.has(id)) continue;
    while (taken.has(nextSlot)) nextSlot++;
    slots.set(id, nextSlot++);
  }
  return true;
}
