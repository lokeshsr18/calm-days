// =====================================================================
//  views/day.js – the TODAY screen and the HISTORY screen
//  ---------------------------------------------------------------------
//  Both show "a checklist for one day". Today = today's date.
//  History = any past date you pick. Same code, different date.
// =====================================================================

import { getRecords, saveRecord } from '../db.js';
import { state, activeTasks } from '../state.js';
import {
  esc, todayISO, toISO, fromISO, addDays, niceDate, isScheduled,
  gentleMessage, formatMinutes, toast, debounce, CATEGORY_EMOJI,
} from '../utils.js';

// ---------- TODAY ---------------------------------------------------------
export async function renderToday(box) {
  const iso = todayISO();
  box.innerHTML = `
    <div class="page-head">
      <p class="muted" style="margin:0">${esc(niceDate(iso))}</p>
      <h1>${greeting()}</h1>
    </div>
    <div id="day"></div>`;
  await renderDay(box.querySelector('#day'), iso, true);
}

// ---------- HISTORY ---------------------------------------------------------
export async function renderHistory(box, params) {
  const today = todayISO();
  // Default: yesterday. Or the date in the address, e.g. #history?d=2026-12-01
  let iso = params.get('d') || toISO(addDays(new Date(), -1));
  if (!/^\d{4}-\d{2}-\d{2}$/.test(iso) || iso > today) iso = today;

  box.innerHTML = `
    <div class="page-head">
      <h1>Look back</h1>
      <p class="muted">Pick any day to see (or fill in) what you did.</p>
    </div>
    <div class="card date-nav">
      <button class="icon-btn" id="prev" aria-label="Previous day">‹</button>
      <input type="date" id="pick" value="${iso}" max="${today}" aria-label="Choose a date" />
      <button class="icon-btn" id="next" aria-label="Next day" ${iso >= today ? 'disabled' : ''}>›</button>
    </div>
    <h2 class="section">${esc(niceDate(iso))}</h2>
    <div id="day"></div>`;

  const go = (newIso) => { if (newIso && newIso <= today) location.hash = `history?d=${newIso}`; };
  box.querySelector('#prev').onclick = () => go(toISO(addDays(fromISO(iso), -1)));
  box.querySelector('#next').onclick = () => go(toISO(addDays(fromISO(iso), 1)));
  box.querySelector('#pick').onchange = (e) => go(e.target.value);

  await renderDay(box.querySelector('#day'), iso, iso === today);
}

// ---------- THE CHECKLIST FOR ONE DAY -----------------------------------------
async function renderDay(el, iso, isToday) {
  // 1. Load what you saved for this day
  const records = await getRecords(iso, iso);
  const recordByTask = new Map(records.map(r => [r.task_id, r]));

  // 2. Which tasks to show:
  //    - active tasks planned for this day
  //    - PLUS any task that already has something saved this day
  //      (even if it was archived later), so history never disappears
  const tasks = state.tasks.filter(t =>
    (!t.archived && isScheduled(t, iso)) ||
    hasContent(recordByTask.get(t.id)));

  if (tasks.length === 0) {
    el.innerHTML = `
      <div class="card empty">
        <div class="big">🌱</div>
        <p>${activeTasks().length ? 'Nothing planned for this day.' : 'You have no tasks yet.'}</p>
        <a class="btn btn-soft" href="#tasks">Add a task</a>
      </div>`;
    return;
  }

  el.innerHTML = `
    <div class="card progress-card">
      ${ringSVG()}
      <div>
        <h3 id="msg" style="margin:0"></h3>
        <p class="muted small" id="count" style="margin:0"></p>
      </div>
    </div>
    <ul class="task-list">
      ${tasks.map(t => taskCardHTML(t, recordByTask.get(t.id))).join('')}
    </ul>`;

  // Updates the ring and the kind message at the top
  const updateSummary = () => {
    const done = tasks.filter(t => recordByTask.get(t.id)?.done).length;
    setRing(el, done, tasks.length);
    el.querySelector('#msg').textContent = isToday
      ? gentleMessage(done, tasks.length)
      : pastMessage(done, tasks.length);
    el.querySelector('#count').textContent = `${done} of ${tasks.length} done`;
  };
  updateSummary();

  // 3. Make each card work
  el.querySelectorAll('.task-card').forEach(card => {
    const taskId = card.dataset.id;
    const tick = card.querySelector('.tick');
    const toggle = card.querySelector('.details-toggle');
    const extra = card.querySelector('.task-extra');
    const note = card.querySelector('textarea');
    const minutes = card.querySelector('input[type="number"]');

    // Collect the current values of this card into one record
    const current = () => {
      const old = recordByTask.get(taskId) || {};
      const mins = minutes.value === '' ? null : Math.max(0, Math.min(1440, parseInt(minutes.value, 10) || 0));
      return { task_id: taskId, day: iso, done: !!old.done, note: note.value.trim(), minutes: mins };
    };

    // Save to the database and remember the result
    const save = async (rec, { quiet = false } = {}) => {
      try {
        const saved = await saveRecord(rec);
        recordByTask.set(taskId, saved);
        refreshMeta(card, saved);
        if (!quiet) toast('Saved 🌿');
        return true;
      } catch (err) {
        console.error(err);
        toast('Couldn\'t save. Check your internet and try again.');
        return false;
      }
    };

    // Tap the round button = done / not done
    tick.addEventListener('click', async () => {
      const rec = current();
      rec.done = !rec.done;
      // Update the screen straight away (feels instant)...
      setDoneLook(card, rec.done);
      recordByTask.set(taskId, { ...(recordByTask.get(taskId) || {}), ...rec });
      updateSummary();
      // ...then save. If saving fails, put it back.
      const ok = await save(rec, { quiet: true });
      if (!ok) {
        setDoneLook(card, !rec.done);
        recordByTask.set(taskId, { ...recordByTask.get(taskId), done: !rec.done });
        updateSummary();
      } else if (rec.done && isToday && tasks.every(t => recordByTask.get(t.id)?.done)) {
        toast('Everything ticked. Nice work today 🌿');
      }
    });

    // Show / hide the note and minutes boxes
    toggle.addEventListener('click', () => {
      extra.hidden = !extra.hidden;
      toggle.setAttribute('aria-expanded', String(!extra.hidden));
      if (!extra.hidden) note.focus();
    });

    // Save notes/minutes a moment after you stop typing
    const saveLater = debounce(() => save(current()), 900);
    note.addEventListener('input', saveLater);
    minutes.addEventListener('input', saveLater);
  });
}

// ---------- SMALL HTML PIECES -------------------------------------------------

function taskCardHTML(task, rec) {
  const done = !!rec?.done;
  return `
    <li class="card task-card ${done ? 'is-done' : ''}" data-id="${task.id}">
      <div class="task-main">
        <button class="tick" aria-pressed="${done}" aria-label="Done: ${esc(task.name)}">✓</button>
        <div class="task-title">
          <strong>${esc(task.name)}</strong>
          <span class="tag">${CATEGORY_EMOJI[task.category] || ''} ${esc(task.category)}</span>
          <span class="small muted meta">${metaText(rec)}</span>
        </div>
        <button class="details-toggle" aria-expanded="false">Note ✎</button>
      </div>
      <div class="task-extra" hidden>
        <label class="field">
          <span>Short note</span>
          <textarea maxlength="500" rows="2" placeholder="How did it go?">${esc(rec?.note || '')}</textarea>
        </label>
        <label class="field">
          <span>Minutes</span>
          <input type="number" min="0" max="1440" inputmode="numeric" placeholder="0" value="${rec?.minutes ?? ''}" />
        </label>
      </div>
    </li>`;
}

/** Little text after the category, e.g. "· 20m · 📝" */
function metaText(rec) {
  const bits = [];
  if (rec?.minutes) bits.push(formatMinutes(rec.minutes));
  if (rec?.note) bits.push('📝');
  return bits.length ? '· ' + bits.join(' · ') : '';
}

function refreshMeta(card, rec) {
  card.querySelector('.meta').textContent = metaText(rec);
}

function setDoneLook(card, done) {
  card.classList.toggle('is-done', done);
  card.querySelector('.tick').setAttribute('aria-pressed', String(done));
}

function hasContent(rec) {
  return !!rec && (rec.done || rec.note || rec.minutes);
}

// The round progress ring (an SVG circle whose outline "fills up")
const RADIUS = 30;
const CIRCUMFERENCE = 2 * Math.PI * RADIUS;

function ringSVG() {
  return `
    <svg class="ring" viewBox="0 0 74 74" role="img" aria-label="Progress">
      <circle class="ring-bg" cx="37" cy="37" r="${RADIUS}" />
      <circle class="ring-fg" cx="37" cy="37" r="${RADIUS}"
        stroke-dasharray="${CIRCUMFERENCE}" stroke-dashoffset="${CIRCUMFERENCE}"
        transform="rotate(-90 37 37)" />
      <text x="37" y="44" text-anchor="middle">0</text>
    </svg>`;
}

function setRing(el, done, total) {
  const fraction = total ? done / total : 0;
  el.querySelector('.ring-fg').style.strokeDashoffset = CIRCUMFERENCE * (1 - fraction);
  el.querySelector('.ring text').textContent = done;
}

function greeting() {
  const h = new Date().getHours();
  if (h < 12) return 'Good morning ☀️';
  if (h < 17) return 'Good afternoon 🌤️';
  return 'Good evening 🌙';
}

/** Kind words for past days. A day with no ticks is simply a rest day. */
function pastMessage(done, total) {
  if (done === 0) return 'A quiet day, and that\'s okay ☁️';
  if (done === total) return 'Everything done that day 🌿';
  return `${done} thing${done > 1 ? 's' : ''} done that day 🌱`;
}
