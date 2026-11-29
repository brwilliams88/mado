// Mado main module: title bar, stage, shelf, menus and the bridge host.
//
// Rendering never rebuilds an iframe it can keep. In One mode a single frame morphs between
// devices, so switching from iPhone to iPad resizes the running app the way rotating a real
// device does. In Many mode every view keeps its own frame.

import { DEVICES, SHELF, MORE, SETS, screensOf, screenOf, ptPerInch } from './devices.js';
import { state, set, save, currentApp, currentSource, currentUrl, joinUrl, pathFrom, DISPLAYS, resetAll } from './state.js';
import { SOURCE_LABELS } from './apps.js';
import { openAppsEditor } from './editor.js';

export const VERSION = '0.2.1';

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
  rotate: '<svg viewBox="0 0 20 20"><rect x="4" y="6" width="8" height="11" rx="1.6"/><path d="M12 3a5.5 5.5 0 0 1 5 5M17 8l-1.6-1.2M17 8l1-1.8"/></svg>',
  pop: '<svg viewBox="0 0 20 20"><rect x="3" y="6" width="11" height="11" rx="2"/><path d="M9 3h8v8M17 3l-6 6"/></svg>',
  close: '<svg viewBox="0 0 20 20"><path d="M5 5l10 10M15 5L5 15"/></svg>',
  size: '<svg viewBox="0 0 20 20"><rect x="3" y="4" width="14" height="10" rx="1.5"/><path d="M7 17h6"/></svg>',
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

function geometry(view, which) {
  const dev = DEVICES[view.d];
  const s = screenOf(view, which);
  if (dev.kind === 'desktop') {
    return { s, devW: s.w, devH: s.h + WIN_BAR, scrX: 0, scrY: WIN_BAR, r: 0, outerR: 10 };
  }
  const b = s.bezel ?? 12;
  const strip = s.strip || 0;
  return { s, strip, devW: s.w + strip + 2 * b, devH: s.h + 2 * b, scrX: b, scrY: b, r: s.radius, outerR: s.radius + b };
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
  const extra = CAPTION_H + (DEVICES[view.d].kind === 'desktop' ? RULER_H : 0) + (ws.length > 1 ? 22 : 0);
  return { w, h: hh, extra };
}

function computeFit() {
  if (frozenScale) return frozenScale;
  const stage = $('#stage');
  const W = stage.clientWidth - 80;
  const H = stage.clientHeight - 40 - 120;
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
  });
  slot.overlay = h('div', { class: 'overlay' });
  slot.label = h('div', { class: 'screen-label' });
  slot.badge = h('div', { class: 'size-badge' });
  slot.screen.append(slot.iframe, slot.overlay);
  slot.down = h('div', { class: 'down', hidden: true });
  slot.screen.append(slot.down);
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
  slot.loadMs = null;
  slot.t0 = performance.now();
  slot.drift = false;
  slot.misses = 0;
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
    s: seed, m: mirrorOn(),
    dev: deviceInfo(view, slot),
  });
}

function deviceInfo(view, slot) {
  const dev = DEVICES[view.d];
  const s = screenOf(view, slot.which);
  return { id: view.d, name: dev.name, kind: dev.kind, screen: slot.which || null, w: s.w, h: s.h, dpr: s.dpr || dev.dpr, orientation: s.o === 'l' ? 'landscape' : 'portrait', safe: s.safe || { t: 0, r: 0, b: 0, l: 0 } };
}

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
    slot.down.style.width = g.strip ? `${g.s.w}px` : '';
    slot.screen.style.setProperty('--r', `${g.r}px`);
    drawOverlay(slot, view, g);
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
    addGrips(u);
  } else {
    u.ruler.hidden = true;
    u.slots.forEach((sl) => sl.device.querySelectorAll('.grip').forEach((g) => g.remove()));
  }
  renderCaption(u);
  u.slots.forEach((sl) => { sl.down.hidden = !isDown(); sl.down.innerHTML = isDown() ? downMessage() : ''; });
  renderStatus(u);
}

// ---------- Overlays: safe areas, Dynamic Island, status bar, home indicator, crease ----------

function drawOverlay(slot, view, g) {
  const dev = DEVICES[view.d];
  const s = g.s;
  if (dev.kind === 'desktop') {
    slot.overlay.innerHTML = '';
    const bar = slot.device.querySelector('.win-bar') || h('div', { class: 'win-bar' });
    bar.style.height = `${WIN_BAR}px`;
    bar.innerHTML = `<span class="lights"><i></i><i></i><i></i></span><span class="win-title">${esc(slot.title || currentApp().name)}</span>`;
    if (!bar.isConnected) slot.device.prepend(bar);
    return;
  }
  slot.device.querySelector('.win-bar')?.remove();
  const sa = s.safe;
  const land = s.o === 'l';
  const parts = [];
  if (s.strip) {
    parts.push(`<div class="ctl-strip" style="right:0;top:0;bottom:0;width:${s.strip}px"><i></i><i></i><i></i></div>`);
  }
  if (sa.t) parts.push(`<div class="safe-shade" style="left:0;right:0;top:0;height:${sa.t}px"></div>`);
  if (sa.b) parts.push(`<div class="safe-shade" style="left:0;right:0;bottom:0;height:${sa.b}px"></div>`);
  if (sa.l) parts.push(`<div class="safe-shade" style="left:0;top:${sa.t}px;bottom:${sa.b}px;width:${sa.l}px"></div>`);
  if (sa.r) parts.push(`<div class="safe-shade" style="right:0;top:${sa.t}px;bottom:${sa.b}px;width:${sa.r}px"></div>`);
  const isPhone = dev.kind === 'phone' || (dev.kind === 'fold' && s.which === 'cover');
  if (s.island) {
    parts.push(land
      ? `<div class="island" style="left:11px;top:50%;translate:0 -50%;width:37px;height:125px"></div>`
      : `<div class="island" style="top:11px;width:125px;height:37px"></div>`);
  }
  if (s.punch) parts.push(land ? `<div class="punch" style="left:14px;top:50%;translate:0 -50%"></div>` : `<div class="punch" style="top:14px"></div>`);
  if (s.crease) {
    parts.push(land
      ? `<div class="crease" style="top:0;bottom:0;left:50%;width:16px;translate:-50% 0"></div>`
      : `<div class="crease" style="left:0;right:0;top:50%;height:16px;translate:0 -50%;background:linear-gradient(180deg,transparent,rgba(0,0,0,.10),rgba(255,255,255,.18),rgba(0,0,0,.10),transparent)"></div>`);
  }
  if (!s.homeButton && (sa.b || isPhone)) {
    const w = isPhone ? (land ? 210 : 139) : 180;
    parts.push(`<div class="home-ind" style="bottom:8px;width:${w}px"></div>`);
  }
  // Status bar: phones only in portrait (iOS hides it in landscape); tablets and the open Duo always.
  const bars = '<i style="width:3px;height:5px"></i><i style="width:3px;height:7px"></i><i style="width:3px;height:9px"></i><i style="width:3px;height:11px"></i>';
  const batt = '<i style="width:24px;height:11px;border-radius:3px;margin-left:3px"></i>';
  if (isPhone && !land && sa.t >= 40) {
    const earW = (s.w - 125) / 2;
    parts.push(`<div class="status" style="height:${Math.min(sa.t, 54)}px;padding-top:${s.island ? 6 : 0}px">
      <span style="width:${earW}px;text-align:center">9:41</span><span class="icons" style="width:${earW}px;justify-content:center">${bars}${batt}</span></div>`);
  } else if (!isPhone) {
    parts.push(`<div class="status" style="height:24px;padding:0 20px;font-size:13px"><span>9:41 Mon Nov 30</span><span class="icons">${bars}${batt}</span></div>`);
  }
  slot.overlay.innerHTML = parts.join('');
}

// ---------- Mac window: breakpoint ruler and resize grips ----------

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
    const w = Math.round(Math.max(dev.minW, Math.min(3840, start.w + (dir !== 's' ? (ev.clientX - start.x) / sc : 0))));
    const hh = Math.round(Math.max(dev.minH, Math.min(2400, start.h + (dir !== 'e' ? (ev.clientY - start.y) / sc : 0))));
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
  c.append(h('span', { class: 'name' }, dev.name));
  if (dev.owner) c.append(h('span', { class: 'owner' }, `${dev.owner}'s`));
  if (whiches.length === 1) c.append(h('span', { class: 'sub' }, `${s.w} × ${s.h}`));

  if (mirrorOn()) {
    if (u.slots.includes(leader)) c.append(h('span', { class: 'chip role-chip', title: 'Your taps here play on every screen' }, 'Leading'));
    else if (u.slots.some((sl) => sl.drift)) c.append(h('button', { class: 'chip drift-chip', title: `This screen no longer matches the leader. Restart every screen together.${u.slots.find((x) => x.lastMiss)?.lastMiss ? `\n(${u.slots.find((x) => x.lastMiss).lastMiss})` : ''}`, onclick: resync }, 'Out of step: Resync'));
  }
  const errs = u.slots.reduce((a, sl) => a + sl.errors.length, 0);
  if (errs) c.append(h('button', { class: 'chip err-badge', title: 'Show errors from this screen', onclick: (e) => errorMenu(u, e.currentTarget) }, `${errs} error${errs > 1 ? 's' : ''}`));

  const acts = h('span', { class: 'acts' });
  if (dev.kind === 'fold') {
    const seg = h('span', { class: 'seg', role: 'radiogroup', 'aria-label': 'Duo screens' });
    for (const [k, label] of [['cover', 'Folded'], ['inner', 'Open'], ['both', 'Both']]) {
      seg.append(h('button', { role: 'radio', 'aria-checked': String((view.fold || 'both') === k), onclick: () => { view.fold = k; save(); render(); } }, label));
    }
    acts.append(seg);
  }
  if (!dev.resizable) acts.append(h('button', { title: 'Rotate (R)', 'aria-label': 'Rotate', html: ICONS.rotate, onclick: () => rotateView(view) }));
  if (dev.resizable) acts.append(h('button', { title: 'Window sizes', 'aria-label': 'Window sizes', html: ICONS.size, onclick: (e) => sizeMenu(u, e.currentTarget) }));
  acts.append(h('button', { title: 'Open this size in its own window', 'aria-label': 'Pop out', html: ICONS.pop, onclick: () => popOut(view) }));
  if (state.mode === 'many' && state.views.length > 1) {
    acts.append(h('button', { title: 'Remove', 'aria-label': 'Remove', html: ICONS.close, onclick: () => removeView(view) }));
  }
  c.append(acts);
}

function renderStatus(u) {
  const sl = u.slots;
  if (!sl.length) return;
  const loading = sl.some((s) => s.loading);
  const ms = sl.map((s) => s.loadMs).filter((x) => x != null);
  const routed = sl.find((s) => s.bridged && s.url);
  let text = '';
  if (loading) text = 'Loading';
  else if (routed) text = shortPath(routed.url);
  if (!loading && ms.length) text += `${text ? '   ' : ''}${Math.max(...ms)} ms`;
  const app = currentApp();
  if (!loading && EXT && !sl.some((s) => s.bridged) && sl.every((s) => s.loadMs != null && performance.now() - s.t0 > 4000)) {
    u.status.innerHTML = `${esc(text)}   <span class="warn">Mado's agent didn't start in this screen.</span>`;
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
  showNote(app.note && (currentSource() === 'live' || !app.sources.live) ? app.note : '');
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

function appIcon(app, size = 22) {
  const el = h('span', { class: 'app-icon', style: `width:${size}px;height:${size}px;background:${app.color || '#334'}` });
  if (app.icon) el.append(h('img', { src: app.icon, alt: '' }));
  else { el.textContent = (app.name || '?').slice(0, 1); el.style.color = '#fff'; }
  return el;
}

function renderChrome() {
  const app = currentApp();
  const src = currentSource();
  const icon = state.adhoc ? appIcon({ name: 'URL', color: '#2A3A73', icon: 'icons/mark.svg' }) : appIcon(app);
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
    if (!has) srcs.lastChild.style.opacity = '.45';
  }
  $('#src-dot').style.setProperty('--c', SRC_COLOR[src]);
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
  }, h('span', { class: 'sil', html: '<svg viewBox="0 0 24 34"><circle class="feat" cx="5" cy="24" r="2"/><circle class="feat" cx="12" cy="24" r="2"/><circle class="feat" cx="19" cy="24" r="2"/></svg>' }),
  h('span', { class: 'lbl' }, soloExtra ? DEVICES[soloD].short : 'More')));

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
    r.innerHTML = `<b>${esc(dev.name)}</b>&ensp;${sizes}&ensp;${dprs}&ensp;<span style="color:var(--text-3)">at ${pct}%</span>`;
  } else {
    r.innerHTML = `<b>${state.views.length} screens</b>${mirrorOn() ? '&ensp;<span style="color:var(--gold-soft)">Mirroring</span>' : ''}&ensp;<span style="color:var(--text-3)">${state.zoom === 'fit' ? `at ${Math.round(lastFit * 100)}%` : zoomLabel()}</span>`;
  }
}

function zoomLabel() {
  if (state.zoom === 'fit') return 'Fit';
  if (state.zoom === 'real') return 'Real';
  return `${Math.round(state.zoom * 100)}%`;
}

// Small device drawings for the shelf, in proportion to the real thing.
function silhouette(dev) {
  if (dev.kind === 'phone') return `<svg viewBox="0 0 18 34"><rect class="body" x="1" y="1" width="16" height="32" rx="4"/><rect class="glass" x="2.6" y="2.6" width="12.8" height="28.8" rx="2.8"/>${dev.island ? '<rect class="feat" x="6.5" y="4" width="5" height="1.6" rx=".8"/>' : ''}</svg>`;
  if (dev.kind === 'tablet') return `<svg viewBox="0 0 24 34"><rect class="body" x="1" y="1" width="22" height="32" rx="3"/><rect class="glass" x="2.8" y="2.8" width="18.4" height="28.4" rx="1.6"/><circle class="feat" cx="12" cy="4.4" r=".8"/></svg>`;
  if (dev.kind === 'fold') return `<svg viewBox="0 0 40 34"><rect class="body" x="1" y="9" width="13" height="24" rx="3"/><rect class="glass" x="2.4" y="10.4" width="10.2" height="21.2" rx="2"/><rect class="feat" x="5.5" y="11.6" width="4" height="1.3" rx=".6"/><rect class="body" x="17" y="12" width="22" height="21" rx="2.4"/><rect class="glass" x="18.4" y="13.4" width="19.2" height="18.2" rx="1.4"/><path class="body" d="M28 13v18" stroke-dasharray="1.6 1.4" stroke-width="1"/></svg>`;
  return `<svg viewBox="0 0 44 34"><rect class="body" x="5" y="5" width="34" height="23" rx="2"/><rect class="glass" x="6.6" y="6.6" width="30.8" height="19.8" rx="1"/><path class="body" d="M1.5 31.5h41l-2-3.5h-37z" stroke-linejoin="round"/></svg>`;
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
  const r = anchor.getBoundingClientRect();
  const mw = m.offsetWidth, mh = m.offsetHeight;
  let left = align === 'end' ? r.right - mw : align === 'center' ? r.left + r.width / 2 - mw / 2 : r.left;
  left = Math.max(8, Math.min(innerWidth - mw - 8, left));
  const top = above ? r.top - mh - 8 : r.bottom + 6;
  m.style.left = `${left}px`;
  m.style.top = `${Math.max(8, top)}px`;
  m.querySelector('.item')?.focus();
}
function closeMenu() { $('#menu').hidden = true; menuFor = null; }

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
  toast(state.mirror ? (mirrorOn() ? 'Mirror on. Tap any screen to lead.' : 'Mirror on. Add another device to use it.') : 'Mirror off');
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
      { label: 'Phone and iPad identity', desc: 'Apps see an iPhone or iPad, not a Mac. Applies on reload.', on: state.identity, run: () => { set({ identity: !state.identity }); reloadAll(); } },
      { label: 'Screens follow each other', desc: 'When Mirror is off: navigate on one, the rest go too', on: state.follow, run: () => set({ follow: !state.follow }) },
      { label: 'Scroll together', desc: 'When Mirror is off', on: state.scrollSync, run: () => set({ scrollSync: !state.scrollSync }) },
    ] : [{ label: 'Install the Mado extension', desc: 'Mirror, errors and phone identity, with no changes to your apps', run: showExtensionSheet }]),
    '-',
    { label: 'Reload when a new version ships', desc: 'Checks the live app every 30 seconds', on: state.watch, run: () => set({ watch: !state.watch }) },
    { label: 'Keyboard shortcuts', hint: '?', run: () => $('#keys-dialog').showModal() },
    { label: 'Reset Mado', desc: 'Back to the starting apps and layout', run: () => { if (confirm('Reset Mado to its starting apps and layout?')) resetAll(); } },
  ], { align: 'center', above: true });
}

function sizeMenu(u, anchor) {
  const view = u.view;
  const dev = DEVICES[view.d];
  const cur = screenOf(view);
  openMenu(anchor, [
    { head: 'Window size' },
    ...dev.presets?.map((p) => ({ label: p.label, hint: `${p.w} × ${p.h}`, on: cur.w === p.w && cur.h === p.h, run: () => { view.w = p.w; view.h = p.h; save(); render(); } })) || [],
    ...((currentApp().breakpoints || []).length ? ['-', { head: 'Just under each breakpoint' }] : []),
    ...(currentApp().breakpoints || []).map((b) => ({ label: `${b - 1} wide`, hint: `${b - 1} × ${cur.h}`, run: () => { view.w = b - 1; save(); render(); } })),
    '-', { label: 'Type a size', run: () => {
      const v = prompt('Width × height', `${cur.w} x ${cur.h}`);
      const m = v && v.match(/(\d+)\D+(\d+)/);
      if (m) { view.w = Math.max(dev.minW, +m[1]); view.h = Math.max(dev.minH, +m[2]); save(); render(); }
    } },
  ], { align: 'center', above: true });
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
    case 'ready':
      s.bridged = true;
      post(s, { type: 'mirror', on: mirrorOn() });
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
  for (const [, u] of units) u.slots.forEach((sl) => { sl.down.hidden = !isDown(); sl.down.innerHTML = isDown() ? downMessage() : ''; });
  if (cameUp) { reloadAll(); toast('It\'s up. Reloaded.'); }
  clearTimeout(retryTimer);
  if (!ok) retryTimer = setTimeout(() => probe(currentUrl()), 3000);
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
export function toast(msg) {
  const t = $('#toast');
  t.textContent = msg;
  t.hidden = false;
  t.classList.remove('show'); void t.offsetWidth; t.classList.add('show');
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => { t.hidden = true; }, 2600);
}

let noteTimer;
function showNote(text) {
  const n = $('#note');
  n.textContent = text;
  n.hidden = !text;
  clearTimeout(noteTimer);
  if (text) noteTimer = setTimeout(() => { n.hidden = true; }, 9000);
}

// ---------- Wiring ----------

$('#app-picker').addEventListener('click', (e) => appMenu(e.currentTarget));
$('#address').addEventListener('submit', (e) => { e.preventDefault(); const v = $('#url').value; $('#url').blur(); navigateTo(v); });
$('#url').addEventListener('focus', (e) => e.target.select());
$('#url').addEventListener('keydown', (e) => { if (e.key === 'Escape') { e.target.value = currentUrl(); e.target.blur(); } });
$('#reload').addEventListener('click', reloadAll);
$('#open-tab').addEventListener('click', () => currentUrl() && window.open(currentUrl(), '_blank'));
$('#copy-link').addEventListener('click', async () => {
  save();
  try { await navigator.clipboard.writeText(location.href); toast('Link to this view copied'); } catch { toast('Copy failed. The link is in the address bar.'); }
});
$('#settings').addEventListener('click', () => openAppsEditor(state.appId));
$('#empty-edit').addEventListener('click', () => openAppsEditor(state.appId, currentSource()));
document.querySelectorAll('.mode button').forEach((b) => b.addEventListener('click', () => setMode(b.dataset.mode)));
$('#rotate').addEventListener('click', rotateAll);
$('#mirror').addEventListener('click', toggleMirror);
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
  if (e.key === 'Escape') { closeMenu(); return; }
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
    if (v?.d === 'duo') { const order = ['cover', 'inner', 'both']; v.fold = order[(order.indexOf(v.fold || 'both') + 1) % 3]; save(); render(); }
  } else if (k === '?') $('#keys-dialog').showModal();
  else return;
  e.preventDefault();
});

new ResizeObserver(() => { if (!frozenScale) render({ animate: false }); }).observe($('#stage'));
window.addEventListener('mado:apps-changed', () => render());
// A pasted Mado link changes the hash: start fresh from it.
window.addEventListener('hashchange', () => location.reload());

{
  const want = new URLSearchParams(location.hash.slice(1)).get('set');
  const preset = SETS.find((x) => x.id === want);
  if (preset) applySet(preset);
}
render({ animate: false });
save();
{
  const app = currentApp();
  if (app.note && (currentSource() === 'live' || !app.sources.live)) showNote(app.note);
}

if ('serviceWorker' in navigator && location.protocol !== 'file:') {
  navigator.serviceWorker.register('sw.js').catch(() => {});
}
