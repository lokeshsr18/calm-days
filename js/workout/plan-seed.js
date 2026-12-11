// =====================================================================
//  workout/plan-seed.js – your starting weekly plan
//  ---------------------------------------------------------------------
//  This is copied into your database the FIRST time you open Workout.
//  After that you change the plan inside the app (Workout -> Edit plan),
//  so editing this file later has no effect on an existing account.
//
//  kind:  'reps'   = count repetitions      value = suggested reps
//         'time'   = hold for seconds       value = suggested seconds
//         'cardio' = minutes (+ distance)   value / max = minutes range
//  per_side: true  = reps or seconds are PER SIDE / PER LEG
//  weekday:  0 = Sunday, 1 = Monday ... 6 = Saturday
// =====================================================================

export const SEED_DAYS = [
  {
    weekday: 1, name: 'Full-body Strength A', focus: 'strength', intensity: '',
    exercises: [
      { name: 'Bodyweight Squats', kind: 'reps', sets: 2, value: 12 },
      { name: 'Incline Push-ups', kind: 'reps', sets: 2, value: 8 },
      { name: 'Glute Bridges', kind: 'reps', sets: 2, value: 12 },
      { name: 'Bird Dogs', kind: 'reps', sets: 2, value: 10, per_side: true },
      { name: 'Plank', kind: 'time', sets: 2, value: 20 },
    ],
  },
  {
    weekday: 2, name: 'Cardio and Stamina', focus: 'cardio',
    intensity: 'Moderate. You should still be able to speak in sentences while cycling.',
    exercises: [
      { name: 'Cycling', kind: 'cardio', value: 25, max: 30, activity: 'Cycling' },
      { name: 'Easy walking (cool-down)', kind: 'cardio', value: 5, activity: 'Walking' },
    ],
  },
  {
    weekday: 3, name: 'Strength and Core', focus: 'strength', intensity: '',
    exercises: [
      { name: 'Reverse Lunges', kind: 'reps', sets: 2, value: 8, per_side: true },
      { name: 'Wall Push-ups', kind: 'reps', sets: 2, value: 12 },
      { name: 'Superman', kind: 'reps', sets: 2, value: 10 },
      { name: 'Dead Bugs', kind: 'reps', sets: 2, value: 10, per_side: true },
      { name: 'Side Plank', kind: 'time', sets: 2, value: 15, per_side: true },
    ],
  },
  {
    weekday: 4, name: 'Cardio', focus: 'cardio', intensity: 'Comfortable, continuous pace.',
    exercises: [
      { name: 'Cycling or Brisk Walking', kind: 'cardio', value: 30, activity: 'Cycling' },
    ],
  },
  {
    weekday: 5, name: 'Full-body Strength B', focus: 'strength', intensity: '',
    exercises: [
      { name: 'Bodyweight Squats', kind: 'reps', sets: 2, value: 12 },
      { name: 'Incline Push-ups', kind: 'reps', sets: 2, value: 8 },
      { name: 'Hip Hinges', kind: 'reps', sets: 2, value: 12 },
      { name: 'Glute Bridges', kind: 'reps', sets: 2, value: 12 },
      { name: 'Bird Dogs', kind: 'reps', sets: 2, value: 10, per_side: true },
    ],
  },
  {
    weekday: 6, name: 'Endurance', focus: 'cardio', intensity: 'Moderate, steady pace.',
    exercises: [
      { name: 'Cycling or Brisk Walking', kind: 'cardio', value: 35, max: 40, activity: 'Cycling' },
    ],
  },
  {
    weekday: 0, name: 'Recovery', focus: 'recovery',
    intensity: 'No mandatory workout. Rest, or move gently.',
    exercises: [
      { name: 'Gentle walking', kind: 'cardio', activity: 'Walking', optional: true },
      { name: 'Stretching', kind: 'cardio', value: 5, max: 10, activity: 'Stretching', optional: true },
    ],
  },
];

// Eight-week guidance (information only – you always choose what you do)
export const PROGRESSION = [
  { weeks: 'Weeks 1–2', from: 1, to: 2, strength: '2 sets per exercise', cardio: '25–30 min' },
  { weeks: 'Weeks 3–4', from: 3, to: 4, strength: '2–3 sets', cardio: '30–35 min' },
  { weeks: 'Weeks 5–6', from: 5, to: 6, strength: '3 sets', cardio: '35–40 min' },
  { weeks: 'Weeks 7–8', from: 7, to: 8, strength: '3 sets', cardio: '40–45 min' },
];
