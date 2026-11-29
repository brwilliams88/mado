// Apps sheet: add, edit, remove, export and import the app list.

import { state, save } from './state.js';
import { SOURCE_LABELS } from './apps.js';

const $ = (s, r = document) => r.querySelector(s);
const esc = (s) => String(s ?? '').replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
const changed = () => window.dispatchEvent(new Event('mado:apps-changed'));

let editing = null;

export function openAppsEditor(appId, focusSource) {
  editing = appId || state.apps[0]?.id;
  drawList();
  drawForm(focusSource);
  const dlg = $('#apps-dialog');
  if (!dlg.open) dlg.showModal();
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
  state.apps.push({ id, name: 'New app', color: '#3C4F92', icon: '', sources: { live: '', preview: '', local: 'http://localhost:5173/' }, watch: '', breakpoints: [600, 900, 1200] });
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
        <span class="color-pair"><input type="color" id="f-color" value="${esc(toHex(a.color))}"><input type="text" id="f-icon" value="${esc(a.icon)}" placeholder="Icon URL (optional)" style="flex:1"></span>
      </label>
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
    <label class="check"><input type="checkbox" id="f-bridge" ${a.bridge ? 'checked' : ''}> This app loads mado-bridge.js (warn me if it doesn't answer)</label>
    <label class="field"><span>Note</span><textarea id="f-note" placeholder="Anything to remember about loading this app">${esc(a.note || '')}</textarea></label>
    <div class="edit-foot">
      <button type="button" class="btn danger" id="f-delete" ${state.apps.length < 2 ? 'disabled' : ''}>Remove ${esc(a.name)}</button>
      <button type="button" class="btn" id="f-open">Open in Mado</button>
    </div>`;

  const bind = (id, fn) => box.querySelector(id).addEventListener('input', (e) => { fn(e.target); save(); changed(); });
  bind('#f-name', (t) => { a.name = t.value || 'Untitled'; drawListLabel(a); });
  bind('#f-color', (t) => { a.color = t.value; drawListLabel(a); });
  bind('#f-icon', (t) => { a.icon = t.value.trim(); });
  for (const k of ['live', 'preview', 'local']) bind(`#f-${k}`, (t) => { a.sources[k] = normalize(t.value); });
  bind('#f-bps', (t) => { a.breakpoints = t.value.split(/[^\d]+/).map(Number).filter((n) => n > 0); });
  bind('#f-watch', (t) => { a.watch = t.value.trim(); });
  bind('#f-note', (t) => { a.note = t.value; });
  box.querySelector('#f-bridge').addEventListener('change', (e) => { a.bridge = e.target.checked; save(); changed(); });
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

function toHex(c) { return /^#[0-9a-f]{6}$/i.test(c || '') ? c : '#3C4F92'; }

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
