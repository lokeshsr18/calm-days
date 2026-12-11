// =====================================================================
//  workout/common.js – small shared helpers for the Workout screens
//  (labels, the round "pie" progress chart, totals, the 8-week guide)
// =====================================================================

import { esc, addDays, toISO, fromISO, startOfWeek, todayISO } from '../utils.js';
import { PROGRESSION } from './plan-seed.js';

export const DAY_NAMES = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];
export const DAY_SHORT = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
export const WEEK_ORDER = [1, 2, 3, 4, 5, 6, 0]; // Monday first

export const ACTIVITIES = ['Cycling', 'Brisk walking', 'Walking', 'Running', 'Stretching', 'Other'];
export const INTENSITIES = ['', 'Easy', 'Moderate', 'Hard'];

// Upper limits for numbers you type (input checking)
export const LIMITS = { reps: 999, time: 3600, minutes: 600, distance: 500, sets: 10 };

export const FOCUS_ICON = { strength: '💪', cardio: '🚴', recovery: '🧘' };

/** Label + style for each session status. Never harsh. */
export function statusInfo(status) {
  switch (status) {
    case 'completed': return { label: 'Completed', icon: '✅', cls: 'ok' };
    case 'partial': return { label: 'Partly done', icon: '🌗', cls: 'part' };
    case 'in_progress': return { label: 'In progress', icon: '⏳', cls: 'part' };
    case 'skipped': return { label: 'Skipped', icon: '☁️', cls: 'neutral' };
    case 'rest': return { label: 'Rest day', icon: '🌙', cls: 'ok' };
    case 'active_recovery': return { label: 'Active recovery', icon: '🚶', cls: 'ok' };
    default: return { label: 'Not started', icon: '○', cls: 'neutral' };
  }
}

export function statusBadge(status) {
  const s = statusInfo(status);
  return `<span class="badge ${s.cls}">${s.icon} ${s.label}</span>`;
}

/** What one rep/second value means, e.g. "reps per side" */
export function unitLabel(kind, perSide, { short = false } = {}) {
  const base = kind === 'time' ? (short ? 'sec' : 'seconds') : kind === 'cardio' ? 'min' : 'reps';
  return perSide ? `${base} per side` : base;
}

/** "2 × 12 reps per side", "2 × 20 sec", "25–30 min" */
export function targetText(ex) {
  if (ex.kind === 'cardio') {
    if (!ex.sug_value) return 'As you like';
    return `${ex.sug_value}${ex.sug_value_max ? '–' + ex.sug_value_max : ''} min`;
  }
  const sets = ex.sug_sets ? `${ex.sug_sets} × ` : '';
  const val = ex.sug_value ? `${ex.sug_value} ` : '';
  return `${sets}${val}${unitLabel(ex.kind, ex.per_side, { short: true })}`;
}

/** Keep a typed number inside sensible limits. Empty -> null. */
export function cleanNumber(raw, max, { decimals = 0 } = {}) {
  if (raw === '' || raw === null || raw === undefined) return null;
  let n = Number(raw);
  if (!Number.isFinite(n)) return null;
  n = Math.max(0, Math.min(max, n));
  const f = 10 ** decimals;
  return Math.round(n * f) / f;
}

/** Sets that count: ticked with a value; if none ticked but the exercise is done, sets with a value */
export function countedSets(entry) {
  const sets = Array.isArray(entry.sets) ? entry.sets : [];
  const ticked = sets.filter(s => s.done && s.value > 0);
  if (ticked.length) return ticked;
  return entry.completed ? sets.filter(s => s.value > 0) : [];
}

/** Total reps (or seconds) done in an entry */
export function entryTotal(entry) {
  return countedSets(entry).reduce((sum, s) => sum + Number(s.value || 0), 0);
}

/** "12 · 12 · 10 reps" or "30 min · 8.5 km" */
export function entrySummary(entry) {
  if (entry.kind === 'cardio') {
    const bits = [];
    if (entry.minutes) bits.push(`${Number(entry.minutes)} min`);
    if (entry.distance_km) bits.push(`${Number(entry.distance_km)} km`);
    if (entry.activity) bits.push(entry.activity);
    return bits.join(' · ') || (entry.completed ? 'Done' : '–');
  }
  const sets = countedSets(entry);
  if (!sets.length) return entry.completed ? 'Done' : '–';
  return `${sets.map(s => s.value).join(' · ')} ${unitLabel(entry.kind, entry.per_side, { short: true })}`;
}

// ---------- 8-week guidance ------------------------------------------------

/** Which plan week you're in, counted from your first workout session */
export function planWeek(firstSessionISO) {
  if (!firstSessionISO) return 1;
  const start = startOfWeek(fromISO(firstSessionISO));
  const now = startOfWeek(new Date());
  return Math.floor((now - start) / (7 * 24 * 3600 * 1000)) + 1;
}

export function guidanceFor(week) {
  return PROGRESSION.find(p => week >= p.from && week <= p.to) || PROGRESSION[PROGRESSION.length - 1];
}

export function guidanceHTML(week, { table = false } = {}) {
  const g = guidanceFor(week);
  const line = `<p style="margin:0"><strong>Week ${week}${week > 8 ? ' (beyond the 8-week guide)' : ' of 8'}</strong> · Guide: strength ${esc(g.strength)}, cardio ${esc(g.cardio)}.
    <span class="muted small">Only a guide. You always choose what you actually do.</span></p>`;
  if (!table) return line;
  return line + `
    <table class="mini-table" style="margin-top:.6rem">
      <thead><tr><th>Period</th><th>Strength</th><th>Cardio</th></tr></thead>
      <tbody>${PROGRESSION.map(p => `
        <tr class="${p === g ? 'current' : ''}"><td>${p.weeks}</td><td>${p.strength}</td><td>${p.cardio}</td></tr>`).join('')}
      </tbody>
    </table>`;
}

// ---------- Dates ----------------------------------------------------------

/** The 7 dates ("YYYY-MM-DD") of the week containing "iso", Monday first */
export function weekDates(iso = todayISO()) {
  const mon = startOfWeek(fromISO(iso));
  return Array.from({ length: 7 }, (_, i) => toISO(addDays(mon, i)));
}

// ---------- The round "pie" progress chart ------------------------------------
/**
 * One slice per exercise. A slice turns sage green when that exercise is done.
 * When everything is done, the circle is complete.
 *   items:  [{ done: true/false, label: 'Squats' }, ...]
 *   full:   true = draw the whole circle as done (e.g. a rest day)
 */
export function pieSVG(items, { size = 140, center = null, sub = null, full = false } = {}) {
  const r = 40, stroke = 16, C = 2 * Math.PI * r;
  const n = items.length;
  const doneCount = items.filter(i => i.done).length;
  const gap = n > 1 ? Math.min(3, C / n / 4) : 0;
  const seg = n ? C / n : C;

  let slices = '';
  if (full || n === 0) {
    slices = `<circle cx="50" cy="50" r="${r}" class="${full ? 'pie-done' : 'pie-todo'}" stroke-width="${stroke}" />`;
  } else {
    items.forEach((item, i) => {
      const len = Math.max(seg - gap, 0.5);
      slices += `<circle cx="50" cy="50" r="${r}" stroke-width="${stroke}"
        class="${item.done ? 'pie-done' : 'pie-todo'}"
        stroke-dasharray="${len} ${C - len}" stroke-dashoffset="${-(i * seg)}"
        transform="rotate(-90 50 50)"><title>${esc(item.label || '')}${item.done ? ' ✓' : ''}</title></circle>`;
    });
  }
  const mainText = center ?? (n ? `${doneCount}/${n}` : '–');
  const label = full ? 'Day complete' : `${doneCount} of ${n} done`;
  return `
    <svg class="pie" viewBox="0 0 100 100" width="${size}" height="${size}" role="img" aria-label="${label}">
      ${slices}
      <text x="50" y="${sub ? 50 : 56}" text-anchor="middle" class="pie-main">${esc(mainText)}</text>
      ${sub ? `<text x="50" y="64" text-anchor="middle" class="pie-sub">${esc(sub)}</text>` : ''}
    </svg>`;
}
