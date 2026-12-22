// Applies a stored theme before the first paint. A separate file, because the site's CSP forbids inline scripts.
try {
  var theme = localStorage.getItem('vela-packages-theme');
  if (theme === 'light' || theme === 'dark') document.documentElement.dataset.theme = theme;
} catch (error) {
  // Storage is blocked: the system's theme applies.
}
