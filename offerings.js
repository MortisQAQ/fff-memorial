const day = 24 * 60 * 60 * 1000;
const lifetime = { candles: day, flowers: 3 * day };
const displaySlots = { candles: 10, flowers: 7 };
export const offeringPrefix = 'fff-garden.offerings.v2.';

// Separate keys let simultaneous offerings from two tabs survive independently.
export function createOfferingStore() {
  const temporary = new Map();
  function save(key, record) {
    try {
      localStorage.setItem(key, JSON.stringify(record));
      temporary.delete(key);
      return true;
    } catch {
      temporary.set(key, record);
      return false;
    }
  }

  function add(kind) {
    const key = offeringPrefix + kind + '.' + crypto.randomUUID();
    return save(key, { at: Date.now(), count: 1 });
  }

  function migrate(kind, now) {
    const oldKey = 'fff-memorial.v1.' + kind;
    const newKey = offeringPrefix + kind + '.legacy';
    try {
      const count = Number(localStorage.getItem(oldKey));
      if (!Number.isSafeInteger(count) || count <= 0) return;
      // Older releases stored only totals. Start their first known lifetime on migration.
      if (!localStorage.getItem(newKey)) {
        const record = temporary.get(newKey) ?? { at: now, count };
        if (!save(newKey, record)) return;
      }
      localStorage.removeItem(oldKey);
    } catch { /* A read-only profile can still make offerings for this visit. */ }
  }

  function snapshot(now = Date.now()) {
    const active = { candles: [], flowers: [] };
    const counts = { candles: 0, flowers: 0 };
    let nextExpiry = Infinity;
    migrate('candles', now);
    migrate('flowers', now);
    const keys = new Set(temporary.keys());
    try {
      for (let i = 0; i < localStorage.length; i++) {
        const key = localStorage.key(i);
        if (key?.startsWith(offeringPrefix)) keys.add(key);
      }
    } catch { /* Use the in-memory records when browser storage is unavailable. */ }
    for (const key of keys) {
      const kind = key.slice(offeringPrefix.length).split('.', 1)[0];
      if (!Object.hasOwn(lifetime, kind)) continue;
      let record = temporary.get(key);
      if (!record) {
        try { record = JSON.parse(localStorage.getItem(key)); }
        catch { continue; }
      }
      if (!Number.isSafeInteger(record?.at) || !Number.isSafeInteger(record.count) || record.count < 1) continue;
      const expires = record.at + lifetime[kind];
      if (expires <= now) {
        temporary.delete(key);
        try { localStorage.removeItem(key); } catch { /* Expired records stay out of the scene. */ }
        continue;
      }
      active[kind].push(record);
      counts[kind] += record.count;
      nextExpiry = Math.min(nextExpiry, expires);
    }

    const ages = { candles: [], flowers: [] };
    for (const kind of Object.keys(ages)) {
      active[kind].sort((a, b) => b.at - a.at);
      for (const record of active[kind]) {
        const remaining = displaySlots[kind] - ages[kind].length;
        if (remaining === 0) break;
        const age = Math.max(0, (now - record.at) / lifetime[kind]);
        for (let i = 0; i < Math.min(remaining, record.count); i++) ages[kind].push(age);
      }
      ages[kind].reverse();
    }
    return { ages, counts, nextExpiry };
  }
  return { add, snapshot };
}
