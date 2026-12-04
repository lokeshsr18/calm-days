// =====================================================================
//  panel.js – the detail panel and the phone menu
//  ---------------------------------------------------------------------
//  • openPanel(title, bodyElement): shows the panel on the right
//    (laptop) or sliding up from the bottom (phone)
//  • closePanel(): hides it
//  • openMenu() / closeMenu(): the sidebar on phones
// =====================================================================

const panel = document.getElementById('panel');
const panelTitle = document.getElementById('panel-title');
const panelBody = document.getElementById('panel-body');
const scrim = document.getElementById('scrim');
const sidebar = document.getElementById('sidebar');
const menuBtn = document.getElementById('menu-btn');

let onCloseCallback = null;

/** Show the panel. "body" is an HTML element you built. */
export function openPanel(title, body, { onClose } = {}) {
  // If another panel was open, let it finish first (e.g. save notes)
  if (onCloseCallback) onCloseCallback();
  onCloseCallback = onClose || null;

  panelTitle.textContent = title;
  panelBody.replaceChildren(body);
  panel.hidden = false;
  document.body.classList.add('panel-open');
  updateScrim();
  // Move keyboard focus into the panel (helps screen readers)
  requestAnimationFrame(() => panel.classList.add('show'));
}

export function closePanel() {
  if (panel.hidden) return;
  if (onCloseCallback) onCloseCallback();
  onCloseCallback = null;
  panel.classList.remove('show');
  panel.hidden = true;
  panelBody.replaceChildren();
  document.body.classList.remove('panel-open');
  updateScrim();
}

export function setPanelTitle(title) {
  panelTitle.textContent = title;
}

// ---------- Phone menu (sidebar) ----------
export function openMenu() {
  sidebar.classList.add('open');
  menuBtn.setAttribute('aria-expanded', 'true');
  updateScrim();
}

export function closeMenu() {
  sidebar.classList.remove('open');
  menuBtn.setAttribute('aria-expanded', 'false');
  updateScrim();
}

/** The dark layer is shown on phones when the menu or panel is open */
function updateScrim() {
  const phone = window.matchMedia('(max-width: 899px)').matches;
  const menuOpen = sidebar.classList.contains('open');
  const panelOpen = !panel.hidden;
  scrim.hidden = !(menuOpen || (panelOpen && phone));
}

// ---------- Buttons and keys ----------
document.getElementById('panel-close').addEventListener('click', closePanel);
menuBtn.addEventListener('click', openMenu);
scrim.addEventListener('click', () => { closeMenu(); closePanel(); });
document.addEventListener('keydown', (e) => {
  if (e.key === 'Escape') { closeMenu(); closePanel(); }
});
// Tapping a list in the menu closes the menu
sidebar.addEventListener('click', (e) => {
  if (e.target.closest('a')) closeMenu();
});
window.addEventListener('resize', updateScrim);
