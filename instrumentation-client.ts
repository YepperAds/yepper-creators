const root = document.documentElement;
root.dataset.theme = 'dark';

const routeSegment = window.location.pathname.split('/')[1] || '';
if (['faq', 'how-it-works', 'privacy', 'terms', 'advertisers', 'publishers'].includes(routeSegment)) {
  root.style.colorScheme = 'light';
}
