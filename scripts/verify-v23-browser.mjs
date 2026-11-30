import { createServer } from 'node:http';
import { readFile, mkdir, writeFile } from 'node:fs/promises';
import { spawn } from 'node:child_process';
import { resolve, extname, isAbsolute, relative } from 'node:path';
import { setTimeout as delay } from 'node:timers/promises';
import assert from 'node:assert/strict';

const out = resolve('art_pipeline/staging/v23_browser');
await mkdir(out, {recursive:true});
const profile = resolve(out, 'chrome-' + process.pid);
const dist = resolve('dist');
const prefix = '/stillwater-lagoon/';
const types = {'.js':'text/javascript','.css':'text/css','.html':'text/html','.json':'application/json','.png':'image/png','.jpg':'image/jpeg','.svg':'image/svg+xml','.glb':'model/gltf-binary','.ico':'image/x-icon'};
const server = createServer(async (req,res) => {
  try {
    const path = decodeURIComponent(new URL(req.url, 'http://localhost').pathname);
    if (!path.startsWith(prefix)) { res.writeHead(404).end(); return; }
    const file = resolve(dist, path.slice(prefix.length) || 'index.html');
    const local = relative(dist,file);
    if (local.startsWith('..') || isAbsolute(local)) { res.writeHead(403).end(); return; }
    const bytes = await readFile(file);
    res.writeHead(200, {'Content-Type':types[extname(file)] || 'application/octet-stream'});
    res.end(bytes);
  } catch { res.writeHead(404).end(); }
});
await new Promise(done => server.listen(0, '127.0.0.1',done));
const port = server.address().port;
const url = 'http://127.0.0.1:' + port + prefix;

const chrome = spawn(process.env.CHROME_PATH || 'C:/Program Files/Google/Chrome/Application/chrome.exe',[
  '--headless=new','--enable-webgl','--ignore-gpu-blocklist','--use-angle=d3d11',
  '--window-size=1000,690','--disable-background-networking','--disable-extensions',
  '--disable-sync','--no-first-run','--no-default-browser-check','--remote-debugging-port=0','--user-data-dir='+profile,'about:blank'
],{windowsHide:true, stdio:'ignore'});
let ws;
const pending = new Map(), issues = [], requests = [], seen = new Map();
let sequence = 0;
const saveKey='stillwater_fishing_adventure_save_v1';
async function until(action, label, max=45000) {
  const end=Date.now()+max;
  while (Date.now()<end) {
    try { const val=await action(); if (val) return val; } catch (e) { if (e.name === 'AssertionError') throw e; }
    await delay(220);
  }
  throw new Error('Timed out: '+label+' | '+JSON.stringify(issues.slice(-6)));
}
try {
  const portFile=await until(()=>readFile(resolve(profile,'DevToolsActivePort'),'utf8'),'Chrome CDP');
  const [debugPort]=portFile.split(/\r?\n/);
  const tabs=await (await fetch('http://127.0.0.1:'+debugPort+'/json/list')).json();
  ws = new WebSocket(tabs.find(t=>t.type==='page').webSocketDebuggerUrl);
  await new Promise((ok,fail)=>{ ws.addEventListener('open',ok,{once:true}); ws.addEventListener('error',fail,{once:true}); });
  ws.addEventListener('message',(event)=>{
    const m=JSON.parse(event.data);
    if (m.id) { const h=pending.get(m.id); if(!h)return; pending.delete(m.id); if (m.error) h.reject(new Error(m.error.message));else h.resolve(m.result); }
    else if(m.method==='Network.requestWillBeSent'){const u=m.params.request.url;if(u.startsWith(url)) {seen.set(m.params.requestId,u);requests.push(u);}}
    else if(m.method==='Network.responseReceived'&&m.params.response.url.startsWith(url)&&m.params.response.status>=400){issues.push('HTTP '+m.params.response.status+' '+m.params.response.url);}
    else if(m.method==='Network.loadingFailed'&&seen.has(m.params.requestId)&&!m.params.canceled){issues.push(m.params.errorText+' '+seen.get(m.params.requestId));}
    else if(m.method==='Runtime.exceptionThrown') {const x=m.params.exceptionDetails;issues.push(x.exception?.description||x.text);}
    else if(m.method==='Runtime.consoleAPICalled'&&['warning','error','assert'].includes(m.params.type)) issues.push(m.params.args.map(a=>a.value||a.description||'').join(' '));
    else if(m.method==='Log.entryAdded'&&m.params.entry.source==='rendering'&&m.params.entry.level==='error') issues.push(m.params.entry.text);
  });
  const call=(method,params={})=>new Promise((resolve,reject)=>{
    const id=++sequence;
    pending.set(id,{resolve,reject});
    ws.send(JSON.stringify({id,method,params}));
  });
  const evaluate=async (expression)=>{
    const value=await call('Runtime.evaluate',{expression,returnByValue:true,awaitPromise:true});
    if(value.exceptionDetails) throw new Error(value.exceptionDetails.exception?.description||value.exceptionDetails.text);
    return value.result.value;
  };
  const wait=(expression,label,max)=>until(()=>evaluate(expression),label,max);
  const click=(selector)=>evaluate("document.querySelector("+JSON.stringify(selector)+")?.click()");
  const key=(code)=>evaluate("window.dispatchEvent(new KeyboardEvent('keydown',{code:"+JSON.stringify(code)+",bubbles:true})); window.dispatchEvent(new KeyboardEvent('keyup',{code:"+JSON.stringify(code)+",bubbles:true}));");
  const shown=(id)=>"document.getElementById("+JSON.stringify(id)+")?.classList.contains('hidden') === false";
  const settle = async (frames = 90) => evaluate(`new Promise(resolve => {let n=${frames}; function frame(){ if (--n > 0) requestAnimationFrame(frame); else resolve(true); } requestAnimationFrame(frame); })`);
  const shot=async name=>{
    await settle();
    const image=await call('Page.captureScreenshot',{format:'jpeg',quality:82});
    await writeFile(resolve(out,name+'.jpg'),Buffer.from(image.data,'base64'));
  };

  await Promise.all(['Runtime.enable','Page.enable','Network.enable','Log.enable'].map(m=>call(m)));
  const { createGameState } = await import('../src/core/gameState.js');
  const { createEventBus } = await import('../src/core/eventBus.js');
  globalThis.window={localStorage:{getItem:()=>null}};
  const seed = createGameState(createEventBus()).data;
  seed.version=5;
  seed.day=11;
  seed.settings.quality='low';
  seed.playerMode='walking';
  seed.clock.autoAdvance=false;
  seed.clock.minuteOfDay=510;
  seed.economy.decorationBadges=9;
  seed.tutorial.dismissed=true;
  seed.clock.lastPostcardDay=11;
  seed.lastPostcardDay=11;
  seed.stacks.crop_wheat=14;
  seed.stacks.crop_radish=8;
  seed.inventory=Array.from({length:8},(_,i)=>({kind:'fish',uid:'browser_'+i,speciesId:'red_sea_bream',grade:'普通',lengthCm:24,price:25}));
  for(const ship of seed.economy.fleet.ships) ship.unlocked=true;
  if(process.argv.includes('--built')) {
    seed.plazaDecor=Object.fromEntries(['market_arch','market_fountain','market_clock','market_bunting','bay_tree','bay_gazebo','harbor_arch','harbor_bunting'].map(id=>[id,true]));
  } else delete seed.plazaDecor;
  delete seed.cooking;
  await call('Page.addScriptToEvaluateOnNewDocument',{source:"if (!localStorage.getItem("+JSON.stringify(saveKey)+")) localStorage.setItem("+JSON.stringify(saveKey)+","+JSON.stringify(JSON.stringify(seed))+");"});
  await call('Page.navigate',{url});
  await wait("document.querySelector('#loading-curtain').classList.contains('is-hidden') || getComputedStyle(document.querySelector('#loading-curtain')).opacity === '0' || getComputedStyle(document.querySelector('#loading-curtain')).display === 'none'","game boot");
  if (process.argv.includes('--built')) await until(()=>requests.filter(u=>u.includes('/decor_')).length===6,'all six decor models');
  assert.equal(await evaluate("JSON.parse(localStorage.getItem('"+saveKey+"')).version"),6);
  assert.equal(await evaluate("JSON.parse(localStorage.getItem('"+saveKey+"')).inventory.length"),8);
  assert(!requests.some(u=>u.includes('app-cooking-')||u.includes('app-photo-')||u.includes('app-island-map-')),'panels must be lazy');
  await shot(process.argv.includes('--built')?'01-all-built-spawn':'01-spawn');
  await click('#btn-photo-mode');
  await wait(shown('photo-mode-bar'),'photo panel');
  await click('#btn-photo-exit');
  await wait('!('+shown('photo-mode-bar')+')','photo panel closed');
  await click('#btn-open-island-map');
  await wait("document.querySelector('[data-travel-spot=\"market_plaza\"]')",'map buttons');
  await click('[data-travel-spot="market_plaza"]');
  await delay(1300);
  await shot(process.argv.includes('--built')?'02-all-built-plaza':'02-plaza');
  const movement = async (code, expected) => {
    const make = (type) => "window.dispatchEvent(new KeyboardEvent("+JSON.stringify(type)+",{code:"+JSON.stringify(code)+",bubbles:true}));";
    const query = shown('interact-prompt')+" && document.querySelector('#interact-prompt').textContent.includes("+JSON.stringify(expected)+")";
    if(await evaluate(query)) return;
    await evaluate(make('keydown'));
    try { await wait(query,expected,22000); }
    finally { await evaluate(make('keyup')); }
  };
  const go=async spot=>{
    await click('#btn-open-island-map');
    await wait(shown('island-map-modal'),'map reopened');
    await click('[data-travel-spot="'+spot+'"]');
    await wait('!('+shown('island-map-modal')+')','travel finished');
  };
  if (!process.argv.includes('--built')) {
    if (!process.argv.includes('--no-decor')) {
      await movement('KeyW','广场海豚喷泉');
      await key('KeyE');
      await wait("document.querySelector('.plaza-decor-dialog[open]')",'decor dialog');
      await click('.plaza-decor-dialog button');
      await wait("JSON.parse(localStorage.getItem('"+saveKey+"')).plazaDecor.market_fountain === true",'persist fountain');
      assert.equal(await evaluate("JSON.parse(localStorage.getItem('"+saveKey+"')).economy.decorationBadges"),8);
      await shot('04-fountain-placed');
    }
    await go('south_bay');
    await movement('KeyW','推开门进入');
    await key('KeyE');
    await movement('KeyW','打开家中食谱');
    await key('KeyE');
    await wait("document.querySelectorAll('.kitchen-dialog[open] .kitchen-meal').length===12",'home recipe book');
    await evaluate("Array.from(document.querySelectorAll('.kitchen-meal')).find(el=>el.querySelector('h3').textContent==='海风麦香鱼排三明治').querySelector('button').click()");
    await wait("JSON.parse(localStorage.getItem('"+saveKey+"')).cooking.dishes.dish_wheat_fish_sandwich === 1",'cook sandwich');
    await evaluate("Array.from(document.querySelectorAll('.kitchen-meal')).find(el=>el.querySelector('h3').textContent==='海风麦香鱼排三明治').querySelectorAll('button')[1].click()");
    await wait("JSON.parse(localStorage.getItem('"+saveKey+"')).cooking.activeBuff?.kind === 'walk'",'eat sandwich');
    await evaluate("Array.from(document.querySelectorAll('.kitchen-meal')).find(el=>el.querySelector('h3').textContent==='海风麦香鱼排三明治').querySelector('button').click()");
    await shot('05-home-kitchen');
    await key('Escape');
    await go('market_plaza');
    await evaluate("window.dispatchEvent(new KeyboardEvent('keydown',{code:'KeyD',bubbles:true}))");
    await delay(2550);
    await evaluate("window.dispatchEvent(new KeyboardEvent('keyup',{code:'KeyD',bubbles:true}))");
    await movement('KeyW','小满');
    await key('KeyE');
    await wait(shown('dialogue-box'),'chef dialogue');
    await click('#dialogue-box');
    await wait("document.querySelectorAll('#dlg-choices button').length === 3",'chef choices');
    await click('#dlg-choices button');
    await wait("document.querySelector('#kitchen-title').textContent.includes('小满')",'resident recipe book');
    await evaluate("Array.from(document.querySelectorAll('.kitchen-resident button')).find(el=>el.textContent==='领取送餐委托').click()");
    await evaluate("Array.from(document.querySelectorAll('.kitchen-resident button')).find(el=>el.textContent==='送出海风麦香鱼排三明治').click()");
    await wait("document.querySelector('.kitchen-resident').textContent.includes('今天已收下心意')",'gift received');
    await shot('06-resident-gift');
    await key('Escape');
  }

  await click('#btn-open-economy');
  await wait("document.body.innerText.includes('静水商贸总署')",'economy');
  await key('Escape');
  await click('#btn-open-island-map');
  await wait(shown('island-map-modal'),'harbor map');
  await click('[data-travel-spot="east_harbor"]');
  await delay(1800);
  await shot(process.argv.includes('--built')?'03-all-built-harbor':'03-harbor');
  const broken=await evaluate("Array.from(document.images).filter(i=>i.complete && i.naturalWidth===0 && i.getAttribute('src')).map(i=>i.src)");
  assert.deepEqual(broken,[]);
  assert.deepEqual(issues,[]);
  console.log(JSON.stringify({url,requests:requests.length,issues,broken,loadedGLBs:requests.filter(v=>v.endsWith('.glb')).length}));
} finally {
  await writeFile(resolve(out,process.argv.includes('--built') ? 'browser-all-built.json' : 'browser-interactions.json'),JSON.stringify({issues,requests},null,2));
  ws?.close();
  chrome.kill();
  server.close();
}
