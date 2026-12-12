// Runs before React and the page styles, so a saved dark theme never flashes light.
(() => {
  const key = 'resideease_theme';
  const root = document.documentElement;
  const system = window.matchMedia?.('(prefers-color-scheme: dark)');
  const listeners = new Set();
  const valid = value => value === 'light' || value === 'dark' ? value : null;
  let preference = null;
  try { preference = valid(window.localStorage.getItem(key)); } catch { /* Storage can be disabled. */ }
  let current;
  const apply = () => {
    const next = preference || (system?.matches ? 'dark' : 'light');
    root.dataset.theme = next;
    root.style.colorScheme = next;
    root.style.backgroundColor = next === 'dark' ? '#101513' : '#fafbf9';
    document.querySelector('meta[name="theme-color"]')?.setAttribute('content', next === 'dark' ? '#101513' : '#f6d64a');
    if (current !== next) { current = next; listeners.forEach(listener => listener()); }
  };
  window.resideEaseTheme = Object.freeze({
    getSnapshot: () => current,
    subscribe: listener => { listeners.add(listener); return () => listeners.delete(listener); },
    setTheme: value => {
      if (!valid(value)) return;
      preference = value;
      try { window.localStorage.setItem(key, value); } catch { /* Keep the selection for this page. */ }
      apply();
    },
  });
  system?.addEventListener?.('change', () => { if (!preference) apply(); });
  window.addEventListener('storage', event => {
    if (event.key === key || event.key === null) { preference = valid(event.newValue); apply(); }
  });
  apply();
})();
