const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const vm = require('node:vm');
const C = require('../core.js');
const R = require('../recovery.js');
const context = { window: {} };
vm.runInNewContext(fs.readFileSync(require.resolve('../workouts.js'), 'utf8'), context);
const W = context.window.WORKOUTS;
const now = +new Date(2026, 11, 12, 12);

function workout(routine, hoursAgo) {
  const finished = new Date(now - hoursAgo * R.HOUR);
  const session = C.startSession(routine, W, [], C.dayKey(finished));
  session.finishedAt = finished.toISOString();
  return session;
}

function completed(exercise, count, feel = '') {
  exercise.feel = feel;
  exercise.sets.slice(0, count).forEach(set => Object.assign(set, { weight: '45', reps: '12', done: true }));
}

test('every current exercise, swap and historical lateral raise maps to a visible muscle group', () => {
  for (const routine of C.ORDER) {
    W[routine].exercises.forEach((_, slot) => {
      for (const spec of C.exerciseOptions(routine, slot, W)) {
        assert.ok(R.EXERCISES[spec.name]?.direct.length, spec.name);
      }
    });
  }
  assert.deepEqual(R.EXERCISES['Dumbbell Lateral Raise'].direct, ['shoulders']);
  for (const entry of Object.values(R.EXERCISES)) {
    for (const id of [...entry.direct, ...entry.supporting]) assert.ok(R.MUSCLES[id]);
  }
});

test('recovery uses performed variants, effort and overlap without counting prefilled sets', () => {
  const session = workout('Upper A', 5);
  completed(session.exercises[0], 2, 'hard');
  C.swapExercise(session, 0, 'Flat Dumbbell Bench Press', W);
  Object.assign(session.exercises[0].sets[2], { weight: '35', reps: '9', done: true });
  const { muscles } = R.analyze([session], W, C, now);
  assert.equal(muscles.chest.direct, 3);
  assert.equal(muscles.chest.limit.hours, 60);
  assert.equal(muscles.chest.status, 'rest');
  assert.equal(muscles.shoulders.supporting, 3);
  assert.equal(muscles.biceps.status, 'unknown');
  assert.deepEqual(muscles.chest.history[0].entries.map(e => [e.name, e.sets.length]), [['Flat Dumbbell Bench Press', 1], ['Supine / Chest Press Machine', 2]]);
  assert.equal(R.analyze([session], W, C, now + 30 * R.HOUR).muscles.chest.status, 'recovering');
  assert.equal(R.analyze([session], W, C, now + 55 * R.HOUR).muscles.chest.status, 'ready');
});

test('an older hard session can outlast lighter work and suggestions account for every involved muscle', () => {
  const earlier = workout('Upper A', 44);
  completed(earlier.exercises[0], 3, 'hard');
  completed(earlier.exercises[2], 3, 'hard');
  completed(earlier.exercises[3], 3, 'hard');
  const later = workout('Upper B', 32);
  completed(later.exercises[1], 1);
  const { muscles } = R.analyze([earlier, later], W, C, now);
  assert.equal(muscles.shoulders.limit.session, earlier);
  assert.equal(muscles.shoulders.limit.hours, 72);
  const press = R.workoutOptions('chest', muscles, W, C).find(move => move.name === 'Incline Dumbbell Press');
  assert.equal(press.remaining, 28 * R.HOUR);
});

test('backdated sessions use the workout date and cardio stays separate', () => {
  const strength = workout('Lower A', 240);
  strength.finishedAt = new Date(now).toISOString();
  completed(strength.exercises[0], 1);
  const cardio = workout('Cardio', 3);
  cardio.cardio[0].minutes = '25';
  C.toggleCardio(cardio, 0);
  const report = R.analyze([strength, cardio], W, C, now);
  assert.equal(report.muscles.quads.limit.approximate, true);
  assert.equal(report.muscles.quads.status, 'ready');
  assert.equal(report.muscles.quads.direct, 0);
  assert.equal(report.muscles.calves.status, 'unknown');
  assert.equal(report.cardio[0].session, cardio);
});
