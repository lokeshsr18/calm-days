// =====================================================================
//  workout/history.js – WORKOUT HISTORY (#workout-history)
//  All your sessions, newest first. Filter to see unfinished ones.
//  Tap a session to open it – you can still edit it there.
// =====================================================================

import { getAllSessions, getAllEntries, getAllExercises } from './wdb.js';
import { sessionRowHTML } from './dashboard.js';
import { esc } from '../utils.js';

const FILTERS = {
  all: { label: 'All', test: () => true },
  incomplete: { label: 'Not finished', test: s => ['partial', 'in_progress', 'skipped'].includes(s.status) },
  completed: { label: 'Completed', test: s => s.status === 'completed' },
  recovery: { label: 'Rest & recovery', test: s => ['rest', 'active_recovery'].includes(s.status) },
};

export async function renderWorkoutHistory(box, params) {
  const filter = FILTERS[params.get('f')] ? params.get('f') : 'all';
  box.innerHTML = '<p class="muted" style="padding:2rem 0">Loading history…</p>';

  const [sessions, entries, exercises] = await Promise.all([getAllSessions(), getAllEntries(), getAllExercises()]);
  const exById = new Map(exercises.map(e => [e.id, e]));
  const bySession = new Map();
  for (const e of entries) {
    if (!bySession.has(e.session_id)) bySession.set(e.session_id, []);
    bySession.get(e.session_id).push(e);
  }
  const shown = sessions.filter(FILTERS[filter].test).reverse();
  const names = [...new Set(entries.map(e => e.name))].sort();

  box.innerHTML = `
    <div class="page-head">
      <a class="back-link" href="#workout">‹ Workout</a>
      <h1><span aria-hidden="true">📜</span> Workout history</h1>
      <p class="subtitle">Open any session to review or edit it.</p>
    </div>

    <div class="chips" role="group" aria-label="Filter">
      ${Object.entries(FILTERS).map(([key, f]) =>
        `<a class="chip" href="#workout-history?f=${key}" aria-pressed="${key === filter}">${f.label}</a>`).join('')}
    </div>

    <ul class="todo-list section">
      ${shown.map(s => sessionRowHTML(s, bySession.get(s.id) || [], e => !!exById.get(e.exercise_id)?.optional)).join('')
        || '<li class="card empty">Nothing here yet 🌱</li>'}
    </ul>

    ${names.length ? `
      <h3 class="group-title">History of one exercise</h3>
      <div class="chips">
        ${names.map(n => `<a class="chip" href="#workout-exercise?name=${encodeURIComponent(n)}">${esc(n)}</a>`).join('')}
      </div>` : ''}
  `;
}
