// mado-review: Claude looks at screenshots Mado took and says what to fix.
// Lives on Cloudflare (mado-review.brwilliams88.workers.dev) so the Anthropic key never reaches the browser.
// Cloudflare Access signs Blair in; this file re-checks that sign-in itself, keeps a daily cap and reports cost.
//
// Settings in the Cloudflare dashboard (Workers & Pages > mado-review > Settings):
//   Secret   ANTHROPIC_API_KEY
//   Var      ALLOWED_EMAILS (comma separated)
//   KV       USAGE (namespace "mado-review-usage"), for the daily cap and the running cost
// The Access team domain and application AUD tag below identify the Access app; they are not secrets.

const MODEL = 'claude-sonnet-5-5';
const PRICE = { in: 2 / 1e6, out: 10 / 1e6 }; // USD per token, Sonnet 5.5
const DAILY_LIMIT = 100; // reviews per day (Pacific time)
const MAX_SHOTS = 8;
const MAX_IMAGE_BYTES = 1_500_000; // per screenshot, base64-decoded
const MAX_FINDINGS = 12;
const ACCESS = { team: 'old-base-7136.cloudflareaccess.com', aud: 'a275a454884904194ef63e4d9a09b466b0c6c9602316c05e181384d8aa0df687' };

const SYSTEM = `You review screenshots of web apps for Blair, a product manager who builds apps for his family: games and learning apps for his kids, a family finance app, a story app. The same app state is shown on several devices at once (phones, an iPad, a foldable iPhone Duo, a Mac window). Your job is to find what a careful designer and QA tester would fix before shipping.

Look for, in roughly this order:
1. Broken layout: content cut off, overlapping, spilling off screen, sideways scrolling, things hidden behind the notch, Dynamic Island, home bar or the Duo's fold.
2. Usability: tap targets that are too small or too close, controls that are hard to find, text too small to read on that device, low contrast.
3. Consistency across devices: the same screen looking or behaving differently in ways that seem unintended, wasted space on big screens, cramped small screens.
4. Visual polish: alignment, spacing rhythm, type hierarchy, crowded or empty areas, images that look stretched or blurry.
5. Words: unclear labels, typos, copy that would confuse a kid or a busy parent.

Rules:
- Only report what you can actually see in the screenshots. Never guess about other screens or code.
- Be specific: name the element and say what to change. One or two plain sentences per finding.
- Rank by impact. At most ${MAX_FINDINGS} findings. Fewer is fine when the screens are in good shape.
- Plain language, no jargon, no em dashes.
- If Mado's automatic checks are listed, confirm the real ones and skip false alarms.

Answer with JSON only, no other text:
{"summary": "one or two sentences on the overall state",
 "findings": [{"screen": 1, "severity": "fix" | "consider" | "polish", "title": "a few words", "detail": "what is wrong and what to do", "box": [x, y, w, h] or null}]}
"screen" is the screen number given above each image. "box" marks the problem area as fractions (0 to 1) of that screenshot's width and height, left and top first; use null when the finding is about the whole screen.`;

export default {
  async fetch(request, env) {
    const url = new URL(request.url);
    let user;
    try {
      user = await verifyAccessJwt(request.headers.get('Cf-Access-Jwt-Assertion'), env);
    } catch (err) {
      return json({ error: 'sign-in', detail: String(err.message || err) }, 401);
    }
    if (!isAllowed(user.email, env)) return json({ error: 'not-allowed' }, 403);

    if (url.pathname === '/') return signedInPage(user.email);
    if (url.pathname === '/ping') return json({ ok: true, email: user.email, model: MODEL, ...(await usage(env)) });
    if (url.pathname === '/review' && request.method === 'POST') return review(request, env);
    return json({ error: 'not-found' }, 404);
  },
};

async function review(request, env) {
  if (!env.ANTHROPIC_API_KEY) return json({ error: 'no-key', detail: 'ANTHROPIC_API_KEY is not set on the Worker' }, 500);
  let body;
  try { body = await request.json(); } catch { return json({ error: 'bad-request', detail: 'Body is not JSON' }, 400); }
  const shots = Array.isArray(body.shots) ? body.shots : [];
  if (!shots.length) return json({ error: 'bad-request', detail: 'No screenshots' }, 400);
  if (shots.length > MAX_SHOTS) return json({ error: 'bad-request', detail: `At most ${MAX_SHOTS} screenshots per review` }, 400);
  for (const s of shots) {
    if (!/^image\/(png|jpeg|webp)$/.test(s.media || '') || typeof s.data !== 'string') return json({ error: 'bad-request', detail: 'Each screenshot needs media and base64 data' }, 400);
    if (s.data.length * 0.75 > MAX_IMAGE_BYTES) return json({ error: 'bad-request', detail: 'A screenshot is too large' }, 400);
  }

  const before = await usage(env);
  if (before.today.reviews >= DAILY_LIMIT) {
    return json({ error: 'daily-limit', detail: `The daily limit of ${DAILY_LIMIT} reviews is used up. It resets at midnight Pacific.`, ...before }, 429);
  }

  const content = [];
  const app = body.app || {};
  content.push({ type: 'text', text: `App: ${clip(app.name, 80) || 'unknown'}${app.url ? ` (${clip(app.url, 200)})` : ''}. ${shots.length} screen${shots.length > 1 ? 's' : ''} of the same moment in the app.` });
  shots.forEach((s, i) => {
    const size = s.points ? `, ${s.points.w} × ${s.points.h} points` : '';
    content.push({ type: 'text', text: `Screen ${i + 1}: ${clip(s.title, 80)}${size}.` });
    content.push({ type: 'image', source: { type: 'base64', media_type: s.media, data: s.data } });
    const checks = Array.isArray(s.checks) ? s.checks.slice(0, 20).map((c) => `- ${clip(c, 160)}`) : [];
    if (checks.length) content.push({ type: 'text', text: `Mado's automatic checks on screen ${i + 1}:\n${checks.join('\n')}` });
  });
  if (body.note) content.push({ type: 'text', text: `Blair asks you to pay special attention to: ${clip(body.note, 500)}` });
  content.push({ type: 'text', text: 'Review these screens now. JSON only.' });

  const started = Date.now();
  const res = await fetch('https://api.anthropic.com/v1/messages', {
    method: 'POST',
    headers: { 'x-api-key': env.ANTHROPIC_API_KEY, 'anthropic-version': '2023-06-01', 'content-type': 'application/json' },
    body: JSON.stringify({
      model: MODEL,
      max_tokens: 4000,
      thinking: { type: 'between_tools' },
      output_config: { effort: 'medium' },
      system: SYSTEM,
      messages: [{ role: 'user', content }],
    }),
  });
  const out = await res.json().catch(() => null);
  if (!res.ok || !out) {
    const detail = out?.error?.message || `Anthropic API ${res.status}`;
    return json({ error: res.status === 401 ? 'bad-key' : 'claude', detail }, 502);
  }

  const u = out.usage || {};
  const tokensIn = (u.input_tokens || 0) + (u.cache_creation_input_tokens || 0) + (u.cache_read_input_tokens || 0);
  const tokensOut = u.output_tokens || 0;
  const cost = tokensIn * PRICE.in + tokensOut * PRICE.out;
  const after = await record(env, cost);

  const text = (out.content || []).filter((b) => b.type === 'text').map((b) => b.text).join('\n');
  const parsed = parseReview(text, shots.length);
  return json({
    model: out.model || MODEL,
    ms: Date.now() - started,
    summary: parsed.summary,
    findings: parsed.findings,
    raw: parsed.ok ? undefined : clip(text, 4000),
    usage: { input_tokens: tokensIn, output_tokens: tokensOut },
    cost_usd: round(cost),
    ...after,
  });
}

// Claude answers with JSON; tolerate a code fence or a stray sentence around it.
export function parseReview(text, screens) {
  const start = text.indexOf('{');
  const end = text.lastIndexOf('}');
  let data = null;
  if (start >= 0 && end > start) { try { data = JSON.parse(text.slice(start, end + 1)); } catch { data = null; } }
  if (!data || typeof data !== 'object') return { ok: false, summary: clip(text.trim(), 600) || 'Claude did not return a review.', findings: [] };
  const findings = (Array.isArray(data.findings) ? data.findings : []).slice(0, MAX_FINDINGS).map((f) => {
    const screen = Number.isInteger(f.screen) && f.screen >= 1 && f.screen <= screens ? f.screen : null;
    let box = Array.isArray(f.box) && f.box.length === 4 && f.box.every((n) => typeof n === 'number' && Number.isFinite(n)) ? f.box.map((n) => Math.min(1, Math.max(0, n))) : null;
    if (box && (box[2] <= 0 || box[3] <= 0)) box = null;
    return {
      screen,
      severity: ['fix', 'consider', 'polish'].includes(f.severity) ? f.severity : 'consider',
      title: clip(f.title, 120) || 'Finding',
      detail: clip(f.detail, 600),
      box,
    };
  });
  return { ok: true, summary: clip(data.summary, 600), findings };
}

// ---------- Usage: reviews and cost per day and month, in KV ----------

function pacificDay(d = new Date()) {
  return new Intl.DateTimeFormat('en-CA', { timeZone: 'America/Los_Angeles', year: 'numeric', month: '2-digit', day: '2-digit' }).format(d);
}

async function usage(env) {
  const day = pacificDay();
  const month = day.slice(0, 7);
  if (!env.USAGE) return { today: { reviews: 0, cost_usd: 0 }, month: { reviews: 0, cost_usd: 0 }, limit: DAILY_LIMIT, tracking: false };
  const [t, m] = await Promise.all([env.USAGE.get(`day:${day}`, 'json'), env.USAGE.get(`month:${month}`, 'json')]);
  return {
    today: { reviews: t?.reviews || 0, cost_usd: round(t?.cost || 0) },
    month: { reviews: m?.reviews || 0, cost_usd: round(m?.cost || 0) },
    limit: DAILY_LIMIT,
    tracking: true,
  };
}

async function record(env, cost) {
  if (!env.USAGE) return usage(env);
  const day = pacificDay();
  const month = day.slice(0, 7);
  const [t, m] = await Promise.all([env.USAGE.get(`day:${day}`, 'json'), env.USAGE.get(`month:${month}`, 'json')]);
  const nt = { reviews: (t?.reviews || 0) + 1, cost: (t?.cost || 0) + cost };
  const nm = { reviews: (m?.reviews || 0) + 1, cost: (m?.cost || 0) + cost };
  await Promise.all([
    env.USAGE.put(`day:${day}`, JSON.stringify(nt), { expirationTtl: 60 * 60 * 24 * 3 }),
    env.USAGE.put(`month:${month}`, JSON.stringify(nm), { expirationTtl: 60 * 60 * 24 * 400 }),
  ]);
  return {
    today: { reviews: nt.reviews, cost_usd: round(nt.cost) },
    month: { reviews: nm.reviews, cost_usd: round(nm.cost) },
    limit: DAILY_LIMIT,
    tracking: true,
  };
}

// ---------- Cloudflare Access: verify the signed sign-in token ourselves ----------

const certCache = { keys: null, fetchedAt: 0 };

function b64urlToBytes(s) {
  s = s.replace(/-/g, '+').replace(/_/g, '/');
  const pad = s.length % 4 ? 4 - (s.length % 4) : 0;
  const bin = atob(s + '='.repeat(pad));
  return Uint8Array.from(bin, (c) => c.charCodeAt(0));
}
const decodePart = (part) => JSON.parse(new TextDecoder().decode(b64urlToBytes(part)));

function isAllowed(email, env) {
  const list = String(env.ALLOWED_EMAILS || '').split(',').map((e) => e.trim().toLowerCase()).filter(Boolean);
  return !!email && list.includes(String(email).toLowerCase());
}

async function accessKeys(teamDomain, force = false) {
  const fresh = Date.now() - certCache.fetchedAt < 60 * 60 * 1000;
  if (certCache.keys && fresh && !force) return certCache.keys;
  const res = await fetch(`https://${teamDomain}/cdn-cgi/access/certs`);
  if (!res.ok) throw new Error(`access certs ${res.status}`);
  certCache.keys = (await res.json()).keys;
  certCache.fetchedAt = Date.now();
  return certCache.keys;
}

async function verifyAccessJwt(token, env, now = Date.now()) {
  const team = env.ACCESS_TEAM_DOMAIN || ACCESS.team;
  const audTag = env.ACCESS_AUD || ACCESS.aud;
  if (!token) throw new Error('no-token');
  const [h, p, sig] = token.split('.');
  if (!h || !p || !sig) throw new Error('malformed');
  const header = decodePart(h);
  const payload = decodePart(p);
  if (header.alg !== 'RS256') throw new Error('bad-alg');
  const aud = Array.isArray(payload.aud) ? payload.aud : [payload.aud];
  if (!aud.includes(audTag)) throw new Error('bad-aud');
  if (payload.iss !== `https://${team}`) throw new Error('bad-iss');
  if (!payload.exp || payload.exp * 1000 < now) throw new Error('expired');
  let jwk = (await accessKeys(team)).find((k) => k.kid === header.kid);
  if (!jwk) jwk = (await accessKeys(team, true)).find((k) => k.kid === header.kid);
  if (!jwk) throw new Error('unknown-kid');
  const key = await crypto.subtle.importKey('jwk', jwk, { name: 'RSASSA-PKCS1-v1_5', hash: 'SHA-256' }, false, ['verify']);
  const ok = await crypto.subtle.verify('RSASSA-PKCS1-v1_5', key, b64urlToBytes(sig), new TextEncoder().encode(`${h}.${p}`));
  if (!ok) throw new Error('bad-signature');
  return { email: String(payload.email || '').toLowerCase() };
}

// ---------- Helpers ----------

function json(data, status = 200) {
  return new Response(JSON.stringify(data), { status, headers: { 'content-type': 'application/json; charset=utf-8', 'cache-control': 'no-store' } });
}

// Shown after the one-time sign-in from Mado. Closes itself so you land back in Mado.
function signedInPage(email) {
  const page = `<!doctype html><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>Mado review</title>
<style>body{margin:0;min-height:100vh;display:grid;place-items:center;background:#141c3e;color:#f3efe4;font:16px/1.5 -apple-system,BlinkMacSystemFont,"Hiragino Sans",sans-serif}main{max-width:26rem;padding:2rem;text-align:center}h1{font-size:1.25rem;margin:0 0 .5rem}p{margin:0;color:#b9bcd0}</style>
<main><h1>Mado can review your screens now</h1><p>Signed in as ${escapeHtml(email)}. This tab closes itself; go back to Mado and press Review again.</p></main>
<script>setTimeout(() => window.close(), 1500)</script>`;
  return new Response(page, { headers: { 'content-type': 'text/html; charset=utf-8', 'cache-control': 'no-store' } });
}

function clip(s, n) { return typeof s === 'string' ? (s.length > n ? `${s.slice(0, n - 1)}…` : s) : ''; }
function round(n) { return Math.round(n * 10000) / 10000; }
function escapeHtml(s) { return String(s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]); }
