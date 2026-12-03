// =====================================================================
//  db.js – everything that talks to the Supabase database
//  ---------------------------------------------------------------------
//  Every function here is "async": it waits for the internet, then
//  returns data. If something goes wrong it throws an error, which the
//  screens catch and show as a gentle message.
// =====================================================================

import { SUPABASE_URL, SUPABASE_ANON_KEY } from './config.js';

/** True when config.js has real keys (not the placeholder text) */
export function isConfigured() {
  return SUPABASE_URL.startsWith('https://') && !SUPABASE_ANON_KEY.startsWith('PASTE_');
}

// The Supabase library is loaded in index.html and creates "window.supabase".
// We only connect when the keys are filled in (otherwise it would crash).
export const sb = isConfigured()
  ? window.supabase.createClient(SUPABASE_URL, SUPABASE_ANON_KEY)
  : null;

// Small helper: Supabase returns { data, error }. We turn errors into throws.
function check({ data, error }) {
  if (error) throw error;
  return data;
}

// ---------- LOGIN ----------------------------------------------------
export const auth = {
  getSession: async () => check(await sb.auth.getSession()).session,
  signIn: async (email, password) => check(await sb.auth.signInWithPassword({ email, password })),
  signUp: async (email, password) => check(await sb.auth.signUp({
    email,
    password,
    // After clicking the link in the confirmation email, come back to this site
    options: { emailRedirectTo: window.location.origin },
  })),
  signOut: async () => check(await sb.auth.signOut()),
  onChange: (callback) => sb.auth.onAuthStateChange((_event, session) => callback(session)),
};

// ---------- TASKS ----------------------------------------------------

/** All tasks (active and archived), oldest first */
export async function getTasks() {
  return check(await sb.from('tasks').select('*').order('created_at', { ascending: true }));
}

/** Add a task. "task" = { name, category, frequency, weekdays } */
export async function addTask(task) {
  return check(await sb.from('tasks').insert(task).select().single());
}

/** Change some fields of a task, e.g. updateTask(id, { archived: true }) */
export async function updateTask(id, fields) {
  return check(await sb.from('tasks').update(fields).eq('id', id).select().single());
}

// ---------- RECORDS (your progress) -----------------------------------

/** Records between two days (both "YYYY-MM-DD", both included) */
export async function getRecords(fromISO, toISO) {
  return check(await sb.from('records').select('*')
    .gte('day', fromISO).lte('day', toISO));
}

/** Every record you have ever saved (used for streaks and CSV export) */
export async function getAllRecords() {
  // Supabase returns max 1000 rows per request, so we fetch in pages.
  const pageSize = 1000;
  let from = 0;
  let all = [];
  while (true) {
    const page = check(await sb.from('records').select('*')
      .order('day', { ascending: true })
      .range(from, from + pageSize - 1));
    all = all.concat(page);
    if (page.length < pageSize) break;
    from += pageSize;
  }
  return all;
}

/**
 * Save the record for one task on one day.
 * "upsert" = insert a new row, OR update the existing one for that task+day.
 */
export async function saveRecord({ task_id, day, done, note, minutes }) {
  return check(await sb.from('records')
    .upsert(
      { task_id, day, done, note, minutes, updated_at: new Date().toISOString() },
      { onConflict: 'task_id,day' },
    )
    .select().single());
}

// ---------- FIRST-TIME SAMPLE TASKS ------------------------------------

/** If you have no tasks at all yet, add a few friendly examples. */
export async function addSampleTasksIfEmpty() {
  const existing = check(await sb.from('tasks').select('id').limit(1));
  if (existing.length > 0) return false;
  const samples = [
    { name: 'Walk 20 minutes',          category: 'Health',   frequency: 'daily',    weekdays: [] },
    { name: 'Read 10 pages',            category: 'Learning', frequency: 'daily',    weekdays: [] },
    { name: 'Review today\'s expenses', category: 'Money',    frequency: 'daily',    weekdays: [] },
    { name: 'Learn one new SAP topic',  category: 'Career',   frequency: 'weekdays', weekdays: [1, 2, 3, 4, 5] },
    { name: 'Something just for fun',   category: 'Fun',      frequency: 'weekdays', weekdays: [6, 0] },
  ];
  check(await sb.from('tasks').insert(samples));
  return true;
}
