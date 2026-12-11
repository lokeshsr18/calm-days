// =====================================================================
//  workout/plan.js – EDIT YOUR WEEKLY PLAN (#workout-plan?wd=1)
//  ---------------------------------------------------------------------
//  Pick a weekday, then:
//   • rename it, set its focus (strength / cardio / recovery) and a tip
//   • add, edit, reorder or remove exercises and their SUGGESTED targets
//  Removing an exercise only takes it out of the plan. Everything you
//  recorded for it before stays in your history.
// =====================================================================

import { getPlan, seedPlanIfEmpty, savePlanDay, addExercise, updateExercise } from './wdb.js';
import { DAY_NAMES, DAY_SHORT, WEEK_ORDER, ACTIVITIES, LIMITS, FOCUS_ICON, targetText, cleanNumber, guidanceHTML } from './common.js';
import { openPanel, closePanel } from '../panel.js';
import { esc, toast } from '../utils.js';

export async function renderWorkoutPlan(box, params) {
  let wd = Number(params.get('wd'));
  if (!(wd >= 0 && wd <= 6) || params.get('wd') === null) wd = new Date().getDay();

  box.innerHTML = '<p class="muted" style="padding:2rem 0">Loading plan…</p>';
  await seedPlanIfEmpty();
  let plan = await getPlan();

  async function reload() {
    plan = await getPlan();
    draw();
  }

  function draw() {
    const day = plan.days.get(wd) || { name: DAY_NAMES[wd], focus: 'strength', intensity: '' };
    const list = plan.exercises.filter(e => e.weekday === wd);

    box.innerHTML = `
      <div class="page-head">
        <a class="back-link" href="#workout">‹ Workout</a>
        <h1><span aria-hidden="true">✏️</span> Edit plan</h1>
        <p class="subtitle">Targets are only suggestions. In a workout you always enter what you actually did.</p>
      </div>

      <div class="chips" role="tablist" aria-label="Weekday">
        ${WEEK_ORDER.map(n => `<a class="chip" role="tab" href="#workout-plan?wd=${n}" aria-pressed="${n === wd}">${DAY_SHORT[n]}</a>`).join('')}
      </div>

      <form class="card stack section" id="day-form">
        <h2>${FOCUS_ICON[day.focus] || ''} ${DAY_NAMES[wd]}</h2>
        <label class="field"><span>Workout name</span>
          <input type="text" id="d-name" maxlength="80" required value="${esc(day.name)}" /></label>
        <label class="field"><span>Focus</span>
          <select id="d-focus">
            <option value="strength" ${day.focus === 'strength' ? 'selected' : ''}>💪 Strength</option>
            <option value="cardio" ${day.focus === 'cardio' ? 'selected' : ''}>🚴 Cardio</option>
            <option value="recovery" ${day.focus === 'recovery' ? 'selected' : ''}>🧘 Recovery (no mandatory workout)</option>
          </select></label>
        <label class="field"><span>Intensity / tip <em class="muted">(optional)</em></span>
          <input type="text" id="d-int" maxlength="200" value="${esc(day.intensity || '')}" placeholder="e.g. Moderate, steady pace" /></label>
        <div><button class="btn btn-primary btn-small" type="submit">Save day</button></div>
      </form>

      <div class="row section">
        <h3 style="margin:0">Exercises (${list.length})</h3>
        <span class="spacer"></span>
        <button class="btn btn-soft btn-small" id="add-ex">+ Add exercise</button>
      </div>
      <ul class="todo-list" id="ex-list" style="margin-top:.5rem">
        ${list.map((ex, i) => `
          <li class="todo" data-id="${ex.id}">
            <span class="dot" aria-hidden="true">${ex.kind === 'cardio' ? '🚴' : ex.kind === 'time' ? '⏱️' : '💪'}</span>
            <button class="todo-body" data-edit="${ex.id}" aria-label="Edit ${esc(ex.name)}">
              <span class="todo-title">${esc(ex.name)}</span>
              <span class="todo-sub"><span>${esc(targetText(ex))}</span>${ex.optional ? '<span>optional</span>' : ''}</span>
            </button>
            <button class="icon-btn" data-move="-1" aria-label="Move up" ${i === 0 ? 'disabled' : ''}>↑</button>
            <button class="icon-btn" data-move="1" aria-label="Move down" ${i === list.length - 1 ? 'disabled' : ''}>↓</button>
          </li>`).join('') || '<li class="card empty">No exercises on this day yet.</li>'}
      </ul>

      <details class="card section guide">
        <summary><strong>8-week guide</strong></summary>
        <div style="margin-top:.6rem">${guidanceHTML(1, { table: true }).replace(/<p[\s\S]*?<\/p>/, '')}</div>
      </details>
    `;

    // Save the weekday details
    box.querySelector('#day-form').onsubmit = async (e) => {
      e.preventDefault();
      const name = box.querySelector('#d-name').value.trim();
      if (!name) { toast('Please give the day a name'); return; }
      try {
        await savePlanDay(wd, {
          name, focus: box.querySelector('#d-focus').value, intensity: box.querySelector('#d-int').value.trim(),
        });
        toast('Day saved 🌿');
        await reload();
      } catch (err) { console.error(err); toast('Couldn\'t save. Please try again.'); }
    };

    box.querySelector('#add-ex').onclick = () => openEditor(null, list.length);

    box.querySelector('#ex-list').onclick = async (e) => {
      const edit = e.target.closest('[data-edit]');
      if (edit) { openEditor(plan.exercises.find(x => x.id === edit.dataset.edit)); return; }
      const move = e.target.closest('[data-move]');
      if (move) {
        const id = move.closest('[data-id]').dataset.id;
        const idx = list.findIndex(x => x.id === id);
        const other = list[idx + Number(move.dataset.move)];
        if (!other) return;
        try {
          // swap positions (use index numbers so the order is always clean)
          await Promise.all([
            updateExercise(id, { position: idx + Number(move.dataset.move) }),
            updateExercise(other.id, { position: idx }),
          ]);
          await reload();
        } catch (err) { console.error(err); toast('Couldn\'t reorder. Please try again.'); }
      }
    };
  }

  // ---------- Side panel: add or edit one exercise ----------
  function openEditor(ex, nextPosition = 0) {
    closePanel();
    const f = ex ? { ...ex } : {
      name: '', kind: 'reps', per_side: false, sug_sets: 2, sug_value: 10, sug_value_max: null,
      default_activity: 'Cycling', optional: false,
    };

    const body = document.createElement('div');
    const drawForm = () => {
      const cardio = f.kind === 'cardio';
      body.innerHTML = `
        <div class="panel-block stack">
          <label class="field"><span>Name</span>
            <input type="text" id="x-name" maxlength="80" value="${esc(f.name)}" placeholder="e.g. Step-ups" /></label>
          <div class="field"><span>Type</span>
            <div class="chips">
              <button type="button" class="chip" data-kind="reps" aria-pressed="${f.kind === 'reps'}">💪 Reps</button>
              <button type="button" class="chip" data-kind="time" aria-pressed="${f.kind === 'time'}">⏱️ Seconds (hold)</button>
              <button type="button" class="chip" data-kind="cardio" aria-pressed="${f.kind === 'cardio'}">🚴 Minutes (cardio)</button>
            </div></div>
        </div>
        <div class="panel-block stack">
          ${cardio ? `
            <div class="two-col">
              <label class="field"><span>Suggested minutes</span>
                <input type="number" id="x-val" min="1" max="${LIMITS.minutes}" value="${f.sug_value ?? ''}" /></label>
              <label class="field"><span>Up to <em class="muted">(optional)</em></span>
                <input type="number" id="x-max" min="1" max="${LIMITS.minutes}" value="${f.sug_value_max ?? ''}" /></label>
            </div>
            <label class="field"><span>Usual activity</span>
              <select id="x-act">${[...new Set([f.default_activity, ...ACTIVITIES].filter(Boolean))].map(a =>
                `<option ${a === f.default_activity ? 'selected' : ''}>${esc(a)}</option>`).join('')}</select></label>
          ` : `
            <div class="two-col">
              <label class="field"><span>Suggested sets</span>
                <input type="number" id="x-sets" min="1" max="${LIMITS.sets}" value="${f.sug_sets ?? ''}" /></label>
              <label class="field"><span>Suggested ${f.kind === 'time' ? 'seconds' : 'reps'}</span>
                <input type="number" id="x-val" min="1" max="${f.kind === 'time' ? LIMITS.time : LIMITS.reps}" value="${f.sug_value ?? ''}" /></label>
            </div>
            <label class="checkline"><input type="checkbox" id="x-side" ${f.per_side ? 'checked' : ''} /> Per side / per leg (e.g. lunges, bird dogs)</label>
          `}
          <label class="checkline"><input type="checkbox" id="x-opt" ${f.optional ? 'checked' : ''} /> Optional (not needed to complete the day)</label>
        </div>
        <p class="form-message" id="x-msg"></p>
        <div class="panel-foot">
          <button class="btn btn-primary" id="x-save">${ex ? 'Save' : 'Add exercise'}</button>
          <span class="spacer"></span>
          ${ex ? '<button class="btn btn-outline" id="x-remove">Remove from plan</button>' : ''}
        </div>
        ${ex ? '<p class="panel-hint">Removing keeps everything you already recorded.</p>' : ''}`;

      // remember what was typed before redrawing
      const keep = () => {
        f.name = body.querySelector('#x-name').value;
        const val = body.querySelector('#x-val'); if (val) f.sug_value = val.value === '' ? null : Number(val.value);
        const sets = body.querySelector('#x-sets'); if (sets) f.sug_sets = sets.value === '' ? null : Number(sets.value);
        const max = body.querySelector('#x-max'); if (max) f.sug_value_max = max.value === '' ? null : Number(max.value);
        const act = body.querySelector('#x-act'); if (act) f.default_activity = act.value;
        const side = body.querySelector('#x-side'); if (side) f.per_side = side.checked;
        f.optional = body.querySelector('#x-opt').checked;
      };
      body.querySelectorAll('[data-kind]').forEach(b => b.onclick = () => {
        keep();
        f.kind = b.dataset.kind;
        if (f.kind === 'cardio') { f.per_side = false; f.sug_sets = null; }
        else if (!f.sug_sets) f.sug_sets = 2;
        drawForm();
      });

      body.querySelector('#x-save').onclick = async (e) => {
        keep();
        const msg = body.querySelector('#x-msg');
        const name = f.name.trim();
        if (!name) { msg.textContent = 'Please give the exercise a name.'; return; }
        const maxVal = f.kind === 'time' ? LIMITS.time : f.kind === 'cardio' ? LIMITS.minutes : LIMITS.reps;
        const row = {
          name, kind: f.kind,
          per_side: f.kind !== 'cardio' && !!f.per_side,
          sug_sets: f.kind === 'cardio' ? null : cleanNumber(f.sug_sets, LIMITS.sets) || null,
          sug_value: cleanNumber(f.sug_value, maxVal) || null,
          sug_value_max: f.kind === 'cardio' ? (cleanNumber(f.sug_value_max, LIMITS.minutes) || null) : null,
          default_activity: f.kind === 'cardio' ? (f.default_activity || '') : '',
          optional: !!f.optional,
        };
        if (row.sug_value_max && row.sug_value && row.sug_value_max < row.sug_value) {
          msg.textContent = '"Up to" should be more than the suggested minutes.'; return;
        }
        e.target.disabled = true;
        try {
          if (ex) await updateExercise(ex.id, row);
          else await addExercise({ ...row, weekday: wd, position: nextPosition });
          toast(ex ? 'Exercise updated 🌿' : 'Exercise added 🌱');
          closePanel();
          await reload();
        } catch (err) {
          console.error(err);
          msg.textContent = 'Couldn\'t save. Check your internet and try again.';
          e.target.disabled = false;
        }
      };

      const remove = body.querySelector('#x-remove');
      if (remove) remove.onclick = async () => {
        remove.disabled = true;
        try {
          await updateExercise(ex.id, { archived: true });
          toast('Removed from the plan. History is kept 🌿');
          closePanel();
          await reload();
        } catch (err) { console.error(err); toast('Couldn\'t remove. Please try again.'); remove.disabled = false; }
      };
    };

    drawForm();
    openPanel(ex ? 'Edit exercise' : `Add to ${DAY_NAMES[wd]}`, body);
  }

  draw();
}
