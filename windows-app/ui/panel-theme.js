const appearance = window.matchMedia('(prefers-color-scheme: dark)');
function applyPanelTheme() {
  document.documentElement.dataset.theme = appearance.matches ? 'dark' : 'light';
}
appearance.addEventListener('change', applyPanelTheme);
applyPanelTheme();
