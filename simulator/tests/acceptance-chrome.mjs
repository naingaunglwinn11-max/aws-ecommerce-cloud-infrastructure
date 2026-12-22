// Run only against a caller-created, isolated loopback HTTP server. Node 22+.
import {spawn} from 'node:child_process';
import {mkdtemp,readFile,rm} from 'node:fs/promises';
import {existsSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {once} from 'node:events';
const base=new URL(process.argv[2] || 'http://127.0.0.1:8766/');
if(base.protocol!=='http:' || base.hostname!=='127.0.0.1' || base.pathname!=='/' || base.search || base.hash)throw Error('Loopback root URL required');
if(typeof WebSocket!=='function' || typeof fetch!=='function')throw Error('Node with native WebSocket/fetch required (Node 22+)');
const chrome=['/Applications/Google Chrome.app/Contents/MacOS/Google Chrome','/Applications/Chromium.app/Contents/MacOS/Chromium','/usr/bin/chromium','/usr/bin/google-chrome'].find(existsSync);
if(!chrome)throw Error('Chrome/Chromium executable not found');
const sleep=ms=>new Promise(r=>setTimeout(r,ms));
const profile=await mkdtemp(join(tmpdir(),'emart-a6-chrome-'));
let proc,ws,seq=0,exited=false;const pending=new Map(), runtimeErrors=[],badRequests=[];let activeTest=false;
const send=(method,params={})=>new Promise((resolve,reject)=>{const id=++seq;const timer=setTimeout(()=>{pending.delete(id);reject(Error('CDP timeout '+method));},20000);pending.set(id,{resolve,reject,timer});ws.send(JSON.stringify({id,method,params}));});
async function evaluate(expression){const r=await send('Runtime.evaluate',{expression,returnByValue:true});if(r.exceptionDetails)throw Error(r.exceptionDetails.text);return r.result.value;}
const cases=[['browser-check.html',60000],['browser-check.html?small',60000],['state-browser.html',60000],['state-browser.html?small',60000],['visual-browser.html',60000],['visual-browser.html?small',60000],['tour-browser.html',60000],['tour-browser.html?small',60000],['layout-browser.html',180000],['playback-browser.html?speed=2',480000]];
let fail=0;
try{
 proc=spawn(chrome,['--headless=new','--disable-background-networking','--disable-component-update','--disable-sync','--disable-extensions','--no-first-run','--no-default-browser-check','--disable-dev-shm-usage','--no-proxy-server','--window-size=1920,1080','--remote-debugging-port=0','--user-data-dir='+profile,'about:blank'],{stdio:'ignore'});
 proc.once('exit',()=>{exited=true});proc.once('error',e=>{console.error(e.message);exited=true});
 let port;
 for(let i=0;i<100&&!exited;i++){try{port=(await readFile(join(profile,'DevToolsActivePort'),'utf8')).split('\n')[0];if(/^\d+$/.test(port))break;}catch{}await sleep(100);}
 if(!port||exited)throw Error('Isolated Chrome debugging session unavailable');
 const info=await (await fetch('http://127.0.0.1:'+port+'/json/version')).json();
 console.log('Native browser:',info.Browser,'Node:',process.version);
 const targets=await(await fetch('http://127.0.0.1:'+port+'/json/list')).json(),target=targets.find(t=>t.type==='page');
 if(!target)throw Error('No isolated Chrome page');
 ws=new WebSocket(target.webSocketDebuggerUrl);
 await new Promise((resolve,reject)=>{const t=setTimeout(()=>reject(Error('CDP connection timeout')),10000);ws.addEventListener('open',()=>{clearTimeout(t);resolve();},{once:true});ws.addEventListener('error',()=>{clearTimeout(t);reject(Error('CDP connection error'));},{once:true});});
 ws.addEventListener('message',e=>{const m=JSON.parse(e.data);if(m.id){const q=pending.get(m.id);if(q){pending.delete(m.id);clearTimeout(q.timer);m.error?q.reject(Error(m.error.message)):q.resolve(m.result);}}else if(activeTest&&m.method==='Runtime.exceptionThrown'){runtimeErrors.push(m.params.exceptionDetails.exception?.description||m.params.exceptionDetails.text);}else if(activeTest&&m.method==='Network.requestWillBeSent'){const u=m.params.request.url;if(/^https?:/.test(u)&&!u.startsWith(base.origin+'/'))badRequests.push(u);}});
 await send('Page.enable');await send('Runtime.enable');await send('Network.enable');
 await send('Emulation.setDeviceMetricsOverride',{width:1920,height:1080,deviceScaleFactor:1,mobile:false});
 for(const [path,timeout] of cases){
  const url=new URL('tests/'+path,base).href;runtimeErrors.length=0;badRequests.length=0;activeTest=true;
  console.log('START',path);
  try{
   const nav=await send('Page.navigate',{url});if(nav.errorText)throw Error(nav.errorText);
   let report='';const deadline=Date.now()+timeout;
   while(Date.now()<deadline){try{report=await evaluate(`location.href===${JSON.stringify(url)} ? (document.querySelector('#report')?.textContent || '') : ''`);}catch(e){if(exited)throw e;}if(/^(PASS|FAIL):/.test(report))break;await sleep(300);}
   const passed=/^PASS:/.test(report)&&!runtimeErrors.length&&!badRequests.length;
   if(!passed)fail++;
   console.log((passed?'PASS':'FAIL')+' '+path+'\n'+(report||'No report before timeout'));
   if(runtimeErrors.length)console.log('Runtime exceptions:',JSON.stringify(runtimeErrors));if(badRequests.length)console.log('Unexpected external page requests:',JSON.stringify(badRequests));
  }catch(e){fail++;console.log('FAIL '+path+': '+e.message);}
  activeTest=false;
 }
 console.log('A6 NATIVE HEADLESS CHROME: '+(fail?'FAIL':'PASS')+' | '+cases.length+' harness runs | '+fail+' failed');
 if(fail)process.exitCode=1;
}catch(e){console.error('A6 NATIVE HEADLESS CHROME INCOMPLETE:',e.message);process.exitCode=2;}
finally{
 if(ws)ws.close();
 for(const q of pending.values()){clearTimeout(q.timer);q.reject(Error('CDP closed'));}pending.clear();
 if(proc&&!exited){proc.kill();await Promise.race([once(proc,'exit').catch(()=>{}),sleep(3000)]);}
 if(exited||!proc)await rm(profile,{recursive:true,force:true});else console.log('Isolated Chrome profile retained:',profile);
}
