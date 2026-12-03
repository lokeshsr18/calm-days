// =====================================================================
//  views/tasks.js – the TASKS screen: add, edit, archive, restore
//  ---------------------------------------------------------------------
//  "Archive" hides a task from Today but KEEPS all its history.
//  You can restore it at any time from the "Archived" list.
// =====================================================================

import { addTask, updateTask } from '../db.js';
import { state, refreshTasks, taskById } from '../state.js';
import { esc, CATEGORIES, CATEGORY_EMOJI, WEEKDAYS, frequencyLabel, toast } from '../utils.js';

export async function renderTasks(box) {
  // "form" holds what you are typing. editingId = null means "adding new".
  let editingId = null;
  let form = blankForm();

  draw();

  // Draw (or re-draw) the whole screen
  function draw() {
    const active = state.tasks.filter(t => !t.archived)
      .sort((a, b) => CATEGORIES.indexOf(a.category) - CATEGORIES.indexOf(b.category));
    const archived = state.tasks.filter(t => t.archived);

    box.innerHTML = `
      <div class="page-head">
        <h1>Your tasks</h1>
        <p class="muted">Keep the list small and kind. You can always change it.</p>
      </div>

      <form class="card stack" id="task-form">
        <h2>${editingId ? 'Edit task' : 'Add a task'}</h2>

        <label class="field">
          <span>Name</span>
          <input type="text" id="name" maxlength="80" required placeholder="e.g. Stretch for 10 minutes" value="${esc(form.name)}" />
        </label>

        <div class="field">
          <span>Category</span>
          <div class="chips" role="group" aria-label="Category">
            ${CATEGORIES.map(c => `
              <button type="button" class="chip" data-cat="${c}" aria-pressed="${form.category === c}">
                ${CATEGORY_EMOJI[c]} ${c}
              </button>`).join('')}
          </div>
        </div>

        <div class="field">
          <span>How often</span>
          <div class="chips" role="group" aria-label="How often">
            <button type="button" class="chip" data-freq="daily" aria-pressed="${form.frequency === 'daily'}">Every day</button>
            <button type="button" class="chip" data-freq="weekdays" aria-pressed="${form.frequency === 'weekdays'}">Certain days</button>
          </div>
        </div>

        <div class="field" ${form.frequency === 'weekdays' ? '' : 'hidden'}>
          <span>Which days</span>
          <div class="chips" role="group" aria-label="Which days">
            ${WEEKDAYS.map(w => `
              <button type="button" class="chip" data-day="${w.n}" aria-pressed="${form.weekdays.includes(w.n)}">${w.short}</button>`).join('')}
          </div>
        </div>

        <p class="form-message" id="form-msg"></p>
        <div class="row">
          <button type="submit" class="btn btn-primary">${editingId ? 'Save changes' : 'Add task'}</button>
          ${editingId ? '<button type="button" class="btn btn-ghost" id="cancel">Cancel</button>' : ''}
        </div>
      </form>

      <section class="section">
        <h2>Active (${active.length})</h2>
        ${active.length ? '' : '<p class="muted">No active tasks yet. Add one above 🌱</p>'}
        <ul class="task-list">
          ${active.map(t => itemHTML(t, false)).join('')}
        </ul>
      </section>

      ${archived.length ? `
        <section class="section">
          <details class="archived">
            <summary>Archived (${archived.length})</summary>
            <ul class="task-list archived-list">
              ${archived.map(t => itemHTML(t, true)).join('')}
            </ul>
          </details>
        </section>` : ''}
    `;

    wireUp();
  }

  // Connect buttons to actions
  function wireUp() {
    const formEl = box.querySelector('#task-form');
    const nameEl = box.querySelector('#name');
    nameEl.addEventListener('input', () => { form.name = nameEl.value; });

    // Choosing category / frequency / days just updates "form" and redraws
    box.querySelectorAll('[data-cat]').forEach(b => b.onclick = () => {
      form.category = b.dataset.cat; draw();
    });
    box.querySelectorAll('[data-freq]').forEach(b => b.onclick = () => {
      form.frequency = b.dataset.freq; draw();
    });
    box.querySelectorAll('[data-day]').forEach(b => b.onclick = () => {
      const n = Number(b.dataset.day);
      form.weekdays = form.weekdays.includes(n)
        ? form.weekdays.filter(d => d !== n)
        : [...form.weekdays, n];
      draw();
    });

    const cancel = box.querySelector('#cancel');
    if (cancel) cancel.onclick = () => { editingId = null; form = blankForm(); draw(); };

    // Save (add or edit)
    formEl.addEventListener('submit', async (e) => {
      e.preventDefault();
      const msg = box.querySelector('#form-msg');
      const name = form.name.trim();
      if (!name) { msg.textContent = 'Please give your task a name.'; return; }
      if (form.frequency === 'weekdays' && form.weekdays.length === 0) {
        msg.textContent = 'Please pick at least one day.'; return;
      }
      const data = {
        name,
        category: form.category,
        frequency: form.frequency,
        weekdays: form.frequency === 'weekdays' ? [...form.weekdays].sort() : [],
      };
      formEl.querySelector('[type="submit"]').disabled = true;
      try {
        if (editingId) await updateTask(editingId, data);
        else await addTask(data);
        toast(editingId ? 'Task updated 🌿' : 'Task added 🌱');
        editingId = null;
        form = blankForm();
        await refreshTasks();
        draw();
      } catch (err) {
        console.error(err);
        msg.textContent = 'Couldn\'t save. Check your internet and try again.';
        formEl.querySelector('[type="submit"]').disabled = false;
      }
    });

    // Edit / Archive / Restore buttons on each task
    box.querySelectorAll('[data-action]').forEach(b => b.onclick = async () => {
      const task = taskById(b.dataset.id);
      if (!task) return;

      if (b.dataset.action === 'edit') {
        editingId = task.id;
        form = { name: task.name, category: task.category, frequency: task.frequency, weekdays: [...(task.weekdays || [])] };
        draw();
        box.querySelector('#name').focus();
        window.scrollTo({ top: 0, behavior: 'smooth' });
        return;
      }

      const archive = b.dataset.action === 'archive';
      b.disabled = true;
      try {
        await updateTask(task.id, { archived: archive });
        await refreshTasks();
        toast(archive ? 'Archived. Your history is kept 🌿' : 'Welcome back 🌱');
        draw();
      } catch (err) {
        console.error(err);
        toast('Couldn\'t update. Please try again.');
        b.disabled = false;
      }
    });
  }
}

function blankForm() {
  return { name: '', category: 'Health', frequency: 'daily', weekdays: [] };
}

function itemHTML(task, isArchived) {
  return `
    <li class="card manage-item">
      <div class="task-title">
        <strong>${esc(task.name)}</strong>
        <span class="tag">${CATEGORY_EMOJI[task.category] || ''} ${esc(task.category)}</span>
        <span class="small muted">· ${esc(frequencyLabel(task))}</span>
      </div>
      ${isArchived
        ? `<button class="btn btn-soft btn-small" data-action="restore" data-id="${task.id}">Restore</button>`
        : `<button class="btn btn-soft btn-small" data-action="edit" data-id="${task.id}">Edit</button>
           <button class="btn btn-ghost btn-small" data-action="archive" data-id="${task.id}">Archive</button>`}
    </li>`;
}
