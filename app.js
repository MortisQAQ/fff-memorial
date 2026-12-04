import { createOfferingStore, offeringPrefix } from './offerings.js?v=mist';

const byId = (id) => document.getElementById(id);
const keyPrefix = 'fff-memorial.v1.';
const garden = byId('garden');
const toast = byId('toast');
const dialog = byId('note-dialog');
const noteText = byId('note-text');
const noteList = byId('note-list');
const soundButton = byId('sound');
const vigilButton = byId('vigil');
const offerings = createOfferingStore();
const state = { candles: [], flowers: [], vigil: false };
let offeringTimer;
let fallbackOfferings = null;
let notes = [];
let scene = null;
let visitors = [];
let fallbackVisitors = null;
let toastTimer;
let vigilStart = 0;

// Keep this visit usable if storage is disabled or full.
const memory = new Map();
const volatileKeys = new Set();
function read(key, fallback) {
  if (!volatileKeys.has(key)) {
    try {
      const raw = localStorage.getItem(keyPrefix + key);
      const value = raw === null ? fallback : JSON.parse(raw);
      memory.set(key, value);
      return value;
    } catch { /* Use the last readable state. */ }
  }
  return memory.get(key) ?? fallback;
}

function write(key, value) {
  memory.set(key, value);
  try {
    localStorage.setItem(keyPrefix + key, JSON.stringify(value));
    volatileKeys.delete(key);
    return true;
  } catch {
    volatileKeys.add(key);
    return false;
  }
}

function readNotes() {
  const value = read('notes', []);
  return Array.isArray(value) ? value.filter(note =>
    note && typeof note.id === 'string' && typeof note.text === 'string' &&
    Number.isFinite(note.date) && Number.isFinite(new Date(note.date).getTime())
  ) : [];
}

function announce(message) {
  clearTimeout(toastTimer);
  toast.textContent = message;
  toast.classList.add('is-visible');
  toastTimer = window.setTimeout(() => {
    toast.classList.remove('is-visible');
    toast.textContent = '';
  }, 3800);
}

toast.setAttribute('role', 'status');
toast.setAttribute('aria-live', 'polite');
toast.setAttribute('aria-atomic', 'true');

function reflectGarden() {
  scene?.update({ ...state });
  fallbackOfferings?.update(state);
}

function refreshOfferings() {
  clearTimeout(offeringTimer);
  const now = Date.now();
  const { ages, counts, nextExpiry } = offerings.snapshot(now);
  Object.assign(state, ages);
  for (const [key, id] of [['candles', 'candle'], ['flowers', 'flower']]) {
    byId(id).dataset.count = String(counts[key]);
    garden.dataset[key] = String(counts[key]);
  }
  reflectGarden();
  if (Number.isFinite(nextExpiry)) {
    offeringTimer = setTimeout(refreshOfferings, Math.max(1, Math.min(60_000, nextExpiry - now)));
  }
}

function offer(key, message) {
  const saved = offerings.add(key);
  refreshOfferings();
  announce(message + (saved ? '' : ' 此次记录仅在本次停留中保留。'));
}

byId('candle').addEventListener('click', () => offer('candles', '为 FFF 点亮了一盏烛火，它会燃烧一天。'));
byId('flower').addEventListener('click', () => offer('flowers', '将白花放在碑前，它会在三天里慢慢凋谢。'));

const noteDateFormat = new Intl.DateTimeFormat('zh-CN', {
  year: 'numeric', month: 'long', day: 'numeric', hour: '2-digit', minute: '2-digit', hour12: false,
});

function renderNotes() {
  notes = readNotes();
  noteList.replaceChildren();
  for (const note of notes) {
    const item = document.createElement(noteList.matches('ol, ul') ? 'li' : 'article');
    item.className = 'saved-note';
    const heading = document.createElement('div');
    heading.className = 'note-heading';
    const date = document.createElement('time');
    date.dateTime = new Date(note.date).toISOString();
    date.textContent = noteDateFormat.format(note.date);
    const remove = document.createElement('button');
    remove.type = 'button';
    remove.className = 'note-delete';
    remove.textContent = '删除';
    remove.setAttribute('aria-label', '删除' + date.textContent + '的留言');
    remove.addEventListener('click', () => {
      if (!window.confirm('删除这条私人留言吗？')) return;
      const saved = write('notes', readNotes().filter(entry => entry.id !== note.id));
      renderNotes();
      noteText.focus();
      announce(saved ? '留言已删除。' : '本次停留中已移除，浏览器未能保存更改。');
    });
    const body = document.createElement('p');
    body.textContent = note.text;
    heading.append(date, remove);
    item.append(heading, body);
    noteList.append(item);
  }
}

function closeNote() {
  if (dialog.open) dialog.close();
}

byId('note').addEventListener('click', () => {
  renderNotes();
  dialog.showModal();
  noteText.focus();
});
byId('note-close').addEventListener('click', closeNote);
dialog.addEventListener('click', event => {
  if (event.target !== dialog) return;
  const rect = dialog.getBoundingClientRect();
  if (event.clientX < rect.left || event.clientX > rect.right ||
      event.clientY < rect.top || event.clientY > rect.bottom) closeNote();
});
dialog.addEventListener('close', () => byId('note').focus({ preventScroll: true }));
noteText.addEventListener('input', () => noteText.setCustomValidity(''));

function saveNote(event) {
  event.preventDefault();
  const text = noteText.value.trim();
  if (!text) {
    noteText.setCustomValidity('先写下你想说的话。');
    noteText.reportValidity();
    noteText.focus();
    return;
  }
  const note = { id: crypto.randomUUID?.() ?? String(Date.now()) + Math.random(), date: Date.now(), text };
  const saved = write('notes', [note, ...readNotes()]);
  noteText.value = '';
  renderNotes();
  closeNote();
  announce(saved ? '这段话已保存在当前浏览器。' : '浏览器无法保存，这段话仅在本次停留中可见。');
}
byId('note-save').addEventListener('click', saveNote);
dialog.querySelector('form')?.addEventListener('submit', saveNote);

const clockFormat = new Intl.DateTimeFormat('zh-CN', { hour: '2-digit', minute: '2-digit', hourCycle: 'h23' });
function refreshTime() {
  const now = Date.now();
  byId('clock').textContent = clockFormat.format(now);
  if (state.vigil) {
    const elapsed = Math.floor(Math.max(0, now - vigilStart) / 1000);
    const minutes = String(Math.floor(elapsed / 60)).padStart(2, '0');
    const seconds = String(elapsed % 60).padStart(2, '0');
    byId('vigil-time').textContent = minutes + ':' + seconds;
  }
}

function toggleVigil(on) {
  state.vigil = on;
  vigilStart = on ? Date.now() : 0;
  document.body.classList.toggle('vigil-mode', on);
  vigilButton.setAttribute('aria-pressed', String(on));
  reflectGarden();
  refreshTime();
  (on ? byId('exit-vigil') : vigilButton).focus({ preventScroll: true });
}
vigilButton.setAttribute('aria-pressed', 'false');
vigilButton.addEventListener('click', () => toggleVigil(!state.vigil));
byId('exit-vigil').addEventListener('click', () => toggleVigil(false));
const zoomIn = byId('zoom-in');
const zoomOut = byId('zoom-out');
const zoomReset = byId('zoom-reset');
function showZoom(value, maximum) {
  byId('zoom-level').textContent = Number(value.toFixed(2)) + '×';
  zoomIn.disabled = value >= maximum;
  zoomOut.disabled = zoomReset.disabled = value <= 1;
}
zoomIn.addEventListener('click', () => scene?.stepZoom(1));
zoomOut.addEventListener('click', () => scene?.stepZoom(-1));
zoomReset.addEventListener('click', () => scene?.resetZoom());
window.addEventListener('keydown', event => {
  if (event.key === 'Escape' && state.vigil && !dialog.open) toggleVigil(false);
  if (!state.vigil || !garden.classList.contains('garden-ready') || event.ctrlKey ||
      event.metaKey || event.altKey || dialog.open) return;
  switch (event.key) {
    case '+': case '=': scene.stepZoom(1); break;
    case '-': scene.stepZoom(-1); break;
    case '0': scene.resetZoom(); break;
    default: return;
  }
  event.preventDefault();
});

// A quiet breeze synthesized locally. Audio begins only on a visitor's click.
let ambience = null;
const soundLabel = soundButton.querySelector('.control-label');
const initialSoundLabel = soundLabel?.textContent;
function reflectSound(on) {
  soundButton.setAttribute('aria-pressed', String(on));
  soundButton.setAttribute('aria-label', on ? '关闭环境声' : '开启环境声');
  soundButton.classList.toggle('is-on', on);
  if (soundLabel) soundLabel.textContent = on ? '关闭环境声' : initialSoundLabel;
}
function quiet() {
  if (!ambience) return;
  const { ctx, volume } = ambience;
  ambience = null;
  reflectSound(false);
  volume.gain.cancelScheduledValues(ctx.currentTime);
  volume.gain.setTargetAtTime(0, ctx.currentTime, 0.09);
  window.setTimeout(() => ctx.close().catch(() => {}), 450);
}

soundButton.addEventListener('click', async () => {
  if (ambience) { quiet(); return; }
  const Audio = window.AudioContext || window.webkitAudioContext;
  let ctx;
  try {
    if (!Audio) throw new Error();
    ctx = new Audio();
    const volume = ctx.createGain();
    volume.gain.value = 0;
    volume.connect(ctx.destination);
    ambience = { ctx, volume };
    reflectSound(true);
    const wind = ctx.createBufferSource();
    const buffer = ctx.createBuffer(1, ctx.sampleRate * 6, ctx.sampleRate);
    const samples = buffer.getChannelData(0);
    let last = 0;
    for (let i = 0; i < samples.length; i++) {
      last = (last + 0.045 * (Math.random() * 2 - 1)) / 1.035;
      samples[i] = last;
    }
    const seam = Math.min(2048, samples.length);
    for (let i = 0; i < seam; i++) {
      const offset = samples.length - seam + i;
      const blend = i / seam;
      samples[offset] = samples[offset] * (1 - blend) + samples[0] * blend;
    }
    wind.buffer = buffer;
    wind.loop = true;
    const filter = ctx.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.value = 1120;
    const swell = ctx.createOscillator();
    const depth = ctx.createGain();
    swell.frequency.value = 0.065;
    depth.gain.value = 280;
    swell.connect(depth).connect(filter.frequency);
    wind.connect(filter).connect(volume);
    wind.start();
    swell.start();
    await ctx.resume();
    if (ambience?.ctx === ctx) volume.gain.setTargetAtTime(0.55, ctx.currentTime, 0.55);
  } catch {
    if (ambience?.ctx === ctx) ambience = null;
    if (ctx && ctx.state !== 'closed') ctx.close().catch(() => {});
    reflectSound(Boolean(ambience));
    announce('当前浏览器无法播放环境声。');
  }
});
reflectSound(false);
window.addEventListener('pagehide', quiet);

function sync() {
  refreshOfferings();
  if (dialog.open) renderNotes();
}
window.addEventListener('storage', event => {
  if (event.key === null || event.key.startsWith(keyPrefix)) sync();
  else if (event.key.startsWith(offeringPrefix)) refreshOfferings();
});
document.addEventListener('visibilitychange', () => { if (!document.hidden) refreshOfferings(); });
window.addEventListener('pageshow', sync);
sync();
refreshTime();
window.setInterval(refreshTime, 1000);

async function startGarden() {
  try {
    const { mountGarden } = await import('./garden.js?v=mist');
    scene = await mountGarden(garden, { ...state }, showZoom);
    scene.setVisitors(visitors);
    reflectGarden();
    garden.classList.add('garden-ready');
    const canvas = garden.querySelector('canvas');
    canvas?.addEventListener('webglcontextlost', () => garden.classList.remove('garden-ready'));
    canvas?.addEventListener('webglcontextrestored', () => garden.classList.add('garden-ready'));
    window.addEventListener('pagehide', event => {
      if (!event.persisted) scene?.dispose();
    });
  } catch {
    garden.classList.remove('garden-ready');
  }
}
startGarden();

async function startPresence() {
  const [{ watchVisitors }, { mountFallbackVisitors }, { mountFallbackOfferings }] = await Promise.all([
    import('./presence.js?v=companions'),
    import('./silhouette-fallback.js?v=mist'),
    import('./fallback-offerings.js?v=mist')
  ]);
  fallbackOfferings = mountFallbackOfferings(document.querySelector('.fallback-art'));
  fallbackOfferings.update(state);
  fallbackVisitors = mountFallbackVisitors(document.querySelector('.fallback-art'));
  const stop = watchVisitors(ids => {
    visitors = ids;
    scene?.setVisitors(ids);
    fallbackVisitors.setVisitors(ids);
  });
  window.addEventListener('pagehide', event => {
    if (!event.persisted) {
      stop();
      fallbackVisitors.dispose();
      fallbackOfferings.dispose();
    }
  });
}
startPresence();
