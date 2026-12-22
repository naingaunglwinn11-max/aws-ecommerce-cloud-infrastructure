// Explicit reading sequences for dense logical diagrams. Rows alternate direction;
// grouping is editorial only: it adds no physical network or trust boundary.
const preferred={
 'Order processing':['outbox','publisher','bus','queue','dispatcher','workflow','inventory','payment','provider','db','notify','sender','targetdlq','consumerdlq','operator'],
 'Order processing workflow':['user','cognito','api','proxy','db','outbox','publisher','bus','queue','dispatcher','workflow','inventory','payment','provider','notify','sender','ses','targetdlq','consumerdlq'],
 'Checkout and idempotency':['user','cf','origin','alb','ec2a','api','proxy','db','outbox'],
 'Payment failure and uncertainty':['queue','dispatcher','workflow','payment','provider','db','inventory','operator'],
 'Security evaluation':['user','cf','origin','trail','guard','inspector','config','hub','secrule','seclogs','operator'],
 'Security and governance':['user','cf','origin','alb','ec2a','cognito','api','kms','guard','inspector','config','hub','secrule','seclogs','operator','trail'],
 'Observability and FinOps':['ec2a','telemetry','cw','sns','operator','budget','anomaly','canary'],
 'Disaster recovery':['db','backup','vault','restore','operator','pitr','redisrestore','redis','standby'],
 'CI/CD release':['pipeline','build','image','ami','template','asg','ec2a','operator']
};
export function layoutOrder(ids,title){
 const order=preferred[title]??[];const present=new Set(ids);
 return [...new Set([...order.filter(id=>present.has(id)),...ids])];
}
