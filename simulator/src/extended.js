import {orderEdge} from './order-relations.js';
// Synthetic P7 focus graphs and deterministic scenarios. No AWS calls or credentials.
const n=(name,detail,status,info,glyph=name.slice(0,2).toUpperCase())=>({name,detail,status,info,glyph});
export const extraNodes={
cognito:n('Cognito','Customer identity','PROPOSED','Proposed token issuance. No credentials or real JWTs are animated.'),
api:n('Order API','Validate and commit','PROPOSED','Validates token claims and ownership; accepts an idempotency key and commits order plus outbox in one transaction.'),
proxy:n('RDS Proxy','Connection pool','PROPOSED','Proposed database connection pooling; not a baseline read replica.'),
outbox:n('Outbox','Durable event intent','PROPOSED','A transactional outbox intent is committed with the pending order. Publishing is at least once.'),
publisher:n('Outbox publisher','Retry delivery','PROPOSED','Publishes durable outbox intents at least once; duplicates are expected.'),
bus:n('EventBridge','OrderCreated bus','PROPOSED','Proposed event bus. Target delivery failures use a separate target DLQ.'),
queue:n('SQS Standard','Orders queue','PROPOSED','At-least-once delivery. Consumers must deduplicate and bound retries.'),
targetdlq:n('Target DLQ','Delivery failures','PROPOSED','Separate EventBridge target delivery failures, not consumer redrive.'),
consumerdlq:n('Consumer DLQ','Redrive failures','PROPOSED','Separate consumer redrive DLQ; operator review before replay.'),
dispatcher:n('Dispatcher Lambda','Deduplicate / start','PROPOSED','Deduplicates durable event and order identities before starting the workflow.'),
workflow:n('Step Functions','Order workflow','PROPOSED','Standard workflow coordinates inventory, payment and durable outcomes. Not exactly-once delivery.'),
inventory:n('Inventory task','Reserve / release','PROPOSED','Reservation and release must be idempotent; duplicates do not double-reserve.'),
payment:n('Payment adapter','Provider boundary','PROPOSED','Uses provider idempotency; unknown outcomes require a status query, never a blind second charge.'),
provider:n('Payment provider','External integration','EXTERNAL','Illustrative integration only. Transport and provider behavior require separate approval.'),
notify:n('Notification intent','Deduplicated','PROPOSED','Committed atomically with the confirmed order; restoring an older ledger may recreate an already-sent intent.'),
ses:n('Amazon SES','Regional delivery','PROPOSED','Regional service outside the workload VPC. Delivery transport requires approval.'),
asg:n('Auto Scaling','Fleet controller','DECLARED','Sole fleet controller. Target tracking scales from 2 to at most 4; warmup and readiness precede traffic.'),
telemetry:n('ADOT / Signals','Application telemetry','PROPOSED','Synthetic metrics and traces only; never include sensitive payloads.'),
cw:n('CloudWatch','Logs and alarms','DECLARED','Collects logs and alarms. Alert delivery must be verified independently.'),
canary:n('Synthetics','Read-only canary','PROPOSED','Read-only journey with a test account and suitable retention.'),
sns:n('Amazon SNS','Alert routing','DECLARED','Alert delivery is pending real confirmation.'),
budget:n('AWS Budgets','Spend thresholds','PROPOSED','Conceptual and unpriced. Owner and scope must be approved.'),
anomaly:n('Cost Anomaly','Cost investigation','PROPOSED','Conceptual delayed anomaly signal, not a real bill or automatic savings.'),
pipeline:n('CodePipeline','Release orchestration','PROPOSED','Proposed validation, approval and promotion; no deployment is performed.'),
build:n('CodeBuild','Validation gates','PROPOSED','Proposed source and test validation with provenance and signature gate.'),
image:n('Image Builder','Immutable AMI','PROPOSED','Proposed private AMI image pipeline; do not duplicate AMI storage.'),
ami:n('AMI','Immutable artifact','PROPOSED','Illustrative promoted AMI after validation.'),
template:n('Launch template','Numeric version','DECLARED','Pinned numeric launch-template version; ASG controls rolling refresh.'),
backup:n('AWS Backup','Snapshot path','DECLARED','Snapshot path is distinct from native RDS PITR and Redis snapshots.'),
vault:n('Backup vault','Snapshot recovery','DECLARED','Vault role is limited to RDS snapshot recovery in this model.'),
pitr:n('RDS PITR','Native recovery','DECLARED','Native point-in-time restore is a separate path requiring operator authorization.'),
redisrestore:n('Redis snapshot','Cache recovery','DECLARED','Rebuildable cache snapshot path is separate from the RDS vault.'),
restore:n('Isolated restore','Verify / reconcile','PROPOSED','Restore in isolation, verify and reconcile before release. Production HOLD persists.'),
operator:n('Operator','Review and reconcile','ACTOR','A human must review unknown outcomes, restore evidence and release gates.'),
sender:n('Notification sender','Scoped delivery / unapproved','PROPOSED','A separately scoped sender requires approval before transport. No actual delivery occurs.'),
trail:n('CloudTrail','Management audit','DECLARED','Management audit is distinct from WAF request evaluation.'),
guard:n('GuardDuty','Threat findings','OPTIONAL','Optional security findings route according to documented governance; no real attack or scan.'),
inspector:n('Inspector','Assessment findings','OPTIONAL','Optional workload scanning requires configuration review.'),
hub:n('Security Hub','Finding aggregation','OPTIONAL','Optional finding aggregation requires delegated administration review.'),
secrule:n('EventBridge findings','High-severity rule','OPTIONAL','Opt-in regional rule for NEW, ACTIVE HIGH/CRITICAL findings, not the order bus.'),
seclogs:n('CloudWatch Logs','Security findings','OPTIONAL','Optional findings destination. Synthetic events only; no live logs are read.'),
config:n('AWS Config','Compliance evidence','OPTIONAL','Optional regional compliance configuration requires review.'),
kms:n('AWS KMS','Encryption keys','DECLARED','Key policy and recovery drills require verification.')
};
const step=(a,b,title,detail,kind='request')=>({from:a,to:b,edge:orderEdge(a,b)||a+'__'+b,node:b,title,detail,kind});
const scenario=(title,view,variants,terminal)=>({title,view,variants,terminal});
const v=(label,steps)=>({label,steps});
const S=step;
export const moreScenes={
auth:scenario('Authentication','security',{valid:v('Valid token',[S('user','cognito','Synthetic sign-in','Cognito issues a conceptual token; no actual credentials or JWT are used.'),S('cognito','user','Token returned','The client receives a synthetic token.','response'),S('user','api','Authenticated request','The API verifies the synthetic token signature before trusting claims, then checks issuer, token type, expiry, client or audience, scope and ownership.'),S('api','ec2a','Authorized access','A valid request is processed after authorization.')]),invalid:v('Invalid signature',[S('user','api','Invalid signature','Signature verification fails; claims are not trusted and the API fails closed.','error'),S('api','user','Request rejected','No sensitive operation proceeds.','error')])},'Valid claim set permits access; invalid claims fail closed.'),
checkout:scenario('Checkout and idempotency','orders',{
accepted:v('Accepted order',[
S('user','api','Authenticated checkout','The request carries an idempotency key and is authorized.'),
S('api','proxy','Open transaction','The proposed API uses RDS Proxy to reach the active database.'),
S('proxy','db','Atomic commit','One transaction commits a pending order and its outbox intent.'),
S('db','outbox','Outbox intent','The durable intent is part of that same commit.'),
S('api','user','Accepted response','Accepted is not payment success.','response'),
S('user','api','Same-key retry','SIM-KEY-01 with MODEL A returns SIM-ORDER-01, not a duplicate.'),
S('api','user','Same order','The original result is returned.','response')]),
conflict:v('Changed payload conflict',[S('user','api','Retry changed payload','SIM-KEY-01 holds MODEL A; retry MODEL B conflicts.'),S('api','user','Conflict','No new order is committed.','error')]),
unknown:v('Unknown commit',[S('user','api','Uncertain commit','A response may be lost after commit. Resolve by the same key.'),S('api','db','Look up key','Reconcile using the same key.'),S('api','user','Return known outcome','Synthetic lookup finds SIM-ORDER-02; return the original result without a new commit.','response')])
},'Pending order and outbox are atomic; accepted does not mean paid.'),
orders:scenario('Order processing','orders',{
success:v('Confirmed payment',[
S('outbox','publisher','Read durable intent','The publisher reads the committed outbox.'),S('publisher','bus','Publish intent','OrderCreated delivery is at least once.'),
S('bus','queue','Queue event','SQS Standard may deliver more than once.'),
S('queue','dispatcher','Dispatch','Deduplicate by durable event and order identity.'),
S('dispatcher','workflow','Start workflow','A standard workflow coordinates the order.'),
S('workflow','inventory','Reserve stock','Inventory reservation is idempotent.'),S('inventory','workflow','Reservation result','The workflow records the reservation.','response'),
S('workflow','payment','Request payment','Persist a unique payment intent and stable reference before the first provider call; only one worker claims it.'),
S('payment','provider','Request provider payment','Synthetic request using the persisted reference; no real charge.'),S('provider','payment','Confirmed result','The synthetic provider result returns.','response'),S('payment','workflow','Resume workflow','A confirmed result allows the workflow to continue.','response'),
S('workflow','db','Atomic confirmation','Commit the confirmed order and durable notification intent together in one transaction.'),
S('db','notify','Read committed intent','The intent belongs to the same confirmed commit; this is a read, not a second write.'),
S('notify','sender','Sender approval required','The separately scoped sender is unapproved. No notification is sent.')]),
delivery:v('Delivery failure',[S('outbox','publisher','Read intent','Read the durable intent.'),S('publisher','bus','Publish intent','Synthetic publisher emits the event.'),S('bus','targetdlq','Target delivery exhausted','Target DLQ is separate from consumer redrive.','error'),S('targetdlq','operator','Review','Operator reviews and controls replay.')]),
redrive:v('Consumer failure',[S('bus','queue','Deliver event','At-least-once queue delivery.'),S('queue','dispatcher','Attempt 1 fails','Illustrative first receive fails; retry remains possible.','error'),S('queue','dispatcher','Retry attempt 2','Illustrative redelivery fails; this is not a configured retry threshold.','error'),S('queue','consumerdlq','Redrive exhausted','After an unspecified model retry policy, the consumer DLQ is reviewed separately from target delivery failures.','error'),S('consumerdlq','operator','Review','Operator investigates before replay.')])
},'Confirmed SQL commit precedes deduplicated notification; no exactly-once claim.'),
failure:scenario('Payment failure and uncertainty','orders',{
decline:v('Confirmed decline',[S('workflow','payment','Request payment','Synthetic request with provider idempotency.'),S('payment','provider','Submit payment','Synthetic provider request, using an idempotency key.'),S('provider','payment','Confirmed decline','The provider definitively declines.','error'),S('payment','workflow','Return decline','The workflow begins compensation.','error'),S('workflow','db','Atomic decline','Record PAYMENT_FAILED and release reserved stock together; no notification intent is sent.')]),
unknown:v('Unknown result',[S('workflow','payment','Request payment','A timeout leaves the result unknown.'),S('payment','provider','Query provider status','Do not issue a blind second charge.'),S('workflow','inventory','Retain stock','Do not release until the outcome is known.'),S('workflow','db','Persist REQUIRES_REVIEW','Durably record unknown result, retain stock and suppress notification.','error'),S('db','operator','Reconcile unknown','Human review is required before release or notification.','error')])
},'Decline compensates once; uncertainty requires reconciliation without a blind charge.'),
scale:scenario('Traffic spike','delivery',{
spike:v('Scale out',[S('user','cf','Synthetic load increase','Illustrative traffic, not real measurements.'),S('cf','origin','Dynamic cache bypass','Traffic follows the private origin path.'),S('origin','alb','Route current traffic','The internal ALB routes to healthy targets.'),S('alb','cw','Synthetic load signal','Illustrative target-tracking metric; not a measurement.'),S('cw','asg','Target tracking','Illustrate scale-out from 2 to at most 4, not instant scaling.'),S('asg','ec2b','Warmup and readiness','New instance must become ready and healthy.'),S('alb','ec2b','Distribute to healthy target','Only healthy targets receive traffic.')]),
in:v('Scale in',[S('alb','cw','Lower synthetic load','Illustrative load decreases; the starting fleet has four healthy targets.'),S('asg','ec2b','Begin draining','Two selected targets stop receiving new traffic while in-flight requests drain.'),S('asg','ec2b','Remove drained targets','After draining, the selected targets are removed from the illustrative fleet.'),S('alb','ec2b','Stable minimum fleet','Two healthy targets remain routable; no exact AWS timing is claimed.')])
},'Capacity remains within 2–4 and traffic goes only to healthy targets.'),
security:scenario('Security evaluation','security',{
blocked:v('Blocked request',[S('user','cf','Synthetic malicious request','Illustrative request only; no real attack or scanning.'),S('cf','user','WAF blocks at edge','The blocked request ends at WAF.','error')]),
benign:v('Benign request',[S('user','cf','Benign request','CloudFront WAF evaluates the viewer request.'),S('cf','origin','Forward permitted request','Only permitted request proceeds through private origin.')]),
finding:v('Optional finding',[S('guard','hub','Route finding','Optional GuardDuty finding routes under documented governance.'),S('inspector','hub','Aggregate finding','Optional Inspector finding goes to Security Hub.'),S('config','hub','Compliance findings','AWS Config is a prerequisite; supported compliance findings can aggregate in Security Hub. No actual findings are generated.'),S('hub','secrule','Match findings','A proposed regional EventBridge rule matches NEW, ACTIVE HIGH/CRITICAL findings.','event'),S('secrule','seclogs','Record findings','The opt-in rule routes matching findings to CloudWatch Logs; this is synthetic.','event'),S('trail','operator','Management audit','CloudTrail is separate from WAF request processing.')])
},'WAF blocks at the edge; optional findings and management audit are separate.'),
az:scenario('AZ failure','recovery',{
failover:v('Failover',[S('alb','ec2a','Target unavailable','A synthetic AZ failure degrades capacity.','failure'),S('alb','ec2b','Route healthy capacity','ALB forwards only where healthy capacity is available.'),S('db','standby','Primary failover','Roles swap; the standby becomes the active primary.'),S('api','standby','Reconnect same endpoint','Reconnect via the same database name; no client reads from standby before promotion.'),S('api','operator','Reconcile uncertain write','Temporary interruption and uncertain writes require reconciliation. No measured RTO is claimed.')])
},'Degraded service and reconciliation are shown; uninterrupted service is not guaranteed.'),
release:scenario('CI/CD release','deployment',{
gates:v('Gates pass (synthetic)',[S('pipeline','build','Validate source','CodeBuild runs proposed validation and provenance/signature gates.'),S('build','image','Build immutable image','No real build or deployment occurs.'),S('image','ami','Promote AMI','Synthetic artifact promotion after gates.'),S('ami','template','Pin numeric version','Launch template pins a numeric version.'),S('template','asg','Rolling refresh','ASG remains the sole fleet controller.'),S('asg','ec2a','Readiness','Synthetic readiness precedes serving traffic.')]),
freeze:v('Gate fails',[S('pipeline','build','Validation gate','A synthetic gate fails.'),S('build','operator','Freeze / review','Freeze the release; no invented successful production rollback.','error')])
},'Validation and readiness gate release; failures freeze for review.'),
observe:scenario('Observability and FinOps','observability',{
signals:v('Synthetic signals',[S('ec2a','telemetry','Application telemetry','Proposed ADOT and Application Signals; no sensitive payloads.'),S('telemetry','cw','Metrics and traces','Synthetic correlation IDs connect events and logs.'),S('canary','cw','Read-only canary','A synthetic read-only journey records a result.'),S('cw','sns','Alarm routing','SNS alert delivery is pending real confirmation.'),S('budget','operator','Budget threshold','Conceptual, unpriced billing sample requires owner review.'),S('anomaly','operator','Anomaly signal','Delayed conceptual cost signal; not actual spend.')]),
canaryFail:v('Canary failure (synthetic)',[S('ec2a','telemetry','Application telemetry','Synthetic trace SIM-TRACE-01; no sensitive payloads.'),S('canary','cw','Canary times out','A read-only synthetic journey fails once; no live request.','error'),S('cw','sns','Alarm enters ALARM','Illustrative threshold reacts to the failed sample; actual alert delivery is unverified.','error'),S('canary','cw','Canary retry succeeds','A second synthetic read-only sample succeeds; this does not prove real recovery.','response'),S('cw','sns','Alarm returns OK','Illustrative alarm clears after the successful sample; no actual notification is asserted.','response')])
},'Synthetic telemetry and conceptual billing are separate; no fabricated metrics or price.'),
disaster:scenario('Disaster recovery','recovery',{
snapshot:v('Backup snapshot',[S('db','backup','RDS snapshot','AWS Backup snapshot path is separate from native PITR.'),S('backup','vault','Store snapshot','Vault role is limited to snapshot recovery.'),S('vault','restore','Isolated restore','No real AWS restoration occurs.'),S('restore','operator','Verify and reconcile','Reconcile orders and notification intents before any release; production HOLD persists.')]),
pitr:v('Native PITR',[S('db','pitr','Native recovery path','Native RDS PITR is separate from vault snapshot recovery.'),S('pitr','restore','Isolated restore','Requires independent operator authorization.'),S('restore','operator','Verify and reconcile','An older ledger may recreate an already-sent notification intent; external reconciliation is required.')]),
cache:v('Redis snapshot',[S('redis','redisrestore','Cache snapshot','Redis recovery is separate from RDS restoration.'),S('redisrestore','restore','Isolated cache restore','Rebuildable cache is not the authoritative order ledger.'),S('restore','operator','Review','No measured restore or automatically approved release is claimed.')])
},'Isolated verification and operator reconciliation precede any release; HOLD persists.')
};
for (const [id,label,detail] of [['expired','Expired token','The expiry claim fails after signature verification.'],['audience','Wrong audience','The client or audience claim fails after signature verification.'],['scope','Insufficient scope','The required scope is absent after signature verification.']]) moreScenes.auth.variants[id]=v(label,[S('user','api','Rejected claims',detail+' The API fails closed.','error'),S('api','user','Request rejected','No sensitive operation proceeds.','error')]);
// A deterministic, offline failure/rollback illustration; it never performs a release.
moreScenes.release.variants.rollback=v('Failed rolling refresh',[
S('pipeline','build','Validate candidate','Synthetic validation passes; the known-good numeric version remains available.'),
S('ami','template','Pin candidate version','Illustrative candidate version 18 is pinned; known-good version 17 is retained.'),
S('template','asg','Begin rolling refresh','The ASG starts a simulated replacement; existing healthy capacity remains routable.'),
S('asg','ec2a','Readiness fails','The candidate fails readiness and is not routed traffic.','error'),
S('asg','operator','Freeze candidate','The simulated refresh stops and requires operator review.','error'),
S('operator','template','Select known-good version','Illustrative rollback chooses numeric version 17; no real release is authorized.'),
S('template','asg','Restore known-good fleet','The simulated ASG replaces the failed candidate with known-good capacity.'),
S('asg','ec2a','Verify restored readiness','Known-good capacity passes the illustrative readiness gate.'),
S('asg','operator','Hold for review','The synthetic fleet is restored, but release remains on hold for review.')
]);
// Isolated recovery is an exercise, not evidence of real fencing or notification delivery.
for(const key of ['snapshot','pitr']) moreScenes.disaster.variants[key].steps.push(
S('operator','db','Fence old writer','The exercise fences the old writer in the model only; real fencing is unverified.','event'),
S('restore','operator','Reconcile notifications','Unresolved notification intents require external reconciliation; do not replay or send.','event'),
S('operator','restore','Hold release','Production release stays on HOLD pending independently verified fencing and reconciliation.','error')
);
// Expand client/API logical interactions through the declared delivery ingress and response path.
function ingress(s){return [
S('user','cf','Viewer HTTPS + WAF','Synthetic request reaches CloudFront/WAF; DNS is a separate lookup.'),
S('cf','origin','Dynamic cache bypass','Dynamic traffic uses the private VPC Origin.'),
S('origin','alb','Private origin gate','HTTPS 443 with host/header verification reaches the internal ALB.'),
S('alb','ec2a','Healthy target','ALB forwards HTTP 80 to a healthy private application target.'),
S('ec2a','api',s.title,s.detail,s.kind)
];}
function reply(s){return [
S('api','ec2a',s.title,s.detail,s.kind),
S('ec2a','alb','Application response','Response returns through the internal ALB.',s.kind),
S('alb','origin','Origin response','Return through the private origin.',s.kind),
S('origin','cf','Edge response','CloudFront receives the response.',s.kind),
S('cf','user','Viewer response','The viewer receives the synthetic result.',s.kind)
];}
for(const id of ['auth','checkout'])for(const variant of Object.values(moreScenes[id].variants)){variant.steps=variant.steps.flatMap(s=>s.from==='user'&&s.to==='api'?ingress(s):s.from==='api'&&s.to==='user'?reply(s):s.from==='api'&&s.to==='db'?[S('api','proxy','Reconcile by key','Use the proposed proxy to reach the database.'),S('proxy','db',s.title,s.detail,s.kind)]:[s]);}
moreScenes.failure.variants.replay=v('Duplicate delivery',[S('queue','dispatcher','First delivery','At-least-once event arrives for a pending order.'),S('dispatcher','workflow','Start once','Deduplicate the event and order identity before starting.'),S('workflow','inventory','Reserve once','Idempotent reservation is recorded once.'),S('queue','dispatcher','Duplicate delivery','A replay can deliver the same event again.'),S('dispatcher','queue','Acknowledge duplicate','No second workflow or reservation is created.','response')]);
for(const data of Object.values(moreScenes)){data.resetState='Paused at the first synthetic event; no external operation has run.';for(const variant of Object.values(data.variants)){variant.startState=data.resetState;variant.expectedTerminal=variant.steps.at(-1).detail;variant.steps.forEach((s,i)=>Object.assign(s,{event:s.title,status:s.kind,evidence:'SYNTHETIC / OFFLINE',virtualTime:i*1.6}));}}
const outcomes={
auth:{valid:'Verified signature and valid claims permit the requested operation.',invalid:'Invalid signature fails closed; no operation proceeds.',expired:'Expired token fails closed; no operation proceeds.',audience:'Wrong audience fails closed; no operation proceeds.',scope:'Insufficient scope fails closed; no operation proceeds.'},
checkout:{accepted:'One pending order and outbox intent exist; same-key retry returns the same order. Payment is not yet confirmed.',conflict:'Changed payload with the same key conflicts; no new order is committed.',unknown:'The same key resolves an uncertain commit before a result is returned.'},
orders:{success:'Confirmed SQL state precedes a deduplicated notification intent; transport remains pending approval.',delivery:'Target delivery failure is held in the target DLQ for review.',redrive:'Consumer redrive failure is held in the separate consumer DLQ for review.'},
failure:{decline:'A confirmed decline releases the reservation once and records PAYMENT_FAILED.',unknown:'Stock remains reserved, notification is suppressed and unresolved payment requires review.',replay:'Duplicate delivery does not start a second workflow or double-reserve stock.'},
scale:{spike:'Only healthy targets serve traffic; capacity is bounded by 2–4.',in:'Scale-in respects minimum capacity and draining.'},
security:{blocked:'The blocked request terminates at WAF.',benign:'Permitted traffic follows the private origin path.',finding:'Optional findings and management audit are reviewed separately.'},
az:{failover:'Healthy capacity is used where available; the promoted primary uses the same endpoint and uncertain writes need reconciliation.'},
release:{gates:'A synthetic promotion and readiness sequence is shown; no production deployment occurs.',freeze:'Failed gates freeze the release for operator review.',rollback:'Synthetic known-good capacity is restored after readiness failure; release remains on hold for review.'},
observe:{signals:'Synthetic telemetry and conceptual unpriced billing remain separate; alert delivery is unconfirmed.'},
disaster:{snapshot:'Isolated snapshot recovery is synthetic; fencing and notification reconciliation remain unverified in reality. HOLD persists.',pitr:'Native PITR recovery is synthetic; fencing and notification reconciliation remain unverified in reality. HOLD persists.',cache:'Cache recovery remains separate from the authoritative ledger; HOLD persists.'}
};
for(const [id,branches] of Object.entries(outcomes))for(const [key,value] of Object.entries(branches))moreScenes[id].variants[key].expectedTerminal=value;
