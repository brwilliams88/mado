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
  var VERSION = '0.2.0';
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
    ios: 'Mozilla/5.0 (iPhone; CPU iPhone OS 26_1 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/26.1 Mobile/15E148 Safari/604.1',
    ipad: 'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/26.1 Safari/605.1.15',
    android: 'Mozilla/5.0 (Linux; Android 16; Pixel 10) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/142.0.0.0 Mobile Safari/537.36',
  };
  function defineNav(prop, val) { try { Object.defineProperty(Navigator.prototype, prop, { get: function () { return val; }, configurable: true }); } catch (e) { /* locked */ } }
  if (cfg.id && cfg.ua !== false) {
    var os = cfg.os || '';
    if (os === 'ios') { defineNav('userAgent', UA.ios); defineNav('platform', 'iPhone'); defineNav('vendor', 'Apple Computer, Inc.'); defineNav('maxTouchPoints', 5); }
    else if (os === 'ipados') { defineNav('userAgent', UA.ipad); defineNav('platform', 'MacIntel'); defineNav('vendor', 'Apple Computer, Inc.'); defineNav('maxTouchPoints', 5); }
    else if (os === 'android') { defineNav('userAgent', UA.android); defineNav('platform', 'Linux armv81'); defineNav('maxTouchPoints', 5); }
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
    try { window.dispatchEvent(new CustomEvent('mado:device', { detail: dev })); } catch (e) { /* ignore */ }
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

  function ready() {
    lastUrl = location.href;
    send('ready', { url: location.href, title: document.title, agent: VERSION, seed: seed });
    var t = document.querySelector('title');
    if (t) new MutationObserver(function () { send('title', { title: document.title }); }).observe(t, { childList: true, characterData: true, subtree: true });
  }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', ready); else ready();
})();
