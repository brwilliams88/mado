// Apps sheet: add, edit, remove, export and import the app list.

import { state, save } from './state.js';
import { SOURCE_LABELS } from './apps.js';
import { DEVICES, SHELF, modelList, modelNames, parseMeasurements, measurementsList, setMeasurements, sizeKey, OPEN_MODES } from './devices.js';

const $ = (s, r = document) => r.querySelector(s);
const esc = (s) => String(s ?? '').replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
const changed = () => window.dispatchEvent(new Event('mado:apps-changed'));

let editing = null;

export function openAppsEditor(appId, focusSource, tab = 'apps') {
  editing = appId || state.apps[0]?.id;
  drawList();
  drawForm(focusSource);
  showTab(tab);
  const dlg = $('#apps-dialog');
  if (!dlg.open) dlg.showModal();
}

// ---------- Settings tabs: Apps and Devices ----------
const SUBS = {
  apps: 'Each app can load from three places. Mado keeps this list in this browser only.',
  devices: 'The shelf keeps its owners. Say which model each one is, or give it any size, and its screen follows.',
};
function showTab(tab) {
  document.querySelectorAll('#settings-tabs button').forEach((b) => b.setAttribute('aria-checked', String(b.dataset.tab === tab)));
  $('#apps-pane').hidden = tab !== 'apps';
  $('#apps-foot').hidden = tab !== 'apps';
  $('#devices-pane').hidden = tab !== 'devices';
  $('#settings-sub').textContent = SUBS[tab];
  if (tab === 'devices') drawDevices();
  window.dispatchEvent(new Event('mado:segs'));
}
document.querySelectorAll('#settings-tabs button').forEach((b) => b.addEventListener('click', () => showTab(b.dataset.tab)));

const devicesChanged = () => window.dispatchEvent(new Event('mado:devices-changed'));
function prefsFor(key) { return (state.devicePrefs ||= {})[key] ||= {}; }

function drawDevices() {
  const box = $('#devices-pane');
  const rows = SHELF.map((key) => {
    const dev = DEVICES[key];
    const p = state.devicePrefs?.[key] || {};
    const kind = key === 'mac' ? 'mac' : dev.kind;
    let model = '';
    if (kind === 'fold') {
      model = '<span class="field-static">iPhone Duo, folded and open</span>';
    } else if (kind === 'mac') {
      model = `<select data-model="${key}">
        <option value="auto"${!p.model || p.model === 'auto' ? ' selected' : ''}>Fit the window (MacBook Pro 14" or Studio Display)</option>
        ${modelList(key).map((m) => `<option value="${m.id}"${p.model === m.id ? ' selected' : ''}>${esc(m.name)}, ${m.display.w} × ${m.display.h}</option>`).join('')}
      </select>`;
    } else {
      const cur = p.model ? `${p.model}|${p.label || ''}` : '';
      const opts = modelList(key).flatMap((m) => modelNames(m).map((n) => {
        const v = `${m.id}|${n}`;
        const sel = cur === v || (!cur && n === dev.name);
        return `<option value="${esc(v)}"${sel ? ' selected' : ''}>${esc(n)}, ${m.w} × ${m.h}</option>`;
      }));
      model = `<select data-model="${key}">${opts.join('')}<option value="custom|"${p.model === 'custom' ? ' selected' : ''}>Custom size</option></select>`;
    }
    const custom = p.model === 'custom' ? `
      <div class="custom-size">
        <label class="field"><span>Width</span><input type="number" min="240" max="2000" data-cw="${key}" value="${esc(p.custom?.w || dev.w)}"></label>
        <label class="field"><span>Height</span><input type="number" min="240" max="2400" data-ch="${key}" value="${esc(p.custom?.h || dev.h)}"></label>
        <label class="field"><span>Scale</span><input type="number" min="1" max="4" step="0.125" data-cd="${key}" value="${esc(p.custom?.dpr || dev.dpr || 2)}"></label>
      </div>` : '';
    return `<div class="dev-row">
      <span class="dev-sil">${dev.short}</span>
      <label class="field"><span>Owner</span><input type="text" data-owner="${key}" value="${esc(dev.owner || '')}" placeholder="Nobody"></label>
      <label class="field grow"><span>Model</span>${model}</label>
      ${custom}
    </div>`;
  }).join('');
  box.innerHTML = `${rows}
    ${measureSection()}
    <div class="dev-room">
      <label class="check"><input type="checkbox" id="f-textures"${state.textures !== false ? ' checked' : ''}> Paper, tatami and wood textures</label>
      <button type="button" class="btn ghost" id="reset-devices">Back to the family's devices</button>
    </div>`;
  box.querySelectorAll('[data-owner]').forEach((i) => i.addEventListener('change', () => { prefsFor(i.dataset.owner).owner = i.value.trim(); save(); devicesChanged(); }));
  box.querySelectorAll('[data-model]').forEach((sel) => sel.addEventListener('change', () => {
    const key = sel.dataset.model;
    const [model, label] = sel.value.split('|');
    const p = prefsFor(key);
    p.model = model; p.label = label || '';
    if (model === 'custom' && !p.custom) p.custom = { w: DEVICES[key].w, h: DEVICES[key].h, dpr: DEVICES[key].dpr || 2 };
    save(); devicesChanged(); drawDevices();
  }));
  const num = (attr, field) => box.querySelectorAll(`[${attr}]`).forEach((i) => i.addEventListener('change', () => {
    const p = prefsFor(i.getAttribute(attr)); p.custom = { ...(p.custom || {}), [field]: +i.value }; save(); devicesChanged();
  }));
  num('data-cw', 'w'); num('data-ch', 'h'); num('data-cd', 'dpr');
  $('#f-textures').addEventListener('change', (e) => { state.textures = e.target.checked; save(); devicesChanged(); });
  $('#reset-devices').addEventListener('click', () => { state.devicePrefs = {}; save(); devicesChanged(); drawDevices(); });
  wireMeasure(box);
}

// ---------- Real measurements (measure.html → Paste a measurement) ----------
const MODE_WORD = { safari: 'Safari', app: 'Home Screen', trans: 'Translucent' };
function whoHas(key) {
  return Object.keys(DEVICES).filter((k) => DEVICES[k].kind !== 'desktop' && DEVICES[k].w && sizeKey(DEVICES[k].w, DEVICES[k].h) === key).map((k) => DEVICES[k].name);
}
function niceDate(at) {
  const d = new Date(`${at}T12:00:00`);
  return isNaN(d) ? at : d.toLocaleDateString([], { month: 'short', day: 'numeric', year: 'numeric' });
}
function measureSection() {
  const list = measurementsList().map((m) => {
    const [w, h] = m.key.split('x');
    const rows = Object.keys(m.rows).sort().map((k) => { const [mode, o] = k.split('.'); return `${MODE_WORD[mode]} ${o === 'l' ? 'landscape' : 'portrait'}`; }).join(', ');
    const who = whoHas(m.key);
    return `<li><span><b>${w} × ${h}</b>${who.length ? ` ${esc(who.join(', '))}` : ''}</span>
      <span class="dim">Measured on the real device, ${esc(niceDate(m.at))}${m.os ? `, ${esc(m.os)}` : ''}${m.builtIn ? ', built in' : ''}: ${esc(rows)}</span>
      ${m.builtIn ? '' : `<button type="button" class="link-btn" data-unmeasure="${esc(m.key)}">Remove</button>`}</li>`;
  }).join('');
  return `<div class="measure-box">
    <h3>Real measurements</h3>
    <p class="dim">Everything else is worked out from specs. To measure a device, open <a href="measure.html" target="_blank" rel="noopener">mado.brwilliams.dev/measure.html</a> on it, try each way of opening, then tap Copy for Mado and paste here.</p>
    <ul class="measure-list">${list}</ul>
    <label class="field"><span>Paste a measurement</span><textarea id="f-measure" rows="3" placeholder="MADO1 {&quot;v&quot;:1, ...}"></textarea></label>
    <div class="measure-act"><button type="button" class="btn" id="apply-measure">Apply</button><span id="measure-msg" class="dim" role="status"></span></div>
  </div>`;
}
function wireMeasure(box) {
  box.querySelectorAll('[data-unmeasure]').forEach((b) => b.addEventListener('click', () => {
    delete state.measured[b.dataset.unmeasure];
    setMeasurements(state.measured); save(); devicesChanged(); drawDevices();
  }));
  $('#apply-measure').addEventListener('click', () => {
    const { found, sizes } = parseMeasurements($('#f-measure').value);
    const msg = $('#measure-msg');
    if (!found) { msg.textContent = 'No readings found. Copy them with the Copy for Mado button on the measure page.'; return; }
    state.measured ||= {};
    const notes = [];
    for (const [key, m] of Object.entries(sizes)) {
      const prev = state.measured[key];
      state.measured[key] = { at: m.at, os: m.os, rows: { ...(prev?.rows || {}), ...m.rows } };
      const who = whoHas(key);
      notes.push(`${key.replace('x', ' × ')}: ${Object.keys(m.rows).length} way${Object.keys(m.rows).length > 1 ? 's' : ''}${who.length ? ` for ${who.join(', ')}` : ', no device in Mado has this size yet (set one up with Custom size)'}`);
    }
    setMeasurements(state.measured); save(); devicesChanged(); drawDevices();
    $('#measure-msg').textContent = `Applied ${found} reading${found > 1 ? 's' : ''}. ${notes.join('. ')}.`;
  });
}

function drawList() {
  const ul = $('#app-list');
  ul.innerHTML = state.apps.map((a) => `
    <li><button type="button" data-id="${esc(a.id)}" aria-current="${a.id === editing}">
      <span class="app-icon" style="background:${esc(a.color || '#334')};color:#fff">${a.icon ? `<img src="${esc(a.icon)}" alt="">` : esc(a.name.slice(0, 1))}</span>
      <span>${esc(a.name)}</span></button></li>`).join('')
    + '<li><button type="button" class="add" data-add>+ Add an app</button></li>';
  ul.querySelectorAll('[data-id]').forEach((b) => b.addEventListener('click', () => { editing = b.dataset.id; drawList(); drawForm(); }));
  ul.querySelector('[data-add]').addEventListener('click', addApp);
}

function addApp() {
  const id = 'app' + Math.random().toString(36).slice(2, 7);
  state.apps.push({ id, name: 'New app', color: '#4A4743', icon: '', sources: { live: '', preview: '', local: 'http://localhost:5173/' }, watch: '', breakpoints: [600, 900, 1200] });
  editing = id;
  save();
  drawList();
  drawForm();
  $('#f-name')?.select();
  changed();
}

function drawForm(focusSource) {
  const a = state.apps.find((x) => x.id === editing);
  const box = $('#app-edit');
  if (!a) { box.innerHTML = ''; return; }
  box.innerHTML = `
    <div class="row">
      <label class="field"><span>Name</span><input type="text" id="f-name" value="${esc(a.name)}"></label>
      <label class="field"><span>Color and icon</span>
        <span class="color-pair"><input type="color" id="f-color" value="${esc(toHex(a.color))}"><input type="text" id="f-icon" value="${esc(a.icon && a.icon.startsWith('data:') ? '' : a.icon)}" placeholder="${a.icon && a.icon.startsWith('data:') ? 'Uploaded image' : 'Icon URL (optional)'}" style="flex:1"></span>
      </label>
    </div>
    <div class="icon-row">
      <span class="app-icon icon-preview" style="background:${esc(a.color || '#334')}">${a.icon ? `<img src="${esc(a.icon)}" alt="">` : esc(a.name.slice(0, 1))}</span>
      <label class="btn file">Upload an icon<input type="file" id="f-icon-file" accept="image/*"></label>
      ${(window.__madoSeenIcons || {})[a.id] && (window.__madoSeenIcons || {})[a.id] !== a.icon ? '<button type="button" class="btn" id="f-icon-site">Use the app\u2019s own icon</button>' : ''}
      ${a.icon ? '<button type="button" class="btn ghost" id="f-icon-clear">Remove</button>' : ''}
    </div>
    ${['live', 'preview', 'local'].map((k) => `
      <label class="field src-field" style="--c:var(--${k})"><span>${SOURCE_LABELS[k]}</span>
        <input type="url" id="f-${k}" value="${esc(a.sources[k])}" placeholder="${placeholder(k)}" spellcheck="false">
      </label>`).join('')}
    <div class="row">
      <label class="field"><span>Breakpoints</span><input type="text" id="f-bps" value="${esc((a.breakpoints || []).join(', '))}" placeholder="600, 900, 1200">
        <small>Widths where the layout changes. Drawn above the Mac window.</small></label>
      <label class="field"><span>Version file to watch</span><input type="text" id="f-watch" value="${esc(a.watch)}" placeholder="sw.js or version.json">
        <small>When it changes on Live, every screen reloads.</small></label>
    </div>
    <label class="field"><span>Google account</span><input type="email" id="f-account" value="${esc(a.account || '')}" placeholder="Only for apps that need a Google sign-in, like name@aurora.tech" spellcheck="false">
      <small>Mado opens this app as that account, and asks you to sign in once if Chrome isn't signed in to it.</small></label>
    <label class="check private-check"><input type="checkbox" id="f-private"${a.private ? ' checked' : ''}> Work app, keep private
      <small>Screenshots of this app stay on this computer: Review with Claude is turned off for them.</small></label>
    <label class="field"><span>Note</span><textarea id="f-note" placeholder="Anything to remember about loading this app">${esc(a.note || '')}</textarea></label>
    <div class="edit-foot">
      <button type="button" class="btn danger" id="f-delete" ${state.apps.length < 2 ? 'disabled' : ''}>Remove ${esc(a.name)}</button>
      <button type="button" class="btn" id="f-open">Open in Mado</button>
    </div>`;

  const bind = (id, fn) => box.querySelector(id).addEventListener('input', (e) => { fn(e.target); save(); changed(); });
  bind('#f-name', (t) => { a.name = t.value || 'Untitled'; drawListLabel(a); });
  bind('#f-color', (t) => { a.color = t.value; drawListLabel(a); });
  bind('#f-icon', (t) => { a.icon = t.value.trim(); drawListLabel(a); });
  const setIcon = (v) => { a.icon = v; save(); changed(); drawList(); drawForm(); };
  box.querySelector('#f-icon-file').addEventListener('change', async (e) => {
    const f = e.target.files[0];
    if (f) setIcon(await squareIcon(f));
  });
  box.querySelector('#f-icon-site')?.addEventListener('click', () => setIcon(window.__madoSeenIcons[a.id]));
  box.querySelector('#f-icon-clear')?.addEventListener('click', () => setIcon(''));
  for (const k of ['live', 'preview', 'local']) bind(`#f-${k}`, (t) => { a.sources[k] = normalize(t.value); });
  bind('#f-bps', (t) => { a.breakpoints = t.value.split(/[^\d]+/).map(Number).filter((n) => n > 0); });
  bind('#f-watch', (t) => { a.watch = t.value.trim(); });
  bind('#f-note', (t) => { a.note = t.value; });
  bind('#f-account', (t) => { a.account = t.value.trim(); });
  box.querySelector('#f-private').addEventListener('change', (e) => { a.private = e.target.checked; save(); changed(); });
  box.querySelector('#f-delete').addEventListener('click', () => {
    if (!confirm(`Remove ${a.name} from Mado?`)) return;
    state.apps = state.apps.filter((x) => x !== a);
    if (state.appId === a.id) { state.appId = state.apps[0].id; state.adhoc = ''; }
    editing = state.apps[0].id;
    save(); drawList(); drawForm(); changed();
  });
  box.querySelector('#f-open').addEventListener('click', () => {
    state.appId = a.id; state.adhoc = ''; save(); changed(); $('#apps-dialog').close();
  });
  if (focusSource) box.querySelector(`#f-${focusSource}`)?.focus();
}

function drawListLabel(a) {
  const b = $(`#app-list [data-id="${CSS.escape(a.id)}"]`);
  if (!b) return;
  b.querySelector('span:last-child').textContent = a.name;
  b.querySelector('.app-icon').style.background = a.color;
}

function placeholder(k) {
  return { live: 'https://you.github.io/app/', preview: 'https://branch.app.pages.dev/', local: 'http://localhost:5173/' }[k];
}

function normalize(v) {
  v = v.trim();
  if (!v) return '';
  if (!/^https?:\/\//i.test(v)) v = (/^(localhost|127\.|\[::1\])/i.test(v) ? 'http://' : 'https://') + v;
  return v;
}

// An uploaded icon is kept in this browser as a small square PNG (256 px), cropped to the center.
async function squareIcon(file) {
  const bmp = await createImageBitmap(file);
  const side = Math.min(bmp.width, bmp.height);
  const c = document.createElement('canvas');
  c.width = c.height = 256;
  c.getContext('2d').drawImage(bmp, (bmp.width - side) / 2, (bmp.height - side) / 2, side, side, 0, 0, 256, 256);
  return c.toDataURL('image/png');
}

function toHex(c) { return /^#[0-9a-f]{6}$/i.test(c || '') ? c : '#4A4743'; }

$('#export-apps').addEventListener('click', () => {
  const blob = new Blob([JSON.stringify({ mado: 1, apps: state.apps, sets: state.customSets || [] }, null, 2)], { type: 'application/json' });
  const a = Object.assign(document.createElement('a'), { href: URL.createObjectURL(blob), download: 'mado-apps.json' });
  a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 1000);
});

$('#import-apps').addEventListener('change', async (e) => {
  const file = e.target.files[0];
  if (!file) return;
  try {
    const data = JSON.parse(await file.text());
    if (!Array.isArray(data.apps) || !data.apps.every((x) => x.id && x.name && x.sources)) throw new Error('That file is not a Mado app list.');
    state.apps = data.apps;
    if (Array.isArray(data.sets)) state.customSets = data.sets;
    if (!state.apps.find((x) => x.id === state.appId)) state.appId = state.apps[0].id;
    editing = state.appId;
    save(); drawList(); drawForm(); changed();
  } catch (err) {
    alert(err.message || 'Could not read that file.');
  }
  e.target.value = '';
});
