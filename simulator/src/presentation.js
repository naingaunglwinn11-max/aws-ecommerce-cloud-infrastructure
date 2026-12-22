// Viewer-facing copy only; the timeline and synthetic state remain authoritative.
import {messageFor} from './message.js';
export const chapterCopy=Object.freeze({
  "access": [
    "Private application access",
    "Protect the application behind the edge."
  ],
  "product": [
    "Cache and database",
    "Use cached data before querying the database."
  ],
  "auth": [
    "Identity and authorization",
    "Reject invalid tokens and enforce ownership."
  ],
  "checkout": [
    "Reliable checkout",
    "Avoid duplicate orders and lost events."
  ],
  "orders": [
    "Event-driven order processing",
    "Decouple checkout from downstream work."
  ],
  "failure": [
    "Payment failure and reconciliation",
    "Fail safely without double-charging."
  ],
  "scale": [
    "Elastic application capacity",
    "Route traffic only to healthy instances."
  ],
  "security": [
    "Security and governance",
    "Block unsafe requests and route security findings."
  ],
  "az": [
    "Availability Zone failure",
    "Restore healthy routing and reconcile uncertain writes."
  ],
  "release": [
    "Controlled application releases",
    "Require healthy readiness before promotion."
  ],
  "observe": [
    "Observability and FinOps",
    "Surface synthetic operational and cost signals."
  ],
  "disaster": [
    "Disaster recovery",
    "Restore in isolation and verify before release."
  ]
});
const excerpts=Object.freeze({
  "access/dynamic/2": [
    "HTTPS at the edge",
    "CloudFront receives the browser request; WAF evaluates it."
  ],
  "access/dynamic/3": [
    "Dynamic content",
    "CloudFront forwards uncached requests through its VPC origin."
  ],
  "access/dynamic/4": [
    "Private origin gate",
    "The internal load balancer checks the expected host and verification header."
  ],
  "access/dynamic/5": [
    "Healthy EC2 target",
    "The load balancer forwards to a healthy private application instance."
  ],
  "product/miss/6": [
    "Cache lookup",
    "The product API looks for a cached item in Redis."
  ],
  "product/miss/7": [
    "Cache miss",
    "The item is not cached; the application falls back to MySQL."
  ],
  "product/miss/8": [
    "Database query",
    "EC2 reads the active RDS writer using its stable endpoint."
  ],
  "product/miss/9": [
    "Product returned",
    "MySQL returns authoritative product data to the application."
  ],
  "checkout/accepted/4": [
    "Authorized checkout",
    "The request includes an idempotency key to protect against duplicate orders."
  ],
  "checkout/accepted/5": [
    "Open database transaction",
    "The proposed order API connects through RDS Proxy."
  ],
  "checkout/accepted/6": [
    "Atomic commit",
    "The pending order and durable outbox intent commit in one transaction."
  ],
  "checkout/accepted/7": [
    "Durable event intent",
    "The stored outbox intent can be published after the transaction commits."
  ],
  "orders/success/0": [
    "Read the outbox",
    "The publisher reads a committed event intent."
  ],
  "orders/success/1": [
    "Publish OrderCreated",
    "The publisher sends the event to EventBridge; delivery may repeat."
  ],
  "orders/success/2": [
    "Queue the event",
    "SQS buffers order events and supports at-least-once delivery."
  ],
  "orders/success/3": [
    "Deduplicate and dispatch",
    "The dispatcher uses durable event and order identities to avoid duplicate work."
  ],
  "orders/success/4": [
    "Start the workflow",
    "Step Functions coordinates downstream order tasks."
  ],
  "failure/decline/1": [
    "Submit payment",
    "The synthetic provider request uses an idempotency key."
  ],
  "failure/decline/2": [
    "Payment declined",
    "The provider returns a definitive rejection."
  ],
  "failure/decline/3": [
    "Begin compensation",
    "The workflow receives the decline and starts compensation."
  ],
  "failure/decline/4": [
    "Release reserved stock",
    "Record failure and release inventory together; no notification is sent."
  ],
  "scale/spike/3": [
    "Load signal",
    "Illustrative traffic metrics indicate increased demand."
  ],
  "scale/spike/4": [
    "Scale-out decision",
    "Target tracking requests instances within the 2–4 capacity range."
  ],
  "scale/spike/5": [
    "Warmup and readiness",
    "New instances must pass health checks before receiving traffic."
  ],
  "scale/spike/6": [
    "Healthy target routing",
    "The load balancer distributes traffic only to healthy targets."
  ]
});
const toneText={request:'Request',response:'Response',dns:'DNS',event:'Event / state',sync:'Replication',success:'Confirmed',reject:'Rejected',warning:'Review / wait',retry:'Retry'};
export function presentationFor(scene,variant,index,step,count){
 const chapter=chapterCopy[scene];if(!chapter||!step||!Number.isInteger(index)||index<0||index>=count)throw Error('Invalid presentation step');
 const m=messageFor(step),copy=excerpts[`${scene}/${variant}/${index}`]??[step.title,step.detail];
 return {chapter:chapter[0],purpose:chapter[1],action:copy[0],detail:copy[1],tone:m.tone,toneText:toneText[m.tone],step:`Step ${index+1} / ${count}`};
}
