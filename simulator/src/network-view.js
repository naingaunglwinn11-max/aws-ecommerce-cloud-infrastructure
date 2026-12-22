import {iconMarkup} from './icons.js';
// P7 network model: these are declared design relationships, not deployment evidence.
// Repeated app-group cards refer to one policy identity; SGs and routes are not packet hops.
const item=(name,detail,info,glyph)=>({name,detail,info,glyph,status:'DECLARED'});
export const networkNodes={
  netAppSg:item('App security group','No blanket HTTPS egress','P14 describes private targets in two AZs with no blanket HTTPS egress. This is a policy boundary, not a packet-processing hop.','SG'),
  netTargets:item('Application targets','Private • across two AZs','The internal ALB reaches approved private targets. AZ assignments shown in the simulator are illustrative, not discovered resources.','EC'),
  netEndpointSg:item('Endpoint group','Private DNS • two AZs','The application group reaches the interface endpoint security group on TCP 443. This card represents policy, not a service hop.','SG'),
  netInterface:item('Interface endpoints','Private AWS API path','Private DNS and endpoint interfaces provide private API access across two AZs in the P14 model. No live connectivity is checked.','VP'),
  netApis:item('Private AWS APIs','SSM • Messages • Secrets','The P14 endpoint path includes Systems Manager, its messaging APIs, and Secrets Manager. Identity and resource permissions still apply.','AP'),
  netRoutes:item('Application routes','No default NAT path','Application route tables have no default NAT path in this model. Public routes are separate; NAT defaults off.','RT'),
  netGateway:item('S3 gateway endpoint','Route association only','The gateway endpoint provides an S3 prefix route association. Route availability is not permission to access a bucket.','GW'),
  netDbSg:item('Database group','Isolated subnet group','The app group is the approved client identity for TCP 3306. This box represents a security policy boundary, not an intermediary.','SG'),
  netMysql:item('MySQL endpoint','Stable client endpoint','The logical client endpoint reconnects to the current writer after failover. Authentication and TLS still apply; this is not a live endpoint.','DB'),
  netWriter:item('MySQL Multi-AZ','Writer + sync standby','One current writer and a synchronous standby are modeled. The standby is not a reader; the actual AZ placement is unknown.','DB'),
  netCacheSg:item('Cache group','No direct public route','The app group is an approved client identity for TCP 6379. The cache security group is policy, not a processing hop.','SG'),
  netRedisPrimary:item('Redis primary','Primary endpoint','The declared cache model distinguishes primary and reader endpoints and uses IAM identity with TLS. No cache is accessed here.','R'),
  netRedisReader:item('Redis reader','Reader endpoint','The declared cache group includes replication and a reader endpoint. The simulator does not measure or verify replication.','R')
};
export const networkLanes=[
  {title:'PRIVATE INGRESS • TWO AZs',ids:['origin','alb','netAppSg','netTargets'],labels:['HTTPS 443','HTTP 80','applies']},
  {title:'PRIVATE API ACCESS',ids:['netAppSg','netEndpointSg','netInterface','netApis'],labels:['TCP 443','private DNS','interface']},
  {title:'S3 ROUTING • AUTHORIZATION IS SEPARATE',ids:['netRoutes','netGateway','s3'],labels:['prefix','route only']},
  {title:'ISOLATED DATABASE • STABLE CLIENT ENDPOINT',ids:['netAppSg','netDbSg','netMysql','netWriter'],labels:['TCP 3306','IAM + TLS','current']},
  {title:'CACHE • NO DIRECT PUBLIC ROUTE',ids:['netAppSg','netCacheSg','netRedisPrimary','netRedisReader'],labels:['TCP 6379','IAM + TLS','replication']}
];
export const networkIds=[...new Set(networkLanes.flatMap(l=>l.ids))];
export const networkPairs=networkLanes.flatMap(l=>l.ids.slice(1).map((id,i)=>[l.ids[i],id]));
export function buildNetworkView(svg,catalog){
  if(svg.dataset){svg.dataset.homeWidth='1100';svg.dataset.homeHeight='700';}
  const xs=[35,310,585,860], width=215, seen=new Map();
  let markup='<defs><marker id="arrow" viewBox="0 0 10 10" refX="9" refY="5" markerWidth="7" markerHeight="7" orient="auto-start-reverse"><path d="M 0 0 L 10 5 L 0 10 z" fill="#718fa1"/></marker></defs>';
  markup+='<rect x="14" y="12" width="1092" height="676" rx="14" class="boundary"/><text x="35" y="36" class="boundary-label">P7 NETWORK • DECLARED MODEL • NOT LIVE</text><text x="35" y="56" class="sub-label">POLICY AND ROUTE CARDS ARE BOUNDARIES, NOT PACKET HOPS • REPEATED APP GROUP IS ONE IDENTITY</text><text x="35" y="76" class="sub-label">REGION NOT SELECTED • PUBLIC SUBNETS DO NOT HOST THE ALB • NAT DEFAULTS OFF</text>';
  networkLanes.forEach((lane,row)=>{
    const y=110+row*110;
    markup+=`<text x="35" y="${y}" class="boundary-label">${lane.title}</text>`;
    lane.ids.forEach((id,col)=>{
      const n=catalog[id],x=xs[col],cy=y+12,count=seen.get(id)||0;seen.set(id,count+1);
      if(col){const start=xs[col-1]+width,end=x;markup+=`<path id="edge-${lane.ids[col-1]}__${id}" class="edge" d="M${start} ${cy+35} H${end}" marker-end="url(#arrow)"/><text class="route-label" x="${(start+end)/2}" y="${cy+27}" text-anchor="middle">${lane.labels[col-1]}</text>`;}
      const iconId=id==='netMysql'||id==='netWriter'?'db':id==='netRedisPrimary'||id==='netRedisReader'?'redis':id;
      markup+=`<g class="node" id="node-${id}${count?'-ref'+count:''}" data-node="${id}" tabindex="0" role="button" aria-pressed="false" aria-label="${n.name}: ${n.detail}${count?' (same policy reference)':''}" transform="translate(${x} ${cy})"><rect class="card" width="${width}" height="70" rx="9"/><rect class="icon" x="10" y="12" width="32" height="32" rx="7"/>${iconMarkup(iconId,n)}<text class="name" x="50" y="25">${n.name}</text><text class="detail" x="50" y="43">${n.detail}</text><text class="tag" x="50" y="59">${n.status}</text></g>`;
    });
  });
  markup+='<circle id="marker" r="7" cx="-20" cy="-20"/>';
  svg.innerHTML=markup;
}
