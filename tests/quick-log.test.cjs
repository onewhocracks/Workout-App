const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const vm = require('node:vm');
const C = require('../core.js');
const context = { window: {} };
vm.runInNewContext(fs.readFileSync(require.resolve('../workouts.js'),'utf8'), context);
const W = context.window.WORKOUTS;
const make = k => C.startSession(k, W, []);

test('next set follows reordered groups, alternates superset rounds, and skips prior work', () => {
  const d = make('Upper B');
  for(let i=0;i<4;i++)C.moveExercise(d,4,-1);
  for(const e of d.exercises)for(const s of e.sets)Object.assign(s,{weight:'30',reps:'10'});
  C.toggleSet(d,5,1);
  const sequence=[];
  while(C.nextSet(d)){
    const {index,round}=C.nextSet(d);
    sequence.push([index,round]);
    assert.equal(C.toggleSet(d,index,round),true);
  }
  assert.deepEqual(sequence.slice(0,6),[[4,0],[5,0],[4,1],[4,2],[5,2],[0,0]]);
  assert.equal(C.completed(d),18);
  assert.equal(C.nextSet(make('Cardio')),null);
  C.toggleSet(d,0,1);
  assert.deepEqual(C.nextSet(d),{index:0,round:1});
});
test('repeat copies a plate recipe by value and never credits the following set', () => {
  const d=make('Upper A'), sets=d.exercises[0].sets;
  C.applyPlateLoad(d,0,0,{base:'20',mode:'pair',counts:[1,1,0,0,1]});
  sets[0].reps='12';
  assert.equal(C.repeatSet(d,0,1),false);
  C.toggleSet(d,0,0);
  assert.equal(C.repeatSet(d,0,1),true);
  assert.deepEqual(sets[1],{...sets[0],done:false});
  assert.notEqual(sets[0].plateLoad.counts,sets[1].plateLoad.counts);
  assert.equal(C.completed(d),1);
  assert.equal(C.validateSession(d,W,false),d);
});
test('repeat respects swapped exercise ownership in both source and target sets', () => {
  const d=make('Upper A');
  const original=d.exercises[0].name;
  Object.assign(d.exercises[0].sets[0],{done:true,reps:'8',weight:'95'});
  C.swapExercise(d,0,'Flat Dumbbell Bench Press',W);
  assert.equal(C.repeatSet(d,0,1),false);
  Object.assign(d.exercises[0].sets[1],{done:true,reps:'7',weight:'40'});
  C.swapExercise(d,0,original,W);
  assert.equal(C.repeatSet(d,0,1),false);
  assert.equal(C.setOwner(d.exercises[0],1).data.sets[1].weight,'40');
  assert.deepEqual(C.nextSet(d),{index:0,round:2});
});
test('repeat preserves BW and plank seconds without duplicating a finished record',()=>{
  const d=make('Lower A');
  Object.assign(d.exercises[5].sets[0],{done:true,reps:'17'});
  assert.equal(C.repeatSet(d,5,1),true);
  assert.deepEqual(d.exercises[5].sets[1],{weight:'BW',reps:'17',done:false});
  C.toggleSet(d,5,1);
  assert.equal(C.repeatSet(d,5,1),false);
  assert.equal(C.completed(d),2);
});
