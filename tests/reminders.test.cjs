const test = require('node:test');
const assert = require('node:assert/strict');
const { reminderEvents, reminderMessage } = require('../reminder-service/schedule.mjs');

const monday = '2026-12-14';
const plan = { days: ['weights', 'cardio', 'rest', 'rest', 'rest', 'rest', 'rest'], start: '17:00', end: '20:00' };
const config = { plan, zone: 'America/New_York', lead: 30, logged: [], sent: [], enrolledAt: 0 };
const at = text => Date.parse(text);

test('opening and closing push events use the scheduled type and local wall time', () => {
  const events = reminderEvents(config, at(`${monday}T22:00:00Z`));
  assert.deepEqual(events.slice(0, 3).map(event => [event.id, new Date(event.at).toISOString()]), [
    [`${monday}:weights:open`, `${monday}T22:00:00.000Z`],
    [`${monday}:weights:closing`, '2026-12-15T00:30:00.000Z'],
    ['2026-12-15:cardio:open', '2026-12-15T22:00:00.000Z']
  ]);
  assert.equal(reminderMessage(events[0], events[0].at).title, 'Weights window is open');
  assert.match(reminderMessage(events[1], events[1].at).body, /30 min/);
  assert.equal(reminderMessage(events[2], events[2].at).title, 'Cardio window is open');
});

test('a matching save cancels the closing reminder and a different workout leaves it due', () => {
  const now = at('2026-12-15T00:30:00Z');
  const sent = [`${monday}:weights:open`];
  assert.equal(reminderEvents({ ...config, sent, logged: [`${monday}:weights`] }, now)[0].type, 'cardio');
  assert.equal(reminderEvents({ ...config, sent, logged: [`${monday}:cardio`] }, now)[0].phase, 'closing');
  assert.equal(reminderEvents({ ...config, sent: [...sent, `${monday}:weights:closing`] }, now)[0].type, 'cardio');
});

test('short windows, late enrollment, and daylight changes avoid duplicate or stale alerts', () => {
  const now = at(`${monday}T22:02:00Z`);
  const events = reminderEvents({ ...config, enrolledAt: now, plan: { ...plan, end: '17:10' } }, now);
  assert.equal(events[0].phase, 'closing');
  assert.equal(events[0].at, at(`${monday}T22:05:00Z`));
  const sunday = { ...config, plan: { days: [...Array(6).fill('rest'), 'cardio'], start: '02:30', end: '04:00' } };
  assert.equal(reminderEvents(sunday, at('2027-03-14T06:00:00Z'))[0].at, at('2027-03-14T07:30:00Z'));
  sunday.plan.start = '01:30';
  assert.equal(reminderEvents(sunday, at('2027-11-07T04:00:00Z'))[0].at, at('2027-11-07T05:30:00Z'));
});
