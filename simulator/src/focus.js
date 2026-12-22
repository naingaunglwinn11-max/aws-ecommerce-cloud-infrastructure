import {layoutOrder} from './layout.js';
import { orderLinks } from './order-relations.js';
import { iconMarkup } from './icons.js';
import { nodes } from './graph.js';
import { networkNodes, networkIds, networkPairs, buildNetworkView } from './network-view.js';
import { extraNodes } from './extended.js';
export const catalog = { ...nodes, ...extraNodes, ...networkNodes };
const view = (title, ids, links, note) => ({ title, ids, links: links.map(([from, to]) => ({ from, to, edge: from + '__' + to })), note });
export const views = {
    master: view('Master system architecture', ['user', 'dns', 'cf', 's3', 'origin', 'alb', 'ec2a', 'ec2b', 'redis', 'api', 'proxy', 'db', 'bus', 'publisher', 'outbox', 'standby', 'queue', 'dispatcher', 'workflow', 'notify', 'sender', 'ses'], [['user', 'dns'], ['user', 'cf'], ['cf', 's3'], ['cf', 'origin'], ['origin', 'alb'], ['alb', 'ec2a'], ['alb', 'ec2b'], ['ec2a', 'redis'], ['ec2a', 'db'], ['db', 'standby'], ['ec2a', 'api'], orderLinks.api_proxy, orderLinks.proxy_db, orderLinks.db_outbox, orderLinks.outbox_publisher, orderLinks.publisher_bus, orderLinks.bus_queue, orderLinks.queue_dispatcher, orderLinks.dispatcher_workflow, orderLinks.workflow_db, orderLinks.db_notify, orderLinks.notify_sender, orderLinks.sender_ses], 'P7 overview: declared baseline and proposed order processing. Links are conceptual dependencies, not deployment evidence. Direct EC2–DB is the baseline; the API–proxy path is the proposed cutover, not a parallel production bypass.'),
    network: view('Network and trust boundaries', networkIds, networkPairs, 'P7 declared policy and route relationships; boundary cards are not packet hops. Region not selected, no live evidence.'),
    delivery: view('Application delivery', ['user', 'dns', 'cf', 's3', 'origin', 'alb', 'ec2a', 'ec2b', 'asg', 'redis', 'db'], [['user', 'dns'], ['user', 'cf'], ['cf', 's3'], ['cf', 'origin'], ['origin', 'alb'], ['alb', 'ec2a'], ['alb', 'ec2b'], ['asg', 'ec2a'], ['asg', 'ec2b'], ['ec2a', 'redis'], ['ec2a', 'db']], 'Static assets use private S3/OAC. Dynamic traffic follows private origin to ALB and healthy EC2.'),
    orders: view('Order processing workflow', ['user', 'cognito', 'api', 'proxy', 'db', 'outbox', 'publisher', 'bus', 'queue', 'targetdlq', 'consumerdlq', 'dispatcher', 'workflow', 'inventory', 'payment', 'provider', 'notify', 'sender', 'ses'], [['user', 'cognito'], ['user', 'api'], orderLinks.api_proxy, orderLinks.proxy_db, orderLinks.db_outbox, orderLinks.outbox_publisher, orderLinks.publisher_bus, orderLinks.bus_queue, ['bus', 'targetdlq'], ['queue', 'consumerdlq'], orderLinks.queue_dispatcher, orderLinks.dispatcher_workflow, ['workflow', 'inventory'], ['workflow', 'payment'], ['payment', 'provider'], orderLinks.workflow_db, orderLinks.db_notify, orderLinks.notify_sender, orderLinks.sender_ses], 'Proposed order workflow: at-least-once delivery, distinct DLQs and confirmed commit before notification; a separately scoped sender requires approval.'),
    security: view('Security and governance', ['user', 'cf', 'origin', 'alb', 'ec2a', 'cognito', 'api', 'kms', 'trail', 'guard', 'inspector', 'hub', 'config', 'secrule', 'seclogs', 'operator'], [['user', 'cf'], ['cf', 'origin'], ['origin', 'alb'], ['alb', 'ec2a'], ['user', 'cognito'], ['cognito', 'api'], ['api', 'kms'], ['guard', 'hub'], ['inspector', 'hub'], ['config', 'hub'], ['hub', 'secrule'], ['secrule', 'seclogs'], ['seclogs', 'operator'], ['trail', 'operator']], 'WAF evaluates at the edge. Optional findings and management audit are separate. No actual attacks or scans.'),
    observability: view('Observability and FinOps', ['ec2a', 'telemetry', 'cw', 'canary', 'sns', 'operator', 'budget', 'anomaly'], [['ec2a', 'telemetry'], ['telemetry', 'cw'], ['canary', 'cw'], ['cw', 'sns'], ['sns', 'operator'], ['budget', 'operator'], ['anomaly', 'operator']], 'Telemetry and conceptual billing are separate. Alert delivery requires real confirmation; cost signals are unpriced.'),
    deployment: view('CI/CD deployment workflow', ['pipeline', 'build', 'image', 'ami', 'template', 'asg', 'ec2a', 'operator'], [['pipeline', 'build'], ['build', 'image'], ['image', 'ami'], ['ami', 'template'], ['template', 'asg'], ['asg', 'ec2a'], ['build', 'operator']], 'Proposed validation and immutable image promotion; ASG is the sole fleet controller. No deployment is performed.'),
    recovery: view('Disaster recovery', ['db', 'standby', 'backup', 'vault', 'pitr', 'redis', 'redisrestore', 'restore', 'operator'], [['db', 'standby'], ['db', 'backup'], ['backup', 'vault'], ['vault', 'restore'], ['db', 'pitr'], ['pitr', 'restore'], ['redis', 'redisrestore'], ['redisrestore', 'restore'], ['restore', 'operator']], 'Snapshot, native PITR and Redis recovery are distinct. Restore in isolation and reconcile before any release.'),
    dependencies: view('Service dependency map', ['user', 'dns', 'cf', 's3', 'origin', 'alb', 'ec2a', 'api', 'proxy', 'db', 'redis', 'outbox', 'publisher', 'bus', 'queue', 'dispatcher', 'workflow', 'payment', 'provider', 'notify', 'sender', 'ses'], [['user', 'dns'], ['user', 'cf'], ['cf', 's3'], ['cf', 'origin'], ['origin', 'alb'], ['alb', 'ec2a'], ['ec2a', 'api'], orderLinks.api_proxy, orderLinks.proxy_db, ['ec2a', 'redis'], orderLinks.db_outbox, orderLinks.outbox_publisher, orderLinks.publisher_bus, orderLinks.bus_queue, orderLinks.queue_dispatcher, orderLinks.dispatcher_workflow, ['workflow', 'payment'], ['payment', 'provider'], orderLinks.workflow_db, orderLinks.db_notify, orderLinks.notify_sender, orderLinks.sender_ses], 'Logical dependencies only; proposed services are not deployed. External payment and delivery require approval.')
};
function positions(ids, title) {
    ids=layoutOrder(ids,title);
    const rows=Math.ceil(ids.length/4), fleet=title==='Traffic spike';
    const gap=fleet?180:165;
    const top=105;
    return Object.fromEntries(ids.map((id,i)=>{
        const row=Math.floor(i/4),col=row%2?3-i%4:i%4;
        return [id,{x:55+col*350,y:top+row*gap}];
    }));
}
function path(a, b, i, gap) { const ac = { x: a.x + 110, y: a.y + 35 }, bc = { x: b.x + 110, y: b.y + 35 }, dx = bc.x - ac.x, dy = bc.y - ac.y; if (Math.abs(dy) < 1 && Math.abs(dx) <= 351) {
    const sign = Math.sign(dx) || 1;
    return `M${ac.x + 110 * sign} ${ac.y} L${bc.x - 110 * sign} ${bc.y}`;
} if (Math.abs(dy) < 1) {
    const y = ac.y + 50 + (i % 3) * 5;
    return `M${ac.x} ${ac.y + 35} V${y} H${bc.x} V${bc.y + 35}`;
} const sign = Math.sign(dy), y1 = ac.y + 35 * sign, y2 = bc.y - 35 * sign; if (Math.abs(dy) <= gap+1) {
    const mid = (y1 + y2) / 2 + (i % 3 - 1) * 4;
    return `M${ac.x} ${y1} V${mid} H${bc.x} V${y2}`;
} const lane = ac.x < 700 ? 12 + (i % 4) * 3 : 1388 - (i % 4) * 3; const g1 = y1 + sign * 12, g2 = y2 - sign * 12; return `M${ac.x} ${y1} V${g1} H${lane} V${g2} H${bc.x} V${y2}`; }
function draw(svg, title, ids, links) { const pos = positions(ids,title); const height=Math.max(740,Math.max(...Object.values(pos).map(p=>p.y))+125); if(svg.dataset){svg.dataset.homeWidth="1400";svg.dataset.homeHeight=String(height);} const rowYs=[...new Set(Object.values(pos).map(p=>p.y))].sort((a,b)=>a-b); const gap=rowYs[1]-rowYs[0]||145; const defs = '<defs><marker id="arrow" viewBox="0 0 10 10" refX="9" refY="5" markerWidth="7" markerHeight="7" orient="auto-start-reverse"><path d="M 0 0 L 10 5 L 0 10 Z" fill="#718fa1"/></marker></defs>'; const bg = `<text x="25" y="32" class="boundary-label">${title.toUpperCase()}</text><text x="25" y="50" class="sub-label">LOGICAL FOCUS • NETWORK BOUNDARIES IN VIEW 02 • SYNTHETIC / NO LIVE AWS</text><rect x="4" y="65" width="1392" height="${height-70}" rx="14" class="boundary"/>`; const edges = links.map((e, i) => `<path id="edge-${e.edge}" class="edge" marker-end="url(#arrow)" d="${path(pos[e.from], pos[e.to], i, gap)}"/>`).join(''); const cards = ids.map(id => { const z = catalog[id], p = pos[id]; return `<g class="node" id="node-${id}" data-node="${id}" tabindex="0" role="button" aria-pressed="false" aria-label="${z.name}: ${z.detail}" transform="translate(${p.x} ${p.y})"><rect class="card" width="220" height="70" rx="9"/><rect class="icon" x="10" y="12" width="32" height="32" rx="7"/>${iconMarkup(id, z)}<text class="name" x="50" y="25">${z.name}</text><text class="detail" x="50" y="43">${z.detail}</text><text class="tag" x="50" y="59">${z.status}</text></g>`; }).join(''); svg.innerHTML = defs + bg + edges + cards + '<circle id="marker" class="marker" r="7" cx="-20" cy="-20"/>'; }
export function buildScene(svg, data) { const steps = Object.values(data.variants).flatMap(v => v.steps), ids = [...new Set(steps.flatMap(s => [s.from, s.to]))], links = [...new Map(steps.map(s => [s.edge, s])).values()]; draw(svg, data.title, ids, links); }
export function buildView(svg, id) { const v = views[id]; if (id === 'network')
    buildNetworkView(svg, catalog);
else
    draw(svg, v.title, v.ids, v.links); }

