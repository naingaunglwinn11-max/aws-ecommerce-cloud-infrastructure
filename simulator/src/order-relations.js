// Shared proposed order-flow identities. Logical relationships, not deployment evidence.
const pairs=[
  ['api','proxy'],
  ['proxy','db'],
  ['db','outbox'],
  ['outbox','publisher'],
  ['publisher','bus'],
  ['bus','queue'],
  ['queue','dispatcher'],
  ['dispatcher','workflow'],
  ['workflow','db'],
  ['db','notify'],
  ['notify','sender'],
  ['sender','ses']
];
export const orderLinks=Object.freeze(Object.fromEntries(pairs.map(([a,b])=>[a+'_'+b,Object.freeze([a,b])])));
export function orderEdge(a,b){const id=a+'_'+b;const pair=orderLinks[id];return pair&&pair[0]===a&&pair[1]===b?a+'__'+b:null;}
