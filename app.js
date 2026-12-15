/* Gym Companion: browser-local sessions; no account or cloud data required. */
(() => {
  'use strict';
  const C=window.GymCore,W=window.WORKOUTS,T=window.GymTrainingWindow,KEY='gymCompanion_v4',SAFETY_KEY='gymCompanion_before_flex_v1';
  const $=s=>document.querySelector(s),esc=v=>String(v??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
  const tones={'Upper A':'var(--upper-a)','Lower A':'var(--lower-a)','Upper B':'var(--upper-b)','Lower B':'var(--lower-b)','Cardio':'var(--accent)'};
  const moods={rough:['😫','Rough'],okay:['😐','Okay'],great:['😄','Great']};
  const fmt=(date,options={month:'short',day:'numeric'})=>new Date(date+'T12:00:00').toLocaleDateString(undefined,options);
  const cap=s=>s?s[0].toUpperCase()+s.slice(1):'Unrated';
  const mode=new URLSearchParams(location.search).get('demo');
  const demo=Array.from($('#demo-choice').options).some(o=>o.value===mode);
  $('#demo-banner').hidden=!demo;
  if(demo){
    $('#demo-choice').value=mode;
    $('#demo-choice').addEventListener('change',e=>{location.href='?demo='+e.target.value+'#today'});
  }
  let blocked=false,state=demo?sampleLog():load(),selectedDate=C.dayKey(),month=new Date(new Date().getFullYear(),new Date().getMonth(),1),startDate=C.dayKey(),toastTimeout,installPrompt;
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
    if(demo)return true;
    if(blocked)return false;
    try{const prior=localStorage.getItem(KEY);if(prior&&!JSON.parse(prior).flexRevision&&!localStorage.getItem(SAFETY_KEY))localStorage.setItem(SAFETY_KEY,prior);state.flexRevision=1;localStorage.setItem(KEY,JSON.stringify(state));$('#storage-warning').hidden=true;phoneReminders?.sync();return true}
    catch(e){warning('Your browser could not save this change. Keep this page open and export a backup from More.');return false}
  }
  function toast(message){clearTimeout(toastTimeout);$('#toast').textContent=message;$('#toast').hidden=false;toastTimeout=setTimeout(()=>$('#toast').hidden=true,3600)}
  function confirmAction(title,copy,label='Continue'){
    return new Promise(resolve=>{const dialog=$('#confirm-dialog');$('#confirm-title').textContent=title;$('#confirm-copy').textContent=copy;$('#confirm-yes').textContent=label;dialog.returnValue='';dialog.onclose=()=>resolve(dialog.returnValue==='confirm');dialog.showModal()});
  }
  const sorted=()=>[...state.sessions].sort((a,b)=>b.date.localeCompare(a.date)||b.finishedAt.localeCompare(a.finishedAt));
  const head=(eyebrow,title,subtitle='')=>`<div class="page-head"><div><span class="eyebrow">${eyebrow}</span><h1>${title}</h1>${subtitle?`<p class="subtitle">${subtitle}</p>`:''}</div></div>`;
  function difficultyTag(level){const count=C.LEVELS.indexOf(level)+1;return `<span class="difficulty-tag" aria-label="Difficulty: ${cap(level)}">${[1,2,3].map(i=>`<i class="${i<=count?'lit':''}"></i>`).join('')} ${cap(level)}</span>`}
  function difficultyPicker(value,field,index=''){return `<div class="difficulty-picker" role="group" aria-label="${field==='feel'?'Exercise':'Workout'} difficulty">${C.LEVELS.map(v=>`<button class="difficulty-option" data-action="rate" data-field="${field}" data-index="${index}" data-value="${v}" aria-pressed="${value===v}">${cap(v)}</button>`).join('')}</div>`}
  const focus = {
    'Upper A':'Chest & rows', 'Lower A':'Quads & calves',
    'Upper B':'Incline press & lats', 'Lower B':'Glutes & hamstrings',
    Cardio:'Walkpad · Elliptical · Treadmill'
  };

  const R=window.GymRecovery;
  const paths={
    bolt:'M13.5 2 4 14h7l-1 8 10-13h-7Z',
    time:'M12 2a10 10 0 1 0 0 20 10 10 0 1 0 0-20ZM12 6v6l4 2',
    calendar:'M5 5h14q2 0 2 2v12q0 2-2 2H5q-2 0-2-2V7q0-2 2-2ZM7 3v4m10-4v4M3 10h18M8 15h.1m4 0h.1m4 0h.1',
    edit:'M4 7h4m4 0h8M4 17h9m4 0h3M8 5v4h4V5ZM13 15v4h4v-4Z',
    check:'m5 12 4 4L19 6',
    chevron:'m9 5 7 7-7 7',
    arrow:'M4 12h16m-6-6 6 6-6 6',
    info:'M12 2a10 10 0 1 0 0 20 10 10 0 1 0 0-20ZM12 11v6M12 7h.01',
    heart:'M3 12h5l2-4 3 8 2-4h6M20 9A5.4 5.4 0 0 0 12 5 5.4 5.4 0 0 0 3 9M5 15l7 6 7-6',
    play:'M6 4v16l14-8Z',
    flag:'M5 21V4c6-4 8 4 15 0v10c-7 4-9-4-15 0',
    rest:'M20 15a9 9 0 1 1-11-11 9 9 0 0 0 11 11Z',
    weights:'M3 10v4M6 6v12M9 8v8m0-4h6m0-4v8m3-10v12m3-8v4',
    cardio:'M2 12h5l3-8 4 16 3-8h5',
    close:'M6 6l12 12M6 18 18 6',
    scan:'M8 3H3v5m13-5h5v5M3 16v5h5m8 0h5v-5M6 12h12',
    history:'M3 12a9 9 0 1 0 2-6M3 3v5h5M12 7v5l3 2'
  };
  function glyph(id,n=18){
    return `<svg aria-hidden="true" width="${n}" height="${n}" viewBox="0 0 24 24" fill="${['play','bolt'].includes(id)?'currentColor':'none'}" stroke="currentColor" stroke-width="${id==='weights'?2.4:1.9}" stroke-linecap="round" stroke-linejoin="round"><path d="${paths[id]}"/></svg>`;
  }
  function art(k) {
    const index=[...C.ROUTINES,'Rest'].indexOf(k);
    return `<span class="training-photo photo-${index}" aria-hidden="true"></span>`;
  }
  // Each share URL contains only an app mode. Sample sessions stay in memory.
  function sampleLog() {
    const log=C.emptyState(),day=new Date(),today=(day.getDay()+6)%7;
    const days=Array.from({length:7},(_,i)=>['weights','cardio','weights','rest','weights','cardio','weights'][(i+7-today)%7]);
    const hour=day.getHours(),hh=h=>String(h).padStart(2,'0');
    log.settings.trainingWindow={days,start:hh(Math.max(0,hour-1))+':00',end:hour>=22?'23:59':hh(hour+2)+':00'};
    const scenarios={
      '1':[['Lower B',39,[0,2,3,4,5]]],
      alternate:[['Lower A',53,[0,2,4]],['Upper A',49,[3]]],
      cardio:[['Upper A',25,[1,2,3,4]]],
      rest:[['Lower B',39,[0,2,3,4,5]],['Upper A',25,[1,2,3,4]]]
    };
    for(const [name,hours,indices] of [
      ['Lower A',226,[0,1,2,3,4,5]],['Upper B',193,[0,1,2,3,4,5]],['Cardio',142,[]],
      ['Upper A',105,[0,1,2,3,4,5]],['Cardio',68,[]],...scenarios[mode]
    ]){
      const time=new Date(+day-hours*3600000);
      const d=C.startSession(name,W,log.sessions,C.dayKey(time));
      d.finishedAt=time.toISOString();d.startedAt=new Date(+time-2600000).toISOString();
      d.difficulty=[39,53,25].includes(hours)?'hard':'medium';d.moodIn='okay';d.moodOut='great';
      if(C.isCardio(d)){Object.assign(d.cardio[0],{minutes:'25',speed:'3.0',done:true})}
      else indices.forEach(i=>{
        const move=d.exercises[i];
        move.feel=d.difficulty;
        move.sets.forEach((set,j)=>Object.assign(set,{weight:move.name.includes('Knee Raise')?'BW':String([65,40,50,35,25,30][i]),reps:String(12-j),done:true}));
      });
      log.sessions.push(d);
    }
    return log;
  }
  function shareLink(linkMode){
    const url=new URL('./',location.href);
    if(linkMode==='demo')url.searchParams.set('demo',demo?mode:'1');
    $('#share-url').value=url.href;
    $('#share-note').textContent=linkMode==='demo'?'The demo uses temporary sample workouts.':'Each person gets their own private training log.';
    document.querySelectorAll('[data-action="link-type"]').forEach(b=>b.setAttribute('aria-pressed',String(linkMode===b.dataset.mode)));
    $('[data-action="native-share"]').hidden=!navigator.share;
  }
  const dateLabel = date=>fmt(date,{weekday:'short',month:'short',day:'numeric'});
  const advise = (now=new Date())=>T.advise(state.settings.trainingWindow,state.sessions,W,C,R,now);
  function routineCards(date=C.dayKey()){
    return `<div class="routine-grid">${C.ROUTINES.map(k=>{
      const active=state.draft?.routine===k;
      const last=C.latestRoutine(k,state.sessions,date);
      return `<article class="split-card" data-card="${k}">
        <button class="split-preview" data-action="preview" data-routine="${k}" data-date="${date}" aria-label="Preview ${k}">
          ${art(k)}
          <span class="split-index" hidden></span>
          <span class="split-copy"><strong>${k}</strong><span class="split-focus">${focus[k]}</span>
          <span class="split-meta">${last?'Last · '+fmt(last.date):k==='Cardio'?'3 activities':'6 exercises · 18 sets'}</span></span>
        </button>
        <div class="split-actions"><button data-action="preview" data-routine="${k}" data-date="${date}" aria-label="View ${k} plan">Preview</button>
        <button data-action="start" data-date="${date}" data-routine="${k}">${active?'Resume':'Start'} ${glyph('arrow',15)}</button></div>
      </article>`;
    }).join('')}</div>`;
  }
  function markRecommendation(view) {
    for(const card of document.querySelectorAll('[data-card]')) {
      const name=card.dataset.card;
      const date=card.querySelector('[data-date]').dataset.date;
      const active=state.draft?.routine===name;
      const pick=!active && view.pick.routine===name && date===C.dayKey();
      const tag=card.querySelector('.split-index');
      tag.hidden=!active&&!pick;
      tag.textContent=active?'In progress':view.opensToday?'Recommended':'Next window';
      card.classList.toggle('up-next',active||pick);
    }
  }
  function previewRoutine(k,date) {
    const dialog=$('#routine-dialog'),cardio=k==='Cardio',active=state.draft?.routine===k;
    const last=C.latestRoutine(k,state.sessions,date);
    const moves=cardio?C.CARDIO_ACTIVITIES.map(name=>({name})):W[k].exercises;
    const plan=active&&!cardio?C.exerciseBlocks(state.draft).flat().map(i=>C.exerciseSpec(k,i,state.draft.exercises[i].name,W)):moves;
    dialog.innerHTML=`<div class="plate-dialog-head"><div><span class="eyebrow">${active?'In progress':'Workout preview'}</span><h2 id="routine-title">${k}</h2></div><button data-action="preview-close" aria-label="Close preview">✕</button></div>
      <div class="preview-art">${art(k)}<div><strong>${focus[k]}</strong><span>${cardio?'3 activities':'6 exercises · 18 sets'}</span></div></div>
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

  function sessionRow(s) {
    const cardio=C.isCardio(s);
    return `<button class="session-row" style="--tone:${tones[s.routine]}" data-action="detail" data-id="${esc(s.id)}">
      <span class="session-icon">${art(s.routine)}</span>
      <span class="row-body"><strong>${s.routine}</strong><p>${fmt(s.date)} · ${cardio?C.cardioMinutes(s)+' min':C.completed(s)+'/18 sets'}</p></span>
      <span class="row-end">${difficultyTag(s.difficulty)}</span>${glyph('chevron',15)}
    </button>`;
  }
  function weekStart(){const d=new Date();d.setHours(12,0,0,0);d.setDate(d.getDate()-((d.getDay()+6)%7));return d}
  const trainingTypes = { weights: 'Weights', cardio: 'Cardio', rest: 'Rest' };
  function reminderSnapshot() {
    const today = C.dayKey();
    const logged = new Set();
    for (const session of state.sessions) {
      if (session.date !== today || !session.finishedAt) continue;
      const cardio = C.isCardio(session);
      if(cardio && session.replacesWeightsOn===today && C.cardioMinutes(session))logged.add(today+':weights');
      if (cardio ? C.cardioMinutes(session) : C.completed(session)) logged.add(`${today}:${cardio ? 'cardio' : 'weights'}`);
    }
    return { plan: T.normalize(state.settings.trainingWindow), zone: Intl.DateTimeFormat().resolvedOptions().timeZone, logged: [...logged].sort() };
  }
  const clockTime = time => new Date(time).toLocaleTimeString(undefined, { hour: 'numeric', minute: '2-digit' });

  let windowInterval, homeDay, dashboard;
  const displayName=pick=>pick.type==='rest'?'Rest day':pick.routine;
  const slotHours=slot=>`${clockTime(slot.start)} – ${clockTime(slot.end)}`;
  const slotDay=slot=>slot.date===C.dayKey()?'Today':dateLabel(slot.date);
  function reasonFor(view) {
    if(view.off)return view.current?`A scheduled rest day. Next up is ${displayName(view.next)} on ${dateLabel(view.current.date)}.`:'No training days scheduled. You can add one in Schedule.';
    const pick=view.pick;
    if(pick.key==='leg-rest')return `Your ${R.MUSCLES[pick.candidates[4].blocked[0]].toLowerCase()} may still be recovering. Give cardio a break.`;
    if(pick.key==='first-lift')return 'Your first split starts here. Save a workout to personalize the next pick.';
    if(view.waitUntil)return `Estimated recovery ends ${slotDay({date:C.dayKey(new Date(view.waitUntil))}).replace('Today','today')} at ${clockTime(view.waitUntil)}, by the time this window opens.`;
    if(pick.key==='cardio-fallback')return pick.reason;
    if(pick.key==='recovery-rest')return 'Every split and cardio would use muscles still in a recovery window.';
    if(pick.key==='rotation')return 'Next in your rotation, with no overlapping recovery estimates.';
    return pick.reason;
  }
  function comparison(view) {
    const {pick,current,off,next}=view;
    const review=off&&current?next:pick;
    const at=review.at;
    const dialog=$('#compare-dialog');
    const label=off&&current?'Next workout window':view.opensToday?'Today’s workout window':'Workout window';
    const sub=current?`${slotDay(current)} · ${slotHours(current)} · ${trainingTypes[current.type]}`:'No training days scheduled';
    dialog.innerHTML=`<div class="plate-dialog-head"><div><span class="eyebrow">${label}</span><h2 id="compare-title">${displayName(review)}</h2></div><button data-action="compare-close" aria-label="Close comparison">${glyph('close')}</button></div>
      <div class="compare-time">${glyph('time',16)} ${sub}</div><p class="compare-why">${esc(off&&current?review.reason:reasonFor(view))}</p>
      <div class="compare-head"><strong>Compare workouts</strong><span>${current&&current.start>Date.now()?'At opening':'Right now'}</span></div>
      <div class="comparison-list">${review.candidates.map(item=>{
        const chosen=item.routine===review.routine;
        const names=item.blocked.map(id=>R.MUSCLES[id]);
        const until=new Date(item.readyAt);
        const remaining=item.remaining>0?Math.ceil(item.remaining/60000):0;
        const left=remaining<60?`${remaining}m`:`${Math.ceil(remaining/60)}h`;
        const noData=item.unknown.length===item.muscles.length;
        const detail=item.blocked.length?names.join(', '):noData?'No strength history':item.unknown.length?`${item.muscles.length-item.unknown.length} of ${item.muscles.length} groups logged`:'All estimated windows elapsed';
        return `<div class="compare-item ${chosen?'chosen':''}"><div><strong>${item.routine}</strong><small>${detail}</small></div>
          <div>${chosen?`<b>${glyph('check',15)} Pick</b>`:remaining?`<b>~${left} more</b>`:noData?'Unlogged':'No overlap'}
          ${remaining?`<small>${C.dayKey(until)===C.dayKey(new Date(at))?'':until.toLocaleDateString(undefined,{weekday:'short'})+' '}${clockTime(until)}</small>`:''}</div></div>`;
      }).join('')}</div>
      <details class="compare-method"><summary>How recommendations work</summary>
        <p>For upcoming sessions, the app checks estimated recovery at opening time. During a window it checks the current time. It follows your last saved lift through Upper A, Lower A, Upper B and Lower B, skipping routines with overlapping recovery estimates.</p>
        <p>Each split includes the direct and supporting muscles of its default exercises. If all four overlap, the app checks your quads, glutes, hamstrings and calves for easy cardio. Scheduled cardio can turn into rest. Planned rest days stay free.</p>
        <p>Unlogged muscles are unknown and do not block a workout. Estimates use saved strength sets and effort ratings. They cannot account for soreness, sleep or fatigue from cardio.</p>
      </details>
      <div class="compare-footer"><a href="#recovery" class="secondary" data-action="compare-close">Muscle map</a><a href="#workouts" class="primary" data-action="compare-close">All workouts ${glyph('arrow',16)}</a></div>`;
    if(!dialog.open){dialog.showModal();dialog.scrollTop=0}
  }
  function windowPanel(view) {
    const {pick,off,current,status,today,opensToday}=view;
    const isRest=pick.type==='rest';
    const name=pick.routine;
    const resume=state.draft?.routine===name;
    const hasDraft=!!state.draft;
    const later=!opensToday&&!off;
    const completed=today?.logged||pick.key==='cardio-logged';
    const category=pick.key==='cardio-fallback'?'Walkpad · Easy pace':focus[name];
    const previewOnly=later||!!view.waitUntil;
    const label=off?'On your schedule':later?'Next window':isRest?'Recovery pick':'Recommended';
    const heading=displayName(pick);
    const primary=hasDraft?
      `<button class="primary" data-action="resume">${glyph('play',15)} Resume ${state.draft.routine}</button>`:
      isRest?`<a class="primary" href="#recovery">${glyph('heart',18)} View recovery</a>`:
      `<button class="primary" data-action="${previewOnly?'preview':'start'}" data-routine="${name}" data-date="${C.dayKey()}">${previewOnly?glyph('scan',16):glyph('play',15)} ${previewOnly?'Preview':'Start'} ${name}</button>`;
    const header=off?'Rest day':completed?'Workout logged':later?'Today’s window closed':status==='open'?'Window open':'Today’s window';
    const secondary=hasDraft&&!resume?`<button class="window-secondary" data-action="preview" data-date="${C.dayKey()}" data-routine="${name}">Preview ${name}</button>`:'';
    return `<div class="feature-main${isRest?' is-rest':''}">
      ${art(name)}
      <div class="feature-content">
        <span class="feature-label">${glyph(isRest?'rest':'bolt',15)} ${label}</span>
        <h2 data-pick="${name}">${heading}</h2>
        <div class="feature-spec">${isRest?off?'Scheduled recovery':'No workout needed':category}</div>
        ${!isRest&&pick.type==='weights'?`<div class="feature-meta">6 exercises <i></i> 18 sets</div>`:!isRest?'<div class="feature-meta">3 activities <i></i> Set your pace</div>':''}
        <div class="feature-actions">${primary}${!isRest&&secondary?secondary:!isRest&&!previewOnly&&!hasDraft?`<button class="window-secondary" data-action="preview" data-date="${C.dayKey()}" data-routine="${name}">Preview</button>`:''}</div>
      </div>
    </div>
    <div class="clock-strip">
      <div class="clock-left"><div class="clock-glyph">${glyph(completed?'check':off?'rest':'time',21)}</div><div><strong>${header}</strong>
        <span>${current?(opensToday?'':slotDay(current)+' · ')+slotHours(current):'No upcoming windows'}</span></div></div>
      ${current?`<div class="countdown"><small>${status==='open'?'Closes in':opensToday?'Opens in':'Next window in'}</small>
        <div><b data-window-days hidden></b><strong role="timer" aria-live="off" data-window-clock></strong></div></div>`:`<button data-action="window-edit" class="text-link">Schedule ${glyph('arrow',14)}</button>`}
      ${status==='open'?'<div class="time-track"><i></i></div>':''}
    </div>
    <button class="decision-note" data-action="compare" aria-label="Why this recommendation? Compare workouts">
      <span class="decision-icon">${glyph('info',19)}</span><span><strong>Why ${isRest?'rest':name}?</strong> ${esc(reasonFor(view))}</span>${glyph('chevron',16)}</button>`;
  }
  function refreshWeek(plan,view) {
    const week=weekStart();
    $('#week-strip').innerHTML=plan.days.map((type,i)=>{
      const day=new Date(week);day.setDate(day.getDate()+i);
      const date=C.dayKey(day),logged=state.sessions.filter(s=>s.date===date),today=date===homeDay;
      const actual=logged.length?(C.isCardio(logged[0])?'cardio':'weights'):today&&view.opensToday?view.pick.type:type;
      const kind=trainingTypes[actual];
      return `<button class="week-day ${today?'today':''} ${logged.length?'trained':''}" data-action="day" data-date="${date}" title="${dateLabel(date)} · ${kind}" aria-label="${dateLabel(date)}, ${kind}${logged.length?', logged '+logged.map(s=>s.routine).join(', '):''}" ${today?'aria-current="date"':''}>
        <span>${T.DAYS[i]}</span><strong>${day.getDate()}</strong><i class="week-icon ${actual}">${glyph(logged.length?'check':actual,17)}</i></button>`;
    }).join('');
    const goal=plan.days.filter(type=>type==='weights').length;
    $('#week-goal').textContent=goal?' / '+goal:'';
  }
  function updateTrainingWindow(force=false) {
    const hud=$('#training-window');
    if(!hud&&!$('#split-banner'))return;
    const now=new Date();
    if(homeDay!==C.dayKey(now)){startDate=C.dayKey(now);return render()}
    if(force||!dashboard||+now>=dashboard.refreshAt||+now<dashboard.loaded){
      dashboard=advise(now);
      dashboard.loaded=+now;
      markRecommendation(dashboard);
      if(hud){
        hud.dataset.status=dashboard.status;
        hud.innerHTML=windowPanel(dashboard);
        refreshWeek(T.normalize(state.settings.trainingWindow),dashboard);
      }
      const banner=$('#split-banner');
      if(banner){
        banner.innerHTML=`<span>${glyph('bolt',18)} ${dashboard.opensToday||dashboard.off?'Today':'Next window'} · ${displayName(dashboard.pick)}</span><span>Compare ${glyph('chevron',15)}</span>`;
      }
      if($('#compare-dialog').open)comparison(dashboard);
    }
    if(!hud||!dashboard.current)return;
    const {current,status}=dashboard;
    const {days,time}=T.formatClock((status==='open'?current.end:current.start)-now);
    const clock=hud.querySelector('[data-window-clock]'),dayCount=hud.querySelector('[data-window-days]');
    if(clock.textContent!==time)clock.textContent=time;
    dayCount.hidden=!days;
    if(days)dayCount.textContent=days+'d';
    if(status==='open')hud.querySelector('.time-track i').style.width=`${Math.min(100,100*(current.end-now)/(current.end-current.start))}%`;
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
    const sessions=sorted(),weekKey=C.dayKey(weekStart()),thisWeek=sessions.filter(s=>s.date>=weekKey);
    const thisMonth=sessions.filter(s=>s.date.startsWith(C.dayKey().slice(0,7)));
    const draft=state.draft;
    const today=new Date();
    const weekTotal=C.uniqueDays(thisWeek);
    return `<div class="today-heading">
      <div><h1>Today</h1><span class="today-date">${today.toLocaleDateString(undefined,{weekday:'long',month:'short',day:'numeric'})}</span></div>
      <button class="window-edit" data-action="window-edit" aria-label="Edit schedule">${glyph('edit',17)} Schedule</button>
      </div>
      ${draft?`<button class="draft-bar" data-action="resume"><span><b>${draft.routine}</b> · ${fmt(draft.date)} · ${C.isCardio(draft)?C.cardioMinutes(draft)+' min':C.completed(draft)+' / 18 sets'}</span>In progress ${glyph('arrow',16)}</button>`:''}
      <div class="dashboard">
        <section id="training-window" class="training-window" aria-label="Workout window timer"></section>
        <section class="week-panel dashboard-panel">
          <div class="section-head"><h2>This week</h2><a class="more-link" href="#calendar">Calendar ${glyph('chevron',14)}</a></div>
          <div id="week-strip" class="week-strip"></div>
          <div class="week-stats">
            <div><strong>${C.uniqueDays(thisWeek.filter(s=>!C.isCardio(s)))}<small id="week-goal"></small></strong><span>Lift days</span></div>
            <div><strong>${Math.round(thisWeek.reduce((n,s)=>n+C.cardioMinutes(s),0)*10)/10}<small> min</small></strong><span>Cardio</span></div>
            <div><strong>${thisWeek.reduce((a,s)=>a+C.completed(s),0)}</strong><span>Sets logged</span></div>
          </div>
        </section>
        <section class="map-tile dashboard-panel">
          <div class="section-head"><h2>Muscle recovery</h2><a class="more-link" href="#recovery">3D map ${glyph('chevron',14)}</a></div>
          <a class="recovery-link" href="#recovery"><div class="figures"><canvas aria-hidden="true"></canvas><canvas aria-hidden="true"></canvas></div><div id="recovery-snapshot"></div></a>
        </section>
      </div>
      <section class="split-library"><div class="section-head"><h2>Your split</h2><a class="more-link" href="#workouts">All workouts ${glyph('chevron',14)}</a></div>${routineCards()}</section>
      <div class="history-home">
        <section><div class="section-head"><h2>Recent sessions</h2><a class="more-link" href="#calendar">View log ${glyph('chevron',14)}</a></div>
        ${sessions.slice(0,3).map(sessionRow).join('')||`<div class="empty">${glyph('history',26)}<strong>Your log starts here</strong>Finish a session to see your sets, effort and mood here.${demo?'':'<a href="?demo=1#today" class="more-link">Explore a sample log →</a>'}</div>`}</section>
        <section><div class="section-head"><h2>Training totals</h2></div><div class="total-grid">
          <span><strong>${weekTotal}</strong>Gym days this week</span><span><strong>${C.uniqueDays(thisMonth)}</strong>Days this month</span>
          <span><strong>${sessions.length}</strong>All-time sessions</span><span><strong>${sessions.reduce((a,s)=>a+C.completed(s),0)}</strong>All-time sets</span>
        </div></section>
      </div>`;
  }
  function recoverySnapshot(force=false) {
    const target=$('#recovery-snapshot');
    if(!target)return;
    const {muscles}=R.analyze(state.sessions,W,C);
    const statuses=Object.fromEntries(Object.entries(muscles).map(([id,data])=>[id,data.status]));
    const count=kind=>Object.values(statuses).filter(value=>value===kind).length;
    const changed=JSON.stringify(statuses);
    if(!force&&target.dataset.statuses===changed)return;
    target.dataset.statuses=changed;
    document.querySelectorAll('.figures canvas').forEach((canvas,index)=>{
      window.GymBodyModel.thumbnail(canvas,statuses,'full',index?Math.PI-.12:-.12);
    });
    target.innerHTML=count('unknown')===12
      ? `<strong>12 muscle groups</strong><p>Log strength sets to see recovery estimates.</p><span class="more-link">Explore model ${glyph('arrow',14)}</span>`
      : [['rest','Rest'],['recovering','Recovering'],['ready','Window elapsed'],['unknown','No data']].filter(([key])=>count(key)).map(([key,label])=>`<span class="muscle-count recovery-${key}"><i></i><b>${count(key)}</b>${label}</span>`).join('');
  }
  function workouts(){
    return `${head('Your training plan','Workouts')}
      ${startDate!==C.dayKey()?`<div class="notice">Logging for ${fmt(startDate,{month:'long',day:'numeric',year:'numeric'})}. <button class="text-link secondary" data-action="date-today">Use today</button></div>`:'<button class="split-banner" data-action="compare" id="split-banner"></button>'}
      ${Object.keys(state.legacyDrafts).length?'<div class="notice">Older undated entries are available in More → Recover old entries.</div>':''}
      ${routineCards(startDate)}
      <details class="panel plan-notes"><summary>Weights &amp; units</summary><p class="muted small">Weights are in pounds. Enter dumbbell loads per hand or use BW for bodyweight. Hold times are in seconds. New workouts use your previous weights and reps.</p></details>`;
  }
  const routineCode = name => name==='Cardio'?'C':name[0]+name.at(-1);
  function calendar(){
    const first=new Date(month.getFullYear(),month.getMonth(),1),count=new Date(month.getFullYear(),month.getMonth()+1,0).getDate(),offset=(first.getDay()+6)%7;
    const monthKey=C.dayKey(first).slice(0,7),monthSessions=state.sessions.filter(s=>s.date.startsWith(monthKey)),daySessions=sorted().filter(s=>s.date===selectedDate);
    return `${head('TRAINING LOG','Calendar')}
      <div class="calendar-layout"><section><div class="panel"><div class="calendar-toolbar"><h2>${first.toLocaleDateString(undefined,{month:'long',year:'numeric'})}</h2><div class="month-switch"><button data-action="month" data-delta="-1" aria-label="Previous month">‹</button><button data-action="calendar-today">Today</button><button data-action="month" data-delta="1" aria-label="Next month">›</button></div></div><div class="calendar-grid">${['M','T','W','T','F','S','S'].map((v,i)=>`<span class="weekday" aria-label="${['Monday','Tuesday','Wednesday','Thursday','Friday','Saturday','Sunday'][i]}">${v}</span>`).join('')}${'<span></span>'.repeat(offset)}${Array.from({length:count},(_,i)=>{const key=C.dayKey(new Date(month.getFullYear(),month.getMonth(),i+1)),ss=state.sessions.filter(s=>s.date===key);return `<button class="calendar-day ${key===C.dayKey()?'today':''} ${key===selectedDate?'selected':''} ${ss.length?'has-session':''}" data-action="select-day" data-date="${key}" aria-pressed="${key===selectedDate}" aria-label="${fmt(key,{month:'long',day:'numeric',year:'numeric'})}, ${ss.length?ss.map(s=>s.routine).join(', '):'No workouts'}"><span>${i+1}</span><span class="day-code">${ss.length?routineCode(ss[0].routine)+(ss.length>1?'+'+(ss.length-1):''):''}</span></button>`}).join('')}</div><div class="calendar-legend">${C.ROUTINES.map(k=>`<span><b>${routineCode(k)}</b> ${k}</span>`).join('')}</div></div><div class="stats"><div class="stat"><strong>${C.uniqueDays(monthSessions)}</strong><span>Gym days</span></div><div class="stat"><strong>${monthSessions.length}</strong><span>Sessions</span></div><div class="stat"><strong>${monthSessions.reduce((a,s)=>a+C.completed(s),0)}</strong><span>Strength sets</span></div></div><p class="muted small cardio-month">Cardio this month: ${monthSessions.reduce((a,s)=>a+C.cardioMinutes(s),0)} minutes</p></section>
      <section class="calendar-selected"><div class="section-head"><h2>${fmt(selectedDate,{weekday:'short',month:'short',day:'numeric'})}</h2><span class="muted small">${daySessions.length} session${daySessions.length===1?'':'s'}</span></div>${daySessions.map(sessionRow).join('')||`<div class="empty"><strong>${selectedDate>C.dayKey()?'Upcoming day':'No workout logged.'}</strong>${selectedDate>C.dayKey()?'Future gym days will appear here after you train.':'Log a workout here or choose another date.'}</div>`}${selectedDate<=C.dayKey()?'<button class="secondary full" style="margin-top:14px" data-action="log-date">＋ Log a workout on this day</button>':''}</section></div>`;
  }

  function logIcon(path,size=18){
    return `<svg aria-hidden="true" width="${size}" height="${size}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="${path}"/></svg>`;
  }
  function logMood(field,value){
    const faces={rough:'M8 16q4-5 8 0',okay:'M8 15h8',great:'M7.5 14q4.5 6 9 0'};
    return `<div class="mood-picker" role="group" aria-label="Mood ${field==='moodIn'?'before':'after'} workout">${Object.entries(moods).map(([v,[,label]])=>
      `<button class="mood-option" data-action="mood" data-field="${field}" data-value="${v}" aria-pressed="${value===v}">${logIcon('M22 12a10 10 0 1 1-20 0 10 10 0 0 1 20 0ZM8.5 9h.35m6.3 0h.35'+faces[v],21)}${label}</button>`
    ).join('')}</div>`;
  }
  function logHeader(d,edit){
    const cardio=C.isCardio(d);
    const title=edit?'Editing session':cardio?'Cardio session':'Strength session';
    const label=cardio?'Walkpad · Elliptical · Treadmill':W[d.routine].subtitle;
    return `<header class="log-mast">
      <div class="log-links"><a class="back-button" href="#today">${logIcon('M19 12H5m6-6-6 6 6 6')} Today</a>
        <label class="log-date" title="Change workout date">${logIcon('M4 5h16v16H4zM8 3v4m8-4v4M4 10h16',15)} ${fmt(d.date,{month:'short',day:'numeric',year:'numeric'})}<input type="date" aria-label="Workout date" data-input="date" value="${d.date}" max="${C.dayKey()}" required></label>
        <button class="secondary small" data-action="discard">${edit?'Cancel edit':'Discard'}</button></div>
      <span class="eyebrow">${title}</span><h1>${esc(d.routine)}</h1><p class="subtitle">${esc(label)}</p>
    </header>`;
  }
  function logFinish(d,edit){
    return `<section class="panel log-finish"><h2>Mood after training</h2>${logMood('moodOut',d.moodOut)}
      <span class="journal-label">Overall difficulty</span>${difficultyPicker(d.difficulty,'difficulty')}
      <label class="journal-label" for="notes">Notes</label><textarea id="notes" data-input="notes" maxlength="10000" placeholder="Anything to remember next time?">${esc(d.notes)}</textarea></section>
      <button class="primary full" data-action="finish">${edit?'Save session changes':C.isCardio(d)?'Finish &amp; save cardio':'Finish &amp; save workout'} ${logIcon('M4 12l5 5L20 6')}</button>
      <p class="save-note">${demo?'Demo changes reset when you reload.':blocked?'Saving unavailable. Export stored data in More.':'Progress saves on this device.'}</p>`;
  }
  function blockTools(index,position,count){
    const label=index===4&&C.hasSuperset(state.draft)?'superset':esc(state.draft.exercises[index].name);
    return `<div class="block-tools">
      <button class="move-button" data-action="move" data-index="${index}" data-delta="-1" aria-label="Move ${label} up" ${position===0?'disabled':''}>${logIcon('M6 15l6-6 6 6')}</button>
      <button class="move-button" data-action="move" data-index="${index}" data-delta="1" aria-label="Move ${label} down" ${position===count-1?'disabled':''}>${logIcon('M6 9l6 6 6-6')}</button>
    </div>`;
  }
  function setRow(d,i,j){
    const active=d.exercises[i],owner=C.setOwner(active,j),record=owner?.data||active,s=record.sets[j],name=owner?.name||active.name;
    const e=C.exerciseSpec(d.routine,i,name,W),locked=!!owner&&name!==active.name,secs=e.name==='Plank';
    return `<div class="set-entry" id="set-${i}-${j}">
      <div class="set-row"><span>${j+1}</span>${weightControl(s,name,i,j,locked)}
        <input aria-label="${esc(name)} set ${j+1} ${secs?'seconds':'reps'}" inputmode="numeric" maxlength="8" data-input="reps" data-index="${i}" data-set="${j}" value="${esc(s.reps)}" placeholder="${esc(e.reps.split(' ')[0])}" ${locked?'disabled':''}>
        <button class="set-check" data-action="set" data-index="${i}" data-set="${j}" aria-label="${esc(name)} set ${j+1} completed" aria-pressed="${!!owner}">${owner?'✓':'○'}</button>
      </div>
      ${locked?`<p class="set-credit">Completed with ${esc(name)} · ${esc(e.unit||'BW')}. Tap ✓ to undo.</p>`:''}
      ${C.canRepeat(active,j)?`<button class="repeat-set" data-action="repeat" data-index="${i}" data-set="${j}" aria-label="Copy ${esc(name)} set ${j} into set ${j+1}">${logIcon('M9 9h11v12H9zM5 15H3V3h11v2',14)} Repeat set ${j}</button>`:''}
    </div>`;
  }
  function setHeading(e){
    return `<div class="set-heading"><span>Set</span><span>Weight ${e.unit?'('+esc(e.unit)+')':'/ BW'}</span><span>${e.name==='Plank'?'Sec':'Reps'}</span><span>Done</span></div>`;
  }
  function weightControl(set,name,index,round,locked){
    if(C.isBodyWeight(set.weight))return locked?'<span class="bw-value">BW</span>':`<button class="bw-value" data-action="weight-mode" data-index="${index}" data-set="${round}" data-mode="load" aria-label="${esc(name)} set ${round+1} weight BW, switch to added weight">BW ${logIcon('M7 10l5 5 5-5',15)}</button>`;
    return `<div class="weight-control">
      <input aria-label="${esc(name)} set ${round+1} weight" inputmode="decimal" maxlength="40" data-input="weight" data-index="${index}" data-set="${round}" value="${esc(set.weight)}" placeholder="—" ${locked?'disabled':''}>
      ${locked?'':`<button class="plate-open" data-action="plate-open" data-index="${index}" data-set="${round}" title="Plate calculator" aria-label="Plate calculator for ${esc(name)} set ${round+1}">${logIcon('M6 2h12a2 2 0 0 1 2 2v16a2 2 0 0 1-2 2H6a2 2 0 0 1-2-2V4a2 2 0 0 1 2-2ZM8 7h8M8 12h.1m3.9 0h.1m3.9 0h.1M8 17h.1m3.9 0h.1m3.9 0h.1',19)}</button>
      <button class="bw-toggle" data-action="weight-mode" data-index="${index}" data-set="${round}" data-mode="bw" aria-label="Use BW for ${esc(name)} set ${round+1}">BW</button>`}
      ${set.plateLoad?`<span class="plate-caption">${esc(plateDescription(set.plateLoad))}</span>`:''}
    </div>`;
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
    const last=C.latestRoutine(d.routine,state.sessions,d.date,d.id);
    if(!last)return '';
    return `<aside class="previous-workout" aria-label="Previous workout">
      <span>Last ${esc(d.routine)} · ${fmt(last.date)}</span>${difficultyTag(last.difficulty)}
      <span>${moods[last.moodIn]?.[1]||'—'} → ${moods[last.moodOut]?.[1]||'—'}</span>
    </aside>`;
  }
  function exerciseIntro(d,i){
    const x=d.exercises[i],e=C.exerciseSpec(d.routine,i,x.name,W);
    const prior=C.previousExercise(x.name,state.sessions,d.date,d.id,d.routine),prev=prior?.data;
    const history=prev?.sets.filter(s=>s.done).map(s=>esc(loggedLoad(s,e.unit))+' × '+esc(s.reps)+(x.name==='Plank'?' sec':''));
    return `<div class="exercise-head">
        <div class="exercise-title"><h3>${esc(x.name)}</h3><p class="meta">3 sets · ${esc(e.reps)}${e.unit?' · '+esc(e.unit):''}</p></div>
        ${C.exerciseOptions(d.routine,i,W).length>1?`<button class="swap-button" data-action="swap-open" data-index="${i}" aria-label="Swap ${esc(x.name)}">${logIcon('M3 7h17l-4-4M21 17H4l4 4',16)} Swap</button>`:''}
      </div>
      <details data-cue="${i}"><summary>Form cues</summary><p>${esc(e.cue)}</p></details>
      <div class="previous">${prev?`<span>Last ${esc(prior.session.routine)} · ${fmt(prior.session.date)}</span>${difficultyTag(prev.feel)}<p>${history.join(' / ')}</p>`:`<span>Reference</span> ${esc(e.last)}`}</div>`;
  }
  function exerciseFooter(d,i,showRest=true){
    const x=d.exercises[i],e=C.exerciseSpec(d.routine,i,x.name,W);
    return `<div class="exercise-footer">
      <div><span class="eyebrow">${showRest?'Difficulty':esc(x.name)+' · Difficulty'}</span>${difficultyPicker(x.feel,'feel',i)}</div>
      ${showRest?`<button class="rest-button" data-action="rest" data-seconds="${e.rest}">${logIcon('M21 14a9 9 0 1 1-18 0 9 9 0 1 1 18 0ZM10 2h4M12 5V2m0 12 3-4',16)} Rest ${Math.floor(e.rest/60)}:${String(e.rest%60).padStart(2,'0')}</button>`:''}
    </div>`;
  }
  function exerciseList(d){
    const blocks=C.exerciseBlocks(d);
    return blocks.map((block,position)=>{
      const i=block[0],e=C.exerciseSpec(d.routine,i,d.exercises[i].name,W);
      if(block.length===1)return `<article class="exercise-card workout-block" data-block="${i}"><div class="block-toolbar"><span class="exercise-number">${String(position+1).padStart(2,"0")} <small> / ${String(blocks.length).padStart(2,"0")}</small></span>${blockTools(i,position,blocks.length)}</div>${exerciseIntro(d,i)}${setHeading(e)}${d.exercises[i].sets.map((s,j)=>setRow(d,i,j)).join('')}${exerciseFooter(d,i)}</article>`;
      const rounds=[0,1,2].filter(j=>C.roundComplete(d,j)).length;
      return `<article class="exercise-card workout-block superset-block" data-block="4"><div class="block-toolbar"><div><span class="eyebrow" style="margin-bottom:4px">LINKED BICEPS + TRICEPS</span><h2>Superset · 3 rounds</h2></div>${blockTools(4,position,blocks.length)}</div><p class="muted small">Biceps, then triceps. Rest after both sets. <strong id="superset-progress">${rounds} / 3 rounds complete</strong></p><div class="superset-intros">${block.map(index=>`<div>${exerciseIntro(d,index)}</div>`).join('')}</div>${[0,1,2].map(j=>`<section class="superset-round ${C.roundComplete(d,j)?'round-complete':''}" aria-label="Superset round ${j+1}"><h3>Round ${j+1}<span class="round-status">${C.roundComplete(d,j)?'✓ Complete':`${Number(!!C.setOwner(d.exercises[4],j))+Number(!!C.setOwner(d.exercises[5],j))} / 2 complete`}</span></h3>${block.map(index=>{const spec=C.exerciseSpec(d.routine,index,d.exercises[index].name,W);return `<div class="round-exercise"><strong>${esc(d.exercises[index].name)}</strong><p class="muted small">${esc(spec.reps)} · ${esc(spec.unit)}</p>${setHeading(spec)}${setRow(d,index,j)}</div>`}).join('')}</section>`).join('')}${block.map(index=>exerciseFooter(d,index,false)).join('')}<button class="rest-button" style="margin-top:12px" data-action="rest" data-seconds="${Math.max(...block.map(index=>C.exerciseSpec(d.routine,index,d.exercises[index].name,W).rest))}">Rest between rounds</button></article>`;
    }).join('');
  }

  function walkingSection(kind,d){
    const warm=kind==='warmup',done=warm?d.warmupComplete:d.cooldownStatus==='complete',skipped=!warm&&d.cooldownStatus==='skipped';
    const label=warm?'Warm-up':'Cool-down';
    return `<section class="panel walking-panel" aria-label="${label}">
      <div><h2>${label}${warm?'':' <small>· optional</small>'}</h2>
        <p class="muted small" id="${kind}-status">${warm?'Treadmill walk':'Walk'} · 5 min${skipped?' · Skipped':''}</p>
      </div>
      <div class="walking-actions">
        ${warm?`<button class="${done?'primary':'secondary'}" data-action="warmup" aria-pressed="${!!done}" aria-label="Warm-up complete">${logIcon('M4 12l5 5L20 6',15)} ${done?'Done':'Complete'}</button>`:
          `<button class="${done?'primary':'secondary'}" data-action="cooldown" data-value="complete" aria-pressed="${done}">${done?'✓ Done':'Complete'}</button><button class="secondary" data-action="cooldown" data-value="skipped" aria-pressed="${skipped}">Skip</button>`}
      </div>
    </section>`;
  }
  function exerciseNav(d){
    return `<details class="exercise-nav panel"><summary>Jump to exercise</summary><div>
      ${C.exerciseBlocks(d).map((block,i)=>`<button class="secondary" data-action="jump" data-index="${block[0]}"><span>0${i+1}</span>${block.map(index=>esc(d.exercises[index].name)).join(' + ')}</button>`).join('')}
    </div></details>`;
  }
  function cardioRows(d){
    return d.cardio.map(item=>`<p><strong>${esc(item.activity)}</strong><span>${item.done?`${esc(item.minutes)} min · ${Number(item.speed).toFixed(1)} ✓`:'—'}</span></p>`).join('');
  }
  function cardioActivityPanel(d){
    const index=d.activeCardio,r=d.cardio[index],speed=C.validSpeed(r.speed)?Number(r.speed).toFixed(1):'';
    return `<div class="cardio-options" role="group" aria-label="Cardio activity">
      ${d.cardio.map((item,i)=>`<button class="secondary" data-action="cardio-activity" data-index="${i}" aria-label="${esc(item.activity)}" aria-pressed="${i===index}">${['Walkpad','Elliptical','Treadmill'][i]}${item.done?' ✓':''}</button>`).join('')}
      </div>
      <section class="panel cardio-panel" aria-label="Cardio activity log"><h2>${esc(r.activity)}</h2>
        <div class="cardio-fields"><label>Duration · min<input type="number" min="0.1" max="1440" step="0.1" inputmode="decimal" data-input="cardio-minutes" value="${esc(r.minutes)}" placeholder="0"></label>
        <label>Speed · 0–10<input type="number" min="0" max="10" step="0.1" inputmode="decimal" data-input="cardio-speed" value="${speed||esc(r.speed)}" aria-label="Cardio speed"></label></div>
        <div class="minute-presets" role="group" aria-label="Quick duration in minutes">${[10,15,20,30,45].map(n=>`<button data-action="minutes" data-minutes="${n}" aria-pressed="${Number(r.minutes)===n}">${n}m</button>`).join('')}</div>
        <div class="speed-labels"><span>0.0</span><output id="speed-output">${speed||'—'}</output><span>10.0</span></div>
        <input class="speed-slider" type="range" min="0" max="10" step="0.1" aria-label="Speed slider" data-input="cardio-slider" value="${speed||'3.0'}">
        <p class="muted small">Match the speed on your machine.</p>
        <button class="${r.done?'primary':'secondary'} full" data-action="cardio-complete" aria-pressed="${r.done}">${r.done?'✓ Activity complete':'Mark activity complete'}</button>
      </section>
      <section class="panel cardio-summary"><h2>Activity log</h2><div class="cardio-log">${cardioRows(d)}</div><p id="cardio-total">${C.cardioMinutes(d)} minutes completed</p></section>`;
  }
  function updateCardioSummary(d){
    const item=d.cardio[d.activeCardio];
    document.querySelectorAll('[data-action="minutes"]').forEach(b=>b.setAttribute('aria-pressed',String(Number(item.minutes)===Number(b.dataset.minutes))));
    const current=document.querySelector('[data-action="cardio-activity"][aria-pressed="true"]');
    current.textContent=['Walkpad','Elliptical','Treadmill'][d.activeCardio]+(item.done?' ✓':'');
    $('.cardio-log').innerHTML=cardioRows(d);
    $('#cardio-total').textContent=C.cardioMinutes(d)+' minutes completed';
  }
  function cardioSession(d){
    const edit=state.sessions.some(s=>s.id===d.id);
    return `<div class="session-content log-session log-cardio">
      ${logHeader(d,edit)}${previousWorkout(d)}
      <section class="panel log-checkin"><h2>Mood before training</h2>${logMood('moodIn',d.moodIn)}</section>
      <div id="cardio-activity-panel">${cardioActivityPanel(d)}</div>
      ${logFinish(d,edit)}
    </div>`;
  }
  function cardioDetail(s){return `<div class="session-content" style="--tone:var(--accent)"><a class="back-button" href="#calendar">← Your calendar</a><span class="eyebrow">${fmt(s.date,{weekday:'long',month:'long',day:'numeric',year:'numeric'})}</span><h1>Cardio</h1><p class="subtitle">${C.cardioMinutes(s)} minutes completed · ${difficultyTag(s.difficulty)}</p><div class="panel" style="margin-top:24px"><div class="detail-grid"><div class="detail-metric">Coming in<strong>${moods[s.moodIn]?.join(' ')||'Not recorded'}</strong></div><div class="detail-metric">Leaving<strong>${moods[s.moodOut]?.join(' ')||'Not recorded'}</strong></div></div>${s.notes?`<p class="note-text">${esc(s.notes)}</p>`:''}</div><div class="panel"><h2>Your cardio log</h2>${s.cardio.filter(r=>r.done).map(r=>`<div class="history-exercise"><h3>${esc(r.activity)}</h3><p>${esc(r.minutes)} minutes · speed ${Number(r.speed).toFixed(1)}</p></div>`).join('')}</div><div class="edit-actions"><button class="secondary" data-action="edit" data-id="${esc(s.id)}">Edit session</button><button class="danger" data-action="delete" data-id="${esc(s.id)}">Delete session</button></div></div>`}

  function session(){
    const d=state.draft;
    if(!d)return `${head('Workout log','Choose a workout')}<a href="#workouts" class="text-link">Open your split →</a>`;
    if(C.isCardio(d))return cardioSession(d);
    C.prepareSession(d);
    const edit=state.sessions.some(s=>s.id===d.id);
    const sets=C.completed(d);
    return `<div class="session-content log-session">
      ${logHeader(d,edit)}${previousWorkout(d)}
      <section class="panel log-checkin"><h2>Mood before training</h2>${logMood('moodIn',d.moodIn)}</section>
      <div id="warmup-section">${walkingSection('warmup',d)}</div>
      <div class="session-progress">
        <div><div class="progress-line"><strong>${d.routine}</strong><span id="completed-label">${sets} / 18 sets</span></div>
          <div class="progress-track" role="progressbar" aria-label="Completed sets" aria-valuemin="0" aria-valuemax="18" aria-valuenow="${sets}"><span id="completed-bar" style="width:${sets/18*100}%"></span></div>
        </div>
        <button data-action="next-set">${C.nextSet(d)?'Next set ↓':'Check out ↓'}</button>
      </div>
      ${exerciseNav(d)}
      <div id="exercise-list">${exerciseList(d)}</div>
      <div id="cooldown-section">${walkingSection('cooldown',d)}</div>
      ${logFinish(d,edit)}
    </div>`;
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
  function settings(){return `${head('Gym Companion','Settings')}<div class="settings-grid"><section><div class="panel"><h2>Training preferences</h2><label class="setting-toggle"><span>Start rest after completing a set<span class="muted small" style="display:block">Uses the exercise’s preset rest time.</span></span><input type="checkbox" data-input="autoRest" ${state.settings.autoRest?'checked':''}></label></div><div class="panel"><h2>Workout backups</h2><p class="muted small" style="margin-top:10px">${state.sessions.length} saved sessions. Records stay in this browser on this device. Export a backup to keep a copy or transfer to another phone. Clearing browser data removes local records.</p><div class="settings-list"><button data-action="export">↓ Export workout backup</button><button data-action="import">↑ Import & merge backup</button>${!demo&&!blocked&&localStorage.getItem(SAFETY_KEY)?'<button data-action="export-pre-update">↓ Export pre-update safety backup</button>':''}${blocked?'<button data-action="export-raw">↓ Export stored data for recovery</button>':''}</div><p class="muted small" style="margin-top:12px">Import adds sessions with new IDs. Existing sessions stay unchanged. A backup’s in-progress session is recovered only if you have no active session.</p></div>${Object.keys(state.legacyDrafts).length?`<div class="panel"><h2>Recover old entries</h2><p class="muted small" style="margin-top:8px">Your previous app had no dates. Open these entries, choose their actual date, and finish to put them on the calendar.</p><div class="settings-list">${Object.keys(state.legacyDrafts).map(k=>`<button data-action="legacy" data-routine="${esc(k)}">Recover ${esc(k)} →</button>`).join('')}</div></div>`:''}</section><section><div class="panel"><h2>Put Gym on your home screen</h2><p class="muted small" style="margin-top:10px">Open the published link in your phone’s browser.</p>${installPrompt?'<button class="primary full" style="margin-top:14px" data-action="install">Install Gym Companion</button>':''}<ol class="install-steps"><li><b>iPhone:</b> Safari → Share → Add to Home Screen.</li><li><b>Android:</b> Chrome menu → Install app or Add to Home screen.</li><li>Launch from your home screen next time.</li></ol><p class="muted small" style="margin-top:13px">Offline access is available after the first visit and successful app download. This browser and your home-screen app may use separate storage; export/import if moving between them.</p></div><div class="panel"><span class="eyebrow">GYM COMPANION · V5</span><h2>Share the app</h2><p class="muted small" style="margin:10px 0 16px">Send the app or a sample workout log to a friend. Your own entries stay private.</p><button data-action="share-open" class="primary">Share link</button> ${demo?'':'<a class="more-link" href="?demo=1#today">Try the demo →</a>'}</div></section></div>`}
  let unmountRecovery;
  function render(){
    if($('#routine-dialog').open)$('#routine-dialog').close();
    unmountRecovery?.();
    unmountRecovery = undefined;
    clearInterval(windowInterval);
    dashboard=undefined;
    if($('#compare-dialog').open)$('#compare-dialog').close();
    const hash=location.hash.slice(1)||'today',route=hash.split('/')[0];
    document.querySelectorAll('[data-nav]').forEach(a=>{const active=a.dataset.nav===(route==='detail'?'calendar':route==='session'?'workouts':route);a.classList.toggle('active',active);if(active)a.setAttribute('aria-current','page');else a.removeAttribute('aria-current')});
    if (route === 'recovery') {
      unmountRecovery = window.GymRecoveryView.mount($('#app'), { sessions: state.sessions, draft: state.draft, workouts: W, core: C, esc, fmt, loggedLoad, difficultyTag });
    } else {
      $('#app').innerHTML=route==='calendar'?calendar():route==='workouts'?workouts():route==='session'?session():route==='detail'?detail(decodeURIComponent(hash.slice(7))):route==='settings'?settings():home();
    }
    document.body.dataset.route=route;
    if ($('#training-window') || $('#split-banner')) {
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
    state.draft=C.startSession(routine,W,state.sessions,date);
    if(routine==='Cardio' && date===C.dayKey()) {
      const view=advise();
      if(view.opensToday && view.pick.key==='cardio-fallback')state.draft.replacesWeightsOn=date;
    }
    save();stopRest();go('session');
  }
  function startRest(seconds){clearInterval(restInterval);rest={end:Date.now()+seconds*1000,remaining:seconds,paused:false};$('#timer').hidden=false;document.body.classList.add('timer-open');$('#timer-toggle').textContent='Pause';restInterval=setInterval(tickRest,250);tickRest()}
  function tickRest(){const n=rest.paused?rest.remaining:Math.max(0,Math.ceil((rest.end-Date.now())/1000));$('#timer-time').textContent=n?`${String(Math.floor(n/60)).padStart(2,'0')}:${String(n%60).padStart(2,'0')}`:'Ready';if(!n&&!rest.paused){clearInterval(restInterval);rest.paused=true;rest.remaining=0;$('#timer-toggle').textContent='Restart';navigator.vibrate?.([150,100,150]);toast('Rest complete. Ready for your next set.')}}
  function stopRest(){clearInterval(restInterval);$('#timer').hidden=true;document.body.classList.remove('timer-open');rest={end:0,remaining:0,paused:false}}
  function download(data,name){const url=URL.createObjectURL(new Blob([data],{type:'application/json'})),a=document.createElement('a');a.href=url;a.download=name;a.click();setTimeout(()=>URL.revokeObjectURL(url),1000)}
  document.addEventListener('click',async event=>{
    const b=event.target.closest('[data-action]');if(!b)return;const a=b.dataset.action,d=state.draft;
    try{

      if(a==='compare')return comparison(advise());
      if(a==='compare-close')return $('#compare-dialog').close();
      if(a==='share-open'){shareLink(demo?'demo':'app');return $('#share-dialog').showModal()}
      if(a==='share-close')return $('#share-dialog').close();
      if(a==='link-type')return shareLink(b.dataset.mode);
      if(a==='copy-link') {
        try{await navigator.clipboard.writeText($('#share-url').value);$('#share-note').textContent='Link copied.'}
        catch{$('#share-url').select();$('#share-note').textContent='Copy the selected link.'}
        return;
      }
      if(a==='native-share'){
        try{await navigator.share({title:'Gym Companion',url:$('#share-url').value})}
        catch(error){if(error.name!=='AbortError')$('#share-note').textContent='Share unavailable. Use Copy link.'}
        return;
      }
      if(demo&&['reminders-open','export','export-pre-update','export-raw','import','install'].includes(a)){
        return toast('Exit the sample demo to use this feature.');
      }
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
        if(!save()){state.sessions=old;state.draft=draft;return toast('Could not save. Export a backup in More to keep your progress.')}if(d.legacyRoutine){delete state.legacyDrafts[d.legacyRoutine];save()}selectedDate=finished.date;month=new Date(finished.date+'T12:00:00');month.setDate(1);startDate=C.dayKey();stopRest();go('detail/'+encodeURIComponent(finished.id));toast(demo?'Added to the demo calendar until reload.':'Workout saved to your calendar.');return}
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
  document.addEventListener('change',event=>{const el=event.target;if(el.dataset.input==='date'&&state.draft){if(!C.validDate(el.value)||el.value>C.dayKey()){el.value=state.draft.date;toast('Choose today or an earlier workout date.');return}state.draft.date=el.value;if(state.draft.replacesWeightsOn!==el.value)delete state.draft.replacesWeightsOn;save();render()}});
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
    updateTrainingWindow(true);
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
    artResize=setTimeout(()=>{recoverySnapshot(true)},180);
  });
  window.addEventListener('hashchange',()=>{render();window.scrollTo({top:0,behavior:'instant'})});
  window.addEventListener('beforeinstallprompt',event=>{event.preventDefault();installPrompt=event;if(location.hash==='#settings')render()});
  function connection(){const el=$('#connection');el.classList.toggle('offline',!navigator.onLine);el.textContent=demo?'Demo':navigator.onLine?'On device':'Offline';el.title='Workout data is saved locally in this browser.'}
  window.addEventListener('online',connection);window.addEventListener('offline',connection);document.addEventListener('visibilitychange',()=>{if(!$('#timer').hidden)tickRest();if(!document.hidden){updateTrainingWindow(true);recoverySnapshot()}});
  // Avoid overwriting a newer session from another tab with this tab's stale state.
  window.addEventListener('storage',event=>{if(!demo&&event.key===KEY){try{state=event.newValue?C.validateBackup(JSON.parse(event.newValue),W):C.emptyState();state.settings??={autoRest:true};state.legacyDrafts??={};C.upgradeDraft(state.draft,W);render();phoneReminders?.sync();toast('Updated from another open tab.')}catch{warning('Data changed in another tab and could not be read. Export your data before reloading.');blocked=true}}});
  if('serviceWorker' in navigator)window.addEventListener('load',()=>{navigator.serviceWorker.register('./sw.js').catch(()=>{console.info('Offline support unavailable in this browser context.')})});
  if(!demo)phoneReminders = window.GymPhoneReminders.mount({ snapshot: reminderSnapshot, toast });
  connection();render();
})();
