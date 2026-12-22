import assert from 'node:assert/strict';
import {Tour,tours} from '../src/tour.js';
import {HOME,targetBox,interpolateBox} from '../src/camera.js';
import {scenes} from '../src/scenarios.js';
import {moreScenes} from '../src/extended.js';
import {Engine} from '../src/engine.js';
const all={...scenes,...moreScenes};
let checks=0;const eq=(a,b)=>{assert.deepEqual(a,b);checks++};
let raf=null,clock=0,serial=0;globalThis.requestAnimationFrame=fn=>{raf=fn;return ++serial};globalThis.cancelAnimationFrame=()=>{raf=null};
let timers=new Map(),n=0,opened=[],events=[];
const engine=new Engine(()=>{});
const tour=new Tour({open:(s,b)=>{opened.push([s,b]);engine.load(all[s].variants[b].steps)},play:()=>engine.play(),notify:s=>events.push(s),schedule:fn=>{timers.set(++n,fn);return n},unschedule:id=>timers.delete(id)});engine.onComplete=()=>tour.complete();
function finish(){let guard=0;while(engine.running&&guard++<10000){assert(raf);const cb=raf;raf=null;cb(clock+=100)}assert(!engine.running);eq(engine.pos,engine.total)}
function next(){eq(timers.size,1);const [id,fn]=timers.entries().next().value;timers.delete(id);fn()}
eq(tour.status,'idle');eq(opened,[]);eq(raf,null);
for(const [id,plan] of Object.entries(tours)){
 opened=[];tour.start(id);eq(tour.status,'running');eq(opened,[plan.chapters[0]]);
 for(let i=0;i<plan.chapters.length;i++){
  const [s,b]=plan.chapters[i];assert(all[s].variants[b]);eq(opened.at(-1),[s,b]);
  if(i===0){engine.pause();eq(raf,null);eq(tour.status,'running');engine.play()}
  finish();
  if(i===plan.chapters.length-1){eq(tour.status,'complete');eq(timers.size,0);break;}
  eq(tour.status,'waiting');const stale=[...timers.values()][0];eq(tour.hold(),true);eq(timers.size,0);stale();eq(opened.length,i+1);eq(tour.status,'held');eq(tour.resume(),true);next();eq(tour.status,'running');
 }
 eq(opened,plan.chapters);tour.stop();eq(tour.status,'idle');
}
tour.start('overview');finish();const stale=[...timers.values()][0];tour.stop();engine.pause();stale();eq(tour.status,'idle');eq(timers.size,0);eq(raf,null);
tour.start('overview');engine.seek(engine.total);eq(tour.status,'running');eq(timers.size,0);tour.stop();engine.pause();
for(const b of [[],[{x:0,y:0,width:10,height:10}],[{x:1000,y:650,width:90,height:50}],[{x:50,y:20,width:1000,height:660}]]){
 const t=targetBox(b);assert(t.x>=0&&t.y>=0&&t.x+t.w<=1100.0001&&t.y+t.h<=700.0001);assert(t.w>=650&&t.w<=1100);eq(interpolateBox(HOME,t,0),HOME);eq(interpolateBox(HOME,t,1),t);eq(interpolateBox(HOME,t,0,true),t);for(let i=0;i<=10;i++){const c=interpolateBox(HOME,t,i/10);assert(c.w>0&&Math.abs(c.w/c.h-1100/700)<1e-8)}
}
console.log(`PASS: ${checks} tour/camera checks; 51 guided chapters, pause/resume, stale callback cancellation, no auto-start, bounded deterministic camera (virtual RAF, not browser)`);
// Browser timers are Web IDL methods. Do not call unbound native timers as Tour methods.
const nativeSet=globalThis.setTimeout,nativeClear=globalThis.clearTimeout;
let pending=null;
try{
 globalThis.setTimeout=function(fn){assert.equal(this,globalThis);pending=fn;return 7};
 globalThis.clearTimeout=function(id){assert.equal(this,globalThis);assert.equal(id,7);pending=null};
 const natural=new Tour({open:()=>{},play:()=>{}});natural.start('overview');natural.complete();assert.equal(natural.status,'waiting');assert.equal(typeof pending,'function');natural.hold();assert.equal(pending,null);natural.resume();const callback=pending;callback();assert.equal(natural.index,1);natural.stop();
 console.log('PASS: default timer receiver and chapter resume');
}finally{globalThis.setTimeout=nativeSet;globalThis.clearTimeout=nativeClear;}
