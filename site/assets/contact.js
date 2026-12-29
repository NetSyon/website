/* The contact page prepares a message; the visitor sends it from their own email or WhatsApp. */
{
  const F = ['who', 'name', 'org', 'msg'], from = new URLSearchParams(location.search).get('s');
  const to = $('ml').closest('.con').querySelector('a[href^="mailto:"]').getAttribute('href'), chat = $('wa').closest('.con').querySelector('a[href^="https://wa.me/"]').getAttribute('href');
  F.forEach(i => { if (recall(i)) $(i).value = recall(i) });
  if (from && [...$('who').options].some(o => o.value === from)) { $('who').value = from; keep('who', from) }
  const links = () => {
    const about = $('who').selectedOptions[0].textContent, sign = [$('name').value.trim(), $('org').value.trim()].filter(Boolean).join(', ');
    const body = [L('Hello,', 'Bonjour,'), L('Subject: ', 'Sujet : ') + about, $('msg').value.trim(), sign].filter(Boolean).join('\n\n');
    $('ml').href = to + '?subject=' + encodeURIComponent('NetSyon: ' + about) + '&body=' + encodeURIComponent(body); $('wa').href = chat + '?text=' + encodeURIComponent(body);
  };
  F.forEach(i => $(i).addEventListener('input', () => { keep(i, $(i).value); links() })); links();
}
