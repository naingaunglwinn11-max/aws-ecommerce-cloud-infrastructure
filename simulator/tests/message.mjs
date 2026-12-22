import assert from 'node:assert/strict';
import {messageFor,placeMessage,symbols} from '../src/message.js';
import {scenes} from '../src/scenarios.js';
import {moreScenes} from '../src/extended.js';
let count=0,checks=0;
for(const scene of Object.values({...scenes,...moreScenes}))for(const branch of Object.values(scene.variants))for(const step of branch.steps){
  count++;const m=messageFor(step);assert.ok(m.label&&m.label.length<=40);assert.equal(m.symbol,symbols[m.tone]);assert.deepEqual(m,messageFor(step));if(['error','failure'].includes(step.kind))assert.ok(['reject','retry','warning'].includes(m.tone),step.title);checks+=4;
}
for(const [title,kind,tone,symbol] of [['Confirmed decline','error','reject','×'],['Retry attempt 2','error','retry','↻'],['Persist REQUIRES_REVIEW','error','warning','!'],['Confirmed result','response','success','✓'],['Accepted response','response','response','↩'],['Sender approval required','request','warning','!'],['Cache miss','response','warning','!'],['Publish intent','request','event','↯']]){
  const m=messageFor({title,kind});assert.equal(m.tone,tone);assert.equal(m.symbol,symbol);checks+=2;
}
const intersects=(a,b)=>a.x<b.x+b.w&&a.x+a.w>b.x&&a.y<b.y+b.h&&a.y+a.h>b.y;
for(const bounds of [{w:920,h:600},{w:500,h:280},{w:300,h:190}]){
 const obstacles=[{x:10,y:40,w:100,h:65},{x:135,y:40,w:100,h:65},{x:70,y:130,w:100,h:45}];
 for(let x=0;x<=bounds.w;x+=15)for(let y=0;y<=bounds.h;y+=15){const anchor={x,y};const box=placeMessage(anchor,{w:120,h:25},bounds,obstacles);assert.deepEqual(box,placeMessage(anchor,{w:120,h:25},bounds,obstacles));checks++;
  if(box){assert.ok(box.x>=6&&box.y>=6&&box.x+box.w<=bounds.w-6&&box.y+box.h<=bounds.h-6);assert.ok(!obstacles.some(o=>intersects(box,o)));assert.ok(!intersects(box,{x:x-5,y:y-5,w:10,h:10}));checks+=3;}
 }
}
assert.equal(placeMessage({x:50,y:50},{w:100,h:30},{w:150,h:100},[{x:0,y:0,w:150,h:100}]),null);checks++;
assert.equal(placeMessage({x:-1,y:30},{w:100,h:30},{w:150,h:100},[]),null);checks++;
console.log(`PASS: ${count} events; ${checks} semantic label and collision placement assertions`);
