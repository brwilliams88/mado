// Mado extension background: takes a snapshot of Mado's own window when the Mado page asks,
// and carries screen reviews to Blair's review service (mado-review on Cloudflare).
// The review service sits behind Cloudflare Access, so requests go from here with the sign-in cookie;
// the Anthropic key stays on Cloudflare and never reaches the browser.
const REVIEW = 'https://mado-review.brwilliams88.workers.dev';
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
  if (msg.type === 'review' || msg.type === 'review-ping') {
    const post = msg.type === 'review';
    fetch(`${REVIEW}${post ? '/review' : '/ping'}`, {
      method: post ? 'POST' : 'GET',
      credentials: 'include',
      redirect: 'manual', // not signed in: Access answers with a redirect to its sign-in page
      headers: post ? { 'content-type': 'application/json' } : {},
      body: post ? JSON.stringify(msg.body || {}) : undefined,
    })
      .then(async (res) => {
        if (res.type === 'opaqueredirect' || res.status === 401) return reply({ signin: true, url: REVIEW });
        const data = await res.json().catch(() => null);
        reply({ status: res.status, data });
      })
      .catch((err) => reply({ error: String(err && err.message || err) }));
    return true; // reply later
  }
  if (msg.type === 'version') { reply({ version: chrome.runtime.getManifest().version }); return false; }
  reply({ error: 'unknown request' });
  return false;
});
