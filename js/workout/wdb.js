// =====================================================================
//  workout/wdb.js – everything the Workout Tracker saves or loads
//  ---------------------------------------------------------------------
//  Uses the same Supabase connection as the rest of the app, but only
//  the four workout_* tables (see supabase/workout.sql). Your daily
//  tasks and records are never touched from here.
// =====================================================================

import { sb } from '../db.js';
import { state } from '../state.js';
import { SEED_DAYS } from './plan-seed.js';

function check({ data, error }) {
  if (error) throw error;
  return data;
}

// ---------- THE PLAN -----------------------------------------------------

/** { days: Map(weekday -> day row), exercises: [active exercises, in order] } */
export async function getPlan() {
  const [days, exercises] = await Promise.all([
    sb.from('workout_days').select('*').then(check),
    sb.from('workout_exercises').select('*').eq('archived', false)
      .order('weekday', { ascending: true }).order('position', { ascending: true }).then(check),
  ]);
  return { days: new Map(days.map(d => [d.weekday, d])), exercises };
}

/** All exercises ever (archived too) – used for history */
export async function getAllExercises() {
  return check(await sb.from('workout_exercises').select('*').order('position', { ascending: true }));
}

/** The first time you open Workout, fill in the weekly plan. Returns true if it did. */
export async function seedPlanIfEmpty() {
  const existing = check(await sb.from('workout_days').select('weekday').limit(1));
  if (existing.length) return false;

  const dayRows = SEED_DAYS.map(d => ({
    user_id: state.user.id, weekday: d.weekday, name: d.name, focus: d.focus, intensity: d.intensity,
  }));
  check(await sb.from('workout_days').insert(dayRows));

  const exRows = [];
  for (const d of SEED_DAYS) {
    d.exercises.forEach((e, i) => exRows.push({
      weekday: d.weekday, position: i,
      name: e.name, kind: e.kind, per_side: !!e.per_side,
      sug_sets: e.sets ?? null, sug_value: e.value ?? null, sug_value_max: e.max ?? null,
      default_activity: e.activity || '', optional: !!e.optional,
    }));
  }
  check(await sb.from('workout_exercises').insert(exRows));
  return true;
}

/** Change a weekday's name / focus / intensity */
export async function savePlanDay(weekday, fields) {
  return check(await sb.from('workout_days')
    .upsert({ user_id: state.user.id, weekday, ...fields }, { onConflict: 'user_id,weekday' })
    .select().single());
}

export async function addExercise(fields) {
  return check(await sb.from('workout_exercises').insert(fields).select().single());
}

export async function updateExercise(id, fields) {
  return check(await sb.from('workout_exercises').update(fields).eq('id', id).select().single());
}

// ---------- SESSIONS -------------------------------------------------------

/** The session for one date, or null if you haven't started one */
export async function getSessionByDay(iso) {
  return check(await sb.from('workout_sessions').select('*').eq('day', iso).maybeSingle());
}

/** Sessions between two dates (both "YYYY-MM-DD") */
export async function getSessions(fromISO, toISO) {
  return check(await sb.from('workout_sessions').select('*')
    .gte('day', fromISO).lte('day', toISO).order('day', { ascending: true }));
}

/** The date of your very first session (for the 8-week guide), or null */
export async function getFirstSessionDay() {
  const rows = check(await sb.from('workout_sessions').select('day').order('day', { ascending: true }).limit(1));
  return rows[0]?.day || null;
}

/** Every session (newest last) */
export async function getAllSessions() {
  return pagedSelect('workout_sessions', 'day');
}

export async function createSession(fields) {
  return check(await sb.from('workout_sessions').insert(fields).select().single());
}

export async function updateSession(id, fields) {
  return check(await sb.from('workout_sessions').update(fields).eq('id', id).select().single());
}

// ---------- ENTRIES (what you did per exercise) ------------------------------

export async function getEntriesForSession(sessionId) {
  return check(await sb.from('workout_entries').select('*')
    .eq('session_id', sessionId).order('position', { ascending: true }));
}

/** Every entry you have saved (for charts, history and CSV) */
export async function getAllEntries() {
  return pagedSelect('workout_entries', 'updated_at');
}

/** Save one exercise's result. Insert the first time, update afterwards. */
export async function saveEntry(entry) {
  const row = { ...entry, updated_at: new Date().toISOString() };
  delete row.user_id;
  if (row.id) {
    const id = row.id;
    delete row.id;
    return check(await sb.from('workout_entries').update(row).eq('id', id).select().single());
  }
  return check(await sb.from('workout_entries')
    .upsert(row, { onConflict: 'session_id,exercise_id' }).select().single());
}

// Supabase gives max 1000 rows per request, so fetch in pages
async function pagedSelect(table, orderBy) {
  const size = 1000;
  let from = 0, all = [];
  while (true) {
    const page = check(await sb.from(table).select('*')
      .order(orderBy, { ascending: true }).range(from, from + size - 1));
    all = all.concat(page);
    if (page.length < size) break;
    from += size;
  }
  return all;
}
