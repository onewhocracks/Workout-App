const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const vm = require('node:vm');
const R = require('../recovery.js'), T = require('../training-window.js'), C = require('../core.js');
const context = {window:{}};
vm.runInNewContext(fs.readFileSync(require.resolve('../workouts.js'),'utf8'),context);
const W = context.window.WORKOUTS;
const monday=hour=>new Date(2026,11,14,hour);
const at=(hour,log=[],plan=T.DEFAULT)=>T.advise(plan,log,W,C,R,monday(hour));
function saved(k,dt,slot=0){
  const s=C.startSession(k,W,[],C.dayKey(dt));
  s.finishedAt=dt.toISOString();
  if(k==='Cardio')Object.assign(s.cardio[0],{minutes:'20',done:true});
  else Object.assign(s.exercises[slot].sets[0],{weight:'35',reps:'10',done:true});
  return s;
}
test('a planned rest day stays visible with a separate next workout and no timer on all-rest schedules',()=>{
  const days=['rest','weights','rest','rest','rest','rest','rest'];
  const plan={...T.DEFAULT,days};
  const view=at(9,[],plan);
  assert.equal(view.pick.routine,'Rest');
  assert.equal(view.next.routine,'Upper A');
  assert.equal(view.refreshAt,+monday(24));
  assert.equal(at(9,[],{...plan,days:days.map(()=>'rest')}).current,null);
});
test('a future opening recommendation is clearly distinguished from training now',()=>{
  const log=[saved('Upper A',monday(-8),1)];
  const before=at(10,log);
  assert.equal(before.pick.routine,'Lower A');
  assert.equal(before.waitUntil,+monday(16));
  assert.equal(before.refreshAt,+monday(16));
  assert.equal(at(16,log).waitUntil,null);
  assert.equal(at(16,log).refreshAt,+monday(17));
  assert.equal(at(17,log).refreshAt,+monday(20));
  assert.equal(at(20,log).opensToday,false);
});
test('a saved recommended walk completes its weights window and unrelated cardio does not',()=>{
  const walk=saved('Cardio',monday(17));
  assert.equal(at(18,[walk]).opensToday,true);
  walk.replacesWeightsOn=walk.date;
  const log=C.validateBackup({...C.emptyState(),sessions:[walk]},W).sessions;
  assert.equal(at(18,log).opensToday,false);
  assert.equal(at(18,log).today.logged,true);
  assert.equal(C.completed(walk),0);
  assert.equal(C.cardioMinutes(walk),20);
  walk.replacesWeightsOn='2026-12-13';
  assert.equal(at(18,[walk]).opensToday,true);
});
test('the live window re-evaluates when supporting work stops blocking a split',()=>{
  const log=[saved('Upper A',monday(-6),1)];
  const view=at(17,log);
  assert.equal(view.pick.key,'cardio-fallback');
  assert.equal(view.refreshAt,+monday(18));
  assert.equal(at(18,log).pick.routine,'Lower A');
});
