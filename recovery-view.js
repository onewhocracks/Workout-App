(function () {
  'use strict';
  const R = window.GymRecovery;
  const labels = { rest: 'Rest', recovering: 'Recovering', ready: 'Window elapsed', unknown: 'No data' };
  let selected;

  function duration(ms) {
    const minutes = Math.ceil(ms / 60000);
    if (minutes < 60) return `${minutes}m`;
    const hours = Math.ceil(minutes / 60);
    return hours >= 24 ? `${Math.floor(hours / 24)}d${hours % 24 ? ` ${hours % 24}h` : ''}` : `${hours}h`;
  }

  function mount(root, { sessions, draft, workouts, core, esc, fmt, loggedLoad, difficultyTag }) {
    let report = R.analyze(sessions, workouts, core);
    const groups = Object.keys(R.MUSCLES);
    selected ??= groups.slice().sort((a,b) => report.muscles[b].remaining - report.muscles[a].remaining)[0];
    root.innerHTML = `
      <header class="recovery-header"><h1>Recovery</h1><span class="muted small">Drag to rotate · Tap a muscle</span></header>
      <div class="recovery-layout">
        <section class="panel recovery-model" aria-label="Interactive muscle map">
          <div class="recovery-zoom" role="group" aria-label="Zoom model">
            <button data-rotate="full">Full body</button><button data-rotate="upper">Upper</button><button data-rotate="lower">Lower</button>
          </div>
          <div class="recovery-stage">
            <canvas tabindex="0" aria-label="3D muscle model. Arrow keys rotate. Home and End show the front and back. All muscles are available below.">Use the muscle buttons below to explore recovery.</canvas>
            <div class="map-pins"></div>
            <div class="recovery-controls" role="group" aria-label="Rotate model">
              <button class="secondary" data-rotate="left" aria-label="Rotate left">‹</button>
              <button class="secondary" data-rotate="front">Front</button>
              <button class="secondary" data-rotate="back">Back</button>
              <button class="secondary" data-rotate="right" aria-label="Rotate right">›</button>
            </div>
          </div>
          <div class="recovery-legend">${Object.entries(labels).map(([id, label]) => `<span class="recovery-${id}"><i></i>${label}</span>`).join('')}</div>
          <button class="recovery-selection secondary full" type="button" aria-live="polite"></button>
          <details class="muscle-list"><summary>All 12 muscle groups</summary><div class="recovery-muscles" role="group" aria-label="Select muscle"></div></details>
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
    const stage = root.querySelector('.recovery-stage');
    const canvas = stage.querySelector('canvas');
    const controls = root.querySelectorAll('[data-rotate]');
    const pins = root.querySelector('.map-pins');
    const pinLayout = {
      front: [['shoulders', 22, 32], ['chest', -10, 40], ['biceps', 24, 52], ['core', -4, 63], ['forearms', 31, 72], ['quads', -11, 110], ['calves', 15, 143]],
      back: [['upperBack', -10, 39, 'Upper back'], ['triceps', 25, 51], ['lowerBack', -4, 63], ['glutes', 10, 87], ['hamstrings', -11, 110], ['calves', 13, 143]]
    };
    const goTo = element => element.scrollIntoView({block:'start',behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'instant' : 'smooth'});
    selection.addEventListener('click', () => {
      details.querySelector('h2').focus({preventScroll:true});
      goTo(details);
    });
    let viewKey;
    function showView(zoom, side) {
      const key = [zoom, side, canvas.clientWidth, canvas.clientHeight].join('-');
      if(key === viewKey) return;
      viewKey = key;
      controls.forEach(b => {
        if(!['left','right'].includes(b.dataset.rotate)) b.setAttribute('aria-pressed',String([side,zoom].includes(b.dataset.rotate)));
      });
      pins.replaceChildren();
      if (zoom !== 'full' || side === 'side') return;
      const scale = Math.min(canvas.clientWidth / 86, canvas.clientHeight / 191);
      for(const [id, x, y, short] of pinLayout[side]) {
        const length = canvas.clientWidth / 2 - Math.abs(x) * scale - 9;
        if(length < 55)continue;
        if(id==='shoulders' && scale<1.98)continue;
        const pin = document.createElement('button');
        pin.style.top = (canvas.clientHeight / 2 + (y-90) * scale) + 'px';
        pin.style.width = length + 'px';
        pin.className = 'map-pin ' + (x < 0 ? 'pin-left' : 'pin-right');
        pin.dataset.muscle = id;
        pin.innerHTML = '<span>'+(short || R.MUSCLES[id])+'</span><i></i>';
        pin.addEventListener('click', () => select(id));
        pins.append(pin);
      }
      markPins();
    }
    function markPins() {
      for(const pin of pins.children) {
        const id = pin.dataset.muscle;
        pin.setAttribute('aria-pressed', String(selected === id));
        pin.setAttribute('aria-label', R.MUSCLES[id]+', '+labels[report.muscles[id].status]);
      }
    }
    const model = window.GymBodyModel.mount(canvas, select, showView);
    const buttons = Object.entries(R.MUSCLES).map(([id, name]) => {
      const button = document.createElement('button');
      button.type = 'button'; button.textContent = name;
      button.addEventListener('click', () => {
        select(id,true);
        if(matchMedia('(max-width:735px)').matches)goTo(stage);
      });
      list.append(button);
      return [id, button];
    });
    controls.forEach(button => button.addEventListener('click', () => {
      const view=button.dataset.rotate;
      const back=stage.querySelector('[data-rotate="back"]').getAttribute('aria-pressed')==='true';
      const lower=stage.parentElement.querySelector('[data-rotate="lower"]').getAttribute('aria-pressed')==='true';
      const leg=['glutes','quads','hamstrings','calves'].includes(selected);
      const rear=['triceps','upperBack','lowerBack','glutes','hamstrings'].includes(selected);
      if(view==='upper' && leg)select(back?'upperBack':'chest');
      if(view==='lower' && !leg)select(back?'hamstrings':'quads');
      if(view==='front' && rear)select(lower?'quads':'chest');
      if(view==='back' && ['chest','biceps','core','quads'].includes(selected))select(lower?'hamstrings':'upperBack');
      model.rotate(view);
    }));

    function select(id, reveal = false) {
      selected = id;
      update(R.analyze(sessions, workouts, core),reveal);
    }
    let info = 'options';
    function switchInfo() {
      for(const tab of details.querySelectorAll('[data-info]')) {
        const show = tab.dataset.info === info;
        tab.setAttribute('aria-pressed',String(show));
        details.querySelector('.recovery-'+tab.dataset.info).hidden = !show;
      }
    }
    details.addEventListener('click', event => {
      const tab=event.target.closest('[data-info]');
      if(tab){info=tab.dataset.info;switchInfo()}
    });
    function timestamp(time) {
      return new Date(time).toLocaleString(undefined, { weekday: 'short', month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit' });
    }
    function update(next, reveal = false) {
      report = next;
      const muscle = report.muscles[selected];
      for (const [id, button] of buttons) {
        const status = report.muscles[id].status;
        button.className = `recovery-${status}`;
        const left=report.muscles[id].remaining;
        button.innerHTML = R.MUSCLES[id] + '<small>'+(left ? '~'+duration(left)+' left' : labels[status])+'</small>';
        button.setAttribute('aria-pressed', String(id === selected));
        button.setAttribute('aria-label', `${R.MUSCLES[id]}, ${labels[status]}`);
      }
      model.update(selected, Object.fromEntries(Object.entries(report.muscles).map(([id, hit]) => [id, hit.status])),reveal);
      markPins();
      const latest = muscle.history[0];
      const options = R.workoutOptions(selected, report.muscles, workouts, core);
      const latestCardio = ['quads', 'hamstrings', 'glutes', 'calves'].includes(selected) && report.cardio[0];
      const nowMessage = muscle.remaining ? `About ${duration(muscle.remaining)} remaining` : latest ? 'Estimated window complete' : 'No saved strength sets for this muscle yet.';
      const percent = muscle.limit ? Math.min(100,Math.floor(100*(1-muscle.remaining/(muscle.limit.hours*R.HOUR)))) : 0;
      const elapsed = muscle.limit ? `<div class="recovery-meter recovery-${muscle.status}"><span style="width:${percent}%"></span></div>` : '';
      selection.innerHTML = `<span><strong>${R.MUSCLES[selected]}</strong><small class="recovery-${muscle.status}">${muscle.remaining ? `~${duration(muscle.remaining)} left · ${labels[muscle.status]}` : latest ? labels[muscle.status] : 'No sets logged'}</small></span><span>Details ↓</span>`;
      const historyLimit = muscle.history.length > 12 ? '<p class="muted small">Showing the 12 most recent sessions. Older entries are in Calendar.</p>' : '';
      details.innerHTML = `
        <section class="panel recovery-overview" aria-label="Selected muscle recovery">
          <div class="recovery-overview-title"><h2 tabindex="-1">${R.MUSCLES[selected]}</h2><span class="recovery-tag recovery-${muscle.status}"><i></i>${labels[muscle.status]}</span></div>
          <strong class="recovery-countdown">${nowMessage}</strong>
          ${elapsed}
          ${muscle.remaining ? `<p class="muted small">Check again around ${timestamp(muscle.readyAt)}. ${muscle.limit.hours}h window from ${fmt(muscle.limit.session.date)} ${muscle.limit.session.routine}${muscle.limit.approximate ? ' (session time estimated)' : ''}.</p>` : ''}
          <div class="recovery-stats"><div><strong>${muscle.direct}</strong><span>Direct sets</span></div><div><strong>${muscle.supporting}</strong><span>Supporting sets</span></div><div><strong>${latest ? fmt(latest.session.date) : '—'}</strong><span>Last trained</span></div></div>
          <p class="muted small">Set totals are for the last 7 days.${draft && (core.completed(draft) || core.cardioMinutes(draft)) ? ' Save your in-progress workout to include it.' : ''}</p>
        </section>
        <div class="recovery-tabs" role="group" aria-label="Muscle information">
          <button data-info="options">Exercises</button><button data-info="history">History (${muscle.history.length})</button>
        </div>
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
      switchInfo();
    }
    update(report, true);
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
        if (visibleChange) {
          const focused=details.contains(document.activeElement) ? [...details.querySelectorAll('button,summary,a,h2')].indexOf(document.activeElement) : -1;
          const open = [...details.querySelectorAll('details')].map(item => item.open);
          update(next);
          details.querySelectorAll('details').forEach((item, index) => { item.open = open[index] ?? item.open; });
          if(focused>=0)details.querySelectorAll('button,summary,a,h2')[focused]?.focus({preventScroll:true});
        }
      }
    }, 15000);
    return () => { clearInterval(timer); model.destroy(); };
  }
  window.GymRecoveryView = { mount };
})();
