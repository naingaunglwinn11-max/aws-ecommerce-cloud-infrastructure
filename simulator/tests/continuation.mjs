import assert from 'node:assert/strict';
import {scenes} from '../src/scenarios.js';
import {moreScenes} from '../src/extended.js';
import {stateAt,stateSpecs} from '../src/state.js';
import {Engine} from '../src/engine.js';
let pending=null, serial=0;
globalThis.requestAnimationFrame=fn=>{pending=fn;return ++serial};
globalThis.cancelAnimationFrame=()=>{pending=null};
let branches=0,frames=0,checks=0;
for(const [scene,def] of Object.entries({...scenes,...moreScenes}))for(const [branch,v] of Object.entries(def.variants)){
 branches++;assert(stateSpecs[scene]?.[branch]);
 const snapshots=v.steps.map((_,i)=>stateAt(scene,branch,i));
 assert(snapshots.every(x=>x&&Object.keys(x).length));
 const e=new Engine(()=>{});e.load(v.steps);
 for(let i=0;i<v.steps.length;i++){assert.equal(e.snapshot().index,i,`${scene}/${branch} forward ${i}`);assert.deepEqual(stateAt(scene,branch,e.snapshot().index),snapshots[i]);e.forward();checks++;}
 assert.equal(e.pos,e.total);
 for(let i=v.steps.length-2;i>=0;i--){e.back();assert.equal(e.snapshot().index,i);assert.deepEqual(stateAt(scene,branch,e.snapshot().index),snapshots[i]);checks++;}
 for(const speed of [.5,1,2]){e.restart();e.speed=speed;const seen=new Set();e.play();let t=0,guard=0;while(e.running&&guard++<10000){assert(pending);const cb=pending;pending=null;cb(t+=100);frames++;seen.add(e.snapshot().index);}assert(!e.running);assert.equal(e.pos,e.total);assert.equal(seen.size,v.steps.length);assert.equal(pending,null);}
 e.restart();e.play();assert(pending);e.load(v.steps);assert.equal(pending,null);assert(!e.running);assert.equal(e.pos,0);
}
const end=(s,b)=>stateAt(s,b,999);
assert.equal(end('access','staticHit').StaticFetches,0);assert.equal(end('access','staticMiss').StaticFetches,1);assert.equal(end('access','rejected').Target,'NONE');assert.equal(end('product','hit').SQLReads,0);assert.equal(end('product','miss').SQLReads,1);
assert.equal(end('security','blocked').Origin,'NOT CONTACTED');
assert.equal(end('checkout','accepted').CommittedOrders,1);assert.equal(end('checkout','accepted').OutboxRows,1);assert.equal(stateAt('checkout','accepted',5).CommittedOrders,0);
assert.equal(stateAt('orders','success',6).PaymentIntents,0);assert.equal(stateAt('orders','success',7).PaymentIntents,1);assert.equal(stateAt('orders','success',10).NotificationIntents,0);assert.equal(end('orders','success').NotificationIntents,1);assert.equal(end('orders','success').WorkflowsStarted,1);
assert.equal(end('orders','delivery').TargetDLQ,1);assert.equal(end('orders','delivery').ConsumerDLQ,0);assert.equal(end('orders','redrive').TargetDLQ,0);assert.equal(end('orders','redrive').ConsumerDLQ,1);
assert.equal(end('failure','decline').ReleasedUnits,1);assert.equal(end('failure','unknown').ReservedUnits,1);assert.equal(end('failure','unknown').NotificationIntents,0);assert.equal(end('failure','replay').WorkflowsStarted,1);assert.equal(end('failure','replay').ReservedUnits,1);
assert.equal(end('az','failover').Writer,'B · PROMOTED');assert.equal(end('az','failover').Endpoint,'STABLE NAME');
console.log(`PASS: ${branches} branches; ${checks} forward/reverse step checks; ${frames} virtual RAF ticks at 0.5/1/2x; complete state coverage and counter invariants (not real browser playback)`);
