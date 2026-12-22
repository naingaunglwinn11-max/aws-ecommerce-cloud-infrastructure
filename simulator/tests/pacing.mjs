import assert from 'node:assert/strict';
import {profile,packetProgress,advance} from '../src/pacing.js';
import {Engine} from '../src/engine.js';
import {layoutOrder} from '../src/layout.js';
import {scenes} from '../src/scenarios.js';import {moreScenes} from '../src/extended.js';
let assertions=0,branches=0; const check=(ok)=>{assert(ok);assertions++};
check(profile(50).total<profile(900).total);check(profile(100,'reject').hold>profile(100).hold);
for(const length of [0,10,50,100,300,900,5000])for(const tone of ['request','reject','warning','success']){const p=profile(length,tone);check(p.total>=2.55-1e-9&&p.total<=4.65+1e-9&&p.travel/2>=1);check(packetProgress(0,p)===0);check(packetProgress(1,p)===1);check(Math.abs(packetProgress(p.travel/p.total,p)-1)<1e-9);}
let cb;globalThis.requestAnimationFrame=f=>{cb=f;return 1};globalThis.cancelAnimationFrame=()=>{cb=null};
for(const [s,d] of Object.entries({...scenes,...moreScenes}))for(const [b,v] of Object.entries(d.variants)){branches++;const profiles=v.steps.map((_,i)=>profile([20,400,900][i%3],i%2?'reject':'request'));for(const speed of [.5,1,2]){const seen=new Set();const e=new Engine(st=>seen.add(st.index));e.load(v.steps,profiles);e.speed=speed;e.play();let t=0;while(e.running&&t<600000){const f=cb;check(typeof f==='function');f(t+=100);}check(!e.running&&e.pos===e.total);check(seen.size===v.steps.length);for(let i=0;i<v.steps.length;i++){e.seek(i*1.6+.8);check(e.snapshot().index===i);check(e.snapshot().pace===profiles[i]);}}const ids=[...new Set(v.steps.flatMap(q=>[q.from,q.to]).filter(Boolean))];check(new Set(layoutOrder(ids,d.title)).size===ids.length);}
check(Math.abs(advance(0,.5,[{total:1}],1)-.8)<1e-8);check(advance(0,10,[{total:1}],1)===1.6);console.log(`PASS: ${branches} paced branches at 0.5/1/2x; ${assertions} pacing, seek, boundary and layout checks (virtual clock)`);
// Origin-to-ALB edge must start outside the origin card, at its bottom edge.
const {nodes,edges}=await import('../src/graph.js');assert.equal(edges.originAlb,`M${nodes.origin.x+nodes.origin.w/2} ${nodes.origin.y+70} V${nodes.alb.y}`);
console.log('PASS: origin-to-ALB endpoint geometry');
