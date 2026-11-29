/*! mado-bridge.js v0.1.0. Lets an app talk to Mado, the device preview tool.
 *
 * Add one line to an app (safe in production: it does nothing unless the page is framed by Mado):
 *   <script src="https://brwilliams88.github.io/mado/mado-bridge.js" defer></script>
 *
 * What it gives you inside Mado:
 *   - Safe areas as CSS variables, since iframes can't fake env(safe-area-inset-*):
 *       padding-top: max(env(safe-area-inset-top), var(--mado-safe-top, 0px));
 *   - <html data-mado-device="duo" data-mado-screen="inner" data-mado-orientation="landscape">
 *     so you can build and test Duo-specific layouts, plus a "mado:device" event with the details.
 *   - Navigation sync across screens, scroll sync, reload, and JavaScript errors shown under each device.
 *
 * Extra allowed parent origins: <script src="mado-bridge.js" data-origins="https://mado.example.dev"></script>
 */
(function () {
  'use strict';
  if (window.top === window || window.__madoBridge) return;
  window.__madoBridge = true;

  var script = document.currentScript;
  var allowed = ['https://brwilliams88.github.io', 'https://mado.brwilliams.dev'];
  if (script && script.dataset.origins) allowed = allowed.concat(script.dataset.origins.split(/[\s,]+/).filter(Boolean));

  function isAllowed(o) {
    if (!o) return false;
    if (/^http:\/\/(localhost|127\.0\.0\.1|\[::1\])(:\d+)?$/.test(o)) return true;
    return allowed.indexOf(o) >= 0;
  }

  var parentOrigin = (location.ancestorOrigins && location.ancestorOrigins[0]) || '';
  if (!parentOrigin && document.referrer) { try { parentOrigin = new URL(document.referrer).origin; } catch (e) { /* no referrer */ } }
  if (!isAllowed(parentOrigin)) return;

  var root = document.documentElement;
  var muteScroll = 0;

  function send(type, data) {
    var msg = { mado: 1, type: type };
    for (var k in data) msg[k] = data[k];
    try { window.parent.postMessage(msg, parentOrigin); } catch (e) { /* parent gone */ }
  }

  // ---- messages from Mado ----
  window.addEventListener('message', function (e) {
    if (e.source !== window.parent || e.origin !== parentOrigin) return;
    var d = e.data;
    if (!d || d.mado !== 1) return;
    if (d.type === 'device') applyDevice(d.device);
    else if (d.type === 'navigate') navigate(d.url);
    else if (d.type === 'scroll') {
      muteScroll = Date.now() + 150;
      var se = document.scrollingElement || root;
      window.scrollTo(d.x * Math.max(0, se.scrollWidth - innerWidth), d.y * Math.max(0, se.scrollHeight - innerHeight));
    } else if (d.type === 'reload') location.reload();
  });

  function applyDevice(dev) {
    if (!dev) return;
    var s = dev.safe || {};
    root.style.setProperty('--mado-safe-top', (s.t || 0) + 'px');
    root.style.setProperty('--mado-safe-right', (s.r || 0) + 'px');
    root.style.setProperty('--mado-safe-bottom', (s.b || 0) + 'px');
    root.style.setProperty('--mado-safe-left', (s.l || 0) + 'px');
    root.dataset.madoDevice = dev.id || '';
    root.dataset.madoKind = dev.kind || '';
    root.dataset.madoOrientation = dev.orientation || '';
    if (dev.screen) root.dataset.madoScreen = dev.screen; else delete root.dataset.madoScreen;
    window.mado = { inMado: true, device: dev };
    window.dispatchEvent(new CustomEvent('mado:device', { detail: dev }));
  }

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

  // ---- what the app tells Mado ----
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
      var se = document.scrollingElement || root;
      var maxY = se.scrollHeight - innerHeight, maxX = se.scrollWidth - innerWidth;
      send('scroll', { x: maxX > 0 ? scrollX / maxX : 0, y: maxY > 0 ? scrollY / maxY : 0 });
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
    try { send('error', { message: Array.prototype.map.call(arguments, function (a) { return a && a.message ? a.message : typeof a === 'string' ? a : JSON.stringify(a); }).join(' ').slice(0, 500), where: 'console.error' }); } catch (e) { /* unserializable */ }
    return origError.apply(console, arguments);
  };

  function ready() {
    lastUrl = location.href;
    send('ready', { url: location.href, title: document.title, bridge: '0.1.0' });
    var t = document.querySelector('title');
    if (t) new MutationObserver(function () { send('title', { title: document.title }); }).observe(t, { childList: true, characterData: true, subtree: true });
  }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', ready); else ready();
})();
