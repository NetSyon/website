/* The projects page. The build puts the public repositories in #repos. If the visitor allows outside
   content, the browser then asks GitHub for the current list, so a new repository shows up before the next build. */
{
  const data = JSON.parse($('repos').textContent), DOT = { JavaScript: '#e5c21a', TypeScript: '#3178c6', Python: '#3f7cb0', PowerShell: '#5391fe', HTML: '#e34c26', CSS: '#7a4fb8', Shell: '#3fae49', 'C#': '#2f9a3a', Go: '#00a5c8', Bicep: '#519aba', HCL: '#844fba' };
  let repos = data.repos, langs = '';
  const day = d => new Date(d).toLocaleDateString(L('en-CA', 'fr-CA'), { year: 'numeric', month: 'long', day: 'numeric' });
  const web = u => /^https:\/\//.test(u || '') ? u : '';
  const out = (href, text, cls) => el('a', text, { class: 'btn ' + cls, href, target: '_blank', rel: 'noopener' });
  function card(r) {
    const c = el('canvas', [], { 'data-art': r.name, width: 720, height: 360, 'aria-hidden': 'true' }); art(c);
    const page = r.page ? 'projects/' + encodeURIComponent(r.name) + '.html' : '';
    const facts = [r.language && el('span', [el('i'), r.language]), el('span', L('Updated ', 'Mis à jour le ') + day(r.pushed)), r.stars ? el('span', r.stars + L(r.stars > 1 ? ' stars' : ' star', r.stars > 1 ? ' étoiles' : ' étoile')) : null, r.license ? el('span', L('Licence: ' + r.license, 'Licence : ' + (r.license_fr || r.license))) : null].filter(Boolean);
    const k = el('div', facts, { class: 'k' }); k.style.setProperty('--dot', DOT[r.language] || '#8aa0c0');
    return el('article', [c, el('div', [
      el('h2', el('a', L(r.title, r.title_fr), page ? { href: page } : { href: r.url, target: '_blank', rel: 'noopener' })),
      el('p', L(r.about, r.about_fr) || L('No description yet.', 'Aucune description pour le moment.'), { class: 'd' }), k,
      el('div', [page && el('a', L('Read about it', 'En savoir plus'), { class: 'btn', href: page }), web(r.site) && out(r.site, L('Open the project', 'Ouvrir le projet'), 'alt'), out(r.url, L('View the code', 'Voir le code'), page ? 'alt' : ''), out(r.url + '/archive/refs/heads/' + encodeURIComponent(r.branch) + '.zip', L('Download ZIP', 'Télécharger en ZIP'), 'alt')].filter(Boolean), { class: 'a' })], { class: 't' })]);
  }
  function show() {
    const q = plain($('pq').value.trim()), names = [...new Set(repos.map(r => r.language).filter(Boolean))].sort();
    if (!names.includes(langs)) langs = '';
    $('pbar').hidden = repos.length < 4;
    $('plang').replaceChildren(...['', ...names].map(n => { const b = el('button', n || L('All', 'Tous'), { 'aria-pressed': n === langs }); b.onclick = () => { langs = n; show() }; return b }));
    const list = repos.filter(r => (!langs || r.language === langs) && plain([r.name, r.title, r.title_fr, r.about, r.about_fr, r.language].join(' ')).includes(q));
    $('pj').className = 'pj' + (list.length % 2 ? ' lead' : ''); $('pj').replaceChildren(...list.map(card)); $('pnone').hidden = list.length > 0;
  }
  $('pq').oninput = show; document.addEventListener('ns-lang', show);
  const tidy = s => s.replace(/[-_]+/g, ' ').replace(/^./, x => x.toUpperCase());
  let asked = false;
  async function ask() {
    if (asked || !allowed('external')) return; asked = true;
    try {
      const res = await fetch('https://api.github.com/orgs/' + data.org + '/repos?type=public&sort=pushed&per_page=100'); if (!res.ok) return;
      const known = Object.fromEntries(data.repos.map(r => [r.name, r]));
      const found = await res.json(), have = new Set(found.map(r => r.name.toLowerCase()));
      repos = [...data.repos.filter(r => r.extra && !have.has(r.name.toLowerCase())), ...found.filter(r => !r.private && !r.archived && !r.fork && !data.hide.includes(r.name)).map(r => {
        const k = known[r.name] || {}, about = (r.description || '').trim();
        return { title: tidy(r.name), title_fr: tidy(r.name), about, about_fr: about, ...k, name: r.name, url: r.html_url, site: r.homepage, language: r.language, stars: r.stargazers_count, pushed: r.pushed_at, branch: r.default_branch, license: k.license || (r.license && r.license.spdx_id !== 'NOASSERTION' ? r.license.spdx_id : '') };
      })].sort((a, b) => b.pushed.localeCompare(a.pushed));
      show();
    } catch { /* offline or limited by GitHub: the built-in list stays */ }
  }
  ask(); document.addEventListener('ns-consent', ask);
}
