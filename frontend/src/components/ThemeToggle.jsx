import { useSyncExternalStore } from 'react';

export default function ThemeToggle() {
  const controller = window.resideEaseTheme;
  const theme = useSyncExternalStore(controller.subscribe, controller.getSnapshot);
  const dark = theme === 'dark';
  return <button className="theme-toggle" type="button" aria-label="Dark mode" aria-pressed={dark} title={dark ? 'Switch to light mode' : 'Switch to dark mode'} onClick={() => controller.setTheme(dark ? 'light' : 'dark')}>
    <svg width="19" height="19" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      {dark ? <><circle cx="12" cy="12" r="4" /><path d="M12 2v2m0 16v2M2 12h2m16 0h2M5 5l1.5 1.5m11 11L19 19M5 19l1.5-1.5m11-11L19 5" /></> : <path d="M20.7 13.2A9 9 0 0 1 10.8 3.3a9 9 0 1 0 9.9 9.9Z" />}
    </svg>
  </button>;
}
