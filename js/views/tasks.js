// =====================================================================
//  views/tasks.js – the TASKS screen
//  ---------------------------------------------------------------------
//  • "Add a task" bar at the top (name + category, Enter to add)
//  • Tasks grouped by category; click one to edit it in the side panel
//  • "Archive" hides a task from My Day but KEEPS all its history.
//    Archived tasks can be restored from the "Archived" section.
// =====================================================================

import { addTask, updateTask } from '../db.js';
import { state, refreshTasks, taskById, updateCounts } from '../state.js';
import { openPanel, closePanel } from '../panel.js';
import { esc, CATEGORIES, CATEGORY_EMOJI, WEEKDAYS, frequencyLabel, toast } from '../utils.js';

let showArchived = false;

export async function renderTasks(box, params) {
  let selectedId = null;

  box.innerHTML = `
    <div class="page-head">
      <h1><span aria-hidden="true">📋</span> Tasks</h1>
      <p class="subtitle">Keep the list small and kind. Click a task to change it.</p>
    </div>

    <form class="add-bar" id="add" autocomplete="off">
      <span class="plus" aria-hidden="true">+</span>
      <input type="text" id="add-name" maxlength="80" placeholder="Add a task" aria-label="Add a task" />
      <select id="add-cat" aria-label="Category">
        ${CATEGORIES.map(c => `<option value="${c}" ${c === 'Health' ? 'selected' : ''}>${CATEGORY_EMOJI[c]} ${c}</option>`).join('')}
      </select>
      <button class="btn btn-primary" type="submit" id="add-btn" hidden>Add</button>
    </form>

    <div id="lists"></div>`;

  const listsEl = box.querySelector('#lists');

  // ---------- Draw the grouped lists ----------
  function drawLists() {
    const active = state.tasks.filter(t => !t.archived);
    const archived = state.tasks.filter(t => t.archived);

    const groups = CATEGORIES
      .map(cat => ({ cat, items: active.filter(t => t.category === cat) }))
      .filter(g => g.items.length);

    listsEl.innerHTML = `
      ${active.length === 0 ? '<div class="card empty"><div class="big">🌱</div><p>No active tasks yet. Add one above.</p></div>' : ''}
      ${groups.map(g => `
        <h3 class="group-title">${CATEGORY_EMOJI[g.cat]} ${g.cat} <span class="muted small">${g.items.length}</span></h3>
        <ul class="todo-list">${g.items.map(t => rowHTML(t, t.id === selectedId)).join('')}</ul>
      `).join('')}
      ${archived.length ? `
        <button class="completed-toggle" id="arch-toggle" aria-expanded="${showArchived}">
          <span class="arrow" aria-hidden="true">⌄</span> Archived <span class="muted">${archived.length}</span>
        </button>
        <ul class="todo-list" ${showArchived ? '' : 'hidden'}>
          ${archived.map(t => rowHTML(t, t.id === selectedId)).join('')}
        </ul>` : ''}`;
  }

  // ---------- Clicks on the lists ----------
  listsEl.onclick = (e) => {
    if (e.target.closest('#arch-toggle')) { showArchived = !showArchived; drawLists(); return; }
    const row = e.target.closest('.todo');
    if (row) openEditor(row.dataset.id);
  };

  // ---------- Add bar ----------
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
      const created = await addTask({ name, category: box.querySelector('#add-cat').value, frequency: 'daily', weekdays: [] });
      await refreshTasks();
      updateCounts();
      nameInput.value = '';
      addBtn.hidden = true;
      toast('Task added 🌱');
      drawLists();
      openEditor(created.id); // so you can pick the days straight away
    } catch (err) {
      console.error(err);
      toast('Couldn\'t add. Check your internet and try again.');
    } finally {
      addBtn.disabled = false;
    }
  });

  // ---------- Side panel: edit one task ----------
  function openEditor(taskId) {
    const task = taskById(taskId);
    if (!task) return;
    closePanel();
    selectedId = taskId;
    drawLists();

    // "form" holds the choices while you edit
    const form = {
      name: task.name, category: task.category,
      frequency: task.frequency, weekdays: [...(task.weekdays || [])],
    };

    const body = document.createElement('div');

    const draw = () => {
      body.innerHTML = `
        <div class="panel-block">
          <label class="field">
            <span>Name</span>
            <input type="text" id="e-name" maxlength="80" value="${esc(form.name)}" />
          </label>
        </div>
        <div class="panel-block">
          <div class="field"><span>Category</span>
            <div class="chips">
              ${CATEGORIES.map(c => `<button type="button" class="chip" data-cat="${c}" aria-pressed="${form.category === c}">${CATEGORY_EMOJI[c]} ${c}</button>`).join('')}
            </div>
          </div>
        </div>
        <div class="panel-block">
          <div class="field"><span>How often</span>
            <div class="chips">
              <button type="button" class="chip" data-freq="daily" aria-pressed="${form.frequency === 'daily'}">Every day</button>
              <button type="button" class="chip" data-freq="weekdays" aria-pressed="${form.frequency === 'weekdays'}">Certain days</button>
            </div>
          </div>
          <div class="chips" style="margin-top:.6rem" ${form.frequency === 'weekdays' ? '' : 'hidden'}>
            ${WEEKDAYS.map(w => `<button type="button" class="chip" data-day="${w.n}" aria-pressed="${form.weekdays.includes(w.n)}">${w.short}</button>`).join('')}
          </div>
        </div>
        <p class="form-message" id="e-msg"></p>
        <div class="panel-foot">
          <button class="btn btn-primary" id="e-save">Save</button>
          <span class="spacer"></span>
          ${task.archived
            ? '<button class="btn btn-outline" id="e-archive">Restore</button>'
            : '<button class="btn btn-outline" id="e-archive">Archive</button>'}
        </div>
        <p class="panel-hint">${task.archived
          ? 'Restoring brings it back to My Day.'
          : 'Archiving hides it from My Day. Its history is kept.'}</p>`;

      body.querySelector('#e-name').oninput = (e) => { form.name = e.target.value; };
      body.querySelectorAll('[data-cat]').forEach(b => b.onclick = () => { form.category = b.dataset.cat; draw(); });
      body.querySelectorAll('[data-freq]').forEach(b => b.onclick = () => { form.frequency = b.dataset.freq; draw(); });
      body.querySelectorAll('[data-day]').forEach(b => b.onclick = () => {
        const n = Number(b.dataset.day);
        form.weekdays = form.weekdays.includes(n) ? form.weekdays.filter(d => d !== n) : [...form.weekdays, n];
        draw();
      });

      // Save
      body.querySelector('#e-save').onclick = async (e) => {
        const msg = body.querySelector('#e-msg');
        const name = form.name.trim();
        if (!name) { msg.textContent = 'Please give your task a name.'; return; }
        if (form.frequency === 'weekdays' && form.weekdays.length === 0) { msg.textContent = 'Please pick at least one day.'; return; }
        e.target.disabled = true;
        try {
          await updateTask(task.id, {
            name, category: form.category, frequency: form.frequency,
            weekdays: form.frequency === 'weekdays' ? [...form.weekdays].sort() : [],
          });
          await refreshTasks();
          updateCounts();
          toast('Task updated 🌿');
          closePanel();
        } catch (err) {
          console.error(err);
          msg.textContent = 'Couldn\'t save. Check your internet and try again.';
          e.target.disabled = false;
        }
      };

      // Archive / restore
      body.querySelector('#e-archive').onclick = async (e) => {
        e.target.disabled = true;
        try {
          await updateTask(task.id, { archived: !task.archived });
          await refreshTasks();
          updateCounts();
          toast(task.archived ? 'Welcome back 🌱' : 'Archived. Your history is kept 🌿');
          closePanel();
        } catch (err) {
          console.error(err);
          toast('Couldn\'t update. Please try again.');
          e.target.disabled = false;
        }
      };
    };

    draw();
    openPanel(task.archived ? 'Archived task' : 'Edit task', body, {
      onClose: () => {
        selectedId = null;
        if (listsEl.isConnected) drawLists();
      },
    });
  }

  drawLists();

  // Opened from My Day's "Edit task" button: #tasks?edit=<id>
  const editId = params?.get('edit');
  if (editId) openEditor(editId);
}

function rowHTML(task, selected) {
  return `
    <li class="todo ${selected ? 'selected' : ''}" data-id="${task.id}">
      <span class="dot" aria-hidden="true">${CATEGORY_EMOJI[task.category] || '•'}</span>
      <button class="todo-body" aria-label="Edit ${esc(task.name)}">
        <span class="todo-title">${esc(task.name)}</span>
        <span class="todo-sub"><span>${esc(frequencyLabel(task))}</span></span>
      </button>
      <span class="chev" aria-hidden="true">›</span>
    </li>`;
}
