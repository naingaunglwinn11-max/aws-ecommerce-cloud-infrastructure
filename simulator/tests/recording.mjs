import assert from 'node:assert/strict';
import {tours} from '../src/tour.js';
import {scenes} from '../src/scenarios.js';import {moreScenes} from '../src/extended.js';
import {profile,packetProgress} from '../src/pacing.js';import {targetBox} from '../src/camera.js';
const all={...scenes,...moreScenes};const expected=Object.entries(all).flatMap(([id,s])=>Object.keys(s.variants).map(v=>[id,v]));
assert.deepEqual(tours.complete.chapters,expected);assert.equal(expected.length,34);assert.equal(expected.reduce((n,[s,v])=>n+all[s].variants[v].steps.length,0),257);
for(const len of [0,5,20,50,100,200,400,800,4000])for(const tone of ['request','success','reject','warning','retry','event']){const p=profile(len,tone);assert(p.travel>=2);assert(p.travel/2>=1);assert(p.hold>=.55);assert.equal(packetProgress(0,p),0);assert.equal(packetProgress(1,p),1);}
for(const h of [740,900,1055]){const home={x:0,y:0,w:1400,h};const box=targetBox([{x:1100,y:h-100,width:220,height:70}],home);assert(box.x>=0&&box.y>=0&&box.x+box.w<=home.w+1e-8&&box.y+box.h<=home.h+1e-8);assert(Math.abs(box.w/box.h-home.w/home.h)<1e-8);}
console.log('PASS: all 34 unique chapters / 257 steps; >=1s travel at 2x; expanded camera bounds');
