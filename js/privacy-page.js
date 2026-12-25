const btns = document.querySelectorAll('[data-set-lang]');
const applyLang = lang => {
  document.body.classList.toggle('is-en', lang === 'en');
  document.documentElement.lang = lang === 'en' ? 'en' : 'bn';
  btns.forEach(b => b.classList.toggle('active', b.dataset.setLang === lang));
};
if (localStorage.getItem('spt-language-v1') === 'en') applyLang('en');
btns.forEach(b => b.onclick = () => applyLang(b.dataset.setLang));
