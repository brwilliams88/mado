// App state: what's loaded, which devices are showing, and view options.
// Saved to localStorage on every change so the Dock app reopens where you left off.
// The URL hash carries a shareable subset (app, source, path, views) so a link reopens the same view.

import { DEFAULT_APPS } from './apps.js';
import { DEVICES } from './devices.js';

const KEY = 'mado.v1';

const DEFAULTS = {
  apps: DEFAULT_APPS,
  appId: 'kaimon',
  source: {},          // appId -> 'live' | 'preview' | 'local'
  path: {},            // appId -> path within the app, e.g. "/" or "#/practice"
  adhoc: '',           // a one-off URL typed into the address field
  mode: 'one',         // 'one' shows a single device, 'many' shows every view side by side
  views: [{ d: 'iphone17pro', o: 'p' }],
  solo: 0,             // index into views shown in 'one' mode
  zoom: 'fit',         // 'fit' | 'real' | 1 | 0.75 | 0.5
  display: 'mbp14',    // which Mac screen "Real size" assumes
  safe: true,          // shade safe areas and draw the Dynamic Island
  statusBar: true,
  mirror: true,        // with the extension: one screen leads and the others replay its taps
  identity: true,      // with the extension: apps in phone and iPad screens see an iPhone or iPad user agent
  follow: true,        // with the extension and Mirror off: when one screen navigates, the others follow
  scrollSync: false,
  checks: true,        // with the extension: outline layout problems on every screen
  checkLevel: 'all',   // 'all' shows notes too; 'warn' shows only problems
  stage: 'dusk',       // stage background: 'dusk' | 'day' | 'grid'
  watch: true,
  appMeta: {},         // what each app's page says about itself (status bar style, theme color), from the extension
  measured: {},        // real readings pasted from measure.html, by screen size (see devices.js measurementOf)
  macBar: 'tab-bm',    // Mac window: Chrome tab with bookmarks bar, Chrome tab, installed app, or full screen
  devicePrefs: {},     // shelf device -> { model, label, owner, custom: { w, h, dpr } }, set in Settings > Devices
  textures: true,      // the faint tatami, paper and wood textures
};

export const DISPLAYS = {
  mbp14: { label: 'MacBook Pro 14"', ptPerInch: 127 },
  mbp16: { label: 'MacBook Pro 16"', ptPerInch: 127 },
  mba13: { label: 'MacBook Air 13"', ptPerInch: 112 },
  studio: { label: 'Studio Display', ptPerInch: 109 },
};

let listeners = [];
export const state = load();

function load() {
  let saved = {};
  try { saved = JSON.parse(localStorage.getItem(KEY) || '{}'); } catch { saved = {}; }
  const s = { ...structuredClone(DEFAULTS), ...saved };
  // Keep views that point at devices this build knows about.
  s.views = (s.views || []).filter((v) => DEVICES[v.d]);
  if (!s.views.length) s.views = structuredClone(DEFAULTS.views);
  if (!s.apps.find((a) => a.id === s.appId)) s.appId = s.apps[0]?.id;
  applyHash(s);
  return s;
}

export function save() {
  try { localStorage.setItem(KEY, JSON.stringify(state)); } catch { /* storage full or blocked */ }
  writeHash();
}

export function set(patch) {
  Object.assign(state, patch);
  save();
  listeners.forEach((fn) => fn(patch));
}

export function onChange(fn) { listeners.push(fn); }

export function resetAll() {
  try { localStorage.removeItem(KEY); } catch { /* ignore */ }
  location.hash = '';
  location.reload();
}

// ---- derived values ----

export function currentApp() {
  return state.apps.find((a) => a.id === state.appId) || state.apps[0];
}

export function currentSource() {
  if (state.adhoc) return 'url';
  const app = currentApp();
  const pick = state.source[app.id];
  if (pick && app.sources[pick]) return pick;
  return ['live', 'local', 'preview'].find((k) => app.sources[k]) || 'live';
}

// The full URL every frame loads.
export function currentUrl() {
  if (state.adhoc) return state.adhoc;
  const app = currentApp();
  const base = app.sources[currentSource()];
  if (!base) return '';
  const p = state.path[app.id] || '';
  return withAccount(joinUrl(base, p), app.account);
}

// Google keeps every signed-in account in one Chrome profile and picks the first one unless told otherwise.
// An app's Google account (Settings > Apps) tells it which: Apps Script web apps get the Workspace domain
// form (/a/macros/aurora.tech/s/...), and other Google pages get authuser=<email>.
export const GOOGLE_HOST = /(^|\.)(google\.com|googleusercontent\.com)$/i;
export function withAccount(url, email) {
  if (!url || !email || !email.includes('@')) return url;
  let u;
  try { u = new URL(url); } catch { return url; }
  if (!GOOGLE_HOST.test(u.hostname)) return url;
  const domain = email.split('@')[1].toLowerCase();
  if (u.hostname === 'script.google.com' && domain !== 'gmail.com') {
    // Google accepts three spellings: /macros/s/, /a/macros/<domain>/s/ and the older /a/<domain>/macros/s/.
    u.pathname = u.pathname.replace(/^\/(?:a\/[^/]+\/)?macros\/s\//, `/a/macros/${domain}/s/`).replace(/^\/a\/macros\/[^/]+\/s\//, `/a/macros/${domain}/s/`);
  }
  if (!u.searchParams.has('authuser')) u.searchParams.set('authuser', email);
  return u.href;
}

export function joinUrl(base, p) {
  if (!p) return base;
  if (/^https?:/i.test(p)) return p;
  if (p.startsWith('#') || p.startsWith('?')) return base.replace(/[#?].*$/, '') + p;
  return new URL(p.replace(/^\//, ''), base.endsWith('/') ? base : base + '/').href;
}

// Turns a full URL back into a path within the app's base, so the address field stays short.
export function pathFrom(url, base) {
  if (!base || !url.startsWith(base.replace(/\/$/, ''))) return url;
  const rest = url.slice(base.replace(/\/$/, '').length);
  return rest === '/' ? '' : rest;
}

// ---- URL hash ----

function writeHash() {
  const p = new URLSearchParams();
  p.set('app', state.appId);
  const src = currentSource();
  if (src !== 'url') p.set('src', src);
  const path = state.adhoc || state.path[state.appId];
  if (path) p.set('path', path);
  p.set('mode', state.mode);
  p.set('v', state.views.map(encodeView).join(','));
  if (state.mode === 'one') p.set('solo', String(state.solo));
  const h = '#' + p.toString();
  if (location.hash !== h) history.replaceState(null, '', h);
}

function applyHash(s) {
  if (!location.hash || location.hash.length < 3) return;
  const p = new URLSearchParams(location.hash.slice(1));
  if (p.get('app') && s.apps.find((a) => a.id === p.get('app'))) s.appId = p.get('app');
  if (p.get('src')) { s.source[s.appId] = p.get('src'); s.adhoc = ''; }
  const path = p.get('path');
  if (path && /^https?:/i.test(path)) s.adhoc = path;
  else if (path) { s.path[s.appId] = path; s.adhoc = ''; }
  if (p.get('mode') === 'one' || p.get('mode') === 'many') s.mode = p.get('mode');
  const v = (p.get('v') || '').split(',').map(decodeView).filter(Boolean);
  if (v.length) s.views = v;
  const solo = +p.get('solo');
  if (Number.isInteger(solo) && solo >= 0 && solo < s.views.length) s.solo = solo;
}

// iphone17pro.p | ipadmini.l | duo.both.p.l | mac.1280x800
// How the app is opened (iPhone and iPad): ~s Safari tab, ~a Home Screen app, ~t translucent. Missing: automatic.
const MODE_CODE = { safari: 's', app: 'a', trans: 't' };
export function encodeView(v) {
  const base = encodeBase(v);
  return v.m && MODE_CODE[v.m] ? `${base}~${MODE_CODE[v.m]}` : base;
}
function encodeBase(v) {
  const dev = DEVICES[v.d];
  if (dev.resizable) return `${v.d}.${v.w || dev.w}x${v.h || dev.h}`;
  if (dev.kind === 'fold') return `${v.d}.${v.fold || 'both'}.${v.o || 'p'}.${v.oi || 'l'}${v.fold === 'lab' ? `.${v.hinge ?? 180}` : ''}`;
  return `${v.d}.${v.o || 'p'}`;
}

export function decodeView(str) {
  const [main, code] = String(str).split('~');
  const v = decodeBase(main);
  const m = { s: 'safari', a: 'app', t: 'trans' }[code];
  if (v && m) v.m = m;
  return v;
}
function decodeBase(str) {
  const [d, a, b, c, e] = str.split('.');
  const dev = DEVICES[d];
  if (!dev) return null;
  if (dev.resizable) {
    const [w, h] = (a || '').split('x').map(Number);
    return { d, w: w || dev.w, h: h || dev.h };
  }
  if (dev.kind === 'fold') {
    const v = { d, fold: ['both', 'cover', 'inner', 'lab'].includes(a) ? a : 'both', o: b === 'l' ? 'l' : 'p', oi: c === 'p' ? 'p' : 'l' };
    if (v.fold === 'lab') v.hinge = Math.max(0, Math.min(180, +e || 180));
    return v;
  }
  return { d, o: a === 'l' ? 'l' : 'p' };
}
