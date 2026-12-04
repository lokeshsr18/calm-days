// =====================================================================
//  views/day.js – the MY DAY screen and the HISTORY screen
//  ---------------------------------------------------------------------
//  Both show "a checklist for one day". My Day = today.
//  History = any past date you pick. Same code, different date.
//
//  • Round circle on the left  = tick the task done
//  • Click the task name        = open the detail panel (note, minutes)
//  • Ticked tasks move down into a "Completed" section
// =====================================================================

import { getRecords, saveRecord, addTask } from '../db.js';
import { state, activeTasks, refreshTasks, updateCounts } from '../state.js';
import { openPanel, closePanel } from '../panel.js';
import {
  esc, todayISO, toISO, fromISO, addDays, niceDate, isScheduled, frequencyLabel,
  gentleMessage, formatMinutes, toast, debounce, CATEGORIES, CATEGORY_EMOJI,
} from '../utils.js';

// Remember (while the app is open) whether "Completed" is expanded
let showCompleted = true;

// ---------- MY DAY -----------------------------------------------------------
export async function renderToday(box) {
  const iso = todayISO();
  box.innerHTML = `
    <div class="page-head">
      <h1><span aria-hidden="true">☀️</span> My Day</h1>
      <p class="subtitle">${esc(niceDate(iso))}</p>
      <p class="message" id="msg"></p>
      <div class="progress-line" aria-hidden="true"><span id="bar"></span></div>
    </div>

    <form class="add-bar" id="add" autocomplete="off">
      <span class="plus" aria-hidden="true">+</span>
      <input type="text" id="add-name" maxlength="80" placeholder="Add a daily task" aria-label="Add a daily task" />
      <select id="add-cat" aria-label="Category">
        ${CATEGORIES.map(c => `<option value="${c}" ${c === 'Health' ? 'selected' : ''}>${CATEGORY_EMOJI[c]} ${c}</option>`).join('')}
      </select>
      <button class="btn btn-primary" type="submit" id="add-btn" hidden>Add</button>
    </form>

    <div id="day"></div>`;

  const dayEl = box.querySelector('#day');
  await renderDay(box, dayEl, iso, true);

  // "Add a task" bar: type a name, press Enter (or Add)
  const form = box.querySelector('#add');
  const nameInput = box.querySelector('#add-name');
  const addBtn = box.querySelector('#add-btn');
  nameInput.addEventListener('input', () => { addBtn.hidden = !nameInput.value.trim(); });

  form.addEventListener('submit', async (e) => {
    e.preventDefault();
    const name = nameInput.value.trim();
    if (!name) return;
    addBtn.disabled = true;
    try {
      await addTask({ name, category: box.querySelector('#add-cat').value, frequency: 'daily', weekdays: [] });
      await refreshTasks();
      nameInput.value = '';
      addBtn.hidden = true;
      toast('Task added 🌱  (change how often in Tasks)');
      await renderDay(box, dayEl, iso, true);
    } catch (err) {
      console.error(err);
      toast('Couldn\'t add. Check your internet and try again.');
    } finally {
      addBtn.disabled = false;
    }
  });
}

// ---------- HISTORY -----------------------------------------------------------
export async function renderHistory(box, params) {
  const today = todayISO();
  // Default: yesterday. Or the date in the address, e.g. #history?d=2026-12-01
  let iso = params.get('d') || toISO(addDays(new Date(), -1));
  if (!/^\d{4}-\d{2}-\d{2}$/.test(iso) || iso > today) iso = today;

  box.innerHTML = `
    <div class="page-head">
      <h1><span aria-hidden="true">📖</span> History</h1>
      <p class="subtitle">Pick any day to see (or fill in) what you did.</p>
    </div>
    <div class="date-nav">
      <button class="icon-btn" id="prev" aria-label="Previous day">‹</button>
      <input type="date" id="pick" value="${iso}" max="${today}" aria-label="Choose a date" />
      <button class="icon-btn" id="next" aria-label="Next day" ${iso >= today ? 'disabled' : ''}>›</button>
    </div>
    <h2>${esc(niceDate(iso))}</h2>
    <p class="message muted" id="msg" style="margin:0"></p>
    <div class="progress-line" aria-hidden="true" style="margin-bottom:1rem"><span id="bar"></span></div>
    <div id="day"></div>`;

  const go = (newIso) => { if (newIso && newIso <= today) location.hash = `history?d=${newIso}`; };
  box.querySelector('#prev').onclick = () => go(toISO(addDays(fromISO(iso), -1)));
  box.querySelector('#next').onclick = () => go(toISO(addDays(fromISO(iso), 1)));
  box.querySelector('#pick').onchange = (e) => go(e.target.value);

  await renderDay(box, box.querySelector('#day'), iso, iso === today);
}

// ---------- THE CHECKLIST FOR ONE DAY -------------------------------------------
async function renderDay(box, el, iso, isToday) {
  // 1. Load what you saved for this day
  const records = await getRecords(iso, iso);
  const recordByTask = new Map(records.map(r => [r.task_id, r]));

  // 2. Which tasks to show:
  //    - active tasks planned for this day
  //    - PLUS any task that already has something saved this day
  //      (even if archived later), so history never disappears
  const tasks = state.tasks.filter(t =>
    (!t.archived && isScheduled(t, iso)) || hasContent(recordByTask.get(t.id)));

  const isDone = (id) => !!recordByTask.get(id)?.done;
  let selectedId = null; // task shown in the detail panel

  // Updates the kind message + progress line at the top
  const updateSummary = () => {
    const done = tasks.filter(t => isDone(t.id)).length;
    const msg = box.querySelector('#msg');
    if (msg) {
      msg.textContent = tasks.length === 0 ? ''
        : isToday ? `${gentleMessage(done, tasks.length)} · ${done} of ${tasks.length} done`
        : pastMessage(done, tasks.length);
    }
    const bar = box.querySelector('#bar');
    if (bar) bar.style.width = tasks.length ? `${(done / tasks.length) * 100}%` : '0';
    if (isToday) updateCounts([...recordByTask.values()]);
  };

  // Draw the two lists: open tasks, then "Completed"
  const drawLists = () => {
    if (tasks.length === 0) {
      el.innerHTML = `
        <div class="card empty">
          <div class="big">🌱</div>
          <p>${activeTasks().length ? 'Nothing planned for this day.' : 'You have no tasks yet.'}</p>
          ${isToday ? '<p class="small">Type in the box above to add one.</p>' : '<a class="btn btn-soft" href="#tasks">Go to Tasks</a>'}
        </div>`;
      return;
    }
    const open = tasks.filter(t => !isDone(t.id));
    const done = tasks.filter(t => isDone(t.id));
    el.innerHTML = `
      ${open.length === 0 ? `<div class="card empty" style="padding:1.4rem"><div class="big">🌿</div><p style="margin:0">${isToday ? 'All done. Nice work today.' : 'Everything was done that day.'}</p></div>` : ''}
      <ul class="todo-list">${open.map(t => rowHTML(t, recordByTask.get(t.id), t.id === selectedId)).join('')}</ul>
      ${done.length ? `
        <button class="completed-toggle" aria-expanded="${showCompleted}">
          <span class="arrow" aria-hidden="true">⌄</span> Completed <span class="muted">${done.length}</span>
        </button>
        <ul class="todo-list" ${showCompleted ? '' : 'hidden'}>
          ${done.map(t => rowHTML(t, recordByTask.get(t.id), t.id === selectedId)).join('')}
        </ul>` : ''}`;
  };

  // Save one task's record (merging in the changed fields)
  const save = async (taskId, changes) => {
    const old = recordByTask.get(taskId) || {};
    const rec = {
      task_id: taskId, day: iso,
      done: !!old.done, note: old.note || '', minutes: old.minutes ?? null,
      ...changes,
    };
    recordByTask.set(taskId, { ...old, ...rec }); // show it straight away
    try {
      const saved = await saveRecord(rec);
      recordByTask.set(taskId, saved);
      return true;
    } catch (err) {
      console.error(err);
      recordByTask.set(taskId, old);              // put it back
      toast('Couldn\'t save. Check your internet and try again.');
      return false;
    }
  };

  // Tick / untick
  const toggleDone = async (taskId) => {
    const nowDone = !isDone(taskId);
    const savePromise = save(taskId, { done: nowDone });
    drawLists(); updateSummary(); syncPanelCheck(taskId);
    const ok = await savePromise;
    if (!ok) { drawLists(); updateSummary(); syncPanelCheck(taskId); return; }
    if (nowDone && isToday && tasks.every(t => isDone(t.id))) toast('Everything ticked. Nice work today 🌿');
  };

  // Keep the circle in the panel in step with the list
  const syncPanelCheck = (taskId) => {
    if (selectedId !== taskId) return;
    const block = document.querySelector('#panel .panel-task');
    if (!block) return;
    block.classList.toggle('is-done', isDone(taskId));
    block.querySelector('.check').setAttribute('aria-pressed', String(isDone(taskId)));
  };

  // Open the detail panel for one task
  const openDetail = (taskId) => {
    const task = state.tasks.find(t => t.id === taskId);
    if (!task) return;
    closePanel(); // finish (and save) any panel that is already open
    const rec = recordByTask.get(taskId) || {};
    selectedId = taskId;
    drawLists();

    const body = document.createElement('div');
    body.innerHTML = `
      <div class="panel-block panel-task ${rec.done ? 'is-done' : ''}">
        <button class="check" aria-pressed="${!!rec.done}" aria-label="Done: ${esc(task.name)}"><span class="circle">✓</span></button>
        <span class="panel-name">${esc(task.name)}</span>
      </div>
      <div class="panel-block panel-meta">
        ${CATEGORY_EMOJI[task.category] || ''} ${esc(task.category)} · ${esc(frequencyLabel(task))}<br />
        📅 ${esc(niceDate(iso))}
      </div>
      <div class="panel-block">
        <label class="field">
          <span>⏱️ Minutes spent</span>
          <input type="number" id="p-min" min="0" max="1440" inputmode="numeric" placeholder="0" value="${rec.minutes ?? ''}" />
        </label>
      </div>
      <div class="panel-block">
        <label class="field">
          <span>📝 Note</span>
          <textarea id="p-note" maxlength="500" placeholder="How did it go?">${esc(rec.note || '')}</textarea>
        </label>
      </div>
      <div class="panel-foot">
        <a class="btn btn-outline btn-small" href="#tasks?edit=${task.id}">Edit task</a>
        <span class="spacer"></span>
        <button class="btn btn-primary btn-small" id="p-done">Done</button>
      </div>
      <p class="panel-hint">Changes save automatically.</p>`;

    const minInput = body.querySelector('#p-min');
    const noteInput = body.querySelector('#p-note');
    let dirty = false;

    const saveFields = async () => {
      if (!dirty) return;
      dirty = false;
      const mins = minInput.value === '' ? null : Math.max(0, Math.min(1440, parseInt(minInput.value, 10) || 0));
      const ok = await save(taskId, { note: noteInput.value.trim(), minutes: mins });
      if (ok) { drawLists(); toast('Saved 🌿'); }
    };
    const saveLater = debounce(saveFields, 800);
    const onType = () => { dirty = true; saveLater(); };
    minInput.addEventListener('input', onType);
    noteInput.addEventListener('input', onType);

    body.querySelector('.check').onclick = () => toggleDone(taskId);
    body.querySelector('#p-done').onclick = closePanel;

    openPanel(isToday ? 'My Day' : niceDate(iso), body, {
      onClose: () => {
        saveFields();          // save anything typed in the last moment
        selectedId = null;
        if (el.isConnected) drawLists();
      },
    });
  };

  // 3. Clicks on the list (one handler for all rows)
  el.onclick = (e) => {
    const row = e.target.closest('.todo');
    if (e.target.closest('.check') && row) return toggleDone(row.dataset.id);
    if (e.target.closest('.todo-body') && row) return openDetail(row.dataset.id);
    const toggle = e.target.closest('.completed-toggle');
    if (toggle) {
      showCompleted = !showCompleted;
      drawLists();
    }
  };

  drawLists();
  updateSummary();
}

// ---------- SMALL HTML PIECES -------------------------------------------------

function rowHTML(task, rec, selected) {
  const done = !!rec?.done;
  const bits = [`<span>${CATEGORY_EMOJI[task.category] || ''} ${esc(task.category)}</span>`];
  if (rec?.minutes) bits.push(`<span>⏱️ ${formatMinutes(rec.minutes)}</span>`);
  if (rec?.note) bits.push(`<span>📝 Note</span>`);
  return `
    <li class="todo ${done ? 'is-done' : ''} ${selected ? 'selected' : ''}" data-id="${task.id}">
      <button class="check" aria-pressed="${done}" aria-label="Done: ${esc(task.name)}"><span class="circle">✓</span></button>
      <button class="todo-body" aria-label="Open details for ${esc(task.name)}">
        <span class="todo-title">${esc(task.name)}</span>
        <span class="todo-sub">${bits.join('')}</span>
      </button>
      <span class="chev" aria-hidden="true">›</span>
    </li>`;
}

function hasContent(rec) {
  return !!rec && (rec.done || rec.note || rec.minutes);
}

/** Kind words for past days. A day with no ticks is simply a rest day. */
function pastMessage(done, total) {
  if (done === 0) return 'A quiet day, and that\'s okay ☁️';
  if (done === total) return `Everything done that day 🌿 · ${done} of ${total}`;
  return `${done} of ${total} done that day 🌱`;
}
