// =====================================================================
//  app.js – the starting point of the app
//  ---------------------------------------------------------------------
//  1. Applies your light/dark theme
//  2. Shows the login screen, or the app if you are already logged in
//  3. "Router": looks at the address (#today, #tasks ...) and draws
//     the matching screen inside <main id="view">
// =====================================================================

import { auth, isConfigured, addSampleTasksIfEmpty } from './db.js';
import { state, refreshTasks, updateCounts } from './state.js';
import { applyTheme, toggleTheme } from './theme.js';
import { closePanel } from './panel.js';
import { esc } from './utils.js';

import { renderToday, renderHistory } from './views/day.js';
import { renderTasks } from './views/tasks.js';
import { renderProgress } from './views/progress.js';
import { renderSettings } from './views/settings.js';

// Workout Tracker (a separate module in js/workout/)
import { renderWorkout } from './workout/dashboard.js';
import { renderWorkoutSession } from './workout/session.js';
import { renderWorkoutHistory } from './workout/history.js';
import { renderWorkoutExercise } from './workout/exercise.js';
import { renderWorkoutPlan } from './workout/plan.js';

// Which function draws which screen
const ROUTES = {
  today: renderToday,
  tasks: renderTasks,
  history: renderHistory,
  progress: renderProgress,
  settings: renderSettings,
  workout: renderWorkout,
  'workout-session': renderWorkoutSession,
  'workout-history': renderWorkoutHistory,
  'workout-exercise': renderWorkoutExercise,
  'workout-plan': renderWorkoutPlan,
};

const loginScreen = document.getElementById('login-screen');
const appScreen = document.getElementById('app');
const view = document.getElementById('view');

// ---------- START ----------------------------------------------------
applyTheme();
document.getElementById('theme-toggle').addEventListener('click', toggleTheme);
registerServiceWorker();
start();

async function start() {
  if (!isConfigured()) {
    showLogin('Almost there: add your Supabase keys to js/config.js (see the guide).');
    document.getElementById('login-submit').disabled = true;
    return;
  }

  setupLoginForm();

  // React whenever you log in or out (also in another tab)
  // (setTimeout: Supabase recommends not calling the database directly
  //  inside this listener, so we run our code a moment later.)
  auth.onChange(session => {
    setTimeout(() => {
      if (session?.user && !state.user) enterApp(session.user);
      if (!session && state.user) leaveApp();
    }, 0);
  });

  try {
    const session = await auth.getSession();
    if (session?.user) await enterApp(session.user);
    else showLogin();
  } catch (err) {
    showLogin('Could not reach the server. Check your internet and refresh.');
  }
}

// ---------- LOGGED IN / LOGGED OUT ---------------------------------------
async function enterApp(user) {
  if (state.user?.id === user.id) return; // already inside
  state.user = user;
  loginScreen.hidden = true;
  appScreen.hidden = false;
  view.innerHTML = '<p class="muted" style="padding:2rem">Loading your day…</p>';

  // Show your email and first letter in the sidebar
  const email = user.email || '';
  document.getElementById('account-email').textContent = email;
  document.getElementById('avatar').textContent = (email[0] || '🙂').toUpperCase();

  try {
    await addSampleTasksIfEmpty(); // only does something the very first time
    await refreshTasks();
    updateCounts();
  } catch (err) {
    console.error(err);
  }

  window.addEventListener('hashchange', route);
  route();
}

function leaveApp() {
  state.user = null;
  state.tasks = [];
  closePanel();
  window.removeEventListener('hashchange', route);
  appScreen.hidden = true;
  showLogin();
}

// ---------- ROUTER -------------------------------------------------------
async function route() {
  // "#history?d=2026-12-01" -> name "history", params d=2026-12-01
  const [name, query] = location.hash.replace('#', '').split('?');
  const routeName = ROUTES[name] ? name : 'today';
  const params = new URLSearchParams(query || '');

  // Highlight the current tab in both navigation bars
  // (all "workout-…" screens highlight the Workout item)
  document.querySelectorAll('[data-route]').forEach(a => {
    const on = a.dataset.route === routeName || routeName.startsWith(a.dataset.route + '-');
    a.classList.toggle('active', on);
    if (on) a.setAttribute('aria-current', 'page');
    else a.removeAttribute('aria-current');
  });

  // A new screen starts with the detail panel closed
  closePanel();
  // My Day gets its own soft coloured background
  document.getElementById('main').dataset.page = routeName;

  // Each screen draws into a fresh box. If you switch screens quickly,
  // an old, slow screen draws into a box that is no longer on the page,
  // so it can't overwrite the new one.
  const box = document.createElement('div');
  view.replaceChildren(box);
  document.getElementById('main').scrollTo(0, 0);
  window.scrollTo(0, 0);

  try {
    await ROUTES[routeName](box, params);
  } catch (err) {
    console.error(err);
    box.innerHTML = `
      <div class="card empty" style="margin:1.5rem">
        <div class="big">☁️</div>
        <p>Something didn't load just now.</p>
        <p class="small">${esc(err.message || err)}</p>
        <button class="btn btn-soft" id="retry">Try again</button>
      </div>`;
    box.querySelector('#retry').onclick = route;
  }
}

// ---------- LOGIN FORM ----------------------------------------------------
let signUpMode = false;

function showLogin(message = '') {
  loginScreen.hidden = false;
  appScreen.hidden = true;
  document.getElementById('login-message').textContent = message;
}

function setupLoginForm() {
  const form = document.getElementById('login-form');
  const submit = document.getElementById('login-submit');
  const toggle = document.getElementById('login-toggle');
  const message = document.getElementById('login-message');
  const password = document.getElementById('login-password');

  toggle.addEventListener('click', () => {
    signUpMode = !signUpMode;
    submit.textContent = signUpMode ? 'Create account' : 'Log in';
    toggle.textContent = signUpMode ? 'Already have an account? Log in' : 'New here? Create your account';
    password.autocomplete = signUpMode ? 'new-password' : 'current-password';
    message.textContent = '';
  });

  form.addEventListener('submit', async (e) => {
    e.preventDefault(); // stop the browser reloading the page
    const email = document.getElementById('login-email').value.trim();
    const pass = password.value;
    submit.disabled = true;
    message.textContent = signUpMode ? 'Creating your account…' : 'Logging in…';

    try {
      if (signUpMode) {
        const result = await auth.signUp(email, pass);
        if (result.session) {
          await enterApp(result.user); // email confirmation is switched off
        } else {
          message.textContent = 'Account created. Please open the email we sent you, click the link, then log in here.';
          toggle.click(); // switch back to "Log in"
        }
      } else {
        const result = await auth.signIn(email, pass);
        await enterApp(result.user);
      }
    } catch (err) {
      message.textContent = friendlyAuthError(err);
    } finally {
      submit.disabled = false;
    }
  });
}

/** Turn technical login errors into kind, clear sentences */
function friendlyAuthError(err) {
  const msg = (err?.message || '').toLowerCase();
  if (msg.includes('invalid login')) return 'That email and password don\'t match. Please try again.';
  if (msg.includes('email not confirmed')) return 'Please confirm your email first (check your inbox), then log in.';
  if (msg.includes('already registered')) return 'This email already has an account. Try logging in.';
  if (msg.includes('signups not allowed') || msg.includes('signup is disabled')) return 'New sign-ups are switched off for this app.';
  if (msg.includes('password')) return 'Please use a password with at least 6 characters.';
  return err?.message || 'Something went wrong. Please try again.';
}

// ---------- PWA: offline cache + "install" support ---------------------------
function registerServiceWorker() {
  if ('serviceWorker' in navigator) {
    window.addEventListener('load', () => {
      navigator.serviceWorker.register('sw.js').catch(err => console.warn('SW failed', err));
    });
  }
}
