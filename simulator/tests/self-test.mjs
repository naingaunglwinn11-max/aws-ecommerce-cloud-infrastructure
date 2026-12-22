import assert from 'node:assert/strict';
import {Engine} from '../src/engine.js';
import {scenes} from '../src/scenarios.js';
import {nodes, edges} from '../src/graph.js';

const variants = Object.values(scenes).flatMap(scene => Object.values(scene.variants));
assert.equal(variants.length, 6);
for (const variant of variants) {
  assert.ok(variant.steps.length > 0, variant.label);
  for (const step of variant.steps) {
    assert.ok(edges[step.edge], `${variant.label}: missing edge ${step.edge}`);
    assert.ok(nodes[step.node], `${variant.label}: missing node ${step.node}`);
    assert.ok(step.title && step.detail, variant.label);
  }
}
const names = variant => variant.steps.map(step => step.edge);
assert.ok(names(scenes.access.variants.dynamic).includes('albEc2'));
assert.ok(!names(scenes.access.variants.staticHit).includes('cfS3'));
assert.ok(names(scenes.access.variants.staticMiss).includes('cfS3'));
assert.ok(!names(scenes.access.variants.rejected).includes('albEc2'));
assert.ok(!names(scenes.product.variants.hit).includes('ec2Db'));
assert.ok(names(scenes.product.variants.miss).includes('ec2Db'));
let queued;
globalThis.requestAnimationFrame = callback => { queued = callback; return 1; };
globalThis.cancelAnimationFrame = () => { queued = null; };
let latest;
const engine = new Engine(snapshot => { latest = snapshot; });
engine.load(scenes.product.variants.miss.steps);
assert.equal(latest.index, 0);
engine.forward();
assert.equal(latest.index, 1);
engine.back();
assert.equal(latest.index, 0);
engine.seek(engine.total);
assert.equal(latest.index, engine.steps.length - 1);
engine.back();
assert.equal(latest.index, engine.steps.length - 2);
engine.restart();
assert.equal(latest.pos, 0);
engine.play();
assert.equal(engine.running, true);
queued(1000);
queued(1500);
assert.ok(engine.pos > 0);
engine.pause();
const paused = engine.pos;
assert.equal(engine.running, false);
assert.ok(paused > 0);
engine.seek(-9);
assert.equal(engine.pos, 0);
console.log(`PASS: ${variants.length} variants, graph references, branch invariants and timeline controls`);
