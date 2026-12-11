# 🌿 Calm Days

A calm, personal daily tracker. Plan your day, tick off tasks, add a short note or
minutes, and look back at your progress. It works on your phone and laptop,
syncs between them, and can be installed on your home screen.

Everything runs on **free** services:

| Part | Service | What it does |
|---|---|---|
| Website | **Netlify** (free) | Puts the app online at an address like `calm-days-you.netlify.app` |
| Database + login | **Supabase** (free) | Stores your tasks and progress, and handles your login |
| Code | **GitHub** (free) | Keeps your code safe. Netlify reads it from here |

---

## 📁 What's in this folder

```
calm-days/
├── index.html            ← the single page of the app
├── css/style.css         ← colours, fonts, the calm look
├── js/
│   ├── config.js         ← ⭐ YOUR Supabase keys go here (the only file you must edit)
│   ├── app.js            ← starts the app, login, switches between screens
│   ├── db.js             ← all talking to the database
│   ├── panel.js          ← side panel + phone menu
│   ├── state.js          ← data shared by the screens
│   ├── theme.js          ← light / dark mode
│   ├── utils.js          ← small helpers (dates, kind messages…)
│   └── views/
│       ├── day.js        ← My Day + History screens
│       ├── tasks.js      ← add / edit / archive tasks
│       ├── progress.js   ← charts, streaks, calendar, wins
│       └── settings.js   ← theme, CSV export, log out
├── js/workout/           ← 🏋️ the Workout Tracker (separate module)
│   ├── dashboard.js      ← Workout home: today, week, stats, charts
│   ├── session.js        ← one workout: sets, reps, cardio, Finish
│   ├── history.js        ← all past sessions
│   ├── exercise.js       ← one exercise over time
│   ├── plan.js           ← edit your weekly plan
│   ├── plan-seed.js      ← the starting weekly plan + 8-week guide
│   ├── wdb.js            ← workout database calls
│   ├── common.js         ← round progress chart, labels, helpers
│   └── charts.js         ← chart helper
├── supabase/schema.sql   ← creates the daily-tracker tables (run once)
├── supabase/workout.sql  ← creates the workout tables (run once)
├── manifest.webmanifest  ← makes it installable (PWA)
├── sw.js                 ← service worker (install + fast loading)
├── icons/                ← app icons
└── netlify.toml          ← tiny Netlify setting
```

---

# 🚀 Step-by-step guide (about 30 minutes)

You only do this once. Take it slowly, one step at a time.

> 💡 Website menus change from time to time. If a button has a slightly
> different name than written here, look for the closest match.

## Step 1: Create your free Supabase project (the database)

1. Go to **https://supabase.com** and click **Start your project**.
2. Choose **Continue with GitHub** and sign in with your GitHub account.
3. Click **New project**.
   - **Name:** `calm-days`
   - **Database password:** click **Generate a password**, then **save it** somewhere safe (a password manager or notes). You rarely need it, but keep it.
   - **Region:** pick the one closest to you (for India: **Mumbai / South Asia**).
   - Plan: **Free**.
4. Click **Create new project** and wait 1–2 minutes while it sets up.

## Step 2: Create the tables

1. In the left menu of your Supabase project, click **SQL Editor**.
2. Click **New query** (or the **+** button).
3. On GitHub, open the file **`supabase/schema.sql`** in this repo, copy **all** of it, and paste it into the Supabase editor.
4. Click **Run** (bottom right).
5. You should see **"Success. No rows returned"**. 🎉

> This creates two tables (`tasks` and `records`) and **security rules** so only you
> can see your data.

## Step 3: Make sign-up simple (switch off email confirmation)

Because the app is only for you, you can skip the "confirm your email" step:

1. Left menu → **Authentication** → **Sign In / Providers** (on older screens: *Providers* → *Email*).
2. Find **Confirm email** and switch it **off**. Click **Save**.

*(If you prefer to keep it on, that works too. You'll just click a link in an email
after signing up. See "Problems?" at the bottom if the link opens the wrong page.)*

## Step 4: Copy your two keys into the app

1. In Supabase, click the **Connect** button at the top, or go to **Project Settings → API** (on newer screens: *API Keys*).
2. Find these two values:
   - **Project URL**, which looks like `https://abcdefghij.supabase.co`
   - **anon public** key (on newer screens: *Publishable key*), a long piece of text
   - ⚠️ Do **NOT** use the `service_role` / `secret` key.
3. On GitHub, open your **calm-days** repo → **js** folder → **config.js**.
4. Click the **✏️ pencil icon** (Edit this file).
5. Replace the placeholder text, keeping the quote marks:
   ```js
   export const SUPABASE_URL = 'https://abcdefghij.supabase.co';
   export const SUPABASE_ANON_KEY = 'eyJhbGciOi...your long key...';
   ```
6. Click **Commit changes…** → **Commit changes**.

> 🔐 *Is it safe that this key is visible in public code?* Yes. The anon key is
> designed to be public. Your data is protected by the security rules from Step 2
> plus your password. (If you'd still like the code hidden, make the repo
> **Private** in GitHub → Settings. Netlify works with private repos too.)

## Step 5: Put the website online with Netlify

1. Go to **https://www.netlify.com** → **Sign up** → **Sign up with GitHub**.
2. Click **Add new site** (or *Add new project*) → **Import an existing project**.
3. Choose **GitHub**, allow Netlify to access it, and pick your **calm-days** repo.
4. On the settings screen:
   - **Branch:** `main`
   - **Build command:** leave **empty**
   - **Publish directory:** `.` (just a dot; it's usually filled in for you)
5. Click **Deploy**. After about 30 seconds you get an address like
   `https://sparkly-unicorn-12345.netlify.app`.
6. *(Optional, nicer name)* **Site configuration → Change site name** → e.g. `calm-days-lokesh`.
   Your address becomes `https://calm-days-lokesh.netlify.app`.

From now on, **every change you save on GitHub goes live automatically** in about a minute.

## Step 6: Create your account

1. Open your Netlify address on your laptop.
2. Click **"New here? Create your account"**, type your email and a password (at least 6 characters), and click **Create account**.
3. You're in! A few sample tasks are added for you. Archive or edit them in **Tasks**.

## Step 7: Lock the door (recommended)

Now that your account exists, stop anyone else from signing up:

1. Supabase → **Authentication** → **Sign In / Providers** (or *Settings*).
2. Switch **Allow new users to sign up** to **off**. **Save**.

## Step 8: Install it on your phone 📱

Open your Netlify address on your phone and log in once.

- **Android (Chrome):** tap the **⋮** menu → **Install app** or **Add to Home screen**.
- **iPhone (Safari):** tap the **Share** button (square with arrow) → **Add to Home Screen**.

Calm Days now opens like a normal app. Tick something on your phone, refresh on your
laptop, and it's there. ✨

## Step 9: Switch on the Workout Tracker (one time)

1. Supabase → **SQL Editor** → **New query**.
2. Open **`supabase/workout.sql`** on GitHub, copy **all** of it, paste, and click **Run**.
3. You should see **"Success. No rows returned"**.
4. In the app, click **🏋️ Workout** in the sidebar. Your weekly plan is added automatically the first time.

This only adds new tables. Your daily tasks and records are not touched.

---

# 🌱 Everyday use

- **My Day:** tap the round circle to tick a task (it moves to *Completed*). Tap the task name to open the side panel and add a note or minutes (it saves by itself). Type in **Add a daily task** to add one quickly.
- **Tasks:** add a task in the top bar; click any task to change its name, category or days, or to archive it. Archiving keeps all the history.
- **History:** pick any past day. You can also fill in a day you forgot.
- **Progress:** week or month charts, gentle streaks, a calendar (tap a day to open it), and your wins.
- **Settings:** light/dark mode, **CSV backups** (tasks, records, workouts), log out.

### 🏋️ Workout
- **Workout home:** today's workout with a **round progress chart**. It has one slice per exercise and becomes a full circle when every exercise is done. Below it: this week (Mon–Sun), your numbers, the 8-week guide, charts and recent workouts.
- **Doing a workout:** tap **Start workout**. For each exercise, type the reps (or seconds) you actually did in each set. Typing a number ticks the set. **Even 1 set of 1 rep counts as done.** Use **+ Add set / − Remove set** freely. For cardio, enter minutes (and distance, intensity, notes if you like).
- **Finish workout** saves it as *Completed* (everything done) or *Partly done*. **Skip today** marks it skipped. Opening a workout never saves anything by itself.
- **Sunday (Recovery):** choose **Rest day** or **Active recovery**. Walking and stretching are optional.
- **History:** every session; filter "Not finished"; open any session to edit it. Tap an exercise name for its full history with "vs before" comparison.
- **Edit plan:** change any day's name, focus or tip; add, edit, reorder or remove exercises and their suggested targets. Removing keeps your history.

💾 **Backup habit:** once a month, go to Settings → download both CSV files.

---

# 🛠️ Changing the app later

The easiest way: on GitHub, open a file → ✏️ pencil → change → **Commit changes**.
Netlify updates the site automatically in about a minute.

Some easy first changes:
- **Colours:** `css/style.css`, at the top (`--accent`, `--myday`, `--bg` …)
- **Kind messages:** `js/utils.js` → `gentleMessage`
- **Sample tasks:** `js/db.js` → `addSampleTasksIfEmpty`
- **Categories:** `js/utils.js` → `CATEGORIES` *and* the `check (category in (...))` line in `supabase/schema.sql`

**Trying it on your laptop first (optional):** the app uses JavaScript "modules", so
double-clicking `index.html` won't work. Open the folder in **VS Code**, install the
free **Live Server** extension, right-click `index.html` → **Open with Live Server**.

---

# ❓ Problems?

| What you see | What to do |
|---|---|
| "Almost there: add your Supabase keys…" | `js/config.js` still has the placeholder. Redo Step 4. |
| "Could not reach the server" | Check internet. In Supabase, is the project **paused**? (see below) |
| "Something didn't load… relation "tasks" does not exist" | The SQL wasn't run. Redo Step 2. |
| "Please confirm your email first" | Open the email from Supabase and click the link, or switch off *Confirm email* (Step 3). |
| Confirmation email link opens a "localhost" page | Supabase → Authentication → **URL Configuration** → set **Site URL** to your Netlify address → Save. Then sign up again. |
| No sign-up email arrives | The free email service sends only a few emails per hour. Wait, check spam, or use Step 3. |
| Phone shows an old version | Close the app fully and open it again (it updates when online). |

### 😴 Supabase "pausing"
On the free plan, Supabase **pauses** a project after about **7 days with no use**.
Your data is **not** deleted. If the app says it can't reach the server after a long
break, log in to supabase.com, open your project and click **Restore project**. Wait a
minute, then refresh the app. Using the app most days keeps it awake.

### 💸 Will this ever cost money?
No, not for personal use. The free plans are far bigger than one person's daily
tracker needs (Supabase free: 500 MB database; Netlify free: 100 GB/month traffic).
You never need to enter a card.

---

Made with care. Be gentle with yourself. 🌿
