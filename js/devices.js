// Device catalog. Sizes are CSS points in portrait (what the browser reports as the viewport
// for a full-screen web app). ppi and dpr drive "Real size" zoom. Safe areas are in points.
//
// iPhone Duo values are worked out from Apple's pixel specs at @3x (inner 1878x2670 at 430 ppi,
// cover 1398x2034 at 460 ppi). Check them on Aya's phone with measure.html and edit if they differ.

export const DEVICES = {
  iphone17pro: {
    name: 'iPhone 17 Pro', short: '17 Pro', owner: 'Blair', kind: 'phone',
    w: 402, h: 874, dpr: 3, ppi: 460, radius: 58, bezel: 11,
    safe: { p: { t: 62, r: 0, b: 34, l: 0 }, l: { t: 20, r: 62, b: 20, l: 62 } },
    island: true,
  },
  ipadmini: {
    name: 'iPad mini', short: 'iPad mini', owner: 'Kai', kind: 'tablet',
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
      { label: 'MacBook Pro 14, half screen', w: 756, h: 860 },
      { label: 'MacBook Pro 14, full', w: 1512, h: 860 },
      { label: 'Studio Display, half', w: 1280, h: 1300 },
      { label: 'Studio Display, full', w: 2560, h: 1300 },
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
    label: 'MacBook Pro 14', display: { w: 1512, h: 982 }, menu: 37, top: 30, bottom: 66, bezel: { x: 22, t: 26, b: 42 }, lidR: 24, dispR: 12,
    body: '#2D2E32', brand: 'MacBook Pro', chrome: 'mac', notch: { w: 190, h: 32 }, maxW: 1512, maxH: 860,
    deck: { pitch: 92, height: 120, rows: 'mac', color: '#323337', key: '#111214', legend: '#8F939B' },
  },
  studio: {
    label: 'Studio Display', display: { w: 2560, h: 1440 }, menu: 25, top: 30, bottom: 80, bezel: { x: 64, t: 64, b: 64 }, lidR: 30, dispR: 0,
    body: '#C9CBCF', edge: true, chrome: 'mac', camera: true, maxW: 2560, maxH: 1300,
    stand: { w: 520, h: 220 },
  },
};
export function frameOf(dev, s) {
  if (dev.frame === 'mac') return s.w <= FRAMES.macbook.maxW && s.h <= FRAMES.macbook.maxH ? FRAMES.macbook : FRAMES.studio;
  return FRAMES[dev.frame] || null;
}

export const SHELF = ['iphone17pro', 'ipadmini', 'duo', 'mac'];
export const MORE = ['iphone17promax', 'iphoneair', 'iphone16e', 'iphonese', 'pixel10', 'ipadair11', 'ipadpro13', 'chromebook'];

// Ready-made groups of views. "Family check" is the standard pass before shipping a UI change.
export const SETS = [
  { id: 'family', label: 'Family check', hint: 'Your phone, Kai\'s iPad both ways, Aya\'s Duo, the Mac',
    views: [{ d: 'iphone17pro', o: 'p' }, { d: 'ipadmini', o: 'p' }, { d: 'ipadmini', o: 'l' }, { d: 'duo', fold: 'both' }, { d: 'mac', w: 1280, h: 800 }] },
  { id: 'phones', label: 'Every phone', hint: 'Small to large, plus Android',
    views: [{ d: 'iphonese', o: 'p' }, { d: 'iphone16e', o: 'p' }, { d: 'iphone17pro', o: 'p' }, { d: 'iphone17promax', o: 'p' }, { d: 'pixel10', o: 'p' }, { d: 'duo', fold: 'cover' }] },
  { id: 'landscape', label: 'Sideways', hint: 'Everything in landscape',
    views: [{ d: 'iphone17pro', o: 'l' }, { d: 'ipadmini', o: 'l' }, { d: 'duo', fold: 'inner', o: 'l' }] },
  { id: 'classroom', label: 'Classroom', hint: 'What Kai\'s classmates might use',
    views: [{ d: 'chromebook', w: 1366, h: 650 }, { d: 'ipadair11', o: 'l' }, { d: 'iphone16e', o: 'p' }] },
];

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
