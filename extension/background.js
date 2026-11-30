// Mado extension background: takes a snapshot of Mado's own window when the Mado page asks.
// Used for the Fold lab animation and, from v0.4, for screen reviews.
const MADO = [/^https:\/\/brwilliams88\.github\.io\/mado\//, /^https:\/\/mado\.brwilliams\.dev\//, /^http:\/\/(localhost|127\.0\.0\.1)(:\d+)?\//];

chrome.runtime.onMessage.addListener((msg, sender, reply) => {
  const url = sender.tab && sender.tab.url || '';
  if (!msg || msg.madoExt !== 1 || !MADO.some((re) => re.test(url))) return false;
  if (msg.type === 'capture') {
    chrome.tabs.captureVisibleTab(sender.tab.windowId, { format: 'png' })
      .then((dataUrl) => reply({ dataUrl }))
      .catch((err) => reply({ error: String(err && err.message || err) }));
    return true; // reply later
  }
  if (msg.type === 'reload') {
    // Re-read the extension's files from disk (unpacked installs), e.g. after Mado's files were replaced.
    reply({ ok: true, version: chrome.runtime.getManifest().version });
    setTimeout(() => chrome.runtime.reload(), 100);
    return false;
  }
  if (msg.type === 'version') { reply({ version: chrome.runtime.getManifest().version }); return false; }
  reply({ error: 'unknown request' });
  return false;
});
