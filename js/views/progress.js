// =====================================================================
//  views/progress.js – the PROGRESS screen
//  ---------------------------------------------------------------------
//  • Week or Month view, with arrows to look at earlier periods
//  • A bar chart of tasks finished per day (Chart.js)
//  • Gentle streaks: days in a row with at least one tick
//  • A calendar where quiet days are a soft neutral grey (never red)
//  • "Wins" – a short, kind summary of the period
// =====================================================================

import { getAllRecords } from '../db.js';
import { state, taskById } from '../state.js';
import {
  esc, toISO, fromISO, addDays, todayISO, startOfWeek, startOfMonth, endOfMonth,
  daysBetween, isScheduled, formatMinutes, shortDate, CATEGORY_EMOJI,
} from '../utils.js';

let chart = null; // the current chart, so we can remove it before drawing a new one

export async function renderProgress(box, params) {
  const mode = params.get('m') === 'month' ? 'month' : 'week';
  const offset = Math.min(0, parseInt(params.get('o') || '0', 10) || 0); // 0 = now, -1 = previous ...

  // ---- 1. Work out the period (start and end dates) ----
  const now = new Date();
  let start, end, title;
  if (mode === 'week') {
    start = addDays(startOfWeek(now), offset * 7);
    end = addDays(start, 6);
    title = offset === 0 ? 'This week' : `${shortDate(toISO(start))} – ${shortDate(toISO(end))}`;
  } else {
    start = startOfMonth(new Date(now.getFullYear(), now.getMonth() + offset, 1));
    end = endOfMonth(start);
    title = start.toLocaleDateString(undefined, { month: 'long', year: 'numeric' });
  }
  const days = daysBetween(start, end);
  const today = todayISO();

  box.innerHTML = `
    <div class="page-head"><h1>Your progress</h1>
      <p class="muted">Small steps, noticed kindly.</p></div>
    <div class="row">
      <div class="chips" role="group" aria-label="Period">
        <a class="chip" href="#progress?m=week" aria-pressed="${mode === 'week'}">Week</a>
        <a class="chip" href="#progress?m=month" aria-pressed="${mode === 'month'}">Month</a>
      </div>
      <span class="spacer"></span>
      <a class="icon-btn" style="display:grid;place-items:center;text-decoration:none" href="#progress?m=${mode}&o=${offset - 1}" aria-label="Earlier">‹</a>
      <a class="icon-btn" style="display:grid;place-items:center;text-decoration:none;${offset === 0 ? 'visibility:hidden' : ''}" href="#progress?m=${mode}&o=${offset + 1}" aria-label="Later">›</a>
    </div>
    <h2 class="section">${esc(title)}</h2>
    <p class="muted" id="loading">Loading…</p>`;

  // ---- 2. Load your records ----
  const all = await getAllRecords();
  const inPeriod = all.filter(r => r.day >= days[0] && r.day <= days[days.length - 1]);

  // Count finished tasks per day
  const doneByDay = {};
  for (const r of all) if (r.done) doneByDay[r.day] = (doneByDay[r.day] || 0) + 1;

  // ---- 3. Numbers for the stat cards ----
  const doneInPeriod = inPeriod.filter(r => r.done).length;
  const minutesInPeriod = inPeriod.reduce((sum, r) => sum + (r.minutes || 0), 0);
  const { current, best } = streaks(doneByDay, today);

  // ---- 4. Draw everything ----
  box.querySelector('#loading').remove();
  box.insertAdjacentHTML('beforeend', `
    <div class="stats">
      <div class="card stat"><div class="num">${doneInPeriod}</div><div class="lbl">tasks done</div></div>
      <div class="card stat"><div class="num">${formatMinutes(minutesInPeriod)}</div><div class="lbl">time spent</div></div>
      <div class="card stat"><div class="num">${current}</div><div class="lbl">day streak 🌱</div></div>
      <div class="card stat"><div class="num">${best}</div><div class="lbl">best streak</div></div>
    </div>
    <p class="small muted" style="margin-top:.5rem">A streak counts days with at least one tick. It's a nice bonus, not a rule.</p>

    <div class="card section">
      <h3>Tasks finished per day</h3>
      <div class="chart-box"><canvas id="chart" aria-label="Bar chart of tasks finished per day"></canvas></div>
    </div>

    <div class="card">
      <h3>Calendar</h3>
      ${calendarHTML(days, doneByDay, today, mode)}
    </div>

    <div class="card">
      <h3>${mode === 'week' ? 'Wins this week' : 'Wins this month'} ✨</h3>
      ${winsHTML(inPeriod, days)}
    </div>
  `);

  drawChart(box.querySelector('#chart'), days, doneByDay, mode);

  // Redraw the chart colours if you switch light/dark mode
  const onTheme = () => {
    if (box.isConnected) drawChart(box.querySelector('#chart'), days, doneByDay, mode);
    else window.removeEventListener('themechange', onTheme);
  };
  window.addEventListener('themechange', onTheme);
}

// ---------- STREAKS ----------------------------------------------------------
// current: days in a row up to today (if today has no tick yet, we start
// from yesterday – the day isn't over, so we don't "break" anything).
function streaks(doneByDay, today) {
  let current = 0;
  let d = fromISO(today);
  if (!doneByDay[today]) d = addDays(d, -1);
  while (doneByDay[toISO(d)]) { current++; d = addDays(d, -1); }

  // best: the longest run ever
  const daysWithTicks = Object.keys(doneByDay).sort();
  let best = 0, run = 0, prev = null;
  for (const day of daysWithTicks) {
    run = prev && toISO(addDays(fromISO(prev), 1)) === day ? run + 1 : 1;
    best = Math.max(best, run);
    prev = day;
  }
  return { current, best: Math.max(best, current) };
}

// ---------- CALENDAR ----------------------------------------------------------
function calendarHTML(days, doneByDay, today, mode) {
  const dows = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'];
  // Empty boxes before the 1st so the month starts under the right weekday
  const firstDow = (fromISO(days[0]).getDay() + 6) % 7; // Monday = 0
  const blanks = mode === 'month' ? '<span></span>'.repeat(firstDow) : '';

  const cells = days.map(iso => {
    const dayNum = fromISO(iso).getDate();
    if (iso > today) return `<span class="cell future">${dayNum}</span>`;
    const done = doneByDay[iso] || 0;
    const planned = Math.max(plannedCount(iso), done, 1);
    const ratio = done / planned;
    const level = done === 0 ? '' : ratio >= 1 ? 'lvl3' : ratio >= 0.5 ? 'lvl2' : 'lvl1';
    const label = `${iso}: ${done} done`;
    return `<a class="cell ${level} ${iso === today ? 'today' : ''}" href="#history?d=${iso}" title="${label}" aria-label="${label}">${dayNum}</a>`;
  }).join('');

  return `
    <div class="calendar">
      ${dows.map(d => `<span class="dow">${d}</span>`).join('')}
      ${blanks}${cells}
    </div>
    <div class="legend">
      <span><i style="background:var(--neutral)"></i>Quiet day</span>
      <span><i style="background:color-mix(in srgb, var(--sage) 35%, var(--card))"></i>Some</span>
      <span><i style="background:color-mix(in srgb, var(--sage) 65%, var(--card))"></i>Half or more</span>
      <span><i style="background:var(--sage-strong)"></i>All done</span>
    </div>
    <p class="small muted" style="margin:.5rem 0 0">Tap a day to open it.</p>`;
}

/** How many active tasks were planned on a day */
function plannedCount(iso) {
  return state.tasks.filter(t => !t.archived && isScheduled(t, iso)).length;
}

// ---------- WINS SUMMARY ---------------------------------------------------------
function winsHTML(records, days) {
  const done = records.filter(r => r.done);
  if (done.length === 0 && !records.some(r => r.note)) {
    return '<p class="muted">A fresh page. Small steps add up 🌱</p>';
  }

  const wins = [];
  wins.push(`✅ You finished <strong>${done.length}</strong> task${done.length === 1 ? '' : 's'}.`);

  const minutes = records.reduce((s, r) => s + (r.minutes || 0), 0);
  if (minutes) wins.push(`⏱️ <strong>${formatMinutes(minutes)}</strong> of time well spent.`);

  // Category with the most ticks
  const byCat = {};
  for (const r of done) {
    const cat = taskById(r.task_id)?.category;
    if (cat) byCat[cat] = (byCat[cat] || 0) + 1;
  }
  const topCat = Object.entries(byCat).sort((a, b) => b[1] - a[1])[0];
  if (topCat) wins.push(`${CATEGORY_EMOJI[topCat[0]]} Most care went to <strong>${esc(topCat[0])}</strong> (${topCat[1]}).`);

  // Best day
  const perDay = {};
  for (const r of done) perDay[r.day] = (perDay[r.day] || 0) + 1;
  const bestDay = Object.entries(perDay).sort((a, b) => b[1] - a[1])[0];
  if (bestDay) {
    const name = fromISO(bestDay[0]).toLocaleDateString(undefined, { weekday: 'long', day: 'numeric', month: 'short' });
    wins.push(`☀️ Brightest day: <strong>${esc(name)}</strong> with ${bestDay[1]} done.`);
  }

  // Most recent note
  const lastNote = records.filter(r => r.note).sort((a, b) => (a.day < b.day ? 1 : -1))[0];
  if (lastNote) {
    const task = taskById(lastNote.task_id);
    wins.push(`📝 “${esc(lastNote.note)}” <span class="muted small">(${esc(task?.name || 'note')}, ${shortDate(lastNote.day)})</span>`);
  }

  return `<ul class="wins">${wins.map(w => `<li>${w}</li>`).join('')}</ul>`;
}

// ---------- CHART ------------------------------------------------------------------
function drawChart(canvas, days, doneByDay, mode) {
  if (!canvas || !window.Chart) return;
  if (chart) chart.destroy();

  // Read colours from the CSS, so the chart matches light/dark mode
  const css = getComputedStyle(document.documentElement);
  const sage = css.getPropertyValue('--sage').trim();
  const muted = css.getPropertyValue('--muted').trim();
  const border = css.getPropertyValue('--border').trim();

  const labels = days.map(iso => mode === 'week'
    ? fromISO(iso).toLocaleDateString(undefined, { weekday: 'short' })
    : String(fromISO(iso).getDate()));

  chart = new window.Chart(canvas, {
    type: 'bar',
    data: {
      labels,
      datasets: [{
        label: 'Tasks done',
        data: days.map(iso => doneByDay[iso] || 0),
        backgroundColor: sage,
        borderRadius: 8,
        maxBarThickness: 38,
      }],
    },
    options: {
      responsive: true,
      maintainAspectRatio: false,
      plugins: {
        legend: { display: false },
        tooltip: { callbacks: { title: (items) => shortDate(days[items[0].dataIndex]) } },
      },
      scales: {
        x: { grid: { display: false }, ticks: { color: muted, font: { family: 'Nunito' } } },
        y: {
          beginAtZero: true,
          ticks: { precision: 0, color: muted, font: { family: 'Nunito' } },
          grid: { color: border },
          border: { display: false },
        },
      },
    },
  });
}
