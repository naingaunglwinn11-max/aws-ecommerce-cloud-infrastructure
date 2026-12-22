import { messageFor } from './message.js';
// Presentation projection only. No architecture, state or AWS operations are changed.
const base = { dns: ['user', 'dns'], https: ['user', 'cf'], cfS3: ['cf', 's3'], cfOrigin: ['cf', 'origin'], originAlb: ['origin', 'alb'], albEc2: ['alb', 'ec2a'], albEc2b: ['alb', 'ec2b'], ec2Redis: ['ec2a', 'redis'], ec2Db: ['ec2a', 'db'], dbSync: ['db', 'standby'] };
export const pathStyles = { request: 'Request', response: 'Response', dns: 'DNS lookup', event: 'Async event', sync: 'Replication', error: 'Rejected', failure: 'Failure' };
export function traceFrame(step, fraction, reduced = false) {
    const pair = step.from && step.to ? [step.from, step.to] : base[step.edge];
    if (!pair)
        throw Error('Missing trace endpoints: ' + step.edge);
    const [from, to] = step.reverse ? [pair[1], pair[0]] : pair;
    const kind = Object.hasOwn(pathStyles, step.kind) ? step.kind : 'request';
    const p = reduced ? 1 : Math.max(0, Math.min(1, fraction));
    const distances = [p, ...(reduced ? [] : [p - .075, p - .15, p - .225].filter(x => x >= 0))].map(x => step.reverse ? 1 - x : x);
    return { from, to, kind, label: pathStyles[kind], distances };
}
export function clearMessage() {
    const label = document.getElementById('messageLabel'), pointer = document.getElementById('messagePointer');
    label.hidden = true;
    pointer.hidden = true;
    document.getElementById('messageLeader').hidden = true;
}
// Small screen-space packets travel on the exact existing path. Semantic text stays in the HUD.
const glyphs = {
 request:'M3 5h14v10H3z M3 5l7 6 7-6',
 response:'M16 6H7l-4 4 4 4 M3 10h10',
 dns:'M8 3a5 5 0 1 0 0 10 5 5 0 0 0 0-10 M12 12l5 5',
 event:'M10 2l7 4v8l-7 4-7-4V6z M3 6l7 4 7-4 M10 10v8',
 sync:'M3 6h14l-4-4 M17 14H3l4 4',
 success:'M4 10l4 4 8-8',
 reject:'M5 5l10 10 M15 5L5 15',
 warning:'M10 2l8 15H2z M10 7v4 M10 14v.3',
 retry:'M16 8a6 6 0 1 0-1 6 M16 3v5h-5',
 database:'M3 5c0-4 14-4 14 0v10c0 4-14 4-14 0z M3 5c0 4 14 4 14 0 M3 10c0 4 14 4 14 0'
};
// The packet stays centered on the actual path. Use a smaller glyph before
// falling back to the stationary trace HUD; never cover diagram text.
export function packetSize(anchor, bounds, obstacles) {
    const overlap = (a,b) => a.left < b.right && a.right > b.left && a.top < b.bottom && a.bottom > b.top;
    for (const size of [22,18,14]) {
        const half=size/2, r={left:anchor.x-half,right:anchor.x+half,top:anchor.y-half,bottom:anchor.y+half};
        if(r.left<bounds.left || r.right>bounds.right || r.top<bounds.top || r.bottom>bounds.bottom) continue;
        if(!obstacles.some(b=>overlap(r,b))) return size;
    }
    return 0;
}
// Try the exact path first; if adjacent text prevents it, tether a small icon
// to the actual path position. This is a presentation offset, not another hop.
export function packetPlacement(anchor,bounds,obstacles){
    if(anchor.x<bounds.left||anchor.x>bounds.right||anchor.y<bounds.top||anchor.y>bounds.bottom)return null;
    const size=packetSize(anchor,bounds,obstacles); if(size)return {x:anchor.x,y:anchor.y,size,offset:false};
    for(const d of [12,18,24])for(const [dx,dy] of [[0,-d],[0,d],[-d,0],[d,0],[-d,-d],[d,-d],[-d,d],[d,d]]){
        const q={x:anchor.x+dx,y:anchor.y+dy},n=packetSize(q,bounds,obstacles);
        if(n)return {...q,size:n,offset:true};
    }
    return null;
}
export function packetGlyph(step, tone) {
    if(tone==='request' && ['Redis lookup','Read active MySQL','Refresh cache'].includes(step.title)) return 'database';
    return glyphs[tone]?tone:'request';
}
export function renderTrace(svg, step, fraction, reduced) {
    const model = traceFrame(step, fraction, reduced), path = svg.querySelector('#edge-' + step.edge), marker = svg.querySelector('#marker');
    const message = messageFor(step), point = path.getPointAtLength(model.distances[0] * path.getTotalLength()), matrix = path.getScreenCTM();
    marker.setAttribute('cx', point.x); marker.setAttribute('cy', point.y);
    const viewport = document.getElementById('viewport'), label = document.getElementById('messageLabel'), hud = document.getElementById('traceMessage');
    document.getElementById('messageLeader').hidden = true;
    document.getElementById('messagePointer').hidden = true;
    const glyph=packetGlyph(step,message.tone);
    const signature = message.tone + '|' + message.label + '|' + glyph;
    if (label.dataset.signature !== signature) {
        label.dataset.signature = signature; label.dataset.tone = message.tone;
        label.querySelector('path').setAttribute('d', glyphs[glyph]);
        hud.dataset.tone = message.tone; hud.textContent = message.symbol + ' ' + message.label;
    }
    svg.dataset.traceArrival=String(reduced || fraction>=.88);
    if (!matrix) { clearMessage(); return model; }
    const frame = viewport.getBoundingClientRect(), q = new DOMPoint(point.x, point.y).matrixTransform(matrix);
    const obstacles=[...svg.querySelectorAll('.node text,.fleet-name,.fleet-phase,.route-label,.sub-label,.boundary-label,.fleet-heading')].map(e=>e.getBoundingClientRect());
    const placement=packetPlacement(q,frame,obstacles);
    if(!placement){clearMessage();return model;}
    const {size}=placement, x=placement.x-frame.left, y=placement.y-frame.top;
    label.dataset.offset=String(placement.offset);
    if(placement.offset){
        const leader=document.getElementById('messageLeader'),dx=placement.x-q.x,dy=placement.y-q.y;
        leader.dataset.tone=message.tone;leader.style.width=Math.hypot(dx,dy)+'px';
        leader.style.transform=`translate(${q.x-frame.left}px,${q.y-frame.top}px) rotate(${Math.atan2(dy,dx)}rad)`;leader.hidden=false;
    }
    if(label.dataset.size!==String(size)){
        label.dataset.size=String(size);
        label.style.width=size+'px';label.style.height=size+'px';
    }
    label.hidden=false;label.style.visibility='visible';
    label.style.transform=`translate(${x-size/2}px,${y-size/2}px)`;
    label.dataset.arrival=svg.dataset.traceArrival;
    return model;
}
export function markTrace(svg, model, edge) {
    svg.classList.add('trace-active');
    svg.dataset.traceKind = model.kind;
    svg.querySelectorAll('.node').forEach(n => { n.classList.toggle('trace-source', n.dataset.node === model.from); n.classList.toggle('trace-destination', n.dataset.node === model.to); });
    edge.dataset.traceKind = model.kind;
}

