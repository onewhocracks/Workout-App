const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const vm = require('node:vm');
const R = require('../recovery.js');
const T = require('../training-window.js');
const C = require('../core.js');
const context = { window: {} };
vm.runInNewContext(fs.readFileSync(require.resolve('../workouts.js'), 'utf8'), context);
const W = structuredClone(context.window.WORKOUTS);
const now = +new Date(2026, 11, 14, 17);
const weights = { type: 'weights', date: C.dayKey(new Date(now)), start: now, end: now + 3 * R.HOUR };
const cardio = { ...weights, type: 'cardio' };
const choose = (sessions, slot = weights, time = now) => R.recommend(sessions, W, C, slot, time);

function saved(routine, hoursAgo, slots = [0], hard = false) {
  const time = new Date(now - hoursAgo * R.HOUR);
  const session = C.startSession(routine, W, [], C.dayKey(time));
  session.finishedAt = time.toISOString();
  if (C.isCardio(session)) {
    session.cardio[0].minutes = '20';
    C.toggleCardio(session, 0);
  } else {
    for (const slot of slots) {
      Object.assign(session.exercises[slot].sets[0], { done: true, weight: '30', reps: '10' });
      if (hard) session.exercises[slot].feel = 'hard';
    }
  }
  return session;
}

test('new lifters start in rotation, with missing data kept separate from elapsed windows', () => {
  const pick = choose([]);
  assert.equal(pick.key, 'first-lift');
  assert.equal(pick.routine, 'Upper A');
  assert.equal(pick.nextAt, null);
  assert.deepEqual(pick.candidates.map(c => c.routine), [...C.ORDER, 'Cardio']);
  for (const c of pick.candidates) {
    assert.equal(c.available, true);
    assert.equal(c.remaining, 0);
    assert.equal(c.readyAt, 0);
    assert.deepEqual(c.unknown, c.muscles);
    assert.equal(c.muscles.length, new Set(c.muscles).size);
  }
});

test('rotation follows the last saved strength workout, with no input mutation or draft credit', () => {
  for (const [index, routine] of C.ORDER.entries()) {
    const draft = { ...saved('Lower A', 1), finishedAt: '' };
    const log = [draft, saved('Upper A', 4, []), saved('Cardio', 20), saved(routine, 96), saved('Lower A', 120)];
    const before = structuredClone(log);
    const pick = choose(log);
    assert.equal(pick.key, 'rotation');
    assert.equal(pick.routine, C.ORDER[(index + 1) % C.ORDER.length]);
    assert.equal(pick.rotation, pick.routine);
    assert.deepEqual(log, before);
  }
});

test('a blocked rotation skips to the next eligible split, including across the end of the list', () => {
  // The more recent partial upper session only hit shoulders. Its estimate
  // has elapsed, while an earlier hard leg press still affects both lowers.
  const pick = choose([saved('Lower A', 54, [0], true), saved('Upper B', 50, [3])]);
  assert.equal(pick.key, 'alternate');
  assert.equal(pick.rotation, 'Lower B');
  assert.equal(pick.routine, 'Upper A');
  assert.match(pick.reason, /quads|glutes/i);
  assert.deepEqual(pick.candidates[3].blocked.slice().sort(), ['glutes', 'quads']);
  assert.equal(pick.candidates[3].remaining, 6 * R.HOUR);
  assert.equal(pick.candidates[3].readyAt, now + 6 * R.HOUR);
  assert.equal(pick.candidates[0].unknown.includes('shoulders'), false);
  assert.equal(pick.candidates[0].unknown.includes('chest'), true);
});

test('supporting forearm overlap blocks lower splits too, allowing cardio until that window elapses', () => {
  const log = [saved('Upper A', 23, [1])];
  const pick = choose(log);
  assert.equal(pick.key, 'cardio-fallback');
  assert.equal(pick.routine, 'Cardio');
  assert.match(pick.reason, /forearms/i);
  assert.equal(pick.nextAt, now + R.HOUR);
  for (const c of pick.candidates.slice(0, 4)) {
    assert.equal(c.available, false);
    assert.ok(c.blocked.includes('forearms'));
  }
  assert.equal(choose(log, weights, now + R.HOUR - 1).type, 'cardio');
  assert.equal(choose(log, weights, now + R.HOUR).routine, 'Lower A');
  const later = { ...weights, start: now + 1.5 * R.HOUR };
  const ahead = choose(log, later, new Date(now));
  assert.equal(ahead.at, later.start);
  assert.equal(ahead.routine, 'Lower A');
  assert.equal(ahead.candidates[0].remaining, 23.5 * R.HOUR);
});

test('all four conflicts plus leg recovery give rest, then cardio, then the scheduled lift', () => {
  const log = [saved('Lower B', 47, [4]), saved('Upper A', 22, [1])];
  const pick = choose(log);
  assert.equal(pick.routine, 'Rest');
  assert.equal(pick.key, 'recovery-rest');
  assert.match(pick.reason, /calves/i);
  assert.equal(pick.nextAt, now + R.HOUR);
  assert.equal(choose(log, weights, now + R.HOUR).routine, 'Cardio');
  assert.equal(choose(log, weights, now + 2 * R.HOUR).routine, 'Lower A');
  assert.equal(choose(log, weights, weights.end).key, 'closed');
});

test('scheduled cardio waits for leg windows and never becomes an unscheduled lifting session', () => {
  const log = [saved('Lower A', 46, [2])];
  assert.equal(choose(log).routine, 'Upper B');
  const pick = choose(log, cardio);
  assert.equal(pick.type, 'rest');
  assert.equal(pick.key, 'leg-rest');
  assert.match(pick.reason, /hamstrings/i);
  assert.equal(choose(log, cardio, now + 2 * R.HOUR).key, 'scheduled-cardio');
  assert.equal(choose([], cardio).routine, 'Cardio');
});

test('scheduled rest, completed windows, and already logged fallback cardio never request another matching session', () => {
  const allRest = { ...T.DEFAULT, days: T.DAYS.map(() => 'rest') };
  const idle = T.getWindow(allRest, [], C, new Date(now));
  assert.equal(choose([], idle.current).key, 'scheduled-rest');
  assert.equal(choose([], { ...weights, type: 'rest' }).type, 'rest');
  const done = saved('Upper B', 2);
  assert.equal(choose([done]).key, 'logged');
  assert.equal(choose([], { ...weights, logged: true }).type, 'rest');
  const walk = saved('Cardio', 1);
  assert.equal(choose([walk], cardio).key, 'logged');
  assert.equal(choose([walk]).type, 'weights');
  assert.equal(choose([walk, saved('Upper A', 20, [1])]).key, 'cardio-logged');
  const next = T.getWindow(T.DEFAULT, [done], C, new Date(now)).current;
  assert.equal(choose([done], next).routine, 'Lower B');
});
