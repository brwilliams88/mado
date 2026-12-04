// Mado main module: title bar, stage, shelf, menus and the bridge host.
//
// Rendering never rebuilds an iframe it can keep. In One mode a single frame morphs between
// devices, so switching from iPhone to iPad resizes the running app the way rotating a real
// device does. In Many mode every view keeps its own frame.

import { DEVICES, SHELF, MORE, SETS, screensOf, screenOf, ptPerInch, foldState, HINGE_CLOSED , frameOf, applyDevicePrefs, OPEN_MODES, setMeasurements, hasOpenModes, pageOf, islandBox, MAC_BARS, macPresets } from './devices.js';
import { state, set, save, currentApp, currentSource, currentUrl, joinUrl, pathFrom, DISPLAYS, resetAll, withAccount, GOOGLE_HOST } from './state.js';
import { SOURCE_LABELS } from './apps.js';
import { openAppsEditor } from './editor.js';

export const VERSION = '1.5.0';
const EXT_WANT = '0.6.0';   // the extension version this Mado expects

// The Mado extension announces itself before this module runs. Without it Mado is a viewer;
// with it, every screen gets Mado's agent (Mirror, errors, phone identity) without the apps changing.
const EXT = window.__madoExtension || null;
let seed = newSeed();
let leader = null;           // the slot whose taps the others follow
function newSeed() { return (Math.random() * 2 ** 31) >>> 0 || 7; }
const OS = { phone: 'ios', fold: 'ios', tablet: 'ipados' };

const $ = (s, r = document) => r.querySelector(s);
const h = (tag, attrs = {}, ...kids) => {
  const el = document.createElement(tag);
  for (const [k, v] of Object.entries(attrs)) {
    if (v == null || v === false) continue;
    if (k === 'class') el.className = v;
    else if (k === 'html') el.innerHTML = v;
    else if (k.startsWith('on')) el.addEventListener(k.slice(2), v);
    else el.setAttribute(k, v === true ? '' : v);
  }
  for (const kid of kids.flat()) if (kid != null && kid !== false) el.append(kid);
  return el;
};
const esc = (s) => String(s ?? '').replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
const uid = () => Math.random().toString(36).slice(2, 8);
const SRC_COLOR = { live: 'var(--live)', preview: 'var(--preview)', local: 'var(--local)', url: 'var(--url)' };
const WIN_BAR = 30;          // Mac window title bar height, in points
const CAPTION_H = 62;        // caption + status line, in screen px (not scaled)
const RULER_H = 18;
const GAP_X = 40, GAP_Y = 44, PAIR_GAP = 24;

const ICONS = {
  rotate: '<svg viewBox="0 0 16 16"><rect x="2.75" y="5.75" width="6.5" height="8.5" rx=".75"/><path d="M8.75 2.25a5 5 0 0 1 5 5"/><path d="M11.75 5.25l2 2 2-2"/></svg>',
  pop: '<svg viewBox="0 0 16 16"><path d="M8.75 2.25h5v5M13.75 2.25l-5 5M11.75 9.25v4.5h-9.5v-9.5h4.5"/></svg>',
  close: '<svg viewBox="0 0 16 16"><path d="M3.5 3.5l9 9M12.5 3.5l-9 9"/></svg>',
  size: '<svg viewBox="0 0 16 16"><rect x="1.75" y="2.75" width="12.5" height="8.5" rx=".75"/><path d="M5.25 13.75h5.5"/></svg>',
};

state.views.forEach((v) => { v.id ||= uid(); });
state.customSets ||= [];

// ---------- Units: what's on the stage ----------

const units = new Map(); // key -> unit record
let frozenScale = null;  // fit scale held while the Mac window is being dragged
let lastFit = 1;
let pointerOnScreen = false;
let lastLoadAt = 0;

function shown() {
  if (state.mode === 'one') {
    const v = state.views[state.solo] || state.views[0];
    return v ? [{ key: 'solo', view: v }] : [];
  }
  return state.views.map((v) => ({ key: v.id, view: v }));
}

// ---------- How the app is opened (iPhone and iPad) ----------
// What the app's page says about itself, reported by the extension: status bar style, whether it can run as a
// Home Screen app, theme and background color. Kept per app and source, so the next load starts in the right place.
function hostOf() { return (currentUrl() || '').replace(/^https?:\/\//, '').split('/')[0]; }
function metaKey() {
  if (state.adhoc) { try { return new URL(state.adhoc).origin; } catch { return state.adhoc; } }
  return `${currentApp().id}:${currentSource()}`;
}
function appMeta() { return (state.appMeta || {})[metaKey()] || null; }
function autoMode(meta = appMeta()) {
  if (!meta) return 'app';
  if (meta.capable) return meta.style === 'black-translucent' ? 'trans' : 'app';
  return 'safari';
}
function openMode(view) { return view.m && OPEN_MODES[view.m] ? view.m : autoMode(); }
function takeMeta(meta) {
  if (!meta) return;
  const key = metaKey();
  const before = JSON.stringify((state.appMeta || {})[key] || null);
  const clean = { style: meta.style || '', capable: !!meta.capable, theme: meta.theme || '', bg: meta.bg || '', display: meta.display || '' };
  if (JSON.stringify(clean) === before) return;
  (state.appMeta ||= {})[key] = clean;
  save();
  render({ animate: false });
}
// The strip colors: the theme color the app declares, else its background, else white (Safari's default).
function stripColor(kind) {
  const m = appMeta() || {};
  if (kind === 'status' && m.style === 'black') return '#000';
  return m.theme || m.bg || '#ffffff';
}
function isLight(c) {
  const x = document.createElement('i');
  x.style.color = c;
  document.body.append(x);
  const [r, g, b] = (getComputedStyle(x).color.match(/\d+(\.\d+)?/g) || [255, 255, 255]).map(Number);
  x.remove();
  return 0.299 * r + 0.587 * g + 0.114 * b > 150;
}

function geometry(view, which) {
  const dev = DEVICES[view.d];
  const s = screenOf(view, which);
  const F = frameOf(dev, screenOf(view, which), state.macBar);
  if (F) {
    // The lid (or monitor) and display stay their real size; the window sits top-left under the menu bar.
    const lidW = F.display.w + 2 * F.bezel.x;
    const lidH = F.display.h + F.bezel.t + F.bezel.b;
    const winX = F.bezel.x;
    const winY = F.bezel.t + F.menu;
    const below = F.deck ? F.deck.height + 8 : F.stand ? F.stand.h : 0;
    return { s, frame: F, lidW, lidH, winX, winY, devW: lidW, devH: lidH + below, scrX: winX, scrY: winY + F.top, r: 0, outerR: 0 };
  }
  if (dev.kind === 'desktop') {
    return { s, devW: s.w, devH: s.h + WIN_BAR, scrX: 0, scrY: WIN_BAR, r: 0, outerR: 10 };
  }
  const b = s.bezel ?? 12;
  const strip = s.strip || 0;
  const page = pageOf(dev, s, openMode(view));
  return { s, strip, page, devW: s.w + strip + 2 * b, devH: s.h + 2 * b, scrX: b, scrY: b, r: s.radius, outerR: s.radius + b };
}

function zoomFor(view, which, fitScale) {
  if (state.zoom === 'fit') return fitScale;
  if (state.zoom === 'real') {
    const s = screenOf(view, which);
    return DISPLAYS[state.display].ptPerInch / ptPerInch(s);
  }
  return +state.zoom || 1;
}

// Natural (unscaled) size of a unit, for the fit calculation.
function natural(view) {
  const ws = screensOf(view).map((w) => geometry(view, w));
  const w = ws.reduce((a, g) => a + g.devW, 0) + (ws.length - 1) * PAIR_GAP;
  const hh = Math.max(...ws.map((g) => g.devH));
  const extra = CAPTION_H + (DEVICES[view.d].kind === 'desktop' ? RULER_H : 0) + (ws.length > 1 ? 22 : 0) + (view.fold === 'lab' ? 56 : 0);
  return { w, h: hh, extra };
}

function computeFit() {
  if (frozenScale) return frozenScale;
  const stage = $('#stage');
  const W = stage.clientWidth - 96;
  const H = stage.clientHeight - 96;
  // A caption can be wider than a small, scaled-down phone, so it sets each unit's minimum width.
  const items = shown().map(({ key, view }) => {
    const cap = units.get(key)?.caption;
    const capW = cap && cap.isConnected && cap.offsetWidth ? cap.offsetWidth : (DEVICES[view.d].kind === 'fold' ? 360 : 300);
    return { ...natural(view), minW: capW };
  });
  if (!items.length) return 1;
  const fits = (sc) => {
    let rowW = 0, rowH = 0, total = 0, rows = 0;
    for (const it of items) {
      const iw = Math.max(it.w * sc, it.minW), ih = it.h * sc + it.extra;
      if (iw > W) return false;
      if (rowW && rowW + GAP_X + iw > W) { total += rowH; rows++; rowW = 0; rowH = 0; }
      rowW += (rowW ? GAP_X : 0) + iw;
      rowH = Math.max(rowH, ih);
    }
    total += rowH; rows++;
    return total + (rows - 1) * GAP_Y <= H;
  };
  let lo = 0.05, hi = 1;
  if (fits(hi)) return 1;
  for (let i = 0; i < 18; i++) { const mid = (lo + hi) / 2; if (fits(mid)) lo = mid; else hi = mid; }
  return lo;
}

function render({ animate = true } = {}) {
  document.body.classList.toggle('no-anim', !animate);
  const list = shown();
  const keys = new Set(list.map((x) => x.key));
  for (const [k, u] of units) if (!keys.has(k)) { u.el.remove(); units.delete(k); }

  const url = currentUrl();
  $('#empty').hidden = !!url;
  $('#units').hidden = !url;
  if (url) {
    lastFit = computeFit();
    const host = $('#units');
    list.forEach(({ key, view }, i) => {
      let u = units.get(key);
      if (!u) { u = makeUnit(key); units.set(key, u); }
      u.view = view;
      updateUnit(u, url);
      if (host.children[i] !== u.el) host.insertBefore(u.el, host.children[i] || null);
    });
  } else {
    for (const [, u] of units) u.el.remove();
    units.clear();
    const app = currentApp();
    $('#empty-title').textContent = `${app.name} has no ${SOURCE_LABELS[currentSource()] || ''} address yet`;
    $('#empty-body').textContent = app.note || 'Add a Live, Preview or Local address for this app, or paste any URL into the address field.';
  }
  renderChrome();
  if (leader && !allSlots().some(({ s: sl }) => sl === leader)) leader = null;
  if (render.mirrorWas !== mirrorOn()) { render.mirrorWas = mirrorOn(); broadcastMirror(); }
  for (const [, u] of units) paintRole(u);
  // Second pass once captions exist and can be measured.
  if (url && state.zoom === 'fit' && !frozenScale && !render.again) {
    const fit2 = computeFit();
    if (Math.abs(fit2 - lastFit) > 0.005) { render.again = true; render({ animate }); render.again = false; return; }
  }
  if (!animate) requestAnimationFrame(() => requestAnimationFrame(() => document.body.classList.remove('no-anim')));
}

function makeUnit(key) {
  const u = { key, slots: [], el: h('section', { class: 'unit' }) };
  u.ruler = h('div', { class: 'ruler', hidden: true });
  u.screens = h('div', { class: 'unit-screens' });
  u.caption = h('div', { class: 'caption' });
  u.status = h('div', { class: 'status-line' });
  u.el.append(u.ruler, u.screens, u.caption, u.status);
  return u;
}

function makeSlot(u, which) {
  const slot = { which, errors: [], bridged: false, url: '', t0: 0, loadMs: null };
  slot.el = h('div', { class: 'slot' });
  slot.device = h('div', { class: 'device' });
  slot.screen = h('div', { class: 'screen' });
  slot.iframe = h('iframe', {
    title: 'App preview',
    allow: 'microphone; camera; clipboard-read; clipboard-write; fullscreen; geolocation; autoplay; web-share',
    referrerpolicy: 'strict-origin-when-cross-origin',
    // Everything an app needs, except steering Mado's own window: an app in a screen can never replace Mado.
    sandbox: 'allow-scripts allow-same-origin allow-forms allow-popups allow-popups-to-escape-sandbox allow-modals allow-downloads allow-pointer-lock allow-presentation allow-orientation-lock allow-storage-access-by-user-activation',
  });
  slot.overlay = h('div', { class: 'overlay' });
  slot.label = h('div', { class: 'screen-label' });
  slot.badge = h('div', { class: 'size-badge' });
  slot.issuesEl = h('div', { class: 'issues' });
  slot.issues = [];
  slot.screen.append(slot.iframe, slot.overlay, slot.issuesEl);
  slot.down = h('div', { class: 'down', hidden: true });
  // Shoji: the closed state, shown while a screen loads or when its server isn't answering.
  slot.shoji = h('div', { class: 'shoji', 'aria-hidden': 'true' });
  slot.screen.append(slot.shoji, slot.down);
  slot.device.append(slot.screen);
  slot.el.append(slot.device, slot.label, slot.badge);
  slot.screen.addEventListener('pointerenter', () => { pointerOnScreen = true; });
  slot.screen.addEventListener('pointerleave', () => { pointerOnScreen = false; });
  slot.iframe.addEventListener('load', () => {
    // Apps that autofocus would steal Mado's keyboard shortcuts. Take focus back unless you're using the app.
    lastLoadAt = performance.now();
    setTimeout(() => { if (!pointerOnScreen && document.activeElement === slot.iframe) slot.iframe.blur(); }, 50);
    if (slot.t0) slot.loadMs = Math.round(performance.now() - slot.t0);
    slot.loading = false;
    paintShoji(slot);
    renderStatus(u);
    sendDevice(slot, u.view);
  });
  return slot;
}

function loadSlot(slot, url, u) {
  probe(url);
  slot.src = url;
  slot.url = url;
  slot.errors = [];
  slot.bridged = false;
  slot.loading = true;
  paintShoji(slot);
  if (slot.signin) { slot.signin = false; queueMicrotask(paintSignIn); }
  slot.loadMs = null;
  slot.t0 = performance.now();
  slot.drift = false;
  slot.misses = 0;
  slot.issues = [];
  if (slot.issuesEl) slot.issuesEl.innerHTML = '';
  slot.matched = false;
  slot.iframe.name = frameName(slot, u.view);
  slot.iframe.src = url;
  renderStatus(u);
}

// The agent reads its starting config from the frame's name: device, shared seed, mirror on or off.
function frameName(slot, view) {
  const dev = DEVICES[view.d];
  const s = screenOf(view, slot.which);
  return 'mado:' + JSON.stringify({
    id: view.d, os: view.d === 'pixel10' ? 'android' : OS[dev.kind] || '', ua: state.identity,
    s: seed, m: mirrorOn(), c: checksOn(),
    dev: deviceInfo(view, slot),
  });
}

function deviceInfo(view, slot) {
  const dev = DEVICES[view.d];
  const s = screenOf(view, slot.which);
  const pg = dev.kind === 'desktop' ? null : pageOf(dev, s, openMode(view));
  const ib = islandBox(s);
  const ibPage = ib && pg ? { x: ib.x, y: ib.y - pg.y, w: ib.w, h: ib.h } : ib;
  const info = {
    id: view.d, name: dev.name, kind: dev.kind, screen: slot.which || null, w: s.w, h: pg ? pg.h : s.h, dpr: s.dpr || dev.dpr,
    orientation: s.o === 'l' ? 'landscape' : 'portrait', safe: (pg ? pg.safe : s.safe) || { t: 0, r: 0, b: 0, l: 0 },
    touch: dev.kind !== 'desktop', island: !!s.island, posture: 'continuous',
    // Only the part of the island that is actually over the page counts for Checks.
    islandBox: ibPage && s.o === 'p' && ibPage.y + ibPage.h > 0 ? ibPage : null,
    mode: pg ? pg.mode : 'desktop', standalone: !!(pg && pg.standalone), pageTop: pg ? pg.y : 0,
  };
  // The Duo's inner screen has a crease down the middle; half-folded it becomes two segments.
  if (s.crease) {
    const land = s.o === 'l';
    info.fold = land ? { dir: 'v', at: s.w / 2 } : { dir: 'h', at: s.h / 2 };
    if (view.fold === 'lab' && foldState(view) === 'book') {
      info.posture = 'folded';
      info.segDir = land ? 'h' : 'v';
      info.segments = land
        ? [{ x: 0, y: 0, w: s.w / 2, h: s.h }, { x: s.w / 2, y: 0, w: s.w / 2, h: s.h }]
        : [{ x: 0, y: 0, w: s.w, h: s.h / 2 }, { x: 0, y: s.h / 2, w: s.w, h: s.h / 2 }];
    }
  }
  return info;
}

function checksOn() { return !!EXT && state.checks; }

// Mirror needs the extension and more than one screen.
function mirrorOn() { return !!EXT && state.mirror && state.mode === 'many' && totalSlots() > 1; }
function totalSlots() { return state.mode === 'one' ? 1 : state.views.reduce((a, v) => a + screensOf(v).length, 0); }

function updateUnit(u, url) {
  const view = u.view;
  const dev = DEVICES[view.d];
  u.el.className = `unit ${dev.kind}`;
  const whiches = screensOf(view);

  // Reconcile slots, keeping frames whose screen still shows.
  const keep = [];
  whiches.forEach((w, i) => {
    let slot = u.slots.find((s) => s.which === w) || (u.slots[i] && !whiches.includes(u.slots[i].which) ? u.slots[i] : null);
    if (slot && keep.includes(slot)) slot = null;
    if (!slot) slot = makeSlot(u, w);
    slot.which = w;
    keep.push(slot);
  });
  u.slots.filter((s) => !keep.includes(s)).forEach((s) => s.el.remove());
  u.slots = keep;
  keep.forEach((slot, i) => { if (u.screens.children[i] !== slot.el) u.screens.insertBefore(slot.el, u.screens.children[i] || null); });

  let totalW = 0;
  u.slots.forEach((slot) => {
    const g = geometry(view, slot.which);
    const sc = zoomFor(view, slot.which, lastFit);
    slot.scale = sc;
    slot.el.style.width = `${g.devW * sc}px`;
    slot.el.style.height = `${g.devH * sc}px`;
    Object.assign(slot.device.style, { width: `${g.devW}px`, height: `${g.devH}px`, transform: `scale(${sc})` });
    slot.device.style.setProperty('--s', String(sc));
    slot.device.style.setProperty('--outer-r', `${g.outerR}px`);
    Object.assign(slot.screen.style, { left: `${g.scrX}px`, top: `${g.scrY}px`, width: `${g.s.w + (g.strip || 0)}px`, height: `${g.s.h}px` });
    slot.iframe.style.width = g.strip ? `${g.s.w}px` : '';
    // The page sits where it really does on the device: below the status bar, above Safari's toolbar, or
    // under the status bar with a dead strip at the bottom (see pageOf).
    const pg = g.page;
    Object.assign(slot.iframe.style, pg && (pg.y || pg.h !== g.s.h)
      ? { top: `${pg.y}px`, height: `${pg.h}px`, bottom: 'auto' }
      : { top: '', height: '', bottom: '' });
    slot.down.style.width = g.strip ? `${g.s.w}px` : '';
    drawShoji(slot, g.s);
    slot.screen.style.setProperty('--r', `${g.r}px`);
    drawOverlay(slot, view, g);
    drawFoldShade(slot, view);
    drawIssues(slot);
    slot.label.textContent = whiches.length > 1 ? `${g.s.label}  ${g.s.w} × ${g.s.h}` : '';
    slot.label.hidden = whiches.length < 2;
    slot.badge.textContent = `${g.s.w} × ${g.s.h}`;
    totalW += g.devW * sc;
    if (slot.src !== url) loadSlot(slot, url, u);
    else sendDevice(slot, view);
  });
  u.screens.style.setProperty('--pair-gap', `${PAIR_GAP * (u.slots[0]?.scale || 1)}px`);

  if (dev.kind === 'desktop') {
    drawRuler(u, view, u.slots[0].scale);
    const g0 = geometry(view, u.slots[0].which);
    u.ruler.style.marginLeft = g0.frame ? `${g0.scrX * u.slots[0].scale}px` : '';
    addGrips(u);
    placeGrips(u, g0);
  } else {
    u.ruler.hidden = true;
    u.slots.forEach((sl) => sl.device.querySelectorAll('.grip').forEach((g) => g.remove()));
  }
  renderCaption(u);
  paintClosed();
  renderStatus(u);
}

// ---------- Overlays: safe areas, Dynamic Island, status bar, home indicator, crease ----------

function drawOverlay(slot, view, g) {
  const dev = DEVICES[view.d];
  const s = g.s;
  if (g.frame) {
    slot.overlay.innerHTML = '';
    slot.device.querySelector('.win-bar')?.remove();
    drawComputer(slot, g);
    return;
  }
  slot.device.querySelector('.cb')?.remove();
  slot.device.classList.remove('cb-device');
  if (dev.kind === 'desktop') {
    slot.overlay.innerHTML = '';
    const bar = slot.device.querySelector('.win-bar') || h('div', { class: 'win-bar' });
    bar.style.height = `${WIN_BAR}px`;
    bar.innerHTML = `<span class="lights"><i></i><i></i><i></i></span><span class="win-title">${esc(slot.title || currentApp().name)}</span>`;
    if (!bar.isConnected) slot.device.prepend(bar);
    return;
  }
  slot.device.querySelector('.win-bar')?.remove();
  const pg = g.page || { y: 0, h: s.h, safe: s.safe, top: 0, bottom: 0 };
  const sa = pg.safe;
  const land = s.o === 'l';
  const parts = [];
  if (s.strip) {
    parts.push(`<div class="ctl-strip" style="right:0;top:0;bottom:0;width:${s.strip}px"><i></i><i></i><i></i></div>`);
  }
  // What the system draws around the page: the status strip on top, Safari's toolbar zone or the dead strip
  // at the bottom. Flat, in the app's theme color, the way the real phone shows them.
  const statusBg = stripColor('status');
  if (pg.top) {
    parts.push(`<div class="sys-strip" style="left:0;right:0;top:0;height:${pg.top}px;background:${esc(statusBg)}"></div>`);
    if (pg.topKind === 'safari') {
      parts.push(`<div class="safari-top" style="top:${pg.top - 50}px;height:50px"><span class="sf-pill" style="left:${s.w * 0.3}px;width:${s.w * 0.4}px">${esc(hostOf())}</span></div>`);
    }
  }
  if (pg.bottom) {
    const bg = stripColor('bottom');
    parts.push(`<div class="sys-strip" style="left:0;right:0;bottom:0;height:${pg.bottom}px;background:${esc(bg)}"></div>`);
    if (pg.bottomKind === 'safari') {
      // Safari's floating controls (measured on the 17 Pro: y 792 to 840; address pill x 89 to 312)
      const k = s.w / 402, y = s.h - pg.bottom + 16;
      const light = isLight(bg);
      parts.push(`<div class="safari-bar ${light ? '' : 'dark'}" style="top:${y}px">
        <span class="sf-btn" style="left:${25 * k}px"><i class="sf-back"></i></span>
        <span class="sf-pill" style="left:${89 * k}px;width:${223 * k}px">${esc(hostOf())}</span>
        <span class="sf-btn" style="left:${329 * k}px"><i class="sf-tabs"></i></span></div>`);
    }
  }
  const py = pg.y, ph = pg.h;
  if (sa.t) parts.push(`<div class="safe-shade" style="left:0;right:0;top:${py}px;height:${sa.t}px"></div>`);
  if (sa.b) parts.push(`<div class="safe-shade" style="left:0;right:0;top:${py + ph - sa.b}px;height:${sa.b}px"></div>`);
  if (sa.l) parts.push(`<div class="safe-shade" style="left:0;top:${py + sa.t}px;height:${ph - sa.t - sa.b}px;width:${sa.l}px"></div>`);
  if (sa.r) parts.push(`<div class="safe-shade" style="right:0;top:${py + sa.t}px;height:${ph - sa.t - sa.b}px;width:${sa.r}px"></div>`);
  const isPhone = dev.kind === 'phone' || (dev.kind === 'fold' && s.which === 'cover');
  const ib = islandBox(s);
  if (ib) parts.push(`<div class="island" style="left:${ib.x}px;top:${ib.y}px;width:${ib.w}px;height:${ib.h}px;translate:none"></div>`);
  if (s.punch) parts.push(land ? `<div class="punch" style="left:14px;top:50%;translate:0 -50%"></div>` : `<div class="punch" style="top:14px"></div>`);
  if (s.crease) {
    parts.push(land
      ? `<div class="crease" style="top:0;bottom:0;left:50%;width:16px;translate:-50% 0"></div>`
      : `<div class="crease" style="left:0;right:0;top:50%;height:16px;translate:0 -50%;background:linear-gradient(180deg,transparent,rgba(0,0,0,.10),rgba(255,255,255,.18),rgba(0,0,0,.10),transparent)"></div>`);
  }
  if (!s.homeButton && ((s.safe && s.safe.b) || isPhone)) {
    const w = isPhone ? (land ? 210 : 139) : 180;
    parts.push(`<div class="home-ind" style="bottom:8px;width:${w}px"></div>`);
  }
  // Status bar: phones only in portrait (iOS hides it in landscape); tablets and the open Duo always.
  // On the 17 Pro the time and icons are centered 32 down, the time cluster around x 48 to 97 and the icons
  // around x 288 to 354 (measured); other models follow the same rule from their status bar height.
  const S = (s.safe && s.safe.t) || 0;
  const onStrip = pg.top >= S && S > 0;
  const ink = onStrip ? (isLight(statusBg) ? '#111' : '#fff') : ((appMeta() || {}).style === 'black-translucent' ? '#fff' : '#111');
  const bars = '<i style="width:3px;height:5px"></i><i style="width:3px;height:7px"></i><i style="width:3px;height:9px"></i><i style="width:3px;height:11px"></i>';
  const batt = '<i style="width:24px;height:11px;border-radius:3px;margin-left:3px"></i>';
  if (isPhone && !land && S >= 40) {
    const cy = ib ? ib.y + ib.h / 2 : S / 2;
    parts.push(`<div class="status abs" style="--ink:${ink};top:${cy - 10}px;height:20px">
      <span style="left:${s.w * 0.18}px">9:41</span><span class="icons" style="left:${s.w * 0.8}px">${bars}${batt}</span></div>`);
  } else if (!isPhone) {
    parts.push(`<div class="status" style="--ink:${ink};height:24px;padding:0 20px;font-size:13px"><span>9:41 Mon Nov 30</span><span class="icons">${bars}${batt}</span></div>`);
  }
  slot.overlay.innerHTML = parts.join('');
}

// ---------- Mac window: breakpoint ruler and resize grips ----------

// ---------- Computers: Chromebook, MacBook Pro and Studio Display, drawn to scale around the window ----------

// Keyboard rows as [legend, width in keys]; every row is 14.5 keys wide. h is the row's depth in keys.
const fnRow = (keys, edge) => ({ h: 0.6, keys: [[keys[0], edge], ...keys.slice(1, -1).map((k) => [k, (14.5 - 2 * edge) / (keys.length - 2)]), [keys[keys.length - 1], edge]] });
const DECK_ROWS = {
  chromebook: [
    fnRow(['esc', '←', '→', '↻', '⤢', '⧉', '◌', '○', '×', '−', '+', '⏻'], 1.35),
    { h: 1, keys: [['`', 1], ...'1234567890-='.split('').map((k) => [k, 1]), ['backspace', 1.5]] },
    { h: 1, keys: [['tab', 1.5], ...'qwertyuiop[]\\'.split('').map((k) => [k, 1])] },
    { h: 1, keys: [['search', 1.75], ...'asdfghjkl;\''.split('').map((k) => [k, 1]), ['enter', 1.75]] },
    { h: 1, keys: [['shift', 2.25], ...'zxcvbnm,./'.split('').map((k) => [k, 1]), ['shift', 2.25]] },
  ],
  mac: [
    fnRow(['esc', ...Array.from({ length: 12 }, (_, i) => `F${i + 1}`), ''], 1.5),
    { h: 1, keys: [['`', 1], ...'1234567890-='.split('').map((k) => [k, 1]), ['delete', 1.5]] },
    { h: 1, keys: [['tab', 1.5], ...'qwertyuiop[]\\'.split('').map((k) => [k, 1])] },
    { h: 1, keys: [['caps lock', 1.8], ...'asdfghjkl;\''.split('').map((k) => [k, 1]), ['return', 1.7]] },
    { h: 1, keys: [['shift', 2.3], ...'zxcvbnm,./'.split('').map((k) => [k, 1]), ['shift', 2.2]] },
  ],
};

// The keyboard deck seen from the front, coming toward you: each row is a little wider and a little taller than
// the one before, so the sides spread apart as they come down (they meet at a point above the screen, not below).
// Drawn as SVG so the shape is exact and doesn't depend on CSS 3D.
function deckSvg(F, lidW) {
  const D = F.deck;
  const P = D.pitch;
  const rows = DECK_ROWS[D.rows];
  const squash = 0.36;          // how flat the deck looks: depth on screen per point of real depth
  const spread = 0.0007;        // how much wider per point of depth
  const margin = 0.45 * P;      // from the hinge to the first row
  const depth = margin + rows.reduce((a, r) => a + r.h * P, 0) + 0.4 * P;
  const grow = (z) => 1 + spread * z;
  const X = (x, z) => lidW / 2 + (x - lidW / 2) * grow(z);
  const Y = (z) => squash * z * (1 + spread * z / 2);
  const W = Math.ceil(lidW * grow(depth));
  const off = (W - lidW) / 2;
  const pt = (x, z) => `${(X(x, z) + off).toFixed(1)},${Y(z).toFixed(1)}`;
  const parts = [`<polygon points="${pt(0, 0)} ${pt(lidW, 0)} ${pt(lidW, depth)} ${pt(0, depth)}" fill="${D.color}" stroke="${D.color}" stroke-width="10" stroke-linejoin="round"/>`,
    `<line x1="${off}" y1="1" x2="${off + lidW}" y2="1" stroke="rgba(255,255,255,.12)" stroke-width="2"/>`];
  const kbW = 14.5 * P;
  const gap = 0.16 * P;
  let z = margin;
  for (const row of rows) {
    const rh = row.h * P;
    let x = (lidW - kbW) / 2;
    for (const [k, w] of row.keys) {
      const kw = w * P;
      const x0 = x + gap / 2, x1 = x + kw - gap / 2, z0 = z + gap / 2, z1 = z + rh - gap / 2;
      parts.push(`<polygon points="${pt(x0, z0)} ${pt(x1, z0)} ${pt(x1, z1)} ${pt(x0, z1)}" fill="${D.key}" stroke="${D.key}" stroke-width="7" stroke-linejoin="round"/>`);
      if (k) {
        const zc = z0 + 0.32 * (z1 - z0);
        const fs = (k.length > 1 ? 0.17 : 0.22) * P * grow(zc);
        parts.push(`<text x="${(X(x0 + 0.14 * P, zc) + off).toFixed(1)}" y="${Y(zc).toFixed(1)}" font-size="${fs.toFixed(1)}" fill="${D.legend}" transform="scale(1 1)" dominant-baseline="middle">${esc(k)}</text>`);
      }
      x += kw;
    }
    z += rh;
  }
  return { svg: `<svg width="${W}" height="${Math.ceil(Y(depth))}" viewBox="0 0 ${W} ${Math.ceil(Y(depth))}" font-family="system-ui, sans-serif">${parts.join('')}</svg>`, off };
}

function drawComputer(slot, g) {
  const F = g.frame;
  const s = g.s;
  const d = F.display;
  const app = currentApp();
  const url = currentUrl() || '';
  const host = url.replace(/^https?:\/\//, '').replace(/\/$/, '');
  const title = esc(slot.title || app.name);
  const time = new Date().toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' }).replace(/\s?[AP]M$/i, '');
  const dx = F.bezel.x, dy = F.bezel.t;
  const mac = F.chrome === 'mac';

  const full = !!(F.bars && F.bars.full);
  const desk = mac && full
    ? (F.menu ? `<div class="pc-menubar black" style="left:${dx}px;top:${dy}px;width:${d.w}px;height:${F.menu}px"></div>` : '')
    : mac
    ? `<div class="pc-menubar" style="left:${dx}px;top:${dy}px;width:${d.w}px;height:${F.menu}px">
         <span class="pc-apple"></span><b>Chrome</b><span>File</span><span>Edit</span><span>View</span><span>History</span><span>Window</span>
         <span class="pc-right"><i></i><i></i>${time}</span></div>
       ${F.notch ? `<span class="pc-notch" style="left:${dx + d.w / 2 - F.notch.w / 2}px;top:${dy}px;width:${F.notch.w}px;height:${F.notch.h}px"></span>` : ''}
       <div class="pc-dock" style="left:${dx + d.w / 2 - 330}px;top:${dy + d.h - F.bottom + 6}px;width:660px;height:${F.bottom - 12}px">${'<i></i>'.repeat(9)}</div>`
    : `<div class="cb-shelf" style="left:${dx}px;top:${dy + d.h - F.bottom}px;width:${d.w}px;height:${F.bottom}px">
         <span class="cb-launcher"></span><span class="cb-apps"><i class="chrome"></i><i></i><i></i><i></i></span><span class="cb-tray">${time}<i></i><i></i></span></div>`;

  const win = mac ? macWindow(F, g, s, title, host, full) 
    : `<div class="cb-win" style="left:${g.winX}px;top:${g.winY}px;width:${s.w}px;height:${s.h + F.top}px">
         <div class="cb-tabs" style="height:34px"><span class="cb-tab"><i></i>${title}</span><span class="cb-plus">+</span></div>
         <div class="cb-bar" style="height:${F.top - 34}px"><span class="cb-nav">←</span><span class="cb-nav">→</span><span class="cb-nav">⟳</span><span class="cb-omni">${esc(host)}</span></div></div>`;

  let below = '';
  if (F.deck) {
    const deck = deckSvg(F, g.lidW);
    below = `<div class="pc-hinge" style="left:${g.lidW * 0.06}px;top:${g.lidH - 2}px;width:${g.lidW * 0.88}px"></div>
      <div class="pc-deck" style="left:${-deck.off}px;top:${g.lidH + 8}px;height:${F.deck.height}px">${deck.svg}</div>`;
  } else if (F.stand) {
    below = `<div class="pc-stand" style="left:${g.lidW / 2 - F.stand.w / 2}px;top:${g.lidH}px;width:${F.stand.w}px;height:${F.stand.h}px"></div>`;
  }

  const html = `
    <div class="pc-lid${F.edge ? ' edge' : ''}" style="width:${g.lidW}px;height:${g.lidH}px;border-radius:${F.lidR}px ${F.lidR}px ${F.deck ? 14 : F.lidR}px ${F.deck ? 14 : F.lidR}px;--body:${F.body}">
      ${F.camera ? `<span class="pc-cam" style="left:${g.lidW / 2 - 6}px;top:${dy / 2 - 6}px"></span>` : ''}
      <div class="pc-display ${mac ? 'mac' : 'cros'}" style="left:${dx}px;top:${dy}px;width:${d.w}px;height:${d.h}px;border-radius:${F.dispR}px ${F.dispR}px 0 0"></div>
      ${desk}${win}
      ${F.brand ? `<span class="pc-brand" style="left:0;width:${g.lidW}px;top:${dy + d.h + F.bezel.b / 2 - 10}px">${F.brand}</span>` : ''}
    </div>${below}`;
  let el = slot.device.querySelector('.cb');
  if (!el) { el = h('div', { class: 'cb', 'aria-hidden': 'true' }); slot.device.prepend(el); }
  el.innerHTML = html;
  slot.device.classList.add('cb-device');
}

// The Mac window's own bars, at their measured heights (see MAC_BARS).
function macWindow(F, g, s, title, host, full) {
  const B = F.bars || { parts: [F.top] };
  const style = `left:${g.winX}px;top:${g.winY}px;width:${s.w}px;height:${s.h + F.top}px`;
  if (F.bar === 'app') {
    return `<div class="pc-win" style="${style}"><div class="win-bar" style="height:${F.top}px"><span class="lights"><i></i><i></i><i></i></span><span class="win-title">${title}</span></div></div>`;
  }
  const [tabs, bar, marks] = B.parts;
  return `<div class="pc-win chrome${full ? ' full' : ''}" style="${style}">
    <div class="ch-tabs" style="height:${tabs}px">${full ? '' : '<span class="lights"><i></i><i></i><i></i></span>'}<span class="ch-tab"><i></i><b>${title}</b></span><span class="ch-plus">+</span></div>
    <div class="ch-bar" style="top:${tabs}px;height:${bar}px"><span class="ch-nav">\u2190</span><span class="ch-nav">\u2192</span><span class="ch-nav">\u21bb</span><span class="ch-omni">${esc(host)}</span><span class="ch-me"></span></div>
    ${marks ? `<div class="ch-marks" style="top:${tabs + bar}px;height:${marks}px"><span></span><span></span><span></span><span></span></div>` : ''}</div>`;
}

function drawRuler(u, view, sc) {
  const app = currentApp();
  const bps = (app.breakpoints || []).filter((b) => b > 0).sort((a, b) => a - b);
  const w = screenOf(view).w;
  u.ruler.hidden = !bps.length;
  if (!bps.length) return;
  u.ruler.style.width = `${w * sc}px`;
  const edges = [0, ...bps.filter((b) => b < w), w];
  const html = [];
  for (let i = 0; i < edges.length - 1; i++) {
    const a = edges[i], b = edges[i + 1];
    const on = i === edges.length - 2;
    html.push(`<div class="band${on ? ' on' : ''}" style="left:${a * sc + (i ? 2 : 0)}px;width:${Math.max(0, (b - a) * sc - (i ? 2 : 0))}px"></div>`);
  }
  bps.filter((b) => b < w).forEach((b) => html.push(`<span class="tick" style="left:${b * sc}px">${b}</span>`));
  u.ruler.innerHTML = html.join('');
}

function addGrips(u) {
  const slot = u.slots[0];
  if (slot.device.querySelector('.grip')) return;
  for (const dir of ['e', 's', 'se']) {
    const g = h('div', { class: `grip ${dir}`, title: 'Drag to resize' });
    g.addEventListener('pointerdown', (e) => startResize(e, u, dir));
    g.addEventListener('dblclick', () => sizeMenu(u, g));
    slot.device.append(g);
  }
}

// Grips sit on the window's own edges. For a plain desktop window that is the device box; on the Chromebook
// it is the Chrome window inside the lid.
function placeGrips(u, g) {
  const grips = u.slots[0].device.querySelectorAll('.grip');
  grips.forEach((el) => {
    if (!g.frame) { el.style.cssText = ''; return; }
    const right = g.scrX + g.s.w, bottom = g.scrY + g.s.h, top = g.winY;
    if (el.classList.contains('e')) Object.assign(el.style, { left: `${right - 9}px`, right: 'auto', top: `${top}px`, height: `${bottom - top}px`, bottom: 'auto' });
    if (el.classList.contains('s')) Object.assign(el.style, { left: `${g.winX}px`, width: `${g.s.w}px`, top: `${bottom - 9}px`, bottom: 'auto' });
    if (el.classList.contains('se')) Object.assign(el.style, { left: `${right - 14}px`, top: `${bottom - 14}px`, right: 'auto', bottom: 'auto' });
  });
}

function startResize(e, u, dir) {
  e.preventDefault();
  const grip = e.currentTarget;
  grip.setPointerCapture(e.pointerId);
  const view = u.view;
  const dev = DEVICES[view.d];
  const sc = u.slots[0].scale;
  frozenScale = state.zoom === 'fit' ? lastFit : null;
  const start = { x: e.clientX, y: e.clientY, w: screenOf(view).w, h: screenOf(view).h };
  const r0 = u.slots[0].el.getBoundingClientRect();
  document.body.classList.add('dragging');
  u.el.style.translate = '0 0';
  const move = (ev) => {
    const w = Math.round(Math.max(dev.minW, Math.min(dev.maxW || 3840, start.w + (dir !== 's' ? (ev.clientX - start.x) / sc : 0))));
    const hh = Math.round(Math.max(dev.minH, Math.min(dev.maxH || 2400, start.h + (dir !== 'e' ? (ev.clientY - start.y) / sc : 0))));
    view.w = w; view.h = hh;
    u.el.style.translate = '0 0';
    updateUnit(u, currentUrl());
    renderReadout();
    // Keep the top-left corner still while the layout re-centers around it.
    const r1 = u.slots[0].el.getBoundingClientRect();
    u.el.style.translate = `${r0.left - r1.left}px ${r0.top - r1.top}px`;
  };
  const up = () => {
    grip.removeEventListener('pointermove', move);
    grip.removeEventListener('pointerup', up);
    grip.removeEventListener('pointercancel', up);
    document.body.classList.remove('dragging');
    u.el.style.translate = '';
    frozenScale = null;
    save();
    render();
  };
  grip.addEventListener('pointermove', move);
  grip.addEventListener('pointerup', up);
  grip.addEventListener('pointercancel', up);
}

// ---------- Captions ----------

function renderCaption(u) {
  const view = u.view;
  const dev = DEVICES[view.d];
  const whiches = screensOf(view);
  const s = screenOf(view, whiches[0]);
  const c = u.caption;
  c.innerHTML = '';
  const leads = mirrorOn() && u.slots.includes(leader);
  if (leads) c.append(h('span', { class: 'lead-dot', 'aria-hidden': 'true' }));
  c.append(h('span', { class: 'name' }, dev.name));
  if (leads) c.append(h('span', { class: 'lead-word', title: 'Your taps here play on every screen' }, 'Leader'));
  if (dev.owner) c.append(h('span', { class: 'owner' }, `${dev.owner}'s`));
  if (whiches.length === 1) {
    const conf = confidence(view, whiches[0]);
    c.append(h('span', { class: 'sub', title: conf.text }, `${s.w} × ${s.h}`));
    if (conf.measured) c.append(h('span', { class: 'measured-tag', title: conf.text }, 'Measured'));
  }

  if (mirrorOn()) {
    if (leads) { /* shown by the dot and the word Leader */ }
    else if (u.slots.some((sl) => sl.drift)) c.append(h('button', { class: 'chip drift-chip', title: `This screen no longer matches the leader. Restart every screen together.${u.slots.find((x) => x.lastMiss)?.lastMiss ? `\n(${u.slots.find((x) => x.lastMiss).lastMiss})` : ''}`, onclick: resync }, 'Out of step: Resync'));
  }
  const shownIssues = u.slots.flatMap((sl) => visibleIssues(sl));
  if (checksOn() && shownIssues.length) {
    const warns = shownIssues.filter((i) => i.sev === 'warn').length;
    c.append(h('button', { class: `chip issue-chip${warns ? ' warn' : ''}`, title: 'Layout checks on this screen', onclick: (e) => issuesMenu(e.currentTarget, [u]) },
      warns ? `${warns} problem${warns > 1 ? 's' : ''}` : `${shownIssues.length} note${shownIssues.length > 1 ? 's' : ''}`));
  }
  const errs = u.slots.reduce((a, sl) => a + sl.errors.length, 0);
  if (errs) c.append(h('button', { class: 'chip err-badge', title: 'Show errors from this screen', onclick: (e) => errorMenu(u, e.currentTarget) }, `${errs} error${errs > 1 ? 's' : ''}`));

  const acts = h('span', { class: 'acts' });
  if (dev.kind === 'fold') {
    const seg = h('span', { class: 'seg', role: 'radiogroup', 'aria-label': 'Duo screens' });
    for (const [k, label] of [['cover', 'Folded'], ['inner', 'Open'], ['both', 'Both'], ['lab', 'Fold lab']]) {
      seg.append(h('button', { role: 'radio', 'aria-checked': String((view.fold || 'both') === k), title: k === 'lab' ? 'One copy of the app on a Duo you can fold and unfold' : '', onclick: () => { if (k === 'lab' && view.fold !== 'lab') view.hinge = 180; view.fold = k; save(); render(); } }, label));
    }
    acts.append(seg);
  }
  if (hasOpenModes(dev, s)) {
    const m = openMode(view);
    acts.append(h('button', { class: 'mode-btn', title: 'How the app is opened on the device', onclick: (e) => modeMenu(u, e.currentTarget) },
      `${view.m ? '' : 'Auto: '}${OPEN_MODES[m].short}`));
  }
  if (!dev.resizable) acts.append(h('button', { title: 'Rotate (R)', 'aria-label': 'Rotate', html: ICONS.rotate, onclick: () => rotateView(view) }));
  if (dev.resizable) acts.append(h('button', { title: 'Window sizes', 'aria-label': 'Window sizes', html: ICONS.size, onclick: (e) => sizeMenu(u, e.currentTarget) }));
  acts.append(h('button', { title: 'Open this size in its own window', 'aria-label': 'Pop out', html: ICONS.pop, onclick: () => popOut(view) }));
  if (state.mode === 'many' && state.views.length > 1) {
    acts.append(h('button', { title: 'Remove', 'aria-label': 'Remove', html: ICONS.close, onclick: () => removeView(view) }));
  }
  c.append(acts);
  if (dev.kind === 'fold' && view.fold === 'lab') u.caption.after(foldControls(u));
  else u.el.querySelector('.fold-ctl')?.remove();
}

// ---------- Layout checks ----------

const RULE_NAMES = {
  sideways: 'Sideways scrolling', clipped: 'Cut-off text', tiny: 'Tiny text', offscreen: 'Off the screen', covered: 'Covered controls',
  target: 'Small tap targets', system: 'Under system UI', fold: 'On the fold', image: 'Broken images', internal: 'Mado',
};

function visibleIssues(slot) {
  if (!checksOn()) return [];
  return (slot.issues || []).filter((i) => state.checkLevel === 'all' || i.sev === 'warn');
}

function drawIssues(slot) {
  if (!slot.issuesEl) return;
  const list = visibleIssues(slot);
  slot.issuesEl.innerHTML = list.filter((i) => i.box).map((i, n) =>
    `<div class="issue ${i.sev}" data-n="${n}" style="left:${i.box.x}px;top:${i.box.y}px;width:${i.box.w}px;height:${i.box.h}px"><b>${n + 1}</b></div>`).join('');
}

function totalIssues() {
  let warn = 0, all = 0;
  for (const [, u] of units) for (const sl of u.slots) { const v = visibleIssues(sl); all += v.length; warn += v.filter((i) => i.sev === 'warn').length; }
  return { warn, all };
}

function renderChecksTool() {
  const b = $('#checks');
  if (!b) return;
  const { warn, all } = totalIssues();
  b.classList.toggle('on', checksOn());
  b.classList.toggle('needs-ext', !EXT);
  const badge = b.querySelector('.badge');
  badge.textContent = all ? String(warn || all) : '';
  badge.classList.toggle('warn', !!warn);
  badge.hidden = !checksOn() || !all;
  b.title = !EXT ? 'Layout checks need the Mado extension' : checksOn() ? `Layout checks: ${warn} problems, ${all - warn} notes (C)` : 'Turn on layout checks (C)';
}

function toggleChecks() {
  if (!EXT) { showExtensionSheet(); return; }
  set({ checks: !state.checks });
  for (const { s } of allSlots()) if (s.bridged) post(s, { type: 'checks', on: checksOn() });
  for (const [, u] of units) { u.slots.forEach(drawIssues); renderCaption(u); }
  renderChecksTool();
  toast(state.checks ? 'Layout checks on' : 'Layout checks off');
}

// Flash an issue's outline so it's easy to find.
function flashIssue(slot, n) {
  const el = slot.issuesEl.querySelector(`[data-n="${n}"]`);
  if (!el) return;
  el.classList.remove('flash'); void el.offsetWidth; el.classList.add('flash');
}

function issuesMenu(anchor, list = [...units.values()]) {
  if (!checksOn()) { toggleChecks(); return; }
  const items = [];
  for (const u of list) {
    const dev = DEVICES[u.view.d];
    for (const sl of u.slots) {
      const v = visibleIssues(sl);
      if (!v.length) continue;
      const where = dev.name + (sl.which ? `, ${screenOf(u.view, sl.which).label.toLowerCase()}` : '');
      items.push({ head: `${where}` });
      v.slice(0, 14).forEach((i, n) => items.push({
        label: `${n + 1}. ${i.msg}`, desc: [RULE_NAMES[i.rule], i.what].filter(Boolean).join(': '),
        icon: h('span', { class: `sev-dot ${i.sev}` }), run: () => flashIssue(sl, n),
      }));
      if (v.length > 14) items.push({ label: `${v.length - 14} more on this screen`, run: () => {} });
    }
  }
  if (!items.length) items.push({ head: 'No layout problems on any screen.' });
  items.push('-',
    { label: 'Show notes too', desc: 'Small targets, shortened text and other notes', on: state.checkLevel === 'all', run: () => { set({ checkLevel: state.checkLevel === 'all' ? 'warn' : 'all' }); for (const [, u] of units) { u.slots.forEach(drawIssues); renderCaption(u); } renderChecksTool(); } },
    { label: 'Turn checks off', hint: 'C', run: toggleChecks });
  openMenu(anchor, items, { align: 'center', above: true });
}

// ---------- Fold lab ----------

const POSTURE_TEXT = {
  flat: 'Open flat. One screen; the app sees "continuous".',
  book: 'Half-folded like a book. The app sees "folded" and two segments split at the crease.',
  closed: 'Closed. The same app moves to the outer screen.',
};

const lerp = (a, b, t) => a + (b - a) * t;
const clamp01 = (t) => Math.max(0, Math.min(1, t));
const seg = (t, a, b) => clamp01((t - a) / (b - a));
const rad = (d) => (d * Math.PI) / 180;

// The shading on the faces, shared with the flat Fold lab so 120 degrees looks like 120 degrees.
const foldLight = {
  leftShade: (h) => 0.45 * Math.sin(rad(180 - h)),          // peaks when the left half is edge-on
  castOnRight: (h) => 0.55 * clamp01((120 - h) / 110),      // the left half's shadow on the right half
  crease: (h) => 0.05 * Math.sin(rad(180 - h)),             // soft highlight beside the crease line
  innerOff: (h) => clamp01((30 - h) / 20),                  // the inner display sleeps as it closes
};

// The angle glyph is a 56 px copy of the fold rig with blank glass. It turns as you drag, shaded by the same
// light the big rig uses, so 120 degrees here looks like 120 degrees when the phone folds.
function hingeGlyph() {
  const el = h('span', { class: 'hinge mini', 'aria-hidden': 'true' });
  el.innerHTML = '<span class="mini-body"><i class="mini-half r"><b class="mini-cast"></b></i><i class="mini-half l"><i class="mini-face front"><b class="mini-shade"></b></i><i class="mini-face back"></i></i></span>';
  return el;
}
function poseGlyph(el, angle) {
  if (!el?.classList.contains('mini')) return;
  el.style.setProperty('--turn', `${180 - angle}deg`);
  el.querySelector('.mini-shade').style.opacity = String(foldLight.leftShade(angle));
  el.querySelector('.mini-cast').style.opacity = String(foldLight.castOnRight(angle));
}

function foldControls(u) {
  const view = u.view;
  let el = u.el.querySelector('.fold-ctl');
  const angle = Math.round(view.hinge ?? 180);
  const st = foldState(view);
  if (!el) {
    el = h('div', { class: 'fold-ctl' });
    const btn = h('button', { class: 'btn primary fold-btn' });
    const range = h('input', { type: 'range', min: '0', max: '180', step: '1', 'aria-label': 'Hinge angle' });
    const glyph = hingeGlyph();
    const deg = h('span', { class: 'deg num' });
    const note = h('div', { class: 'fold-note' });
    btn.addEventListener('click', () => animateFold(u, foldState(u.view) === 'closed' ? 'open' : 'close'));
    range.addEventListener('input', () => { range.style.setProperty('--fill', `${(+range.value / 180) * 100}%`); setHinge(u, +range.value); });
    range.addEventListener('change', () => save());
    el.append(btn, glyph, range, deg, note);
  }
  const [btn, glyph, range, deg, note] = el.children;
  btn.textContent = st === 'closed' ? 'Unfold' : 'Fold';
  poseGlyph(glyph, angle);
  if (document.activeElement !== range) range.value = String(angle);
  range.style.setProperty('--fill', `${(angle / 180) * 100}%`);
  deg.textContent = `${angle}°`;
  note.textContent = POSTURE_TEXT[st];
  return el;
}

// Moving the slider. Crossing into or out of "closed" swaps screens; the same app keeps running.
function setHinge(u, angle) {
  const view = u.view;
  const before = foldState(view);
  view.hinge = angle;
  const after = foldState(view);
  if (before !== after && (before === 'closed' || after === 'closed')) { render(); return; }
  for (const sl of u.slots) { sendDevice(sl, view); drawFoldShade(sl, view); }
  foldControls(u);
  if (before !== after) renderCaption(u);
}

// The flat Fold lab uses the same light as the 3D rig: the swinging half (left, or top in portrait) darkens as
// it turns edge-on, and its shadow falls across the other half by the crease once it is past 120 degrees.
function drawFoldShade(slot, view) {
  let shade = slot.screen.querySelector('.fold-shade');
  const s = screenOf(view, slot.which);
  if (view.fold !== 'lab' || !s.crease || foldState(view) !== 'book') { shade?.remove(); return; }
  if (!shade) {
    shade = h('div', { class: 'fold-shade' });
    shade.innerHTML = '<b class="fs-turn"></b><b class="fs-cast"></b>';
    slot.screen.append(shade);
  }
  const hinge = view.hinge ?? 180;
  shade.classList.toggle('port', s.o !== 'l');
  shade.querySelector('.fs-turn').style.opacity = String(foldLight.leftShade(hinge));
  shade.querySelector('.fs-cast').style.opacity = String(foldLight.castOnRight(hinge));
}

// ---------- The fold: the Duo closes and opens like the real phone ----------
// Built to the v0.5 design spec (Yoi, section 2e continued). The phone is a real 3D object while it moves: two
// slabs 3.2% of the open width thick with 0.9 mm of air between them when shut, titanium edges, a matte hinge
// cover. Everything is computed from one number, the hinge angle (180 open flat, 0 shut), so a click mid-fold
// just sends the number back. The left half swings toward you and carries the cover screen on its back, the
// way a book carries its front cover. The inner faces show a crisp still of the live app taken just before
// the fold; the live frame is resized while hidden and rides the phone as it wakes, so your place survives.

const FOLD = { persp: 2400, thick: 0.032, air: 0.0055, lift: 40 };
let foldRun = null;   // the fold in progress, if any
let innerShot = null; // the last still of the inner screen, painted on the inner faces when opening

// cubic-bezier easing, solved for x
function bezier(x1, y1, x2, y2) {
  const cx = 3 * x1, bx = 3 * (x2 - x1) - cx, ax = 1 - cx - bx;
  const cy = 3 * y1, by = 3 * (y2 - y1) - cy, ay = 1 - cy - by;
  const sx = (t) => ((ax * t + bx) * t + cx) * t;
  const sy = (t) => ((ay * t + by) * t + cy) * t;
  const dx = (t) => (3 * ax * t + 2 * bx) * t + cx;
  return (x) => {
    if (x <= 0) return 0; if (x >= 1) return 1;
    let t = x;
    for (let i = 0; i < 6; i++) { const d = dx(t); if (Math.abs(d) < 1e-6) break; t -= (sx(t) - x) / d; }
    t = Math.max(0, Math.min(1, t));
    return sy(t);
  };
}
const door = bezier(0.22, 1, 0.36, 1);       // --ease-door: gliding to rest in the track
const swingEase = bezier(0.4, 0, 0.6, 1);
const shutEase = bezier(0.5, 0, 1, 1);        // the magnets take over

// The two timelines (ms). Each returns the whole pose for a moment t. Portrait adds a quarter turn, so the
// shut phone stands upright before the cover wakes (and lies down again before opening).
function closeTimeline(port) {
  const settleEnd = port ? 950 : 900, wake = port ? [950, 1110] : [710, 890];
  return {
    total: port ? 1110 : 900,
    lockAt: 670, // after the click the cover is waking; a second click waits for the end
    pose(t) {
      const lift = door(seg(t, 0, 180)) * (1 - door(seg(t, 640, settleEnd)));
      let hinge = 180;
      if (t > 120) hinge = 180 - 170 * swingEase(seg(t, 120, 600));
      if (t > 600) hinge = 10 - 10 * shutEase(seg(t, 600, 670));
      const dip = t > 670 && t < 790 ? Math.sin(Math.PI * (1 - (1 - seg(t, 670, 790)) ** 2)) : 0;
      const settle = door(seg(t, 640, settleEnd));
      return { hinge, lift, yaw: -10, dip, shut: settle, turn: port ? 90 * (1 - settle) : 0, wake: seg(t, ...wake), wakeWin: wake, coverStill: 0 };
    },
  };
}
function openTimeline(port) {
  return {
    total: 800,
    lockAt: 560,
    pose(t) {
      const lift = door(seg(t, 0, 160)) * (1 - door(seg(t, 560, 800)));
      let hinge = 0;
      if (t > 120) hinge = 12 * seg(t, 120, 220) ** 2;      // the magnets let go, slowly
      if (t > 220) hinge = 12 + 168 * door(seg(t, 220, 640)); // flies open, lands softly, flat
      const settle = door(seg(t, 560, 800));
      return { hinge, lift, yaw: 10, dip: 0, shut: 1 - settle, turn: port ? 90 * door(seg(t, 0, 220)) : 0, wake: seg(t, 640, 800), wakeWin: [640, 800], coverStill: 1 - seg(t, 0, 140) };
    },
  };
}

async function captureCanvas(slot) {
  const resp = await callExt('capture', {}, 600);
  if (!resp || !resp.dataUrl) return null;
  const r = slot.screen.getBoundingClientRect();
  const img = new Image();
  img.src = resp.dataUrl;
  try { await img.decode(); } catch { return null; }
  const k = img.naturalWidth / innerWidth; // the display's pixel ratio, so the still is as sharp as the screen
  const c = document.createElement('canvas');
  c.width = Math.max(1, Math.round(r.width * k));
  c.height = Math.max(1, Math.round(r.height * k));
  c.getContext('2d').drawImage(img, r.left * k, r.top * k, r.width * k, r.height * k, 0, 0, c.width, c.height);
  return c;
}

// The rig is built with the hinge running top to bottom. A portrait inner screen folds top over bottom, so
// its still is turned a quarter and the rig is turned back.
function rotateCanvas(c, dir = -1) {
  const o = document.createElement('canvas');
  o.width = c.height; o.height = c.width;
  const g = o.getContext('2d');
  if (dir < 0) { g.translate(0, o.height); g.rotate(-Math.PI / 2); } else { g.translate(o.width, 0); g.rotate(Math.PI / 2); }
  g.drawImage(c, 0, 0);
  return o;
}

function buildRig(view, innerStill, coverStill) {
  const dev = DEVICES[view.d];
  const gi = geometry(view, 'inner');
  const port = gi.s.o === 'p';
  const W = port ? gi.devH : gi.devW, H = port ? gi.devW : gi.devH;
  const sw = port ? gi.s.h : gi.s.w, sh = port ? gi.s.w : gi.s.h;
  const sx = port ? gi.scrY : gi.scrX, sy = port ? gi.scrX : gi.scrY;
  const HW = W / 2, T = Math.round(FOLD.thick * W), AIR = FOLD.air * W;
  const R = gi.outerR || 46, r = gi.s.radius || 34;
  const cover = dev.screens.cover;
  const inner = innerStill ? `url(${innerStill})` : 'none';
  // The left half pivots on the hinge line at the front, a half air gap proud of the glass.
  const pivotZ = T / 2 + AIR / 2;

  // Straight edges plus each rounded corner as short facets, so the frame stays solid at any angle.
  const edges = (side) => {
    const out = [];
    const seg6 = 6;
    const outerX = side === 'l' ? 0 : HW;
    const dir = side === 'l' ? -1 : 1;
    out.push(`<i class="fx-edge side" style="left:${outerX - T / 2}px;top:${R}px;width:${T}px;height:${H - 2 * R}px;transform:rotateY(${90 * dir}deg)"></i>`);
    for (const top of [true, false]) {
      const yEdge = top ? 0 : H;
      const x0 = side === 'l' ? R : 0, x1 = side === 'l' ? HW : HW - R;
      out.push(`<i class="fx-edge" style="left:${x0}px;top:${yEdge - T / 2}px;width:${x1 - x0}px;height:${T}px;transform:rotateX(${top ? -90 : 90}deg)"></i>`);
      for (let k = 0; k < seg6; k++) {
        const a0 = (k / seg6) * 90, a1 = ((k + 1) / seg6) * 90, am = (a0 + a1) / 2;
        const cx = side === 'l' ? R : HW - R, cy = top ? R : H - R;
        const nx = Math.cos(rad(am)) * dir, ny = Math.sin(rad(am)) * (top ? -1 : 1);
        const len = 2 * R * Math.sin(rad(a1 - a0) / 2) + 0.8;
        const px = cx + nx * R, py = cy + ny * R;
        out.push(`<i class="fx-edge c" style="left:${px - T / 2}px;top:${py - len / 2}px;width:${T}px;height:${len}px;transform:rotateZ(${Math.atan2(ny, nx) * 180 / Math.PI}deg) rotateY(90deg)"></i>`);
      }
    }
    return out.join('');
  };
  const glass = (side) => {
    const left = side === 'l' ? sx : 0;
    const rads = side === 'l' ? `${r}px 0 0 ${r}px` : `0 ${r}px ${r}px 0`;
    const pos = side === 'l' ? '0 0' : `${-sw / 2}px 0`;
    return `<div class="fx-glass" style="left:${left}px;top:${sy}px;width:${sw / 2}px;height:${sh}px;border-radius:${rads};background-image:${inner};background-size:${sw}px ${sh}px;background-position:${pos}">
      <b class="fx-matte"></b>${side === 'r' ? '<b class="fx-cast"></b><b class="fx-crease"></b>' : ''}<b class="fx-off"></b></div>`;
  };
  const cw = Math.min(HW - 22, cover.w), ch = Math.min(H - 16, cover.h);
  const coverImg = coverStill ? `background-image:url(${coverStill});background-size:100% 100%;` : '';
  const coverFace = `<div class="fx-cover" style="left:${(HW - cw) / 2}px;top:${(H - ch) / 2}px;width:${cw}px;height:${ch}px;border-radius:${cover.radius}px">
      <b class="fx-cover-still" style="${coverImg}"></b><span class="fx-island"></span><b class="fx-cover-sheen"></b></div>`;
  const html = `
    <div class="fx-body" style="width:${W}px;height:${H}px">
      <div class="fx-half r" style="left:${HW}px;width:${HW}px;height:${H}px">
        <div class="fx-face front" style="width:${HW}px;height:${H}px;border-radius:0 ${R}px ${R}px 0;transform:translateZ(${T / 2}px)">${glass('r')}</div>
        <div class="fx-face back" style="width:${HW}px;height:${H}px;border-radius:${R}px 0 0 ${R}px;transform:rotateY(180deg) translateZ(${T / 2}px)"><span class="fx-camera"></span></div>
        ${edges('r')}
      </div>
      <div class="fx-hinge" style="left:${HW - T * 0.6}px;top:${R * 0.5}px;width:${T * 1.2}px;height:${H - R}px;transform-origin:50% 50% ${-0}px"></div>
      <div class="fx-half l" style="left:0;width:${HW}px;height:${H}px;transform-origin:${HW}px 50% ${pivotZ}px">
        <div class="fx-face front turning" style="width:${HW}px;height:${H}px;border-radius:${R}px 0 0 ${R}px;transform:translateZ(${T / 2}px)">${glass('l')}<b class="fx-shade"></b></div>
        <div class="fx-face back turning" style="width:${HW}px;height:${H}px;border-radius:0 ${R}px ${R}px 0;transform:rotateY(180deg) translateZ(${T / 2}px)">${coverFace}<b class="fx-shade"></b></div>
        ${edges('l')}
      </div>
    </div>`;
  const root = h('div', { class: 'fold-fx', 'aria-hidden': 'true' });
  const stage = h('div', { class: 'fx-stage' });
  stage.innerHTML = `<div class="fx-cam"><div class="fx-shadow"></div>${html}</div>`;
  root.append(stage);
  document.body.append(root);
  const q = (sel) => stage.querySelector(sel);
  const all = (sel) => [...stage.querySelectorAll(sel)];
  const el = {
    stage, cam: q('.fx-cam'), body: q('.fx-body'), left: q('.fx-half.l'), hinge: q('.fx-hinge'), shadow: q('.fx-shadow'),
    offs: all('.fx-off'), shadeFront: q('.fx-half.l .front .fx-shade'), shadeBack: q('.fx-half.l .back .fx-shade'),
    cast: q('.fx-cast'), crease: q('.fx-crease'), mattes: all('.fx-matte'), coverStill: q('.fx-cover-still'), sheen: q('.fx-cover-sheen'),
  };
  Object.assign(stage.style, { width: `${gi.devW}px`, height: `${gi.devH}px` });
  Object.assign(el.cam.style, { width: `${W}px`, height: `${H}px`, perspective: `${FOLD.persp}px` });
  el.body.style.willChange = 'transform';
  el.left.style.willChange = 'transform';
  const rig = { root, el, W, H, HW, T, port, devW: gi.devW, devH: gi.devH, cw };
  rig.turn = (deg) => { el.cam.style.transform = `translate(${(gi.devW - W) / 2}px, ${(gi.devH - H) / 2}px) rotate(${deg}deg)`; };
  rig.turn(port ? 90 : 0);
  return rig;
}


// One frame: pose the 3D phone. Body moves in device units; the stage maps device units to the screen.
function poseRig(rig, p, innerLit = 1) {
  const { el, HW } = rig;
  const turnDeg = 180 - p.hinge;
  el.left.style.transform = `rotateY(${turnDeg}deg)`;
  const shift = -(HW / 2) * p.shut; // the shut phone lies over the right half; slide it back to the middle
  const z = FOLD.lift * p.lift - 3 * p.dip;
  el.body.style.transform = `translate3d(${shift}px, 0, ${z}px) rotateX(${8 * p.lift}deg) rotateY(${p.yaw * p.lift}deg)`;
  rig.turn(p.turn);
  el.hinge.style.transform = `rotateY(${turnDeg / 2}deg)`;
  el.hinge.style.opacity = String(clamp01((turnDeg - 15) / 60));
  el.shadeFront.style.opacity = String(foldLight.leftShade(p.hinge));
  el.shadeBack.style.opacity = String(0.35 * clamp01(Math.cos(rad(turnDeg))) + 0.05);
  el.cast.style.opacity = String(foldLight.castOnRight(p.hinge));
  el.crease.style.opacity = String(foldLight.crease(p.hinge) * 20); // the class holds the 5% peak
  const off = Math.max(foldLight.innerOff(p.hinge), 1 - innerLit);
  for (const o of el.offs) o.style.opacity = String(off);
  for (const m of el.mattes) m.style.transform = `translateX(${lerp(-30, 30, turnDeg / 180)}%)`;
  el.coverStill.style.opacity = String(p.coverStill);
  // One crisp band of light crosses the glossy cover while it turns toward you.
  el.sheen.style.transform = `translateX(${lerp(-140, rig.cw + 20, clamp01((90 - p.hinge) / 90))}px)`;
  el.sheen.style.opacity = p.hinge < 90 && p.hinge > 2 ? '1' : '0';
  // Contact shadow: spreads and fades as the phone lifts, tightens to the shut footprint as it settles.
  const foot = lerp(1, 0.5, clamp01(turnDeg / 180));
  el.shadow.style.transform = `translateX(${(HW * (1 - foot)) + shift}px) scale(${foot * (1 + 0.08 * p.lift)}, ${1 + 0.4 * p.lift})`;
  el.shadow.style.opacity = String(lerp(0.6, 0.35, p.lift));
}

function placeStage(rig, x, y, s) { rig.el.stage.style.transform = `translate(${x}px, ${y}px) scale(${s})`; }

// Make the live (hidden, already resized) device ride the 3D phone while it wakes, so the swap lines up.
function rideLive(u, rig, p, s, opening) {
  const slotEl = u.slots[0].el;
  const off = opening ? -(rig.HW / 2) * p.shut : (rig.HW / 2) * (1 - p.shut);
  const z = FOLD.lift * p.lift - 3 * p.dip;
  const dev = u.slots[0].device;
  slotEl.style.transformOrigin = `${(dev.offsetWidth * s) / 2}px ${(dev.offsetHeight * s) / 2}px`;
  slotEl.style.transform = `perspective(${FOLD.persp * s}px) translate3d(${off * s}px, 0, ${z * s}px) rotateX(${8 * p.lift}deg) rotateY(${p.yaw * p.lift}deg)`;
}

async function animateFold(u, dir) {
  // A click mid-fold sends the number back the way it came.
  if (foldRun) {
    if (foldRun.u === u && foldRun.t < foldRun.tl.lockAt) foldRun.rev = !foldRun.rev;
    return;
  }
  const view = u.view;
  const from = view.hinge ?? 180;
  const to = dir === 'close' ? 0 : 180;
  if (matchMedia('(prefers-reduced-motion: reduce)').matches) {
    // No 3D at all: the two postures cross-fade over 160 ms.
    const d = u.slots[0].device;
    d.animate([{ opacity: 1 }, { opacity: 0 }], { duration: 80, fill: 'forwards' });
    await wait(80);
    view.hinge = to; save(); render({ animate: false });
    u.slots[0].device.animate([{ opacity: 0 }, { opacity: 1 }], { duration: 80 });
    return;
  }
  const run = foldRun = { u, t: 0, rev: false, tl: null };
  const s = u.slots[0].scale || lastFit || 1;
  const hide = (on) => u.el.classList.toggle('fold-live-hidden', on);
  let rig = null;
  try {
    const port = geometry(view, 'inner').s.o === 'p';
    const startRect = u.slots[0].device.getBoundingClientRect();
    const key = `${currentUrl()}|${view.oi || 'l'}`;
    let coverStill = null;
    if (dir === 'close') {
      let pic = await captureCanvas(u.slots[0]);
      if (pic) { if (port) pic = rotateCanvas(pic, -1); innerShot = { url: pic.toDataURL('image/png'), key }; }
    } else {
      const pic = await captureCanvas(u.slots[0]);
      if (pic) coverStill = pic.toDataURL('image/png');
    }
    const innerStill = innerShot && innerShot.key === key ? innerShot.url : null;
    rig = buildRig(view, innerStill, coverStill);
    run.tl = dir === 'close' ? closeTimeline(port) : openTimeline(port);
    // Put the phone exactly where the live device is: the open box, or the shut phone centered on the cover.
    const c0 = { x: startRect.left + startRect.width / 2, y: startRect.top + startRect.height / 2 };
    const place = (sc, c) => placeStage(rig, c.x - (rig.devW / 2) * sc, c.y - (rig.devH / 2) * sc, sc);
    place(s, c0);
    const lit = dir === 'close' ? 1 : 0;
    poseRig(rig, run.tl.pose(0), lit);
    await frames(1);
    hide(true);
    // Prep: the live frame takes its new size and fit while nobody can see it. The phone glides to that same
    // place and zoom as it moves, so it never spills off the stage and lands exactly on the live frame.
    view.hinge = to; save();
    render({ animate: false });
    hide(true);
    syncHingeUi(u, from);
    const liveDev = () => u.slots[0].device;
    const r1 = liveDev().getBoundingClientRect();
    const s1 = u.slots[0].scale || s;
    const c1 = { x: r1.left + r1.width / 2, y: r1.top + r1.height / 2 };
    // Closing: the fit changes while the phone settles. Opening: early, so the growing phone stays in view.
    const fitAt = (t) => door(dir === 'close' ? seg(t, 560, 760) : seg(t, 0, 560));
    await new Promise((done) => {
      let last = performance.now();
      const step = (now) => {
        const dt = Math.min(48, now - last); last = now;
        run.t = Math.max(0, Math.min(run.tl.total, run.t + (run.rev ? -dt : dt)));
        const p = run.tl.pose(run.t);
        const k = fitAt(run.t), sc = lerp(s, s1, k);
        place(sc, { x: lerp(c0.x, c1.x, k), y: lerp(c0.y, c1.y, k) });
        const innerLit = dir === 'close' ? 1 : (innerStill ? p.wake : 0);
        poseRig(rig, p, innerLit);
        syncHingeUi(u, p.hinge);
        // Wake: the live screen fades up riding the phone while the 3D phone fades away.
        const w = run.rev ? 0 : p.wake;
        // Re-assert every frame: a layout pass (a resize, a late fit) may rewrite the unit's classes.
        if (w <= 0) hide(true);
        if (w > 0) {
          u.el.classList.remove('fold-live-hidden');
          rideLive(u, rig, p, sc, dir === 'open');
          liveDev().style.opacity = String(w);
          rig.root.style.opacity = String(1 - clamp01((w - 0.4) / 0.6));
        }
        if (!run.rev && run.t >= run.tl.total) return done();
        if (run.rev && run.t <= 0) return done();
        requestAnimationFrame(step);
      };
      requestAnimationFrame(step);
    });
    if (run.rev) {
      // Sent back before it finished: the live device returns to where it started.
      view.hinge = from; save();
      render({ animate: false });
    }
  } finally {
    rig?.root.remove();
    hide(false);
    const sl = u.slots[0];
    if (sl) { sl.el.style.transform = ''; sl.el.style.transformOrigin = ''; sl.device.style.opacity = ''; }
    foldRun = null;
    render({ animate: false });
  }
}

function syncHingeUi(u, angle) {
  const ctl = u.el.querySelector('.fold-ctl');
  if (!ctl) return;
  poseGlyph(ctl.querySelector('.hinge'), angle);
  ctl.querySelector('.deg').textContent = `${Math.round(angle)}°`;
  ctl.querySelector('input').value = String(Math.round(angle));
  ctl.querySelector('input').style.setProperty('--fill', `${(angle / 180) * 100}%`);
}

const wait = (ms) => new Promise((r) => setTimeout(r, ms));

// ---------- Talking to the extension's background (screenshots) ----------

const extCalls = new Map();
let extSeq = 0;
window.addEventListener('message', (e) => {
  const d = e.data;
  if (e.source !== window || !d || d.madoExt !== 1 || d.dir !== 'from-ext') return;
  extCalls.get(d.id)?.(d.resp);
  extCalls.delete(d.id);
});
function callExt(type, payload = {}, timeout = 600) {
  if (!EXT || EXT < '0.3.0') return Promise.resolve(null);
  return new Promise((resolve) => {
    const id = ++extSeq;
    extCalls.set(id, resolve);
    window.postMessage({ madoExt: 1, dir: 'to-ext', id, type, ...payload }, location.origin);
    setTimeout(() => { if (extCalls.has(id)) { extCalls.delete(id); resolve(null); } }, timeout);
  });
}

// A snapshot of one screen, cropped from a capture of Mado's own window.
async function captureScreen(slot) {
  const resp = await callExt('capture', {}, 500);
  if (!resp || !resp.dataUrl) return null;
  const r = slot.screen.getBoundingClientRect();
  const img = new Image();
  img.src = resp.dataUrl;
  try { await img.decode(); } catch { return null; }
  const k = img.naturalWidth / innerWidth;
  const c = document.createElement('canvas');
  c.width = Math.max(1, Math.round(r.width * k));
  c.height = Math.max(1, Math.round(r.height * k));
  c.getContext('2d').drawImage(img, r.left * k, r.top * k, r.width * k, r.height * k, 0, 0, c.width, c.height);
  return c.toDataURL('image/jpeg', 0.85);
}

// ---------- Screenshots ----------
// One press shoots every screen in view. Mado captures its own window twice through the extension:
// once with the screens clean (no notch, home bar or safe-area shading, square corners, like a shot
// taken on the device) and once with the devices as drawn. Each screen is cropped from those, so the
// three styles in the tray switch instantly without shooting again.

const shots = { batches: [], style: localStorage.getItem('mado.shotStyle') || 'screen' };
let shooting = false;
const MAX_BATCHES = 12;

const frames = (n = 2) => new Promise((r) => { const step = () => (--n <= 0 ? r() : requestAnimationFrame(step)); requestAnimationFrame(step); });

async function grabWindow() {
  const resp = await callExt('capture', {}, 2000);
  if (!resp || !resp.dataUrl) return null;
  const img = new Image();
  img.src = resp.dataUrl;
  try { await img.decode(); } catch { return null; }
  return img;
}

// Crop a rect (CSS px) out of a window capture. With a radius, the corners outside it stay transparent.
function cropTo(img, rect, radius = 0) {
  const k = img.naturalWidth / innerWidth;
  const c = document.createElement('canvas');
  c.width = Math.max(1, Math.round(rect.width * k));
  c.height = Math.max(1, Math.round(rect.height * k));
  const g = c.getContext('2d');
  if (radius) { g.beginPath(); g.roundRect(0, 0, c.width, c.height, radius * k); g.clip(); }
  g.drawImage(img, rect.left * k, rect.top * k, rect.width * k, rect.height * k, 0, 0, c.width, c.height);
  return c;
}

const toBlob = (canvas) => new Promise((r) => canvas.toBlob(r, 'image/png'));

function shotLabel(view, which) {
  const dev = DEVICES[view.d];
  const s = screenOf(view, which);
  const parts = [dev.name];
  if (dev.kind === 'fold') parts.push(which === 'cover' ? 'folded' : 'open');
  if (!dev.resizable && s.o === 'l') parts.push('landscape');
  return { title: parts.join(', '), slug: [view.d, dev.kind === 'fold' ? which : null, !dev.resizable ? (s.o === 'l' ? 'landscape' : 'portrait') : `${s.w}x${s.h}`].filter(Boolean).join('-'), native: s.w * (s.dpr || 2) };
}

function stamp(d) {
  const p = (n) => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}-${p(d.getHours())}${p(d.getMinutes())}${p(d.getSeconds())}`;
}

function inWindow(r, top) {
  return r.width > 0 && r.left >= -1 && r.right <= innerWidth + 1 && r.top >= top - 1 && r.bottom <= innerHeight + 1;
}

async function shoot() {
  if (shooting) return;
  if (!EXT || EXT < '0.3.0') {
    toast(EXT ? `Screenshots need Mado extension 0.3.0 or newer. You have ${EXT}.` : 'Screenshots need the Mado extension');
    showExtensionSheet();
    return;
  }
  const list = allSlots().filter(({ s }) => s.screen.isConnected);
  if (!list.length) { toast('No screens to shoot'); return; }
  shooting = true;
  closeMenu();
  const stageTop = $('#stage').getBoundingClientRect().top;
  const body = document.body;
  let clean = null, framed = null, rects = [];
  try {
    body.classList.add('shooting', 'shoot-clean', 'no-anim');
    await frames(2);
    rects = list.map(({ u, s }) => ({ u, s, screen: s.screen.getBoundingClientRect(), device: s.device.getBoundingClientRect() }))
      .filter((r) => inWindow(r.device, stageTop));
    if (!rects.length) { toast('Every screen is out of view. Press F to fit them, then shoot again.'); return; }
    clean = await grabWindow();
    body.classList.remove('shoot-clean');
    await wait(560); // Chrome allows about two captures a second
    await frames(2);
    framed = await grabWindow();
  } finally {
    body.classList.remove('shooting', 'shoot-clean', 'no-anim');
    shooting = false;
  }
  if (!clean || !framed) { toast('The screenshot did not work. Reload the Mado extension (Show menu), then try again.'); return; }

  const at = new Date();
  const app = currentApp();
  const items = [];
  for (const r of rects) {
    const scale = r.device.width / (r.s.device.offsetWidth || r.device.width);
    const radius = (parseFloat(getComputedStyle(r.s.device).borderTopLeftRadius) || 0) * scale;
    const lab = shotLabel(r.u.view, r.s.which);
    const sc = screenOf(r.u.view, r.s.which);
    items.push({
      title: lab.title,
      points: { w: sc.w, h: sc.h },
      checks: (r.s.issues || []).map((i) => [RULE_NAMES[i.rule], i.msg].filter(Boolean).join(': ')),
      file: `${app.id}-${lab.slug}-${stamp(at)}`,
      small: cropTo(clean, r.screen).width < lab.native * 0.5,
      screen: cropTo(clean, r.screen),
      frame: cropTo(framed, r.device, radius),
    });
  }
  // Together: every device on the stage backdrop, with a margin.
  const pad = 32;
  const box = rects.reduce((b, r) => ({ left: Math.min(b.left, r.device.left), top: Math.min(b.top, r.device.top), right: Math.max(b.right, r.device.right), bottom: Math.max(b.bottom, r.device.bottom) }), { left: Infinity, top: Infinity, right: -Infinity, bottom: -Infinity });
  const setRect = { left: Math.max(0, box.left - pad), top: Math.max(stageTop, box.top - pad), right: Math.min(innerWidth, box.right + pad), bottom: Math.min(innerHeight, box.bottom + pad) };
  setRect.width = setRect.right - setRect.left;
  setRect.height = setRect.bottom - setRect.top;
  const set_ = { title: rects.length > 1 ? `${rects.length} screens together` : items[0].title, file: `${app.id}-together-${stamp(at)}`, canvas: cropTo(framed, setRect) };

  for (const it of items) for (const k of ['screen', 'frame']) it[k] = await asShot(it[k]);
  set_.canvas = await asShot(set_.canvas);
  const missed = list.length - rects.length;
  // A work app marked private keeps its screenshots on this computer: no review, whatever happens to the app later.
  shots.batches.unshift({ id: uid(), at, app: app.name, url: currentUrl(), source: currentSource(), items, set: set_, missed, note: '', review: null, private: !state.adhoc && !!app.private });
  for (const b of shots.batches.splice(MAX_BATCHES)) releaseBatch(b);

  for (const r of rects) shutter(r.device);
  renderShots();
  $('#shots').hidden = false;
  if (missed) toast(`${missed} screen${missed > 1 ? 's were' : ' was'} out of view and not shot`);
}

async function asShot(canvas) {
  const blob = await toBlob(canvas);
  return { blob, url: URL.createObjectURL(blob), w: canvas.width, h: canvas.height };
}
function releaseBatch(b) {
  for (const it of b.items) { URL.revokeObjectURL(it.screen.url); URL.revokeObjectURL(it.frame.url); }
  URL.revokeObjectURL(b.set.canvas.url);
}

function shutter(r) {
  const f = h('div', { class: 'shutter' });
  Object.assign(f.style, { left: `${r.left}px`, top: `${r.top}px`, width: `${r.width}px`, height: `${r.height}px` });
  document.body.append(f);
  f.animate([{ opacity: 0.85 }, { opacity: 0 }], { duration: 420, easing: 'ease-out' }).finished.then(() => f.remove(), () => f.remove());
}

// The cards one style shows for a batch: one per screen, or a single image for Together.
function shotCards(b, style = shots.style) {
  if (style === 'set') return [{ title: b.set.title, file: b.set.file, img: b.set.canvas }];
  return b.items.map((it) => ({ title: it.title, file: `${it.file}${style === 'frame' ? '-framed' : ''}`, img: it[style], small: it.small }));
}

function renderShots() {
  document.querySelectorAll('#shots-style button').forEach((btn) => btn.setAttribute('aria-checked', String(btn.dataset.style === shots.style)));
  requestAnimationFrame(() => slideSegs($('#shots')));
  const latest = shots.batches[0];
  const small = shots.style === 'screen' && latest?.items.some((i) => i.small);
  $('#shots-hint').textContent = small ? 'Smaller than a real device screenshot. Zoom in before you shoot for sharper images.' : '';
  $('#shots-save-all').disabled = !latest;
  $('#shots').classList.toggle('tall', shots.batches.some((b) => b.review));
  const bodyEl = $('#shots-body');
  bodyEl.innerHTML = '';
  for (const b of shots.batches) {
    const findings = b.review?.state === 'done' ? b.review.data.findings : [];
    const row = h('div', { class: 'shot-row' });
    shotCards(b).forEach((c, idx) => {
      const marks = shots.style === 'screen'
        ? findings.map((f, n) => ({ f, n })).filter(({ f }) => f.screen === idx + 1 && f.box).map(({ f, n }) =>
          h('span', { class: `mark sev-${f.severity}`, 'data-n': n, style: `left:${f.box[0] * 100}%;top:${f.box[1] * 100}%;width:${f.box[2] * 100}%;height:${f.box[3] * 100}%`, title: f.title }, h('b', {}, String(n + 1))))
        : [];
      const open = h('button', { class: 'shot-img', title: 'Open full size', onclick: () => window.open(c.img.url, '_blank') },
        h('span', { class: 'shot-pic' }, h('img', { src: c.img.url, alt: c.title }), marks));
      row.append(h('figure', { class: 'shot' }, open,
        h('figcaption', {}, h('span', { class: 'name' }, c.title), h('span', { class: 'sub' }, `${c.img.w} × ${c.img.h}`)),
        h('div', { class: 'shot-acts' },
          h('button', { class: 'btn', onclick: () => copyShot(c) }, 'Copy'),
          h('button', { class: 'btn', onclick: () => saveShot(c) }, 'Save'))));
    });
    const time = b.at.toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' });
    const busy = b.review?.state === 'busy';
    const head = b.private ? h('div', { class: 'batch-head' },
      h('p', { class: 'shot-when' }, [b.app, SOURCE_LABELS[b.source]].filter(Boolean).join(' ') + `, ${time}`),
      h('p', { class: 'private-note' }, h('span', { class: 'lock', 'aria-hidden': 'true' }), 'Work app, kept private. These screenshots stay on this computer, so Review with Claude is off.'))
    : h('div', { class: 'batch-head' },
      h('p', { class: 'shot-when' }, [b.app, SOURCE_LABELS[b.source]].filter(Boolean).join(' ') + `, ${time}`),
      h('input', { class: 'review-note', type: 'text', value: b.note || '', placeholder: 'Anything for Claude to focus on? (optional)', 'aria-label': 'What Claude should focus on', disabled: busy, oninput: (e) => { b.note = e.target.value; }, onkeydown: (e) => { if (e.key === 'Enter') reviewBatch(b); e.stopPropagation(); } }),
      h('button', { class: 'btn primary review-btn', disabled: busy, onclick: () => reviewBatch(b), title: `Claude reviews ${b.items.length > 1 ? `these ${b.items.length} screens` : 'this screen'} and marks what to fix` },
        busy ? 'Reviewing…' : b.review?.state === 'done' ? 'Review again' : 'Review with Claude'));
    bodyEl.append(h('section', { class: 'shot-batch', 'data-batch': b.id }, head, row, reviewPanel(b)));
  }
  bodyEl.querySelectorAll('.finding').forEach((li) => {
    const hot = (on) => li.closest('.shot-batch').querySelectorAll(`.mark[data-n="${li.dataset.n}"]`).forEach((m) => m.classList.toggle('hot', on));
    li.addEventListener('mouseenter', () => hot(true));
    li.addEventListener('mouseleave', () => hot(false));
  });
}

// ---------- Reviews: Claude looks at a batch of screenshots ----------
// Mado sends the clean screenshots (made smaller) plus its own layout checks to Blair's review service
// through the extension; the service holds the Anthropic key, checks the Cloudflare sign-in and keeps a daily cap.

const REVIEW_EXT = '0.4.0';
const REVIEW_URL = 'https://mado-review.brwilliams88.workers.dev';
const REVIEW_EDGE = 1092; // longest side sent to Claude, in pixels (about 750 to 1,000 tokens a screen)
const SEV_LABEL = { fix: 'Fix', consider: 'Consider', polish: 'Polish' };
let reviewTicker = 0;

async function jpegBase64(blob) {
  const bmp = await createImageBitmap(blob);
  const k = Math.min(1, REVIEW_EDGE / Math.max(bmp.width, bmp.height));
  const c = document.createElement('canvas');
  c.width = Math.max(1, Math.round(bmp.width * k));
  c.height = Math.max(1, Math.round(bmp.height * k));
  const g = c.getContext('2d');
  g.fillStyle = '#fff';
  g.fillRect(0, 0, c.width, c.height);
  g.drawImage(bmp, 0, 0, c.width, c.height);
  return c.toDataURL('image/jpeg', 0.9).split(',')[1];
}

async function reviewBatch(b) {
  if (b.review?.state === 'busy' || b.private) return; // private work apps never leave this computer
  if (!EXT || EXT < REVIEW_EXT) {
    b.review = { state: 'error', kind: 'ext', text: EXT ? `Reviews need Mado extension ${REVIEW_EXT}. You have ${EXT}.` : 'Reviews need the Mado extension.' };
    renderShots();
    return;
  }
  if (shots.style !== 'screen') { shots.style = 'screen'; localStorage.setItem('mado.shotStyle', 'screen'); }
  b.review = { state: 'busy', started: Date.now() };
  renderShots();
  startReviewTicker();
  const payload = {
    app: { name: b.app, url: b.url },
    note: (b.note || '').trim(),
    shots: await Promise.all(b.items.map(async (it) => ({ title: it.title, points: it.points, checks: it.checks, media: 'image/jpeg', data: await jpegBase64(it.screen.blob) }))),
  };
  const resp = await callExt('review', { body: payload }, 150000);
  if (!resp) b.review = { state: 'error', text: 'No answer from the review service after two and a half minutes. Try again.' };
  else if (resp.signin) b.review = { state: 'signin' };
  else if (resp.error) b.review = { state: 'error', text: `Mado could not reach the review service (${resp.error}).` };
  else if (resp.status === 200 && resp.data) b.review = { state: 'done', data: resp.data };
  else {
    const d = resp.data || {};
    const why = {
      'daily-limit': d.detail,
      'no-key': 'The review service has no Anthropic key. Add ANTHROPIC_API_KEY as a secret on the mado-review Worker in Cloudflare.',
      'bad-key': 'Anthropic turned down the API key on the review service. Check ANTHROPIC_API_KEY on the mado-review Worker.',
      'not-allowed': 'This Cloudflare sign-in is not on the review service\'s list of allowed emails.',
    }[d.error];
    b.review = { state: 'error', text: why || d.detail || `The review service answered ${resp.status}.` };
  }
  renderShots();
}

function startReviewTicker() {
  if (reviewTicker) return;
  reviewTicker = setInterval(() => {
    const busy = shots.batches.filter((b) => b.review?.state === 'busy');
    if (!busy.length) { clearInterval(reviewTicker); reviewTicker = 0; return; }
    for (const b of busy) {
      const el = document.querySelector(`[data-batch="${b.id}"] .review-secs`);
      if (el) el.textContent = `${Math.round((Date.now() - b.review.started) / 1000)} s`;
    }
  }, 500);
}

// The one-time sign-in: Cloudflare Access opens in a small window; when it closes, try the review again.
async function signInForReviews(b) {
  window.open(`${REVIEW_URL}/`, 'mado-review-signin', 'width=520,height=720');
  b.review = { state: 'signin', waiting: true };
  renderShots();
  for (let i = 0; i < 90; i++) {
    await wait(2000);
    if (b.review?.state !== 'signin') return;
    const ping = await callExt('review-ping', {}, 8000);
    if (ping && ping.status === 200) { reviewBatch(b); return; }
  }
  b.review = { state: 'signin' };
  renderShots();
}

function reviewPanel(b) {
  const r = b.review;
  if (!r) return null;
  const n = b.items.length;
  if (r.state === 'busy') {
    return h('div', { class: 'review review-busy', role: 'status' }, h('span', { class: 'spinner', 'aria-hidden': 'true' }),
      h('span', {}, `Claude is looking at ${n > 1 ? `${n} screens` : 'the screen'}. This usually takes 15 to 40 seconds.`), h('span', { class: 'review-secs' }, '0 s'));
  }
  if (r.state === 'signin') {
    return h('div', { class: 'review review-msg' },
      h('p', {}, r.waiting ? 'Finish signing in to Cloudflare in the window that opened. Mado tries again on its own once you are in.' : 'Sign in to your review service once (it stays signed in for a week).'),
      h('div', { class: 'review-acts' }, h('button', { class: 'btn primary', onclick: () => signInForReviews(b) }, r.waiting ? 'Open sign-in again' : 'Sign in'), h('button', { class: 'btn', onclick: () => reviewBatch(b) }, 'Try again')));
  }
  if (r.state === 'error') {
    return h('div', { class: 'review review-msg error' }, h('p', {}, r.text),
      h('div', { class: 'review-acts' },
        r.kind === 'ext' ? h('button', { class: 'btn primary', onclick: showExtensionSheet }, 'How to update') : h('button', { class: 'btn', onclick: () => reviewBatch(b) }, 'Try again')));
  }
  const d = r.data;
  const list = h('ol', { class: 'findings' }, d.findings.map((f, i) => h('li', { class: `finding sev-${f.severity}`, 'data-n': i },
    h('span', { class: 'num' }, String(i + 1)),
    h('div', {},
      h('p', { class: 'f-title' }, h('span', { class: `chip sev-${f.severity}` }, SEV_LABEL[f.severity] || f.severity), ` ${f.title}`,
        f.screen ? h('span', { class: 'f-where' }, b.items[f.screen - 1]?.title || `Screen ${f.screen}`) : null),
      f.detail ? h('p', { class: 'f-detail' }, f.detail) : null))));
  return h('div', { class: 'review review-done' },
    d.summary ? h('p', { class: 'review-summary' }, d.summary) : null,
    d.findings.length ? list : h('p', { class: 'review-empty' }, 'Nothing to fix. This one looks good on every screen.'),
    d.raw ? h('pre', { class: 'review-raw' }, d.raw) : null,
    h('div', { class: 'review-foot' },
      h('span', { class: 'review-meta' }, reviewMeta(d)),
      h('button', { class: 'btn', onclick: () => copyReview(b), title: 'Copy the findings as a task to paste into a coding session' }, 'Copy for Claude Code')));
}

const money = (usd) => (usd < 1 ? `${(usd * 100).toFixed(usd < 0.1 ? 1 : 0)}¢` : `$${usd.toFixed(2)}`);

function reviewMeta(d) {
  const parts = [`Sonnet 5.5, ${Math.round((d.ms || 0) / 1000)} s, ${money(d.cost_usd || 0)}`];
  if (d.today) parts.push(`Today ${d.today.reviews} of ${d.limit} reviews, ${money(d.today.cost_usd)}`);
  if (d.month) parts.push(`This month ${money(d.month.cost_usd)}`);
  return parts.join('. ');
}

async function copyReview(b) {
  const d = b.review.data;
  const screens = b.items.map((it, i) => `${i + 1} ${it.title} (${it.points.w}×${it.points.h})`).join(', ');
  const lines = [
    `Mado review of ${b.app}${b.url ? ` at ${b.url}` : ''}. Screens: ${screens}.`,
    d.summary ? `Summary: ${d.summary}` : '',
    '',
    ...d.findings.map((f, i) => `${i + 1}. [${SEV_LABEL[f.severity] || f.severity}] ${f.title}${f.screen ? ` (${b.items[f.screen - 1]?.title || `screen ${f.screen}`})` : ''}: ${f.detail}`),
  ].filter((l, i) => l || i === 2);
  try { await navigator.clipboard.writeText(lines.join('\n')); toast('Findings copied'); } catch { toast('Copy did not work'); }
}

async function copyShot(c) {
  try {
    await navigator.clipboard.write([new ClipboardItem({ 'image/png': c.img.blob })]);
    toast('Screenshot copied');
  } catch {
    toast('Copy did not work. Use Save instead.');
  }
}
function saveShot(c) {
  const a = h('a', { href: c.img.url, download: `${c.file}.png` });
  document.body.append(a);
  a.click();
  a.remove();
}
async function saveAllShots() {
  const b = shots.batches[0];
  if (!b) return;
  const cards = shotCards(b);
  for (const c of cards) { saveShot(c); await wait(250); }
  toast(cards.length > 1 ? `Saved ${cards.length} screenshots to Downloads` : 'Saved to Downloads');
}
function closeShots() { $('#shots').hidden = true; }

function renderStatus(u) {
  const sl = u.slots;
  if (!sl.length) return;
  const loading = sl.some((s) => s.loading);
  const ms = sl.map((s) => s.loadMs).filter((x) => x != null);
  const routed = sl.find((s) => s.bridged && s.url);
  if (isDown()) { u.status.innerHTML = '<span class="closed-chip">Closed</span>'; return; }
  let text = '';
  if (loading) text = 'Loading';
  else if (routed) text = shortPath(routed.url);
  if (!loading && ms.length) text += `${text ? '   ' : ''}${Math.max(...ms)} ms`;
  const app = currentApp();
  if (!loading && EXT && !sl.some((s) => s.bridged) && sl.every((s) => s.loadMs != null && performance.now() - s.t0 > 4000)) {
    u.status.innerHTML = `${esc(text)}   <span class="warn">Mado's agent didn't start in this screen.</span>`;
    return;
  }
  const pg = geometry(u.view, u.slots[0].which).page;
  if (pg && pg.bottomKind === 'dead' && !loading) {
    u.status.innerHTML = `${esc(text)}   <span class="dead-note" title="On a real iPhone, a Home Screen app with a black-translucent status bar ends ${pg.bottom} points short of the bottom. The strip below the page shows the theme color. Known fix, untested: html { min-height: calc(100% + env(safe-area-inset-top)); }">Bottom ${pg.bottom} pt is outside the page</span>`;
    return;
  }
  u.status.textContent = text;
}

function shortPath(url) {
  const base = currentApp().sources[currentSource()] || '';
  const p = pathFrom(url, base);
  return p === url ? url.replace(/^https?:\/\//, '') : (p || '/');
}

// ---------- Actions ----------

function rotateView(view) {
  const dev = DEVICES[view.d];
  if (dev.resizable) return;
  if (dev.kind === 'fold') {
    const f = view.fold || 'both';
    if (f === 'cover') view.o = view.o === 'l' ? 'p' : 'l';
    else if (f === 'inner') view.oi = (view.oi || 'l') === 'l' ? 'p' : 'l';
    else { view.o = view.o === 'l' ? 'p' : 'l'; view.oi = (view.oi || 'l') === 'l' ? 'p' : 'l'; }
  } else {
    view.o = view.o === 'l' ? 'p' : 'l';
  }
  save();
  render();
}

function rotateAll() {
  if (state.mode === 'one') return rotateView(state.views[state.solo]);
  state.views.forEach((v) => {
    const dev = DEVICES[v.d];
    if (dev.resizable) return;
    if (dev.kind === 'fold') { v.o = v.o === 'l' ? 'p' : 'l'; v.oi = (v.oi || 'l') === 'l' ? 'p' : 'l'; }
    else v.o = v.o === 'l' ? 'p' : 'l';
  });
  save();
  render();
}

function removeView(view) {
  const i = state.views.indexOf(view);
  if (i < 0 || state.views.length < 2) return;
  state.views.splice(i, 1);
  state.solo = Math.min(state.solo, state.views.length - 1);
  save();
  render();
}

function newView(d) {
  const dev = DEVICES[d];
  const v = { id: uid(), d };
  if (dev.resizable) { v.w = dev.w; v.h = dev.h; }
  else if (dev.kind === 'fold') { v.fold = 'both'; v.o = 'p'; v.oi = 'l'; }
  else v.o = 'p';
  return v;
}

// Shelf click. One: show that device (adding it if needed). Many: toggle it; ⌥-click adds a copy.
function pickDevice(d, { alt = false } = {}) {
  const idx = state.views.findIndex((v) => v.d === d);
  if (state.mode === 'one') {
    if (idx >= 0) state.solo = idx;
    else { state.views.push(newView(d)); state.solo = state.views.length - 1; }
  } else if (alt || idx < 0) {
    state.views.push(newView(d));
  } else if (state.views.length > 1) {
    state.views = state.views.filter((v) => v.d !== d);
    state.solo = Math.min(state.solo, state.views.length - 1);
  }
  save();
  render();
}

function setMode(mode) {
  if (mode === state.mode) return;
  set({ mode });
  render();
}

function applySetViews(views) { applySet({ label: 'Three ways to open', views }); }

function applySet(set_) {
  state.views = set_.views.map((v) => ({ ...newView(v.d), ...v, id: uid() }));
  state.mode = 'many';
  state.solo = 0;
  save();
  render();
  toast(`${set_.label}: ${state.views.length} screens`);
}

export function reloadAll() {
  seed = newSeed();
  for (const [, u] of units) for (const slot of u.slots) loadSlot(slot, slot.bridged && slot.url ? slot.url : slot.src, u);
  for (const [, u] of units) { paintRole(u); renderCaption(u); }
}

function popOut(view) {
  const s = screenOf(view, screensOf(view)[0]);
  window.open(currentUrl(), `mado-${view.d}-${s.w}x${s.h}`, `popup=yes,width=${s.w},height=${s.h}`);
}

function navigateTo(input) {
  const raw = input.trim();
  const app = currentApp();
  if (!raw) { state.adhoc = ''; state.path[app.id] = ''; save(); render(); return; }
  if (raw.startsWith('/') || raw.startsWith('#') || raw.startsWith('?')) {
    state.adhoc = '';
    state.path[app.id] = raw === '/' ? '' : raw;
    save(); render(); return;
  }
  let url = raw;
  if (!/^https?:\/\//i.test(url)) url = (/^(localhost|127\.|\[::1\]|[\w-]+\.local)/i.test(url) ? 'http://' : 'https://') + url;
  // A URL inside one of the app's sources keeps the app and switches source; inside another app, switch app.
  for (const a of [app, ...state.apps.filter((x) => x !== app)]) {
    for (const [k, base] of Object.entries(a.sources)) {
      if (base && url.startsWith(base.replace(/\/$/, ''))) {
        state.appId = a.id; state.source[a.id] = k; state.adhoc = '';
        state.path[a.id] = pathFrom(url, base);
        save(); render(); return;
      }
    }
  }
  state.adhoc = url;
  save();
  render();
}

function switchApp(id) {
  if (id === state.appId && !state.adhoc) return;
  state.appId = id;
  state.adhoc = '';
  save();
  render();
  const app = currentApp();
  paintNeedsExtension();
  showNote(googleNeedsExtension() ? '' : app.note && (currentSource() === 'live' || !app.sources.live) ? app.note : '');
}

function chooseSource(k) {
  const app = currentApp();
  if (!app.sources[k]) { openAppsEditor(app.id, k); return; }
  state.source[app.id] = k;
  state.adhoc = '';
  save();
  render();
}

// ---------- Chrome: title bar, shelf, readout ----------

// The app's own icon, reported by the extension from the page. An app with no icon of its own gets it
// automatically; Settings can use it any time ("Use the app's icon").
const seenIcons = (window.__madoSeenIcons = {});
function takeIcon(url) {
  if (!url || state.adhoc) return;
  const app = currentApp();
  let host = '';
  try { host = new URL(url).hostname; } catch { return; }
  if (/accounts\.google\.com|okta\.com|gstatic\.com\/images\/branding/.test(host + url)) return; // a sign-in page's logo
  seenIcons[app.id] = url;
  if (!app.icon) { app.icon = url; save(); renderChrome(); window.dispatchEvent(new Event('mado:icon')); }
}

function appIcon(app, size = 22) {
  const el = h('span', { class: 'app-icon', style: `width:${size}px;height:${size}px;background:${app.color || '#334'}` });
  if (app.icon) el.append(h('img', { src: app.icon, alt: '' }));
  else { el.textContent = (app.name || '?').slice(0, 1); el.style.color = '#fff'; }
  return el;
}

function renderChrome() {
  const app = currentApp();
  const src = currentSource();
  const icon = state.adhoc ? appIcon({ name: 'URL', color: '#353330', icon: 'icons/mark.svg' }) : appIcon(app);
  $('#app-icon').replaceWith(Object.assign(icon, { id: 'app-icon' }));
  $('#app-name').textContent = state.adhoc ? 'Any URL' : app.name;

  const srcs = $('#sources');
  srcs.innerHTML = '';
  for (const k of ['live', 'preview', 'local']) {
    const has = !!app.sources[k];
    srcs.append(h('button', {
      role: 'radio', 'aria-checked': String(src === k), style: `--c:${SRC_COLOR[k]}`, class: has ? '' : 'missing',
      title: has ? app.sources[k] : `No ${SOURCE_LABELS[k]} address yet. Click to add one.`,
      onclick: () => chooseSource(k),
    }, SOURCE_LABELS[k]));
  }
  $('#src-dot').style.setProperty('--c', SRC_COLOR[src]);
  $('#src-dot').classList.toggle('url', !!state.adhoc);
  const urlEl = $('#url');
  if (document.activeElement !== urlEl) urlEl.value = currentUrl();

  // Shelf
  document.querySelectorAll('.mode button').forEach((b) => b.setAttribute('aria-checked', String(b.dataset.mode === state.mode)));
  const devs = $('#devices');
  devs.innerHTML = '';
  const soloD = state.views[state.solo]?.d;
  SHELF.forEach((d, i) => {
    const dev = DEVICES[d];
    const count = state.views.filter((v) => v.d === d).length;
    const lit = count > 0;
    const showing = state.mode === 'one' ? soloD === d : lit;
    const b = h('button', {
      class: `dev-btn${showing ? ' lit' : ''}${state.mode === 'one' && soloD === d ? ' showing' : ''}`,
      title: `${dev.name}${dev.owner ? `, ${dev.owner}'s` : ''} (${i + 1})`,
      'aria-pressed': String(showing),
      onclick: (e) => pickDevice(d, { alt: e.altKey }),
    }, h('kbd', {}, String(i + 1)), h('span', { class: 'sil', html: silhouette(dev) }), h('span', { class: 'lbl' }, dev.short));
    if (state.mode === 'many' && count > 1) b.append(h('span', { class: 'count' }, String(count)));
    devs.append(b);
  });
  const extra = state.views.filter((v) => !SHELF.includes(v.d));
  const soloExtra = state.mode === 'one' && !SHELF.includes(soloD);
  devs.append(h('button', {
    class: `dev-btn${extra.length && (state.mode === 'many' || soloExtra) ? ' lit' : ''}${soloExtra ? ' showing' : ''}`,
    title: 'More devices', 'aria-haspopup': 'menu', onclick: (e) => moreMenu(e.currentTarget),
  }, h('span', { class: 'sil', html: '<svg viewBox="0 0 24 24"><rect class="feat" x="4" y="13" width="2" height="2"/><rect class="feat" x="11" y="13" width="2" height="2"/><rect class="feat" x="18" y="13" width="2" height="2"/></svg>' }),
  h('span', { class: 'lbl' }, soloExtra ? DEVICES[soloD].short : 'More')));

  renderChecksTool();
  const mb = $('#mirror');
  mb.classList.toggle('on', !!EXT && state.mirror);
  mb.classList.toggle('needs-ext', !EXT);
  mb.setAttribute('aria-pressed', String(!!EXT && state.mirror));
  mb.title = !EXT ? 'Mirror needs the Mado extension' : state.mirror ? 'Mirror is on: one screen leads, the rest follow (T)' : 'Mirror my taps across screens (T)';
  $('#zoom-label').textContent = zoomLabel();
  document.body.classList.toggle('show-safe', state.safe);
  document.body.classList.toggle('show-status', state.statusBar);
  document.body.dataset.stage = state.stage;
  renderReadout();
  slideSegs();
  paintNeedsExtension();
}

// Grooves: one panel slides along the track to the chosen segment.
function slideSegs(root = document) {
  for (const g of root.querySelectorAll('.sources, .seg')) {
    const on = g.querySelector('[aria-checked="true"]');
    if (!on || !g.offsetWidth) { g.classList.remove('slid'); continue; }
    const first = !g.classList.contains('slid');
    g.classList.toggle('no-slide', first);
    g.style.setProperty('--tx', `${on.offsetLeft}px`);
    g.style.setProperty('--tw', `${on.offsetWidth}px`);
    g.classList.add('slid');
    if (first) requestAnimationFrame(() => g.classList.remove('no-slide'));
  }
}

function renderReadout() {
  const r = $('#readout');
  if (!currentUrl()) { r.innerHTML = ''; return; }
  if (state.mode === 'one') {
    const v = state.views[state.solo];
    if (!v) return;
    const dev = DEVICES[v.d];
    const whiches = screensOf(v);
    const sizes = whiches.map((w) => { const s = screenOf(v, w); return `${s.w} × ${s.h}`; }).join(' and ');
    const pct = Math.round((units.get('solo')?.slots[0]?.scale || lastFit) * 100);
    const dprs = [...new Set(whiches.map((w) => screenOf(v, w).dpr || dev.dpr))].map((x) => `@${x}x`).join(' and ');
    r.innerHTML = `<b>${esc(dev.name)}</b>&ensp;${sizes}&ensp;${dprs}&ensp;<span class="zoom">at ${pct}%</span>`;
  } else {
    r.innerHTML = `<b>${state.views.length} screen${state.views.length === 1 ? '' : 's'}</b>${mirrorOn() ? '&ensp;<span class="lit">Mirroring</span>' : ''}&ensp;<span class="zoom">${state.zoom === 'fit' ? `at ${Math.round(lastFit * 100)}%` : zoomLabel()}</span>`;
  }
}

function zoomLabel() {
  if (state.zoom === 'fit') return 'Fit';
  if (state.zoom === 'real') return 'Real';
  return `${Math.round(state.zoom * 100)}%`;
}

// Small device drawings for the shelf, in proportion to the real thing.
function silhouette(dev) {
  // Outlines on the 24 px grid, one stroke and one corner style, in proportion to the real thing.
  if (dev.kind === 'phone') return '<svg viewBox="0 0 24 24"><rect class="body" x="7.75" y="2.75" width="8.5" height="18.5" rx="2"/></svg>';
  if (dev.kind === 'tablet') return '<svg viewBox="0 0 24 24"><rect class="body" x="5.75" y="2.75" width="12.5" height="18.5" rx="1.5"/></svg>';
  if (dev.kind === 'fold') return '<svg viewBox="0 0 24 24"><rect class="body" x="2.75" y="4.75" width="18.5" height="14.5" rx="2"/><path class="body" d="M12 4.75v14.5"/></svg>';
  return '<svg viewBox="0 0 24 24"><rect class="body" x="4.25" y="4.75" width="15.5" height="11" rx="1"/><path class="body" d="M1.75 19.25h20.5"/></svg>';
}

// ---------- Menus ----------

let menuFor = null;
function openMenu(anchor, items, { align = 'start', above = false } = {}) {
  const m = $('#menu');
  if (menuFor === anchor && !m.hidden) { closeMenu(); return; }
  m.innerHTML = '';
  for (const it of items) {
    if (it === '-') { m.append(h('div', { class: 'sep' })); continue; }
    if (it.head) { m.append(h('div', { class: 'head' }, it.head)); continue; }
    const b = h('button', { class: `item${it.on ? ' on' : ''}`, role: 'menuitem', onclick: () => { closeMenu(); it.run(); } });
    if (it.icon) b.append(it.icon);
    const txt = h('span', {}, it.label);
    if (it.desc) txt.append(h('span', { class: 'desc' }, it.desc));
    b.append(txt);
    if (it.hint) b.append(h('span', { class: 'hint' }, it.hint));
    m.append(b);
  }
  m.hidden = false;
  menuFor = anchor;
  document.querySelectorAll('[aria-expanded="true"]').forEach((x) => x.setAttribute('aria-expanded', 'false'));
  if (anchor.hasAttribute?.('aria-haspopup')) anchor.setAttribute('aria-expanded', 'true');
  const r = anchor.getBoundingClientRect();
  const mw = m.offsetWidth, mh = m.offsetHeight;
  let left = align === 'end' ? r.right - mw : align === 'center' ? r.left + r.width / 2 - mw / 2 : r.left;
  left = Math.max(8, Math.min(innerWidth - mw - 8, left));
  // A menu hangs 4 px below the title bar's lit edge, or stands 4 px above the sill's.
  const rail = anchor.closest('.titlebar, .shelf');
  const top = rail?.classList.contains('shelf') ? rail.getBoundingClientRect().top - mh - 4
    : rail ? rail.getBoundingClientRect().bottom + 4
    : above ? r.top - mh - 8 : r.bottom + 6;
  m.classList.remove('closing');
  m.style.left = `${left}px`;
  m.style.top = `${Math.max(8, top)}px`;
  m.querySelector('.item')?.focus();
}
function closeMenu() {
  const m = $('#menu');
  menuFor = null;
  if (m.hidden) return;
  if (matchMedia('(prefers-reduced-motion: reduce)').matches) { m.hidden = true; return; }
  m.classList.add('closing');
  document.querySelectorAll('[aria-expanded="true"]').forEach((x) => x.setAttribute('aria-expanded', 'false'));
  setTimeout(() => { if (m.classList.contains('closing')) { m.hidden = true; m.classList.remove('closing'); } }, 100);
}

function appMenu(anchor) {
  const items = [{ head: 'Apps' }];
  state.apps.forEach((a, i) => {
    const has = ['live', 'preview', 'local'].filter((k) => a.sources[k]).map((k) => SOURCE_LABELS[k]).join(', ');
    items.push({ label: a.name, desc: has || 'No addresses yet', icon: appIcon(a, 24), on: a.id === state.appId && !state.adhoc, hint: i < 9 ? `⌘${i + 1}` : '', run: () => switchApp(a.id) });
  });
  items.push('-', { label: 'Add or edit apps', run: () => openAppsEditor(state.appId) });
  openMenu(anchor, items);
}

function moreMenu(anchor) {
  const items = [{ head: 'More devices' }];
  MORE.forEach((d) => {
    const dev = DEVICES[d];
    const inSet = state.views.some((v) => v.d === d);
    items.push({ label: dev.name, hint: `${dev.w} × ${dev.h}`, on: inSet, run: () => pickDevice(d) });
  });
  items.push('-', { label: 'Measure a real device', desc: 'Open on a phone to read its exact size and safe areas', run: () => window.open('measure.html', '_blank') });
  openMenu(anchor, items, { align: 'center', above: true });
}

function zoomMenu(anchor) {
  const items = [
    { label: 'Fit to window', hint: 'F', on: state.zoom === 'fit', run: () => setZoom('fit') },
    { label: 'Real size', desc: `Physical size on a ${DISPLAYS[state.display].label}`, on: state.zoom === 'real', run: () => setZoom('real') },
    { label: '100%', hint: '0', on: state.zoom === 1, run: () => setZoom(1) },
    { label: '75%', on: state.zoom === 0.75, run: () => setZoom(0.75) },
    { label: '50%', on: state.zoom === 0.5, run: () => setZoom(0.5) },
    '-', { head: 'Real size assumes' },
    ...Object.entries(DISPLAYS).map(([k, d]) => ({ label: d.label, on: state.display === k, run: () => { set({ display: k, zoom: 'real' }); render(); } })),
  ];
  openMenu(anchor, items, { align: 'center', above: true });
}

function setZoom(z) { set({ zoom: z }); render(); }

function toggleMirror() {
  if (!EXT) { showExtensionSheet(); return; }
  set({ mirror: !state.mirror });
  if (state.mirror && state.mode === 'one') setMode('many');
  broadcastMirror();
  renderChrome();
  toast(state.mirror ? (mirrorOn() ? 'Mirror is on. Tap any screen to make it the leader.' : 'Mirror on. Add another device to use it.') : 'Mirror off');
}

function showExtensionSheet() { $('#ext-dialog').showModal(); }

function setsMenu(anchor) {
  const items = [{ head: 'Device sets' }];
  SETS.forEach((s) => items.push({ label: s.label, desc: s.hint, run: () => applySet(s) }));
  if (state.customSets.length) {
    items.push('-', { head: 'Your sets' });
    state.customSets.forEach((s) => items.push({ label: s.label, desc: `${s.views.length} screens`, run: () => applySet(s) }));
  }
  items.push('-', { label: 'Save these screens as a set', run: saveSet });
  if (state.customSets.length) items.push({ label: 'Delete a saved set', run: () => deleteSetMenu(anchor) });
  openMenu(anchor, items, { align: 'center', above: true });
}

function saveSet() {
  const label = prompt('Name this set', 'My set');
  if (!label) return;
  const views = state.views.map(({ id, ...v }) => v);
  state.customSets.push({ id: uid(), label, views });
  save();
  toast(`Saved ${label}`);
}

function deleteSetMenu(anchor) {
  setTimeout(() => openMenu(anchor, state.customSets.map((s) => ({
    label: s.label, desc: 'Delete', run: () => { state.customSets = state.customSets.filter((x) => x !== s); save(); toast(`Deleted ${s.label}`); },
  })), { align: 'center', above: true }), 0);
}

function viewMenu(anchor) {
  openMenu(anchor, [
    { label: 'Safe areas and Dynamic Island', hint: 'S', on: state.safe, run: () => { set({ safe: !state.safe }); render(); } },
    { label: 'Status bar', on: state.statusBar, run: () => { set({ statusBar: !state.statusBar }); render(); } },
    '-', { head: 'Backdrop' },
    { label: 'Dusk', on: state.stage === 'dusk', run: () => { set({ stage: 'dusk' }); render(); } },
    { label: 'Daylight', desc: 'For checking dark apps', on: state.stage === 'day', run: () => { set({ stage: 'day' }); render(); } },
    { label: 'Checker', on: state.stage === 'grid', run: () => { set({ stage: 'grid' }); render(); } },
    '-', { head: EXT ? `Mado extension ${EXT}` : 'Needs the Mado extension' },
    ...(EXT ? [
      { label: 'Mirror my taps', desc: 'One screen leads, the rest follow', hint: 'T', on: state.mirror, run: toggleMirror },
      { label: 'Layout checks', desc: 'Outline cut-off text, small targets, things under the notch or on the fold', hint: 'C', on: state.checks, run: toggleChecks },
      { label: 'Phone and iPad identity', desc: 'Apps see an iPhone or iPad, not a Mac. Applies on reload.', on: state.identity, run: () => { set({ identity: !state.identity }); reloadAll(); } },
      { label: 'Screens follow each other', desc: 'When Mirror is off: navigate on one, the rest go too', on: state.follow, run: () => set({ follow: !state.follow }) },
      { label: 'Scroll together', desc: 'When Mirror is off', on: state.scrollSync, run: () => set({ scrollSync: !state.scrollSync }) },
      ...(EXT < EXT_WANT ? [{ label: `Update the Mado extension (you have ${EXT})`, run: showExtensionSheet }] : []),
      { label: 'Check for a new Mado', desc: BUILD ? `Running ${BUILD.version} (${BUILD.sha})` : `Running ${VERSION}`, run: () => checkForUpdate(true) },
      { label: 'Reload Mado', hint: '⌘R', run: reloadMado },
      { label: "What's new", run: showNews },
      ...(EXT >= '0.3.0' ? [{ label: 'Reload the Mado extension', desc: 'After replacing its files with a newer version', run: async () => { await callExt('reload'); toast('Extension reloaded. Reloading Mado...'); setTimeout(() => location.reload(), 900); } }] : []),
    ] : [{ label: 'Install the Mado extension', desc: 'Mirror, layout checks and phone identity, with no changes to your apps', run: showExtensionSheet }]),
    '-',
    { label: 'Reload when a new version ships', desc: 'Checks the live app every 30 seconds', on: state.watch, run: () => set({ watch: !state.watch }) },
    { label: 'Keyboard shortcuts', hint: '?', run: () => $('#keys-dialog').showModal() },
    { label: 'Reset Mado', desc: 'Back to the starting apps and layout', run: () => { if (confirm('Reset Mado to its starting apps and layout?')) resetAll(); } },
  ], { align: 'center', above: true });
}

// How sure Mado is about this device's layout: measured on the real thing, or worked out from specs.
function confidence(view, which) {
  const dev = DEVICES[view.d];
  const s = screenOf(view, which);
  if (dev.kind === 'desktop' || !hasOpenModes(dev, s)) return { measured: false, text: 'From specs' };
  const pg = pageOf(dev, s, openMode(view));
  if (!pg.measured) return { measured: false, text: 'From specs' };
  const d = new Date(`${pg.measured.at}T12:00:00`);
  const when = isNaN(d) ? pg.measured.at : d.toLocaleDateString([], { month: 'short', day: 'numeric', year: 'numeric' });
  return { measured: true, text: `Measured on the real device, ${when}${pg.measured.os ? ` (${pg.measured.os})` : ''}` };
}

function modeMenu(u, anchor) {
  const view = u.view;
  const dev = DEVICES[view.d];
  const auto = autoMode();
  const meta = appMeta();
  const why = !meta ? 'Install the extension to detect it' : meta.capable ? `The app asks for ${meta.style || 'the default'} status bar` : 'The app isn\u2019t set up for the Home Screen';
  const measured = confidence(view).text;
  openMenu(anchor, [
    { head: 'How it\u2019s opened' },
    { label: `Automatic: ${OPEN_MODES[auto].label}`, desc: why, on: !view.m, run: () => { delete view.m; save(); render(); } },
    '-',
    ...Object.entries(OPEN_MODES).map(([k, m]) => ({ label: m.label, desc: { safari: 'Page between the status bar and Safari\u2019s toolbar', app: 'Page starts below the status bar', trans: 'Page runs under the status bar and stops short of the bottom' }[k], on: view.m === k, run: () => { view.m = k; save(); render(); } })),
    '-',
    { label: 'Show all three side by side', run: () => applySetViews([{ d: view.d, o: 'p', m: 'safari' }, { d: view.d, o: 'p', m: 'app' }, { d: view.d, o: 'p', m: 'trans' }]) },
    { head: measured },
  ], { align: 'center', above: true });
}

function sizeMenu(u, anchor) {
  const view = u.view;
  const dev = DEVICES[view.d];
  const cur = screenOf(view);
  openMenu(anchor, [
    { head: 'Window size' },
    ...macPresets(dev, state.macBar).map((p) => ({ label: p.label, hint: `${p.w} × ${p.h}`, on: cur.w === p.w && cur.h === p.h, run: () => { view.w = p.w; view.h = p.h; save(); render(); } })) || [],
    ...((currentApp().breakpoints || []).length ? ['-', { head: 'Just under each breakpoint' }] : []),
    ...(currentApp().breakpoints || []).map((b) => ({ label: `${b - 1} wide`, hint: `${b - 1} × ${cur.h}`, run: () => { view.w = b - 1; save(); render(); } })),
    ...(dev.frame === 'mac' ? ['-', { head: 'Window' }, ...Object.entries(MAC_BARS).map(([k, b]) => ({ label: b.label, hint: b.full ? 'no Dock' : `${b.h} pt of bars`, on: (state.macBar || 'tab-bm') === k, run: () => setMacBar(k) }))] : []),
    '-', { label: 'Type a size', run: () => {
      const v = prompt('Width × height', `${cur.w} x ${cur.h}`);
      const m = v && v.match(/(\d+)\D+(\d+)/);
      if (m) { view.w = Math.min(dev.maxW || 3840, Math.max(dev.minW, +m[1])); view.h = Math.min(dev.maxH || 2400, Math.max(dev.minH, +m[2])); save(); render(); }
    } },
  ], { align: 'center', above: true });
}

// Switching the window style keeps a maximized window maximized, and shrinks one that no longer fits.
function setMacBar(k) {
  const was = state.macBar || 'tab-bm';
  for (const v of state.views) {
    if (DEVICES[v.d]?.frame !== 'mac' || !v.w) continue;
    const before = frameOf(DEVICES[v.d], { w: v.w, h: v.h }, was);
    const after = frameOf(DEVICES[v.d], { w: v.w, h: v.h }, k);
    if (v.h >= before.maxH || v.h > after.maxH) v.h = after.maxH;
    v.w = Math.min(v.w, after.maxW);
  }
  state.macBar = k;
  save();
  render();
}

function errorMenu(u, anchor) {
  const errs = u.slots.flatMap((s) => s.errors.map((e) => ({ ...e, which: s.which })));
  openMenu(anchor, [
    { head: 'Errors reported by the app' },
    ...errs.slice(-12).reverse().map((e) => ({ label: e.message.slice(0, 160), desc: e.where || '', run: () => navigator.clipboard?.writeText(`${e.message}\n${e.where || ''}`) })),
    '-', { label: 'Clear', run: () => { u.slots.forEach((s) => { s.errors = []; }); renderCaption(u); } },
  ], { align: 'center', above: true });
}

// ---------- Agent host: talks to Mado's agent inside each screen (needs the Mado extension) ----------

function allSlots() { return [...units.values()].flatMap((u) => u.slots.map((s) => ({ u, s }))); }

function post(slot, msg) {
  try { slot.iframe.contentWindow?.postMessage({ mado: 1, ...msg }, '*'); } catch { /* frame gone */ }
}

function sendDevice(slot, view) {
  if (!slot.bridged || !view) return;
  post(slot, { type: 'device', device: deviceInfo(view, slot) });
}

function setLeader(slot) {
  leader = slot;
  for (const { s } of allSlots()) {
    if (!s.bridged) continue;
    post(s, { type: 'role', role: !mirrorOn() ? 'idle' : s === slot ? 'leader' : 'follower' });
  }
  for (const [, u] of units) { paintRole(u); renderCaption(u); }
  refit();
}

// Captions change width (Leading, Out of step, errors): re-run the fit on the next frame.
let refitRaf = 0;
function refit() { cancelAnimationFrame(refitRaf); refitRaf = requestAnimationFrame(() => { if (!frozenScale) render({ animate: false }); }); }

function paintRole(u) {
  for (const sl of u.slots) {
    sl.device.classList.toggle('leading', mirrorOn() && sl === leader);
    sl.device.classList.toggle('drifted', mirrorOn() && !!sl.drift);
  }
}

function broadcastMirror() {
  for (const { s } of allSlots()) if (s.bridged) post(s, { type: 'mirror', on: mirrorOn() });
  if (!mirrorOn()) setLeader(null);
  else setLeader(leader && allSlots().some(({ s }) => s === leader) ? leader : null);
}

// Restart every screen at the leader's current page with one new shared seed. Saved progress carries
// over (the screens share storage); whatever was half-done on screen starts over, identically everywhere.
function resync() {
  const at = leader?.url || currentUrl();
  seed = newSeed();
  for (const [, u] of units) for (const sl of u.slots) loadSlot(sl, at, u);
  for (const [, u] of units) { paintRole(u); renderCaption(u); }
  toast('Every screen restarted together');
}

// Every 1.5 seconds compare what each follower says against the leader. Three misses in a row = out of step.
let fpTick = 0;
setInterval(() => {
  if (!mirrorOn() || !leader || !leader.bridged || document.hidden) return;
  const id = ++fpTick;
  for (const { s } of allSlots()) if (s.bridged) { s.fpId = id; post(s, { type: 'fingerprint', id }); }
  setTimeout(() => {
    if (id !== fpTick || !leader?.fp || leader.fpGot !== id) return;
    for (const [, u] of units) {
      let changed = false;
      for (const sl of u.slots) {
        if (sl === leader || !sl.bridged || sl.loading || sl.fpGot !== id) continue;
        // Compare where each screen is (page and route), not every word: responsive layouts legitimately
        // render different text. In-page slips show up as replayed taps that can't land ('missed').
        const same = sl.fp.split('|')[0] === leader.fp.split('|')[0];
        if (same) sl.matched = true;
        sl.misses = same ? 0 : (sl.misses || 0) + 1;
        // Screens can differ on purpose ("your iPhone" vs "your iPad"), so only a screen that has matched
        // the leader since it loaded can be called out of step.
        const drift = sl.matched && sl.misses >= 3;
        if (drift !== !!sl.drift) { sl.drift = drift; changed = true; }
      }
      if (changed) { paintRole(u); renderCaption(u); refit(); }
    }
  }, 400);
}, 1500);

let syncUrl = '';
let muteScrollUntil = 0;
window.addEventListener('message', (e) => {
  const d = e.data;
  if (!d || d.mado !== 1) return;
  const hit = allSlots().find(({ s }) => s.iframe.contentWindow === e.source);
  if (!hit) return;
  const { u, s } = hit;
  switch (d.type) {
    case 'icon':
      takeIcon(d.icon);
      break;
    case 'meta':
      takeMeta(d.meta);
      break;
    case 'ready':
      noteSignIn(s, d.url);
      if (d.icon) takeIcon(d.icon);
      s.bridged = true;
      post(s, { type: 'mirror', on: mirrorOn() });
      post(s, { type: 'checks', on: checksOn() });
      post(s, { type: 'role', role: !mirrorOn() ? 'idle' : s === leader ? 'leader' : 'follower' });
      s.url = d.url || s.url;
      s.title = d.title || '';
      if (s.loading) { s.loading = false; s.loadMs ??= Math.round(performance.now() - s.t0); }
      sendDevice(s, u.view);
      renderStatus(u);
      if (DEVICES[u.view.d].kind === 'desktop') drawOverlay(s, u.view, geometry(u.view, s.which));
      break;
    case 'route':
      s.url = d.url;
      s.title = d.title || s.title;
      renderStatus(u);
      if (noteSignIn(s, d.url)) break; // never send the other screens to a sign-in page
      if ((state.follow || mirrorOn()) && d.url && d.url !== syncUrl && (!mirrorOn() || s === leader)) {
        syncUrl = d.url;
        // In Mirror the followers get there through the same taps; without it, send them.
        if (!mirrorOn()) for (const o of allSlots()) if (o.s !== s && o.s.bridged && o.s.url !== d.url) post(o.s, { type: 'navigate', url: d.url });
        const app = currentApp();
        const base = app.sources[currentSource()];
        if (state.adhoc) {
          state.adhoc = d.url;
          for (const o of allSlots()) o.s.src = currentUrl();
          save();
          if (document.activeElement !== $('#url')) $('#url').value = currentUrl();
        } else if (base && d.url.startsWith(base.replace(/\/$/, ''))) {
          state.path[app.id] = pathFrom(d.url, base);
          // Keep frames from reloading: their src is now "where they started", which is fine.
          for (const o of allSlots()) o.s.src = currentUrl();
          save();
          if (document.activeElement !== $('#url')) $('#url').value = currentUrl();
        }
      }
      break;
    case 'lead':
      if (mirrorOn()) setLeader(s);
      break;
    case 'input':
      if (!mirrorOn() || s !== leader) break;
      for (const o of allSlots()) if (o.s !== s && o.s.bridged && !o.s.loading) post(o.s, { type: 'replay', ev: d.ev });
      break;
    case 'missed':
      if (!mirrorOn()) break;
      s.misses = 3; s.matched = true; s.lastMiss = `${d.kind}: ${d.text || ''}`;
      if (!s.drift) { s.drift = true; paintRole(u); renderCaption(u); refit(); }
      break;
    case 'fingerprint':
      if (d.id === s.fpId) { s.fp = d.fp; s.fpGot = d.id; }
      break;
    case 'scroll':
      if (mirrorOn() ? !d.leader || s !== leader : !state.scrollSync) break;
      if (performance.now() < muteScrollUntil) break;
      muteScrollUntil = performance.now() + 120;
      for (const o of allSlots()) if (o.s !== s && o.s.bridged) post(o.s, { type: 'scroll', x: d.x, y: d.y });
      break;
    case 'error':
      s.errors.push({ message: String(d.message || 'Error'), where: d.where || '' });
      if (s.errors.length > 50) s.errors.shift();
      renderCaption(u);
      refit();
      break;
    case 'issues':
      s.issues = Array.isArray(d.list) ? d.list : [];
      drawIssues(s);
      renderCaption(u);
      renderChecksTool();
      refit();
      break;
    case 'title':
      s.title = d.title;
      if (DEVICES[u.view.d].kind === 'desktop') drawOverlay(s, u.view, geometry(u.view, s.which));
      break;
  }
});

// ---------- Reachability: say so plainly when a dev server isn't running ----------

let downUrl = '';            // the address that last failed to answer
let probing = '';
const isDown = () => !!downUrl && downUrl === currentUrl();
let retryTimer;
async function probe(url) {
  if (!url || probing === url) return;
  probing = url;
  let ok = true;
  try {
    const ctrl = new AbortController();
    const t = setTimeout(() => ctrl.abort(), 6000);
    await fetch(url, { mode: 'no-cors', cache: 'no-store', signal: ctrl.signal });
    clearTimeout(t);
  } catch { ok = false; }
  probing = '';
  if (url !== currentUrl()) return;
  const cameUp = ok && downUrl === url;
  downUrl = ok ? '' : url;
  for (const [, u] of units) paintClosed();
  if (cameUp) { reloadAll(); toast('It\'s up. Reloaded.'); }
  clearTimeout(retryTimer);
  if (!ok) retryTimer = setTimeout(() => probe(currentUrl()), 3000);
}

// Plain rectangular lattice over washi in shadow: 3 columns on a portrait screen, 6 on a landscape one, cells
// taller than wide like a real shoji. Bars stay 2 px at any zoom.
function drawShoji(slot, s) {
  const key = `${s.w}x${s.h}`;
  if (slot.shoji.dataset.key === key) return;
  slot.shoji.dataset.key = key;
  const cols = s.w > s.h ? 6 : 3;
  const cw = s.w / cols, rows = Math.max(2, Math.round(s.h / (cw * 4 / 3))), rh = s.h / rows;
  const lines = [];
  for (let i = 1; i < cols; i++) lines.push(`M${(i * cw).toFixed(1)} 0V${s.h}`);
  for (let j = 1; j < rows; j++) lines.push(`M0 ${(j * rh).toFixed(1)}H${s.w}`);
  const d = lines.join('');
  slot.shoji.innerHTML = `<svg viewBox="0 0 ${s.w} ${s.h}" preserveAspectRatio="none" width="100%" height="100%">
    <path d="${d}" stroke="rgba(0,0,0,.55)" stroke-width="2" vector-effect="non-scaling-stroke" fill="none"/>
    <path d="${d}" stroke="rgba(200,169,126,.16)" stroke-width="1" vector-effect="non-scaling-stroke" fill="none" transform="translate(.5 .5)"/>
    <rect x="0" y="0" width="${s.w}" height="${s.h}" fill="none" stroke="rgba(0,0,0,.55)" stroke-width="4" vector-effect="non-scaling-stroke"/></svg>`;
}
function paintShoji(slot) { slot.shoji.classList.toggle('on', !!slot.loading || isDown()); }

// The window is closed: every screen shows the shoji, captions say Closed, and one card sits on the stage.
function paintClosed() {
  const down = isDown();
  for (const [, u] of units) { u.slots.forEach(paintShoji); renderStatus(u); }
  let card = $('#closed-card');
  if (!down) { card?.remove(); return; }
  if (!card) {
    card = h('div', { class: 'closed-card', id: 'closed-card', role: 'alert' });
    $('#stage').append(card);
  }
  const app = currentApp();
  const canLive = !state.adhoc && currentSource() !== 'live' && !!app.sources.live;
  card.innerHTML = '';
  card.append(
    h('i', { class: 'ink ink-shoji', 'aria-hidden': 'true' }),
    h('h2', {}, 'The window is closed'),
    h('p', {}, `Your dev server at ${currentUrl()} is not answering. Start it, then reload.`),
    h('div', { class: 'acts' },
      ...(canLive ? [h('button', { class: 'btn', onclick: () => chooseSource('live') }, 'Switch to Live')] : []),
      h('button', { class: 'btn primary', onclick: () => { probe(currentUrl()); reloadAll(); } }, 'Reload')),
  );
}

function downMessage() {
  const url = currentUrl();
  let host = url;
  try { host = new URL(url).host; } catch { /* keep raw */ }
  const local = /^(localhost|127\.|\[::1\])/.test(host);
  return `<strong>Nothing is answering at ${esc(host)}</strong><span>${local
    ? 'Start the dev server (for example <code>npm run dev</code> or <code>python3 -m http.server</code>). Mado checks every few seconds and loads it as soon as it\'s up.'
    : 'Check the address or your connection. Mado keeps trying every few seconds.'}</span>`;
}

// ---------- Deploy watcher: reload when the live app ships a new version ----------

const seen = {};
async function checkDeploy() {
  if (!state.watch || document.hidden || state.adhoc) return;
  const app = currentApp();
  if (currentSource() !== 'live' || !app.watch || !app.sources.live) return;
  try {
    const res = await fetch(joinUrl(app.sources.live, app.watch), { cache: 'no-store' });
    if (!res.ok) return;
    const text = await res.text();
    const key = `${app.id}:${text.length}:${hash(text)}`;
    if (seen[app.id] && seen[app.id] !== key) {
      reloadAll();
      toast(`${app.name} shipped a new version. Reloaded.`);
    }
    seen[app.id] = key;
  } catch { /* offline or CORS: skip quietly */ }
}
function hash(s) { let x = 0; for (let i = 0; i < s.length; i++) x = (x * 31 + s.charCodeAt(i)) | 0; return x; }
setInterval(checkDeploy, 30000);

// ---------- Toast and note ----------

let toastTimer;
export function toast(msg, { error = false } = {}) {
  const t = $('#toast');
  t.textContent = msg;
  t.classList.toggle('error', error);
  t.hidden = false;
  t.classList.remove('show'); void t.offsetWidth; t.classList.add('show');
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => { t.hidden = true; }, 2600);
}

let noteTimer;
// ---------- Apps that need a sign-in ----------
// Google (and most sign-in pages) won't let you sign in inside a frame. When a screen lands on one, Mado shows
// one card: sign in once in a small Chrome window, and every screen reloads signed in. The account is saved
// with the app, so next time Mado opens it as that account straight away.
// Google's own sign-in, and the company sign-in pages Google hands off to (Aurora uses Okta).
const SIGNIN_HOST = /(^accounts\.google\.com$|^accounts\.youtube\.com$|^login\.microsoftonline\.com$|^appleid\.apple\.com$|(^|\.)okta\.com$|(^|\.)onelogin\.com$|(^|\.)auth0\.com$)/i;
let signinTries = 0;
function noteSignIn(slot, url) {
  let host = '';
  try { host = new URL(url).hostname; } catch { /* no url */ }
  const was = !!slot.signin;
  slot.signin = SIGNIN_HOST.test(host);
  if (slot.signin !== was) paintSignIn();
  return slot.signin;
}
function paintSignIn() {
  const need = allSlots().some(({ s }) => s.signin);
  let card = $('#signin-card');
  if (!need) { card?.remove(); signinTries = 0; return; }
  if (isDown()) return;
  if (!card) { card = h('div', { class: 'closed-card signin-card', id: 'signin-card', role: 'alert' }); $('#stage').append(card); }
  const app = currentApp();
  const acct = state.adhoc ? '' : (app.account || '');
  card.innerHTML = '';
  const field = h('input', { type: 'email', placeholder: 'name@aurora.tech', value: acct, 'aria-label': 'Google account for this app', spellcheck: 'false' });
  const go = () => {
    const email = field.value.trim();
    if (!state.adhoc && email && email !== app.account) { app.account = email; save(); }
    signIn();
  };
  field.addEventListener('keydown', (e) => { e.stopPropagation(); if (e.key === 'Enter') go(); });
  card.append(
    h('button', { class: 'card-close icon-btn', 'aria-label': 'Close', title: 'Close', onclick: () => card.remove(), html: '<svg viewBox="0 0 18 18"><path d="M4.5 4.5l9 9M13.5 4.5l-9 9"/></svg>' }),
    h('h2', {}, signinTries ? 'Still signed out in here' : 'Sign in to see this app'),
    h('p', {}, signinTries
      ? 'You signed in, but the screens still can\u2019t see it. Chrome is probably blocking sign-ins inside frames: open chrome://settings/cookies, add mado.brwilliams.dev under \u201cAllowed to use third-party cookies\u201d, then reload.'
      : `${state.adhoc ? 'This page' : app.name} needs you signed in, and sign-in pages don\u2019t work inside a frame. Mado opens a small Chrome window for it. Sign in there, close it, and every screen reloads.`),
    h('label', { class: 'field' }, h('span', {}, 'Account'), field),
    h('div', { class: 'acts' },
      h('button', { class: 'btn', onclick: () => { for (const { s } of allSlots()) s.signin = false; paintSignIn(); reloadAll(); } }, 'Reload'),
      h('button', { class: 'btn primary', onclick: go }, 'Sign in')),
  );
}
function signIn() {
  const url = currentUrl();
  const w = window.open(url, 'mado-signin', 'popup,width=520,height=720');
  if (!w) { toast('Chrome blocked the sign-in window. Allow pop-ups for Mado, then try again.', { error: true }); return; }
  const t = setInterval(() => {
    if (!w.closed) return;
    clearInterval(t);
    signinTries++;
    for (const { s } of allSlots()) s.signin = false;
    $('#signin-card')?.remove();
    for (const { s } of allSlots()) s.src = currentUrl();
    reloadAll();
  }, 500);
}

// Google's pages refuse to load in a frame unless the Mado extension lets them ("refused to connect").
// Without it, one card says so and offers the app in its own window instead.
function googleNeedsExtension() {
  try { return !EXT && GOOGLE_HOST.test(new URL(currentUrl()).hostname); } catch { return false; }
}
// Dismissed for an app, the card stays away until Mado is reloaded (a reload is also when a newly installed
// extension shows up, and then the card isn't needed at all).
const extCardDismissed = new Set();
function paintNeedsExtension() {
  let card = $('#ext-card');
  const key = state.adhoc || currentApp().id;
  if (!googleNeedsExtension() || extCardDismissed.has(key)) { card?.remove(); return; }
  if (!card) { card = h('div', { class: 'closed-card signin-card', id: 'ext-card', role: 'alert' }); $('#stage').append(card); }
  const dismiss = () => { extCardDismissed.add(key); card.remove(); };
  card.innerHTML = '';
  card.append(
    h('button', { class: 'card-close icon-btn', 'aria-label': 'Close', title: 'Close', onclick: dismiss, html: '<svg viewBox="0 0 18 18"><path d="M4.5 4.5l9 9M13.5 4.5l-9 9"/></svg>' }),
    h('h2', {}, 'Google won\u2019t open in a frame'),
    h('p', {}, 'Google pages say \u201crefused to connect\u201d inside Mado unless the Mado extension is installed in this Chrome profile. Each profile needs its own copy, so a work profile needs it too. Already installed it? Reload Mado (\u2318R) and this card goes away.'),
    h('div', { class: 'acts' },
      h('button', { class: 'btn', onclick: () => { window.open(currentUrl(), 'mado-signin', 'popup,width=520,height=820'); dismiss(); } }, 'Open in a window'),
      h('button', { class: 'btn primary', onclick: () => { dismiss(); showExtensionSheet(); } }, 'Install the extension')),
  );
}

function showNote(text) {
  const n = $('#note');
  n.textContent = text;
  n.hidden = !text;
  clearTimeout(noteTimer);
  if (text) noteTimer = setTimeout(() => { n.hidden = true; }, 9000);
}

// ---------- Updates: tell Blair when a newer Mado is live, and what changed ----------
// Every deploy writes build.json (version, commit, message). Mado checks it on focus and every few minutes;
// when the commit differs from the one it started with, a bar offers What's new and Reload.

let BUILD = null;
let seenBuild = null;
let dismissedSha = sessionStorage.getItem('mado.updateLater') || '';

async function fetchBuild() {
  try {
    const r = await fetch(`build.json?t=${Date.now()}`, { cache: 'no-store' });
    return r.ok ? await r.json() : null;
  } catch { return null; }
}

async function checkForUpdate(manual = false) {
  const b = await fetchBuild();
  if (!b) { if (manual) toast('Could not check for updates right now', { error: true }); return; }
  if (!BUILD) { BUILD = b; if (manual) toast(`You have the latest Mado (${b.version})`); return; }
  if (b.sha === BUILD.sha) { if (manual) toast(`You have the latest Mado (${b.version})`); return; }
  seenBuild = b;
  if (!manual && dismissedSha === b.sha) return;
  $('#update-title').textContent = b.version !== BUILD.version ? `Mado ${b.version} is ready` : 'A new Mado is ready';
  $('#update-what').textContent = b.message ? b.message.replace(/\.$/, '') + '.' : '';
  $('#update').hidden = false;
}

function reloadMado() {
  navigator.serviceWorker?.getRegistration().then((r) => r?.update()).catch(() => {});
  location.reload();
}

// The changelog sections newer than the version this window is running, Unreleased included.
async function showNews() {
  let md = '';
  try { md = await (await fetch(`CHANGELOG.md?t=${Date.now()}`, { cache: 'no-store' })).text(); } catch {}
  const sections = md.split(/^## /m).slice(1);
  const mine = (BUILD && BUILD.version) || VERSION;
  const fresh = [];
  for (const sec of sections) {
    if (sec.startsWith(`v${mine} `)) break;
    fresh.push(sec);
  }
  const inline = (t) => esc(t).replace(/`([^`]+)`/g, '<code>$1</code>').replace(/\*\*([^*]+)\*\*/g, '<b>$1</b>');
  const html = (fresh.length ? fresh : sections.slice(0, 1)).map((sec) => {
    const [head, ...lines] = sec.trim().split('\n');
    const items = lines.filter((l) => l.startsWith('- ')).map((l) => `<li>${inline(l.slice(2))}</li>`).join('');
    return `<h3>${inline(head.replace(/ · /g, ', '))}</h3><ul>${items}</ul>`;
  }).join('');
  $('#news-sub').textContent = seenBuild ? `You're on ${mine}. Reload to get ${seenBuild.version}${seenBuild.sha ? ` (${seenBuild.sha})` : ''}.` : `You're on ${mine}.`;
  $('#news-body').innerHTML = html || '<p>No notes for this update.</p>';
  $('#news-dialog').showModal();
}

$('#update-reload').addEventListener('click', reloadMado);
$('#update-news').addEventListener('click', showNews);
$('#update-later').addEventListener('click', () => {
  $('#update').hidden = true;
  if (seenBuild) { dismissedSha = seenBuild.sha; sessionStorage.setItem('mado.updateLater', dismissedSha); }
});
$('#news-dialog').addEventListener('close', () => { if ($('#news-dialog').returnValue === 'reload') reloadMado(); });
checkForUpdate();
setInterval(() => { if (document.visibilityState === 'visible') checkForUpdate(); }, 3 * 60 * 1000);
document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'visible') checkForUpdate(); });
window.addEventListener('focus', () => checkForUpdate());

// ---------- Wiring ----------

$('#app-picker').addEventListener('click', (e) => appMenu(e.currentTarget));
$('#address').addEventListener('submit', (e) => { e.preventDefault(); const v = $('#url').value; $('#url').blur(); navigateTo(v); });
$('#url').addEventListener('focus', (e) => e.target.select());
$('#url').addEventListener('keydown', (e) => { if (e.key === 'Escape') { e.target.value = currentUrl(); e.target.blur(); } });
$('#reload').addEventListener('click', reloadAll);
$('#open-tab').addEventListener('click', () => currentUrl() && window.open(currentUrl(), '_blank'));
$('#copy-link').addEventListener('click', async () => {
  save();
  try { await navigator.clipboard.writeText(location.href); toast('Link copied.'); } catch { toast('Copy failed. The link is in the address bar.', { error: true }); }
});
$('#settings').addEventListener('click', () => openAppsEditor(state.appId));
$('#empty-edit').addEventListener('click', () => openAppsEditor(state.appId, currentSource()));
document.querySelectorAll('.mode button').forEach((b) => b.addEventListener('click', () => setMode(b.dataset.mode)));
$('#rotate').addEventListener('click', rotateAll);
$('#shoot').addEventListener('click', shoot);
$('#shots-close').addEventListener('click', closeShots);
$('#shots-save-all').addEventListener('click', saveAllShots);
document.querySelectorAll('#shots-style button').forEach((b) => b.addEventListener('click', () => {
  shots.style = b.dataset.style;
  localStorage.setItem('mado.shotStyle', shots.style);
  renderShots();
}));
$('#mirror').addEventListener('click', toggleMirror);
$('#checks').addEventListener('click', (e) => (EXT ? issuesMenu(e.currentTarget) : showExtensionSheet()));
$('#ext-copy')?.addEventListener('click', async () => {
  try { await navigator.clipboard.writeText('chrome://extensions'); toast('Copied. Paste it into the address bar.'); } catch { toast('Type chrome://extensions into the address bar'); }
});
$('#zoom').addEventListener('click', (e) => zoomMenu(e.currentTarget));
$('#sets').addEventListener('click', (e) => setsMenu(e.currentTarget));
$('#view-opts').addEventListener('click', (e) => viewMenu(e.currentTarget));

document.addEventListener('pointerdown', (e) => {
  const m = $('#menu');
  if (!m.hidden && !m.contains(e.target) && !(menuFor && menuFor.contains(e.target))) closeMenu();
});
window.addEventListener('blur', () => setTimeout(() => {
  const el = document.activeElement;
  if (el?.tagName !== 'IFRAME') return;
  closeMenu();
  // An app grabbing focus right after it loads (autofocus) shouldn't take Mado's shortcuts with it.
  if (!pointerOnScreen && performance.now() - lastLoadAt < 4000) el.blur();
}, 0));

document.addEventListener('keydown', (e) => {
  const mod = e.metaKey || e.ctrlKey;
  if (e.key === 'Escape') { if ($('#menu').hidden && !$('#shots').hidden) closeShots(); closeMenu(); return; }
  if (mod && e.key.toLowerCase() === 'r') { e.preventDefault(); reloadAll(); return; }
  if (mod && e.key.toLowerCase() === 'l') { e.preventDefault(); $('#url').focus(); return; }
  if (mod && e.key.toLowerCase() === 'k') { e.preventDefault(); appMenu($('#app-picker')); return; }
  if (mod && /^[1-9]$/.test(e.key)) { const a = state.apps[+e.key - 1]; if (a) { e.preventDefault(); switchApp(a.id); } return; }
  const tag = document.activeElement?.tagName;
  if (mod || e.altKey || tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT' || document.querySelector('dialog[open]')) return;
  const k = e.key;
  if (/^[1-4]$/.test(k)) pickDevice(SHELF[+k - 1]);
  else if (k === 'm' || k === 'M') setMode(state.mode === 'one' ? 'many' : 'one');
  else if (k === 'r' || k === 'R') rotateAll();
  else if (k === 't' || k === 'T') toggleMirror();
  else if (k === 'f' || k === 'F') setZoom('fit');
  else if (k === '0') setZoom(1);
  else if (k === 's' || k === 'S') { set({ safe: !state.safe }); render(); }
  else if (k === 'd' || k === 'D') {
    const v = state.mode === 'one' ? state.views[state.solo] : state.views.find((x) => x.d === 'duo');
    if (v?.d === 'duo') { const order = ['cover', 'inner', 'both', 'lab']; v.fold = order[(order.indexOf(v.fold || 'both') + 1) % 4]; if (v.fold === 'lab') v.hinge = 180; save(); render(); }
  } else if (k === '[' || k === ']') {
    const u = [...units.values()].find((x) => x.view.d === 'duo' && x.view.fold === 'lab');
    if (u) animateFold(u, k === '[' ? 'close' : 'open');
  } else if (k === 'c' || k === 'C') toggleChecks();
  else if (k === 'p' || k === 'P') shoot();
  else if (k === '?') $('#keys-dialog').showModal();
  else return;
  e.preventDefault();
});

new ResizeObserver(() => { if (!frozenScale) render({ animate: false }); }).observe($('#stage'));
window.addEventListener('mado:apps-changed', () => render());
// Settings > Devices: re-apply the chosen models, keep Mac windows inside the chosen display, redraw.
function applyDevices() {
  applyDevicePrefs(state.devicePrefs);
  setMeasurements(state.measured);
  document.documentElement.dataset.textures = state.textures === false ? 'off' : 'on';
  const mac = DEVICES.mac;
  for (const v of state.views) if (v.d === 'mac' && v.w) { v.w = Math.min(v.w, mac.maxW || v.w); v.h = Math.min(v.h, mac.maxH || v.h); }
  // Before 1.4 the MacBook's maximized window was 860 tall (a 30 pt title bar). It is 746 with Chrome's real bars.
  for (const v of state.views) if (v.d === 'mac' && v.w <= 1512 && v.h > 746 && v.h <= 860 && !mac.macModel) v.h = frameOf(mac, { w: v.w, h: 746 }, state.macBar).maxH;
}
window.addEventListener('mado:devices-changed', () => { applyDevices(); save(); render({ animate: true }); });
window.addEventListener('mado:segs', () => requestAnimationFrame(() => slideSegs($('#apps-dialog'))));
// A pasted Mado link changes the hash: start fresh from it.
window.addEventListener('hashchange', () => location.reload());

{
  const want = new URLSearchParams(location.hash.slice(1)).get('set');
  const preset = SETS.find((x) => x.id === want);
  if (preset) applySet(preset);
}
applyDevices();
render({ animate: false });
save();
if (EXT && EXT < EXT_WANT) setTimeout(() => showNote(`Your Mado extension is ${EXT}; this Mado works best with ${EXT_WANT}. Download the new one from Show > Install the Mado extension and reload it in chrome://extensions.`), 800);
{
  const app = currentApp();
  if (app.note && (currentSource() === 'live' || !app.sources.live)) showNote(app.note);
}

// ---------- First run: three cards of lit washi, shown once and never again ----------
const WELCOME = [
  { ink: 'window', title: 'Welcome to Mado 窓', body: 'Mado means window. This one looks into the apps you build. Pick an app up top and it shows up in the room.', next: 'Next' },
  { ink: 'devices', title: 'Set out some devices', body: 'The shelf holds the phone, the iPad mini, the Duo, the Mac and the Chromebook. Choose One to focus on a single screen, or Many to see them side by side.', next: 'Next' },
  { ink: 'tools', title: 'Then look closer', body: 'Mirror makes every screen follow the one you tap. Checks marks layout problems. Shoot takes screenshots, and Claude can review them for you.', next: 'Open the window' },
];
function firstRun() {
  try { if (localStorage.getItem('mado.welcomed')) return; } catch { return; }
  let i = 0;
  const done = () => { try { localStorage.setItem('mado.welcomed', '1'); } catch { /* private mode */ } card.remove(); };
  const card = h('section', { class: 'welcome', role: 'dialog', 'aria-modal': 'false', 'aria-labelledby': 'welcome-title' });
  const paint = () => {
    const c = WELCOME[i];
    card.innerHTML = '';
    const steps = h('div', { class: 'welcome-steps', 'aria-label': `Step ${i + 1} of 3` }, ...WELCOME.map((_, k) => h('i', { class: k === i ? 'on' : '' })));
    const next = h('button', { class: 'welcome-next', onclick: () => { if (i < 2) { i++; paint(); } else done(); } }, c.next);
    const title = h('h2', { id: 'welcome-title' });
    const kanji = c.title.match(/^(.*?)\s*(窓)$/);
    if (kanji) title.append(kanji[1], ' ', h('span', { class: 'kanji', lang: 'ja' }, kanji[2])); else title.textContent = c.title;
    card.append(steps, h('i', { class: `ink ink-${c.ink}`, 'aria-hidden': 'true' }), title, h('p', {}, c.body), h('div', { class: 'welcome-acts' },
      i < 2 ? h('button', { class: 'welcome-skip', onclick: done }, 'Skip') : h('span'), next));
    next.focus({ preventScroll: true });
  };
  card.addEventListener('keydown', (e) => { if (e.key === 'Escape') { e.stopPropagation(); done(); } });
  document.body.append(card);
  paint();
}
setTimeout(firstRun, 600);

if ('serviceWorker' in navigator && location.protocol !== 'file:') {
  navigator.serviceWorker.register('sw.js').catch(() => {});
}
