(function () {
  'use strict';
  const R = window.GymRecovery;
  const labels = { rest: 'Rest', recovering: 'Recovering', ready: 'Window elapsed', unknown: 'No data' };
  let selected = 'chest';

  function duration(ms) {
    const minutes = Math.ceil(ms / 60000);
    if (minutes < 60) return `${minutes}m`;
    const hours = Math.ceil(minutes / 60);
    return hours >= 24 ? `${Math.floor(hours / 24)}d${hours % 24 ? ` ${hours % 24}h` : ''}` : `${hours}h`;
  }

  function mount(root, { sessions, draft, workouts, core, esc, fmt, loggedLoad, difficultyTag }) {
    root.innerHTML = `
      <header class="recovery-header"><h1>Muscle recovery</h1><p class="subtitle">Tap a muscle to see what you trained, how much you did, and when to work it again.</p></header>
      <div class="recovery-layout">
        <section class="panel recovery-model" aria-label="Interactive muscle map">
          <div class="recovery-legend">${Object.entries(labels).map(([id, label]) => `<span class="recovery-${id}"><i></i>${label}</span>`).join('')}</div>
          <div class="recovery-stage"><canvas aria-label="Rotatable 3D muscle model. Use the muscle buttons below for keyboard selection.">Use the muscle buttons below to explore recovery.</canvas></div>
          <div class="recovery-controls" role="group" aria-label="Rotate model">
            <button class="secondary" data-rotate="left" aria-label="Rotate left">‹</button>
            <button class="secondary" data-rotate="front">Front</button>
            <button class="secondary" data-rotate="back">Back</button>
            <button class="secondary" data-rotate="right" aria-label="Rotate right">›</button>
          </div>
          <p class="recovery-gesture muted small">Drag to rotate · tap to inspect</p>
          <button class="recovery-selection secondary full" type="button"></button>
          <div class="recovery-muscles" role="group" aria-label="Select muscle"></div>
        </section>
        <div class="recovery-details"></div>
      </div>
      <details class="panel recovery-science">
        <summary>How the estimate works</summary>
        <p>Mayo Clinic recommends a full rest day between strength sessions for the same muscle. Small studies show that working closer to failure can extend recovery, and that some lower-body performance measures can take 48–72 hours after demanding sessions.</p>
        <p>The app starts at 48 hours for direct work, or 24 hours for light supporting work. A supporting set counts as half a set for the estimate. Three or more set credits use a 48-hour baseline. Six or more credits add 12 hours. A hard exercise rating, or a hard session rating when an exercise is unrated, adds 12 hours. The app caps the estimated window at 72 hours per session and uses the latest projected end across overlapping sessions. Red marks the first half of the remaining recovery window, and yellow marks the second half.</p>
        <p>These cutoffs are planning rules. Your log cannot measure recovery, soreness, sleep or injury. Use how you feel and how your warm-up moves to guide your decision. If a movement hurts, stop. Backdated entries without a matching finish time use the end of the workout day.</p>
        <p><a href="https://www.mayoclinic.org/healthy-lifestyle/fitness/in-depth/strength-training/art-20046670" target="_blank" rel="noopener">Mayo Clinic strength training guide ↗</a><br><a href="https://pubmed.ncbi.nlm.nih.gov/28965198/" target="_blank" rel="noopener">Morán-Navarro et al. on training to failure ↗</a><br><a href="https://pubmed.ncbi.nlm.nih.gov/32594858/" target="_blank" rel="noopener">Study comparing 24, 48 and 72 hours of recovery ↗</a></p>
      </details>`;
    const list = root.querySelector('.recovery-muscles');
    const details = root.querySelector('.recovery-details');
    const selection = root.querySelector('.recovery-selection');
    selection.addEventListener('click', () => details.querySelector('h2').focus());
    const model = window.GymBodyModel.mount(root.querySelector('canvas'), select);
    let report;
    const buttons = Object.entries(R.MUSCLES).map(([id, name]) => {
      const button = document.createElement('button');
      button.type = 'button'; button.textContent = name;
      button.addEventListener('click', () => select(id));
      list.append(button);
      return [id, button];
    });
    root.querySelectorAll('[data-rotate]').forEach(button => button.addEventListener('click', () => model.rotate(button.dataset.rotate)));

    function select(id) {
      selected = id;
      update();
    }
    function timestamp(time) {
      return new Date(time).toLocaleString(undefined, { weekday: 'short', month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit' });
    }
    function update(next = R.analyze(sessions, workouts, core)) {
      report = next;
      const muscle = report.muscles[selected];
      for (const [id, button] of buttons) {
        const status = report.muscles[id].status;
        button.className = `recovery-${status}`;
        button.setAttribute('aria-pressed', String(id === selected));
        button.setAttribute('aria-label', `${R.MUSCLES[id]}, ${labels[status]}`);
      }
      model.update(selected, Object.fromEntries(Object.entries(report.muscles).map(([id, hit]) => [id, hit.status])));
      const latest = muscle.history[0];
      const options = R.workoutOptions(selected, report.muscles, workouts, core);
      const latestCardio = ['quads', 'hamstrings', 'glutes', 'calves'].includes(selected) && report.cardio[0];
      const nowMessage = muscle.remaining ? `About ${duration(muscle.remaining)} remaining` : latest ? 'Estimated window complete' : 'No saved strength sets for this muscle yet.';
      selection.textContent = `${R.MUSCLES[selected]} · ${muscle.remaining ? `~${duration(muscle.remaining)} left` : labels[muscle.status]} ↓`;
      const historyLimit = muscle.history.length > 12 ? '<p class="muted small">Showing the 12 most recent sessions. Older entries are in Calendar.</p>' : '';
      details.innerHTML = `
        <section class="panel recovery-overview" aria-label="Selected muscle recovery">
          <div class="recovery-overview-title"><h2 tabindex="-1">${R.MUSCLES[selected]}</h2><span class="recovery-tag recovery-${muscle.status}"><i></i>${labels[muscle.status]}</span></div>
          <strong class="recovery-countdown">${nowMessage}</strong>
          ${muscle.remaining ? `<p class="muted small">Check again around ${timestamp(muscle.readyAt)}. ${muscle.limit.hours}h window from ${fmt(muscle.limit.session.date)} ${muscle.limit.session.routine}${muscle.limit.approximate ? ' (session time estimated)' : ''}.</p>` : ''}
          <div class="recovery-stats"><div><strong>${muscle.direct}</strong><span>Direct sets</span></div><div><strong>${muscle.supporting}</strong><span>Supporting sets</span></div><div><strong>${latest ? fmt(latest.session.date) : '—'}</strong><span>Last trained</span></div></div>
          <p class="muted small">Set totals are for the last 7 days.${draft && (core.completed(draft) || core.cardioMinutes(draft)) ? ' Save your in-progress workout to include it.' : ''}</p>
        </section>
        <section class="panel recovery-options"><h2>What you can do</h2>
          <p class="muted small">${muscle.remaining ? 'Give this muscle more time before another hard session. Choose a different group with an elapsed window.' : 'Use a comfortable warm-up to check how you feel.'} Timing below includes the other muscles each move uses.</p>
          ${options.map(move => {
            const mapping = R.EXERCISES[move.name];
            const involved = [...mapping.direct, ...mapping.supporting];
            const waiting = involved.filter(id => report.muscles[id].remaining);
            const hasUnknown = involved.some(id => report.muscles[id].status === 'unknown');
            return `<div class="recovery-option"><div><strong>${esc(move.name)}</strong><span>${move.routines.join(' · ')} · ${move.direct ? 'Direct' : 'Supporting'}</span></div><span class="${move.remaining ? 'recovery-recovering' : hasUnknown ? 'recovery-unknown' : 'recovery-ready'}">${waiting.length ? `~${duration(move.remaining)} · ${waiting.map(id => R.MUSCLES[id]).join(', ')}` : hasUnknown ? 'Some muscles unlogged' : 'Window elapsed'}</span></div>`;
          }).join('') || '<p class="muted small">No matching exercises in your split.</p>'}
          <a class="text-link" href="#workouts">Open your workouts ↗</a>
        </section>
        <section class="panel recovery-history"><h2>What you’ve done</h2>
          ${muscle.history.slice(0, 12).map(hit => `<details ${hit === latest ? 'open' : ''}><summary>${fmt(hit.session.date)} · ${hit.session.routine} <span class="muted">${hit.direct} direct · ${hit.supporting} supporting</span></summary>
            ${hit.entries.map(entry => `<div class="history-exercise"><h3>${esc(entry.name)} ${difficultyTag(entry.feel)}</h3><p>${entry.role === 'direct' ? 'Direct' : 'Supporting'} · ${entry.sets.length} completed ${entry.sets.length === 1 ? 'set' : 'sets'}</p><p>${entry.sets.map(set => `${esc(loggedLoad(set, entry.unit))} × ${esc(set.reps)}${entry.name === 'Plank' ? ' sec' : ' reps'}`).join('<br>')}</p></div>`).join('')}
            <a class="text-link" href="#detail/${encodeURIComponent(hit.session.id)}">View saved workout ↗</a></details>`).join('') || '<p class="muted small">Completed sets will appear here after you save a workout.</p>'}
          ${historyLimit}
          ${latestCardio ? `<div class="recovery-cardio"><strong>Recent cardio · ${fmt(latestCardio.session.date)}</strong><p class="muted small">${latestCardio.session.cardio.filter(entry => entry.done).map(entry => `${esc(entry.activity)} · ${esc(entry.minutes)} min · speed ${esc(entry.speed)}`).join('<br>')}</p><p class="muted small">Cardio can affect leg fatigue. These entries stay separate from the strength recovery estimate.</p></div>` : ''}
        </section>`;
    }
    update();
    let checkedAt = Date.now();
    const timer = setInterval(() => {
      if (!document.hidden && Date.now() - checkedAt >= 60000) {
        checkedAt = Date.now();
        // Preserve expanded history and focus unless a displayed countdown changes.
        const next = R.analyze(sessions, workouts, core);
        const visibleChange = Object.keys(R.MUSCLES).some(id => {
          const old = report.muscles[id], current = next.muscles[id];
          return old.status !== current.status || old.direct !== current.direct || old.supporting !== current.supporting || duration(old.remaining) !== duration(current.remaining);
        });
        if (visibleChange && !details.contains(document.activeElement)) {
          const open = [...details.querySelectorAll('details')].map(item => item.open);
          update(next);
          details.querySelectorAll('details').forEach((item, index) => { item.open = open[index] ?? item.open; });
        }
      }
    }, 15000);
    return () => { clearInterval(timer); model.destroy(); };
  }
  window.GymRecoveryView = { mount };
})();
