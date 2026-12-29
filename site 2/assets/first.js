/* Runs before the first paint. data-mode holds the theme: "light" or "dark".
   A saved choice wins, then the device setting. */
const root = document.documentElement;
const read = (k, s) => { try { return window[s].getItem(k) } catch { return null } };
const saved = k => read(k, 'sessionStorage') || read(k, 'localStorage');
const mq = matchMedia('(prefers-color-scheme:dark)');
const setMode = () => { const m = saved('ns-theme') || root.dataset.theme || (mq.matches ? 'dark' : 'light'); if (root.dataset.mode !== m) root.dataset.mode = m };
setMode();
/* First visit to the English home page with a French browser: go to the French one. */
if (root.lang === 'en' && /(^|\/)(index\.html)?$/.test(location.pathname) && root.dataset.home === '' && !saved('ns-lang') && /^fr/i.test(navigator.language) && !document.referrer.startsWith(location.origin + '/')) location.replace('fr/index.html');
