import {fleetTargets} from './fleet.js';
// Pure illustrative state projections. Values are synthetic and never represent AWS measurements.
const specs = {
  auth: {
    valid: {initial:{Token:'NOT ISSUED',Signature:'NOT CHECKED',Claims:'NOT CHECKED',Access:'NOT AUTHORIZED'},events:[[1,'Token returned',{Token:'ISSUED - SYNTHETIC'}],[6,'Authenticated request',{Signature:'VALID - SYNTHETIC',Claims:'VALID',Access:'AUTHORIZED'}]]},
    invalid: {initial:{Signature:'NOT CHECKED',Claims:'NOT CHECKED',Access:'NOT AUTHORIZED'},events:[[4,'Invalid signature',{Signature:'FAILED',Claims:'NOT TRUSTED',Access:'REJECTED'}]]},
    expired: {initial:{Signature:'NOT CHECKED',Claims:'NOT CHECKED',Access:'NOT AUTHORIZED'},events:[[4,'Rejected claims',{Signature:'VALID - SYNTHETIC',Claims:'EXPIRED',Access:'REJECTED'}]]},
    audience: {initial:{Signature:'NOT CHECKED',Claims:'NOT CHECKED',Access:'NOT AUTHORIZED'},events:[[4,'Rejected claims',{Signature:'VALID - SYNTHETIC',Claims:'WRONG AUDIENCE',Access:'REJECTED'}]]},
    scope: {initial:{Signature:'NOT CHECKED',Claims:'NOT CHECKED',Access:'NOT AUTHORIZED'},events:[[4,'Rejected claims',{Signature:'VALID - SYNTHETIC',Claims:'INSUFFICIENT SCOPE',Access:'REJECTED'}]]}
  },
  checkout: {
    accepted: {initial:{Order:'NONE',OrderRef:'NONE',Key:'SIM-KEY-01',Payload:'MODEL A',Outbox:'NONE',Idempotency:'NEW KEY',Payment:'NOT REQUESTED'}, events:[
      [6,'Atomic commit',{Order:'PENDING · 1',OrderRef:'SIM-ORDER-01',Outbox:'COMMITTED',Idempotency:'RECORDED'}],
      [17,'Same-key retry',{Idempotency:'RETRY · SAME PAYLOAD'}],
      [18,'Same order',{Idempotency:'ORIGINAL RESULT · NO DUPLICATE'}]]},
    conflict: {initial:{Order:'NO NEW COMMIT',OrderRef:'SIM-ORDER-01 EXISTING',Key:'SIM-KEY-01',Stored:'MODEL A',Request:'MODEL B',Outbox:'NO NEW INTENT',Idempotency:'EXISTING KEY'}, events:[[5,'Conflict',{Idempotency:'CONFLICT · CHANGED PAYLOAD'}]]},
    unknown: {initial:{Commit:'UNRESOLVED',OrderRef:'UNKNOWN',Key:'SIM-KEY-02',Payload:'MODEL A',Idempotency:'SAME KEY'}, events:[[4,'Uncertain commit',{Commit:'UNKNOWN'}],[7,'Return known outcome',{Commit:'RECONCILED RESULT',OrderRef:'SIM-ORDER-02',Idempotency:'ORIGINAL RESULT - NO DUPLICATE'}]]}
  },
  orders: {
    success: {initial:{Order:'PENDING',Outbox:'COMMITTED',Queue:'0',Inventory:'NOT RESERVED',Payment:'NOT REQUESTED',Notification:'NONE'}, events:[
      [1,'Publish intent',{Outbox:'PUBLISHED'}],[2,'Queue event',{Queue:'1 · AT LEAST ONCE'}],[3,'Dispatch',{Queue:'DEDUPLICATED'}],
      [5,'Reserve stock',{Inventory:'RESERVED ONCE'}],[8,'Request provider payment',{Payment:'REQUESTED · SYNTHETIC'}],
      [9,'Confirmed result',{Payment:'CONFIRMED RESULT'}],[11,'Atomic confirmation',{Order:'CONFIRMED',Notification:'INTENT COMMITTED'}],
      [13,'Sender approval required',{Notification:'INTENT ONLY · SENDER UNAPPROVED'}]]},
    delivery: {initial:{Order:'PENDING',Outbox:'COMMITTED',Delivery:'NOT ATTEMPTED'}, events:[[1,'Publish intent',{Delivery:'PUBLISHED'}],[2,'Target delivery exhausted',{Delivery:'TARGET DLQ · REVIEW'}]]},
    redrive: {initial:{Order:'PENDING',Event:'SIM-EVT-01',Queue:'DELIVERED',Receives:'0 SHOWN',Delivery:'AWAITING CONSUMER'},events:[[1,'Attempt 1 fails',{Receives:'1 SHOWN',Delivery:'ATTEMPT FAILED'}],[2,'Retry attempt 2',{Receives:'2 SHOWN',Delivery:'RETRY FAILED'}],[3,'Redrive exhausted',{Queue:'CONSUMER DLQ - REVIEW',Delivery:'REDRIVE EXHAUSTED'}]]}
  },
  failure: {
    decline: {initial:{Order:'PENDING',OrderRef:'SIM-ORDER-01',Inventory:'RESERVED',Reservation:'SIM-RES-01',Payment:'REQUESTED',PaymentKey:'SIM-PAY-KEY-01',ProviderRef:'NOT OBSERVED',Notification:'NONE'},events:[[2,'Confirmed decline',{Payment:'DECLINED',ProviderRef:'SIM-DECLINE-01'}],[4,'Atomic decline',{Order:'PAYMENT_FAILED',Inventory:'RELEASED',Notification:'NONE'}]]},
    unknown: {initial:{Order:'PENDING',OrderRef:'SIM-ORDER-01',Inventory:'RESERVED',Reservation:'SIM-RES-01',Payment:'UNKNOWN',PaymentKey:'SIM-PAY-KEY-01',ProviderRef:'NOT OBSERVED',Notification:'NONE'},events:[[3,'Persist REQUIRES_REVIEW',{Order:'REQUIRES_REVIEW',Payment:'UNKNOWN · NO RECHARGE'}]]},
    replay: {initial:{Order:'PENDING',Workflows:'0',Inventory:'NOT RESERVED'},events:[[1,'Start once',{Workflows:'1'}],[2,'Reserve once',{Inventory:'RESERVED ONCE'}],[4,'Acknowledge duplicate',{Workflows:'1 · DUPLICATE ACKNOWLEDGED'}]]}
  },
  scale: {
    spike: {initial:{Load:'HIGH · ILLUSTRATIVE',Fleet:'2 HEALTHY',Routing:'2 HEALTHY TARGETS'},events:[
      [4,'Target tracking',{Fleet:'2 HEALTHY + 2 LAUNCHING',Routing:'2 HEALTHY TARGETS'}],
      [5,'Warmup and readiness',{Fleet:'2 HEALTHY + 2 WARMING'}],
      [6,'Distribute to healthy target',{Fleet:'4 HEALTHY',Routing:'4 HEALTHY TARGETS'}]]},
    in: {initial:{Load:'LOW - ILLUSTRATIVE',Fleet:'4 HEALTHY',Routing:'4 HEALTHY TARGETS'},events:[[1,'Begin draining',{Fleet:'2 HEALTHY + 2 DRAINING',Routing:'2 HEALTHY TARGETS'}],[2,'Remove drained targets',{Fleet:'2 HEALTHY',Routing:'2 HEALTHY TARGETS'}]]}
  },
  az: {failover:{initial:{AZ:'A TARGET UNAVAILABLE',Routing:'DEGRADED',Database:'PRIMARY IN A',Endpoint:'STABLE NAME'},events:[
    [1,'Route healthy capacity',{Routing:'HEALTHY CAPACITY ONLY'}],[2,'Primary failover',{Database:'STANDBY PROMOTED'}],
    [3,'Reconnect same endpoint',{Endpoint:'RECONNECT · SAME NAME'}],[4,'Reconcile uncertain write',{Write:'RECONCILIATION REQUIRED'}]]}},
  release: {
    gates:{initial:{Release:'VALIDATING',Fleet:'UNCHANGED'},events:[[1,'Build immutable image',{Release:'IMAGE BUILT · SIMULATED'}],[2,'Promote AMI',{Release:'IMAGE PROMOTED · SIMULATED'}],[4,'Rolling refresh',{Fleet:'ROLLING REFRESH · SIMULATED'}],[5,'Readiness',{Fleet:'READINESS GATE'}]]},
    freeze:{initial:{Release:'GATE FAILED',Fleet:'UNCHANGED'},events:[[1,'Freeze / review',{Release:'FROZEN · REVIEW'}]]},
    rollback:{initial:{Release:'VALIDATING',Version:'KNOWN-GOOD 17',Fleet:'HEALTHY - 17',Routing:'KNOWN-GOOD ONLY'},events:[
      [1,'Pin candidate version',{Version:'CANDIDATE 18 - PINNED'}],
      [2,'Begin rolling refresh',{Release:'ROLLING - SIMULATED',Fleet:'17 HEALTHY + 18 STARTING'}],
      [3,'Readiness fails',{Release:'READINESS FAILED',Fleet:'17 HEALTHY + 18 FAILED',Routing:'KNOWN-GOOD ONLY'}],
      [4,'Freeze candidate',{Release:'FROZEN - REVIEW'}],
      [5,'Select known-good version',{Version:'KNOWN-GOOD 17 - SELECTED'}],
      [6,'Restore known-good fleet',{Fleet:'RESTORING 17'}],
      [7,'Verify restored readiness',{Fleet:'HEALTHY - 17',Routing:'KNOWN-GOOD ONLY'}],
      [8,'Hold for review',{Release:'HOLD - REVIEW'}]]}
  },
  observe: {
    signals:{initial:{Trace:'SIM-TRACE-01',Canary:'NOT RUN',Alarm:'NOT EVALUATED',Delivery:'UNVERIFIED',Cost:'NO LIVE PRICE'},events:[
      [1,'Metrics and traces',{Trace:'SIM-TRACE-01 - CORRELATED'}],[2,'Read-only canary',{Canary:'RESULT RECORDED - SYNTHETIC'}],[3,'Alarm routing',{Alarm:'ROUTING ONLY',Delivery:'UNVERIFIED'}],[4,'Budget threshold',{Cost:'OWNER REVIEW - UNPRICED'}],[5,'Anomaly signal',{Cost:'CONCEPTUAL - NOT ACTUAL SPEND'}]]},
    canaryFail:{initial:{Trace:'SIM-TRACE-01',Canary:'NOT RUN',Alarm:'INSUFFICIENT DATA',Delivery:'UNVERIFIED',Metric:'SYNTHETIC ONLY'},events:[
      [1,'Canary times out',{Canary:'1 FAILED SAMPLE',Metric:'1 FAILURE - SYNTHETIC'}],[2,'Alarm enters ALARM',{Alarm:'ALARM - SYNTHETIC'}],[3,'Canary retry succeeds',{Canary:'RETRY PASSED - SYNTHETIC',Metric:'RETRY SUCCESS - SYNTHETIC'}],[4,'Alarm returns OK',{Alarm:'OK - SYNTHETIC'}]]}
  },
  disaster: {
    snapshot:{initial:{Recovery:'SNAPSHOT PATH',Release:'HOLD'},events:[[2,'Isolated restore',{Recovery:'ISOLATED RESTORE'}],[3,'Verify and reconcile',{Recovery:'RECONCILIATION REQUIRED'}]]},
    pitr:{initial:{Recovery:'NATIVE PITR PATH',Release:'HOLD'},events:[[1,'Isolated restore',{Recovery:'ISOLATED RESTORE'}],[2,'Verify and reconcile',{Recovery:'RECONCILIATION REQUIRED'}]]},
    cache:{initial:{Recovery:'CACHE SNAPSHOT',Release:'HOLD'},events:[[1,'Isolated cache restore',{Recovery:'ISOLATED CACHE RESTORE'}],[2,'Review',{Recovery:'REVIEW REQUIRED'}]]}
  }
};
// Projection-only gates: real fencing and external reconciliation are never asserted.
for(const [key,fenceAt,reviewAt,holdAt] of [['snapshot',4,5,6],['pitr',3,4,5]]){
  const spec=specs.disaster[key];
  Object.assign(spec.initial,{OldWriter:'REAL FENCING UNVERIFIED',Notification:'UNRESOLVED'});
  spec.events.push([fenceAt,'Fence old writer',{OldWriter:'FENCED - SYNTHETIC ONLY'}],[reviewAt,'Reconcile notifications',{Notification:'UNRESOLVED - NO SEND'}],[holdAt,'Hold release',{Release:'HOLD - REVIEW'}]);
}
// A1 and security branches use the same reducer, not a separate narration-only mode.
const edgeInitial={DNS:'LOOKUP',WAF:'NOT EVALUATED',Origin:'NOT CONTACTED',Target:'NONE',Response:'PENDING',StaticFetches:0,SQLReads:0,Cache:'NOT CHECKED'};
const dnsEvents=[[1,'DNS answer',{DNS:'RESOLVED'}],[2,'Viewer HTTPS + WAF',{WAF:'ALLOWED'}]];
const dynamicEvents=[...dnsEvents,[3,'Dynamic cache bypass',{Cache:'BYPASS STATIC',Origin:'PRIVATE CONNECTION'}],[4,'Private origin gate',{Origin:'HOST / HEADER ACCEPTED'}],[5,'Healthy target',{Target:'EC2 A · HEALTHY'}]];
const model=(events,initial=edgeInitial)=>({initial:{...initial},events});
specs.access={
 dynamic:model([...dynamicEvents,[9,'Response to customer',{Response:'RETURNED'}]]),
 staticHit:model([...dnsEvents,[3,'Static cache hit',{Cache:'EDGE HIT',Response:'RETURNED'}]]),
 staticMiss:model([...dnsEvents,[3,'Static cache miss',{Cache:'EDGE MISS',StaticFetches:1}],[4,'Object returned',{Cache:'EDGE POPULATED'}],[5,'Static response',{Response:'RETURNED'}]]),
 rejected:model([...dnsEvents,[3,'Private origin',{Origin:'PRIVATE CONNECTION'}],[4,'Origin gate rejects',{Origin:'REJECTED · 403'}],[7,'Rejected response',{Response:'403'}]])
};
specs.product={
 hit:model([...dynamicEvents,[6,'Redis lookup',{Cache:'REDIS LOOKUP'}],[7,'Cache hit',{Cache:'REDIS HIT'}],[11,'Response to customer',{Response:'RETURNED'}]]),
 miss:model([...dynamicEvents,[6,'Redis lookup',{Cache:'REDIS LOOKUP'}],[7,'Cache miss',{Cache:'REDIS MISS'}],[8,'Read active MySQL',{SQLReads:1}],[10,'Refresh cache',{Cache:'REFRESH REQUESTED'}],[11,'Cache refresh acknowledged',{Cache:'REDIS REFRESHED'}],[15,'Response to customer',{Response:'RETURNED'}]])
};
specs.security={
 blocked:model([[1,'WAF blocks at edge',{WAF:'BLOCKED',Origin:'NOT CONTACTED',Response:'REJECTED'}]],{WAF:'EVALUATING',Origin:'NOT CONTACTED',Response:'PENDING'}),
 benign:model([[1,'Forward permitted request',{WAF:'ALLOWED',Origin:'PRIVATE CONNECTION'}]],{WAF:'EVALUATING',Origin:'NOT CONTACTED'}),
 finding:model([[0,'Route finding',{Findings:1}],[1,'Aggregate finding',{Findings:2}],[2,'Compliance findings',{Findings:3}],[3,'Match findings',{Rule:'MATCHED · SYNTHETIC'}],[4,'Record findings',{Logs:'RECORDED · SYNTHETIC'}],[5,'Management audit',{Audit:'SEPARATE MANAGEMENT TRACE'}]],{Findings:0,Rule:'NOT EVALUATED',Logs:'NONE',Audit:'SEPARATE',Activation:'OPTIONAL · NOT ENABLED'})
};
// Structured counters accompany the existing descriptive projection. Counts are
// one-order teaching examples, not measurements or external side effects.
const counters={
 checkout:{accepted:{initial:{CommittedOrders:0,OutboxRows:0},events:[[6,{CommittedOrders:1,OutboxRows:1}]]},conflict:{initial:{CommittedOrders:1,OutboxRows:1},events:[]},unknown:{initial:{CommittedOrders:'UNKNOWN',OutboxRows:'UNKNOWN'},events:[[7,{CommittedOrders:1,OutboxRows:1}]]}},
 orders:{success:{initial:{QueueDepth:0,WorkflowsStarted:0,ReservedUnits:0,PaymentIntents:0,NotificationIntents:0},events:[[2,{QueueDepth:1}],[4,{QueueDepth:0,WorkflowsStarted:1}],[5,{ReservedUnits:1}],[7,{PaymentIntents:1}],[11,{ReservedUnits:0,ConsumedUnits:1,NotificationIntents:1}]]},delivery:{initial:{QueueDepth:0,TargetDLQ:0,ConsumerDLQ:0},events:[[2,{TargetDLQ:1}]]},redrive:{initial:{QueueDepth:1,TargetDLQ:0,ConsumerDLQ:0,ReceiveCount:0},events:[[1,{ReceiveCount:1}],[2,{ReceiveCount:2}],[3,{QueueDepth:0,ConsumerDLQ:1}]]}},
 failure:{decline:{initial:{ReservedUnits:1,ReleasedUnits:0,PaymentIntents:1,NotificationIntents:0},events:[[4,{ReservedUnits:0,ReleasedUnits:1}]]},unknown:{initial:{ReservedUnits:1,ReleasedUnits:0,PaymentIntents:1,NotificationIntents:0},events:[]},replay:{initial:{ReservedUnits:0,WorkflowsStarted:0},events:[[1,{WorkflowsStarted:1}],[2,{ReservedUnits:1}]]}},
 az:{failover:{initial:{HealthyTargets:1,Writer:'A · UNAVAILABLE',Endpoint:'STABLE NAME',Write:'UNVERIFIED'},events:[[2,{Writer:'B · PROMOTED'}],[4,{Write:'RECONCILIATION REQUIRED'}]]}}
};
export function counterStateAt(scene,branch,index){const spec=counters[scene]?.[branch];return spec?spec.events.filter(([at])=>at<=index).reduce((state,[,patch])=>({...state,...patch}),{...spec.initial}):{};}
export function stateAt(scene, branch, index) {
  const spec = specs[scene]?.[branch];
  if (!spec) return null;
  return {...spec.events.filter(([at]) => at <= index).reduce((state, [, , patch]) => ({...state, ...patch}), {...spec.initial}),...counterStateAt(scene,branch,index),...(scene==='scale'?{DesiredCapacity:fleetTargets(branch,index).length,HealthyTargets:fleetTargets(branch,index).filter(x=>x==='healthy').length,TargetCPU:'60% · SOURCE TARGET'}:{})};
}
export {specs as stateSpecs};
