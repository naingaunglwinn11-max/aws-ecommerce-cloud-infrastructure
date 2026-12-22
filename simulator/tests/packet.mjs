import assert from 'node:assert/strict';
import {packetSize,packetGlyph,packetPlacement} from '../src/visual.js';
const bounds={left:0,top:0,right:100,bottom:100};
const obstacles=[{left:60,right:90,top:40,bottom:60}];
assert.equal(packetSize({x:30,y:50},bounds,obstacles),22);
assert.equal(packetSize({x:50,y:50},bounds,obstacles),18);
assert.equal(packetSize({x:52,y:50},bounds,obstacles),14);
assert.equal(packetSize({x:54,y:50},bounds,obstacles),0);
assert.equal(packetSize({x:7,y:50},bounds,[]),14);
assert.equal(packetSize({x:6,y:50},bounds,[]),0);
assert.equal(packetSize({x:-1,y:50},bounds,[]),0);
assert.equal(packetGlyph({title:'Redis lookup'},'request'),'database');
assert.equal(packetGlyph({title:'Confirmed decline'},'reject'),'reject');
assert.equal(packetGlyph({title:'Redis lookup'},'reject'),'reject');
console.log('PASS: 10 adaptive packet sizing and glyph semantics checks');

const a=packetPlacement({x:54,y:50},bounds,obstacles);assert(a&&a.offset&&a.size>0);assert.equal(packetPlacement({x:-1,y:50},bounds,[]),null);assert.deepEqual(packetPlacement({x:30,y:50},bounds,obstacles),{x:30,y:50,size:22,offset:false});assert.equal(packetPlacement({x:50,y:50},bounds,[bounds]),null);console.log('PASS: exact path and bounded tether fallback');

const protoAnchor=Object.create({x:30,y:50});assert.deepEqual(packetPlacement(protoAnchor,bounds,obstacles),{x:30,y:50,size:22,offset:false});
