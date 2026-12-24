// Runs before the first paint so the page never flashes the wrong theme.
(function () {
  var choice = 'system';
  try { choice = localStorage.getItem('dv-theme') || 'system'; } catch { /* storage is off */ }
  var dark = choice === 'dark' || (choice === 'system' && matchMedia('(prefers-color-scheme: dark)').matches);
  document.documentElement.dataset.theme = dark ? 'dark' : 'light';
  document.querySelector('meta[name="theme-color"]').content = dark ? '#17090C' : '#FDF6E9';
})();
