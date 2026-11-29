// Renders an SVG to PNG with headless Chrome: node brand/render-icon.js in.svg out.png 1024 [mac]
// node render.js in.svg out.png size [mac]
const { chromium } = require('playwright');
const fs = require('fs');
(async () => {
  const [inp, out, size, mac] = process.argv.slice(2);
  const S = +size; const svg = fs.readFileSync(inp, 'utf8');
  const b = await chromium.launch({ executablePath: '/usr/bin/google-chrome' }); const p = await b.newPage({ viewport: { width: S, height: S } });
  const inner = mac
    ? `<div style="position:absolute;left:${S*100/1024}px;top:${S*92/1024}px;width:${S*824/1024}px;height:${S*824/1024}px;border-radius:${S*186/1024}px;overflow:hidden;box-shadow:0 ${S*10/1024}px ${S*24/1024}px rgba(0,0,0,.32)">${svg.replace('<svg ','<svg width="100%" height="100%" ')}</div>`
    : svg.replace('<svg ', `<svg width="${S}" height="${S}" `);
  await p.setContent(`<html><body style="margin:0;background:transparent">${inner}</body></html>`);
  await p.screenshot({ path: out, omitBackground: true });
  await b.close();
})();
