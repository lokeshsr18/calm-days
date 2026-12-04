// =====================================================================
//  state.js – data shared by all screens while the app is open
// =====================================================================

import { getTasks, getRecords } from './db.js';
import { todayISO, isScheduled } from './utils.js';

export const state = {
  user: null,   // the logged-in user (has .email and .id)
  tasks: [],    // all your tasks, active and archived
};

/** Reload the task list from the database */
export async function refreshTasks() {
  state.tasks = await getTasks();
  return state.tasks;
}

/** Only tasks that are not archived */
export function activeTasks() {
  return state.tasks.filter(t => !t.archived);
}

/** Find one task by id */
export function taskById(id) {
  return state.tasks.find(t => t.id === id);
}

/**
 * The little numbers in the sidebar:
 *  My Day = tasks still open today, Tasks = active tasks.
 * Pass todayRecords if you already have them (saves a trip to the database).
 */
export async function updateCounts(todayRecords) {
  const today = todayISO();
  try {
    const records = todayRecords || await getRecords(today, today);
    const doneIds = new Set(records.filter(r => r.done).map(r => r.task_id));
    const open = activeTasks().filter(t => isScheduled(t, today) && !doneIds.has(t.id)).length;
    setCount('count-today', open);
  } catch { /* not important if it fails */ }
  setCount('count-tasks', activeTasks().length);
}

function setCount(id, n) {
  const el = document.getElementById(id);
  if (el) el.textContent = n > 0 ? n : '';
}
