// =====================================================================
//  state.js – data shared by all screens while the app is open
// =====================================================================

import { getTasks } from './db.js';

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
