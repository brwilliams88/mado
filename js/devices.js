// Device catalog. Sizes are CSS points in portrait (what the browser reports as the viewport
// for a full-screen web app). ppi and dpr drive "Real size" zoom. Safe areas are in points.
//
// iPhone Duo values are worked out from Apple's pixel specs at @3x (inner 1878x2670 at 430 ppi,
// cover 1398x2034 at 460 ppi). Check them on Aya's phone with measure.html and edit if they differ.

export const DEVICES = {
  iphone17pro: {
    name: 'iPhone 17 Pro', short: 'iPhone', owner: 'Blair', kind: 'phone',
    w: 402, h: 874, dpr: 3, ppi: 460, radius: 62, bezel: 11,
    safe: { p: { t: 62, r: 0, b: 34, l: 0 }, l: { t: 20, r: 62, b: 20, l: 62 } },
    island: true,
  },
  ipadmini: {
    name: 'iPad mini', short: 'iPad', owner: 'Kai', kind: 'tablet',
    w: 744, h: 1133, dpr: 2, ppi: 326, radius: 22, bezel: 20,
    safe: { p: { t: 24, r: 0, b: 20, l: 0 }, l: { t: 24, r: 0, b: 20, l: 0 } },
  },
  duo: {
    name: 'iPhone Duo', short: 'Duo', owner: 'Aya', kind: 'fold',
    // One device, two screens. Sizes match WebKit's published Safari 27.1 viewports for iPhone Duo:
    // outer 382 wide in portrait and 594 in landscape (iOS keeps an 84-point column for system controls on the
    // right that web pages can't draw into), inner 669 x 951. Verify on Aya's phone with measure.html.
    screens: {
      cover: { label: 'Folded', w: 466, h: 678, strip: 84, dpr: 3, ppi: 460, radius: 50, bezel: 11, island: true,
        safe: { p: { t: 59, r: 0, b: 34, l: 0 }, l: { t: 20, r: 0, b: 20, l: 59 } } },
      inner: { label: 'Open', w: 669, h: 951, dpr: 2.8, ppi: 430, radius: 34, bezel: 12, crease: true, defaultOrient: 'l',
        safe: { p: { t: 24, r: 0, b: 20, l: 0 }, l: { t: 24, r: 0, b: 20, l: 0 } } },
    },
    dpr: 3,
  },
  mac: {
    name: 'Mac', short: 'Mac', owner: 'Blair', kind: 'desktop',
    w: 1280, h: 800, dpr: 2, ppi: 254, resizable: true, minW: 320, minH: 400, maxW: 2560, maxH: 1300, frame: 'mac',
    presets: [
      { label: 'Small window', w: 1024, h: 700 },
      { label: 'MacBook Pro 14, half screen', w: 756, h: 746 },
      { label: 'MacBook Pro 14, maximized', w: 1512, h: 746 },
      { label: 'Studio Display, half', w: 1280, h: 1209 },
      { label: 'Studio Display, maximized', w: 2560, h: 1209 },
    ],
  },
  // Not on the shelf by default; reachable from "More".
  iphone17promax: { name: 'iPhone 17 Pro Max', short: 'Pro Max', kind: 'phone', w: 440, h: 956, dpr: 3, ppi: 460, radius: 62, bezel: 11, island: true,
    safe: { p: { t: 62, r: 0, b: 34, l: 0 }, l: { t: 20, r: 62, b: 20, l: 62 } } },
  iphoneair: { name: 'iPhone Air', short: 'Air', kind: 'phone', w: 420, h: 912, dpr: 3, ppi: 460, radius: 60, bezel: 10, island: true,
    safe: { p: { t: 68, r: 0, b: 34, l: 0 }, l: { t: 20, r: 68, b: 29, l: 68 } } },
  iphone16e: { name: 'iPhone 16e', short: '16e', kind: 'phone', w: 390, h: 844, dpr: 3, ppi: 460, radius: 47, bezel: 12,
    safe: { p: { t: 47, r: 0, b: 34, l: 0 }, l: { t: 0, r: 47, b: 21, l: 47 } } },
  iphonese: { name: 'iPhone SE', short: 'SE', kind: 'phone', w: 375, h: 667, dpr: 2, ppi: 326, radius: 4, bezel: 14, homeButton: true,
    safe: { p: { t: 20, r: 0, b: 0, l: 0 }, l: { t: 0, r: 0, b: 0, l: 0 } } },
  ipadair11: { name: 'iPad Air 11"', short: 'Air 11', kind: 'tablet', w: 820, h: 1180, dpr: 2, ppi: 264, radius: 18, bezel: 20,
    safe: { p: { t: 24, r: 0, b: 20, l: 0 }, l: { t: 24, r: 0, b: 20, l: 0 } } },
  ipadpro13: { name: 'iPad Pro 13"', short: 'Pro 13', kind: 'tablet', w: 1032, h: 1376, dpr: 2, ppi: 264, radius: 18, bezel: 18,
    safe: { p: { t: 24, r: 0, b: 20, l: 0 }, l: { t: 24, r: 0, b: 20, l: 0 } } },
  pixel10: { name: 'Pixel 10', short: 'Pixel', kind: 'phone', w: 412, h: 924, dpr: 2.625, ppi: 422, radius: 44, bezel: 10, punch: true,
    safe: { p: { t: 48, r: 0, b: 24, l: 0 }, l: { t: 0, r: 48, b: 24, l: 0 } } },
  // An 11.6-inch school Chromebook: 1366 × 768 at 135 ppi. Chrome's tabs and toolbar (70) and the ChromeOS shelf (48)
  // leave a maximized window 1366 × 650. The lid and keyboard are drawn to the same scale (1 point = 1/135 inch).
  chromebook: { name: 'School Chromebook', short: 'Chromebook', kind: 'desktop', frame: 'chromebook', w: 1366, h: 650, dpr: 1, ppi: 135,
    resizable: true, minW: 320, minH: 400, maxW: 1366, maxH: 650,
    presets: [
      { label: 'Maximized', w: 1366, h: 650 },
      { label: 'Snapped to half', w: 683, h: 650 },
      { label: 'Small window', w: 1024, h: 600 },
    ] },
};

// The computers windows are drawn in, to scale in points (CSS pixels). A window sits top-left on the display,
// under the menu bar, the way a maximized window does. The Mac window picks the MacBook Pro 14 when it fits
// on its display, otherwise the Studio Display.
//   display: the screen in points; menu: menu bar (Mac); top: window chrome above the page; bottom: shelf or Dock
//   bezel: lid or monitor border; deck: keyboard drawn below (pitch = key spacing in points); stand: monitor neck
export const FRAMES = {
  chromebook: {
    label: '11.6-inch Chromebook', display: { w: 1366, h: 768 }, menu: 0, top: 70, bottom: 48, bezel: { x: 84, t: 112, b: 100 }, lidR: 40, dispR: 0,
    body: '#2A2B2F', brand: 'chromebook', chrome: 'chrome', camera: true,
    deck: { pitch: 101, height: 150, rows: 'chromebook', color: '#2C2E32', key: '#17181B', legend: '#9EA2AA' },
  },
  macbook: {
    label: 'MacBook Pro 14', display: { w: 1512, h: 982 }, menu: 37, top: 121, bottom: 78, bezel: { x: 22, t: 26, b: 42 }, lidR: 24, dispR: 12,
    body: '#2D2E32', brand: 'MacBook Pro', chrome: 'mac', notch: { w: 190, h: 32 }, maxW: 1512, maxH: 746,
    deck: { pitch: 92, height: 120, rows: 'mac', color: '#323337', key: '#111214', legend: '#8F939B' },
  },
  studio: {
    label: 'Studio Display', display: { w: 2560, h: 1440 }, menu: 30, top: 121, bottom: 80, bezel: { x: 64, t: 64, b: 64 }, lidR: 30, dispR: 0,
    body: '#C9CBCF', edge: true, chrome: 'mac', camera: true, maxW: 2560, maxH: 1209,
    stand: { w: 520, h: 220 },
  },
};
// The Mac window: what sits above the page. Measured on Blair's Mac (Dec 4 2026): Chrome's tab strip 41,
// toolbar 47, bookmarks bar 33; an installed web app's title bar 38. Full screen keeps Chrome's bars, drops
// the Dock, and on a notched MacBook the menu bar's height stays black.
export const MAC_BARS = {
  'tab-bm': { label: 'Chrome tab with bookmarks bar', h: 121, parts: [41, 47, 33] },
  tab: { label: 'Chrome tab', h: 88, parts: [41, 47] },
  app: { label: 'Installed app', h: 38, parts: [38] },
  full: { label: 'Chrome full screen', h: 121, parts: [41, 47, 33], full: true },
};
export function macBars(F, bar = 'tab-bm') {
  if (!F || F.chrome !== 'mac' || F.bar) return F;
  const B = MAC_BARS[bar] || MAC_BARS['tab-bm'];
  const menu = B.full ? (F.notch ? F.menu : 0) : F.menu;
  const bottom = B.full ? 0 : F.bottom;
  return { ...F, bar: MAC_BARS[bar] ? bar : 'tab-bm', bars: B, menu, top: B.h, bottom, maxW: F.display.w, maxH: F.display.h - menu - B.h - bottom };
}
// Window sizes for the Mac: the display minus the menu bar, the browser's bars and the Dock.
export function macPresets(dev, bar) {
  if (dev.frame !== 'mac') return dev.presets || [];
  const one = (F, name) => {
    const G = macBars(F, bar);
    return [{ label: `${name}, ${MAC_BARS[G.bar].full ? 'full screen' : 'maximized'}`, w: G.maxW, h: G.maxH }, { label: `${name}, half`, w: Math.floor(G.maxW / 2), h: G.maxH }];
  };
  if (dev.macModel) return [...one(macFrame(dev.macModel), dev.macModel.name), { label: 'Small window', w: 1024, h: 700 }];
  return [{ label: 'Small window', w: 1024, h: 700 }, ...one(FRAMES.macbook, 'MacBook Pro 14'), ...one(FRAMES.studio, 'Studio Display')];
}
export function frameOf(dev, s, bar) {
  if (dev.frame === 'mac') {
    if (dev.macModel) return macBars(macFrame(dev.macModel), bar);
    const mb = macBars(FRAMES.macbook, bar);
    return s.w <= mb.maxW && s.h <= mb.maxH ? mb : macBars(FRAMES.studio, bar);
  }
  return FRAMES[dev.frame] || null;
}

// ---------- Models: each shelf device keeps its owner, but you can say which model it is ----------
// Sizes are CSS points in portrait, worked out from Apple's pixel specs. Models that share a screen are grouped,
// since a web app can't tell them apart. Settings > Devices picks one; "Custom size" takes any size.
const ISLAND_SAFE = (t) => ({ p: { t, r: 0, b: 34, l: 0 }, l: { t: 20, r: t, b: 20, l: t } });
const NOTCH_SAFE = (t) => ({ p: { t, r: 0, b: 34, l: 0 }, l: { t: 0, r: t, b: 21, l: t } });
const TABLET_SAFE = { p: { t: 24, r: 0, b: 20, l: 0 }, l: { t: 24, r: 0, b: 20, l: 0 } };
export const MODELS = {
  phone: [
    { id: 'pro-6.3', name: 'iPhone 18 Pro', also: 'iPhone 17 Pro, iPhone 17, iPhone 16 Pro', w: 402, h: 874, dpr: 3, ppi: 460, radius: 62, bezel: 11, island: true, safe: ISLAND_SAFE(62) },
    { id: 'pro-6.9', name: 'iPhone 18 Pro Max', also: 'iPhone 17 Pro Max, iPhone 16 Pro Max', w: 440, h: 956, dpr: 3, ppi: 460, radius: 62, bezel: 11, island: true, safe: ISLAND_SAFE(62) },
    { id: 'air', name: 'iPhone Air', also: '', w: 420, h: 912, dpr: 3, ppi: 460, radius: 60, bezel: 10, island: true, safe: { p: { t: 68, r: 0, b: 34, l: 0 }, l: { t: 20, r: 68, b: 29, l: 68 } } },
    { id: 'gen-6.1', name: 'iPhone 16', also: 'iPhone 15, iPhone 15 Pro, iPhone 14 Pro', w: 393, h: 852, dpr: 3, ppi: 460, radius: 55, bezel: 12, island: true, safe: ISLAND_SAFE(59) },
    { id: 'gen-6.7', name: 'iPhone 16 Plus', also: 'iPhone 15 Plus, iPhone 15 Pro Max, iPhone 14 Pro Max', w: 430, h: 932, dpr: 3, ppi: 460, radius: 55, bezel: 12, island: true, safe: ISLAND_SAFE(59) },
    { id: 'notch-6.1', name: 'iPhone 16e', also: 'iPhone 14, iPhone 13, iPhone 13 Pro, iPhone 12', w: 390, h: 844, dpr: 3, ppi: 460, radius: 47, bezel: 12, safe: NOTCH_SAFE(47) },
    { id: 'notch-6.7', name: 'iPhone 14 Plus', also: 'iPhone 13 Pro Max, iPhone 12 Pro Max', w: 428, h: 926, dpr: 3, ppi: 458, radius: 53, bezel: 12, safe: NOTCH_SAFE(47) },
    { id: 'mini', name: 'iPhone 13 mini', also: 'iPhone 12 mini', w: 375, h: 812, dpr: 3, ppi: 476, radius: 44, bezel: 12, safe: NOTCH_SAFE(50) },
    { id: 'se', name: 'iPhone SE', also: '2nd and 3rd generation', w: 375, h: 667, dpr: 2, ppi: 326, radius: 4, bezel: 14, homeButton: true, safe: { p: { t: 20, r: 0, b: 0, l: 0 }, l: { t: 0, r: 0, b: 0, l: 0 } } },
  ],
  tablet: [
    { id: 'mini-a17', name: 'iPad mini (A17 Pro)', also: 'iPad mini 6th generation', w: 744, h: 1133, dpr: 2, ppi: 326, radius: 22, bezel: 20, safe: TABLET_SAFE },
    { id: 'mini-5', name: 'iPad mini 5th generation', also: '', w: 768, h: 1024, dpr: 2, ppi: 326, radius: 4, bezel: 22, homeButton: true, safe: { p: { t: 24, r: 0, b: 0, l: 0 }, l: { t: 24, r: 0, b: 0, l: 0 } } },
    { id: 'air-11', name: 'iPad Air 11"', also: 'iPad (A16), iPad 10th generation', w: 820, h: 1180, dpr: 2, ppi: 264, radius: 18, bezel: 20, safe: TABLET_SAFE },
    { id: 'air-13', name: 'iPad Air 13"', also: '', w: 1024, h: 1366, dpr: 2, ppi: 264, radius: 18, bezel: 20, safe: TABLET_SAFE },
    { id: 'pro-11', name: 'iPad Pro 11"', also: 'M4 and later', w: 834, h: 1210, dpr: 2, ppi: 264, radius: 18, bezel: 18, safe: TABLET_SAFE },
    { id: 'pro-13', name: 'iPad Pro 13"', also: 'M4 and later', w: 1032, h: 1376, dpr: 2, ppi: 264, radius: 18, bezel: 18, safe: TABLET_SAFE },
    { id: 'ipad-9', name: 'iPad 9th generation', also: '', w: 810, h: 1080, dpr: 2, ppi: 264, radius: 4, bezel: 24, homeButton: true, safe: { p: { t: 24, r: 0, b: 0, l: 0 }, l: { t: 24, r: 0, b: 0, l: 0 } } },
  ],
  fold: [
    { id: 'duo', name: 'iPhone Duo', also: 'folded and open', fixed: true },
  ],
  // Macs: the display the window lives on. Laptops get a lid and keyboard, desktops a monitor and stand.
  mac: [
    { id: 'mbp14', name: 'MacBook Pro 14"', laptop: true, display: { w: 1512, h: 982 }, ppi: 254 },
    { id: 'mbp16', name: 'MacBook Pro 16"', laptop: true, display: { w: 1728, h: 1117 }, ppi: 254 },
    { id: 'mba13', name: 'MacBook Air 13"', laptop: true, display: { w: 1470, h: 956 }, ppi: 224 },
    { id: 'mba15', name: 'MacBook Air 15"', laptop: true, display: { w: 1710, h: 1112 }, ppi: 224 },
    { id: 'imac24', name: 'iMac 24"', laptop: false, display: { w: 2240, h: 1260 }, ppi: 218 },
    { id: 'studio', name: 'Studio Display', laptop: false, display: { w: 2560, h: 1440 }, ppi: 218 },
  ],
};
export const DEFAULT_MODEL = { iphone17pro: 'pro-6.3', ipadmini: 'mini-a17', duo: 'duo', mac: 'auto' };
// Every model name a spec covers, so Settings can list "iPhone 17 Pro" itself rather than its group.
export function modelNames(spec) {
  return [spec.name, ...(spec.also || '').split(', ').filter((n) => /^(iPhone|iPad)/.test(n))];
}
export function modelList(key) {
  const k = DEVICES[key]?.kind;
  return key === 'mac' ? MODELS.mac : k === 'fold' ? MODELS.fold : k === 'tablet' ? MODELS.tablet : MODELS.phone;
}

// Apply what Settings > Devices says to the shelf devices. prefs: { key: { model, owner, custom: { w, h, dpr } } }
const PRISTINE = structuredClone(Object.fromEntries(['iphone17pro', 'ipadmini', 'duo', 'mac'].map((k) => [k, DEVICES[k]])));
export function applyDevicePrefs(prefs = {}) {
  for (const key of Object.keys(PRISTINE)) {
    const base = structuredClone(PRISTINE[key]);
    const p = prefs[key] || {};
    let dev = base;
    if (key === 'mac') {
      const m = MODELS.mac.find((x) => x.id === p.model);
      if (m) {
        const F = macFrame(m);
        Object.assign(dev, { name: 'Mac', macModel: m, ppi: m.ppi, maxW: F.maxW, maxH: F.maxH,
          presets: [
            { label: `${m.name}, full`, w: F.maxW, h: F.maxH },
            { label: `${m.name}, half`, w: Math.floor(F.maxW / 2), h: F.maxH },
            { label: 'Small window', w: Math.min(1024, F.maxW), h: Math.min(700, F.maxH) },
          ] });
      }
    } else if (base.kind !== 'fold') {
      const m = p.model === 'custom' && p.custom?.w && p.custom?.h
        ? { name: base.kind === 'tablet' ? 'Custom tablet' : 'Custom phone', w: +p.custom.w, h: +p.custom.h, dpr: +p.custom.dpr || base.dpr, ppi: base.ppi, radius: base.radius, bezel: base.bezel, safe: base.safe, island: base.island }
        : modelList(key).find((x) => x.id === p.model);
      if (m) {
        for (const f of ['island', 'homeButton', 'punch']) delete dev[f];
        const { id, also, ...spec } = m;
        Object.assign(dev, structuredClone(spec));
        if (p.label && p.model !== 'custom') dev.name = p.label;
      }
    }
    if (p.owner !== undefined) dev.owner = p.owner;
    DEVICES[key] = dev;
  }
}

// A computer frame for a chosen Mac, drawn from the MacBook or Studio template at that display's size.
const macFrames = {};
function macFrame(m) {
  if (macFrames[m.id]) return macFrames[m.id];
  const t = m.laptop ? FRAMES.macbook : FRAMES.studio;
  const F = { ...t, label: m.name, display: { ...m.display }, brand: m.laptop ? (m.id.startsWith('mba') ? 'MacBook Air' : 'MacBook Pro') : t.brand };
  F.maxW = m.display.w;
  F.maxH = m.display.h - F.menu - F.top - F.bottom;
  return (macFrames[m.id] = F);
}

export const SHELF = ['iphone17pro', 'ipadmini', 'duo', 'mac'];
export const MORE = ['iphone17promax', 'iphoneair', 'iphone16e', 'iphonese', 'pixel10', 'ipadair11', 'ipadpro13', 'chromebook'];

// Ready-made groups of views. "Family check" is the standard pass before shipping a UI change.
export const SETS = [
  { id: 'family', label: 'Family check', hint: 'Your phone, Kai\'s iPad both ways, Aya\'s Duo, the Mac',
    views: [{ d: 'iphone17pro', o: 'p' }, { d: 'ipadmini', o: 'p' }, { d: 'ipadmini', o: 'l' }, { d: 'duo', fold: 'both' }, { d: 'mac', w: 1280, h: 746 }] },
  { id: 'phones', label: 'Every phone', hint: 'Small to large, plus Android',
    views: [{ d: 'iphonese', o: 'p' }, { d: 'iphone16e', o: 'p' }, { d: 'iphone17pro', o: 'p' }, { d: 'iphone17promax', o: 'p' }, { d: 'pixel10', o: 'p' }, { d: 'duo', fold: 'cover' }] },
  { id: 'landscape', label: 'Sideways', hint: 'Everything in landscape',
    views: [{ d: 'iphone17pro', o: 'l' }, { d: 'ipadmini', o: 'l' }, { d: 'duo', fold: 'inner', o: 'l' }] },
  { id: 'opened', label: 'Three ways to open', hint: 'Your phone as a Safari tab, a Home Screen app, and with a translucent status bar',
    views: [{ d: 'iphone17pro', o: 'p', m: 'safari' }, { d: 'iphone17pro', o: 'p', m: 'app' }, { d: 'iphone17pro', o: 'p', m: 'trans' }] },
  { id: 'classroom', label: 'Classroom', hint: 'What Kai\'s classmates might use',
    views: [{ d: 'chromebook', w: 1366, h: 650 }, { d: 'ipadair11', o: 'l' }, { d: 'iphone16e', o: 'p' }] },
];

// ---------- How the app is opened on an Apple phone or tablet ----------
// A web app sits differently on a real iPhone depending on how it was opened. Measured on a real iPhone 17 Pro
// (iOS 27.2, portrait, Dec 4 2026); every other model and landscape is worked out the same way from its
// status bar height ("from specs").
//   safari: a Safari tab. The page starts under the status bar and ends above Safari's toolbar zone. No safe areas.
//   app:    added to the Home Screen, status bar style default or black (or no tag). The page starts under the
//           status bar, which shows as a flat strip of the app's theme color. Safe area bottom only.
//   trans:  added to the Home Screen with black-translucent. The page runs under the status bar but ends a
//           status bar's height short of the bottom, leaving a dead strip there. Safe area top only.
export const OPEN_MODES = {
  safari: { label: 'Safari tab', short: 'Safari' },
  app: { label: 'Home Screen app', short: 'Home Screen' },
  trans: { label: 'Home Screen app, translucent status bar', short: 'Translucent' },
};
// Real measurements, by screen size. Built in: Blair's iPhone 17 Pro, portrait, Dec 4 2026 (iOS 27.2).
// More come from measure.html through Settings > Devices > Paste a measurement. Each row is the page's inner
// size and safe areas for one way of opening in one orientation.
const BUILT_IN = {
  '402x874': { at: '2026-12-04', os: 'iOS 27.2', rows: {
    'safari.p': { inner: { w: 402, h: 714 }, safe: { t: 0, r: 0, b: 0, l: 0 } },
    'app.p': { inner: { w: 402, h: 812 }, safe: { t: 0, r: 0, b: 34, l: 0 } },
    'trans.p': { inner: { w: 402, h: 812 }, safe: { t: 62, r: 0, b: 0, l: 0 } },
  } },
};
let pasted = {};
export function setMeasurements(m) { pasted = m || {}; }
export function sizeKey(w, h) { return `${Math.min(w, h)}x${Math.max(w, h)}`; }
// The measurement for this screen, way of opening and orientation, if there is one.
export function measurementOf(s, mode) {
  const key = sizeKey(s.w, s.h);
  for (const src of [pasted[key], BUILT_IN[key]]) {
    const row = src && src.rows && src.rows[`${mode}.${s.o}`];
    if (row) return { ...row, at: src.at, os: src.os, builtIn: src === BUILT_IN[key] };
  }
  return null;
}
export function measurementsList() {
  const out = [];
  for (const [key, m] of Object.entries(pasted)) out.push({ key, ...m, builtIn: false });
  for (const [key, m] of Object.entries(BUILT_IN)) if (!pasted[key]) out.push({ key, ...m, builtIn: true });
  return out;
}
// Turns lines copied from measure.html into measurements by screen size. Keeps the toolbar-at-rest reading
// for Safari (the smallest page), and the first full reading for each Home Screen way.
export function parseMeasurements(text) {
  const out = {};
  let n = 0;
  for (const raw of String(text).split(/\n|(?=MADO1 )/)) {
    const m = raw.trim().match(/^MADO1 (\{.*\})$/);
    if (!m) continue;
    let r;
    try { r = JSON.parse(m[1]); } catch { continue; }
    if (!r.screen || !r.inner || !r.safe || !OPEN_MODES[r.mode] || !/^[pl]$/.test(r.o)) continue;
    n++;
    const key = sizeKey(r.screen.w, r.screen.h);
    const box = (out[key] ||= { at: r.at, os: r.os || '', rows: {} });
    if (r.at > box.at) box.at = r.at;
    const k = `${r.mode}.${r.o}`;
    const cur = box.rows[k];
    const row = { inner: { w: +r.inner.w, h: +r.inner.h }, safe: { t: +r.safe.t || 0, r: +r.safe.r || 0, b: +r.safe.b || 0, l: +r.safe.l || 0 } };
    if (!cur || (r.mode === 'safari' && row.inner.h < cur.inner.h) || (r.mode !== 'safari' && row.inner.h > cur.inner.h)) box.rows[k] = row;
  }
  return { found: n, sizes: out };
}
export function hasOpenModes(dev, s) {
  if (!dev || dev.kind === 'desktop' || s.punch) return false; // Android has its own rules
  return true;
}
export function pageOf(dev, s, mode) {
  const page = specPage(dev, s, mode);
  const m = hasOpenModes(dev, s) && measurementOf(s, page.mode);
  if (!m || m.inner.h > s.h) return { ...page, measured: null };
  // A real reading: the page's height and safe areas come from the device. Where it sits follows the way it's
  // opened: a translucent app starts at the top, the others end where the spec puts their bottom edge.
  const h = m.inner.h;
  const measured = { at: m.at, os: m.os, builtIn: m.builtIn };
  if (page.mode === 'trans' || s.o === 'l') {
    return { ...page, y: 0, h, safe: m.safe, top: 0, bottom: s.h - h, bottomKind: s.h - h ? (page.mode === 'safari' ? 'safari' : 'dead') : '', measured };
  }
  if (page.mode === 'safari' && page.bottomKind === 'safari') {
    const top = page.top;
    return { ...page, y: top, h, safe: m.safe, top, bottom: Math.max(0, s.h - top - h), measured };
  }
  return { ...page, y: s.h - h, h, safe: m.safe, top: s.h - h, measured };
}
function specPage(dev, s, mode) {
  const W = s.w, H = s.h, sa = s.safe || { t: 0, r: 0, b: 0, l: 0 };
  const full = { mode, y: 0, h: H, safe: sa, top: 0, bottom: 0, bottomKind: '', standalone: mode !== 'safari' };
  if (!hasOpenModes(dev, s)) return { ...full, mode: 'app', standalone: false };
  const phoneLike = dev.kind === 'phone' || s.which === 'cover';
  // iPhones hide the status bar in landscape: keep the full-screen model there (from specs).
  if (phoneLike && s.o === 'l') return { ...full, safe: mode === 'safari' ? { t: 0, r: sa.r, b: 0, l: sa.l } : sa };
  const S = sa.t;                      // status bar height
  const none = { t: 0, r: 0, b: 0, l: 0 };
  if (mode === 'safari') {
    if (phoneLike) {
      const T = s.homeButton ? 44 : 98; // Safari's bottom toolbar zone (98 measured on the 17 Pro)
      return { mode, y: S, h: H - S - T, safe: none, top: S, bottom: T, bottomKind: 'safari', standalone: false };
    }
    const T = S + 50;                   // iPad Safari keeps its toolbar at the top (from specs)
    return { mode, y: T, h: H - T, safe: none, top: T, bottom: 0, bottomKind: '', topKind: 'safari', standalone: false };
  }
  if (mode === 'trans') {
    return { mode, y: 0, h: H - S, safe: { t: S, r: sa.r, b: 0, l: sa.l }, top: 0, bottom: S, bottomKind: 'dead', standalone: true };
  }
  return { mode: 'app', y: S, h: H - S, safe: { t: 0, r: sa.r, b: sa.b, l: sa.l }, top: S, bottom: 0, bottomKind: '', standalone: true };
}
// The Dynamic Island: 125 × 36, its top edge 14 down on the 17 Pro (status bar 62). The same rule fits the
// catalog: top = status bar - 48 (only the 62 case is measured).
export function islandBox(s) {
  if (!s.island) return null;
  const S = (s.safe && s.o === 'p') ? s.safe.t : 62;
  const top = Math.max(8, S - 48);
  return s.o === 'l' ? { x: top, y: (s.h - 125) / 2, w: 36, h: 125 } : { x: (s.w - 125) / 2, y: top, w: 125, h: 36 };
}

// Which screens a view shows. Only the Duo can show two.
export function screensOf(view) {
  const dev = DEVICES[view.d];
  if (dev && dev.kind === 'fold') {
    const f = view.fold || 'both';
    if (f === 'lab') return [foldState(view) === 'closed' ? 'cover' : 'inner'];
    return f === 'both' ? ['cover', 'inner'] : [f];
  }
  return [null];
}

// Fold lab: one running copy of the app on a Duo you can fold. Hinge angle in degrees:
// 180 is flat open, below that it's half-folded like a book, and at 15 or less it's closed on the outer screen.
export const HINGE_CLOSED = 15;
export const HINGE_FLAT = 175;
export function foldState(view) {
  const a = view.hinge ?? 180;
  return a <= HINGE_CLOSED ? 'closed' : a >= HINGE_FLAT ? 'flat' : 'book';
}

// Size of one screen in its orientation. The Duo keeps a separate orientation per screen:
// o for the cover (portrait by default), oi for the inner screen (landscape by default, like a book).
export function screenOf(view, which = null) {
  const dev = DEVICES[view.d];
  if (!dev) return null;
  if (dev.kind === 'fold') {
    const w = which || (view.fold === 'cover' ? 'cover' : 'inner');
    const s = dev.screens[w];
    const o = w === 'inner' ? (view.oi || s.defaultOrient) : (view.o || 'p');
    return withOrient({ ...s, dpr: s.dpr || dev.dpr, which: w }, o);
  }
  if (dev.resizable) {
    return { w: view.w || dev.w, h: view.h || dev.h, dpr: dev.dpr, ppi: dev.ppi, radius: 0, bezel: 0, safe: { t: 0, r: 0, b: 0, l: 0 }, o: 'l' };
  }
  return withOrient(dev, view.o || 'p');
}

function withOrient(s, o) {
  const land = o === 'l';
  // A control strip (Duo outer screen) always sits on the right and comes out of the page's width.
  const strip = s.strip || 0;
  return {
    ...s, o, strip,
    w: (land ? s.h : s.w) - strip,
    h: land ? s.w : s.h,
    safe: (s.safe && s.safe[o]) || { t: 0, r: 0, b: 0, l: 0 },
  };
}

// Points per inch on the device, used for "Real size" zoom.
export function ptPerInch(s) { return s.ppi / s.dpr; }
