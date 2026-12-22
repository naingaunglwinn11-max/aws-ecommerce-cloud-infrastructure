// A focused, synthetic lifecycle projection. Only HEALTHY targets are routable.
export function fleetTargets(branch, index) {
  if (branch === 'in') return index === 0 ? ['healthy','healthy','healthy','healthy'] : index === 1 ? ['healthy','healthy','draining','draining'] : ['healthy','healthy'];
  if (index < 4) return ['healthy','healthy'];
  const phase = index === 4 ? 'launching' : index === 5 ? 'warming' : 'healthy';
  return ['healthy','healthy',phase,phase];
}
export function renderFleet(svg, scene, branch, index, running) {
  svg.querySelector('#fleetProjection')?.remove();
  if (scene !== 'scale') return;
  const targets = fleetTargets(branch,index);
  const group = document.createElementNS('http://www.w3.org/2000/svg','g');
  group.id = 'fleetProjection';
  group.setAttribute('role','group');
  group.setAttribute('aria-label','Illustrative fleet: '+targets.join(', ')+'. Only healthy targets receive traffic.');
  group.setAttribute('data-running',String(running));
  group.innerHTML = '<text class="fleet-heading" x="55" y="475">SYNTHETIC TARGET LIFECYCLE · ONLY HEALTHY TARGETS ROUTE TRAFFIC</text><path class="fleet-bus" d="M167.5 505 H'+(167.5+(targets.length-1)*350)+'"/>' + targets.map((phase,i)=>`
    <g class="fleet-target ${phase}" transform="translate(${55+i*350},550)">
      ${phase==='healthy'?'<path class="fleet-route" d="M112.5 -45 V0"/><circle class="fleet-flow" cx="112.5" cy="-24" r="3"/>':''}
      <rect class="fleet-card" width="225" height="76" rx="11"/>
      <image href="assets/service-symbols/Amazon-EC2.svg" x="12" y="17" width="42" height="42"/>
      <text class="fleet-name" x="65" y="29">${i<2||branch==='in'?'EXISTING':'NEW'} TARGET ${i+1}</text>
      <text class="fleet-phase" x="65" y="46">${phase.toUpperCase()}</text><text class="fleet-phase" x="65" y="62">${phase==='healthy'?'ROUTABLE':'NOT ROUTABLE'}</text>
    </g>`).join('');
  svg.insertBefore(group,svg.querySelector('#marker'));
}
export function setFleetRunning(svg, running) {
  svg.querySelector('#fleetProjection')?.setAttribute('data-running',String(running));
}
