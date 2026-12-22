import {fleetTargets} from '../src/fleet.js';
import assert from 'node:assert/strict';
import {moreScenes} from '../src/extended.js';
import {scenes} from '../src/scenarios.js';
import {stateAt, stateSpecs} from '../src/state.js';
let anchors = 0;
for (const [scene, branches] of Object.entries(stateSpecs)) for (const [branch, spec] of Object.entries(branches)) {
  const steps = ({...scenes,...moreScenes})[scene].variants[branch].steps;
  for (const [i, title] of spec.events) { assert.equal(steps[i].title, title, `${scene}/${branch} step ${i}`); anchors++; }
  for (let i = 0; i < steps.length; i++) {
    const snapshot = stateAt(scene, branch, i);
    stateAt(scene, branch, steps.length - 1);
    assert.deepEqual(stateAt(scene, branch, i), snapshot);
    snapshot.extra = 'mutation';
    assert.equal(stateAt(scene, branch, i).extra, undefined);
  }
}
assert.equal(stateAt('checkout','accepted',5).OrderRef,'NONE');
assert.equal(stateAt('checkout','accepted',6).OrderRef,'SIM-ORDER-01');
assert.equal(stateAt('checkout','accepted',18).Key,'SIM-KEY-01');
assert.equal(stateAt('checkout','accepted',18).OrderRef,'SIM-ORDER-01');
const conflict = stateAt('checkout','conflict',6);
assert.equal(conflict.Key,'SIM-KEY-01'); assert.equal(conflict.Stored,'MODEL A'); assert.equal(conflict.Request,'MODEL B');
assert.equal(conflict.OrderRef,'SIM-ORDER-01 EXISTING'); assert.equal(conflict.Outbox,'NO NEW INTENT');
const uncertain = stateAt('checkout','unknown',4), reconciled = stateAt('checkout','unknown',7);
assert.equal(uncertain.OrderRef,'UNKNOWN'); assert.equal(uncertain.Commit,'UNKNOWN');
assert.equal(reconciled.Key,uncertain.Key); assert.equal(reconciled.OrderRef,'SIM-ORDER-02');
assert.equal(reconciled.Idempotency,'ORIGINAL RESULT - NO DUPLICATE');
const pendingDecline = stateAt('failure','decline',1), definite = stateAt('failure','decline',2), failed = stateAt('failure','decline',4);
assert.equal(pendingDecline.ProviderRef,'NOT OBSERVED'); assert.equal(definite.ProviderRef,'SIM-DECLINE-01');
assert.equal(definite.OrderRef,'SIM-ORDER-01'); assert.equal(definite.Reservation,'SIM-RES-01');
assert.equal(definite.Inventory,'RESERVED'); assert.equal(failed.Inventory,'RELEASED'); assert.equal(failed.Order,'PAYMENT_FAILED');
assert.equal(failed.Reservation,definite.Reservation); assert.equal(failed.ProviderRef,definite.ProviderRef);
const review = stateAt('failure','unknown',3);
assert.equal(review.OrderRef,'SIM-ORDER-01'); assert.equal(review.Reservation,'SIM-RES-01');
assert.equal(review.PaymentKey,'SIM-PAY-KEY-01'); assert.equal(review.ProviderRef,'NOT OBSERVED');
assert.equal(review.Inventory,'RESERVED'); assert.equal(review.Notification,'NONE');
const checkout = stateAt('checkout','accepted',6);
assert.equal(checkout.Order, 'PENDING · 1'); assert.equal(checkout.Outbox, 'COMMITTED');
for (const [i,count] of [[0,'0 SHOWN'],[1,'1 SHOWN'],[2,'2 SHOWN'],[3,'2 SHOWN']]) {
const state=stateAt('orders','redrive',i);
assert.equal(state.Event,'SIM-EVT-01'); assert.equal(state.Receives,count); assert.equal(state.Order,'PENDING');
}
assert.equal(stateAt('orders','redrive',2).Delivery,'RETRY FAILED');
assert.equal(stateAt('orders','redrive',3).Queue,'CONSUMER DLQ - REVIEW');
const success = stateAt('orders','success',11);
assert.equal(success.Order,'CONFIRMED'); assert.equal(success.Notification,'INTENT COMMITTED');
const decline = stateAt('failure','decline',4);
assert.equal(decline.Order,'PAYMENT_FAILED'); assert.equal(decline.Inventory,'RELEASED'); assert.equal(decline.Notification,'NONE');
const unknown = stateAt('failure','unknown',3);
assert.equal(unknown.Order,'REQUIRES_REVIEW'); assert.equal(unknown.Inventory,'RESERVED'); assert.equal(unknown.Notification,'NONE');
assert.equal(stateAt('failure','replay',4).Workflows,'1 · DUPLICATE ACKNOWLEDGED');
assert.equal(stateAt('scale','spike',4).Routing,'2 HEALTHY TARGETS');
assert.equal(stateAt('scale','spike',6).Fleet,'4 HEALTHY');
assert.equal(stateAt('disaster','pitr',2).Release,'HOLD');
assert.equal(stateAt('auth','valid',0).Access,'NOT AUTHORIZED');
assert.equal(stateAt('auth','valid',6).Access,'AUTHORIZED');
assert.equal(stateAt('auth','valid',6).Signature,'VALID - SYNTHETIC');
assert.equal(stateAt('auth','invalid',4).Claims,'NOT TRUSTED');
for (const branch of ['invalid','expired','audience','scope']) assert.equal(stateAt('auth',branch,4).Access,'REJECTED');
assert.equal(stateAt('auth','expired',4).Claims,'EXPIRED');
assert.equal(stateAt('auth','audience',4).Claims,'WRONG AUDIENCE');
assert.equal(stateAt('auth','scope',4).Claims,'INSUFFICIENT SCOPE');
assert.deepEqual(fleetTargets('spike',3),['healthy','healthy']);
assert.deepEqual(fleetTargets('spike',4),['healthy','healthy','launching','launching']);
assert.deepEqual(fleetTargets('spike',5),['healthy','healthy','warming','warming']);
assert.deepEqual(fleetTargets('spike',6),['healthy','healthy','healthy','healthy']);
assert.deepEqual(fleetTargets('in',0),['healthy','healthy','healthy','healthy']);
assert.deepEqual(fleetTargets('in',1),['healthy','healthy','draining','draining']);
assert.deepEqual(fleetTargets('in',2),['healthy','healthy']);
assert.equal(stateAt('scale','in',0).Fleet,'4 HEALTHY');
assert.equal(stateAt('scale','in',1).Fleet,'2 HEALTHY + 2 DRAINING');
assert.equal(stateAt('scale','in',2).Fleet,'2 HEALTHY');
assert.equal(stateAt('scale','in',2).Routing,'2 HEALTHY TARGETS');
assert.equal(stateAt('release','rollback',3).Routing,'KNOWN-GOOD ONLY');
assert.equal(stateAt('release','rollback',3).Release,'READINESS FAILED');
assert.equal(stateAt('release','rollback',4).Release,'FROZEN - REVIEW');
assert.equal(stateAt('release','rollback',5).Version,'KNOWN-GOOD 17 - SELECTED');
assert.equal(stateAt('release','rollback',7).Fleet,'HEALTHY - 17');
assert.equal(stateAt('release','rollback',8).Release,'HOLD - REVIEW');
for(const [key,fenceAt,reviewAt,holdAt] of [['snapshot',4,5,6],['pitr',3,4,5]]){
  assert.equal(stateAt('disaster',key,0).OldWriter,'REAL FENCING UNVERIFIED');
  assert.equal(stateAt('disaster',key,fenceAt).OldWriter,'FENCED - SYNTHETIC ONLY');
  assert.equal(stateAt('disaster',key,reviewAt).Notification,'UNRESOLVED - NO SEND');
  assert.equal(stateAt('disaster',key,holdAt).Release,'HOLD - REVIEW');
}
assert.equal(stateAt('observe','canaryFail',0).Alarm,'INSUFFICIENT DATA');
assert.equal(stateAt('observe','canaryFail',1).Canary,'1 FAILED SAMPLE');
assert.equal(stateAt('observe','canaryFail',2).Alarm,'ALARM - SYNTHETIC');
assert.equal(stateAt('observe','canaryFail',3).Alarm,'ALARM - SYNTHETIC');
assert.equal(stateAt('observe','canaryFail',4).Alarm,'OK - SYNTHETIC');
for(let i=0;i<5;i++) assert.equal(stateAt('observe','canaryFail',i).Delivery,'UNVERIFIED');
assert.equal(stateAt('observe','signals',5).Cost,'CONCEPTUAL - NOT ACTUAL SPEND');
console.log(`PASS: ${anchors} anchored state transitions; reconstruction and key invariants`);
