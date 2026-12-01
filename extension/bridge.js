// Mado extension: relays requests from the Mado page (screenshots, reviews) to the background worker.
// Runs only in Mado's own top-level page, in the extension's isolated world.
window.addEventListener('message', (e) => {
  const d = e.data;
  if (e.source !== window || !d || d.madoExt !== 1 || d.dir !== 'to-ext') return;
  chrome.runtime.sendMessage(d, (resp) => {
    window.postMessage({ madoExt: 1, dir: 'from-ext', id: d.id, resp: resp || null }, location.origin);
  });
});
