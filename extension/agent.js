/*! Mado agent v0.2.0
 * Runs in the page's own JavaScript world at document_start, in every frame. It stays asleep unless the
 * frame is one of Mado's screens (Mado names each screen's frame "mado:{...}" and the frame's parent is Mado).
 * Your apps never need to include anything: the extension brings this in from outside.
 *
 * What it does inside a Mado screen:
 *  - Same "random" numbers on every screen: Math.random is replaced with a seeded generator, with a separate
 *    stream per place in the code that asks, so a layout that draws extra sparkles can't shift the questions.
 *  - Mirror: your taps, typing and pointer moves on the leading screen are sent to Mado and replayed on the
 *    matching element of every other screen.
 *  - Followers stay silent (media, Web Audio and speech are muted).
 *  - Reports route changes, title, errors and a fingerprint of the page text so Mado can spot a screen out of step.
 *  - Tells the app it's on a phone or iPad (user agent, platform, touch points) and sets --mado-safe-* variables.
 */
(function () {
  'use strict';
  var VERSION = '0.6.0';
  var MADO_ORIGINS = ['https://brwilliams88.github.io', 'https://mado.brwilliams.dev'];
  function madoOrigin(o) { return MADO_ORIGINS.indexOf(o) >= 0 || /^http:\/\/(localhost|127\.0\.0\.1|\[::1\])(:\d+)?$/.test(o); }

  // Top-level Mado page: just announce that the extension is here.
  if (window.top === window) {
    if (madoOrigin(location.origin)) {
      try { Object.defineProperty(window, '__madoExtension', { value: VERSION }); } catch (e) { /* already set */ }
    }
    return;
  }

  var cfg = null;
  try { if (typeof window.name === 'string' && window.name.indexOf('mado:') === 0) cfg = JSON.parse(window.name.slice(5)); } catch (e) { cfg = null; }
  if (!cfg) return;
  var parentOrigin = (location.ancestorOrigins && location.ancestorOrigins[0]) || '';
  if (!madoOrigin(parentOrigin) || window.parent !== window.top) return;
  if (window.__madoAgent) return;
  window.__madoAgent = VERSION;

  function docEl() { return document.documentElement; }
  // At document_start the <html> element may not exist yet; run fn as soon as it does.
  function whenRoot(fn) {
    if (document.documentElement) { fn(); return; }
    var mo = new MutationObserver(function () { if (document.documentElement) { mo.disconnect(); fn(); } });
    mo.observe(document, { childList: true });
  }
  var role = 'idle';        // 'leader' | 'follower' | 'idle'
  var mirror = !!cfg.m;
  var replaying = false;

  function send(type, data) {
    var msg = { mado: 1, type: type };
    if (data) for (var k in data) msg[k] = data[k];
    try { window.parent.postMessage(msg, parentOrigin); } catch (e) { /* parent gone */ }
  }

  // ---------- Same random numbers on every screen ----------
  var seed = (cfg.s >>> 0) || 1;
  var streams = Object.create(null);
  function hash(str) { var h = 2166136261 >>> 0; for (var i = 0; i < str.length; i++) { h ^= str.charCodeAt(i); h = Math.imul(h, 16777619); } return h >>> 0; }
  function mulberry(a) { return function () { a |= 0; a = (a + 0x6D2B79F5) | 0; var t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }
  var nativeRandom = Math.random;
  var limit = Error.stackTraceLimit;
  Math.random = function random() {
    var site = '';
    try {
      Error.stackTraceLimit = 10;
      var lines = (new Error().stack || '').split('\n').slice(2);
      // A replayed tap runs the app's handler from inside Mado's agent. Cut the stack where the agent starts,
      // so a follower's call site matches the leader's exactly.
      for (var i = 0; i < lines.length; i++) if (lines[i].indexOf('__mado') >= 0) { lines.length = i; break; }
      site = lines.slice(0, 7).join('|');
    } catch (e) { site = ''; } finally { Error.stackTraceLimit = limit; }
    var s = streams[site];
    if (!s) s = streams[site] = mulberry(hash(site) ^ seed);
    return s();
  };
  Math.random.toString = function () { return nativeRandom.toString(); };

  // ---------- Device identity ----------
  var UA = {
    ios: 'Mozilla/5.0 (iPhone; CPU iPhone OS 27_2 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/27.2 Mobile/15E148 Safari/604.1',
    ipad: 'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/27.2 Safari/605.1.15',
    android: 'Mozilla/5.0 (Linux; Android 16; Pixel 10) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/142.0.0.0 Mobile Safari/537.36',
  };
  function defineNav(prop, val) { try { Object.defineProperty(Navigator.prototype, prop, { get: function () { return val; }, configurable: true }); } catch (e) { /* locked */ } }
  if (cfg.id && cfg.ua !== false) {
    var os = cfg.os || '';
    if (os === 'ios') { defineNav('userAgent', UA.ios); defineNav('platform', 'iPhone'); defineNav('vendor', 'Apple Computer, Inc.'); defineNav('maxTouchPoints', 5); }
    else if (os === 'ipados') { defineNav('userAgent', UA.ipad); defineNav('platform', 'MacIntel'); defineNav('vendor', 'Apple Computer, Inc.'); defineNav('maxTouchPoints', 5); }
    else if (os === 'android') { defineNav('userAgent', UA.android); defineNav('platform', 'Linux armv81'); defineNav('maxTouchPoints', 5); }
    // Safari's own flag: true when the app was opened from the Home Screen, false in a Safari tab.
    if (os === 'ios' || os === 'ipados') {
      try { Object.defineProperty(Navigator.prototype, 'standalone', { get: function () { return !!media.standalone; }, configurable: true }); } catch (e) { /* locked */ }
    }
  }

  function applyDevice(dev) {
    if (!dev) return;
    var s = dev.safe || {};
    docEl().style.setProperty('--mado-safe-top', (s.t || 0) + 'px');
    docEl().style.setProperty('--mado-safe-right', (s.r || 0) + 'px');
    docEl().style.setProperty('--mado-safe-bottom', (s.b || 0) + 'px');
    docEl().style.setProperty('--mado-safe-left', (s.l || 0) + 'px');
    docEl().setAttribute('data-mado-device', dev.id || '');
    docEl().setAttribute('data-mado-orientation', dev.orientation || '');
    if (dev.screen) docEl().setAttribute('data-mado-screen', dev.screen); else docEl().removeAttribute('data-mado-screen');
    docEl().setAttribute('data-mado-posture', dev.posture || 'continuous');
    device = dev;
    setMedia(dev);
    if (checksOn) scheduleChecks(150);
    try { window.dispatchEvent(new CustomEvent('mado:device', { detail: dev })); } catch (e) { /* ignore */ }
  }

  // ---------- Media emulation: what this screen's CSS and matchMedia see ----------
  // A frame can't change env(safe-area-inset-*), (pointer), (hover), (device-posture) or the viewport
  // segments, and Chrome's own overrides apply to the whole Mado window at once. So the agent rewrites
  // them per screen, inside the app's own stylesheets, and keeps the originals to re-apply on every change.
  var media = { touch: false, posture: 'continuous', segs: null, segDir: '', safe: { t: 0, r: 0, b: 0, l: 0 }, standalone: !!(cfg.dev && cfg.dev.standalone) };
  var FEATURE = /\(\s*(device-posture|horizontal-viewport-segments|vertical-viewport-segments|any-pointer|pointer|any-hover|hover|display-mode)\s*(?::\s*([\w-]+))?\s*\)/g;
  var HAS_FEATURE = /\(\s*(device-posture|horizontal-viewport-segments|vertical-viewport-segments|any-pointer|pointer|any-hover|hover|display-mode)\b/;
  var HAS_ENV = /env\(\s*(safe-area-inset|viewport-segment)/;
  function featureValue(name, v) {
    var hSegs = media.segs && media.segDir === 'h' ? media.segs.length : 1;
    var vSegs = media.segs && media.segDir === 'v' ? media.segs.length : 1;
    switch (name) {
      case 'device-posture': return v ? v === media.posture : true;
      case 'horizontal-viewport-segments': return v ? +v === hSegs : true;
      case 'vertical-viewport-segments': return v ? +v === vSegs : true;
      case 'pointer': case 'any-pointer': return !v ? true : v === 'coarse' ? media.touch : v === 'fine' ? !media.touch : false;
      case 'hover': case 'any-hover': return !v ? !media.touch : v === 'hover' ? !media.touch : media.touch;
      // A Home Screen app reports standalone; a Safari tab (or a computer browser tab) reports browser.
      case 'display-mode': return !v ? true : v === (media.standalone ? 'standalone' : 'browser');
    }
    return null;
  }
  function rewriteQuery(q) {
    return q.replace(FEATURE, function (m, name, v) {
      var r = featureValue(name, v);
      return r == null ? m : r ? '(min-width: 0px)' : '(max-width: 0.001px)';
    });
  }
  function usesCover() {
    var m = document.querySelector('meta[name="viewport"]');
    return !!m && /viewport-fit\s*=\s*cover/i.test(m.content || '');
  }
  function rewriteValue(v) {
    var safe = usesCover() ? media.safe : { t: 0, r: 0, b: 0, l: 0 };
    v = v.replace(/env\(\s*safe-area-inset-(top|right|bottom|left)\s*(?:,[^()]*(?:\([^()]*\)[^()]*)*)?\)/g, function (m, side) {
      return (safe[side[0]] || 0) + 'px';
    });
    v = v.replace(/env\(\s*viewport-segment-(width|height|top|left|bottom|right)\s+(\d+)\s+(\d+)\s*\)/g, function (m, prop, x, y) {
      if (!media.segs) return m;
      var i = media.segDir === 'v' ? +y : +x;
      var s = media.segs[i];
      if (!s) return m;
      var val = { width: s.w, height: s.h, top: s.y, left: s.x, bottom: s.y + s.h, right: s.x + s.w }[prop];
      return val + 'px';
    });
    return v;
  }
  var origMedia = new WeakMap();
  var origDecls = new WeakMap();
  function splitDecls(text) {
    var out = [], depth = 0, cur = '';
    for (var i = 0; i < text.length; i++) {
      var c = text[i];
      if (c === '(') depth++; else if (c === ')') depth--;
      if (c === ';' && depth === 0) { out.push(cur); cur = ''; } else cur += c;
    }
    if (cur.trim()) out.push(cur);
    return out;
  }
  function fixStyle(style) {
    var list = origDecls.get(style);
    if (list === undefined) {
      list = null;
      var text = style.cssText || '';
      if (HAS_ENV.test(text)) {
        list = [];
        splitDecls(text).forEach(function (d) {
          var k = d.indexOf(':');
          if (k < 0) return;
          var prop = d.slice(0, k).trim(), val = d.slice(k + 1).trim(), pri = '';
          if (/!important\s*$/i.test(val)) { pri = 'important'; val = val.replace(/!important\s*$/i, '').trim(); }
          if (HAS_ENV.test(val)) list.push([prop, val, pri]);
        });
      }
      origDecls.set(style, list);
    }
    if (list) list.forEach(function (d) { try { style.setProperty(d[0], rewriteValue(d[1]), d[2]); } catch (e) { /* read-only */ } });
  }
  function walkRules(rules) {
    for (var i = 0; i < rules.length; i++) {
      var r = rules[i];
      if (r.media && typeof CSSMediaRule !== 'undefined' && r instanceof CSSMediaRule) {
        var o = origMedia.get(r);
        if (o === undefined) { o = HAS_FEATURE.test(r.media.mediaText) ? r.media.mediaText : null; origMedia.set(r, o); }
        if (o) { var n = rewriteQuery(o); if (r.media.mediaText !== n) r.media.mediaText = n; }
      }
      if (r.style) fixStyle(r.style);
      var kids = null;
      try { kids = r.cssRules; } catch (e) { kids = null; }
      if (kids && kids.length) walkRules(kids);
    }
  }
  function applyMedia() {
    var sheets = [].slice.call(document.styleSheets || []);
    if (document.adoptedStyleSheets) sheets = sheets.concat([].slice.call(document.adoptedStyleSheets));
    sheets.forEach(function (sh) {
      var rules = null;
      try { rules = sh.cssRules; } catch (e) { rules = null; } // cross-origin sheet: can't read, skip
      if (rules) walkRules(rules);
    });
    notifyQueries();
  }
  var mediaTimer = 0;
  function scheduleMedia() { if (!mediaTimer) mediaTimer = setTimeout(function () { mediaTimer = 0; applyMedia(); }, 30); }
  whenRoot(function () {
    new MutationObserver(function (list) {
      for (var i = 0; i < list.length; i++) {
        var added = list[i].addedNodes;
        for (var j = 0; j < added.length; j++) {
          var nn = added[j].nodeName;
          if (nn === 'STYLE' || nn === 'LINK') { scheduleMedia(); if (nn === 'LINK') added[j].addEventListener('load', scheduleMedia); return; }
        }
        if (list[i].target && list[i].target.nodeName === 'STYLE') { scheduleMedia(); return; }
      }
    }).observe(document.documentElement, { childList: true, subtree: true, characterData: true });
  });
  document.addEventListener('DOMContentLoaded', applyMedia);
  window.addEventListener('load', applyMedia);

  // matchMedia: queries about posture, segments, pointer or hover answer for this screen, and fire change events.
  var nativeMatchMedia = window.matchMedia.bind(window);
  var wrapped = [];
  window.matchMedia = function matchMedia(q) {
    q = String(q);
    if (!HAS_FEATURE.test(q)) return nativeMatchMedia(q);
    var listeners = [];
    var mql = {
      media: q, onchange: null,
      get matches() { return nativeMatchMedia(rewriteQuery(q)).matches; },
      addEventListener: function (t, f) { if (t === 'change' && f) listeners.push(f); },
      removeEventListener: function (t, f) { listeners = listeners.filter(function (x) { return x !== f; }); },
      addListener: function (f) { if (f) listeners.push(f); },
      removeListener: function (f) { listeners = listeners.filter(function (x) { return x !== f; }); },
      dispatchEvent: function () { return true; },
    };
    mql._last = mql.matches;
    mql._fire = function () {
      var now = mql.matches;
      if (now === mql._last) return;
      mql._last = now;
      var ev = { type: 'change', matches: now, media: q };
      listeners.slice().forEach(function (f) { try { f.call(mql, ev); } catch (e) { setTimeout(function () { throw e; }); } });
      if (typeof mql.onchange === 'function') try { mql.onchange(ev); } catch (e) { setTimeout(function () { throw e; }); }
    };
    wrapped.push(mql);
    return mql;
  };
  function notifyQueries() { wrapped.forEach(function (m) { m._fire(); }); }
  window.addEventListener('resize', function () { notifyQueries(); });

  // navigator.devicePosture and visualViewport.segments, per screen.
  var postureEvents = new EventTarget();
  var posture = {
    get type() { return media.posture; },
    onchange: null,
    addEventListener: function (t, f, o) { postureEvents.addEventListener(t, f, o); },
    removeEventListener: function (t, f, o) { postureEvents.removeEventListener(t, f, o); },
    dispatchEvent: function (e) { return postureEvents.dispatchEvent(e); },
  };
  try { Object.defineProperty(Navigator.prototype, 'devicePosture', { get: function () { return posture; }, configurable: true }); } catch (e) { /* locked */ }
  if (window.VisualViewport) {
    try {
      Object.defineProperty(VisualViewport.prototype, 'segments', {
        configurable: true,
        get: function () {
          if (!media.segs) return [new DOMRect(0, 0, innerWidth, innerHeight)];
          return media.segs.map(function (s) { return new DOMRect(s.x, s.y, s.w, s.h); });
        },
      });
    } catch (e) { /* locked */ }
  }

  function setMedia(dev) {
    var before = media.posture;
    media.touch = !!dev.touch;
    media.posture = dev.posture || 'continuous';
    media.segs = dev.segments && dev.segments.length > 1 ? dev.segments : null;
    media.segDir = dev.segDir || '';
    media.safe = dev.safe || { t: 0, r: 0, b: 0, l: 0 };
    media.standalone = !!dev.standalone;
    applyMedia();
    if (before !== media.posture) {
      var ev = new Event('change');
      postureEvents.dispatchEvent(ev);
      if (typeof posture.onchange === 'function') try { posture.onchange(ev); } catch (e) { setTimeout(function () { throw e; }); }
    }
  }

  whenRoot(function () { applyDevice(cfg.dev); });

  // When did the page last change? A follower waits for its page to settle the way the leader's had
  // before replaying a tap, so a tap can't land mid-animation and get dropped.
  var lastMut = performance.now();
  whenRoot(function () {
    new MutationObserver(function () { lastMut = performance.now(); })
      .observe(document.documentElement, { subtree: true, childList: true, attributes: true, characterData: true });
  });
  var DISCRETE = { pointerdown: 1, click: 1, dblclick: 1, contextmenu: 1, keydown: 1, input: 1, change: 1 };


  // ---------- Layout checks ----------
  // Measured, not guessed: each rule reads real boxes and styles on this screen after the page settles.
  var device = cfg.dev || null;
  var checksOn = !!cfg.c;
  var checkTimer = 0;
  var lastIssues = '';
  var INTERACTIVE = 'a[href],button,input:not([type=hidden]),select,textarea,summary,[role=button],[role=link],[role=tab],[role=checkbox],[role=switch],[role=menuitem],[tabindex]:not([tabindex="-1"])';
  function scheduleChecks(delay) {
    if (!checksOn) return;
    clearTimeout(checkTimer);
    checkTimer = setTimeout(function wait() {
      // Wait for the page to sit still for half a second, so animations don't cause false alarms.
      if (performance.now() - lastMut < 500) { checkTimer = setTimeout(wait, 250); return; }
      runChecks();
    }, delay == null ? 400 : delay);
  }
  function box(r) { return { x: Math.round(r.left), y: Math.round(r.top), w: Math.round(r.width), h: Math.round(r.height) }; }
  function label(el) {
    var t = (el.getAttribute && (el.getAttribute('aria-label') || el.getAttribute('alt') || el.getAttribute('title'))) || (el.innerText || el.value || '');
    t = String(t).replace(/\s+/g, ' ').trim();
    var tag = el.tagName.toLowerCase();
    return t ? '"' + t.slice(0, 40) + '"' : tag + (el.className && typeof el.className === 'string' ? '.' + el.className.trim().split(/\s+/)[0] : '');
  }
  function shown(el, r) {
    if (!r.width || !r.height) return false;
    var cs = getComputedStyle(el);
    if (cs.visibility === 'hidden' || cs.display === 'none' || +cs.opacity < 0.05) return false;
    return r.bottom > 0 && r.top < innerHeight && r.right > 0 && r.left < innerWidth;
  }
  function inScroller(el) {
    for (var n = el.parentElement; n && n !== document.body; n = n.parentElement) {
      var ox = getComputedStyle(n).overflowX;
      if (ox === 'auto' || ox === 'scroll') return true;
    }
    return false;
  }
  function fixedAncestor(el) {
    for (var n = el; n && n !== document.documentElement; n = n.parentElement) {
      var p = getComputedStyle(n).position;
      if (p === 'fixed' || p === 'sticky') return n;
    }
    return null;
  }
  function ownText(el) {
    for (var c = el.firstChild; c; c = c.nextSibling) if (c.nodeType === 3 && c.nodeValue.trim()) return true;
    return false;
  }
  function runChecks() {
    if (!document.body) return;
    var issues = [];
    var touch = device && device.kind !== 'desktop';
    var add = function (rule, sev, msg, el, r) { if (issues.length < 60) issues.push({ rule: rule, sev: sev, msg: msg, what: el ? label(el) : '', box: r ? box(r) : null }); };
    try {
      var se = document.scrollingElement || document.documentElement;
      var W = innerWidth, H = innerHeight;

      // Sideways scrolling
      var over = se.scrollWidth - W;
      if (over > 1) {
        var culprits = [];
        document.querySelectorAll('body *').forEach(function (el) {
          if (culprits.length > 2) return;
          var r = el.getBoundingClientRect();
          if (r.right > W + 1 && r.width && r.width <= se.scrollWidth && !inScroller(el)) {
            var pr = el.parentElement && el.parentElement.getBoundingClientRect();
            if (!pr || pr.right <= W + 1) culprits.push([el, r]);
          }
        });
        add('sideways', 'warn', 'The page scrolls sideways by ' + over + ' points', culprits[0] && culprits[0][0], culprits[0] && culprits[0][1]);
        culprits.slice(1).forEach(function (c) { add('sideways', 'warn', 'Wider than the screen', c[0], c[1]); });
      }

      var foldHits = [];
      var all = document.body.getElementsByTagName('*');
      for (var i = 0; i < all.length && i < 4000; i++) {
        var el = all[i];
        if (el.closest('svg') && el.tagName.toLowerCase() !== 'svg') continue;
        var r = el.getBoundingClientRect();
        if (!shown(el, r)) continue;
        var cs = getComputedStyle(el);
        var isCtl = el.matches(INTERACTIVE);
        var hasText = ownText(el);

        // Text cut off
        if (hasText && (cs.overflowX !== 'visible' || cs.overflowY !== 'visible')) {
          var clipX = el.scrollWidth > el.clientWidth + 1 && cs.overflowX !== 'visible' && cs.overflowX !== 'auto' && cs.overflowX !== 'scroll';
          var clipY = el.scrollHeight > el.clientHeight + 2 && cs.overflowY !== 'visible' && cs.overflowY !== 'auto' && cs.overflowY !== 'scroll';
          if (clipX || clipY) {
            var intended = cs.textOverflow === 'ellipsis' || cs.webkitLineClamp && cs.webkitLineClamp !== 'none';
            add('clipped', intended ? 'info' : 'warn', intended ? 'Text shortened with "…"' : 'Text is cut off', el, r);
          }
        }

        // Tiny text on a phone
        if (hasText && touch && parseFloat(cs.fontSize) < 11) add('tiny', 'info', 'Text smaller than 11 points (' + Math.round(parseFloat(cs.fontSize)) + ')', el, r);

        if (isCtl) {
          // Off the side of the screen
          if ((r.left < -1 || r.right > W + 1) && !inScroller(el)) add('offscreen', 'warn', 'Runs off the side of the screen', el, r);

          // Covered by something else (ignoring dialogs and sticky bars, which cover on purpose)
          var cx = r.left + r.width / 2, cy = r.top + r.height / 2;
          if (cx > 0 && cy > 0 && cx < W && cy < H) {
            var hit = document.elementFromPoint(cx, cy);
            if (hit && hit !== el && !el.contains(hit) && !hit.contains(el) && !fixedAncestor(hit)) add('covered', 'warn', 'Covered by another element', el, r);
          }

          // Small tap target
          if (touch && !(el.tagName === 'A' && cs.display === 'inline')) {
            var side = Math.min(r.width, r.height);
            if (side < 44 && r.width * r.height < 44 * 44) add('target', side < 32 ? 'warn' : 'info', 'Tap target ' + Math.round(r.width) + ' × ' + Math.round(r.height) + ' (aim for 44 × 44)', el, r);
          }
        }

        // Under the Dynamic Island, home bar or screen edge
        if (touch && device && (isCtl || hasText)) {
          var s = device.safe || {};
          var under = '';
          // The island only counts where it is over the page: in a Safari tab or a default Home Screen app
          // the page starts below the status bar, so nothing in it can be under the island.
          var ib = device.islandBox !== undefined ? device.islandBox : (device.island && device.orientation === 'portrait' ? { x: W / 2 - 63, y: 0, w: 126, h: 48 } : null);
          if (ib && r.top < ib.y + ib.h && r.bottom > ib.y && r.right > ib.x && r.left < ib.x + ib.w) under = 'the Dynamic Island';
          else if (s.t && r.top < s.t - 4 && isCtl) under = 'the status bar';
          else if (s.b && r.bottom > H - s.b + 4 && isCtl) under = 'the home bar';
          else if (s.l && r.left < s.l - 4 && isCtl) under = 'the camera side of the screen';
          if (under) add('system', isCtl ? 'warn' : 'info', (isCtl ? 'Control' : 'Text') + ' under ' + under, el, r);
        }

        // Across the fold (iPhone Duo inner screen)
        if (device && device.fold && (isCtl || hasText) && r.width < W * 0.95 && r.height < H * 0.95) {
          var f = device.fold;
          var crosses = f.dir === 'v' ? (r.left < f.at - 2 && r.right > f.at + 2) : (r.top < f.at - 2 && r.bottom > f.at + 2);
          if (crosses) foldHits.push(el);
        }

        // Broken image
        if (el.tagName === 'IMG' && el.complete && !el.naturalWidth && el.getAttribute('src')) add('image', 'warn', "Image didn't load", el, r);
      }
      // Group things on the fold by the panel that holds them, so one card is one note, not nine.
      if (foldHits.length) {
        var f2 = device.fold, folded = device.posture === 'folded';
        var crossesFold = function (n) {
          var q = n.getBoundingClientRect();
          return q.width < W * 0.95 && q.height < H * 0.95 && (f2.dir === 'v' ? (q.left < f2.at - 2 && q.right > f2.at + 2) : (q.top < f2.at - 2 && q.bottom > f2.at + 2));
        };
        var groups = new Map();
        foldHits.forEach(function (el) {
          var top = el;
          for (var n = el.parentElement; n && n !== document.body; n = n.parentElement) { if (crossesFold(n)) top = n; else break; }
          if (!groups.has(top)) groups.set(top, []);
          groups.get(top).push(el);
        });
        groups.forEach(function (items, top) {
          var ctl = items.some(function (x) { return x.matches(INTERACTIVE); });
          var what = items.length > 1 ? 'A panel with ' + items.length + ' items' : (ctl ? 'Control' : 'Text');
          add('fold', folded ? 'warn' : 'info', what + ' sits across the fold' + (folded ? ' while the phone is half-folded' : ''), items.length > 1 ? top : items[0], (items.length > 1 ? top : items[0]).getBoundingClientRect());
        });
      }
    } catch (e) {
      add('internal', 'info', 'Mado could not finish checking: ' + (e && e.message), null, null);
    }
    // Most serious first; keep the message small.
    issues.sort(function (a, b) { return (a.sev === 'warn' ? 0 : 1) - (b.sev === 'warn' ? 0 : 1); });
    var key = JSON.stringify(issues);
    if (key === lastIssues) return;
    lastIssues = key;
    send('issues', { list: issues, url: location.href });
  }
  whenRoot(function () {
    new MutationObserver(function () { if (checksOn) scheduleChecks(); })
      .observe(document.documentElement, { subtree: true, childList: true, attributes: true, characterData: true });
  });
  window.addEventListener('load', function () { scheduleChecks(600); });
  window.addEventListener('scroll', function () { scheduleChecks(300); }, { passive: true });
  window.addEventListener('resize', function () { scheduleChecks(300); });

  // ---------- Followers stay silent ----------
  var contexts = [];
  function quiet(c) { try { if (c.state !== 'closed') { var r = c.suspend(); if (r && r.catch) r.catch(function () {}); } } catch (e) { /* closed */ } }
  ['AudioContext', 'webkitAudioContext'].forEach(function (name) {
    var Orig = window[name];
    if (!Orig) return;
    var Wrapped = function () { var ctx = new (Function.prototype.bind.apply(Orig, [null].concat([].slice.call(arguments))))(); contexts.push(ctx); if (role === 'follower') quiet(ctx); return ctx; };
    Wrapped.prototype = Orig.prototype;
    window[name] = Wrapped;
  });
  var origResume = window.AudioContext && AudioContext.prototype.resume;
  if (origResume) AudioContext.prototype.resume = function () { return role === 'follower' ? Promise.resolve() : origResume.apply(this, arguments); };
  var mutedByMado = new Set();
  function hush(m) { if (!m.muted) { m.muted = true; mutedByMado.add(m); } }
  var origPlay = HTMLMediaElement.prototype.play;
  HTMLMediaElement.prototype.play = function () { if (role === 'follower') hush(this); return origPlay.apply(this, arguments); };
  if (window.speechSynthesis) {
    var origSpeak = speechSynthesis.speak.bind(speechSynthesis);
    speechSynthesis.speak = function (u) { if (role !== 'follower') origSpeak(u); };
  }
  function setRole(r) {
    role = r;
    if (docEl()) docEl().setAttribute('data-mado-role', r);
    if (r === 'follower') {
      contexts.forEach(quiet);
      document.querySelectorAll('audio,video').forEach(hush);
      try { speechSynthesis.cancel(); } catch (e) { /* none */ }
    } else if (r === 'leader') {
      mutedByMado.forEach(function (m) { m.muted = false; });
      mutedByMado.clear();
    }
  }

  // ---------- Finding the same element on another screen ----------
  function pathOf(el) {
    if (!el || el.nodeType !== 1) return null;
    var parts = [];
    var n = el;
    while (n && n.nodeType === 1 && n !== document.documentElement) {
      if (n.id && /^[A-Za-z][\w-]*$/.test(n.id) && document.querySelectorAll('#' + n.id).length === 1) { parts.unshift('#' + n.id); break; }
      var i = 1, s = n;
      while ((s = s.previousElementSibling)) if (s.tagName === n.tagName) i++;
      parts.unshift(n.tagName.toLowerCase() + ':nth-of-type(' + i + ')');
      n = n.parentElement;
    }
    return parts.join('>');
  }
  function textOf(el) { return ((el && (el.innerText || el.value || el.getAttribute && (el.getAttribute('aria-label') || el.getAttribute('title')))) || '').replace(/\s+/g, ' ').trim().slice(0, 60); }
  function describe(el) {
    return { path: pathOf(el), tag: el && el.tagName ? el.tagName.toLowerCase() : '', text: textOf(el) };
  }
  function resolve(t) {
    if (!t) return null;
    if (t.path === 'document') return document.documentElement;
    var el = null;
    try { el = t.path ? document.querySelector(t.path) : null; } catch (e) { el = null; }
    if (el && (!t.text || textOf(el) === t.text)) return el;
    // The structure differs on this screen: fall back to the same kind of element with the same words.
    if (t.text && t.tag) {
      var all = document.getElementsByTagName(t.tag);
      for (var i = 0; i < all.length; i++) if (textOf(all[i]) === t.text) return all[i];
    }
    return el;
  }

  // ---------- Recording on the leader ----------
  var lastMove = 0;
  var pending = null;
  function rec(e, extra) {
    var el = e.target && e.target.nodeType === 1 ? e.target : document.documentElement;
    var r = el.getBoundingClientRect();
    var ev = { kind: e.type, t: describe(el) };
    if ('clientX' in e) {
      ev.fx = r.width ? (e.clientX - r.left) / r.width : 0.5;
      ev.fy = r.height ? (e.clientY - r.top) / r.height : 0.5;
      ev.button = e.button; ev.buttons = e.buttons; ev.pointerType = 'touch'; ev.detail = e.detail;
      ev.vx = innerWidth ? e.clientX / innerWidth : 0; ev.vy = innerHeight ? e.clientY / innerHeight : 0;
    }
    if (extra) for (var k in extra) ev[k] = extra[k];
    if (DISCRETE[ev.kind]) ev.quiet = Math.round(performance.now() - lastMut);
    send('input', { ev: ev });
  }
  function claim(e) {
    if (!e.isTrusted || replaying) return false;
    if (role !== 'leader') { setRole('leader'); send('lead'); }
    return mirror;
  }
  ['pointerdown', 'pointerup', 'click', 'dblclick', 'contextmenu'].forEach(function (type) {
    window.addEventListener(type, function (e) {
      if (type === 'pointerdown' ? !claim(e) : (!e.isTrusted || replaying || role !== 'leader' || !mirror)) return;
      rec(e);
    }, true);
  });
  window.addEventListener('pointermove', function (e) {
    if (!e.isTrusted || replaying || role !== 'leader' || !mirror) return;
    var now = performance.now();
    if (now - lastMove < 33) { pending = e; return; }
    lastMove = now;
    pending = null;
    rec(e);
  }, true);
  setInterval(function () { if (pending && role === 'leader') { rec(pending); pending = null; lastMove = performance.now(); } }, 40);
  ['keydown', 'keyup'].forEach(function (type) {
    window.addEventListener(type, function (e) {
      if (type === 'keydown' ? !claim(e) : (!e.isTrusted || replaying || role !== 'leader' || !mirror)) return;
      rec(e, { key: e.key, code: e.code, shift: e.shiftKey, alt: e.altKey, ctrl: e.ctrlKey, meta: e.metaKey, repeat: e.repeat });
    }, true);
  });
  ['input', 'change'].forEach(function (type) {
    window.addEventListener(type, function (e) {
      if (!e.isTrusted || replaying || role !== 'leader' || !mirror) return;
      var el = e.target;
      rec(e, { value: el && 'value' in el ? el.value : undefined, checked: el && 'checked' in el ? el.checked : undefined });
    }, true);
  });

  // ---------- Replaying on followers ----------
  function setValue(el, v) {
    var proto = el instanceof HTMLTextAreaElement ? HTMLTextAreaElement.prototype : el instanceof HTMLSelectElement ? HTMLSelectElement.prototype : HTMLInputElement.prototype;
    var d = Object.getOwnPropertyDescriptor(proto, 'value');
    if (d && d.set) d.set.call(el, v); else el.value = v;
  }
  function replay(ev) { return __madoReplay(ev); }
  function __madoReplay(ev) {
    var el = resolve(ev.t);
    if (!el) { send('missed', { kind: ev.kind, text: ev.t && ev.t.text }); return; }
    replaying = true;
    try {
      var r = el.getBoundingClientRect();
      var x = r.left + (ev.fx == null ? 0.5 : ev.fx) * r.width;
      var y = r.top + (ev.fy == null ? 0.5 : ev.fy) * r.height;
      if (ev.t.path === 'document' || el === document.documentElement) { x = ev.vx * innerWidth; y = ev.vy * innerHeight; }
      var base = { bubbles: true, cancelable: true, composed: true, clientX: x, clientY: y, screenX: x, screenY: y, button: ev.button || 0, buttons: ev.buttons || 0, view: window, detail: ev.detail || (ev.kind === 'dblclick' ? 2 : 1) };
      var pbase = Object.assign({ pointerId: 1, pointerType: 'touch', isPrimary: true, width: 20, height: 20, pressure: ev.kind === 'pointerup' ? 0 : 0.5 }, base);
      switch (ev.kind) {
        case 'pointerdown':
          el.dispatchEvent(new PointerEvent('pointerdown', pbase));
          el.dispatchEvent(new MouseEvent('mousedown', base));
          if (el.focus && /^(input|textarea|select|button|a)$/.test(ev.t.tag)) el.focus({ preventScroll: true });
          break;
        case 'pointerup':
          el.dispatchEvent(new PointerEvent('pointerup', pbase));
          el.dispatchEvent(new MouseEvent('mouseup', base));
          break;
        case 'pointermove':
          el.dispatchEvent(new PointerEvent('pointermove', pbase));
          el.dispatchEvent(new MouseEvent('mousemove', base));
          break;
        case 'click': case 'dblclick': case 'contextmenu':
          el.dispatchEvent(new MouseEvent(ev.kind, base));
          break;
        case 'keydown': case 'keyup':
          var target = document.activeElement && document.activeElement !== document.body ? document.activeElement : el;
          target.dispatchEvent(new KeyboardEvent(ev.kind, { bubbles: true, cancelable: true, key: ev.key, code: ev.code, shiftKey: ev.shift, altKey: ev.alt, ctrlKey: ev.ctrl, metaKey: ev.meta, repeat: ev.repeat }));
          break;
        case 'input': case 'change':
          if (ev.value !== undefined && 'value' in el) setValue(el, ev.value);
          if (ev.checked !== undefined && 'checked' in el) el.checked = ev.checked;
          el.dispatchEvent(new Event(ev.kind, { bubbles: true }));
          break;
      }
    } catch (e) {
      send('missed', { kind: ev.kind, text: String(e && e.message || e) });
    } finally {
      replaying = false;
    }
  }

  // ---------- Keeping replays in order and in step ----------
  var queue = [];
  var waitingSince = 0;
  var pumpTimer = 0;
  // Is this element ready to take the tap the way it did on the leader?
  function readyFor(ev) {
    var el = resolve(ev.t);
    if (!el) return false;
    if (el.disabled || el.getAttribute && el.getAttribute('aria-disabled') === 'true' || el.closest && el.closest('[inert]')) return false;
    if ('fx' in ev && el !== document.documentElement) {
      var r = el.getBoundingClientRect();
      if (!r.width || !r.height) return false;
      var x = r.left + ev.fx * r.width, y = r.top + ev.fy * r.height;
      if (x < 0 || y < 0 || x > innerWidth || y > innerHeight) return true; // off screen here: tap it anyway
      var hit = document.elementFromPoint(x, y);
      if (!hit || !(hit === el || el.contains(hit) || hit.contains(el))) return false;
    }
    return true;
  }
  function enqueue(ev) {
    var last = queue[queue.length - 1];
    if (ev.kind === 'pointermove' && last && last.kind === 'pointermove') queue[queue.length - 1] = ev;
    else queue.push(ev);
    if (!pumpTimer) pump();
  }
  function pump() {
    pumpTimer = 0;
    while (queue.length) {
      var ev = queue[0];
      if (ev.quiet != null) {
        // Wait (up to 3 s) until the target is there, uncovered and enabled, and the page has settled
        // about as long as the leader's had. Then tap. Later taps queue behind it, in order.
        var now = performance.now();
        if (!waitingSince) waitingSince = now;
        var ready = readyFor(ev) && now - lastMut >= Math.min(ev.quiet, 600);
        if (!ready && now - waitingSince < 3000) { pumpTimer = setTimeout(pump, 30); return; }
        waitingSince = 0;
      }
      queue.shift();
      __madoReplay(ev);
    }
  }

  // ---------- Messages from Mado ----------
  var muteScroll = 0;
  window.addEventListener('message', function __madoOnMessage(e) {
    if (e.source !== window.parent || e.origin !== parentOrigin) return;
    var d = e.data;
    if (!d || d.mado !== 1) return;
    switch (d.type) {
      case 'device': applyDevice(d.device); break;
      case 'role': setRole(d.role); if (d.role !== 'follower') { queue.length = 0; waitingSince = 0; clearTimeout(pumpTimer); pumpTimer = 0; } break;
      case 'mirror': mirror = !!d.on; break;
      case 'checks': checksOn = !!d.on; lastIssues = ''; if (checksOn) scheduleChecks(50); else send('issues', { list: [], url: location.href }); break;
      case 'replay': if (role !== 'leader') enqueue(d.ev); break;
      case 'navigate': navigate(d.url); break;
      case 'scroll':
        muteScroll = Date.now() + 150;
        var se = document.scrollingElement || docEl();
        window.scrollTo(d.x * Math.max(0, se.scrollWidth - innerWidth), d.y * Math.max(0, se.scrollHeight - innerHeight));
        break;
      case 'reload': location.reload(); break;
      case 'fingerprint': send('fingerprint', { id: d.id, fp: fingerprint(), url: location.href }); break;
    }
  });

  function navigate(url) {
    if (!url || url === location.href) return;
    var next;
    try { next = new URL(url, location.href); } catch (e) { return; }
    if (next.origin !== location.origin) { location.href = next.href; return; }
    if (next.pathname === location.pathname && next.search === location.search) { location.hash = next.hash; return; }
    history.pushState(history.state, '', next.href);
    window.dispatchEvent(new PopStateEvent('popstate', { state: history.state }));
    report();
  }

  // A short summary of what the page says, ignoring layout. Matching screens give matching fingerprints.
  function fingerprint() {
    var b = document.body;
    if (!b) return '';
    var w = document.createTreeWalker(b, NodeFilter.SHOW_TEXT, { acceptNode: function (n) { var p = n.parentNode && n.parentNode.nodeName; return p === 'SCRIPT' || p === 'STYLE' || p === 'NOSCRIPT' || p === 'TEMPLATE' ? NodeFilter.FILTER_REJECT : NodeFilter.FILTER_ACCEPT; } });
    var out = '', n;
    while ((n = w.nextNode()) && out.length < 20000) out += n.nodeValue + ' ';
    return location.pathname + location.hash + '|' + hash(out.replace(/\s+/g, ' ').trim()).toString(36);
  }

  // ---------- Reports to Mado ----------
  var lastUrl = '';
  function report() {
    if (location.href === lastUrl) return;
    lastUrl = location.href;
    send('route', { url: location.href, title: document.title });
  }
  ['pushState', 'replaceState'].forEach(function (fn) {
    var orig = history[fn];
    history[fn] = function () { var r = orig.apply(this, arguments); setTimeout(report, 0); return r; };
  });
  window.addEventListener('popstate', report);
  window.addEventListener('hashchange', report);

  var scrollTimer = 0;
  window.addEventListener('scroll', function () {
    if (Date.now() < muteScroll || scrollTimer) return;
    scrollTimer = setTimeout(function () {
      scrollTimer = 0;
      var se = document.scrollingElement || docEl();
      var maxY = se.scrollHeight - innerHeight, maxX = se.scrollWidth - innerWidth;
      send('scroll', { x: maxX > 0 ? scrollX / maxX : 0, y: maxY > 0 ? scrollY / maxY : 0, leader: role === 'leader' });
    }, 50);
  }, { passive: true });

  window.addEventListener('error', function (e) {
    send('error', { message: e.message || String(e.error || 'Error'), where: e.filename ? e.filename.split('/').pop() + ':' + e.lineno : '' });
  });
  window.addEventListener('unhandledrejection', function (e) {
    var r = e.reason;
    send('error', { message: 'Unhandled promise: ' + (r && r.message ? r.message : String(r)), where: '' });
  });
  var origError = console.error;
  console.error = function () {
    try {
      send('error', { message: [].map.call(arguments, function (a) { return a && a.message ? a.message : typeof a === 'string' ? a : JSON.stringify(a); }).join(' ').slice(0, 500), where: 'console.error' });
    } catch (e) { /* unserializable */ }
    return origError.apply(console, arguments);
  };

  // The app's own icon, so Mado can show it without anyone typing a URL: the biggest apple-touch-icon or icon
  // the page declares (Apps Script's setFaviconUrl lands here too).
  function bestIcon() {
    var best = null, bestSize = -1;
    var links = document.querySelectorAll('link[rel~="icon"], link[rel~="apple-touch-icon"], link[rel="shortcut icon"]');
    for (var i = 0; i < links.length; i++) {
      var l = links[i];
      if (!l.href || /^data:image\/x-icon/.test(l.href)) continue;
      var m = /(\d+)x\d+/.exec(l.getAttribute('sizes') || '');
      var size = m ? +m[1] : (/apple-touch-icon/.test(l.rel) ? 180 : 32);
      if (/\.svg(\?|$)/i.test(l.href)) size = Math.max(size, 512);
      if (size > bestSize) { best = l.href; bestSize = size; }
    }
    return best;
  }
  window.addEventListener('load', function () { var ic = bestIcon(); if (ic) send('icon', { icon: ic }); });

  // What the page says about how it should look on an iPhone: its status bar style, whether it's set up as a
  // Home Screen app, and its theme color. Mado uses this to open it the way the real phone would.
  // Only the top page of the screen reports, and only these few public tags.
  function metaContent(name) { var m = document.querySelector('meta[name="' + name + '"]'); return m ? (m.getAttribute('content') || '').trim() : ''; }
  function pageMeta(cb) {
    var out = {
      style: metaContent('apple-mobile-web-app-status-bar-style').toLowerCase(),
      capable: /^yes$/i.test(metaContent('apple-mobile-web-app-capable')) || /^yes$/i.test(metaContent('mobile-web-app-capable')),
      theme: '', bg: '', display: '',
    };
    var themes = document.querySelectorAll('meta[name="theme-color"]');
    for (var i = 0; i < themes.length; i++) {
      var med = themes[i].getAttribute('media');
      if (!med || window.matchMedia(med).matches) { out.theme = themes[i].getAttribute('content') || ''; break; }
    }
    try { var b = document.body && getComputedStyle(document.body).backgroundColor; if (b && !/rgba\(0, 0, 0, 0\)|transparent/.test(b)) out.bg = b; } catch (e) { /* ignore */ }
    if (!out.bg) try { var hb = getComputedStyle(docEl()).backgroundColor; if (hb && !/rgba\(0, 0, 0, 0\)|transparent/.test(hb)) out.bg = hb; } catch (e) { /* ignore */ }
    var link = document.querySelector('link[rel="manifest"]');
    if (!link || !link.href) return cb(out);
    var done = false;
    var t = setTimeout(function () { if (!done) { done = true; cb(out); } }, 2500);
    fetch(link.href, { credentials: link.crossOrigin === 'use-credentials' ? 'include' : 'same-origin' }).then(function (r) { return r.ok ? r.json() : null; }).then(function (m) {
      if (done) return;
      done = true; clearTimeout(t);
      if (m) {
        out.display = String(m.display || '');
        if (/^(standalone|fullscreen|minimal-ui)$/.test(out.display)) out.capable = true;
        if (!out.theme && m.theme_color) out.theme = String(m.theme_color);
        if (!out.bg && m.background_color) out.bg = String(m.background_color);
      }
      cb(out);
    }).catch(function () { if (!done) { done = true; clearTimeout(t); cb(out); } });
  }
  window.addEventListener('load', function () { pageMeta(function (m) { send('meta', { meta: m }); }); });
  function ready() {
    lastUrl = location.href;
    send('ready', { url: location.href, title: document.title, agent: VERSION, seed: seed, icon: bestIcon() });
    var t = document.querySelector('title');
    if (t) new MutationObserver(function () { send('title', { title: document.title }); }).observe(t, { childList: true, characterData: true, subtree: true });
  }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', ready); else ready();
})();
