// Local acceptance runner. Vite instrumentation exists only in this test server.
import { createServer } from 'vite';
import { spawn } from 'node:child_process';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { setTimeout as wait } from 'node:timers/promises';
const {chromium}=createRequire(import.meta.url)(process.env.PLAYWRIGHT_PATH||'playwright');
const port=Number(process.env.QA_PORT||32567);
const origin='http://127.0.0.1:'+port;
const server=spawn(process.execPath,['--import','tsx','server/index.ts'],{
  env:{...process.env,PORT:String(port)},stdio:['ignore','pipe','inherit']
});
let logs='';
server.stdout.on('data',data=>{logs+=data});
const vite=await createServer({
  server:{host:'127.0.0.1',port:port+1,hmr:false},
  define:{'import.meta.env.VITE_SERVER_URL':JSON.stringify(origin.replace('http','ws'))},
  plugins:[{name:'acceptance',enforce:'pre',transform(code,id){
    if(!id.endsWith('/src/main.js'))return;
    return code+`
      window.qa=()=>({room,state,avatars,renderer,connectionState,watching,tileMeshes});
    `;
  }}]
});
const errors=[];
let browser;
async function page(options={}){
  const p=await browser.newPage({viewport:{width:800,height:600},...options});
  p.setDefaultTimeout(15000);
  p.on('pageerror',e=>{errors.push(e.message);console.error(e.message)});
  p.on('console',m=>{if(m.type()==='error'&&/Shader Error|VALIDATE_STATUS/.test(m.text()))errors.push(m.text())});
  await p.route('https://fonts.**/*',r=>r.abort());
  await p.addInitScript(()=>{
    window.channels=[];
    const WS=window.WebSocket;
    window.WebSocket=class extends WS{
      constructor(...args){super(...args);window.channels.push(this)}
    };
  });
  return p;
}
const load=async p=>{
  await p.goto(vite.resolvedUrls.local[0],{waitUntil:'domcontentloaded'});
  await p.waitForFunction(()=>window.qa);
};
const click=(p,id)=>p.locator('#'+id).click();
const phase=(p,name)=>p.waitForFunction(name=>qa().state?.phase===name,name);
const all=(pages,f)=>Promise.all(pages.map(f));
async function graphics(){
  const blocked=await page();
  await blocked.addInitScript(()=>{
    const get=HTMLCanvasElement.prototype.getContext;
    HTMLCanvasElement.prototype.getContext=function(kind,...args){
      return kind.startsWith('webgl')?null:get.call(this,kind,...args);
    };
  });
  await load(blocked);
  assert.ok(await blocked.isDisabled('#friends'));
  await blocked.close();
  const p=await page();
  await load(p);
  assert.ok(await p.evaluate(()=>!!qa().renderer),'WebGL2 unavailable');
  await p.evaluate(()=>{
    window.loss=qa().renderer.getContext().getExtension('WEBGL_lose_context');
    loss.loseContext();
  });
  await p.waitForFunction(()=>document.querySelector('#friends').disabled);
  await p.evaluate(()=>loss.restoreContext());
  await p.waitForFunction(()=>!document.querySelector('#friends').disabled,null,{timeout:4000});
  await click(p,'chooseSolo');await click(p,'back');await click(p,'chooseSolo');await click(p,'solo');
  await phase(p,'countdown');
  await p.goBack();await p.waitForSelector('#friends');
  await click(p,'chooseSolo');await click(p,'solo');await phase(p,'countdown');
  await click(p,'leave');await p.waitForSelector('#friends');
  await p.close();
  console.log('graphics and navigation passed');
}
async function createGroup(n){
  const players=await Promise.all(Array.from({length:n},()=>page({viewport:{width:720,height:540}})));
  await all(players,async(p,i)=>{
    await load(p);
    await p.fill('#name','Player '+i);
    await click(p,'friends');
  });
  const host=players[0];
  await click(host,'host');
  await phase(host,'lobby');
  const code=await host.textContent('#code');
  await all(players.slice(1),async p=>{
    await p.fill('#roomcode',code);await click(p,'join');await phase(p,'lobby');
  });
  await host.waitForFunction(n=>qa().state.players.length===n,n);
  return players;
}
async function reconnect(){
  const [a,b]=await createGroup(2);
  const id=await b.evaluate(()=>qa().room.sessionId);
  for(let i=0;i<2;i++){
    await b.context().setOffline(true);
    await b.evaluate(()=>channels.at(-1).close(4001));
    await b.waitForSelector('#connectionNotice');
    await wait(800);
    await b.context().setOffline(false);
    await b.waitForFunction(()=>qa().connectionState==='connected');
    await a.waitForFunction(id=>qa().state.players.some(p=>p.id===id&&p.connected),id);
    assert.equal(await b.evaluate(()=>qa().room.sessionId),id);
  }
  console.log('reconnected twice');
  await b.context().setOffline(true);
  await b.evaluate(()=>channels.at(-1).close(4001));
  await b.waitForSelector('#connectionNotice');
  await b.waitForSelector('#friends',{timeout:26000});
  await a.waitForFunction(()=>qa().state.players.length===1,null,{timeout:26000});
  assert.match(await b.textContent('#error'),/restored/);
  await b.context().setOffline(false);
  await b.reload();
  await b.waitForSelector('#friends');
  await click(a,'leave');
  await all([a,b],p=>p.close());
  console.log('timeout, expiry and reload passed');
}
async function degraded(){
  const pages=await createGroup(3);
  const [a,b,c]=pages;
  await all([b,c],p=>click(p,'ready'));await click(a,'start');await phase(a,'playing');
  await a.evaluate(()=>{
    const {room,avatars}=qa(), id=room.sessionId;
    const send=room.send.bind(room);
    const metrics=window.inputMetrics={sent:0,dropped:0};
    room.send=(type,input)=>{
      if(type!=='input'||metrics.sent>=20)return send(type,input);
      metrics.sent++;
      if(metrics.sent%5===0){metrics.dropped++;return}
      setTimeout(()=>send(type,input),metrics.sent%2?175:125);
    };
    addEventListener('keydown',()=>{
      const start=performance.now(),initial=avatars.get(id).position.x;
      const frame=()=>{
        if(!metrics.local&&Math.abs(avatars.get(id).position.x-initial)>.001)metrics.local=performance.now()-start;
        if(!metrics.server&&qa().state.players.find(p=>p.id===id).x!==initial)metrics.server=performance.now()-start;
        if(!metrics.local||!metrics.server)requestAnimationFrame(frame);
      };
      requestAnimationFrame(frame);
    },{once:true});
  });
  await a.keyboard.down('a');await wait(300);await a.keyboard.up('a');
  await a.waitForFunction(()=>inputMetrics.server&&inputMetrics.local&&inputMetrics.sent===20);
  console.log('input',await a.evaluate(()=>inputMetrics));
  await b.keyboard.down('s');await b.waitForSelector('#watch');
  const target=await c.evaluate(()=>qa().room.sessionId);
  await b.selectOption('#watch',target);
  await b.waitForFunction(t=>qa().watching===t,target);
  await c.keyboard.down('s');
  await phase(b,'result');
  assert.equal(await b.locator('#standings li').count(),3);
  await all(pages,p=>click(p,'leave'));
  await all(pages,p=>p.close());
  console.log('result and spectator passed');
}

async function mobile(){
  const p=await page({viewport:{width:390,height:844},hasTouch:true,isMobile:true});
  await load(p);
  await p.tap('#chooseSolo');await p.tap('#solo');await phase(p,'playing');
  await p.tap('#jump');
  await p.waitForFunction(()=>qa().state.players[0].jumpSeq>0);
  for(const [width,height] of [[390,844],[844,390]]){
    await p.setViewportSize({width,height});
    await wait(350);
    await p.screenshot({path:'/private/tmp/chaos-quality-r5/mobile-'+width+'.png'});
    const boxes=await p.evaluate(()=>['#leave','#jump','#stick','#phase'].map(id=>{
      const r=document.querySelector(id).getBoundingClientRect();
      return [id,r.left,r.top,r.right,r.bottom];
    }));
    console.log(boxes);
    for(const [,x,y,right,bottom] of boxes)assert.ok(x>=0&&y>=0&&right<=width&&bottom<=height);
    assert.equal(await p.getAttribute('#jump','aria-label'),'Jump');
  }
  await p.tap('#leave');await p.close();
}
async function cycles(){
  const groups=[await createGroup(2),await createGroup(2)];
  const codes=await all(groups,([p])=>p.textContent('#code'));
  assert.notEqual(codes[0],codes[1]);
  await all(groups,async([a,b])=>{
    await click(b,'ready');await click(a,'start');
    for(let i=0;i<3;i++){
      await phase(a,'playing');
      await b.keyboard.down('s');await phase(a,'result');await b.keyboard.up('s');
      assert.equal(await a.evaluate(()=>qa().state.winner===qa().room.sessionId),true);
      if(i<2){
        await click(a,'again');await click(b,'again');
        await phase(a,'countdown');
      }
    }
    await all([a,b],p=>click(p,'leave'));
    await all([a,b],p=>p.close());
  });
  await wait(800);
  assert.ok(logs.split('room_disposed').length>=3);
  console.log('two rooms, three rounds per room, both disposed');
}
async function stress(){
  const pages=await createGroup(6);
  const a=pages[0];
  const cdp=await a.context().newCDPSession(a);
  await cdp.send('Performance.enable');
  const metrics=async()=>Object.fromEntries((await cdp.send('Performance.getMetrics')).metrics.map(m=>[m.name,m.value]));
  await all(pages.slice(1),p=>click(p,'ready'));await click(a,'start');
  await phase(a,'playing');
  const start=await metrics();
  const report=await a.evaluate(async duration=>{
    const frames=[],calls=[];
    const began=performance.now();
    let last=began;
    while(last-began<duration){
      const now=await new Promise(requestAnimationFrame);
      if(now>last)frames.push(now-last);
      last=now;
      calls.push(qa().renderer.info.render.calls);
    }
    const avg=a=>a.reduce((s,n)=>s+n,0)/a.length;
    return {frames:frames.length,avg:avg(frames),max:Math.max(...frames),
      calls:avg(calls),maxCalls:Math.max(...calls),gpuResources:qa().renderer.info.memory,
      avatars:qa().avatars.size,phase:qa().state.phase};
  },Number(process.env.SAMPLE_MS||6500));
  const end=await metrics();
  console.log(JSON.stringify({...report,heapStart:start.JSHeapUsedSize,heapEnd:end.JSHeapUsedSize,
    taskSeconds:end.TaskDuration-start.TaskDuration,wall:end.Timestamp-start.Timestamp,listeners:[start.JSEventListeners,end.JSEventListeners]}));
  assert.equal(report.avatars,6);
  assert.ok(report.frames>0);
  assert.ok(report.calls<450,"six-avatar draw call budget");
  await all(pages,p=>click(p,'leave'));
  await a.waitForFunction(()=>qa().avatars.size===0);
  await all(pages,p=>p.close());
}

async function match(n){
  const players=await createGroup(n);
  const [host,guest]=players;
  await all(players.slice(1),p=>click(p,'ready'));
  await click(host,'start');
  await all(players,p=>phase(p,'playing'));
  await all(players,async p=>{
    await p.keyboard.down('Space');
    await p.keyboard.up('Space');
    await p.keyboard.down('d');
  });
  await wait(200);
  await all(players,p=>p.keyboard.up('d'));
  await host.waitForFunction(()=>qa().state.players.every(p=>p.jumpSeq>0));
  const id=await host.evaluate(()=>qa().room.sessionId);
  await all(players.slice(1),p=>p.keyboard.down('s'));
  if(n>=4){
    await guest.waitForSelector('#watch').catch(()=>{});
  }
  await all(players,p=>phase(p,'result'));
  for(const p of players){
    assert.equal(await p.evaluate(()=>qa().state.winner),id);
    assert.equal(await p.locator('#standings li').count(),n);
  }
  await all(players,p=>p.keyboard.up('s'));
  await all(players,p=>click(p,'again'));
  await all(players,p=>phase(p,'countdown'));
  await click(host,'leave');
  await guest.waitForFunction(n=>qa().state.players.length===n-1&&qa().state.host!==undefined,n);
  await all(players.slice(1),p=>click(p,'leave'));
  await all(players,p=>p.close());
  console.log(n,'clients passed');
}

try{
  await vite.listen();
  for(let i=0;i<100&&!logs.includes('listening');i++)await wait(100);
  assert.ok(logs.includes('listening'));
  browser=await chromium.launch({channel:'chrome',headless:true,args:['--enable-unsafe-swiftshader','--disable-background-timer-throttling']});
  if(!process.env.QA_ONLY)await graphics();
  if(process.env.QA_ONLY==='network')await reconnect();
  if(process.env.QA_ONLY==='matches')for(const size of [2,3,4,5,6])await match(size);
  if(process.env.QA_ONLY==='degraded')await degraded();
  if(process.env.QA_ONLY==='stress')await stress();
  if(process.env.QA_ONLY==='cycles')await cycles();
  if(process.env.QA_ONLY==='mobile')await mobile();
  // scenarios
  assert.deepEqual(errors,[]);
}finally{
  await browser?.close();
  await vite.close();
  server.kill();
}
