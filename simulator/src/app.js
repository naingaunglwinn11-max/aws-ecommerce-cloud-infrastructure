import {presentationFor,chapterCopy} from './presentation.js';
import {profile,packetProgress} from './pacing.js';
import { messageFor } from './message.js';
import { traceFrame, renderTrace, markTrace, clearMessage } from './visual.js';
import { Tour, tours } from './tour.js';
import { HOME, targetBox, interpolateBox } from './camera.js';
import { renderFleet, setFleetRunning } from './fleet.js';
import { stateAt } from './state.js';
import { moreScenes } from './extended.js';
import { views, buildScene, buildView, catalog } from './focus.js';
import { scenes } from './scenarios.js';
import { nodes, buildGraph } from './graph.js';
import { Engine } from './engine.js';
Object.assign(scenes, moreScenes);
for (const d of Object.values(scenes)) {
    d.resetState ??= 'Paused at the first synthetic event; no external operation has run.';
    for (const v of Object.values(d.variants)) {
        v.startState ??= d.resetState;
        v.expectedTerminal ??= v.steps.at(-1).detail;
        v.steps.forEach((q, i) => Object.assign(q, { event: q.title, status: q.kind, evidence: 'SYNTHETIC / OFFLINE', virtualTime: i * 1.6 }));
    }
}
let viewMode = false;
const $ = id => document.getElementById(id), svg = $('diagram');
buildGraph(svg);
let scene = 'access', variant = 'dynamic', lastKey = '', selected = null;
function inspectNode(id) { selected = id; document.querySelectorAll('.node').forEach(n => { const chosen = n.dataset.node === id; n.classList.toggle('selected', chosen); n.setAttribute('aria-pressed', String(chosen)); }); const n = catalog[id]; const role = (!viewMode && scene === 'az' && engine.steps.length && engine.snapshot().index >= 2 && (id === 'db' || id === 'standby')) ? (id === 'standby' ? ' Synthetic state: promoted to active writer; reconnect by the same endpoint.' : ' Synthetic state: former primary unavailable.') : ''; const displayName = role ? (id === 'standby' ? 'Promoted MySQL' : 'Former primary') : n.name; $('inspector').innerHTML = `<span class="status">${n.status} · OFFLINE SOURCE</span><h3>${displayName}</h3><p>${n.info}${role}</p>`; }
function renderState(snapshot, focus = false) {
    const panel = $('syntheticState');
    const heading = '<div class="aside-title"><span>ILLUSTRATIVE STATE</span><span>SYNTHETIC</span></div>';
    panel.innerHTML = heading + (snapshot ? '<div class="state-grid">' + Object.entries(snapshot).map(([k, v]) => `<div class="state-cell"><small>${k.replace(/([a-z])([A-Z])/g, '$1 $2').replace(/_/g, ' ')}</small><strong>${v}</strong></div>`).join('') + '</div>' : `<p>${focus ? 'Static focus: choose a scenario to see modeled state.' : 'Timeline narration only; no state projection for this scenario yet.'}</p>`);
}
function drawCheckpoints(st) { const bar = $('checkpoints'); bar.replaceChildren(...st.steps.map((item, i) => { const cell = document.createElement('span'); cell.className = i < st.index ? 'passed' : i === st.index ? 'current' : 'upcoming'; cell.title = (i + 1) + '. ' + item.title; return cell; })); }
function render(st) {
    const step = st.step, key = scene + '|' + variant + '|' + st.index;
    if (key !== lastKey) {
        lastKey = key;
        drawCheckpoints(st);
        renderState(stateAt(scene, variant, st.index));
        renderFleet(svg, scene, variant, st.index, st.running);
        if (scene === 'az') {
            const promoted = st.index >= 2;
            $('node-db').querySelector('.name').textContent = promoted ? 'Former primary' : 'RDS MySQL';
            $('node-standby').querySelector('.name').textContent = promoted ? 'Promoted MySQL' : 'MySQL standby';
            $('node-db').querySelector('.detail').textContent = promoted ? 'Former primary · unavailable' : 'Active writer';
            $('node-standby').querySelector('.detail').textContent = promoted ? 'Promoted active writer' : 'Sync · no client reads';
            ['db', 'standby'].forEach(id => { const el = $('node-' + id); el.setAttribute('aria-label', el.querySelector('.name').textContent + ': ' + el.querySelector('.detail').textContent); });
            if (selected === 'db' || selected === 'standby')
                inspectNode(selected);
        }
        document.querySelectorAll('.edge').forEach(e => { e.classList.remove('active', 'response', 'error', 'event-active'); e.style.markerStart = ''; e.style.markerEnd = ''; });
        document.querySelectorAll('.node.active').forEach(n => n.classList.remove('active'));
        const path = $('edge-' + step.edge);
        path.classList.add('active');
        if (step.kind === 'response')
            path.classList.add('response');
        if (step.kind === 'event')
            path.classList.add('event-active');
        if (step.kind === 'error' || step.kind === 'failure')
            path.classList.add('error');
        if (step.reverse) {
            path.style.markerEnd = 'none';
            path.style.markerStart = 'url(#arrow)';
        }
        $('node-' + step.node).classList.add('active');
        const trace = traceFrame(step, st.fraction);
        markTrace(svg, trace, path);
        const message = messageFor(step);
        svg.dataset.traceTone = message.tone;
        path.dataset.traceTone = message.tone;
        $('traceKind').textContent = ({warning:'Review',retry:'Retry',success:'Confirmed',event:'Event',reject:'Rejected'})[message.tone] || trace.label;
        $('traceKind').dataset.tone = message.tone;
        $('traceKind').dataset.kind = trace.kind;
        $('traceFrom').textContent = catalog[trace.from].name;
        $('traceTo').textContent = catalog[trace.to].name;
        $('traceHud').hidden = false;
        $('stepTitle').textContent = step.title;
        const film=presentationFor(scene,variant,st.index,step,st.steps.length);
        $('filmTone').textContent=film.toneText;$('filmTone').dataset.tone=film.tone;
        $('filmAction').textContent=film.action;$('filmDetail').textContent=film.detail;
        $('filmPurpose').textContent=film.purpose;$('filmStep').textContent=film.step;
        $('presentationCaption').textContent = step.title + ' — ' + step.detail;
        $('stepAnnouncement').textContent = 'Step ' + (st.index + 1) + ' of ' + st.steps.length + ': ' + step.title;
        $('stepDetail').textContent = step.detail + (st.pos >= st.total && scenes[scene].variants[variant].expectedTerminal ? ' Expected terminal: ' + scenes[scene].variants[variant].expectedTerminal : '');
        $('kind').textContent = ({reject:'REJECTED',warning:'REVIEW / DEGRADED',retry:'RETRY',success:'CONFIRMED RESULT',event:'ASYNC / STATE EVENT'})[message.tone] || trace.label.toUpperCase();
        $('stepCount').textContent = String(st.index + 1).padStart(2, '0') + ' / ' + String(st.steps.length).padStart(2, '0');
        $('events').textContent = (st.index + 1) + ' SYNTHETIC EVENTS';
        $('timelineLabel').textContent = 'Step ' + (st.index + 1) + ' · ' + step.title;
        $('log').innerHTML = st.steps.slice(0, st.index + 1).map((e, i) => `<li data-tone="${messageFor(e).tone}"><b>${e.title}</b><small>${(i * 1.6).toFixed(1)} virtual s · ${messageFor(e).label}</small></li>`).reverse().join('');
    }
    const detailText = st.pos >= st.total && scenes[scene].variants[variant].expectedTerminal ? step.detail + ' Expected terminal: ' + scenes[scene].variants[variant].expectedTerminal : step.detail;
    if ($('stepDetail').textContent !== detailText)
        $('stepDetail').textContent = detailText;
    setFleetRunning(svg, st.running);
    const valueText = 'Step ' + (st.index + 1) + ' of ' + st.steps.length + ': ' + step.title + (st.pos >= st.total ? ' (complete)' : '');
    if ($('scrub').getAttribute('aria-valuetext') !== valueText)
        $('scrub').setAttribute('aria-valuetext', valueText);
    $('checkpoints').classList.toggle('complete', st.pos >= st.total);
    $('scrub').max = st.total;
    $('scrub').value = st.pos;
    $('timeLabel').textContent = st.pos.toFixed(1) + ' / ' + st.total.toFixed(1) + ' virtual s';
    $('play').textContent = st.running ? '❚❚ Pause' : '▶ Play'; $('recordPlay').textContent=st.running?'Pause':'Play';
    $('phasePill').textContent = st.pos >= st.total ? 'Complete' : st.running ? 'Playing' : 'Paused';
    if ($('cameraFollow').checked)
        followPath(st);
    else
        paintMessage(st);
}
const engine = new Engine(render);
$('scenarioList').innerHTML = Object.entries(scenes).map(([id, d], i) => `<button class="scenario" data-scene="${id}" aria-pressed="false"><span class="num">${String(i + 1).padStart(2, '0')}</span><span>${d.title}</span></button>`).join('');
$('scenePick').innerHTML = '<option value="">Choose scenario</option>' + Object.entries(scenes).map(([id, d], i) => `<option value="${id}">${String(i + 1).padStart(2, '0')} · ${d.title}</option>`).join('');
$('presentScene').innerHTML = $('scenePick').innerHTML;
$('focusPick').innerHTML = '<option value="">Explore P7 views</option>' + Object.entries(views).map(([id, d], i) => `<option value="${id}">${String(i + 1).padStart(2, '0')} · ${d.title}</option>`).join('');
const controls = ['branch', 'play', 'restart', 'back', 'next', 'scrub', 'speed', 'reduced'];
function setControls(disabled) { controls.forEach(id => $(id).disabled = disabled); }
function showView(id) { closeDetails(false); if (!id) {
    selectScene(scene);
    return;
} engine.pause(); engine.steps = []; viewMode = true; svg.classList.remove('trace-active'); delete svg.dataset.traceKind; $('traceHud').hidden = true; clearMessage(); renderState(null, true); $('checkpoints').replaceChildren(); $('checkpoints').classList.remove('complete'); $('scrub').setAttribute('aria-valuetext', 'No timeline in static focus view'); setControls(true); buildView(svg, id); document.querySelector('.evidence').textContent = 'P7 MODEL · SYNTHETIC'; document.querySelector('.stage-footer').children[1].textContent = id === 'network' ? 'AZ placement illustrative · no region selected' : 'Logical focus · no region selected'; resetCamera(); selected = null; $('scenePick').value = ''; $('presentScene').value = ''; $('presentBranch').replaceChildren(); document.querySelectorAll('.scenario').forEach(b => { b.classList.remove('active'); b.setAttribute('aria-pressed', 'false'); }); $('headerScenario').textContent = views[id].title; $('stageTitle').textContent = views[id].title; $('phasePill').textContent = 'Focus'; $('kind').textContent = 'P7 FOCUS'; $('stepTitle').textContent = views[id].title; $('presentationCaption').textContent = views[id].note; $('stepAnnouncement').textContent = views[id].title; $('stepDetail').textContent = views[id].note; $('stepCount').textContent = '—'; $('events').textContent = 'STATIC FOCUS'; $('log').innerHTML = ''; $('timelineLabel').textContent = 'Choose a scenario to animate'; $('timeLabel').textContent = 'Static focus'; $('inspector').innerHTML = '<h3>Explore the architecture</h3><p>Select any service to inspect its role and evidence status.</p>'; }
function loadVariant() { cameraTargets.clear(); $('presentBranch').value = variant; $('recordChapter').textContent=chapterCopy[scene][0]+' · '+scenes[scene].variants[variant].label; engine.pause(); engine.steps = []; lastKey = ''; const steps=scenes[scene].variants[variant].steps; engine.load(steps,steps.map(step=>profile($('edge-'+step.edge).getTotalLength(),messageFor(step).tone))); }
function selectScene(id) { closeDetails(false); engine.pause(); engine.steps = []; viewMode = false; svg.classList.remove('trace-active'); delete svg.dataset.traceKind; setControls(false); scene = id; const data = scenes[id]; $('scenePick').value = id; $('presentScene').value = id; $('focusPick').value = ''; if (moreScenes[id])
    buildScene(svg, data);
else
    buildGraph(svg); document.querySelector('.evidence').textContent = moreScenes[id] ? 'OFFLINE MODEL · SYNTHETIC' : 'SOURCE DECLARATION · SYNTHETIC'; document.querySelector('.stage-footer').children[1].textContent = moreScenes[id] ? 'Logical scenario focus · no region selected' : 'AZ placement illustrative · no region selected'; resetCamera(); selected = null; $('inspector').innerHTML = '<h3>Explore the architecture</h3><p>Select any service to inspect its role and evidence status.</p>'; $('branch').innerHTML = Object.entries(data.variants).map(([key, v]) => `<option value="${key}">${v.label}</option>`).join(''); $('presentBranch').innerHTML = $('branch').innerHTML; variant = Object.keys(data.variants)[0]; $('presentBranch').value = variant; $('headerScenario').textContent = data.title; $('stageTitle').textContent = data.title; document.querySelectorAll('.scenario').forEach(b => { b.classList.toggle('active', b.dataset.scene === id); b.setAttribute('aria-pressed', String(b.dataset.scene === id)); }); loadVariant(); }
const tour = new Tour({ open: (id, branch) => { selectScene(id); variant = branch; $('branch').value = branch; loadVariant(); }, play: () => engine.play(), notify: t => { $('recordStatus').textContent=t.status==='complete'?'Demonstration complete':t.active?`Chapter ${t.index+1} / ${t.count}`:'Manual chapter'; const waiting = t.status === 'waiting' || t.status === 'held'; $('tourStatus').textContent = t.status === 'idle' ? 'Manual exploration' : t.status === 'complete' ? 'Tour complete · local simulation' : `Chapter ${t.index + 1} / ${t.count}${t.status === 'held' ? ' · paused' : t.status === 'waiting' ? ' · next chapter soon' : ''}`; $('recordStart').disabled=t.active; $('recordPlan').disabled=t.active; $('recordStop').disabled=!t.active; if(waiting)$('recordPlay').textContent=t.status==='held'?'Resume tour':'Pause tour'; $('tourStop').disabled = !t.active; $('tourStart').disabled = t.active; $('tourPick').disabled = t.active; if (waiting)
        $('play').textContent = t.status === 'held' ? '▶ Resume tour' : '❚❚ Pause tour'; } });
engine.onComplete = () => tour.complete();
function stopTour() { if (tour.active || tour.status === 'complete')
    tour.stop(); }
function manual(fn) { stopTour(); fn(); }
function togglePlay() { if (tour.hold() || tour.resume())
    return; engine.running ? engine.pause() : engine.play(); }
$('tourStart').onclick = () => { $('cameraFollow').checked = true; tour.start($('tourPick').value); };
$('tourStop').onclick = () => { tour.stop(); engine.pause(); $('tourStart').focus(); };
for (const b of document.querySelectorAll('.scenario'))
    b.addEventListener('click', () => manual(() => selectScene(b.dataset.scene)));
for (const id of ['scenePick', 'presentScene'])
    $(id).onchange = e => { if (e.target.value)
        manual(() => selectScene(e.target.value)); };
$('focusPick').onchange = e => manual(() => showView(e.target.value));
for (const id of ['branch', 'presentBranch'])
    $(id).onchange = e => manual(() => { variant = e.target.value; $('branch').value = variant; loadVariant(); });
$('play').onclick = togglePlay;
$('restart').onclick = () => manual(() => engine.restart());
$('back').onclick = () => manual(() => engine.back());
$('next').onclick = () => manual(() => engine.forward());
$('speed').onchange = e => { engine.speed = Number(e.target.value); };
$('scrub').oninput = e => manual(() => { const value = Number(e.target.value); engine.seek(engine.total - value < 0.011 ? engine.total : value); });
$('scrub').onkeydown = e => { if (e.altKey || e.ctrlKey || e.metaKey || e.shiftKey)
    return; if (['ArrowLeft', 'ArrowDown', 'ArrowRight', 'ArrowUp', 'Home', 'End'].includes(e.key)) {
    e.preventDefault();
    e.stopPropagation();
    manual(() => { if (['ArrowLeft', 'ArrowDown'].includes(e.key))
        engine.back();
    else if (['ArrowRight', 'ArrowUp'].includes(e.key))
        engine.forward();
    else
        engine.seek(e.key === 'Home' ? 0 : engine.total); });
} };
$('reduced').checked = matchMedia('(prefers-reduced-motion: reduce)').matches;
$('reduced').onchange = () => { engine.draw(); if (tour.status === 'waiting' || tour.status === 'held')
    tour.update(); };
const panel = $('panel'), right = $('right');
let inspectorReturn = panel;
function syncPanel() {
    panel.setAttribute('aria-expanded', String(!right.hidden));
    const presenting = document.body.classList.contains('presentation');
    $('present').setAttribute('aria-pressed', String(presenting));
    $('presentationCaption').hidden = false;
    $('presentScene').hidden = true; $('presentBranch').hidden = true;
}
const full = $('fullscreen');
let expanded = false, previousPresentation = false;
function syncFull() {
    const native = !!document.fullscreenElement, active = native || expanded;
    full.setAttribute('aria-pressed', String(active));
    const label = expanded ? 'Exit expanded view' : native ? 'Exit fullscreen' : 'Enter fullscreen (expanded view if unavailable)';
    full.setAttribute('aria-label', label); full.title = label;
    full.dataset.mode = expanded ? 'expanded' : native ? 'native' : 'normal';
}
function exitExpanded() {
    expanded = false; document.body.classList.remove('expanded-view');
    document.body.classList.toggle('presentation', previousPresentation); syncPanel(); syncFull();
}
full.onclick = async () => {
    if (expanded) { exitExpanded(); return; }
    if (document.fullscreenElement) {
        try { await document.exitFullscreen(); } catch { $('stepAnnouncement').textContent = 'Use Escape to exit native fullscreen.'; }
        return;
    }
    try {
        if (!document.documentElement.requestFullscreen) throw Error('Fullscreen unavailable');
        await document.documentElement.requestFullscreen();
        if (!document.fullscreenElement) throw Error('Fullscreen unavailable');
    } catch {
        previousPresentation = document.body.classList.contains('presentation');
        expanded = true; closeDetails(false); document.body.classList.add('presentation','expanded-view');
        $('stepAnnouncement').textContent = 'Native fullscreen is unavailable. Expanded presentation view is active; use the fullscreen button or Escape to exit.';
        syncPanel(); syncFull();
    }
};
document.addEventListener('fullscreenchange', syncFull); syncFull();
function closeDetails(restore=true) { right.hidden=true; document.body.classList.remove('show-details'); syncPanel(); if(restore) (inspectorReturn.isConnected ? inspectorReturn : panel).focus(); }
function positionInspector(){const top=document.querySelector('.stage-bar').getBoundingClientRect().bottom-document.querySelector('main').getBoundingClientRect().top+6;right.style.top=top+'px';}
new ResizeObserver(()=>{if(!right.hidden)positionInspector();}).observe(document.querySelector('.stage-bar'));
function openDetails(trigger=panel) { inspectorReturn=trigger; positionInspector(); right.hidden=false; document.body.classList.add('show-details'); syncPanel(); $('closeDetails').focus(); }
$('closeDetails').onclick = () => closeDetails();
$('present').onclick = () => { if(expanded){exitExpanded();$('present').focus();return;} closeDetails(false); document.body.classList.toggle('presentation'); syncPanel(); $('present').focus(); };
panel.onclick = () => { if(right.hidden) openDetails(); else closeDetails(); };
document.addEventListener('keydown', e => { if(e.key !== 'Escape') return;
    if(!right.hidden){e.preventDefault();closeDetails();return;}
    if(expanded){e.preventDefault();exitExpanded();full.focus();return;}
    if(document.body.classList.contains('presentation')&&!document.fullscreenElement){document.body.classList.remove('presentation');syncPanel();$('present').focus();}
});
syncPanel();
svg.addEventListener('click', e => { const g = e.target.closest?.('[data-node]'); if (g) {
    inspectNode(g.dataset.node);
    revealInspector();
} });
svg.addEventListener('keydown', e => { const g = e.target.closest?.('[data-node]'); if (g && (e.key === 'Enter' || e.key === ' ')) {
    e.preventDefault();
    inspectNode(g.dataset.node);
    revealInspector();
} });
document.addEventListener('keydown', e => { if (viewMode || e.defaultPrevented || e.altKey || e.ctrlKey || e.metaKey || e.shiftKey)
    return; if (/^(INPUT|SELECT|TEXTAREA|BUTTON|A)$/.test(e.target.tagName) || e.target.closest?.('[data-node]'))
    return; if (e.key === ' ' && e.target.tagName !== 'BUTTON') {
    e.preventDefault();
    togglePlay();
}
else if (e.key === 'ArrowRight') {
    e.preventDefault();
    manual(() => engine.forward());
}
else if (e.key === 'ArrowLeft') {
    e.preventDefault();
    manual(() => engine.back());
} });
function revealInspector() { if (right.hidden && !recording && !document.body.classList.contains('presentation')) openDetails($('node-'+selected) || panel); }
let home = {...HOME}, box = { ...HOME }, cameraTargets = new Map();
function resetCamera() { cameraTargets.clear(); home={x:0,y:0,w:Number(svg.dataset.homeWidth)||1100,h:Number(svg.dataset.homeHeight)||700}; box = { ...home }; showBox(); }
function disableFollow() { $('cameraFollow').checked = false; }
function pathTarget(step) { const key = step.edge + '|' + step.node; if (cameraTargets.has(key))
    return cameraTargets.get(key); const edge = $('edge-' + step.edge), node = $('node-' + step.node); const bounds = [edge.getBBox()]; if (node) {
    const b = node.getBBox(), m = svg.getCTM().inverse().multiply(node.getCTM());
    const pts = [[b.x, b.y], [b.x + b.width, b.y], [b.x, b.y + b.height], [b.x + b.width, b.y + b.height]].map(([x, y]) => new DOMPoint(x, y).matrixTransform(m));
    const x = Math.min(...pts.map(p => p.x)), y = Math.min(...pts.map(p => p.y));
    bounds.push({ x, y, width: Math.max(...pts.map(p => p.x)) - x, height: Math.max(...pts.map(p => p.y)) - y });
} const result = targetBox(bounds,home); cameraTargets.set(key, result); return result; }
function followPath(st) { const previous = st.index ? pathTarget(st.steps[st.index - 1]) : home; box = interpolateBox(previous, pathTarget(st.step), st.fraction, $('reduced').checked); showBox(); }
$('cameraFollow').onchange = () => { if ($('cameraFollow').checked && !viewMode)
    engine.draw(); if (tour.status === 'waiting' || tour.status === 'held')
    tour.update(); };
function paintMessage(st) { if (!viewMode && st?.step)
    renderTrace(svg, st.step, packetProgress(st.fraction,st.pace), $('reduced').checked); }
function showBox() { svg.setAttribute('viewBox', `${box.x} ${box.y} ${box.w} ${box.h}`); $('zoomLabel').textContent = Math.round(home.w / box.w * 100) + '%'; if (engine.steps.length)
    paintMessage(engine.snapshot()); }
function zoom(f) { disableFollow(); const nw = Math.max(home.w*.4, Math.min(home.w*1.5, box.w * f)), nh = nw * home.h / home.w; box.x += (box.w - nw) / 2; box.y += (box.h - nh) / 2; box.w = nw; box.h = nh; showBox(); }
$('fit').onclick = () => { disableFollow(); resetCamera(); };
$('zoomIn').onclick = () => zoom(.8);
$('zoomOut').onclick = () => zoom(1.25);
$('viewport').addEventListener('wheel', e => { e.preventDefault(); zoom(e.deltaY < 0 ? .9 : 1.1); }, { passive: false });
let drag = null;
svg.addEventListener('pointerdown', e => { if (e.target.closest?.('[data-node]'))
    return; const r = svg.getBoundingClientRect(); disableFollow(); drag = { x: e.clientX, y: e.clientY, bx: box.x, by: box.y, scale: Math.max(box.w / r.width, box.h / r.height) }; svg.setPointerCapture(e.pointerId); });
svg.addEventListener('pointermove', e => { if (!drag)
    return; box.x = drag.bx - (e.clientX - drag.x) * drag.scale; box.y = drag.by - (e.clientY - drag.y) * drag.scale; showBox(); });
svg.addEventListener('pointerup', () => drag = null);
svg.addEventListener('pointercancel', () => drag = null);
selectScene('access');
new ResizeObserver(() => { if (engine.steps.length)
    paintMessage(engine.snapshot()); }).observe($('viewport'));


// Recording studio is opt-in; no autoplay or cloud operations.
let recording=false;
function setRecording(on){
    if(recording===on)return;
    recording=on;
    if(!on)setClean(false);
    closeDetails(false);stopTour();engine.pause();
    if(on&&viewMode)selectScene('access');
    document.body.classList.toggle('recording',on);
    $('recordMode').setAttribute('aria-pressed',String(on));
    $('recordBar').hidden=!on;$('filmCaption').hidden=!on;
    if(on){$('speed').value='1';engine.speed=1;$('cameraFollow').checked=false;resetCamera();$('recordStart').focus();}
    else{$('recordMode').focus();}
    syncPanel();engine.draw();
}
$('recordMode').onclick=()=>setRecording(!recording);
$('recordExit').onclick=()=>setRecording(false);
function setClean(on){document.body.classList.toggle('clean-capture',on);$('recordClean').setAttribute('aria-pressed',String(on));if(on){document.activeElement?.blur();}else if(recording){$('recordClean').focus();}engine.draw();}
$('recordClean').onclick=()=>setClean(!document.body.classList.contains('clean-capture'));
$('recordStart').onclick=()=>{stopTour();engine.pause();$('cameraFollow').checked=false;tour.start($('recordPlan').value);};
$('recordPlay').onclick=()=>togglePlay();
$('recordStop').onclick=()=>{stopTour();engine.pause();};
document.addEventListener('keydown',e=>{if(recording&&e.key==='Escape'){e.preventDefault();if(document.body.classList.contains('clean-capture'))setClean(false);else setRecording(false);}});
if(new URLSearchParams(location.search).get('recording')==='1'){setRecording(true);if(new URLSearchParams(location.search).get('capture')==='1')setClean(true);}
// Read-only plan and deterministic seek for a later frame-capture runner; only enabled in recording mode.
window.recordingStudio=Object.freeze({
    clean(on=true){if(!recording)throw Error('Enter recording mode first');setClean(Boolean(on));},
    plan(id='complete'){return (tours[id]?.chapters??[]).map(([s,b])=>({scene:s,variant:b,title:scenes[s].title,label:scenes[s].variants[b].label,steps:scenes[s].variants[b].steps.length}));},
    seek(s,b,virtualSeconds){if(!recording)throw Error('Enter recording mode first');if(!scenes[s]?.variants[b]||!Number.isFinite(virtualSeconds))throw Error('Invalid capture position');stopTour();if(scene!==s||viewMode)selectScene(s);if(variant!==b){variant=b;$('branch').value=b;loadVariant();}engine.seek(virtualSeconds);return {scene,variant,index:engine.snapshot().index,steps:engine.steps.length,total:engine.total,profile:engine.snapshot().pace};}
});
