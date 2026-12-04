// =====================================================================
//  theme.js – light / dark mode
//  The choice is remembered on this device ("localStorage").
//  'system' means: follow the phone/laptop setting.
// =====================================================================

const KEY = 'calm-theme';

/** 'light', 'dark' or 'system' */
export function getThemeChoice() {
  try {
    return localStorage.getItem(KEY) || 'system';
  } catch {
    return 'system';
  }
}

/** Work out the real theme and apply it to the page */
export function applyTheme(choice = getThemeChoice()) {
  const systemDark = window.matchMedia('(prefers-color-scheme: dark)').matches;
  const theme = choice === 'system' ? (systemDark ? 'dark' : 'light') : choice;
  document.documentElement.setAttribute('data-theme', theme);

  // Sidebar button: offer the OTHER mode
  const icon = document.getElementById('theme-icon');
  const label = document.getElementById('theme-label');
  if (icon) icon.textContent = theme === 'dark' ? '☀️' : '🌙';
  if (label) label.textContent = theme === 'dark' ? 'Light mode' : 'Dark mode';

  // Tell the page (e.g. the charts) that colours changed
  window.dispatchEvent(new CustomEvent('themechange'));
}

export function setThemeChoice(choice) {
  try {
    if (choice === 'system') localStorage.removeItem(KEY);
    else localStorage.setItem(KEY, choice);
  } catch { /* private mode – just don't remember it */ }
  applyTheme(choice);
}

/** The top-right button simply flips between light and dark */
export function toggleTheme() {
  const now = document.documentElement.getAttribute('data-theme');
  setThemeChoice(now === 'dark' ? 'light' : 'dark');
}

// If you chose 'system', follow the device when it switches
window.matchMedia('(prefers-color-scheme: dark)').addEventListener('change', () => {
  if (getThemeChoice() === 'system') applyTheme('system');
});
