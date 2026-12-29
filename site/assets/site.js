/* Shared by every page: consent, theme, language, menu, search, guides. */
const $ = i => document.getElementById(i), all = (q, e = document) => [...e.querySelectorAll(q)];
const L = (en, fr) => root.lang === 'fr' ? fr : en;
const recall = k => read('ns-' + k, 'sessionStorage') || '';
const keep = (k, v) => { try { sessionStorage.setItem('ns-' + k, v) } catch {} };
/* el('b', 'text', {class: 'x'}) makes an element; text is never read as HTML. */
const el = (tag, kids = [], attrs = {}) => { const e = document.createElement(tag); for (const k in attrs) e.setAttribute(k, attrs[k]); e.append(...[kids].flat().filter(x => x != null)); return e };
const isDark = () => root.dataset.mode === 'dark';

/* ---- consent: optional things stay off until the visitor agrees, for 12 months ---- */
const KINDS = all('#cs [data-c]').map(i => i.dataset.c), YEAR = 365 * 864e5;
let consent = null;
const loadConsent = () => { try { const c = JSON.parse(read('ns-consent', 'localStorage') || read('ns-consent', 'sessionStorage')); consent = c && c.v === 1 && Date.now() - c.at < YEAR && KINDS.every(k => k in c.ok) ? c : null } catch { consent = null } };
loadConsent();
const allowed = k => !!(consent && consent.ok[k]);
/* A preference is remembered for this visit only, or for next time if the visitor agreed. */
function prefer(k, v) { try { sessionStorage.setItem(k, v) } catch {} if (allowed('prefs')) try { localStorage.setItem(k, v) } catch {} }
function decide(ok) {
  consent = { v: 1, at: Date.now(), ok };
  const s = JSON.stringify(consent); try { localStorage.setItem('ns-consent', s) } catch { keep('consent', s) }
  for (const k of ['ns-theme', 'ns-lang']) try { const v = sessionStorage.getItem(k); if (!ok.prefs) localStorage.removeItem(k); else if (v) localStorage.setItem(k, v) } catch {}
  $('cc').hidden = true; analytics(); document.dispatchEvent(new Event('ns-consent'));
}
function analytics() {
  if (!root.dataset.analytics || !allowed('analytics') || $('an')) return;
  const a = JSON.parse(root.dataset.analytics); document.head.append(el('script', [], { id: 'an', src: a.script, defer: '', ...a.attributes }));
}
const every = v => Object.fromEntries(KINDS.map(k => [k, v]));
$('cc').hidden = !!consent; analytics();
all('[data-all]').forEach(b => b.onclick = () => decide(every(b.dataset.all === '1')));
all('[data-consent]').forEach(b => b.onclick = () => { all('#cs [data-c]').forEach(i => i.checked = allowed(i.dataset.c)); $('cs').returnValue = ''; $('cs').showModal() });
$('cs').addEventListener('close', () => { const v = $('cs').returnValue; if (v === 'save') decide(Object.fromEntries(all('#cs [data-c]').map(i => [i.dataset.c, i.checked]))); else if (v === 'all' || v === 'none') decide(every(v === 'all')) });
all('dialog').forEach(d => d.addEventListener('click', e => { if (e.target === d) d.close() }));

/* ---- theme and language ---- */
function theme() { const b = $('theme'), t = isDark() ? L('Light mode', 'Mode clair') : L('Dark mode', 'Mode sombre'); b.title = t; b.setAttribute('aria-label', t) }
theme();
$('theme').onclick = () => { const m = isDark() ? 'light' : 'dark'; prefer('ns-theme', m); root.dataset.mode = m };
mq.addEventListener('change', setMode); addEventListener('pageshow', setMode);
new MutationObserver(l => { if (l.some(m => m.attributeName === 'data-theme')) setMode(); theme() }).observe(root, { attributes: true, attributeFilter: ['data-theme', 'data-mode'] });
$('lang').addEventListener('click', () => { prefer('ns-lang', $('lang').lang); $('lang').hash = location.hash });

/* ---- menu ---- */
const items = all('.mi'), wide = matchMedia('(min-width:1001px)');
const openMenu = (m, on) => items.forEach(i => { const v = i === m && on; i.classList.toggle('open', v); i.firstElementChild.setAttribute('aria-expanded', v) });
items.forEach(m => {
  let t; m.firstElementChild.onclick = () => openMenu(m, !m.classList.contains('open') || m.dataset.hover === '1' && !(m.dataset.hover = ''));
  m.addEventListener('pointerenter', e => { if (wide.matches && e.pointerType === 'mouse') { clearTimeout(t); t = setTimeout(() => { m.dataset.hover = '1'; openMenu(m, true) }, 90) } });
  m.addEventListener('pointerleave', e => { if (wide.matches && e.pointerType === 'mouse') { clearTimeout(t); t = setTimeout(() => { m.dataset.hover = ''; if (m.classList.contains('open')) openMenu(m, false) }, 180) } });
  m.addEventListener('focusout', e => { if (wide.matches && e.relatedTarget && !m.contains(e.relatedTarget)) openMenu(m, false) });
});
document.addEventListener('click', e => { if (wide.matches && !e.target.closest('.mi')) openMenu(null, false) });
document.addEventListener('keydown', e => { if (e.key === 'Escape') { const m = items.find(i => i.classList.contains('open')); if (m) { openMenu(null, false); m.firstElementChild.focus() } } });
$('menu').onclick = () => { const on = $('top').classList.toggle('open'); $('menu').setAttribute('aria-expanded', on); document.body.classList.toggle('lock', on) };
wide.addEventListener('change', () => { $('top').classList.remove('open'); document.body.classList.remove('lock'); $('menu').setAttribute('aria-expanded', 'false'); openMenu(null, false) });

/* ---- search ---- */
const plain = s => s.toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/[’']/g, ' ');
let pages = null;
async function look() {
  const q = plain($('sq').value).split(/\s+/).filter(w => w.length > 1);
  if (!q.length) return $('so').replaceChildren();
  if (!pages) try { pages = (await (await fetch(root.dataset.search)).json()).map(p => ({ ...p, T: plain(p.t), D: plain(p.d), W: plain(p.w) })) } catch { return $('so').replaceChildren(el('li', L('Search isn’t available right now.', 'La recherche n’est pas disponible pour le moment.'))) }
  const found = pages.map(p => ({ p, n: q.every(w => p.T.includes(w) || p.W.includes(w)) ? q.reduce((n, w) => n + (p.T.includes(w) ? 10 : 0) + (p.D.includes(w) ? 3 : 0) + Math.min(4, p.W.split(w).length - 1), 0) : 0 })).filter(x => x.n).sort((a, b) => b.n - a.n).slice(0, 8);
  $('so').replaceChildren(...(found.length ? found.map(({ p }) => el('li', el('a', [el('b', p.t), el('span', p.d), el('i', p.k)], { href: root.dataset.home + p.u }))) : [el('li', L('Nothing found. Try another word.', 'Aucun résultat. Essayez un autre mot.'))]));
}
$('find').onclick = () => { $('sd').showModal(); $('sq').focus() };
$('sq').oninput = look; $('sq').onkeydown = e => { if (e.key === 'Enter') { e.preventDefault(); const a = $('so').querySelector('a'); if (a) a.click() } };

/* ---- guides page ---- */
if ($('gq')) $('gq').oninput = () => { const q = plain($('gq').value.trim()), g = all('.g'); g.forEach(x => x.hidden = !plain(x.textContent).includes(q)); $('gnone').hidden = g.some(x => !x.hidden) };

/* ---- home page: the picture follows the service ---- */
if ($('exl')) all('#exl a').forEach(a => { const show = () => all('#exi .an').forEach(i => i.classList.toggle('on', i.dataset.scene === a.dataset.img)); a.addEventListener('pointerenter', show); a.addEventListener('focus', show) });

/* ---- project pictures: a small network drawn from the name ---- */
function art(c) {
  const g = c.getContext('2d'), W = c.width, H = c.height; let s = 7; for (const x of c.dataset.art) s = (s * 31 + x.codePointAt(0)) >>> 0;
  const r = () => { s ^= s << 13; s >>>= 0; s ^= s >>> 17; s ^= s << 5; s >>>= 0; return s / 4294967296 }; for (let i = 0; i < 9; i++) r();
  const bg = g.createLinearGradient(0, 0, W, H); bg.addColorStop(0, '#0f52c4'); bg.addColorStop(1, '#061433'); g.fillStyle = bg; g.fillRect(0, 0, W, H);
  const P = Array.from({ length: 34 }, () => [r() * W, r() * H, 2 + r() * 7]);
  P.forEach((p, i) => P.slice(i + 1).forEach(q => { const d = Math.hypot(p[0] - q[0], p[1] - q[1]); if (d < W * .19) { g.strokeStyle = `rgba(190,215,255,${.5 * (1 - d / (W * .19)) + .06})`; g.lineWidth = 1.6; g.beginPath(); g.moveTo(p[0], p[1]); g.lineTo(q[0], q[1]); g.stroke() } }));
  P.forEach((p, i) => { const f = g.createRadialGradient(p[0] - p[2] * .3, p[1] - p[2] * .4, 0, p[0], p[1], p[2]); f.addColorStop(0, '#fff'); f.addColorStop(1, i % 4 ? '#8fb2de' : '#4f9bff'); g.fillStyle = f; g.beginPath(); g.arc(p[0], p[1], p[2], 0, 7); g.fill() });
}
addEventListener('DOMContentLoaded', () => document.dispatchEvent(new Event('ns-lang')));
