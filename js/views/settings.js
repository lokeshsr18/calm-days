// =====================================================================
//  views/settings.js – the SETTINGS screen
//  Theme, CSV export (your backup), account and log out.
// =====================================================================

import { auth, getAllRecords } from '../db.js';
import { state, refreshTasks, taskById } from '../state.js';
import { esc, todayISO, frequencyLabel, toast } from '../utils.js';
import { getThemeChoice, setThemeChoice } from '../theme.js';
import { getAllSessions, getAllEntries } from '../workout/wdb.js';
import { entrySummary, statusInfo } from '../workout/common.js';

export async function renderSettings(box) {
  const theme = getThemeChoice();

  box.innerHTML = `
    <div class="page-head"><h1><span aria-hidden="true">⚙️</span> Settings</h1>
      <p class="subtitle">Appearance, backups and your account.</p></div>

    <div class="card stack">
      <h3>Appearance</h3>
      <div class="chips" role="group" aria-label="Theme">
        <button class="chip" data-theme-choice="system" aria-pressed="${theme === 'system'}">Same as device</button>
        <button class="chip" data-theme-choice="light" aria-pressed="${theme === 'light'}">☀️ Light</button>
        <button class="chip" data-theme-choice="dark" aria-pressed="${theme === 'dark'}">🌙 Dark</button>
      </div>
    </div>

    <div class="card stack">
      <h3>Back up your data</h3>
      <p class="muted small">Download everything as CSV files. They open in Excel or Google Sheets.
        A monthly download is a nice habit, so you never lose anything.</p>
      <div class="row">
        <button class="btn btn-primary" id="export-records">⬇️ Progress records (CSV)</button>
        <button class="btn btn-soft" id="export-tasks">⬇️ Task list (CSV)</button>
        <button class="btn btn-soft" id="export-workouts">⬇️ Workouts (CSV)</button>
      </div>
    </div>

    <div class="card stack">
      <h3>Account</h3>
      <div class="setting-row">
        <span class="muted">Logged in as <strong>${esc(state.user?.email || '')}</strong></span>
        <button class="btn btn-soft" id="logout">Log out</button>
      </div>
    </div>

    <p class="small muted" style="text-align:center;margin-top:1.5rem">Calm Days 🌿 · be gentle with yourself</p>
  `;

  // Theme buttons
  box.querySelectorAll('[data-theme-choice]').forEach(b => b.onclick = () => {
    setThemeChoice(b.dataset.themeChoice);
    box.querySelectorAll('[data-theme-choice]').forEach(x =>
      x.setAttribute('aria-pressed', String(x === b)));
  });

  // Export: progress records
  box.querySelector('#export-records').onclick = async (e) => {
    e.target.disabled = true;
    try {
      await refreshTasks();
      const records = await getAllRecords();
      const rows = [['Date', 'Task', 'Category', 'Done', 'Minutes', 'Note']];
      for (const r of records) {
        const t = taskById(r.task_id);
        rows.push([r.day, t?.name || '', t?.category || '', r.done ? 'Yes' : 'No', r.minutes ?? '', r.note || '']);
      }
      downloadCSV(`calm-days-records-${todayISO()}.csv`, rows);
      toast(`Downloaded ${records.length} records 🌿`);
    } catch (err) {
      console.error(err);
      toast('Couldn\'t export. Please try again.');
    } finally {
      e.target.disabled = false;
    }
  };

  // Export: task list
  box.querySelector('#export-tasks').onclick = async () => {
    await refreshTasks();
    const rows = [['Name', 'Category', 'How often', 'Archived', 'Created']];
    for (const t of state.tasks) {
      rows.push([t.name, t.category, frequencyLabel(t), t.archived ? 'Yes' : 'No', t.created_at.slice(0, 10)]);
    }
    downloadCSV(`calm-days-tasks-${todayISO()}.csv`, rows);
    toast('Task list downloaded 🌿');
  };

  // Export: workout sessions, one row per exercise
  box.querySelector('#export-workouts').onclick = async (e) => {
    e.target.disabled = true;
    try {
      const [sessions, entries] = await Promise.all([getAllSessions(), getAllEntries()]);
      const byId = new Map(sessions.map(x => [x.id, x]));
      const rows = [['Date', 'Workout', 'Status', 'Exercise', 'Type', 'Per side', 'Sets done', 'Actual values',
        'Exercise done', 'Activity', 'Minutes', 'Distance km', 'Intensity', 'Exercise notes', 'Session notes']];
      const withEntries = new Set(entries.map(x => x.session_id));
      for (const en of entries) {
        const ss = byId.get(en.session_id);
        if (!ss) continue;
        const done = (en.sets || []).filter(x => x.done && x.value > 0);
        rows.push([ss.day, ss.workout_name, statusInfo(ss.status).label, en.name, en.kind, en.per_side ? 'Yes' : 'No',
          en.kind === 'cardio' ? '' : done.length, en.kind === 'cardio' ? '' : entrySummary(en),
          en.completed ? 'Yes' : 'No', en.activity, en.minutes ?? '', en.distance_km ?? '', en.intensity, en.notes, ss.notes]);
      }
      // sessions with no exercises recorded (e.g. skipped, rest day)
      for (const ss of sessions) {
        if (!withEntries.has(ss.id)) rows.push([ss.day, ss.workout_name, statusInfo(ss.status).label, '', '', '', '', '', '', '', '', '', '', '', ss.notes]);
      }
      const header = rows.shift();
      rows.sort((a, b) => String(a[0]).localeCompare(String(b[0])));
      downloadCSV(`calm-days-workouts-${todayISO()}.csv`, [header, ...rows]);
      toast(`Downloaded ${sessions.length} workout days 🌿`);
    } catch (err) {
      console.error(err);
      toast('Couldn\'t export workouts. Did you run supabase/workout.sql?');
    } finally {
      e.target.disabled = false;
    }
  };

  // Log out
  box.querySelector('#logout').onclick = async () => {
    try {
      await auth.signOut();
    } catch (err) {
      toast('Couldn\'t log out. Please try again.');
    }
  };
}

/**
 * Turn rows (a list of lists) into a CSV file and download it.
 * Each value is wrapped in quotes, and quotes inside are doubled,
 * so commas and new lines inside notes don't break the file.
 */
function downloadCSV(filename, rows) {
  const csv = rows
    .map(row => row.map(value => {
      let text = String(value ?? '');
      // Stop spreadsheet apps from treating text like "=SUM(...)" as a formula
      if (/^[=+\-@]/.test(text)) text = "'" + text;
      return '"' + text.replace(/"/g, '""') + '"';
    }).join(','))
    .join('\r\n');

  // "﻿" helps Excel read emojis and special letters correctly
  const blob = new Blob(['﻿' + csv], { type: 'text/csv;charset=utf-8' });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = filename;
  document.body.appendChild(link);
  link.click();
  link.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}
