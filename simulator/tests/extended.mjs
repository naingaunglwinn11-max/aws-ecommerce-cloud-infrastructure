import {orderLinks,orderEdge} from '../src/order-relations.js';
import assert from 'node:assert/strict';
import {moreScenes} from '../src/extended.js';
import {views,catalog,buildScene,buildView} from '../src/focus.js';
import {Engine} from '../src/engine.js';
assert.equal(Object.keys(moreScenes).length,10);
assert.equal(Object.keys(views).length,9);
let branches=0,steps=0;
for(const [id,data] of Object.entries(moreScenes)){
const svg={innerHTML:''};buildScene(svg,data);assert(!/undefined|NaN/.test(svg.innerHTML),id);
for(const [branch,v] of Object.entries(data.variants)){
branches++;assert(v.steps.length>0);assert(v.startState&&v.expectedTerminal);
const e=new Engine(()=>{});e.load(v.steps);
for(const [i,s] of v.steps.entries()){steps++;assert(catalog[s.from]&&catalog[s.to],`${id}/${branch}: ${s.edge}`);assert(svg.innerHTML.includes(`id="edge-${s.edge}"`));assert(svg.innerHTML.includes(`id="node-${s.node}"`));assert.equal(s.virtualTime,i*1.6);assert.equal(s.evidence,'SYNTHETIC / OFFLINE');assert(s.title&&s.detail&&s.status);}
e.seek(e.total);assert.equal(e.snapshot().index,v.steps.length-1);e.restart();assert.equal(e.snapshot().index,0);e.forward();e.back();assert.equal(e.snapshot().index,0);
}}
for(const [id,v] of Object.entries(views)){const svg={innerHTML:''};buildView(svg,id);assert(svg.innerHTML.includes('id="marker"'));assert(!/undefined|NaN/.test(svg.innerHTML),id);for(const n of v.ids)assert(catalog[n]&&svg.innerHTML.includes(`id="node-${n}"`));for(const l of v.links)assert(svg.innerHTML.includes(`id="edge-${l.edge}"`));}
for(const id of ['auth','checkout'])for(const v of Object.values(moreScenes[id].variants)){assert(!v.steps.some(s=>s.edge==='user__api'||s.edge==='api__user'));assert(v.steps.some(s=>s.edge==='cf__origin'));assert(v.steps.some(s=>s.edge==='origin__alb'));}
const ok=moreScenes.orders.variants.success.steps.map(s=>s.edge);assert(ok.indexOf('outbox__publisher')<ok.indexOf('publisher__bus'));assert(ok.indexOf('workflow__db')<ok.indexOf('db__notify'));
assert(moreScenes.orders.variants.delivery.steps.some(s=>s.to==='targetdlq'));assert(moreScenes.orders.variants.redrive.steps.some(s=>s.to==='consumerdlq'));
const unknown=moreScenes.failure.variants.unknown.steps;assert(unknown.some(s=>s.title==='Retain stock'));assert(!unknown.some(s=>s.to==='notify'||s.title.includes('Release')));assert(unknown.some(s=>s.title==='Persist REQUIRES_REVIEW' && s.to==='db'));
assert(moreScenes.failure.variants.decline.steps.some(s=>s.title==='Atomic decline' && s.detail.includes('release reserved stock')));
assert(moreScenes.disaster.variants.snapshot.steps.some(s=>s.to==='vault'));assert(moreScenes.disaster.variants.pitr.steps.some(s=>s.to==='pitr'));assert(moreScenes.disaster.variants.cache.steps.some(s=>s.to==='redisrestore'));
for(const id of ['master','dependencies']){const links=new Set(views[id].links.map(x=>x.edge));for(const e of ['api__proxy','proxy__db','db__outbox','outbox__publisher','publisher__bus','bus__queue','queue__dispatcher','dispatcher__workflow','workflow__db','db__notify','notify__sender','sender__ses']) assert(links.has(e),`${id}: missing ${e}`);for(const e of ['api__bus','queue__workflow','workflow__ses']) assert(!links.has(e),`${id}: bypass ${e}`);}
assert(moreScenes.security.variants.finding.steps.some(s=>s.edge==='config__hub'));assert(!moreScenes.security.variants.finding.steps.some(s=>s.edge==='hub__config'));
const success=moreScenes.orders.variants.success.steps;assert(success.some(s=>s.title==='Atomic confirmation' && s.detail.includes('together')));assert(success.some(s=>s.edge==='notify__sender'));assert(!success.some(s=>s.edge==='notify__ses'));
for(const key of ['invalid','expired','audience','scope']){const v=moreScenes.auth.variants[key];assert(v.steps.slice(0,4).every(s=>s.kind!=='error'));assert.equal(v.steps[4].kind,'error');assert.equal(v.steps[4].to,'api');}
for(const [id,[a,b]] of Object.entries(orderLinks)){const edge=a+'__'+b;assert.equal(orderEdge(a,b),edge);for(const name of ['master','orders','dependencies'])assert(views[name].links.some(e=>e.edge===edge),`${name} lacks ${id}`);}
for(const name of ['master','orders','dependencies'])assert(!views[name].links.some(e=>['api__bus','queue__workflow'].includes(e.edge)),`${name} bypasses outbox/dispatcher`);
console.log(`PASS: ${Object.keys(moreScenes).length} extended scenarios, ${branches} branches, ${steps} timeline steps, ${Object.keys(views).length} focus graphs`);
