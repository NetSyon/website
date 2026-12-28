/* The free tools. Everything runs in the browser. Two tools ask an outside service, and say so on the page:
   the leak check (api.pwnedpasswords.com) and the domain check (dns.google). */
{
const say = (level, text) => el('div', text, { class: 'vd ' + level });
const facts = rows => el('ul', rows.map(([level, title, more, code]) => el('li', el('div', [el('b', title), more ? el('span', more) : null, code ? el('code', code) : null]), { class: level })), { class: 'fx' });
const pairs = rows => el('dl', rows.flatMap(([k, v]) => [el('dt', k), el('dd', v)]), { class: 'kv' });
const put = (id, ...kids) => $(id).replaceChildren(...kids.filter(Boolean));
const hex = b => [...new Uint8Array(b)].map(x => x.toString(16).padStart(2, '0')).join('');
/* Some places that show this page, such as a design preview, forbid all outside connections. Then the browser reports it here. */
let blocked = false; document.addEventListener('securitypolicyviolation', e => { if (/connect-src/.test(e.effectiveDirective)) blocked = true });
const failed = async () => { await new Promise(r => setTimeout(r, 60)); return blocked ? 'blocked' : 'fail' };
const offline = () => say('mid', L('This preview blocks outside services, so this check can’t run here. It will run on the published website.', 'Cet aperçu bloque les services externes, donc cette vérification ne peut pas se faire ici. Elle fonctionnera sur le site publié.'));
const draws = [];               // every tool's redraw, run again when the language changes
document.addEventListener('ns-lang', () => draws.forEach(f => f()));

/* One tool at a time, named in the address: tools.html#link */
const names = all('[data-tool]').map(t => t.dataset.tool);
function open() {
  const k = names.find(n => '#' + n === location.hash) || names[0];
  all('[data-tool]').forEach(t => t.hidden = t.dataset.tool !== k);
  all('.tn a').forEach(a => { const on = a.hash === '#' + k; on ? a.setAttribute('aria-current', 'true') : a.removeAttribute('aria-current'); if (on && a.parentElement.scrollWidth > a.parentElement.clientWidth) a.parentElement.scrollLeft = a.offsetLeft - 24 });
}
all('.tn a').forEach(a => a.addEventListener('click', e => { e.preventDefault(); if (location.hash !== a.hash) location.hash = a.hash; open(); const top = $('tools').getBoundingClientRect().top; if (top < 0 || top > innerHeight * .6) scrollBy({ top: top - 110 }) }));
addEventListener('hashchange', open);

/* Self-check */
{
  const Q = [
    ['mfa', 'Do your main accounts ask for a second step, like a phone code?', 'Vos comptes principaux exigent-ils une deuxième étape, comme un code sur le téléphone?', 'Turn on multi-factor authentication', 'Activer l’authentification multifacteur'],
    ['bak', 'Could you restore your files if a computer died today?', 'Pourriez-vous récupérer vos fichiers si un ordinateur tombait en panne aujourd’hui?', 'Set up a backup you have tested', 'Mettre en place une sauvegarde testée'],
    ['upd', 'Do your devices install updates on their own?', 'Vos appareils installent-ils leurs mises à jour automatiquement?', 'Automate device updates', 'Automatiser les mises à jour'],
    ['net', 'Are guests and smart devices on a separate network?', 'Les invités et les appareils intelligents ont-ils un réseau à part?', 'Separate guest and smart devices', 'Isoler les invités et les appareils intelligents'],
    ['phi', 'Would everyone around you recognize a fake email?', 'Tout le monde autour de vous reconnaîtrait-il un faux courriel?', 'Train people to spot phishing', 'Former les gens à l’hameçonnage'],
    ['off', 'Do you know who still has access to your files and accounts?', 'Savez-vous qui a encore accès à vos fichiers et à vos comptes?', 'Review who has access', 'Réviser qui a accès à quoi']];
  let a = [...recall('quiz').padEnd(6, '-')].slice(0, 6);
  const gaps = () => Q.filter((q, i) => a[i] === 'n').map(q => L(q[3], q[4]));
  const result = () => {
    const left = a.filter(x => x !== 'y' && x !== 'n').length, g = gaps(), yes = a.filter(x => x === 'y').length;
    $('qb').hidden = !g.length;
    if (left === 6) return put('qr');
    put('qr', left ? say('', L(left + ' left to answer', left > 1 ? `Encore ${left} questions` : 'Encore 1 question')) : say(g.length === 0 ? 'ok' : g.length < 3 ? 'mid' : 'bad', L(`${yes} of 6 in place. `, `${yes} sur 6 en place. `) + (g.length === 0 ? L('A solid base.', 'Une base solide.') : g.length < 3 ? L('A few gaps to close.', 'Quelques failles à combler.') : L('Worth acting on soon.', 'À corriger sans tarder.'))),
      g.length ? facts(g.map(x => ['bad', x])) : null);
  };
  draws.push(() => {
    put('qz', ...Q.map((q, i) => el('fieldset', [el('legend', L(q[1], q[2])), el('div', [['y', L('Yes', 'Oui')], ['n', L('No or not sure', 'Non ou incertain')]].map(([v, t]) => {
      const inp = el('input', [], { type: 'radio', name: q[0], id: q[0] + '-' + v }); inp.checked = a[i] === v;
      inp.onchange = () => { a[i] = v; keep('quiz', a.join('')); result() };
      return el('label', [inp, el('span', t)]);
    }))], { class: 'q' })));
    result();
  });
  $('qb').addEventListener('click', () => {
    const own = recall('msg').replace(/(My priorities from the self-check:|Mes priorités selon l’autoévaluation :)(\n- .*)*/g, '').trim();
    keep('msg', (own ? own + '\n\n' : '') + L('My priorities from the self-check:', 'Mes priorités selon l’autoévaluation :') + gaps().map(x => '\n- ' + x).join(''));
  });
}

/* Password maker */
{
  let mode = 'say';
  const pick = n => { const top = Math.floor(4294967296 / n) * n, b = new Uint32Array(1); do crypto.getRandomValues(b); while (b[0] >= top); return b[0] % n };
  const one = s => s[pick(s.length)];
  const C = 'bdfgjklmnprstvz', V = 'aeiou', SETS = ['abcdefghijkmnopqrstuvwxyz', 'ABCDEFGHJKLMNPQRSTUVWXYZ', '23456789', '!#$%&*+-=?@'];
  function make() {
    const n = +$('pl').value; let p;
    if (mode === 'say') { p = Array.from({ length: n }, () => Array.from({ length: 3 }, () => one(C) + one(V)).join('')); const w = pick(n); p[w] = p[w][0].toUpperCase() + p[w].slice(1); p = p.join('-') + '-' + (10 + pick(90)) }
    else { const sets = $('ps').checked ? SETS : SETS.slice(0, 3); do p = Array.from({ length: n }, () => one(sets.join(''))).join(''); while (!sets.every(s => [...p].some(c => s.includes(c)))) }
    $('pw').textContent = p; label();
  }
  const label = () => { const n = $('pl').value; $('plen').textContent = mode === 'say' ? L(n + ' words', n + ' mots') : L(n + ' characters', n + ' caractères') };
  function set(m) { mode = m; all('[data-pm]').forEach(b => b.setAttribute('aria-pressed', b.dataset.pm === m)); const r = $('pl'); [r.min, r.max] = m === 'say' ? [3, 7] : [12, 40]; r.value = m === 'say' ? 4 : 20; $('psw').hidden = m === 'say'; make() }
  all('[data-pm]').forEach(b => b.onclick = () => set(b.dataset.pm)); $('pl').oninput = $('ps').onchange = $('pnew').onclick = make;
  $('pcopy').onclick = async () => {
    const b = $('pcopy'), old = [...b.childNodes];
    try { await navigator.clipboard.writeText($('pw').textContent); b.textContent = L('Copied', 'Copié') }
    catch { getSelection().selectAllChildren($('pw')); b.textContent = L('Selected, press Ctrl+C', 'Sélectionné, faites Ctrl+C') }
    setTimeout(() => b.replaceChildren(...old), 1800);
  };
  set('say'); draws.push(label);
}

/* Password checker */
{
  const COMMON = 'password motdepasse passw0rd azerty qwerty letmein welcome bienvenue admin iloveyou jetaime monkey dragon football hockey soleil sunshine princess princesse master shadow canada quebec montreal toronto microsoft netsyon login secret doudou loulou chouchou'.split(' ');
  const ROWS = ['abcdefghijklmnopqrstuvwxyz', '01234567890', 'qwertyuiop', 'asdfghjkl', 'zxcvbnm', 'azertyuiop', 'qsdfghjklm', 'wxcvbn'];
  function judge(p) {
    const low = p.toLowerCase().replace(/[@4]/g, 'a').replace(/0/g, 'o').replace(/[1!]/g, 'i').replace(/3/g, 'e').replace(/[$5]/g, 's'), why = [];
    let size = 0; for (const [re, n] of [[/[a-z]/, 26], [/[A-Z]/, 26], [/\d/, 10], [/[^A-Za-z\d]/, 32]]) if (re.test(p)) size += n;
    let len = p.length;
    const word = COMMON.find(w => low.includes(w) || p.toLowerCase().includes(w));
    if (word) { len -= word.length - 1; why.push(['bad', L('Contains a very common word', 'Contient un mot très courant'), word]) }
    let run = 0; for (const r of ROWS) for (const s of [r, [...r].reverse().join('')]) for (let i = 0; i + 4 <= s.length; i++) if (p.toLowerCase().includes(s.slice(i, i + 4))) run++;
    if (run) { len -= run + 2; why.push(['bad', L('Follows a keyboard or number sequence', 'Suit une séquence de clavier ou de chiffres')]) }
    const rep = p.match(/(.)\1{2,}/g); if (rep) { len -= rep.join('').length - rep.length; why.push(['bad', L('Repeats the same character', 'Répète le même caractère')]) }
    if (/(19|20)\d\d/.test(p)) { len -= 3; why.push(['mid', L('Contains what looks like a year', 'Contient ce qui ressemble à une année')]) }
    if (p.length < 12) why.push(['bad', L('Shorter than 12 characters', 'Moins de 12 caractères')]); else why.push(['ok', L(p.length + ' characters long', p.length + ' caractères')]);
    const bits = Math.max(0, len) * Math.log2(size || 1);
    return { score: bits < 40 || p.length < 8 ? 0 : bits < 60 || p.length < 12 ? 1 : bits < 80 ? 2 : 3, why };
  }
  const show = () => {
    const p = $('sp').value; $('sl').hidden = !p; put('sk'); if (!p) return put('sr');
    const j = judge(p);
    put('sr', say(['bad', 'mid', 'ok', 'ok'][j.score], [L('Easy to guess', 'Facile à deviner'), L('Could be stronger', 'Pourrait être plus solide'), L('Good', 'Bon'), L('Very strong', 'Très solide')][j.score]), facts(j.why));
  };
  $('sp').oninput = show; $('ss').onchange = () => $('sp').type = $('ss').checked ? 'text' : 'password'; draws.push(show);
  $('sl').onclick = async () => {
    const typed = $('sp').value; put('sk', say('', L('Looking…', 'Recherche…')));
    try {
      const h = hex(await crypto.subtle.digest('SHA-1', new TextEncoder().encode(typed))).toUpperCase();
      const r = await fetch('https://api.pwnedpasswords.com/range/' + h.slice(0, 5)); if (!r.ok) throw 0;
      const hit = (await r.text()).split(/\r?\n/).find(l => l.startsWith(h.slice(5) + ':')), n = hit ? +hit.split(':')[1] : 0;
      if ($('sp').value !== typed) return;
      put('sk', n ? say('bad', L(`Found ${n.toLocaleString('en-CA')} times in known leaks. Don’t use it.`, `Trouvé ${n.toLocaleString('fr-CA')} fois dans des fuites connues. Ne l’utilisez pas.`)) : say('ok', L('Not found in the known leaks.', 'Introuvable dans les fuites connues.')));
    } catch { put('sk', await failed() === 'blocked' ? offline() : say('mid', L('The leak service can’t be reached from here. Try again later.', 'Le service de recherche de fuites est inaccessible d’ici. Réessayez plus tard.'))) }
  };
}

/* Shared: the part of a host name that somebody registered. Covers the common two-part endings. */
const TWO = /\.(co|com|org|net|gov|ac|edu|gouv)\.[a-z]{2}$|\.(qc|on|bc|ab|mb|sk|ns|nb|nl|pe|yt|nt|nu|gc)\.ca$/;
const owner = h => h.split('.').slice(TWO.test('.' + h) ? -3 : -2).join('.');

/* Link inspector */
{
  const SHORT = 'bit.ly tinyurl.com t.co goo.gl ow.ly is.gd buff.ly rebrand.ly cutt.ly shorturl.at rb.gy t.ly tiny.cc lnkd.in'.split(' ');
  const BRANDS = { microsoft: ['microsoft.com', 'microsoftonline.com'], office: ['office.com'], outlook: ['outlook.com', 'office.com'], paypal: ['paypal.com'], amazon: ['amazon.com', 'amazon.ca', 'amazonaws.com'], apple: ['apple.com'], google: ['google.com', 'google.ca', 'googleapis.com'], desjardins: ['desjardins.com'], interac: ['interac.ca'], netflix: ['netflix.com'], purolator: ['purolator.com'], postescanada: ['canadapost-postescanada.ca'], canadapost: ['canadapost-postescanada.ca'], rbc: ['rbc.com', 'rbcroyalbank.com'] };
  const parse = s => { try { const u = new URL(/^[a-z][a-z\d+.-]*:/i.test(s) ? s : 'https://' + s); return u } catch { return null } };
  function unwrap(u) {
    const h = u.hostname; let n = null, by = '';
    if (h.endsWith('.safelinks.protection.outlook.com')) { n = u.searchParams.get('url'); by = 'Microsoft Safe Links' }
    else if (/^(www\.)?google\.[a-z.]+$/.test(h) && u.pathname === '/url') { n = u.searchParams.get('q') || u.searchParams.get('url'); by = 'Google' }
    else if (h === 'urldefense.proofpoint.com' && u.searchParams.get('u')) { try { n = decodeURIComponent(u.searchParams.get('u').replace(/-/g, '%').replace(/_/g, '/')) } catch {} by = 'Proofpoint' }
    const p = n && parse(n); return p && /^https?:$/.test(p.protocol) ? [p, by] : null;
  }
  const show = () => {
    const raw = $('li').value.trim(); if (!raw) return put('lr');
    let u = parse(raw.replace(/\s+/g, '')); if (!u || (/^https?:$/.test(u.protocol) && !/[.:]/.test(u.hostname))) return put('lr', say('mid', L('That doesn’t look like a web link. Paste the full address.', 'Cela ne ressemble pas à un lien web. Collez l’adresse complète.')));
    const by = []; for (let i = 0, w; i < 5 && (w = unwrap(u)); i++) { u = w[0]; by.push(w[1]) }
    const rows = [], h = u.hostname, own = owner(h);
    if (!/^https?:$/.test(u.protocol)) return put('lr', say('bad', L('This isn’t a normal web link. Don’t open it.', 'Ce n’est pas un lien web normal. Ne l’ouvrez pas.')), pairs([[L('Type', 'Type'), u.protocol]]));
    if (u.username) rows.push(['bad', L('Hides its real address behind an @', 'Cache sa vraie adresse derrière un @'), L('Everything before the @ is there to mislead.', 'Tout ce qui précède le @ sert à tromper.')]);
    const ip = /^[\d.]+$/.test(h) || h.startsWith('['); if (ip) rows.push(['bad', L('Uses a number instead of a name', 'Utilise un numéro au lieu d’un nom')]);
    if (/(^|\.)xn--/.test(h)) rows.push(['bad', L('Uses special letters that can imitate another name', 'Utilise des lettres spéciales qui peuvent imiter un autre nom')]);
    const br = Object.keys(BRANDS).find(b => h.replace(/0/g, 'o').replace(/1/g, 'l').replace(/rn/g, 'm').split(/[.-]/).includes(b) && !BRANDS[b].includes(own) && own.split('.')[0] !== b); if (br && !ip) rows.push(['bad', L(`Mentions “${br}”, but the site belongs to ${own}`, `Mentionne « ${br} », mais le site appartient à ${own}`)]);
    if (SHORT.includes(own)) rows.push(['mid', L('Short link: the final destination is hidden', 'Lien raccourci : la destination finale est cachée')]);
    if (u.protocol === 'http:') rows.push(['mid', L('Not encrypted (http)', 'Non chiffré (http)')]);
    if (u.port) rows.push(['mid', L('Uses an unusual port: ', 'Utilise un port inhabituel : ') + u.port]);
    if (!ip && h.split('.').length > 5) rows.push(['mid', L('Very long site name, often used to hide the real one', 'Nom de site très long, souvent utilisé pour cacher le vrai')]);
    const bad = rows.some(r => r[0] === 'bad');
    put('lr', say(bad ? 'bad' : rows.length ? 'mid' : '', L('This link goes to ', 'Ce lien mène à ') + (ip ? h : own)),
      rows.length ? facts(rows) : facts([['ok', L('No common warning sign found', 'Aucun signe d’alerte courant'), L('That doesn’t prove the site is safe. Do you recognize its name?', 'Cela ne prouve pas que le site est sûr. Reconnaissez-vous son nom?')]]),
      pairs([[L('Full address', 'Adresse complète'), u.href], ...(by.length ? [[L('Unwrapped from', 'Décodé depuis'), by.join(', ')]] : [])]));
  };
  $('li').oninput = show; draws.push(show);
  $('lx').onclick = () => { $('li').value = 'https://can01.safelinks.protection.outlook.com/?url=http%3A%2F%2Fmicrosoft.account-verify.example.com%2Flogin&data=05'; show() };
}

/* File fingerprint */
{
  let sum = '', name = '', busy = false, big = false, turn = 0;
  const show = () => {
    $('fn').textContent = name || L('Choose a file, or drop it here', 'Choisissez un fichier ou déposez-le ici');
    put('fr', busy ? say('', L('Reading…', 'Lecture…')) : big ? say('mid', L('This file is over 1 GB, too large for the browser.', 'Ce fichier dépasse 1 Go, c’est trop pour le navigateur.')) : sum ? el('div', sum, { class: 'big' }) : null);
    const c = $('fc').value.toLowerCase().replace(/^sha-?256\s*[:=]\s*/, '').replace(/[^0-9a-f]/g, '');
    put('fm', !sum || !c ? null : c.length !== 64 ? say('mid', L('A SHA-256 fingerprint has 64 characters. This one has ', 'Une empreinte SHA-256 compte 64 caractères. Celle-ci en a ') + c.length + '.') : c === sum ? say('ok', L('They match. The file is the one the publisher describes.', 'Elles sont identiques. C’est bien le fichier décrit par l’éditeur.')) : say('bad', L('They’re different. Don’t open this file.', 'Elles sont différentes. N’ouvrez pas ce fichier.')));
  };
  async function read(f) { if (!f) return; const me = ++turn; name = f.name; sum = ''; big = f.size > 1e9; busy = !big; show(); if (big) return; try { const h = hex(await crypto.subtle.digest('SHA-256', await f.arrayBuffer())); if (me === turn) sum = h } catch { if (me === turn) name = L('This file couldn’t be read. Choose it again.', 'Ce fichier n’a pas pu être lu. Choisissez-le de nouveau.') } if (me === turn) { busy = false; show() } }
  $('fi').onchange = () => read($('fi').files[0]); $('fc').oninput = show; draws.push(show);
  const d = $('fd'); d.ondragover = e => { e.preventDefault(); d.classList.add('over') }; d.ondragleave = () => d.classList.remove('over'); d.ondrop = e => { e.preventDefault(); d.classList.remove('over'); read(e.dataTransfer.files[0]) };
}

/* Email domain check */
{
  let last = null, turn = 0;
  async function dns(name, type) {
    const r = await fetch('https://dns.google/resolve?name=' + encodeURIComponent(name) + '&type=' + type); if (!r.ok) throw 0;
    const j = await r.json(), code = { MX: 15, TXT: 16, CNAME: 5 }[type]; if (j.Status !== 0 && j.Status !== 3) throw 0;
    return { missing: j.Status === 3, list: (j.Answer || []).filter(a => a.type === code).map(a => type === 'TXT' ? (/^"/.test(a.data) ? a.data.replace(/^"|"$/g, '').replace(/"\s*"/g, '') : a.data) : a.data) };
  }
  const show = () => {
    if (!last) return; if (last === 'wait') return put('dr', say('', L('Checking…', 'Vérification…')));
    if (last === 'form') return put('dr', say('mid', L('Enter a domain such as netsyon.com.', 'Entrez un domaine comme netsyon.com.')));
    if (last === 'blocked') return put('dr', offline());
    if (last === 'fail') return put('dr', say('mid', L('The DNS service can’t be reached from here. Try again later.', 'Le service DNS est inaccessible d’ici. Réessayez plus tard.')));
    const { d, mx, spf, dmarc, dkim, sample } = last;
    if (mx.missing) return put('dr', say('mid', L(`${d} doesn’t seem to exist. Check the spelling.`, `${d} ne semble pas exister. Vérifiez l’orthographe.`)));
    const rows = [], host = mx.list.map(x => x.split(' ').pop().replace(/\.$/, '')).filter(Boolean), ms = host.some(h => /mail\.protection\.outlook\.com$|\.mx\.microsoft$/i.test(h)), gg = host.some(h => /google(mail)?\.com$/i.test(h));
    rows.push(host.length ? ['ok', L('Receives email', 'Reçoit des courriels') + (ms ? L(' with Microsoft 365', ' avec Microsoft 365') : gg ? L(' with Google', ' avec Google') : ''), '', host.join('\n')] : ['mid', L('Doesn’t receive email', 'Ne reçoit pas de courriels'), L('No mail server is published.', 'Aucun serveur de courriel n’est publié.')]);
    const s = spf.length === 1 ? spf[0] : '', end = (s.match(/(?:^|\s)([-~?+]?)all(?:\s|$)/i) || [])[1], redir = /\sredirect=/i.test(s);
    const sOk = s && (end === '-' || end === '~' || redir);
    rows.push(spf.length > 1 ? ['bad', L('SPF: more than one record', 'SPF : plusieurs enregistrements'), L('Only one is allowed, so mail servers may ignore them all.', 'Un seul est permis, donc les serveurs peuvent tous les ignorer.'), spf.join('\n')]
      : !s ? ['bad', L('SPF: missing', 'SPF : absent'), L('Nothing says which servers may send in your name.', 'Rien n’indique quels serveurs peuvent envoyer en votre nom.')]
      : sOk ? ['ok', L('SPF: in place', 'SPF : en place'), L('Lists the servers allowed to send in your name.', 'Indique les serveurs autorisés à envoyer en votre nom.'), s]
      : ['bad', L('SPF: too open', 'SPF : trop permissif'), L('It doesn’t reject servers that aren’t on the list.', 'Il ne rejette pas les serveurs absents de la liste.'), s]);
    rows.push(dkim.length ? ['ok', L('DKIM: signing key found', 'DKIM : clé de signature trouvée'), L('Your messages can be signed so changes are noticed.', 'Vos messages peuvent être signés, ce qui révèle toute modification.'), dkim.join(', ')] : ['mid', L('DKIM: not found', 'DKIM : introuvable'), L('Only the usual Microsoft and Google key names were tried, so yours may use another name.', 'Seuls les noms de clés habituels de Microsoft et de Google ont été essayés. La vôtre porte peut-être un autre nom.')]);
    const m = dmarc.length === 1 ? dmarc[0] : '', p = ((m.match(/;\s*p\s*=\s*(\w+)/i) || [])[1] || '').toLowerCase(), pct = +((m.match(/;\s*pct\s*=\s*(\d+)/i) || [, 100])[1]);
    rows.push(dmarc.length > 1 ? ['bad', L('DMARC: more than one record', 'DMARC : plusieurs enregistrements'), L('Mail servers will ignore them.', 'Les serveurs les ignoreront.'), dmarc.join('\n')]
      : !m || !p ? ['bad', L('DMARC: missing', 'DMARC : absent'), L('Fake emails in your name can still be delivered.', 'De faux courriels en votre nom peuvent encore être livrés.'), m]
      : p === 'none' ? ['mid', L('DMARC: watching only', 'DMARC : surveillance seulement'), L('Fakes are reported but not blocked. Aim for “quarantine”, then “reject”.', 'Les faux sont signalés, mais pas bloqués. Visez « quarantine », puis « reject ».'), m]
      : pct < 100 ? ['mid', L(`DMARC: applies to ${pct}% of messages`, `DMARC : appliqué à ${pct} % des messages`), '', m] : ['ok', p === 'reject' ? L('DMARC: fakes are rejected', 'DMARC : les faux sont rejetés') : L('DMARC: fakes go to junk', 'DMARC : les faux vont aux indésirables'), '', m]);
    const strong = (p === 'reject' || p === 'quarantine') && pct === 100 && dmarc.length === 1;
    put('dr', sample ? el('p', L('Example result for a made-up company:', 'Exemple de résultat pour une entreprise fictive :'), { class: 'eg' }) : null, strong && sOk ? say('ok', L(`${d} is well protected against faking.`, `${d} est bien protégé contre l’usurpation.`)) : strong || p === 'none' && sOk ? say('mid', L(`${d} is partly protected.`, `${d} est protégé en partie.`)) : say('bad', L(`Someone could send email as ${d}.`, `Quelqu’un pourrait envoyer des courriels au nom de ${d}.`)), facts(rows));
  };
  $('df').onsubmit = async e => {
    e.preventDefault(); const me = ++turn;
    let d = $('di').value.trim().toLowerCase().replace(/^[a-z]+:\/\//, '').replace(/^.*@/, '').replace(/[/?#:].*$/, '').replace(/^www\./, '').replace(/\.$/, '');
    try { d = new URL('https://' + d).hostname } catch { d = '' }
    if (!/^[a-z\d-]+(\.[a-z\d-]+)+$/.test(d) || /^[\d.]+$/.test(d)) { last = 'form'; return show() }
    last = 'wait'; show(); let got;
    try {
      const [mx, txt, dm, ...keys] = await Promise.all([dns(d, 'MX'), dns(d, 'TXT'), dns('_dmarc.' + d, 'TXT'), dns('selector1._domainkey.' + d, 'CNAME'), dns('selector2._domainkey.' + d, 'CNAME'), dns('google._domainkey.' + d, 'TXT')]);
      let dmarc = dm.list.filter(x => /^v=DMARC1/i.test(x)); if (!dmarc.length && owner(d) !== d) dmarc = (await dns('_dmarc.' + owner(d), 'TXT')).list.filter(x => /^v=DMARC1/i.test(x));
      got = { d, mx, spf: txt.list.filter(x => /^v=spf1(\s|$)/i.test(x)), dmarc, dkim: ['selector1', 'selector2', 'google'].filter((n, i) => keys[i].list.length) };
    } catch { got = await failed() }
    if (me === turn) { last = got; show() }
  };
  $('dx').onclick = () => { turn++; $('di').value = 'example.com'; last = { sample: true, d: 'example.com', mx: { missing: false, list: ['0 example-com.mail.protection.outlook.com.'] }, spf: ['v=spf1 include:spf.protection.outlook.com -all'], dmarc: ['v=DMARC1; p=none; rua=mailto:reports@example.com'], dkim: ['selector1', 'selector2'] }; show() };
  draws.push(show);
}

/* Email headers */
{
  const EX = `Return-Path: <bounce@mailer.example.net>
Authentication-Results: mx.example.com; spf=pass smtp.mailfrom=mailer.example.net;
 dkim=none; dmarc=fail action=none header.from=example.com
Received: from edge.example.com (10.0.0.5) by mailbox.example.com; Mon, 14 Dec 2026 09:04:41 -0500
Received: from relay.example.net (203.0.113.9) by edge.example.com; Mon, 14 Dec 2026 09:04:38 -0500
Received: from laptop (198.51.100.7) by relay.example.net; Mon, 14 Dec 2026 14:03:55 +0000
From: "Accounts" <billing@example.com>
Reply-To: billing.example@freemail.example
Subject: Updated bank details
Date: Mon, 14 Dec 2026 14:03:50 +0000`;
  const word = s => { try { return s.replace(/(=\?[^?]+\?[bq]\?[^?]*\?=)\s+(?==\?)/gi, '$1').replace(/=\?([^?*]+)[^?]*\?([bq])\?([^?]*)\?=/gi, (m, cs, k, v) => new TextDecoder(cs).decode(Uint8Array.from(k.toLowerCase() === 'b' ? atob(v) : v.replace(/_/g, ' ').replace(/=([\da-f]{2})/gi, (x, h) => String.fromCharCode(parseInt(h, 16))), c => c.charCodeAt(0)))) } catch { return s } };
  const dom = s => { const m = s.match(/@([a-z\d.-]+)/gi); return m ? m[m.length - 1].slice(1).toLowerCase().replace(/\.$/, '') : '' };
  const show = () => {
    const raw = $('hi').value.replace(/\r/g, '').replace(/^\s+/, ''); if (!raw.trim()) return put('hr');
    const H = raw.split(/\n\s*\n/)[0].replace(/\n[ \t]+/g, ' ').split('\n').map(l => l.match(/^([\w-]+):\s*(.*)$/)).filter(Boolean).map(m => [m[1].toLowerCase(), m[2]]);
    const get = n => (H.find(h => h[0] === n) || [, ''])[1], from = word(get('from')), reply = word(get('reply-to')), ret = get('return-path'), auth = get('authentication-results') || get('arc-authentication-results');
    if (!from && !get('received')) return put('hr', say('mid', L('No email headers found. Paste the full text, starting from the top.', 'Aucun en-tête trouvé. Collez le texte complet, depuis le début.')));
    const rows = [], res = k => ((auth.match(new RegExp('(?:^|[\\s;])' + k + '=(\\w+)', 'i')) || [])[1] || '').toLowerCase();
    for (const k of ['spf', 'dkim', 'dmarc']) { const v = res(k); rows.push([v === 'pass' || v === 'bestguesspass' ? 'ok' : v === 'fail' ? 'bad' : 'mid', k.toUpperCase() + L(': ', ' : ') + (v === 'pass' ? L('passed', 'réussi') : v === 'fail' ? L('failed', 'échoué') : v ? v : L('no result', 'aucun résultat'))]) }
    if (reply && dom(reply) && owner(dom(reply)) !== owner(dom(from))) rows.push(['bad', L('Replies go somewhere else', 'Les réponses vont ailleurs'), L(`Sent from ${dom(from)}, but replies go to ${dom(reply)}.`, `Envoyé de ${dom(from)}, mais les réponses vont à ${dom(reply)}.`)]);
    if (dom(ret) && dom(from) && owner(dom(ret)) !== owner(dom(from))) rows.push(['mid', L('Sent through another domain', 'Envoyé par un autre domaine'), L(`${dom(ret)}. This is normal for newsletters and booking services.`, `${dom(ret)}. C’est normal pour les infolettres et les services de réservation.`)]);
    const bad = rows.some(r => r[0] === 'bad');
    const hops = H.filter(h => h[0] === 'received').reverse().map(h => ({ who: (h[1].match(/^from\s+(\S+)/i) || h[1].match(/\bby\s+(\S+)/i) || [, '?'])[1].replace(/;$/, ''), at: Date.parse(h[1].split(';').pop().replace(/\([^)]*\)/g, '').trim()) }));
    const span = s => s < 60 ? Math.max(0, Math.round(s)) + ' s' : s < 3600 ? Math.round(s / 60) + ' min' : Math.round(s / 360) / 10 + ' h';
    put('hr', say(bad ? 'bad' : rows.some(r => r[0] === 'mid') ? 'mid' : 'ok', bad ? L('Be careful with this message.', 'Méfiez-vous de ce message.') : rows.some(r => r[0] === 'mid') ? L('Some checks are missing or unclear.', 'Certaines vérifications manquent ou sont incertaines.') : L('The sender checks passed.', 'Les vérifications de l’expéditeur sont réussies.')), facts(rows),
      pairs([[L('From', 'De'), from || '?'], ...(reply ? [[L('Reply to', 'Répondre à'), reply]] : []), [L('Subject', 'Objet'), word(get('subject')) || '?'], ['Date', get('date') || '?'],
        ...hops.map((h, i) => [L('Stop ', 'Étape ') + (i + 1), h.who + (i && h.at && hops[i - 1].at ? ' (+' + span((h.at - hops[i - 1].at) / 1000) + ')' : '')])]));
  };
  $('hi').oninput = show; $('hx').onclick = () => { $('hi').value = EX; show() }; draws.push(show);
}

/* Token reader */
{
  const TIME = { iat: ['Issued', 'Émis'], nbf: ['Valid from', 'Valide dès'], exp: ['Expires', 'Expire'] };
  const NAMES = { iss: ['Issuer', 'Émetteur'], aud: ['Audience', 'Destinataire'], app_displayname: ['Application', 'Application'], appid: ['Application ID', 'ID d’application'], tid: ['Tenant ID', 'ID du locataire'], upn: ['User', 'Utilisateur'], preferred_username: ['User', 'Utilisateur'], scp: ['Delegated permissions', 'Autorisations déléguées'], roles: ['Roles', 'Rôles'] };
  const part = s => JSON.parse(new TextDecoder().decode(Uint8Array.from(atob(s.replace(/-/g, '+').replace(/_/g, '/')), c => c.charCodeAt(0))));
  const show = () => {
    const raw = $('ti').value.trim().replace(/^Bearer\s+/i, '').replace(/\s+/g, ''); if (!raw) return put('tr');
    let h, p; try { const s = raw.split('.'); if (s.length !== 3 && s.length !== 5) throw 0; h = part(s[0]); if (s.length === 5) return put('tr', say('mid', L('This token is encrypted. Its content can’t be read here.', 'Ce jeton est chiffré. Son contenu ne peut pas être lu ici.')), el('pre', JSON.stringify(h, null, 2))); p = part(s[1]); if (!p || typeof p !== 'object') throw 0 } catch { return put('tr', say('mid', L('This isn’t a complete JWT. It should have three parts separated by dots.', 'Ce n’est pas un JWT complet. Il doit avoir trois parties séparées par des points.'))) }
    const now = Date.now() / 1000, when = s => new Date(s * 1000).toLocaleString(L('en-CA', 'fr-CA'), { dateStyle: 'long', timeStyle: 'short' }), none = String(h.alg).toLowerCase() === 'none';
    put('tr', none ? say('bad', L('Not signed. Never accept this token.', 'Non signé. N’acceptez jamais ce jeton.')) : typeof p.exp !== 'number' ? say('mid', L('No expiry date.', 'Aucune date d’expiration.')) : p.exp < now ? say('', L('This token has expired.', 'Ce jeton est expiré.')) : say('mid', L('Still valid. Keep it secret.', 'Encore valide. Gardez-le secret.')),
      pairs([[L('Algorithm', 'Algorithme'), String(h.alg)], ...Object.keys(NAMES).filter(k => p[k] != null).map(k => [L(...NAMES[k]), [p[k]].flat().join(', ')]), ...Object.keys(TIME).filter(k => typeof p[k] === 'number' && Math.abs(p[k]) < 8e12).map(k => [L(...TIME[k]), when(p[k])])]), el('pre', JSON.stringify(p, null, 2), { class: 'gapt' }));
  };
  $('ti').oninput = show; draws.push(show);
  $('tx').onclick = () => { const b = o => btoa(JSON.stringify(o)).replace(/=+$/, '').replace(/\+/g, '-').replace(/\//g, '_'), n = Math.floor(Date.now() / 1000); $('ti').value = [b({ typ: 'JWT', alg: 'RS256', kid: 'sample' }), b({ aud: 'https://graph.microsoft.com', iss: 'https://sts.windows.net/00000000-0000-0000-0000-000000000000/', iat: n - 600, nbf: n - 600, exp: n + 3000, app_displayname: 'Sample app', tid: '00000000-0000-0000-0000-000000000000', scp: 'User.Read Mail.Read' }), 'c2FtcGxl'].join('.'); show() };
}

/* Subnet calculator */
{
  const ip = n => [24, 16, 8, 0].map(s => (n >>> s) & 255).join('.');
  const show = () => {
    const m = $('ni').value.trim().match(/^(\d{1,3})\.(\d{1,3})\.(\d{1,3})\.(\d{1,3})\s*\/\s*(\d{1,2})$/);
    if (!m || m.slice(1, 5).some(x => +x > 255) || +m[5] > 32) return put('nr', say('mid', L('Enter an address and prefix, such as 10.0.0.0/24.', 'Entrez une adresse et un préfixe, comme 10.0.0.0/24.')));
    const a = m.slice(1, 5).reduce((n, x) => n * 256 + +x, 0), c = +m[5], size = 2 ** (32 - c), net = Math.floor(a / size) * size, end = net + size - 1, mask = 4294967296 - size, use = c === 32 ? 1 : c === 31 ? 2 : size - 2;
    const priv = [[10, 0, 8], [172, 16, 12], [192, 168, 16]].some(([x, y, b]) => { const s = 2 ** (32 - b), n = (x * 256 + y) * 65536; return net >= n && end < n + s });
    put('nr', el('div', ip(net) + '/' + c, { class: 'big' }), pairs([[L('Usable addresses', 'Adresses utilisables'), use.toLocaleString(L('en-CA', 'fr-CA'))], [L('First', 'Première'), ip(c > 30 ? net : net + 1)], [L('Last', 'Dernière'), ip(c > 30 ? end : end - 1)], ...(c < 31 ? [[L('Broadcast', 'Diffusion'), ip(end)]] : []), [L('Mask', 'Masque'), ip(mask)], [L('Wildcard mask', 'Masque générique'), ip(size - 1)], [L('Private range', 'Plage privée'), priv ? L('Yes', 'Oui') : L('No', 'Non')]]));
  };
  $('ni').oninput = show; draws.push(show);
}
open();
}
