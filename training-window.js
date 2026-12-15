(function (root) {
  'use strict';
  const DAYS = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'];
  const DEFAULT = { days: ['weights', 'weights', 'cardio', 'weights', 'rest', 'weights', 'cardio'], start: '17:00', end: '20:00' };
  const TYPES = ['rest', 'weights', 'cardio'];
  const validTime = time => typeof time === 'string' && /^([01]\d|2[0-3]):[0-5]\d$/.test(time);

  function normalize(plan) {
    if (!Array.isArray(plan?.days) || plan.days.length !== 7 || !plan.days.every(day => TYPES.includes(day)) ||
        !validTime(plan.start) || !validTime(plan.end) || plan.start >= plan.end) return DEFAULT;
    return plan;
  }

  function dayWindow(day, plan, sessions, core) {
    const type = plan.days[(day.getDay() + 6) % 7];
    if (type === 'rest') return null;
    const date = core.dayKey(day);
    const logged = sessions.some(session => session.date === date && session.finishedAt &&
      (core.isCardio(session)
        ? core.cardioMinutes(session) > 0 && (type === 'cardio' || session.replacesWeightsOn === date)
        : type === 'weights' && core.completed(session) > 0));
    return { type, date, logged, start: +new Date(`${date}T${plan.start}:00`), end: +new Date(`${date}T${plan.end}:00`) };
  }

  function getWindow(plan, sessions, core, now = new Date()) {
    plan = normalize(plan);
    const today = dayWindow(now, plan, sessions, core);
    if (today && !today.logged && +now < today.end) {
      return { current: today, today, status: +now < today.start ? 'upcoming' : 'open' };
    }
    for (let offset = 1; offset <= 7; offset++) {
      const day = new Date(now.getFullYear(), now.getMonth(), now.getDate() + offset, 12);
      const next = dayWindow(day, plan, sessions, core);
      if (next && !next.logged) return { current: next, today, status: 'upcoming' };
    }
    return { current: null, today, status: 'idle' };
  }

  function formatClock(ms) {
    const total = Math.max(0, Math.ceil(ms / 1000));
    const hours = Math.floor(total / 3600);
    const days = Math.floor(hours / 24);
    const time = [hours % 24, Math.floor(total / 60) % 60, total % 60].map(value => String(value).padStart(2, '0')).join(':');
    return { days, time };
  }

  function advise(plan, sessions, workouts, core, recovery, now = new Date()) {
    plan = normalize(plan);
    const window = getWindow(plan, sessions, core, now);
    const next = recovery.recommend(sessions, workouts, core, window.current, +now);
    // Planned days off stay visible with a separate preview of the next training slot.
    const off = !window.today;
    const pick = off ? recovery.recommend(sessions, workouts, core, null, +now) : next;
    const current = window.current;
    const opensToday = current?.date === core.dayKey(now);
    const boundary = +new Date(now.getFullYear(), now.getMonth(), now.getDate()+1);
    const candidate = pick.candidates.find(item => item.routine === pick.routine);
    const waitUntil = candidate?.readyAt > +now ? candidate.readyAt : null;
    const refreshAt = Math.min(boundary, window.status === 'open' ? current.end : current?.start ?? Infinity,
      next.nextAt ?? Infinity, pick.nextAt ?? Infinity, waitUntil ?? Infinity);
    return {...window, pick, next, off, opensToday, refreshAt, waitUntil};
  }
  const api = { DAYS, TYPES, DEFAULT, normalize, getWindow, formatClock, advise };
  if (typeof module !== 'undefined') module.exports = api;
  else root.GymTrainingWindow = api;
})(typeof window !== 'undefined' ? window : globalThis);
