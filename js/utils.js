// =====================================================================
//  utils.js – small helper functions used all over the app
//  (dates, text safety, friendly wording, little pop-up messages)
// =====================================================================

// The five categories and a small emoji for each
export const CATEGORIES = ['Career', 'Money', 'Health', 'Fun', 'Learning'];
export const CATEGORY_EMOJI = {
  Career: '💼',
  Money: '🪙',
  Health: '🌿',
  Fun: '🎈',
  Learning: '📚',
};

// Weekdays shown Monday-first. "n" is the JavaScript day number (0 = Sunday).
export const WEEKDAYS = [
  { n: 1, short: 'Mon' }, { n: 2, short: 'Tue' }, { n: 3, short: 'Wed' },
  { n: 4, short: 'Thu' }, { n: 5, short: 'Fri' }, { n: 6, short: 'Sat' },
  { n: 0, short: 'Sun' },
];

// ---------- DATES -----------------------------------------------------
// We store days as text like "2026-12-03" (called ISO format).
// We build it from LOCAL time so "today" means today where you are.

/** Date object -> "YYYY-MM-DD" */
export function toISO(date) {
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, '0');
  const d = String(date.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

/** "YYYY-MM-DD" -> Date object (at local midnight) */
export function fromISO(iso) {
  const [y, m, d] = iso.split('-').map(Number);
  return new Date(y, m - 1, d);
}

/** Today's date as "YYYY-MM-DD" */
export function todayISO() {
  return toISO(new Date());
}

/** Add (or subtract) a number of days to a Date and return a NEW Date */
export function addDays(date, n) {
  const copy = new Date(date);
  copy.setDate(copy.getDate() + n);
  return copy;
}

/** The Monday of the week that contains "date" */
export function startOfWeek(date) {
  const day = date.getDay();            // 0 = Sun ... 6 = Sat
  const diff = day === 0 ? -6 : 1 - day; // how far back to Monday
  return addDays(new Date(date.getFullYear(), date.getMonth(), date.getDate()), diff);
}

export function startOfMonth(date) {
  return new Date(date.getFullYear(), date.getMonth(), 1);
}

export function endOfMonth(date) {
  return new Date(date.getFullYear(), date.getMonth() + 1, 0);
}

/** List every "YYYY-MM-DD" from start to end (both included) */
export function daysBetween(startDate, endDate) {
  const list = [];
  for (let d = new Date(startDate); d <= endDate; d = addDays(d, 1)) {
    list.push(toISO(d));
  }
  return list;
}

/** "Thursday, 3 December" */
export function niceDate(iso) {
  return fromISO(iso).toLocaleDateString(undefined, {
    weekday: 'long', day: 'numeric', month: 'long',
  });
}

/** "3 Dec" */
export function shortDate(iso) {
  return fromISO(iso).toLocaleDateString(undefined, { day: 'numeric', month: 'short' });
}

// ---------- TASK SCHEDULING ------------------------------------------

/**
 * Should this task appear on this day?
 * - Not before the task was created (so old days don't fill up with new tasks)
 * - 'daily' tasks: every day
 * - 'weekdays' tasks: only on the chosen days
 */
export function isScheduled(task, iso) {
  const createdDay = toISO(new Date(task.created_at));
  if (iso < createdDay) return false;
  if (task.frequency === 'daily') return true;
  return (task.weekdays || []).includes(fromISO(iso).getDay());
}

/** Human text for a task's frequency, e.g. "Daily" or "Mon, Wed, Fri" */
export function frequencyLabel(task) {
  if (task.frequency === 'daily') return 'Daily';
  const days = WEEKDAYS.filter(w => (task.weekdays || []).includes(w.n)).map(w => w.short);
  return days.length ? days.join(', ') : 'No days chosen';
}

// ---------- TEXT ------------------------------------------------------

/**
 * Makes text safe to put inside HTML. Always use this for anything you
 * typed yourself (task names, notes), so a "<" can't break the page.
 */
export function esc(value) {
  return String(value ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

/** 95 -> "1h 35m",  20 -> "20m" */
export function formatMinutes(total) {
  total = Number(total) || 0;
  const h = Math.floor(total / 60);
  const m = total % 60;
  if (h && m) return `${h}h ${m}m`;
  if (h) return `${h}h`;
  return `${m}m`;
}

/** Kind words for the Today screen. Never negative. */
export function gentleMessage(done, total) {
  if (total === 0) return 'A quiet day. Add a task whenever you like 🌱';
  if (done === 0) return 'One small step is enough to begin 🌱';
  if (done === total) return 'Nice work today. Everything is ticked 🌿';
  if (done / total >= 0.5) return 'Lovely progress, keep it gentle ☁️';
  return 'Good start, every tick counts 🌤️';
}

// ---------- LITTLE POP-UP MESSAGE ("toast") ---------------------------
let toastTimer;
export function toast(message) {
  const el = document.getElementById('toast');
  el.textContent = message;
  el.classList.add('show');
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => el.classList.remove('show'), 2200);
}

/** Wait until the user stops typing for "ms" milliseconds, then run fn */
export function debounce(fn, ms = 600) {
  let t;
  return (...args) => {
    clearTimeout(t);
    t = setTimeout(() => fn(...args), ms);
  };
}
