// =====================================================================
//  workout/dashboard.js – the WORKOUT home screen (#workout)
//  ---------------------------------------------------------------------
//  • Today's workout with its round chart and a Start button
//  • This week, Monday to Sunday
//  • Numbers: workouts this week, completion %, strength sessions,
//    cardio minutes, distance, streak
//  • The 8-week guide (information only)
//  • Charts: weekly cardio minutes, weekly completion, one exercise over time
//  • Recent sessions
// =====================================================================

import { getPlan, seedPlanIfEmpty, getAllSessions, getAllEntries, getAllExercises } from './wdb.js';
import {
  DAY_SHORT, FOCUS_ICON, statusBadge, statusInfo, targetText, pieSVG, planWeek, guidanceHTML,
  weekDates, entrySummary, entryTotal, countedSets,
} from './common.js';
import { drawChart } from './charts.js';
import { esc, todayISO, toISO, fromISO, addDays, startOfWeek, shortDate, niceDate } from '../utils.js';

const DONE_STATUSES = ['completed', 'partial'];

export async function renderWorkout(box) {
  box.innerHTML = '<p class="muted" style="padding:2rem 0">Loading workouts…</p>';
  await seedPlanIfEmpty();
  const [plan, sessions, entries, allExercises] = await Promise.all([
    getPlan(), getAllSessions(), getAllEntries(), getAllExercises(),
  ]);

  const today = todayISO();
  const todayWd = fromISO(today).getDay();
  const exById = new Map(allExercises.map(e => [e.id, e]));
  const sessionByDay = new Map(sessions.map(s => [s.day, s]));
  const entriesBySession = new Map();
  for (const e of entries) {
    if (!entriesBySession.has(e.session_id)) entriesBySession.set(e.session_id, []);
    entriesBySession.get(e.session_id).push(e);
  }
  const isOptional = (entry) => !!exById.get(entry.exercise_id)?.optional;

  /** Planned (required) exercises for a weekday, from the current plan */
  const plannedFor = (wd) => {
    const list = plan.exercises.filter(e => e.weekday === wd);
    const req = list.filter(e => !e.optional);
    return req.length ? req : list;
  };

  /** Pie slices for a date: planned exercises, ticked if done in that day's session */
  const pieFor = (iso) => {
    const wd = fromISO(iso).getDay();
    const s = sessionByDay.get(iso);
    const done = new Set((s ? entriesBySession.get(s.id) || [] : []).filter(e => e.completed).map(e => e.exercise_id));
    return plannedFor(wd).map(ex => ({ done: done.has(ex.id), label: ex.name }));
  };

  // ---------- Today ----------
  const todayPlan = plan.days.get(todayWd);
  const todaySession = sessionByDay.get(today);
  const todayPie = pieFor(today);
  const todayFull = ['rest', 'active_recovery'].includes(todaySession?.status);
  const todayDone = todayPie.filter(p => p.done).length;
  const startLabel = !todaySession ? 'Start workout'
    : ['completed', 'rest', 'active_recovery', 'skipped'].includes(todaySession.status) ? 'Open workout' : 'Continue workout';

  // ---------- This week ----------
  const week = weekDates(today);
  const workoutDays = [...plan.days.values()].filter(d => d.focus !== 'recovery').length;
  const weekSessions = week.map(d => sessionByDay.get(d)).filter(Boolean);
  const workoutsThisWeek = weekSessions.filter(s => DONE_STATUSES.includes(s.status) && s.focus !== 'recovery').length;

  let plannedEx = 0, doneEx = 0;
  for (const d of week) {
    const slices = pieFor(d);
    plannedEx += slices.length;
    doneEx += slices.filter(p => p.done).length;
  }
  const weekPct = plannedEx ? Math.round((doneEx / plannedEx) * 100) : 0;

  // ---------- All-time numbers ----------
  const strengthSessions = sessions.filter(s => s.focus === 'strength' && DONE_STATUSES.includes(s.status)).length;
  const weekSessionIds = new Set(weekSessions.map(s => s.id));
  const cardioEntries = entries.filter(e => e.kind === 'cardio' && (e.minutes || e.distance_km));
  const cardioWeek = cardioEntries.filter(e => weekSessionIds.has(e.session_id)).reduce((s, e) => s + Number(e.minutes || 0), 0);
  const cardioTotal = cardioEntries.reduce((s, e) => s + Number(e.minutes || 0), 0);
  const distanceTotal = cardioEntries.reduce((s, e) => s + Number(e.distance_km || 0), 0);
  const streak = workoutStreak(sessionByDay, plan, today);
  const firstDay = sessions[0]?.day || null;

  // ---------- Page ----------
  box.innerHTML = `
    <div class="page-head">
      <h1><span aria-hidden="true">🏋️</span> Workout</h1>
      <p class="subtitle">Your weekly plan, what you actually did, and how it grows.</p>
    </div>

    <div class="card session-top today-workout">
      <a href="#workout-session" aria-label="Open today's workout">${pieSVG(todayPie, {
        size: 132, full: todayFull,
        center: todayFull ? (todaySession.status === 'rest' ? '🌙' : '🚶') : null,
      })}</a>
      <div class="session-top-text">
        <p class="muted small" style="margin:0">Today · ${esc(niceDate(today))}</p>
        <h2 style="margin:.1rem 0 .3rem">${FOCUS_ICON[todayPlan?.focus] || '🏋️'} ${esc(todayPlan?.name || 'No plan')}</h2>
        ${todaySession ? `<p style="margin:0 0 .4rem">${statusBadge(todaySession.status)}</p>` : ''}
        <p class="small muted" style="margin:0 0 .7rem">
          ${todayPie.length ? `${todayDone} of ${todayPie.length} done · ` : ''}
          ${plan.exercises.filter(e => e.weekday === todayWd).map(e => esc(e.name)).join(', ') || 'Nothing planned'}
        </p>
        <a class="btn btn-primary" href="#workout-session">${startLabel}</a>
      </div>
    </div>

    <h3 class="group-title">This week</h3>
    <div class="week-strip">
      ${week.map(d => {
        const wd = fromISO(d).getDay();
        const s = sessionByDay.get(d);
        const full = ['rest', 'active_recovery'].includes(s?.status);
        const p = plan.days.get(wd);
        return `
          <a class="week-day ${d === today ? 'is-today' : ''} ${d > today ? 'is-future' : ''}" href="#workout-session?d=${d}"
             title="${esc(p?.name || '')}${s ? ' · ' + statusInfo(s.status).label : ''}">
            <span class="wd">${DAY_SHORT[wd]}</span>
            ${pieSVG(pieFor(d), { size: 44, full, center: '' })}
            <span class="wn">${esc(shortName(p?.name))}</span>
          </a>`;
      }).join('')}
    </div>

    <div class="stats section">
      <div class="card stat"><div class="num">${workoutsThisWeek}/${workoutDays}</div><div class="lbl">workouts this week</div></div>
      <div class="card stat"><div class="num">${weekPct}%</div><div class="lbl">of this week's exercises</div></div>
      <div class="card stat"><div class="num">${strengthSessions}</div><div class="lbl">strength sessions</div></div>
      <div class="card stat"><div class="num">${Math.round(cardioWeek)}</div><div class="lbl">cardio min this week</div></div>
      <div class="card stat"><div class="num">${Math.round(cardioTotal)}</div><div class="lbl">cardio min in total</div></div>
      <div class="card stat"><div class="num">${distanceTotal ? distanceTotal.toFixed(1) : '0'}</div><div class="lbl">km cycled / walked</div></div>
      <div class="card stat"><div class="num">${streak}</div><div class="lbl">day streak 🌱</div></div>
      <div class="card stat"><div class="num">${sessions.filter(s => DONE_STATUSES.includes(s.status)).length}</div><div class="lbl">workouts in total</div></div>
    </div>
    <p class="small muted" style="margin-top:.5rem">The streak counts workout days in a row. Planned rest days never break it.</p>

    <details class="card section guide">
      <summary><strong>8-week guide</strong> <span class="muted small">· week ${planWeek(firstDay)}</span></summary>
      <div style="margin-top:.6rem">${guidanceHTML(planWeek(firstDay), { table: true })}</div>
    </details>

    <div class="card">
      <h3>Cardio minutes per week</h3>
      <div class="chart-box"><canvas id="c-cardio" aria-label="Cardio minutes per week"></canvas></div>
    </div>

    <div class="card">
      <h3>Workout completion per week</h3>
      <div class="chart-box"><canvas id="c-complete" aria-label="Completion percentage per week"></canvas></div>
    </div>

    <div class="card">
      <div class="row">
        <h3 style="margin:0">Exercise progress</h3>
        <span class="spacer"></span>
        <select id="ex-pick" aria-label="Choose an exercise" style="width:auto"></select>
      </div>
      <div class="chart-box" style="margin-top:.6rem"><canvas id="c-ex" aria-label="Exercise progress"></canvas></div>
      <p class="small" style="margin:.5rem 0 0"><a id="ex-link" href="#">Full history of this exercise ›</a></p>
    </div>

    <div class="section">
      <div class="row"><h3 style="margin:0">Recent workouts</h3><span class="spacer"></span><a href="#workout-history" class="small">All history ›</a></div>
      <ul class="todo-list" style="margin-top:.5rem">
        ${sessions.slice(-6).reverse().map(s => sessionRowHTML(s, entriesBySession.get(s.id) || [], isOptional)).join('')
          || '<li class="card empty">No workouts yet. Your first one is waiting above 🌱</li>'}
      </ul>
    </div>

    <div class="row section">
      <a class="btn btn-soft" href="#workout-plan">✏️ Edit plan</a>
      <a class="btn btn-soft" href="#workout-history">📜 History</a>
    </div>
  `;

  // ---------- Charts (last 8 weeks) ----------
  const weeks = Array.from({ length: 8 }, (_, i) => toISO(addDays(startOfWeek(new Date()), -7 * (7 - i))));
  const weekOf = (iso) => toISO(startOfWeek(fromISO(iso)));
  const sessionWeek = new Map(sessions.map(s => [s.id, weekOf(s.day)]));

  const cardioPerWeek = weeks.map(w => Math.round(cardioEntries
    .filter(e => sessionWeek.get(e.session_id) === w)
    .reduce((s, e) => s + Number(e.minutes || 0), 0)));

  const completionPerWeek = weeks.map(w => {
    let planned = 0, done = 0;
    for (let i = 0; i < 7; i++) {
      const d = toISO(addDays(fromISO(w), i));
      if (d > today) break;
      const slices = pieFor(d);
      planned += slices.length; done += slices.filter(p => p.done).length;
    }
    return planned ? Math.round((done / planned) * 100) : null;
  });

  const labels = weeks.map(w => shortDate(w));
  const draw = () => {
    if (!box.isConnected) return;
    drawChart(box.querySelector('#c-cardio'), { labels, datasets: [{ label: 'Minutes', data: cardioPerWeek, color: 'blue' }], yTitle: 'min' });
    drawChart(box.querySelector('#c-complete'), { type: 'line', labels, datasets: [{ label: '% done', data: completionPerWeek, color: 'accent' }], yTitle: '%', max: 100 });
    drawExercise();
  };

  // ---------- One exercise over time ----------
  const strengthNames = [...new Set([
    ...plan.exercises.filter(e => e.kind !== 'cardio').map(e => e.name),
    ...entries.filter(e => e.kind !== 'cardio').map(e => e.name),
  ])];
  const pick = box.querySelector('#ex-pick');
  pick.innerHTML = strengthNames.map(n => `<option>${esc(n)}</option>`).join('');
  const sessionById = new Map(sessions.map(s => [s.id, s]));

  function drawExercise() {
    const name = pick.value;
    box.querySelector('#ex-link').href = `#workout-exercise?name=${encodeURIComponent(name)}`;
    const rows = entries
      .filter(e => e.name.toLowerCase() === (name || '').toLowerCase() && countedSets(e).length)
      .map(e => ({ day: sessionById.get(e.session_id)?.day, total: entryTotal(e), sets: countedSets(e).length, kind: e.kind }))
      .filter(r => r.day)
      .sort((a, b) => (a.day < b.day ? -1 : 1))
      .slice(-16);
    const unit = rows[0]?.kind === 'time' ? 'seconds' : 'reps';
    drawChart(box.querySelector('#c-ex'), {
      labels: rows.map(r => shortDate(r.day)),
      datasets: [
        { label: `Total ${unit}`, data: rows.map(r => r.total), color: 'accent', type: 'line' },
        { label: 'Sets', data: rows.map(r => r.sets), color: 'blue', type: 'bar' },
      ],
    });
  }
  pick.onchange = drawExercise;

  draw();
  const onTheme = () => { if (box.isConnected) draw(); else window.removeEventListener('themechange', onTheme); };
  window.addEventListener('themechange', onTheme);
}

// ---------- Helpers ----------

/** "Full-body Strength A" -> "Strength A", keeps the week strip short */
function shortName(name = '') {
  return name.replace('Full-body ', '').replace(' and Stamina', '').replace(' and Core', ' & Core');
}

/**
 * Days in a row with a workout (completed / partly done) or a recovery choice.
 * Recovery days without a session are skipped over (they never break it).
 * If today has nothing yet, we start counting from yesterday.
 */
function workoutStreak(sessionByDay, plan, today) {
  const counts = (s) => s && ['completed', 'partial', 'rest', 'active_recovery'].includes(s.status);
  let d = fromISO(today);
  if (!counts(sessionByDay.get(today))) d = addDays(d, -1);
  let streak = 0;
  for (let n = 0; n < 400; n++) {
    const iso = toISO(d);
    const s = sessionByDay.get(iso);
    if (counts(s)) streak++;
    else if (plan.days.get(d.getDay())?.focus !== 'recovery') break;
    d = addDays(d, -1);
  }
  return streak;
}

/** One row in "Recent workouts" / History */
export function sessionRowHTML(s, entries, isOptional = () => false) {
  const req = entries.filter(e => !isOptional(e));
  const list = req.length ? req : entries;
  const done = list.filter(e => e.completed).length;
  const minutes = entries.filter(e => e.kind === 'cardio').reduce((t, e) => t + Number(e.minutes || 0), 0);
  const bits = [];
  if (list.length) bits.push(`<span>${done}/${list.length} exercises</span>`);
  if (minutes) bits.push(`<span>${Math.round(minutes)} min</span>`);
  if (s.notes) bits.push('<span>📝</span>');
  return `
    <li class="todo">
      <span class="dot" aria-hidden="true">${FOCUS_ICON[s.focus] || '🏋️'}</span>
      <a class="todo-body" href="#workout-session?d=${s.day}" style="text-decoration:none">
        <span class="todo-title">${esc(s.workout_name || 'Workout')} <span class="muted small">· ${esc(niceDate(s.day))}</span></span>
        <span class="todo-sub">${statusBadge(s.status)}${bits.join('')}</span>
      </a>
      <span class="chev" aria-hidden="true">›</span>
    </li>`;
}

// re-export so the history screen can show the same summaries
export { entrySummary, targetText };
