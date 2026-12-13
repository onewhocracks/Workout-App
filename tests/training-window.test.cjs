const test = require('node:test');
const assert = require('node:assert/strict');
const C = require('../core.js');
const T = require('../training-window.js');
const monday = (hour, minute = 0) => new Date(2026, 11, 14, hour, minute);
const plan = { days: ['weights', 'cardio', 'rest', 'rest', 'rest', 'rest', 'rest'], start: '17:00', end: '20:00' };

test('window opens and closes on local schedule boundaries and finds the next type', () => {
  assert.equal(T.getWindow(plan, [], C, monday(16, 59)).status, 'upcoming');
  assert.equal(T.getWindow(plan, [], C, monday(17)).status, 'open');
  const closed = T.getWindow(plan, [], C, monday(20));
  assert.equal(closed.current.type, 'cardio');
  assert.equal(closed.current.date, '2026-12-15');
  assert.equal(new Date(closed.current.start).getHours(), 17);
  assert.equal(closed.today.logged, false);
});

test('only a saved matching workout with completed work satisfies that day', () => {
  const weighted = { date: '2026-12-14', routine: 'Upper A', finishedAt: monday(8).toISOString(), exercises: [{ sets: [{ done: true }] }] };
  const cardio = { date: weighted.date, routine: 'Cardio', finishedAt: weighted.finishedAt, cardio: [{ done: true, minutes: '15' }] };
  for (const sessions of [[cardio], [{ ...weighted, finishedAt: '' }], [{ ...weighted, exercises: [] }]]) {
    assert.equal(T.getWindow(plan, sessions, C, monday(18)).status, 'open');
  }
  assert.equal(T.getWindow(plan, [weighted], C, monday(18)).current.type, 'cardio');
  assert.equal(T.getWindow(plan, [weighted], C, monday(18)).today.logged, true);
  const both = { ...plan, days: ['cardio', ...plan.days.slice(1)] };
  assert.equal(T.getWindow(both, [cardio], C, monday(18)).today.logged, true);
});

test('rest days skip to a later window, all-rest plans have no timer, and long timers retain days', () => {
  const sunday = { ...plan, days: [...Array(6).fill('rest'), 'weights'] };
  assert.equal(T.getWindow(sunday, [], C, monday(8)).current.date, '2026-12-20');
  const off = { ...plan, days: Array(7).fill('rest') };
  assert.equal(T.getWindow(off, [], C, monday(8)).status, 'idle');
  assert.equal(T.normalize({ ...plan, end: '09:00' }), T.DEFAULT);
  assert.equal(T.normalize(plan), plan);
  assert.deepEqual(T.formatClock(49 * 3600000 + 1), { days: 2, time: '01:00:01' });
});
