// =====================================================================
//  workout/session.js – ONE WORKOUT (address: #workout-session?d=YYYY-MM-DD)
//  ---------------------------------------------------------------------
//  Shows the exercises planned for that weekday. For each exercise you
//  record what you ACTUALLY did:
//    • strength: one row per set (reps or seconds) with a tick
//                – add or remove sets freely
//    • cardio:   activity, minutes, distance, intensity, notes
//  The round chart has one slice per exercise and fills up as you go.
//
//  Rules (kept simple and kind):
//    • Opening a workout saves nothing. A session is only created when
//      you record something, skip, or pick rest.
//    • An exercise counts as DONE as soon as one set is ticked – even
//      1 set of 1 rep. Typing a number into a set ticks it for you.
//      Cardio counts as done once you enter any minutes.
//    • "Finish workout" saves Completed (all done) or Partly done.
// =====================================================================

import {
  getPlan, seedPlanIfEmpty, getSessionByDay, getFirstSessionDay, createSession,
  updateSession, getEntriesForSession, saveEntry,
} from './wdb.js';
import {
  DAY_NAMES, ACTIVITIES, INTENSITIES, LIMITS, FOCUS_ICON, statusBadge, unitLabel,
  targetText, cleanNumber, pieSVG, planWeek, guidanceHTML,
} from './common.js';
import { esc, todayISO, toISO, fromISO, addDays, niceDate, toast, debounce } from '../utils.js';

export async function renderWorkoutSession(box, params) {
  const today = todayISO();
  let iso = params.get('d') || today;
  if (!/^\d{4}-\d{2}-\d{2}$/.test(iso)) iso = today;
  const readOnly = iso > today;             // future days: look only
  const weekday = fromISO(iso).getDay();

  box.innerHTML = '<p class="muted" style="padding:2rem 0">Loading workout…</p>';
  await seedPlanIfEmpty();
  const [plan, sessionRow, firstDay] = await Promise.all([
    getPlan(), getSessionByDay(iso), getFirstSessionDay(),
  ]);
  let session = sessionRow;
  const entries = session ? await getEntriesForSession(session.id) : [];

  const dayPlan = plan.days.get(weekday) || { name: DAY_NAMES[weekday], focus: 'strength', intensity: '' };
  const isRecovery = (session?.focus || dayPlan.focus) === 'recovery';
  const title = session?.workout_name || dayPlan.name;

  // ---- Build the list: planned exercises (+ any older entries no longer in the plan)
  const planEx = plan.exercises.filter(e => e.weekday === weekday);
  const items = planEx.map(ex => ({
    ex,
    entry: entries.find(en => en.exercise_id === ex.id) || newEntry(ex),
  }));
  entries
    .filter(en => !planEx.some(ex => ex.id === en.exercise_id))
    .forEach(en => items.push({ ex: null, entry: en }));

  // Which exercises make up the round chart (optional ones only on recovery days)
  const pieItems = () => {
    const required = items.filter(i => !i.ex?.optional);
    return required.length ? required : items;
  };

  // ---------- Page skeleton ----------
  box.innerHTML = `
    <div class="page-head">
      <a class="back-link" href="#workout">‹ Workout</a>
      <h1><span aria-hidden="true">${FOCUS_ICON[session?.focus || dayPlan.focus] || '🏋️'}</span> ${esc(title)}</h1>
      <p class="subtitle">${esc(niceDate(iso))} <span id="badge"></span></p>
    </div>

    <div class="date-nav">
      <button class="icon-btn" id="prev" aria-label="Previous day">‹</button>
      <input type="date" id="pick" value="${iso}" aria-label="Choose a date" />
      <button class="icon-btn" id="next" aria-label="Next day">›</button>
      ${iso !== today ? '<a class="btn btn-soft btn-small" href="#workout-session">Today</a>' : ''}
    </div>

    <div class="card session-top">
      <div id="pie"></div>
      <div class="session-top-text">
        <h3 id="pie-text" style="margin:0 0 .3rem"></h3>
        ${dayPlan.intensity ? `<p class="small muted" style="margin:0 0 .4rem">💡 ${esc(dayPlan.intensity)}</p>` : ''}
        <div class="small">${guidanceHTML(planWeek(firstDay))}</div>
      </div>
    </div>

    ${readOnly ? '<p class="card small muted">This is the plan for a future day. You can record it on the day itself.</p>' : ''}

    ${isRecovery ? `
      <div class="card">
        <h3>How is today?</h3>
        <p class="small muted">No workout needed. Pick one, and log a walk or stretch below if you like.</p>
        <div class="chips" id="recovery">
          <button class="chip" data-status="rest">🌙 Rest day</button>
          <button class="chip" data-status="active_recovery">🚶 Active recovery</button>
        </div>
      </div>` : ''}

    <ul class="ex-list" id="ex-list"></ul>

    <div class="card section">
      <label class="field">
        <span>📝 Session notes (optional)</span>
        <textarea id="s-notes" maxlength="1000" placeholder="How did it feel?" ${readOnly ? 'disabled' : ''}>${esc(session?.notes || '')}</textarea>
      </label>
    </div>

    ${readOnly ? '' : `
      <div class="session-actions">
        <button class="btn btn-primary" id="finish">${isRecovery ? 'Save day' : 'Finish workout'}</button>
        ${isRecovery ? '' : '<button class="btn btn-outline" id="skip">Skip today</button>'}
      </div>
      <p class="form-message" id="finish-msg" style="text-align:center"></p>`}
  `;

  const listEl = box.querySelector('#ex-list');

  // ---------- Date navigation ----------
  const go = (d) => { if (d) location.hash = `workout-session?d=${d}`; };
  box.querySelector('#prev').onclick = () => go(toISO(addDays(fromISO(iso), -1)));
  box.querySelector('#next').onclick = () => go(toISO(addDays(fromISO(iso), 1)));
  box.querySelector('#pick').onchange = (e) => go(e.target.value);

  // ---------- Drawing ----------
  function drawHeader() {
    const status = session?.status;
    box.querySelector('#badge').innerHTML = status ? statusBadge(status) : '';
    const list = pieItems();
    const done = list.filter(i => i.entry.completed).length;
    const restFull = status === 'rest' || status === 'active_recovery';
    box.querySelector('#pie').innerHTML = pieSVG(
      list.map(i => ({ done: i.entry.completed, label: i.entry.name })),
      { size: 128, full: restFull, center: restFull ? (status === 'rest' ? '🌙' : '🚶') : null },
    );
    let text;
    if (restFull) text = status === 'rest' ? 'Rest day. Recovery counts too 🌙' : 'Active recovery. Gentle movement 🚶';
    else if (!list.length) text = 'No exercises planned. Add some in Edit plan.';
    else if (done === list.length) text = `All ${list.length} done. Lovely work 🌿`;
    else if (done === 0) text = `${list.length} exercise${list.length > 1 ? 's' : ''} planned. One at a time 🌱`;
    else text = `${done} of ${list.length} done, keep it gentle ☁️`;
    box.querySelector('#pie-text').textContent = text;

    box.querySelectorAll('#recovery [data-status]').forEach(b =>
      b.setAttribute('aria-pressed', String(b.dataset.status === status)));
  }

  function drawList() {
    listEl.innerHTML = items.map((item, i) => cardHTML(item, i, readOnly)).join('')
      || '<li class="card empty">No exercises planned for this day. <a href="#workout-plan">Edit plan</a></li>';
  }

  function redrawCard(i) {
    const li = listEl.querySelector(`[data-i="${i}"]`);
    if (li) li.outerHTML = cardHTML(items[i], i, readOnly);
  }

  /** Update ticks and colours of a card WITHOUT redrawing it (keeps typing focus) */
  function refreshCardState(i) {
    const li = listEl.querySelector(`[data-i="${i}"]`);
    if (!li) return;
    const entry = items[i].entry;
    li.classList.toggle('is-done', entry.completed);
    li.querySelector('.ex-check').setAttribute('aria-pressed', String(entry.completed));
    li.querySelectorAll('[data-settick]').forEach(b =>
      b.setAttribute('aria-pressed', String(!!entry.sets[Number(b.dataset.settick)]?.done)));
  }

  // ---------- Saving ----------
  let sessionPromise = null;
  function ensureSession() {
    if (session) return Promise.resolve(session);
    if (!sessionPromise) {
      sessionPromise = createSession({
        day: iso, weekday, workout_name: dayPlan.name, focus: dayPlan.focus, status: 'in_progress',
      }).then(s => (session = s))
        .catch(err => { sessionPromise = null; throw err; });
    }
    return sessionPromise;
  }

  const timers = new Map();   // waiting saves, one per exercise
  const inFlight = new Set(); // saves on their way to the database

  function scheduleSave(i) {
    clearTimeout(timers.get(i));
    timers.set(i, setTimeout(() => { timers.delete(i); saveItem(i); }, 700));
  }

  function saveItem(i) {
    const p = (async () => {
      const item = items[i];
      try {
        const s = await ensureSession();
        const e = item.entry;
        const saved = await saveEntry({
          ...(e.id ? { id: e.id } : {}),
          session_id: s.id, exercise_id: e.exercise_id ?? null, position: e.position ?? i,
          name: e.name, kind: e.kind, per_side: e.per_side,
          sets: e.sets, completed: e.completed,
          activity: e.activity || '', minutes: e.minutes, distance_km: e.distance_km,
          intensity: e.intensity || '', notes: e.notes || '',
        });
        item.entry.id = saved.id;
        await afterSave();
      } catch (err) {
        console.error(err);
        toast('Couldn\'t save. Check your internet and try again.');
      }
    })();
    inFlight.add(p);
    p.finally(() => inFlight.delete(p));
    return p;
  }

  /** Save everything that is still waiting (used by Finish) */
  async function flushSaves() {
    for (const [i, t] of timers) { clearTimeout(t); timers.delete(i); saveItem(i); }
    await Promise.all([...inFlight]);
  }

  /** If the workout was already finished, keep its status honest after edits */
  async function afterSave() {
    if (!session) return;
    const list = pieItems();
    const done = list.filter(i => i.entry.completed).length;
    let status = session.status;
    if (status === 'completed' || status === 'partial') {
      status = done === 0 ? 'in_progress' : done === list.length ? 'completed' : 'partial';
    } else if (status === 'skipped' && done > 0) {
      status = 'in_progress';
    }
    if (status !== session.status) {
      session = await updateSession(session.id, { status });
      drawHeader();
    } else if (!box.querySelector('#badge').innerHTML) {
      drawHeader(); // first save: show "In progress"
    }
  }

  // ---------- Changes from you ----------
  /** Exercise done = at least one set ticked (strength) */
  function syncCompleted(entry) {
    if (entry.kind !== 'cardio') entry.completed = entry.sets.some(s => s.done);
  }

  listEl.addEventListener('input', (e) => {
    const li = e.target.closest('[data-i]');
    if (!li || readOnly) return;
    const i = Number(li.dataset.i);
    const item = items[i];
    const entry = item.entry;
    const t = e.target;

    if (t.dataset.set !== undefined) {
      const k = Number(t.dataset.set);
      const max = entry.kind === 'time' ? LIMITS.time : LIMITS.reps;
      const v = cleanNumber(t.value, max);
      entry.sets[k].value = v;
      entry.sets[k].done = v !== null && v > 0;   // typing a number = you did that set
      syncCompleted(entry);
    } else if (t.dataset.field === 'minutes') {
      entry.minutes = cleanNumber(t.value, LIMITS.minutes, { decimals: 1 });
      entry.completed = (entry.minutes || 0) > 0;
    } else if (t.dataset.field === 'distance_km') {
      entry.distance_km = cleanNumber(t.value, LIMITS.distance, { decimals: 2 });
    } else if (t.dataset.field) {
      entry[t.dataset.field] = t.value;
    }
    refreshCardState(i);
    drawHeader();
    scheduleSave(i);
  });

  // Fix numbers you typed beyond the limits when you leave the box
  listEl.addEventListener('change', (e) => {
    const t = e.target;
    if (t.type !== 'number') return;
    const li = t.closest('[data-i]');
    const entry = items[Number(li.dataset.i)].entry;
    const v = t.dataset.set !== undefined ? entry.sets[Number(t.dataset.set)].value : entry[t.dataset.field];
    t.value = v ?? '';
  });

  listEl.addEventListener('click', (e) => {
    const li = e.target.closest('[data-i]');
    if (!li || readOnly) return;
    const i = Number(li.dataset.i);
    const item = items[i];
    const entry = item.entry;

    // Tick one set
    const setTick = e.target.closest('[data-settick]');
    if (setTick) {
      const s = entry.sets[Number(setTick.dataset.settick)];
      s.done = !s.done;
      if (s.done && !(s.value > 0)) s.value = item.ex?.sug_value || 1; // fill in the suggestion; change it if you like
      syncCompleted(entry);
      redrawCard(i); drawHeader(); scheduleSave(i);
      return;
    }

    // Tick the whole exercise
    if (e.target.closest('.ex-check')) {
      entry.completed = !entry.completed;
      if (entry.kind !== 'cardio') {
        if (entry.completed && !entry.sets.some(s => s.done)) {
          // Tick sets that already have numbers; if none, tick the first set with the suggestion
          const withValues = entry.sets.filter(s => s.value > 0);
          if (withValues.length) withValues.forEach(s => { s.done = true; });
          else { entry.sets[0] = { value: item.ex?.sug_value || 1, done: true }; }
        }
        if (!entry.completed) entry.sets.forEach(s => { s.done = false; });
      }
      redrawCard(i); drawHeader(); scheduleSave(i);
      return;
    }

    // Add / remove a set
    if (e.target.closest('[data-addset]')) {
      if (entry.sets.length >= LIMITS.sets) { toast(`Up to ${LIMITS.sets} sets`); return; }
      entry.sets.push({ value: null, done: false });
      redrawCard(i); scheduleSave(i);
      listEl.querySelector(`[data-i="${i}"] [data-set="${entry.sets.length - 1}"]`)?.focus();
      return;
    }
    if (e.target.closest('[data-removeset]')) {
      if (entry.sets.length <= 1) return;
      entry.sets.pop();
      syncCompleted(entry);
      redrawCard(i); drawHeader(); scheduleSave(i);
    }
  });

  // ---------- Session notes ----------
  const notesEl = box.querySelector('#s-notes');
  const saveNotes = debounce(async () => {
    try {
      const s = await ensureSession();
      session = await updateSession(s.id, { notes: notesEl.value.trim() });
      drawHeader();
    } catch (err) { console.error(err); toast('Couldn\'t save notes.'); }
  }, 900);
  notesEl.addEventListener('input', saveNotes);

  // ---------- Recovery day choice ----------
  box.querySelectorAll('#recovery [data-status]').forEach(b => b.onclick = async () => {
    if (readOnly) return;
    try {
      const s = await ensureSession();
      const status = s.status === b.dataset.status ? 'in_progress' : b.dataset.status;
      session = await updateSession(s.id, { status, finished_at: status === 'in_progress' ? null : new Date().toISOString() });
      drawHeader();
      toast(status === 'rest' ? 'Rest well 🌙' : status === 'active_recovery' ? 'Gentle movement, nice 🚶' : 'Choice cleared');
    } catch (err) { console.error(err); toast('Couldn\'t save. Please try again.'); }
  });

  // ---------- Finish / Skip ----------
  const finishBtn = box.querySelector('#finish');
  if (finishBtn) finishBtn.onclick = async () => {
    const msg = box.querySelector('#finish-msg');
    finishBtn.disabled = true;
    try {
      await flushSaves();
      const list = pieItems();
      const done = list.filter(i => i.entry.completed).length;

      if (isRecovery) {
        const s = await ensureSession();
        let status = s.status;
        if (status !== 'rest' && status !== 'active_recovery') status = done > 0 ? 'active_recovery' : 'rest';
        session = await updateSession(s.id, { status, finished_at: new Date().toISOString() });
        drawHeader();
        toast('Saved. Enjoy the calm 🌿');
        return;
      }

      if (done === 0) {
        msg.textContent = 'Nothing ticked yet. Tick at least one set (even 1 rep counts), or tap "Skip today".';
        return;
      }
      const status = done === list.length ? 'completed' : 'partial';
      const s = await ensureSession();
      session = await updateSession(s.id, {
        status, finished_at: new Date().toISOString(), notes: notesEl.value.trim(),
      });
      drawHeader();
      msg.textContent = status === 'completed'
        ? 'Workout complete. Lovely work 🌿'
        : `Saved as partly done (${done} of ${list.length}). Every bit counts 🌱`;
      toast(status === 'completed' ? 'Workout complete 🌿' : 'Saved 🌱');
    } catch (err) {
      console.error(err);
      msg.textContent = 'Couldn\'t save. Check your internet and try again.';
    } finally {
      finishBtn.disabled = false;
    }
  };

  const skipBtn = box.querySelector('#skip');
  if (skipBtn) skipBtn.onclick = async () => {
    try {
      await flushSaves();
      const s = await ensureSession();
      session = await updateSession(s.id, { status: 'skipped', finished_at: new Date().toISOString() });
      drawHeader();
      box.querySelector('#finish-msg').textContent = 'Marked as skipped. Rest is part of training too ☁️';
    } catch (err) { console.error(err); toast('Couldn\'t save. Please try again.'); }
  };

  drawList();
  drawHeader();
}

// ---------- A fresh, unsaved entry for a planned exercise ----------
function newEntry(ex) {
  return {
    exercise_id: ex.id, position: ex.position, name: ex.name, kind: ex.kind, per_side: ex.per_side,
    sets: ex.kind === 'cardio' ? [] : Array.from({ length: ex.sug_sets || 1 }, () => ({ value: null, done: false })),
    completed: false,
    activity: ex.default_activity || '', minutes: null, distance_km: null, intensity: '', notes: '',
  };
}

// ---------- One exercise card ----------
function cardHTML(item, i, readOnly) {
  const { ex, entry } = item;
  const dis = readOnly ? 'disabled' : '';
  const suggested = ex ? targetText(ex) : '';
  const historyLink = `#workout-exercise?name=${encodeURIComponent(entry.name)}`;

  let body;
  if (entry.kind === 'cardio') {
    body = `
      <div class="cardio-grid">
        <label class="field"><span>Activity</span>
          <select data-field="activity" ${dis}>
            ${[...new Set([entry.activity, ...ACTIVITIES].filter(Boolean))].map(a =>
              `<option ${a === entry.activity ? 'selected' : ''}>${esc(a)}</option>`).join('')}
          </select></label>
        <label class="field"><span>Minutes</span>
          <input type="number" data-field="minutes" min="0" max="${LIMITS.minutes}" step="0.5" inputmode="decimal"
            placeholder="${ex?.sug_value || ''}" value="${entry.minutes ?? ''}" ${dis} /></label>
        <label class="field"><span>Distance km <em class="muted">(optional)</em></span>
          <input type="number" data-field="distance_km" min="0" max="${LIMITS.distance}" step="0.1" inputmode="decimal"
            value="${entry.distance_km ?? ''}" ${dis} /></label>
        <label class="field"><span>Intensity <em class="muted">(optional)</em></span>
          <select data-field="intensity" ${dis}>
            ${INTENSITIES.map(v => `<option value="${v}" ${v === entry.intensity ? 'selected' : ''}>${v || '–'}</option>`).join('')}
          </select></label>
      </div>
      <label class="field" style="margin-top:.5rem"><span>Notes / pace <em class="muted">(optional)</em></span>
        <input type="text" data-field="notes" maxlength="500" placeholder="e.g. avg 18 km/h, felt easy" value="${esc(entry.notes || '')}" ${dis} /></label>`;
  } else {
    const unit = unitLabel(entry.kind, entry.per_side);
    body = `
      <div class="sets" role="table" aria-label="Sets for ${esc(entry.name)}">
        <div class="set-row head" role="row"><span>Set</span><span>Actual ${esc(unit)}</span><span>Done</span></div>
        ${entry.sets.map((s, k) => `
          <div class="set-row" role="row">
            <span>Set ${k + 1}</span>
            <input type="number" data-set="${k}" min="0" max="${entry.kind === 'time' ? LIMITS.time : LIMITS.reps}"
              inputmode="numeric" placeholder="${ex?.sug_value || ''}" value="${s.value ?? ''}"
              aria-label="Set ${k + 1} ${esc(unit)}" ${dis} />
            <button class="check" data-settick="${k}" aria-pressed="${!!s.done}" aria-label="Set ${k + 1} done" ${dis}><span class="circle">✓</span></button>
          </div>`).join('')}
      </div>
      ${readOnly ? '' : `
        <div class="row" style="margin-top:.4rem">
          <button class="btn btn-soft btn-small" data-addset>+ Add set</button>
          <button class="btn btn-ghost btn-small" data-removeset ${entry.sets.length <= 1 ? 'disabled' : ''}>− Remove set</button>
        </div>`}`;
  }

  return `
    <li class="card ex-card ${entry.completed ? 'is-done' : ''}" data-i="${i}">
      <div class="ex-head">
        <button class="check ex-check" aria-pressed="${!!entry.completed}" aria-label="${esc(entry.name)} done" ${dis}><span class="circle">✓</span></button>
        <div class="ex-title">
          <strong>${esc(entry.name)}</strong>
          <span class="todo-sub">
            ${suggested ? `<span>Suggested: ${esc(suggested)}</span>` : ''}
            ${entry.per_side ? '<span class="pill">per side</span>' : ''}
            ${ex?.optional ? '<span>optional</span>' : ''}
            ${!ex ? '<span>no longer in plan</span>' : ''}
          </span>
        </div>
        <a class="small ex-hist" href="${historyLink}">History ›</a>
      </div>
      ${body}
    </li>`;
}
