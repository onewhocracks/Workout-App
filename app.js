/* Gym Companion: browser-local sessions; no account or cloud data required. */
(() => {
  'use strict';
  const C=window.GymCore,W=window.WORKOUTS,T=window.GymTrainingWindow,KEY='gymCompanion_v4',SAFETY_KEY='gymCompanion_before_flex_v1';
  const $=s=>document.querySelector(s),esc=v=>String(v??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
  const tones={'Upper A':'var(--upper-a)','Lower A':'var(--lower-a)','Upper B':'var(--upper-b)','Lower B':'var(--lower-b)','Cardio':'var(--accent)'};
  const moods={rough:['😫','Rough'],okay:['😐','Okay'],great:['😄','Great']};
  const fmt=(date,options={month:'short',day:'numeric'})=>new Date(date+'T12:00:00').toLocaleDateString(undefined,options);
  const cap=s=>s?s[0].toUpperCase()+s.slice(1):'Unrated';
  let blocked=false,state=load(),selectedDate=C.dayKey(),month=new Date(new Date().getFullYear(),new Date().getMonth(),1),startDate=C.dayKey(),toastTimeout,installPrompt;
  let rest={end:0,remaining:0,paused:false},restInterval;
  let plateCalc=null;
  let phoneReminders;
  function warning(message){const el=$('#storage-warning');el.hidden=false;el.textContent=message}
  function load(){
    try{const raw=localStorage.getItem(KEY);if(raw){const s=C.validateBackup(JSON.parse(raw),W);s.settings={autoRest:s.settings?.autoRest!==false,trainingWindow:T.normalize(s.settings?.trainingWindow)};s.legacyDrafts??={};C.upgradeDraft(s.draft,W);return s}
      const old=localStorage.getItem('gymUpperLowerPWA_v3');return old?C.migrateLegacy(JSON.parse(old),W):C.emptyState();
    }catch(e){blocked=true;warning('Your saved data could not be opened. It has been kept intact. Use More → Export stored data, or import a valid backup to recover.');return C.emptyState()}
  }
  function save(){
    if(blocked)return false;
    try{const prior=localStorage.getItem(KEY);if(prior&&!JSON.parse(prior).flexRevision&&!localStorage.getItem(SAFETY_KEY))localStorage.setItem(SAFETY_KEY,prior);state.flexRevision=1;localStorage.setItem(KEY,JSON.stringify(state));$('#storage-warning').hidden=true;phoneReminders?.sync();return true}
    catch(e){warning('Your browser could not save this change. Keep this page open and export a backup from More.');return false}
  }
  function toast(message){clearTimeout(toastTimeout);$('#toast').textContent=message;$('#toast').hidden=false;toastTimeout=setTimeout(()=>$('#toast').hidden=true,3600)}
  function confirmAction(title,copy,label='Continue'){
    return new Promise(resolve=>{const dialog=$('#confirm-dialog');$('#confirm-title').textContent=title;$('#confirm-copy').textContent=copy;$('#confirm-yes').textContent=label;dialog.returnValue='';dialog.onclose=()=>resolve(dialog.returnValue==='confirm');dialog.showModal()});
  }
  const sorted=()=>[...state.sessions].sort((a,b)=>b.date.localeCompare(a.date)||b.finishedAt.localeCompare(a.finishedAt));
  const nextRoutine=()=>{const last=sorted().find(s=>!C.isCardio(s));return C.ORDER[last?(C.ORDER.indexOf(last.routine)+1)%4:0]};
  const head=(eyebrow,title,subtitle='')=>`<div class="page-head"><div><span class="eyebrow">${eyebrow}</span><h1>${title}</h1>${subtitle?`<p class="subtitle">${subtitle}</p>`:''}</div></div>`;
  function difficultyTag(level){const count=C.LEVELS.indexOf(level)+1;return `<span class="difficulty-tag" aria-label="Difficulty: ${cap(level)}">${[1,2,3].map(i=>`<i class="${i<=count?'lit':''}"></i>`).join('')} ${cap(level)}</span>`}
  function difficultyPicker(value,field,index=''){return `<div class="difficulty-picker" role="group" aria-label="${field==='feel'?'Exercise':'Workout'} difficulty">${C.LEVELS.map(v=>`<button class="difficulty-option" data-action="rate" data-field="${field}" data-index="${index}" data-value="${v}" aria-pressed="${value===v}">${cap(v)}</button>`).join('')}</div>`}
  function moodPicker(field,value){return `<div class="mood-picker" role="group" aria-label="Mood ${field==='moodIn'?'before':'after'} workout">${Object.entries(moods).map(([v,[emoji,label]])=>`<button class="mood-option" data-action="mood" data-field="${field}" data-value="${v}" aria-pressed="${value===v}"><span class="emoji" aria-hidden="true">${emoji}</span>${label}</button>`).join('')}</div>`}
  const routineDescription=k=>k==='Cardio'?'Walkpad walking · elliptical · treadmill running':W[k].subtitle;
  const focus = {
    'Upper A':'Chest & rows', 'Lower A':'Quads & calves',
    'Upper B':'Incline press & lats', 'Lower B':'Glutes & hamstrings',
    Cardio:'Walkpad · Elliptical · Treadmill'
  };
  const targets = {
    'Upper A':['chest','biceps','shoulders'], 'Lower A':['quads','calves','core'],
    'Upper B':['upperBack','shoulders','triceps'], 'Lower B':['hamstrings','glutes','calves']
  };
  function routineArt(k) {
    if(k==='Cardio')return `<svg class="pace" viewBox="0 0 128 110" fill="none" stroke="currentColor" stroke-width="6" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
      <circle cx="88" cy="19" r="9"/><path d="M31 42 49 30l25 8 12 17 22-9M74 38 53 63l22 10-7 26M54 62 39 83H15"/>
      <path opacity=".38" d="M8 52h24M15 64h13M8 27h12"/></svg>`;
    return `<canvas class="routine-art" data-figure="${k}" aria-hidden="true"></canvas>`;
  }
  function paintFigures(container) {
    for (const canvas of container.querySelectorAll('[data-figure]')) {
      const k=canvas.dataset.figure;
      const paint=Object.fromEntries(targets[k].map(id=>[id,'target']));
      window.GymBodyModel.thumbnail(canvas,paint,k.startsWith('Upper')?'upper':'lower',k.endsWith('B')?Math.PI-.47:-.47);
    }
  }
  function routineCards(date=C.dayKey()){
    const next=state.draft?.routine||nextRoutine();
    return `<div class="routine-grid">${C.ROUTINES.map(k=>{
      const active=state.draft?.routine===k;
      const last=C.latestRoutine(k,state.sessions,date);
      return `<article class="split-card ${k==='Cardio'?'cardio-tile':''} ${next===k?'up-next':''}">
        <button class="split-preview" data-action="preview" data-routine="${k}" data-date="${date}" aria-label="Preview ${k}">
          ${routineArt(k)}
          <span class="split-index">${active?'In progress':next===k?'Next lift':k==='Cardio'?'Conditioning':'Split 0'+(C.ORDER.indexOf(k)+1)}</span>
          <strong>${k}</strong><span class="split-focus">${focus[k]}</span>
          <span class="split-meta">${last?'Last · '+fmt(last.date):k==='Cardio'?'3 activities':'6 moves · 18 sets'}</span>
        </button>
        <div class="split-actions"><button data-action="preview" data-routine="${k}" data-date="${date}" aria-label="View ${k} plan">Preview</button>
        <button data-action="start" data-date="${date}" data-routine="${k}">${active?'Resume':'Start'} →</button></div>
      </article>`;
    }).join('')}</div>`;
  }
  function previewRoutine(k,date) {
    const dialog=$('#routine-dialog'),cardio=k==='Cardio',active=state.draft?.routine===k;
    const last=C.latestRoutine(k,state.sessions,date);
    const moves=cardio?C.CARDIO_ACTIVITIES.map(name=>({name})):W[k].exercises;
    const plan=active&&!cardio?C.exerciseBlocks(state.draft).flat().map(i=>C.exerciseSpec(k,i,state.draft.exercises[i].name,W)):moves;
    dialog.innerHTML=`<div class="plate-dialog-head"><div><span class="eyebrow">${active?'In progress':'Workout preview'}</span><h2 id="routine-title">${k}</h2></div><button data-action="preview-close" aria-label="Close preview">✕</button></div>
      <p class="muted small">${esc(routineDescription(k))}</p>
      <ol class="preview-list">${plan.map((move,i)=>{
        const prior=cardio?last?.cardio.find(item=>item.activity===move.name&&item.done):C.previousExercise(move.name,state.sessions,date,state.draft?.id,k)?.data;
        const sets=prior&&!cardio?prior.sets.filter(set=>set.done):[];
        const record=cardio?(prior?`${esc(prior.minutes)} min · speed ${esc(prior.speed)}`:''):sets.map(set=>esc(C.formatLoad(set.weight,move.unit))+' × '+esc(set.reps)+(move.name==='Plank'?' sec':'')).join(' / ');
        return `<li><span>0${i+1}</span><div><strong>${esc(move.name)}</strong>
          ${cardio?'':`<small>3 sets · ${esc(move.reps)}</small>`}
          ${record?`<small>Last · ${record}</small>`:''}</div></li>`;
      }).join('')}</ol>
      ${last?`<a class="text-link preview-log" href="#detail/${encodeURIComponent(last.id)}">View last ${k} · ${fmt(last.date)} ↗</a>`:''}
      <button class="primary full" data-action="start" data-date="${date}" data-routine="${k}">${active?'Resume':'Start'} ${k} →</button>`;
    dialog.querySelector('a')?.addEventListener('click',()=>dialog.close());
    dialog.showModal();
    dialog.scrollTop=0;
  }
  function sessionRow(s){return `<button class="session-row" style="--tone:${tones[s.routine]}" data-action="detail" data-id="${esc(s.id)}"><span class="session-icon">${C.isCardio(s)?'C':s.routine.replace('Upper','U').replace('Lower','L')}</span><span class="row-body"><strong>${s.routine}</strong><p>${fmt(s.date)} · ${C.isCardio(s)?C.cardioMinutes(s)+' min':C.completed(s)+'/18 sets'} · ${moods[s.moodIn]?.[0]||'—'} → ${moods[s.moodOut]?.[0]||'—'}</p></span><span class="row-end">${difficultyTag(s.difficulty)}<br><span class="muted">View →</span></span></button>`}
  function weekStart(){const d=new Date();d.setHours(12,0,0,0);d.setDate(d.getDate()-((d.getDay()+6)%7));return d}
  const trainingTypes = { weights: 'Weights', cardio: 'Cardio', rest: 'Rest' };
  function reminderSnapshot() {
    const today = C.dayKey();
    const logged = new Set();
    for (const session of state.sessions) {
      if (session.date !== today || !session.finishedAt) continue;
      const cardio = C.isCardio(session);
      if (cardio ? C.cardioMinutes(session) : C.completed(session)) logged.add(`${today}:${cardio ? 'cardio' : 'weights'}`);
    }
    return { plan: T.normalize(state.settings.trainingWindow), zone: Intl.DateTimeFormat().resolvedOptions().timeZone, logged: [...logged].sort() };
  }
  const clockTime = time => new Date(time).toLocaleTimeString(undefined, { hour: 'numeric', minute: '2-digit' });
  const clockDay = time => new Date(time).toLocaleDateString(undefined, { weekday: 'short', month: 'short', day: 'numeric' });
  let windowKey, windowInterval, homeDay;
  function updateTrainingWindow() {
    const hud = $('#training-window');
    if (!hud) return;
    const now = new Date(), plan = T.normalize(state.settings.trainingWindow);
    if(homeDay!==C.dayKey(now)){startDate=C.dayKey(now);return render()}
    const { current, today, status } = T.getWindow(plan, state.sessions, C, now);
    const activeWeights = state.draft && !C.isCardio(state.draft) ? state.draft.routine : null;
    const routine = current?.type === 'cardio' ? 'Cardio' : activeWeights || nextRoutine();
    const todayText = today?.logged ? `${trainingTypes[today.type]} logged today` : today && +now >= today.end ? `Today’s ${today.type} window closed` : !today ? 'Rest day today' : '';
    const key = JSON.stringify([plan, current?.date, current?.start, current?.end, todayText, status, routine, state.draft?.routine, C.dayKey(now)]);
    if (windowKey !== key) {
      windowKey = key;
      const resume = state.draft?.routine === routine;
      const opensToday = current?.date === C.dayKey(now);
      const startButton = current && (opensToday || resume)
        ? `<button class="primary" data-action="${resume ? 'resume' : 'start'}" data-routine="${routine}" data-date="${C.dayKey(now)}">${resume ? 'Resume' : 'Start'} ${routine} →</button>`
        : current ? `<button class="secondary" data-action="preview" data-routine="${routine}" data-date="${C.dayKey(now)}">Preview ${routine}</button>` : '<button class="secondary" data-action="window-edit">Set schedule</button>';
      hud.dataset.status = status;
      hud.innerHTML = `${current ? `<div class="hero-art">${routineArt(routine)}</div>
        <div class="window-main">
          <span class="window-type"><i></i>${trainingTypes[current.type]} · ${status==='open'?'Window open':opensToday?'Today':'Up next'}</span>
          <h2>${routine}</h2>
          <span class="window-dates">${opensToday?'':clockDay(current.start)+'<br>'}<span>${clockTime(current.start)} – ${clockTime(current.end)}</span></span>
          <div class="window-clock"><span>${status === 'open' ? 'Closes in' : 'Opens in'}</span><div><small data-window-days hidden></small><strong role="timer" aria-live="off" data-window-clock></strong></div></div>
        </div><div class="window-track" aria-hidden="true"><span></span></div>` : '<h2>Rest day</h2><p class="window-idle">No workout windows scheduled.</p>'}
        <div class="window-footer">${startButton}${current?`<span>${resume?(C.isCardio(state.draft)?C.cardioMinutes(state.draft)+' min':C.completed(state.draft)+' / 18 sets')+' · '+fmt(state.draft.date):todayText || focus[routine]}</span>`:''}</div>`;
      paintFigures(hud);
      if($('.draft-bar'))$('.draft-bar').hidden=!!(current&&resume);
      const strip=$('#week-strip');
      const week=weekStart();
      strip.innerHTML=plan.days.map((type,i)=>{
        const day=new Date(week);day.setDate(day.getDate()+i);
        const date=C.dayKey(day),logged=state.sessions.filter(s=>s.date===date);
        return `<button class="week-day ${date===C.dayKey(now)?'today':''}" data-action="day" data-date="${date}" aria-label="${fmt(date,{weekday:'long',month:'long',day:'numeric'})}, ${trainingTypes[type]}${logged.length?', logged '+logged.map(s=>s.routine).join(', '):''}">
          <span>${T.DAYS[i]}</span><strong>${day.getDate()}</strong>
          <small class="${logged.length?'week-done':''}">${logged.length?'✓':type==='weights'?'Lift':trainingTypes[type]}</small></button>`;
      }).join('');
      const goal=plan.days.filter(type=>type==='weights').length;
      $('#week-goal').textContent=goal?' / '+goal:'';
    }
    if (!current) return;
    const { days, time } = T.formatClock((status === 'open' ? current.end : current.start) - now);
    hud.querySelector('[data-window-clock]').textContent = time;
    const dayCount = hud.querySelector('[data-window-days]');
    dayCount.hidden = !days;
    dayCount.textContent = `${days}d`;
    const elapsed = status === 'open' ? (now - current.start) / (current.end - current.start) : 0;
    hud.querySelector('.window-track span').style.width = `${Math.max(0, Math.min(100, 100 * (1 - elapsed)))}%`;
  }
  function editTrainingWindow() {
    const plan = T.normalize(state.settings.trainingWindow);
    $('#window-days').innerHTML = T.DAYS.map((name, index) => `<label>${name}<select name="day${index}">${T.TYPES.map(type => `<option value="${type}" ${type === plan.days[index] ? 'selected' : ''}>${trainingTypes[type]}</option>`).join('')}</select></label>`).join('');
    $('#window-start').value = plan.start;
    $('#window-end').value = plan.end;
    $('#window-error').textContent = '';
    $('#window-dialog').showModal();
  }
  function home(){
    const weekKey=C.dayKey(weekStart()),thisMonth=C.dayKey().slice(0,7),sessions=sorted(),draft=state.draft;
    return `<div class="today-heading">
        <div><span class="eyebrow">${new Date().toLocaleDateString(undefined,{weekday:'long',month:'long',day:'numeric'})}</span><h1>Today</h1></div>
        <div class="window-tools"><button class="window-edit" data-action="reminders-open" title="Phone reminders" aria-label="Reminders"><svg aria-hidden="true" viewBox="0 0 24 24" width="22" height="22" fill="none" stroke="currentColor" stroke-width="1.85" stroke-linecap="round" stroke-linejoin="round"><path d="M4 17h16l-2-3V9a6 6 0 0 0-12 0v5ZM10 20a2 2 0 0 0 4 0M12 2v1"/></svg></button><button class="window-edit" data-action="window-edit" aria-label="Edit schedule"><svg aria-hidden="true" viewBox="0 0 24 24" width="22" height="22" fill="none" stroke="currentColor" stroke-width="1.85" stroke-linecap="round" stroke-linejoin="round"><path d="M4 7h4m4 0h8M4 17h9m4 0h3M8 5v4h4V5ZM13 15v4h4v-4Z"/></svg> Schedule</button></div>
      </div>
      <section id="training-window" class="training-window" aria-label="Workout window timer"></section>
      ${draft?`<button class="draft-bar" data-action="resume"><span>In progress · ${draft.routine}<small>${C.isCardio(draft)?C.cardioMinutes(draft)+' min':C.completed(draft)+' / 18 sets'} · ${fmt(draft.date)}</small></span>Resume →</button>`:''}
      <div class="home-columns"><section>
        <div class="section-head"><h2>This week</h2><a class="text-link" href="#calendar">Calendar →</a></div>
        <div id="week-strip" class="week-strip"></div>
        <div class="stats"><div class="stat"><strong>${C.uniqueDays(sessions.filter(s=>s.date>=weekKey&&!C.isCardio(s)))}<small id="week-goal"></small></strong><span>Lift days · week</span></div>
          <div class="stat"><strong>${C.uniqueDays(sessions.filter(s=>s.date.startsWith(thisMonth)))}</strong><span>Gym days · month</span></div>
          <div class="stat"><strong>${sessions.reduce((a,s)=>a+C.completed(s),0)}</strong><span>All-time sets</span></div></div>
        </section>
        <section><div class="section-head"><h2>Muscle recovery</h2><a class="text-link" href="#recovery">3D map →</a></div>
        <a class="recovery-link" href="#recovery"><canvas aria-hidden="true"></canvas><div id="recovery-snapshot"></div></a>
        </section>
      </div>
      <div class="home-columns more-training"><section><div class="section-head"><h2>Your split</h2><a class="text-link" href="#workouts">All workouts →</a></div>${routineCards()}</section>
      <section><div class="section-head"><h2>Recent sessions</h2><span class="muted small">${sessions.length} total</span></div>${sessions.slice(0,5).map(sessionRow).join('')||'<div class="empty"><strong>No saved sessions yet</strong>Finish a workout to see it here.</div>'}</section></div>`;
  }
  function recoverySnapshot(force=false){
    const target=$('#recovery-snapshot');
    if(!target) return;
    const {muscles}=window.GymRecovery.analyze(state.sessions,W,C);
    const statuses=Object.fromEntries(Object.entries(muscles).map(([id,data])=>[id,data.status]));
    const count=kind=>Object.values(statuses).filter(value=>value===kind).length;
    const changed=JSON.stringify(statuses);
    if(!force&&target.dataset.statuses===changed)return;
    target.dataset.statuses=changed;
    window.GymBodyModel.thumbnail($('.recovery-link canvas'),statuses,'upper',-.38);
    target.innerHTML=count('unknown')===12
      ? '<strong>Explore your muscles</strong><span>Save strength sets to see your estimated recovery times.</span>'
      : '<strong>Recovery estimates</strong>'+[['rest','Rest'],['recovering','Recovering'],['ready','Window elapsed'],['unknown','No data']].filter(([key])=>count(key)).map(([key,label])=>`<span class="recovery-${key}"><b>${count(key)}</b> ${label}</span>`).join('');
  }
  function workouts(){
    return `${head('TRAINING PLAN','Workouts','Preview your exercises or start a session.')}
      ${startDate!==C.dayKey()?`<div class="notice">Logging for ${fmt(startDate,{month:'long',day:'numeric',year:'numeric'})}. <button class="text-link secondary" data-action="date-today">Use today</button></div>`:''}
      ${Object.keys(state.legacyDrafts).length?'<div class="notice">Older undated entries are available in More → Recover old entries.</div>':''}
      ${routineCards(startDate)}
      <details class="panel plan-notes"><summary>Weights &amp; units</summary><p class="muted small">Weights are in pounds. Enter dumbbell loads per hand or use BW for bodyweight. Hold times are in seconds. New workouts use your previous weights and reps.</p><p class="muted small">Yellow highlights the focus of each split. See Recovery for estimates based on saved sets.</p></details>`;
  }
  const routineCode = name => name==='Cardio'?'C':name[0]+name.at(-1);
  function calendar(){
    const first=new Date(month.getFullYear(),month.getMonth(),1),count=new Date(month.getFullYear(),month.getMonth()+1,0).getDate(),offset=(first.getDay()+6)%7;
    const monthKey=C.dayKey(first).slice(0,7),monthSessions=state.sessions.filter(s=>s.date.startsWith(monthKey)),daySessions=sorted().filter(s=>s.date===selectedDate);
    return `${head('TRAINING LOG','Calendar')}
      <div class="calendar-layout"><section><div class="panel"><div class="calendar-toolbar"><h2>${first.toLocaleDateString(undefined,{month:'long',year:'numeric'})}</h2><div class="month-switch"><button data-action="month" data-delta="-1" aria-label="Previous month">‹</button><button data-action="calendar-today">Today</button><button data-action="month" data-delta="1" aria-label="Next month">›</button></div></div><div class="calendar-grid">${['M','T','W','T','F','S','S'].map((v,i)=>`<span class="weekday" aria-label="${['Monday','Tuesday','Wednesday','Thursday','Friday','Saturday','Sunday'][i]}">${v}</span>`).join('')}${'<span></span>'.repeat(offset)}${Array.from({length:count},(_,i)=>{const key=C.dayKey(new Date(month.getFullYear(),month.getMonth(),i+1)),ss=state.sessions.filter(s=>s.date===key);return `<button class="calendar-day ${key===C.dayKey()?'today':''} ${key===selectedDate?'selected':''} ${ss.length?'has-session':''}" data-action="select-day" data-date="${key}" aria-pressed="${key===selectedDate}" aria-label="${fmt(key,{month:'long',day:'numeric',year:'numeric'})}, ${ss.length?ss.map(s=>s.routine).join(', '):'No workouts'}"><span>${i+1}</span><span class="day-code">${ss.length?routineCode(ss[0].routine)+(ss.length>1?'+'+(ss.length-1):''):''}</span></button>`}).join('')}</div><div class="calendar-legend">${C.ROUTINES.map(k=>`<span><b>${routineCode(k)}</b> ${k}</span>`).join('')}</div></div><div class="stats"><div class="stat"><strong>${C.uniqueDays(monthSessions)}</strong><span>Gym days</span></div><div class="stat"><strong>${monthSessions.length}</strong><span>Sessions</span></div><div class="stat"><strong>${monthSessions.reduce((a,s)=>a+C.completed(s),0)}</strong><span>Strength sets</span></div></div><p class="muted small cardio-month">Cardio this month: ${monthSessions.reduce((a,s)=>a+C.cardioMinutes(s),0)} minutes</p></section>
      <section class="calendar-selected"><div class="section-head"><h2>${fmt(selectedDate,{weekday:'short',month:'short',day:'numeric'})}</h2><span class="muted small">${daySessions.length} session${daySessions.length===1?'':'s'}</span></div>${daySessions.map(sessionRow).join('')||`<div class="empty"><strong>${selectedDate>C.dayKey()?'A fresh page ahead.':'No workout logged.'}</strong>${selectedDate>C.dayKey()?'Future gym days will appear here after you train.':'Rest days are part of the plan, too.'}</div>`}${selectedDate<=C.dayKey()?'<button class="secondary full" style="margin-top:14px" data-action="log-date">＋ Log a workout on this day</button>':''}</section></div>`;
  }
  function blockTools(index,position,count){
    return `<div class="block-tools"><button class="move-button" data-action="move" data-index="${index}" data-delta="-1" aria-label="Move ${index===4&&C.hasSuperset(state.draft)?'superset':esc(state.draft.exercises[index].name)} up" ${position===0?'disabled':''}>↑</button><button class="move-button" data-action="move" data-index="${index}" data-delta="1" aria-label="Move ${index===4&&C.hasSuperset(state.draft)?'superset':esc(state.draft.exercises[index].name)} down" ${position===count-1?'disabled':''}>↓</button></div>`;
  }
  function setRow(d,i,j){
    const active=d.exercises[i],owner=C.setOwner(active,j),record=owner?.data||active,s=record.sets[j],name=owner?.name||active.name;
    const e=C.exerciseSpec(d.routine,i,name,W),locked=!!owner&&name!==active.name,secs=e.name==='Plank';
    return `<div class="set-entry" id="set-${i}-${j}"><div class="set-row"><span>${j+1}</span>${weightControl(s,name,i,j,locked)}<input aria-label="${esc(name)} set ${j+1} ${secs?'seconds':'reps'}" inputmode="numeric" maxlength="8" data-input="reps" data-index="${i}" data-set="${j}" value="${esc(s.reps)}" placeholder="${esc(e.reps)}" ${locked?'disabled':''}><button class="set-check" data-action="set" data-index="${i}" data-set="${j}" aria-label="${esc(name)} set ${j+1} completed" aria-pressed="${!!owner}">${owner?'✓':'○'}</button></div>${locked?`<p class="set-credit">Completed with ${esc(name)} · ${esc(e.unit||'BW')}<br>Tap ✓ to undo before using the alternative for this set.</p>`:''}${C.canRepeat(active,j)?`<button class="repeat-set" data-action="repeat" data-index="${i}" data-set="${j}" aria-label="Copy ${esc(name)} set ${j} into set ${j+1}">Repeat set ${j}</button>`:''}</div>`;
  }
  function setHeading(e){return `<div class="set-heading"><span>SET</span><span>WEIGHT ${e.unit?'('+esc(e.unit)+')':'/ BW'}</span><span>${e.name==='Plank'?'SECONDS':'REPS'}</span><span>DONE</span></div>`}
  function weightControl(set,name,index,round,locked){
    if(C.isBodyWeight(set.weight))return locked?'<span class="bw-value">BW</span>':`<button class="bw-value" data-action="weight-mode" data-index="${index}" data-set="${round}" data-mode="load" aria-label="${esc(name)} set ${round+1} weight BW; switch to added weight">BW</button>`;
    return `<div class="weight-control"><input aria-label="${esc(name)} set ${round+1} weight" inputmode="decimal" maxlength="40" data-input="weight" data-index="${index}" data-set="${round}" value="${esc(set.weight)}" placeholder="Weight" ${locked?'disabled':''}>${locked?'':`<button class="plate-open" data-action="plate-open" data-index="${index}" data-set="${round}" aria-label="Plate calculator for ${esc(name)} set ${round+1}">＋ Plates</button><button class="bw-toggle" data-action="weight-mode" data-index="${index}" data-set="${round}" data-mode="bw" aria-label="Use BW for ${esc(name)} set ${round+1}">BW</button>`}${set.plateLoad?`<span class="plate-caption">${esc(plateDescription(set.plateLoad))}</span>`:''}</div>`;
  }
  function plateDescription(recipe){const total=C.plateTotal(recipe),base=Number(recipe.base);return `${total-base} lb plates${base?' + '+base+' lb machine/bar':''} · ${total} lb total`}
  function loggedLoad(set,unit){return set.plateLoad?plateDescription(set.plateLoad):C.formatLoad(set.weight,unit)}
  function openPlates(index,round){
    const d=state.draft,e=d.exercises[index],set=e.sets[round],spec=C.exerciseSpec(d.routine,index,e.name,W),saved=set.plateLoad||e.sets.find(s=>s.plateLoad)?.plateLoad;
    const seed=saved?{mode:saved.mode,base:saved.base}:{mode:/plates|barbell/i.test(spec.unit+' '+e.name)?'pair':'total',base:'0'};
    plateCalc={session:d.id,name:e.name,index,round,recipe:set.plateLoad?structuredClone(set.plateLoad):C.plateRecipe(set.weight,seed)};
    $('#plate-context').textContent=`${e.name} · Set ${round+1} · Currently ${set.weight||'blank'}${C.isBodyWeight(set.weight)?'':' lb'}`;
    $('#plate-base').value=plateCalc.recipe.base==='0'?'':plateCalc.recipe.base;
    $('#plate-base-options').open=Number(plateCalc.recipe.base)>0;$('#plate-fill').checked=false;
    $('#plate-rows').innerHTML=C.PLATES.map((plate,i)=>`<div class="plate-row"><strong>${plate}<span> lb</span></strong><button class="secondary" data-action="plate-count" data-plate="${i}" data-delta="-1" aria-label="Remove ${plate} lb plate">−</button><output id="plate-count-${i}" aria-label="${plate} lb plate count">0</output><button class="secondary" data-action="plate-count" data-plate="${i}" data-delta="1" aria-label="Add ${plate} lb plate">＋</button></div>`).join('');
    updatePlates();$('#plate-dialog').showModal();
  }
  function updatePlates(){
    const recipe=plateCalc.recipe;document.querySelectorAll('[data-action="plate-mode"]').forEach(b=>b.setAttribute('aria-pressed',b.dataset.mode===recipe.mode));
    $('#plate-count-label').textContent=recipe.mode==='pair'?'Count plates on ONE side. Both sides are included below.':'Count ALL plates once. Dumbbell totals are per dumbbell.';
    recipe.counts.forEach((n,i)=>{$('#plate-count-'+i).textContent=n;const buttons=$('#plate-rows').querySelectorAll(`[data-plate="${i}"]`);buttons[0].disabled=n===0;buttons[1].disabled=n===100});
    try{const total=C.plateTotal(recipe),base=Number(recipe.base),one=recipe.counts.reduce((n,count,i)=>n+count*C.PLATES[i],0);$('#plate-total').textContent=total+' lb';$('#plate-math').textContent=`${one} lb${recipe.mode==='pair'?' × 2 sides':''}${base?' + '+base+' lb machine/bar':''} = ${total} lb total`;$('#plate-error').textContent='';$('#plate-apply').disabled=false}
    catch(e){$('#plate-total').textContent='—';$('#plate-math').textContent='Check the machine/bar weight.';$('#plate-error').textContent=e.message;$('#plate-apply').disabled=true}
  }
  function previousWorkout(d){
    const last=C.latestRoutine(d.routine,state.sessions,d.date,d.id);if(!last)return '';
    return `<aside class="notice previous-workout" aria-label="Previous workout"><strong>Previous ${esc(d.routine)} · ${fmt(last.date)}</strong><div>${difficultyTag(last.difficulty)}<span>Mood ${moods[last.moodIn]?.join(' ')||'Not recorded'} → ${moods[last.moodOut]?.join(' ')||'Not recorded'}</span></div><p>Previous weights and reps prefill your sets. Mark today’s sets and rate today’s effort as you go.</p></aside>`;
  }
  function exerciseIntro(d,i){
    const x=d.exercises[i],e=C.exerciseSpec(d.routine,i,x.name,W),prior=C.previousExercise(x.name,state.sessions,d.date,d.id,d.routine),prev=prior?.data;
    return `<div class="exercise-head"><span class="exercise-number">${String(i+1).padStart(2,'0')}</span><div class="exercise-title"><h3>${esc(x.name)}</h3><p class="meta">3 sets · ${esc(e.reps)}${e.unit?' · '+esc(e.unit):''}</p></div>${C.exerciseOptions(d.routine,i,W).length>1?`<button class="swap-button" data-action="swap-open" data-index="${i}" aria-label="Swap ${esc(x.name)}">⇄ Swap</button>`:''}</div><details data-cue="${i}"><summary>Form cues</summary><p>${esc(e.cue)}</p></details><div class="previous">${prev?`Last ${esc(prior.session.routine)} · ${fmt(prior.session.date)}: ${prev.sets.filter(s=>s.done).map(s=>esc(loggedLoad(s,e.unit))+' × '+esc(s.reps)).join(' / ')}<br>Previous exercise difficulty: <strong>${cap(prev.feel)}</strong>`:'Starting reference: '+esc(e.last)}</div>`;
  }
  function exerciseFooter(d,i,showRest=true){const x=d.exercises[i],e=C.exerciseSpec(d.routine,i,x.name,W);return `<div class="exercise-footer"><div><span class="eyebrow" style="font-size:8px;margin-bottom:6px">${showRest?'EXERCISE DIFFICULTY':esc(x.name)+' · DIFFICULTY'}</span>${difficultyPicker(x.feel,'feel',i)}</div>${showRest?`<button class="rest-button" data-action="rest" data-seconds="${e.rest}">◷ Rest ${Math.floor(e.rest/60)}:${String(e.rest%60).padStart(2,'0')}</button>`:''}</div>`}
  function exerciseList(d){
    const blocks=C.exerciseBlocks(d);
    return blocks.map((block,position)=>{
      const i=block[0],e=C.exerciseSpec(d.routine,i,d.exercises[i].name,W);
      if(block.length===1)return `<article class="exercise-card workout-block" data-block="${i}"><div class="block-toolbar"><span class="muted small">Exercise ${i+1}</span>${blockTools(i,position,blocks.length)}</div>${exerciseIntro(d,i)}${setHeading(e)}${d.exercises[i].sets.map((s,j)=>setRow(d,i,j)).join('')}${exerciseFooter(d,i)}</article>`;
      const rounds=[0,1,2].filter(j=>C.roundComplete(d,j)).length;
      return `<article class="exercise-card workout-block superset-block" data-block="4"><div class="block-toolbar"><div><span class="eyebrow" style="margin-bottom:4px">LINKED BICEPS + TRICEPS</span><h2>Superset — 3 Rounds</h2></div>${blockTools(4,position,blocks.length)}</div><p class="muted small">Biceps, then triceps. Rest after both sets. <strong id="superset-progress">${rounds} / 3 rounds complete</strong></p><div class="superset-intros">${block.map(index=>`<div>${exerciseIntro(d,index)}</div>`).join('')}</div>${[0,1,2].map(j=>`<section class="superset-round ${C.roundComplete(d,j)?'round-complete':''}" aria-label="Superset round ${j+1}"><h3>Round ${j+1}<span class="round-status">${C.roundComplete(d,j)?'✓ Complete':`${Number(!!C.setOwner(d.exercises[4],j))+Number(!!C.setOwner(d.exercises[5],j))} / 2 complete`}</span></h3>${block.map(index=>{const spec=C.exerciseSpec(d.routine,index,d.exercises[index].name,W);return `<div class="round-exercise"><strong>${esc(d.exercises[index].name)}</strong><p class="muted small">${esc(spec.reps)} · ${esc(spec.unit)}</p>${setHeading(spec)}${setRow(d,index,j)}</div>`}).join('')}</section>`).join('')}${block.map(index=>exerciseFooter(d,index,false)).join('')}<button class="rest-button" style="margin-top:12px" data-action="rest" data-seconds="${Math.max(...block.map(index=>C.exerciseSpec(d.routine,index,d.exercises[index].name,W).rest))}">◷ Rest between rounds</button></article>`;
    }).join('');
  }
  function walkingSection(kind,d){
    const warm=kind==='warmup',done=warm?d.warmupComplete:d.cooldownStatus==='complete',skipped=!warm&&d.cooldownStatus==='skipped';
    return `<section class="panel walking-panel" aria-label="${warm?'Warm-up':'Cool-down'}"><div><span class="eyebrow">${warm?'BEFORE YOU LIFT':'OPTIONAL · AFTER YOU LIFT'}</span><h2>${warm?'Warm-up':'Cool-down'}</h2><p class="muted small">${warm?'Treadmill Walking':'Walking'} · 5 minutes</p><p class="walking-status" id="${kind}-status">${done?'✓ Complete':skipped?'Skipped — your workout still counts':warm?'Ready when you are':'Complete it or skip — your choice'}</p></div><div class="walking-actions">${warm?`<button class="${done?'primary':'secondary'}" data-action="warmup" aria-pressed="${!!done}">Warm-Up Complete${done?' ✓':''}</button>`:`<button class="${done?'primary':'secondary'}" data-action="cooldown" data-value="complete" aria-pressed="${done}">Complete</button><button class="secondary" data-action="cooldown" data-value="skipped" aria-pressed="${skipped}">Skip</button>`}</div></section>`;
  }
  function exerciseNav(d){return `<details class="exercise-nav panel"><summary>Jump to an exercise · train in any order</summary><div>${C.exerciseBlocks(d).map(block=>`<button class="secondary" data-action="jump" data-index="${block[0]}">${block.length>1?'Superset: '+block.map(i=>esc(d.exercises[i].name)).join(' + '):esc(d.exercises[block[0]].name)}</button>`).join('')}</div></details>`}
  function cardioActivityPanel(d){
    const index=d.activeCardio,r=d.cardio[index];
    return `<div class="cardio-options" role="group" aria-label="Cardio activity">${d.cardio.map((item,i)=>`<button class="secondary" data-action="cardio-activity" data-index="${i}" aria-pressed="${i===index}">${esc(item.activity)}${item.done?' ✓':''}</button>`).join('')}</div><section class="panel cardio-panel" aria-label="Cardio activity log"><h2>${esc(r.activity)}</h2><p class="muted small">Log one or more activities. Walking starts at your usual 3.0 speed.</p><div class="cardio-fields"><label>Duration (minutes)<input type="number" min="0.1" max="1440" step="0.1" inputmode="decimal" data-input="cardio-minutes" value="${esc(r.minutes)}" placeholder="Minutes"></label><label>Speed (0.0–10.0)<input type="number" min="0" max="10" step="0.1" inputmode="decimal" data-input="cardio-speed" value="${C.validSpeed(r.speed)?Number(r.speed).toFixed(1):esc(r.speed)}" aria-label="Cardio speed"></label></div><div class="minute-presets" role="group" aria-label="Quick duration in minutes">${[10,15,20,30,45].map(n=>`<button data-action="minutes" data-minutes="${n}">${n}m</button>`).join('')}</div><input class="speed-slider" type="range" min="0" max="10" step="0.1" aria-label="Speed slider" data-input="cardio-slider" value="${C.validSpeed(r.speed)?esc(r.speed):'3.0'}"><div class="speed-labels"><span>0.0</span><output id="speed-output">${C.validSpeed(r.speed)?Number(r.speed).toFixed(1):'—'}</output><span>10.0</span></div><p class="muted small">Use the speed shown on your machine; units may differ between machines.</p><button class="${r.done?'primary':'secondary'} full" data-action="cardio-complete" aria-pressed="${r.done}">${r.done?'✓ Activity complete':'Mark activity complete'}</button></section><div class="panel"><h2>Today’s cardio</h2><div class="cardio-log">${d.cardio.map(item=>`<p><strong>${esc(item.activity)}</strong><span>${item.done?`${esc(item.minutes)} min · speed ${Number(item.speed).toFixed(1)} ✓`:'Not completed'}</span></p>`).join('')}</div><p class="muted small" id="cardio-total">${C.cardioMinutes(d)} minutes completed</p></div>`;
  }
  function updateCardioSummary(d){document.querySelectorAll('[data-action="cardio-activity"]').forEach((button,i)=>button.textContent=d.cardio[i].activity+(d.cardio[i].done?' ✓':''));$('.cardio-log').innerHTML=d.cardio.map(item=>`<p><strong>${esc(item.activity)}</strong><span>${item.done?`${esc(item.minutes)} min · speed ${Number(item.speed).toFixed(1)} ✓`:'Not completed'}</span></p>`).join('');$('#cardio-total').textContent=C.cardioMinutes(d)+' minutes completed'}
  function cardioSession(d){return `<div class="session-content" style="--tone:var(--accent)"><a class="back-button" href="#today">← Back · progress stays saved</a><div class="workout-heading"><div><span class="eyebrow">CARDIO SESSION</span><h1>Cardio</h1><p class="subtitle small">Walking · elliptical · running</p></div><button class="secondary small" data-action="discard">Discard</button></div><label class="date-field">Workout date <input type="date" data-input="date" value="${d.date}" max="${C.dayKey()}" required></label><div class="panel"><span class="eyebrow">CHECK IN</span><h2>How are you coming in?</h2>${moodPicker('moodIn',d.moodIn)}</div><div id="cardio-activity-panel">${cardioActivityPanel(d)}</div><div class="panel"><span class="eyebrow">CHECK OUT</span><h2>How are you leaving?</h2>${moodPicker('moodOut',d.moodOut)}<span class="journal-label">Overall workout difficulty</span>${difficultyPicker(d.difficulty,'difficulty')}<label class="journal-label" for="notes">Session notes</label><textarea id="notes" data-input="notes" maxlength="10000" placeholder="Anything to remember next time…">${esc(d.notes)}</textarea></div><button class="primary full" data-action="finish">Finish & save cardio ✓</button><p class="save-note">Changes save automatically on this device.</p></div>`}
  function cardioDetail(s){return `<div class="session-content" style="--tone:var(--accent)"><a class="back-button" href="#calendar">← Your calendar</a><span class="eyebrow">${fmt(s.date,{weekday:'long',month:'long',day:'numeric',year:'numeric'})}</span><h1>Cardio</h1><p class="subtitle">${C.cardioMinutes(s)} minutes completed · ${difficultyTag(s.difficulty)}</p><div class="panel" style="margin-top:24px"><div class="detail-grid"><div class="detail-metric">Coming in<strong>${moods[s.moodIn]?.join(' ')||'Not recorded'}</strong></div><div class="detail-metric">Leaving<strong>${moods[s.moodOut]?.join(' ')||'Not recorded'}</strong></div></div>${s.notes?`<p class="note-text">${esc(s.notes)}</p>`:''}</div><div class="panel"><h2>Your cardio log</h2>${s.cardio.filter(r=>r.done).map(r=>`<div class="history-exercise"><h3>${esc(r.activity)}</h3><p>${esc(r.minutes)} minutes · speed ${Number(r.speed).toFixed(1)}</p></div>`).join('')}</div><div class="edit-actions"><button class="secondary" data-action="edit" data-id="${esc(s.id)}">Edit session</button><button class="danger" data-action="delete" data-id="${esc(s.id)}">Delete session</button></div></div>`}
  function session(){
    const d=state.draft;if(!d)return `${head('READY WHEN YOU ARE','Choose a workout.')}<a href="#workouts" class="text-link">Open your split →</a>`;
    if(C.isCardio(d))return cardioSession(d);
    C.prepareSession(d);
    const edit=state.sessions.some(s=>s.id===d.id);
    return `<div class="session-content" style="--tone:${tones[d.routine]}"><a class="back-button" href="#today">← Back · progress stays saved</a><div class="workout-heading"><div><span class="eyebrow">${edit?'EDIT SAVED SESSION':'TODAY’S SESSION'}</span><h1>${d.routine}</h1><p class="subtitle small">${esc(W[d.routine].subtitle)}</p></div><button class="secondary small" data-action="discard">${edit?'Cancel edit':'Discard'}</button></div><label class="date-field">Workout date <input type="date" data-input="date" value="${d.date}" max="${C.dayKey()}" required></label>
      ${previousWorkout(d)}<div id="warmup-section">${walkingSection('warmup',d)}</div><div class="panel"><span class="eyebrow">CHECK IN</span><h2>How are you coming in?</h2>${moodPicker('moodIn',d.moodIn)}</div><div class="session-progress"><div><div class="progress-line"><strong>${d.routine}</strong><span id="completed-label">${C.completed(d)} / 18 sets</span></div><div class="progress-track" role="progressbar" aria-label="Completed sets" aria-valuemin="0" aria-valuemax="18" aria-valuenow="${C.completed(d)}"><span id="completed-bar" style="width:${C.completed(d)/18*100}%"></span></div></div><button data-action="next-set">${C.nextSet(d)?'Next set ↓':'Check out ↓'}</button></div>${exerciseNav(d)}<p class="muted small order-hint">Use ↑ ↓ to change today’s order. Your targets and entered sets stay with each exercise.</p><div id="exercise-list">${exerciseList(d)}</div><div id="cooldown-section">${walkingSection('cooldown',d)}</div>
      <div class="panel"><span class="eyebrow">CHECK OUT</span><h2>How are you leaving?</h2>${moodPicker('moodOut',d.moodOut)}<span class="journal-label">Overall workout difficulty</span>${difficultyPicker(d.difficulty,'difficulty')}<label class="journal-label" for="notes">Session notes</label><textarea id="notes" data-input="notes" maxlength="10000" placeholder="Wins, energy, or anything to remember next time…">${esc(d.notes)}</textarea></div><button class="primary full" data-action="finish">${edit?'Save session changes':'Finish & save workout'} ✓</button><p class="save-note">${blocked?'Saving is unavailable. Export or recover your stored data in More.':'Changes save automatically on this device.'}</p></div>`;
  }
  function refreshExerciseList(index){
    const anchor=C.hasSuperset(state.draft)&&index===5?4:index,selector=`[data-block="${anchor}"]`,before=$(selector)?.getBoundingClientRect().top;
    const open=[...document.querySelectorAll('[data-cue][open]')].map(el=>el.dataset.cue);
    $('#exercise-list').innerHTML=exerciseList(state.draft);
    const nav=$('.exercise-nav');if(nav){const expanded=nav.open;nav.outerHTML=exerciseNav(state.draft);$('.exercise-nav').open=expanded}
    open.forEach(i=>{const el=$(`[data-cue="${i}"]`);if(el)el.open=true});
    const after=$(selector)?.getBoundingClientRect().top;
    if(before!==undefined&&after!==undefined)window.scrollBy({top:after-before,behavior:'instant'});
    progress();
  }
  function openSwap(index){
    const d=state.draft;$('#swap-options').innerHTML=C.exerciseOptions(d.routine,index,W).map(e=>`<button class="secondary" data-action="swap-select" data-index="${index}" data-name="${esc(e.name)}" aria-pressed="${d.exercises[index].name===e.name}">${esc(e.name)}${d.exercises[index].name===e.name?' · Current':''}<span class="muted small">3 sets · ${esc(e.reps)} · ${esc(e.unit)}</span></button>`).join('');
    $('#swap-dialog').showModal();
  }
  function historyExercise(s,i){
    const exercise=s.exercises[i],records=C.exerciseRecords(exercise),performed=records.filter(r=>r.data.sets.some(set=>set.done));
    return (performed.length?performed:[records[0]]).map(({name,data})=>{const spec=C.exerciseSpec(s.routine,i,name,W);return `<div class="history-exercise"><div class="section-head"><h3>${esc(name)}</h3>${difficultyTag(data.feel)}</div><p>${data.sets.map((set,j)=>set.done?`Set ${j+1}: ${esc(loggedLoad(set,spec.unit))} × ${esc(set.reps)}${name==='Plank'?' sec':''}`:`Set ${j+1}: —`).join('<br>')}</p></div>`}).join('');
  }
  function historyExercises(s){return C.exerciseBlocks(s).map(block=>block.length===1?historyExercise(s,block[0]):`<section class="history-superset"><h3>Superset — 3 Rounds</h3><p class="muted small">${[0,1,2].map(j=>`Round ${j+1}: ${C.roundComplete(s,j)?'Complete':'Incomplete'}`).join(' · ')}</p>${block.map(i=>historyExercise(s,i)).join('')}</section>`).join('')}
  function detail(id){
    const s=state.sessions.find(s=>s.id===id);if(!s)return `${head('WORKOUT HISTORY','Session not found.')}<a href="#calendar">← Calendar</a>`;
    if(C.isCardio(s))return cardioDetail(s);
    return `<div class="session-content" style="--tone:${tones[s.routine]}"><a class="back-button" href="#calendar">← Your calendar</a><span class="eyebrow">${fmt(s.date,{weekday:'long',month:'long',day:'numeric',year:'numeric'})}</span><h1 style="color:${tones[s.routine]}">${s.routine}</h1><p class="subtitle">${C.completed(s)} of 18 sets completed · ${difficultyTag(s.difficulty)}</p><div class="panel" style="margin-top:24px"><div class="detail-grid"><div class="detail-metric">Coming in<strong>${moods[s.moodIn]?.join(' ')||'Not recorded'}</strong></div><div class="detail-metric">Leaving<strong>${moods[s.moodOut]?.join(' ')||'Not recorded'}</strong></div></div><p class="muted small walking-history">Warm-up: ${s.warmupComplete===undefined?'Not recorded':s.warmupComplete?'Complete':'Not marked complete'} · Cool-down: ${s.cooldownStatus==='complete'?'Complete':s.cooldownStatus==='skipped'?'Skipped':'Not recorded'}</p>${s.notes?`<span class="journal-label">SESSION NOTES</span><p class="note-text">${esc(s.notes)}</p>`:''}</div><div class="panel"><h2>The work you put in</h2>${historyExercises(s)}</div><div class="edit-actions"><button class="secondary" data-action="edit" data-id="${esc(s.id)}">Edit session</button><button class="danger" data-action="delete" data-id="${esc(s.id)}">Delete session</button></div></div>`;
  }
  function settings(){return `${head('GYM COMPANION','Settings')}<div class="settings-grid"><section><div class="panel"><h2>Training preferences</h2><label class="setting-toggle"><span>Start rest after completing a set<span class="muted small" style="display:block">Uses the exercise’s preset rest time.</span></span><input type="checkbox" data-input="autoRest" ${state.settings.autoRest?'checked':''}></label></div><div class="panel"><h2>Your data, in your hands</h2><p class="muted small" style="margin-top:10px">${state.sessions.length} saved sessions. Records stay in this browser on this device. Export a backup to keep a copy or transfer to another phone. Clearing browser data removes local records.</p><div class="settings-list"><button data-action="export">↓ Export workout backup</button><button data-action="import">↑ Import & merge backup</button>${localStorage.getItem(SAFETY_KEY)?'<button data-action="export-pre-update">↓ Export pre-update safety backup</button>':''}${blocked?'<button data-action="export-raw">↓ Export stored data for recovery</button>':''}</div><p class="muted small" style="margin-top:12px">Import adds sessions with new IDs. Existing sessions stay unchanged. A backup’s in-progress session is recovered only if you have no active session.</p></div>${Object.keys(state.legacyDrafts).length?`<div class="panel"><h2>Recover old entries</h2><p class="muted small" style="margin-top:8px">Your previous app had no dates. Open these entries, choose their actual date, and finish to put them on the calendar.</p><div class="settings-list">${Object.keys(state.legacyDrafts).map(k=>`<button data-action="legacy" data-routine="${esc(k)}">Recover ${esc(k)} →</button>`).join('')}</div></div>`:''}</section><section><div class="panel"><h2>Put Gym on your home screen</h2><p class="muted small" style="margin-top:10px">Open the published link in your phone’s browser.</p>${installPrompt?'<button class="primary full" style="margin-top:14px" data-action="install">Install Gym Companion</button>':''}<ol class="install-steps"><li><b>iPhone:</b> Safari → Share → Add to Home Screen.</li><li><b>Android:</b> Chrome menu → Install app or Add to Home screen.</li><li>Launch from your home screen next time.</li></ol><p class="muted small" style="margin-top:13px">Offline access is available after the first visit and successful app download. This browser and your home-screen app may use separate storage; export/import if moving between them.</p></div><div class="panel"><span class="eyebrow">GYM COMPANION · V4</span><h2>Show up. Log it. Repeat.</h2><p class="muted small" style="margin-top:10px">Four routines. Three sets per exercise. A record of every day you put in the work.</p></div></section></div>`}
  let unmountRecovery;
  function render(){
    if($('#routine-dialog').open)$('#routine-dialog').close();
    unmountRecovery?.();
    unmountRecovery = undefined;
    clearInterval(windowInterval);
    windowKey = undefined;
    const hash=location.hash.slice(1)||'today',route=hash.split('/')[0];
    document.querySelectorAll('[data-nav]').forEach(a=>{const active=a.dataset.nav===(route==='detail'?'calendar':route==='session'?'workouts':route);a.classList.toggle('active',active);if(active)a.setAttribute('aria-current','page');else a.removeAttribute('aria-current')});
    if (route === 'recovery') {
      unmountRecovery = window.GymRecoveryView.mount($('#app'), { sessions: state.sessions, draft: state.draft, workouts: W, core: C, esc, fmt, loggedLoad, difficultyTag });
    } else {
      $('#app').innerHTML=route==='calendar'?calendar():route==='workouts'?workouts():route==='session'?session():route==='detail'?detail(decodeURIComponent(hash.slice(7))):route==='settings'?settings():home();
    }
    paintFigures($('#app'));
    if ($('#training-window')) {
      homeDay=C.dayKey();
      recoverySnapshot();
      updateTrainingWindow();
      let last=Date.now();
      windowInterval = setInterval(()=>{
        if(document.hidden)return;
        updateTrainingWindow();
        if(Date.now()-last>60000){last=Date.now();recoverySnapshot()}
      }, 1000);
    }
    document.title=(route==='session'&&state.draft?state.draft.routine:cap(route))+' · Gym Companion';
  }
  function go(hash){if(location.hash==='#'+hash)render();else location.hash=hash}
  function refreshSelections(button,selected){button.parentElement.querySelectorAll('button').forEach(b=>b.setAttribute('aria-pressed',b.dataset.value===selected))}
  function progress(){if(!state.draft)return;const n=C.completed(state.draft);if($('#completed-label')){$('[data-action="next-set"]').textContent=C.nextSet(state.draft)?'Next set ↓':'Check out ↓';$('#completed-label').textContent=n+' / 18 sets';$('#completed-bar').style.width=(n/18*100)+'%';$('.progress-track').setAttribute('aria-valuenow',n)}if($('#superset-progress')){$('#superset-progress').textContent=[0,1,2].filter(j=>C.roundComplete(state.draft,j)).length+' / 3 rounds complete';document.querySelectorAll('.superset-round').forEach((el,j)=>{const done=C.roundComplete(state.draft,j);el.classList.toggle('round-complete',done);el.querySelector('.round-status').textContent=done?'✓ Complete':`${Number(!!C.setOwner(state.draft.exercises[4],j))+Number(!!C.setOwner(state.draft.exercises[5],j))} / 2 complete`})}}
  async function start(routine,date=startDate){
    if(blocked){toast('Recover your stored data in More before starting.');go('settings');return}
    if(state.draft){if(state.draft.routine===routine){go('session');return}if(!await confirmAction('Switch workout?','Your current draft will be discarded. Completed sessions stay in your calendar.','Switch workout'))return}
    state.draft=C.startSession(routine,W,state.sessions,date);save();stopRest();go('session');
  }
  function startRest(seconds){clearInterval(restInterval);rest={end:Date.now()+seconds*1000,remaining:seconds,paused:false};$('#timer').hidden=false;document.body.classList.add('timer-open');$('#timer-toggle').textContent='Pause';restInterval=setInterval(tickRest,250);tickRest()}
  function tickRest(){const n=rest.paused?rest.remaining:Math.max(0,Math.ceil((rest.end-Date.now())/1000));$('#timer-time').textContent=n?`${String(Math.floor(n/60)).padStart(2,'0')}:${String(n%60).padStart(2,'0')}`:'Ready';if(!n&&!rest.paused){clearInterval(restInterval);rest.paused=true;rest.remaining=0;$('#timer-toggle').textContent='Restart';navigator.vibrate?.([150,100,150]);toast('Rest complete. Ready for your next set.')}}
  function stopRest(){clearInterval(restInterval);$('#timer').hidden=true;document.body.classList.remove('timer-open');rest={end:0,remaining:0,paused:false}}
  function download(data,name){const url=URL.createObjectURL(new Blob([data],{type:'application/json'})),a=document.createElement('a');a.href=url;a.download=name;a.click();setTimeout(()=>URL.revokeObjectURL(url),1000)}
  document.addEventListener('click',async event=>{
    const b=event.target.closest('[data-action]');if(!b)return;const a=b.dataset.action,d=state.draft;
    try{
      if(a==='preview')return previewRoutine(b.dataset.routine,b.dataset.date||startDate);
      if(a==='preview-close')return $('#routine-dialog').close();
      if(a==='start'){
        if($('#routine-dialog').open)$('#routine-dialog').close();
        return await start(b.dataset.routine,b.dataset.date||startDate);
      }
      if(a==='resume')return go('session');
      if(a==='window-edit')return editTrainingWindow();
      if(a==='reminders-open')return phoneReminders.open();
      if(a==='window-cancel')return $('#window-dialog').close();
      if(a==='minutes'&&d&&C.isCardio(d)){
        const input=$('[data-input="cardio-minutes"]');
        input.value=b.dataset.minutes;
        input.dispatchEvent(new Event('input',{bubbles:true}));
        return;
      }
      if(a==='repeat'&&d&&!C.isCardio(d)){
        const i=Number(b.dataset.index),round=Number(b.dataset.set);
        const old=d.exercises[i].sets[round];
        if(C.repeatSet(d,i,round)){
          if(!save()){d.exercises[i].sets[round]=old;return}
          refreshExerciseList(i);
          $(`#set-${i}-${round} .set-check`).focus({preventScroll:true});
          toast('Copied weight and '+(d.exercises[i].name==='Plank'?'time':'reps')+'. Tap the circle when done.');
        }
        return;
      }
      if(a==='next-set'&&d&&!C.isCardio(d)){
        const next=C.nextSet(d);
        const row=next?$(`#set-${next.index}-${next.round}`):$('#cooldown-section');
        row.scrollIntoView({block:'center',behavior:matchMedia('(prefers-reduced-motion: reduce)').matches?'instant':'smooth'});
        if(next){
          row.querySelector('.set-check').focus({preventScroll:true});
          row.classList.add('set-highlight');
          setTimeout(()=>row.classList.remove('set-highlight'),1600);
        }
        return;
      }
      if(a==='cardio-activity'&&d&&C.isCardio(d)){d.activeCardio=Number(b.dataset.index);save();$('#cardio-activity-panel').innerHTML=cardioActivityPanel(d);return}
      if(a==='cardio-complete'&&d&&C.isCardio(d)){C.toggleCardio(d,d.activeCardio);save();$('#cardio-activity-panel').innerHTML=cardioActivityPanel(d);return}
      if(a==='weight-mode'&&d){const i=Number(b.dataset.index),j=Number(b.dataset.set),set=d.exercises[i].sets[j];if(C.setOwner(d.exercises[i],j)?.name&&C.setOwner(d.exercises[i],j).name!==d.exercises[i].name)return;if(b.dataset.mode==='bw'){set.loadBeforeBW=set.weight;set.weight='BW';delete set.plateLoad}else{set.weight=set.loadBeforeBW||'';if(!set.weight&&set.done)set.done=false}save();refreshExerciseList(i);return}
      if(a==='plate-open'&&d&&!C.isCardio(d))return openPlates(Number(b.dataset.index),Number(b.dataset.set));
      if(a==='plate-close')return $('#plate-dialog').close();
      if(a==='plate-count'&&plateCalc){const i=Number(b.dataset.plate);plateCalc.recipe.counts[i]=Math.max(0,Math.min(100,plateCalc.recipe.counts[i]+Number(b.dataset.delta)));return updatePlates()}
      if(a==='plate-mode'&&plateCalc){plateCalc.recipe.mode=b.dataset.mode;return updatePlates()}
      if(a==='plate-clear'&&plateCalc){plateCalc.recipe.counts.fill(0);return updatePlates()}
      if(a==='plate-apply'&&plateCalc){const p=plateCalc;if(!d||d.id!==p.session||d.exercises[p.index]?.name!==p.name)throw Error('This exercise changed. Close and reopen the calculator.');const old=structuredClone(d.exercises[p.index]);const total=C.applyPlateLoad(d,p.index,p.round,p.recipe,$('#plate-fill').checked);if(!save()){d.exercises[p.index]=old;return toast('Could not save this weight. Keep this page open and export a backup.')}$('#plate-dialog').close();refreshExerciseList(p.index);return toast(total+' lb entered.')}

      if(a==='swap-open'&&d)return openSwap(Number(b.dataset.index));
      if(a==='swap-close')return $('#swap-dialog').close();
      if(a==='swap-select'&&d){const i=Number(b.dataset.index);C.swapExercise(d,i,b.dataset.name,W,state.sessions);save();$('#swap-dialog').close();stopRest();refreshExerciseList(i);return toast('Exercise selected. Each option keeps its entered sets.')}
      if(a==='move'&&d){const i=Number(b.dataset.index);if(C.moveExercise(d,i,Number(b.dataset.delta))){save();refreshExerciseList(i);toast('Today’s order updated. All entered sets stay saved.')}return}
      if(a==='jump'&&d){$(`[data-block="${Number(b.dataset.index)}"]`)?.scrollIntoView({behavior:window.matchMedia('(prefers-reduced-motion: reduce)').matches?'instant':'smooth',block:'start'});return}
      if(a==='warmup'&&d){d.warmupComplete=!d.warmupComplete;save();$('#warmup-section').innerHTML=walkingSection('warmup',d);return}
      if(a==='cooldown'&&d){d.cooldownStatus=b.dataset.value;save();$('#cooldown-section').innerHTML=walkingSection('cooldown',d);return}
      if(a==='date-today'){startDate=C.dayKey();return render()}
      if(a==='day'){selectedDate=b.dataset.date;month=new Date(selectedDate+'T12:00:00');month.setDate(1);return go('calendar')}
      if(a==='select-day'){
        selectedDate=b.dataset.date;render();
        if(matchMedia('(max-width:735px)').matches) $('.calendar-layout section:last-child').scrollIntoView({block:'nearest',behavior:matchMedia('(prefers-reduced-motion: reduce)').matches?'instant':'smooth'});
        return;
      }
      if(a==='month'){
        month=new Date(month.getFullYear(),month.getMonth()+Number(b.dataset.delta),1);
        const monthKey=C.dayKey(month).slice(0,7);
        selectedDate=sorted().find(s=>s.date.startsWith(monthKey))?.date || (C.dayKey().startsWith(monthKey)?C.dayKey():C.dayKey(month));
        return render();
      }
      if(a==='calendar-today'){selectedDate=C.dayKey();month=new Date(new Date().getFullYear(),new Date().getMonth(),1);return render()}
      if(a==='log-date'){startDate=selectedDate;return go('workouts')}
      if(a==='detail'){const s=state.sessions.find(s=>s.id===b.dataset.id);if(s){selectedDate=s.date;month=new Date(s.date+'T12:00:00');month.setDate(1)}return go('detail/'+encodeURIComponent(b.dataset.id))}
      if(a==='mood'&&d){d[b.dataset.field]=d[b.dataset.field]===b.dataset.value?'':b.dataset.value;save();return refreshSelections(b,d[b.dataset.field])}
      if(a==='rate'&&d){const obj=b.dataset.field==='feel'?d.exercises[Number(b.dataset.index)]:d;obj[b.dataset.field]=obj[b.dataset.field]===b.dataset.value?'':b.dataset.value;save();return refreshSelections(b,obj[b.dataset.field])}
      if(a==='set'&&d){const i=Number(b.dataset.index),j=Number(b.dataset.set),done=C.toggleSet(d,i,j);save();refreshExerciseList(i);$(`#set-${i}-${j} .set-check`).focus({preventScroll:true});if(done&&state.settings.autoRest){if(!C.hasSuperset(d)||i<4||C.roundComplete(d,j))startRest(C.exerciseSpec(d.routine,i,d.exercises[i].name,W).rest);else toast('Next: the other exercise in this superset round.')}return}
      if(a==='rest')return startRest(Number(b.dataset.seconds));
      if(a==='timer-stop')return stopRest();
      if(a==='timer-add'){if(rest.paused)rest.remaining+=30;else rest.end+=30000;return tickRest()}
      if(a==='timer-toggle'){if(rest.paused){rest.end=Date.now()+(rest.remaining||60)*1000;rest.paused=false;$('#timer-toggle').textContent='Pause';clearInterval(restInterval);restInterval=setInterval(tickRest,250)}else{rest.remaining=Math.max(0,Math.ceil((rest.end-Date.now())/1000));rest.paused=true;$('#timer-toggle').textContent='Resume'}return tickRest()}
      if(a==='discard'&&d){if(!await confirmAction('Discard these changes?','The in-progress entry will be removed. Previously saved sessions stay unchanged.','Discard'))return;state.draft=null;save();stopRest();return go('today')}
      if(a==='finish'&&d){if(C.isCardio(d)?!d.cardio.some(r=>r.done):!C.completed(d))return toast(C.isCardio(d)?'Complete at least one cardio activity before saving.':'Complete at least one set before saving this workout.');if(!C.isCardio(d)&&C.completed(d)<18&&!await confirmAction('Save a partial workout?',`${C.completed(d)} of 18 sets are complete. Save the work you did to your calendar?`,'Save workout'))return;
        const finished={...structuredClone(d),finishedAt:d.finishedAt||new Date().toISOString()};C.validateSession(finished,W);const old=state.sessions,draft=state.draft;state.sessions=state.sessions.filter(s=>s.id!==d.id).concat(finished);state.draft=null;
        if(!save()){state.sessions=old;state.draft=draft;return toast('Could not save. Export a backup in More to keep your progress.')}if(d.legacyRoutine){delete state.legacyDrafts[d.legacyRoutine];save()}selectedDate=finished.date;month=new Date(finished.date+'T12:00:00');month.setDate(1);startDate=C.dayKey();stopRest();go('detail/'+encodeURIComponent(finished.id));toast('Workout saved to your calendar.');return}
      if(a==='edit'){const s=state.sessions.find(s=>s.id===b.dataset.id);if(!s)return;if(d&&d.id!==s.id&&!await confirmAction('Edit this session?','Your current draft will be discarded. The saved session stays intact until you save changes.','Edit session'))return;state.draft=structuredClone(s);save();stopRest();return go('session')}
      if(a==='delete'){if(!await confirmAction('Delete this session?','This workout will be removed from your calendar. Export a backup first if you want to keep a copy.','Delete session'))return;const old=state.sessions;state.sessions=state.sessions.filter(s=>s.id!==b.dataset.id);if(!save()){state.sessions=old;return toast('Could not save the deletion.')}if(state.draft?.id===b.dataset.id){state.draft=null;save()}go('calendar');toast('Session deleted.');return}
      if(a==='export'){download(JSON.stringify({...state,exportedAt:new Date().toISOString()},null,2),'gym-companion-'+C.dayKey()+'.json');return toast('Backup exported.')}
      if(a==='export-raw'){download(localStorage.getItem(KEY)||localStorage.getItem('gymUpperLowerPWA_v3')||'{}','gym-stored-data.json');return}
      if(a==='export-pre-update'){const raw=localStorage.getItem(SAFETY_KEY);if(raw)download(raw,'gym-before-flex-update.json');return}
      if(a==='import')return $('#import-file').click();
      if(a==='legacy'){if(d&&!await confirmAction('Recover older entries?','Your current draft will be discarded. These old entries can then be assigned their actual date.','Recover'))return;state.draft=structuredClone(state.legacyDrafts[b.dataset.routine]);state.draft.date=C.dayKey();state.draft.legacyRoutine=b.dataset.routine;save();stopRest();go('session');toast('Choose the original workout date before saving.');return}
      if(a==='install'&&installPrompt){await installPrompt.prompt();installPrompt=null;render()}
    }catch(e){toast(e.message||'This action could not be completed.')}
  });
  document.addEventListener('input',event=>{const el=event.target,field=el.dataset.input;if(!field)return;
    if(field==='plate-base'&&plateCalc){plateCalc.recipe.base=el.value.trim()||'0';updatePlates();return}
    if(field==='autoRest'){state.settings.autoRest=el.checked;save();return}const d=state.draft;if(!d)return;
    if(C.isCardio(d)&&['cardio-speed','cardio-slider','cardio-minutes'].includes(field)){const record=d.cardio[d.activeCardio];if(field==='cardio-minutes')record.minutes=el.value;else{record.speed=field==='cardio-slider'?Number(el.value).toFixed(1):el.value;const number=$('[data-input="cardio-speed"]'),slider=$('[data-input="cardio-slider"]');if(field==='cardio-slider')number.value=record.speed;else if(C.validSpeed(record.speed))slider.value=record.speed;$('#speed-output').textContent=C.validSpeed(record.speed)?Number(record.speed).toFixed(1):'—'}if(record.done&&(!C.validSpeed(record.speed)||!C.validMinutes(record.minutes))){record.done=false;const button=$('[data-action="cardio-complete"]');button.setAttribute('aria-pressed','false');button.className='secondary full';button.textContent='Mark activity complete'}updateCardioSummary(d);save();return}

    if(field==='weight'||field==='reps'){const i=Number(el.dataset.index),j=Number(el.dataset.set),s=d.exercises[i].sets[j];s[field]=el.value;if(field==='weight'){delete s.plateLoad;el.parentElement.querySelector('.plate-caption')?.remove()}if(s.done&&(!s.weight.trim()||!/^\d+(\.\d+)?$/.test(s.reps)||Number(s.reps)<=0||Number(s.reps)>9999)){s.done=false;const button=$(`[data-action="set"][data-index="${i}"][data-set="${j}"]`);button.setAttribute('aria-pressed','false');button.textContent='○';progress()}save()}
    if(field==='notes'){d.notes=el.value;save()}
  });
  document.addEventListener('change',event=>{const el=event.target;if(el.dataset.input==='date'&&state.draft){if(!C.validDate(el.value)||el.value>C.dayKey()){el.value=state.draft.date;toast('Choose today or an earlier workout date.');return}state.draft.date=el.value;save();render()}});
  $('#window-form').addEventListener('submit', event => {
    event.preventDefault();
    const form = new FormData(event.currentTarget);
    const plan = { days: T.DAYS.map((_, index) => form.get('day' + index)), start: form.get('start'), end: form.get('end') };
    if (T.normalize(plan) !== plan) {
      $('#window-error').textContent = 'Choose an end time later than the start on the same day.';
      return;
    }
    const previous = state.settings.trainingWindow;
    state.settings.trainingWindow = plan;
    if (!save()) {
      state.settings.trainingWindow = previous;
      $('#window-error').textContent = 'Could not save the schedule on this device.';
      return;
    }
    $('#window-dialog').close();
    updateTrainingWindow();
    $('[data-action="window-edit"]')?.focus();
  });
  $('#import-file').addEventListener('change',async event=>{
    const file=event.target.files[0];event.target.value='';if(!file)return;
    try{if(file.size>15000000)throw Error('Backup is too large. Choose a file smaller than 15 MB.');const imported=C.validateBackup(JSON.parse(await file.text()),W),incoming=imported.sessions.filter(s=>!state.sessions.some(old=>old.id===s.id));
      if(!await confirmAction('Import this backup?',`${incoming.length} new sessions will be added. Your existing sessions will stay unchanged.${blocked?' This will replace the unreadable stored data; export it first if you need a copy.':''}`,'Import backup'))return;
      const previous=structuredClone(state),wasBlocked=blocked;state.sessions=C.mergeSessions(state.sessions,imported.sessions);if(!state.draft&&imported.draft)state.draft=structuredClone(imported.draft);C.upgradeDraft(state.draft,W);blocked=false;
      if(!save()){state=previous;blocked=wasBlocked;return toast('Import could not be saved. Existing data is unchanged.')}render();toast(`${incoming.length} sessions imported.`);
    }catch(e){toast('Import failed: '+(e.message||'Invalid backup.'))}
  });
  let artResize;
  window.addEventListener('resize',()=>{
    clearTimeout(artResize);
    artResize=setTimeout(()=>{paintFigures($('#app'));recoverySnapshot(true)},180);
  });
  window.addEventListener('hashchange',()=>{render();window.scrollTo({top:0,behavior:'instant'})});
  window.addEventListener('beforeinstallprompt',event=>{event.preventDefault();installPrompt=event;if(location.hash==='#settings')render()});
  function connection(){const el=$('#connection');el.classList.toggle('offline',!navigator.onLine);el.textContent=navigator.onLine?'On device':'Offline';el.title='Workout data is saved locally in this browser.'}
  window.addEventListener('online',connection);window.addEventListener('offline',connection);document.addEventListener('visibilitychange',()=>{if(!$('#timer').hidden)tickRest();if(!document.hidden){updateTrainingWindow();recoverySnapshot()}});
  // Avoid overwriting a newer session from another tab with this tab's stale state.
  window.addEventListener('storage',event=>{if(event.key===KEY){try{state=event.newValue?C.validateBackup(JSON.parse(event.newValue),W):C.emptyState();state.settings??={autoRest:true};state.legacyDrafts??={};C.upgradeDraft(state.draft,W);render();phoneReminders?.sync();toast('Updated from another open tab.')}catch{warning('Data changed in another tab and could not be read. Export your data before reloading.');blocked=true}}});
  if('serviceWorker' in navigator)window.addEventListener('load',()=>{navigator.serviceWorker.register('./sw.js').catch(()=>{console.info('Offline support unavailable in this browser context.')})});
  phoneReminders = window.GymPhoneReminders.mount({ snapshot: reminderSnapshot, toast });
  connection();render();
})();
