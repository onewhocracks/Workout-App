const MINUTE = 60_000;
const DAY = 24 * 60 * MINUTE;
const OPTIONS = { year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit', second: '2-digit', hourCycle: 'h23' };

function parts(format, timestamp) {
  return Object.fromEntries(format.formatToParts(timestamp).filter(part => part.type !== 'literal').map(({ type, value }) => [type, Number(value)]));
}

function wallTime(value) {
  return Date.UTC(value.year, value.month - 1, value.day, value.hour, value.minute, value.second);
}

function instant(format, date, time) {
  const target = Date.parse(`${date}T${time}:00Z`);
  const candidates = [-DAY, DAY].map(delta => {
    const sample = target + delta;
    return target - (wallTime(parts(format, sample)) - sample);
  });
  // Earlier instant when a clock time repeats, and forward by the gap when it disappears.
  return candidates.filter(time => wallTime(parts(format, time)) >= target).sort((a, b) => a - b)[0];
}

export function reminderEvents(config, now) {
  const format = new Intl.DateTimeFormat('en-CA', { ...OPTIONS, timeZone: config.zone });
  const today = parts(format, now);
  const midnight = Date.UTC(today.year, today.month - 1, today.day);
  const events = [];
  for (let day = 0; day <= 7; day++) {
    const calendar = new Date(midnight + day * DAY);
    const type = config.plan.days[(calendar.getUTCDay() + 6) % 7];
    const date = calendar.toISOString().slice(0, 10);
    if (type === 'rest' || config.logged.includes(`${date}:${type}`)) continue;
    const opens = instant(format, date, config.plan.start);
    const closes = instant(format, date, config.plan.end);
    if (now >= closes || closes <= opens) continue;
    // For short windows, put the closing reminder halfway through.
    const warning = Math.max(opens + Math.floor((closes - opens) / 2), closes - config.lead * MINUTE);
    for (const [phase, at] of [['open', opens], ['closing', warning]]) {
      // Ignore missed notifications after five minutes, such as when first opting in late.
      if (at < now - 5 * MINUTE || at < config.enrolledAt || config.sent.includes(`${date}:${type}:${phase}`)) continue;
      // If a short window already reached its warning, don't deliver a late opening alert as well.
      if (phase === 'open' && warning <= now) continue;
      events.push({ id: `${date}:${type}:${phase}`, type, phase, at, closes });
    }
  }
  return events.sort((a, b) => a.at - b.at);
}

export function reminderMessage(event, now) {
  const type = event.type === 'cardio' ? 'Cardio' : 'Weights';
  const minutes = Math.max(1, Math.ceil((event.closes - now) / MINUTE));
  return event.phase === 'open' ? { title: `${type} window is open`, body: `Your scheduled ${event.type} session is up. Tap to open your workout.` } :
    { title: `${type} window closes soon`, body: `About ${minutes} min left to log today’s ${event.type} session.` };
}
