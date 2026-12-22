import assert from 'node:assert/strict';
import {traceFrame,pathStyles} from '../src/visual.js';
import {scenes} from '../src/scenarios.js';import {moreScenes} from '../src/extended.js';import {catalog} from '../src/focus.js';
let steps=0,checks=0;
for(const s of Object.values({...scenes,...moreScenes}))for(const v of Object.values(s.variants))for(const step of v.steps){steps++;for(const f of [0,.1,.25,.5,1]){const a=traceFrame(step,f);assert.ok(catalog[a.from]&&catalog[a.to]);assert.equal(a.to,step.node);assert.ok(pathStyles[a.kind]);assert.equal(a.distances[0],step.reverse?1-f:f);assert.ok(a.distances.every(x=>x>=0&&x<=1));assert.deepEqual(a,traceFrame(step,f));const reduced=traceFrame(step,f,true);assert.deepEqual(reduced.distances,[step.reverse?0:1]);checks+=7;}}
console.log(`PASS: ${steps} timeline events; ${checks} visual projection checks (direction, trace type, reduced motion, deterministic replay)`);
