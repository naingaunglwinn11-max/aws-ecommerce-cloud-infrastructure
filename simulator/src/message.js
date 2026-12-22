// Presentation-only semantic labels. Never infer a successful order from a response.
const labels = {
    'Resolve the viewer name': ['DNS query', 'dns'],
    'DNS answer': ['DNS answer', 'response'],
    'Viewer HTTPS + WAF': ['HTTPS request', 'request'],
    'Dynamic cache bypass': ['Dynamic request', 'request'],
    'Private origin gate': ['Origin request · 443', 'request'],
    'Healthy target': ['HTTP request · 80', 'request'],
    'Origin gate rejects': ['Origin rejected', 'reject'],
    '403 response': ['403 Forbidden', 'reject'],
    '403 through edge': ['403 Forbidden', 'reject'],
    'Rejected response': ['Request rejected', 'reject'],
    'Static cache hit': ['Static cache hit', 'success'],
    'Static cache miss': ['Fetch private object', 'request'],
    'Object returned': ['Object returned', 'response'],
    'Redis lookup': ['Cache lookup', 'request'],
    'Cache hit': ['Cache hit', 'success'],
    'Cache miss': ['Cache miss', 'warning'],
    'Authorized access': ['Access authorized', 'success'],
    'Invalid signature': ['Invalid signature', 'reject'],
    'Rejected claims': ['Claims rejected', 'reject'],
    'Request rejected': ['Access rejected', 'reject'],
    'Atomic commit': ['Order + outbox commit', 'event'],
    'Outbox intent': ['Committed intent', 'event'],
    'Accepted response': ['Order accepted · pending', 'response'],
    'Same-key retry': ['Same-key retry', 'retry'],
    'Same order': ['Original order', 'response'],
    'Retry changed payload': ['Changed payload', 'retry'],
    'Conflict': ['Payload conflict', 'reject'],
    'Uncertain commit': ['Commit uncertain', 'warning'],
    'Reconcile by key': ['Reconcile by key', 'warning'],
    'Read durable intent': ['Read outbox', 'event'],
    'Read intent': ['Read outbox', 'event'],
    'Publish intent': ['OrderCreated', 'event'],
    'Queue event': ['Enqueue event', 'event'],
    'Dispatch': ['Dispatch event', 'event'],
    'Start workflow': ['Start workflow', 'event'],
    'Confirmed result': ['Payment confirmed', 'success'],
    'Atomic confirmation': ['Confirm + notify intent', 'event'],
    'Read committed intent': ['Read notification intent', 'event'],
    'Sender approval required': ['Delivery on hold', 'warning'],
    'Target delivery exhausted': ['Target DLQ', 'reject'],
    'Attempt 1 fails': ['Attempt 1 failed', 'reject'],
    'Retry attempt 2': ['Retry #2', 'retry'],
    'Redrive exhausted': ['Consumer DLQ', 'reject'],
    'Confirmed decline': ['Payment declined', 'reject'],
    'Return decline': ['Payment declined', 'reject'],
    'Atomic decline': ['Decline + release stock', 'event'],
    'Query provider status': ['Query payment status', 'warning'],
    'Retain stock': ['Retain reservation', 'warning'],
    'Persist REQUIRES_REVIEW': ['Requires review', 'warning'],
    'Reconcile unknown': ['Payment unresolved', 'warning'],
    'Duplicate delivery': ['Duplicate event', 'warning'],
    'Acknowledge duplicate': ['Duplicate ignored', 'response'],
    'First delivery': ['Deliver event', 'event'],
    'Deliver event': ['Deliver event', 'event'],
    'Start once': ['Start once', 'event'],
    'Target tracking': ['Scale-out decision', 'event'],
    'Warmup and readiness': ['Warmup · no traffic', 'warning'],
    'Begin draining': ['Drain targets', 'warning'],
    'Remove drained targets': ['Remove drained targets', 'event'],
    'WAF blocks at edge': ['Blocked by WAF', 'reject'],
    'Route finding': ['Threat finding', 'event'],
    'Aggregate finding': ['Aggregate finding', 'event'],
    'Compliance findings': ['Compliance evidence', 'event'],
    'Target unavailable': ['Target unavailable', 'reject'],
    'Primary failover': ['Writer failover', 'warning'],
    'Reconnect same endpoint': ['Reconnect endpoint', 'retry'],
    'Reconcile uncertain write': ['Reconcile write', 'warning'],
    'Freeze / review': ['Release frozen', 'warning'],
    'Readiness fails': ['Readiness failed', 'reject'],
    'Freeze candidate': ['Candidate frozen', 'warning'],
    'Select known-good version': ['Select known-good', 'event'],
    'Restore known-good fleet': ['Restore known-good', 'event'],
    'Verify restored readiness': ['Verify readiness', 'request'],
    'Hold for review': ['Release on hold', 'warning'],
    'Canary times out': ['Canary timeout', 'reject'],
    'Alarm enters ALARM': ['Alarm active', 'warning'],
    'Canary retry succeeds': ['Canary retry passed', 'success'],
    'Alarm returns OK': ['Alarm cleared', 'success'],
    'Isolated restore': ['Isolated restore', 'event'],
    'Verify and reconcile': ['Verify / reconcile', 'warning'],
    'Fence old writer': ['Synthetic writer fence', 'event'],
    'Reconcile notifications': ['Reconcile notifications', 'warning'],
    'Hold release': ['Release on hold', 'warning'],
    'Review': ['Operator review', 'warning']
};
export const symbols = { request: '→', response: '↩', dns: '⌕', event: '↯', sync: '⇄', success: '✓', reject: '×', warning: '!', retry: '↻' };
export function messageFor(step) {
    const fallback = { request: 'request', response: 'response', dns: 'dns', event: 'event', sync: 'sync', error: 'reject', failure: 'reject' };
    const [label, tone] = labels[step.title] || [step.title, fallback[step.kind] || 'request'];
    // A rejection returning through the normal response path must never look successful.
    return { label, tone, symbol: symbols[tone] };
}
const overlap = (a, b) => a.x < b.x + b.w && a.x + a.w > b.x && a.y < b.y + b.h && a.y + a.h > b.y;
// Place an upright, fixed-screen-size message near the exact path point. If no safe
// position exists, keep the readable message in the persistent HUD, not over a service.
export function placeMessage(anchor, size, bounds, obstacles, margin = 6) {
    const { x, y } = anchor, { w, h } = size, g = 12;
    const options = [{ x: x - w / 2, y: y - h - g }, { x: x - w / 2, y: y + g }, { x: x + g, y: y - h / 2 }, { x: x - w - g, y: y - h / 2 },
        { x: x + g, y: y - h - g }, { x: x - w - g, y: y - h - g }, { x: x + g, y: y + g }, { x: x - w - g, y: y + g }];
    const clamp = (v, l, r) => Math.min(r, Math.max(l, v));
    if (w + 2 * margin > bounds.w || h + 2 * margin > bounds.h || x < 0 || y < 0 || x > bounds.w || y > bounds.h)
        return null;
    const legal = p => {
        const box = {x:clamp(p.x,margin,bounds.w-w-margin),y:clamp(p.y,margin,bounds.h-h-margin),w,h};
        return !overlap(box,{x:x-5,y:y-5,w:10,h:10}) && !obstacles.some(o=>overlap(box,{x:o.x-3,y:o.y-3,w:o.w+6,h:o.h+6})) ? box : null;
    };
    // Prefer adjacent positions, then the nearest clear channel beside a card.
    for (const p of options) { const box=legal(p); if(box)return box; }
    const xs=[x-w/2,x+g,x-w-g,margin,bounds.w-w-margin];
    const ys=[y-h-g,y+g,y-h/2,margin,bounds.h-h-margin];
    for(const o of obstacles){
        xs.push(o.x-w-7,o.x+o.w+7);
        ys.push(o.y-h-7,o.y+o.h+7);
    }
    const distance=box=>Math.hypot(Math.max(box.x-x,0,x-box.x-box.w),Math.max(box.y-y,0,y-box.y-box.h));
    let best=null, bestDistance=Infinity;
    // Search only near channels; reserve the persistent HUD for a very dense canvas.
    for(const px of xs)for(const py of ys){
        const d=distance({x:clamp(px,margin,bounds.w-w-margin),y:clamp(py,margin,bounds.h-h-margin),w,h});
        if(d>=bestDistance||d>Math.min(160,Math.max(85,bounds.h*.36)))continue;
        const box=legal({x:px,y:py});
        if(box){best=box;bestDistance=d;}
    }
    return best;
}
