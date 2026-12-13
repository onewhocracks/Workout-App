(function (root) {
  'use strict';
  const HOUR = 3600000;
  const MUSCLES = {
    chest: 'Chest', shoulders: 'Shoulders', biceps: 'Biceps', triceps: 'Triceps',
    forearms: 'Forearms', upperBack: 'Upper back & lats', lowerBack: 'Lower back',
    core: 'Core', glutes: 'Glutes', quads: 'Quads', hamstrings: 'Hamstrings', calves: 'Calves'
  };
  const EXERCISES = {};
  function map(names, direct, supporting = []) {
    for (const name of names) EXERCISES[name] = { direct, supporting };
  }
  map(['Supine / Chest Press Machine', 'Flat Dumbbell Bench Press', 'Incline Dumbbell Press', 'Plate-Loaded Incline Chest Press Machine'], ['chest'], ['shoulders', 'triceps']);
  map(['Bench-Supported Single-Arm Dumbbell Row', 'Plate-Loaded Seated Row', 'Lat Pulldown'], ['upperBack'], ['biceps', 'shoulders', 'forearms']);
  map(['Seated Dumbbell Shoulder Press', 'Plate-Loaded Shoulder Press Machine'], ['shoulders'], ['triceps']);
  map(['Cable Lateral Raise', 'Machine Lateral Raise', 'Dumbbell Lateral Raise'], ['shoulders']);
  map(['Dumbbell Curl'], ['biceps'], ['forearms']);
  map(['Hammer Curl'], ['biceps', 'forearms']);
  map(['Cable Triceps Pushdown', 'Overhead Rope Triceps Extension'], ['triceps']);
  map(['Leg Press', 'Bulgarian Split Squat'], ['quads', 'glutes']);
  map(['Dumbbell Romanian Deadlift'], ['hamstrings', 'glutes'], ['lowerBack', 'forearms', 'core']);
  map(['Seated Leg Curl'], ['hamstrings']);
  map(['Leg Extension'], ['quads']);
  map(['Hip Thrust / Glute Bridge'], ['glutes'], ['hamstrings']);
  map(['Standing Calf Raise', 'Seated Calf Raise'], ['calves']);
  map(['Plank', 'Hanging Knee Raise / Cable Crunch'], ['core']);

  function exposureTime(session, now, dayKey) {
    const finished = new Date(session.finishedAt);
    if (session.finishedAt && Number.isFinite(+finished) && dayKey(finished) === session.date && +finished <= now) {
      return { time: +finished, approximate: false };
    }
    return { time: Math.min(+new Date(session.date + 'T23:59:59'), now), approximate: true };
  }

  // Broad planning defaults. Set credits and effort cutoffs are app heuristics.
  function windowHours(direct, supporting, hard) {
    const credits = direct + supporting * 0.5;
    if (!credits) return 0;
    const baseline = direct || credits >= 3 ? 48 : 24;
    return Math.min(72, baseline + (credits >= 6 ? 12 : 0) + (hard ? 12 : 0));
  }

  function analyze(sessions, workouts, core, now = Date.now()) {
    const muscles = Object.fromEntries(Object.keys(MUSCLES).map(id => [id, { history: [], direct: 0, supporting: 0, readyAt: 0, limit: null }]));
    const cardio = [];
    for (const session of sessions) {
      if (session.date > core.dayKey(new Date(now))) continue;
      const timing = exposureTime(session, now, core.dayKey);
      if (core.isCardio(session)) {
        if (session.cardio.some(entry => entry.done)) cardio.push({ session, ...timing });
        continue;
      }
      const hits = {};
      session.exercises.forEach((exercise, slot) => {
        for (const { name, data } of core.exerciseRecords(exercise)) {
          const mapping = EXERCISES[name];
          const sets = data.sets.filter(set => set.done);
          if (!mapping || !sets.length) continue;
          const unit = core.exerciseSpec(session.routine, slot, name, workouts).unit;
          for (const role of ['direct', 'supporting']) {
            for (const id of mapping[role]) {
              const hit = hits[id] ??= { session, ...timing, direct: 0, supporting: 0, hard: false, entries: [] };
              hit[role] += sets.length;
              hit.hard ||= (data.feel || session.difficulty) === 'hard';
              hit.entries.push({ name, sets, unit, role, feel: data.feel });
            }
          }
        }
      });
      for (const [id, hit] of Object.entries(hits)) {
        hit.hours = windowHours(hit.direct, hit.supporting, hit.hard);
        hit.readyAt = hit.time + hit.hours * HOUR;
        const muscle = muscles[id];
        muscle.history.push(hit);
        if (now - hit.time <= 7 * 24 * HOUR) {
          muscle.direct += hit.direct;
          muscle.supporting += hit.supporting;
        }
        if (hit.readyAt > muscle.readyAt) {
          muscle.readyAt = hit.readyAt;
          muscle.limit = hit;
        }
      }
    }
    for (const muscle of Object.values(muscles)) {
      muscle.history.sort((a, b) => b.time - a.time);
      muscle.remaining = Math.max(0, muscle.readyAt - now);
      muscle.status = !muscle.limit ? 'unknown' : muscle.remaining === 0 ? 'ready' :
        muscle.remaining > muscle.limit.hours * HOUR / 2 ? 'rest' : 'recovering';
    }
    cardio.sort((a, b) => b.time - a.time);
    return { muscles, cardio };
  }

  function workoutOptions(id, muscles, workouts, core) {
    const moves = new Map();
    for (const routine of core.ORDER) {
      workouts[routine].exercises.forEach((_, slot) => {
        for (const spec of core.exerciseOptions(routine, slot, workouts)) {
          const mapping = EXERCISES[spec.name];
          if (!mapping || ![...mapping.direct, ...mapping.supporting].includes(id)) continue;
          const option = moves.get(spec.name) ?? {
            name: spec.name, direct: mapping.direct.includes(id), routines: [],
            remaining: Math.max(...[...mapping.direct, ...mapping.supporting].map(muscle => muscles[muscle].remaining))
          };
          if (!option.routines.includes(routine)) option.routines.push(routine);
          moves.set(spec.name, option);
        }
      });
    }
    return [...moves.values()].sort((a, b) => Number(!!a.remaining) - Number(!!b.remaining) || Number(b.direct) - Number(a.direct));
  }

  const api = { HOUR, MUSCLES, EXERCISES, analyze, exposureTime, windowHours, workoutOptions };
  if (typeof module !== 'undefined') module.exports = api;
  else root.GymRecovery = api;
})(typeof window !== 'undefined' ? window : globalThis);
