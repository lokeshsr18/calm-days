// =====================================================================
//  workout/exercise.js – ONE EXERCISE OVER TIME (#workout-exercise?name=…)
//  ---------------------------------------------------------------------
//  Every session where you did this exercise (matched by name, so
//  "Bodyweight Squats" on Monday and Friday show together), with:
//    • the sets you did and their reps / seconds / minutes
//    • the change compared with the session before (gentle, no red)
//    • a chart of your total and your best set over time
// =====================================================================

import { getAllSessions, getAllEntries } from './wdb.js';
import { countedSets, entryTotal, entrySummary, unitLabel } from './common.js';
import { drawChart } from './charts.js';
import { esc, shortDate } from '../utils.js';

export async function renderWorkoutExercise(box, params) {
  const name = params.get('name') || '';
  box.innerHTML = '<p class="muted" style="padding:2rem 0">Loading…</p>';

  const [sessions, entries] = await Promise.all([getAllSessions(), getAllEntries()]);
  const sessionById = new Map(sessions.map(s => [s.id, s]));

  const rows = entries
    .filter(e => e.name.toLowerCase() === name.toLowerCase())
    .map(e => ({ entry: e, session: sessionById.get(e.session_id) }))
    .filter(r => r.session)
    .sort((a, b) => (a.session.day < b.session.day ? -1 : 1));

  const kind = rows[0]?.entry.kind || 'reps';
  const isCardio = kind === 'cardio';
  const unit = isCardio ? 'min' : unitLabel(kind, rows[0]?.entry.per_side, { short: true });

  // The number we compare between sessions
  const measure = (e) => isCardio ? Number(e.minutes || 0) : entryTotal(e);
  const best = (e) => isCardio ? Number(e.distance_km || 0) : Math.max(0, ...countedSets(e).map(s => Number(s.value || 0)));

  const doneRows = rows.filter(r => measure(r.entry) > 0 || r.entry.completed);
  const totals = doneRows.map(r => measure(r.entry));
  const personalBest = totals.length ? Math.max(...totals) : 0;

  box.innerHTML = `
    <div class="page-head">
      <a class="back-link" href="#workout-history">‹ History</a>
      <h1><span aria-hidden="true">📈</span> ${esc(name || 'Exercise')}</h1>
      <p class="subtitle">${doneRows.length} session${doneRows.length === 1 ? '' : 's'} recorded${personalBest ? ` · best ${isCardio ? 'session' : 'total'}: ${personalBest} ${esc(unit)}` : ''}</p>
    </div>

    ${doneRows.length ? `
      <div class="card">
        <h3>${isCardio ? 'Minutes and distance' : `Total ${esc(unit)} and best set`}</h3>
        <div class="chart-box"><canvas id="c-one"></canvas></div>
      </div>` : ''}

    <div class="card section">
      <h3>Session by session</h3>
      ${rows.length ? `
        <div class="table-wrap">
          <table class="mini-table">
            <thead><tr>
              <th>Date</th>
              <th>${isCardio ? 'Minutes · km' : 'Sets'}</th>
              <th>${isCardio ? 'Details' : `Each set (${esc(unit)})`}</th>
              <th>Total</th><th>vs before</th>
            </tr></thead>
            <tbody>
              ${rows.slice().reverse().map((r, idx, arr) => {
                const e = r.entry;
                const prev = arr.slice(idx + 1).find(p => measure(p.entry) > 0);
                const now = measure(e);
                const diff = prev && now ? now - measure(prev.entry) : null;
                const change = diff === null ? '' : diff > 0 ? `▲ +${diff}` : diff < 0 ? `▼ ${diff}` : '=';
                return `
                  <tr>
                    <td><a href="#workout-session?d=${r.session.day}">${esc(shortDate(r.session.day))}</a></td>
                    <td>${isCardio ? `${e.minutes ?? '–'} · ${e.distance_km ?? '–'}` : countedSets(e).length}</td>
                    <td>${esc(isCardio ? [e.activity, e.intensity, e.notes].filter(Boolean).join(' · ') : entrySummary(e))}</td>
                    <td><strong>${now || (e.completed ? '✓' : '–')}</strong></td>
                    <td class="muted">${change}</td>
                  </tr>`;
              }).join('')}
            </tbody>
          </table>
        </div>` : '<p class="muted">No records yet. Do this exercise in a workout and it will show here 🌱</p>'}
    </div>
  `;

  if (doneRows.length) {
    const draw = () => {
      if (!box.isConnected) return;
      drawChart(box.querySelector('#c-one'), {
        labels: doneRows.map(r => shortDate(r.session.day)),
        datasets: isCardio
          ? [
            { label: 'Minutes', data: doneRows.map(r => Number(r.entry.minutes || 0)), color: 'accent', type: 'line' },
            { label: 'Km', data: doneRows.map(r => Number(r.entry.distance_km || 0) || null), color: 'blue', type: 'bar' },
          ]
          : [
            { label: `Total ${unit}`, data: doneRows.map(r => measure(r.entry)), color: 'accent', type: 'line' },
            { label: 'Best set', data: doneRows.map(r => best(r.entry)), color: 'blue', type: 'bar' },
          ],
      });
    };
    draw();
    const onTheme = () => { if (box.isConnected) draw(); else window.removeEventListener('themechange', onTheme); };
    window.addEventListener('themechange', onTheme);
  }

}
