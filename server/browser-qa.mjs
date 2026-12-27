// Local acceptance runner. Vite instrumentation exists only in this test server.
import { createServer } from 'vite';
import { spawn } from 'node:child_process';
import { mkdtemp, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { once } from 'node:events';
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
    code=code.replace('receive(snapshot)});','window.delaySnapshot?window.delaySnapshot(snapshot,s=>{if(room===boundRoom)receive(s)}):receive(snapshot)});');
    return code+`
      window.qa=()=>({room,state,avatars,renderer,connectionState,watching,tileMeshes,
        scene,ring,Game,receive,audio});
    `;
  }}]
});
const errors=[];
let browser,chrome,profile;
async function launchBackground(){
  // Use Chrome's default tab visibility. Playwright normally forces all pages focused.
  profile=await mkdtemp(join(tmpdir(),'chaos-qa-'));
  chrome=spawn(process.env.CHROME_PATH||'/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',[
    '--user-data-dir='+profile,'--remote-debugging-port=0','--no-first-run','--no-default-browser-check',
    '--enable-unsafe-swiftshader','--headless=new','about:blank'
  ],{stdio:['ignore','ignore','pipe']});
  let log='';
  chrome.stderr.on('data',data=>{log+=data});
  for(let i=0;i<100&&!log.includes('DevTools listening');i++)await wait(100);
  const endpoint=log.match(/DevTools listening on (ws:\/\/[^\s]+)/)?.[1];
  assert.ok(endpoint,'Chrome debugging endpoint unavailable');
  return chromium.connectOverCDP(endpoint,{noDefaults:true});
}
async function page(options={},useNativeFocus=false){
  const settings={viewport:{width:800,height:600},...options};
  const p=useNativeFocus?
    await browser.contexts()[0].newPage():await browser.newPage(settings);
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
async function outages(){
  const a=await page();
  await load(a);await click(a,'friends');
  await a.route('**/matchmake/create/**',async route=>{await wait(800);await route.continue()});
  await a.evaluate(()=>{const host=document.querySelector('#host');host.click();host.click()});
  assert.equal(await a.isDisabled('#host'),true);
  await phase(a,'lobby');
  assert.equal(logs.split('room_created').length-1,1);
  for(const seconds of [5,20,30]){
    const b=await page();await load(b);await click(b,'friends');
    await b.fill('#roomcode',await a.textContent('#code'));await click(b,'join');
    await phase(b,'lobby');
    const id=await a.evaluate(()=>qa().room.sessionId);
    await a.context().setOffline(true);
    await a.evaluate(()=>qa().room.connection.close(4001));
    await a.waitForSelector('#connectionNotice');
    await wait(seconds*1000);
    await a.context().setOffline(false);
    if(seconds===5){
      await a.waitForFunction(()=>qa().connectionState==='connected');
      assert.equal(await a.evaluate(()=>qa().room.sessionId),id);
      await click(b,'leave');
      await a.waitForFunction(()=>qa().state.players.length===1);
    }else{
      await a.waitForSelector('#friends');
      await b.waitForFunction(()=>qa().state.players.length===1&&qa().state.host===qa().room.sessionId);
      assert.equal(await a.evaluate(()=>qa().room),null);
      await click(b,'leave');
      if(seconds===20){await click(a,'friends');await click(a,'host');await phase(a,'lobby')}
    }
    await b.close();console.log(seconds,'seconds passed');
  }
  await a.close();
}

async function linkMatrix(){
  const pages=await createGroup(2);
  const [a,b]=pages;
  await a.setViewportSize({width:1024,height:768});
  await click(b,'ready');await click(a,'start');await phase(a,'playing');
  for(const rtt of [30,150,250])for(const loss of [1,3]){
    await a.evaluate(({rtt,loss})=>{
      const room=qa().room;
      window.rawSend??=room.send.bind(room);
      const m=window.link={sent:0,received:0,up:0,down:0};
      function transmit(i,dir,send){
        if([21,54,93].slice(0,loss).includes(i)){m[dir]++;return}
        setTimeout(send,rtt/2+(i%3-1)*8);
      }
      room.send=(type,input)=>{
        if(type!=='input')return rawSend(type,input);
        transmit(++m.sent,'up',()=>rawSend(type,input));
      };
      window.delaySnapshot=(s,deliver)=>transmit(++m.received,'down',()=>deliver(s));
      addEventListener('keydown',()=>{
        const t=performance.now(),id=room.sessionId;
        const start=qa().avatars.get(id).position.x;
        function measure(){
          const p=qa().state.players.find(p=>p.id===id);
          const avatar=qa().avatars.get(id);
          if(!m.motion&&Math.abs(avatar.position.x-start)>.01)m.motion=performance.now()-t;
          if(!m.jump&&avatar.position.y>.01)m.jump=performance.now()-t;
          if(!m.authority&&p.jumpSeq>window.previousJump)m.authority=performance.now()-t;
          if(!m.authority||!m.motion||!m.jump)requestAnimationFrame(measure);
        }
        requestAnimationFrame(measure);
      },{once:true});
      window.previousJump=qa().state.players[0].jumpSeq;
    },{rtt,loss});
    const key=loss===1?'a':'d';await a.keyboard.down('Space');await a.keyboard.down(key);await wait(150);
    await a.keyboard.up('Space');await a.keyboard.up(key);
    await a.waitForFunction(()=>link.received>=100&&link.sent>=100&&link.authority&&link.motion&&link.jump);
    const metrics=await a.evaluate(()=>window.link);
    console.log(rtt,loss,metrics);
    assert.equal(metrics.up,loss);assert.equal(metrics.down,loss);
    assert.ok(await a.isVisible('#ping'));
    if(rtt===250){
      await a.waitForFunction(()=>Number.parseInt(document.querySelector('#ping').textContent)>240);
      for(const [width,height] of [[390,844],[844,390],[720,540]]){
        await a.setViewportSize({width,height});
        assert.ok(await a.isVisible('#ping.degraded'));
      }
      await a.setViewportSize({width:1024,height:768});
    }
    assert.ok(metrics.motion<100&&metrics.jump<100);
    assert.equal(await a.evaluate(()=>qa().state.players[0].jumpSeq),await b.evaluate(()=>qa().state.players[0].jumpSeq));
  }
  await b.keyboard.down('s');await all(pages,p=>phase(p,'result'));
  for(const p of pages){
    assert.equal(await p.locator('#standings .my-row').count(),1);
    assert.match(await p.innerText('#standings .my-row'),/YOU/);
    const mine=await p.evaluate(()=>qa().state.players.find(p=>p.id===qa().room.sessionId).name);
    assert.ok((await p.innerText('#standings .my-row')).includes(mine+' · YOU'));
    assert.equal(await p.evaluate(()=>qa().state.players[1].alive),false);
    assert.equal(await p.evaluate(()=>qa().state.winner),await a.evaluate(()=>qa().room.sessionId));
  }
  await all(pages,p=>click(p,'leave'));await all(pages,p=>p.close());
}

async function onboarding(){
  const p=await page({reducedMotion:'reduce'});
  await load(p);
  await p.fill('#name','Amir');await p.keyboard.press('Space');await p.keyboard.type('QA');
  assert.equal(await p.inputValue('#name'),'Amir QA');
  for(const id of ['quality','lessMotion','chooseSolo']){
    await p.keyboard.press('Tab');
    assert.equal(await p.evaluate(()=>document.activeElement.id),id);
  }
  await p.keyboard.press('Space');
  await p.waitForSelector('#soloMenu');
  await p.waitForSelector('#tips');
  await click(p,'nextTip');await click(p,'skipTips');
  await click(p,'back');await click(p,'chooseSolo');await click(p,'solo');
  await phase(p,'countdown');await p.keyboard.press('Space');
  await phase(p,'playing');
  assert.equal(await p.evaluate(()=>qa().state.players[0].jumpSeq),0);
  await p.focus('#mute');await p.keyboard.press('Space');await wait(150);
  assert.equal(await p.getAttribute('#mute','aria-pressed'),'true');
  assert.equal(await p.evaluate(()=>qa().state.players[0].jumpSeq),0);
  const startZ=await p.evaluate(()=>qa().state.players[0].z);
  await p.click('#mute');
  await p.keyboard.down('w');await wait(250);await p.keyboard.up('w');
  await p.waitForFunction(z=>qa().state.players[0].z<z-1,startZ);
  await p.keyboard.press('e');
  await p.waitForFunction(()=>qa().state.players[0].shove.attempts>=1);
  await p.keyboard.press('Space');await p.waitForFunction(()=>qa().state.players[0].jumpSeq===1);
  assert.ok(await p.evaluate(()=>matchMedia('(prefers-reduced-motion: reduce)').matches));
  await click(p,'leave');await p.waitForSelector('#friends');
  const depth=await p.evaluate(()=>history.length);
  for(let i=0;i<4;i++){
    await click(p,'quick');await phase(p,'countdown');
    await click(p,'leave');await p.waitForSelector('#friends');
    assert.equal(await p.evaluate(()=>history.length),depth);
  }
  await p.close();console.log('onboarding, keyboard and reduced motion passed');
}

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
  const players=await Promise.all(Array.from({length:n},(_,i)=>page({viewport:{width:720,height:540}},
    process.env.QA_ONLY==='background'&&i===1)));
  if(process.env.QA_ONLY==='background')await players[1].bringToFront();
  await all(players,async(p,i)=>{
    await load(p);
    await p.fill('#name',n===2?'AMIR':'Player '+i);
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
  const cdp=await p.context().newCDPSession(p);
  const stick=await p.locator('#stick').boundingBox();
  const jump=await p.locator('#jump').boundingBox();
  const drag={id:1,x:stick.x+stick.width*.8,y:stick.y+stick.height*.5};
  const tap={id:2,x:jump.x+20,y:jump.y+20};
  await cdp.send('Input.dispatchTouchEvent',{type:'touchStart',touchPoints:[drag]});
  await cdp.send('Input.dispatchTouchEvent',{type:'touchStart',touchPoints:[drag,tap]});
  assert.equal(await p.evaluate(()=>document.querySelector('#jump').classList.contains('pressed')),true);
  await p.waitForFunction(()=>qa().state.players[0].input.x>.5&&qa().state.players[0].jumpSeq>0);
  await cdp.send('Input.dispatchTouchEvent',{type:'touchCancel',touchPoints:[]});
  await p.waitForFunction(()=>qa().state.players[0].input.x===0);
  assert.equal(await p.evaluate(()=>document.querySelector('#stick').style.getPropertyValue('--dx')),'');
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
    for(const [,x,y,right,bottom] of boxes.slice(0,3))assert.ok(right-x>=44&&bottom-y>=44);
    assert.ok(boxes[0][4]<=boxes[1][2]||boxes[0][3]<=boxes[1][1]);
    for(const [,x,y,right,bottom] of boxes)assert.ok(x>=0&&y>=0&&right<=width&&bottom<=height);
    assert.equal(await p.getAttribute('#jump','aria-label'),'Jump');
  }
  await p.tap('#leave');await p.close();
}
async function geometry(){
  const p=await page();
  await load(p);
  await click(p,'chooseSolo');await click(p,'solo');await phase(p,'playing');
  await p.waitForFunction(()=>qa().state.zone<10.95);
  const result=await p.evaluate(()=>{
    const {Game,state,scene,ring,tileMeshes,receive,audio}=qa();
    const game=new Game();
    const deck=scene.children.find(m=>m.geometry?.parameters?.width===2.9);
    const tile=tileMeshes.get('0,0');
    const bounds=mesh=>{
      mesh.geometry.computeBoundingBox();
      const {min,max}=mesh.geometry.boundingBox;
      return [max.x,-min.x,max.z,-min.z,max.y+mesh.position.y];
    };
    const clip=mesh=>{
      const shader={uniforms:{},vertexShader:'',fragmentShader:'#include <color_fragment>'};
      mesh.material.onBeforeCompile(shader);
      if(!shader.fragmentShader.includes('discard'))throw Error('ground not clipped');
      return shader.uniforms.safeRadius.value;
    };
    const checks=[];
    game.zone=state.zone;
    game.bridge=state.bridge;
    game.tiles=game.tiles.filter(t=>t.id==='0,0');
    game.finalIslandCollapseStarted=true;
    function edges(mesh,x,z){
      const [right,left,front,back,y]=bounds(mesh);
      for(const [dx,dz] of [[right,0],[-left,0],[0,front],[0,-back]]){
        checks.push(game.hasSupport(x+dx*.99999,z+dz*.99999),
          !game.hasSupport(x+dx*1.00001,z+dz*1.00001));
      }
      checks.push(Math.abs(y)<1e-6);
    }
    edges(tile,0,0);
    game.finalIslandCollapseStarted=false;
    game.tiles=[];
    edges(deck,deck.position.x,deck.position.z);
    game.resetTiles();
    const radius=ring.geometry.parameters.radius*ring.scale.x;
    checks.push(Math.abs(radius-state.zone)<1e-6,clip(tile)===state.zone,clip(deck)===state.zone,
      game.hasSupport(radius-.00001,0),!game.hasSupport(radius+.00001,0));
    const sounds=[],play=audio.play;
    audio.play=key=>sounds.push(key);
    const draws=[];
    for(const resultReason of ['simultaneous_draw','arena_exhaustion_draw','timeout_draw']){
      receive(state);
      receive({...state,phase:'result',resultReason,winner:'',standings:state.players});
      draws.push([document.querySelector('#resultTitle').textContent,
        document.querySelector('#result').classList.contains('won'),document.querySelector('#resultText').textContent]);
    }
    audio.play=play;
    return {checks,draws,sounds,deck:bounds(deck),tile:bounds(tile),radius};
  });
  console.log(result);
  assert.ok(result.checks.every(Boolean));
  assert.equal(new Set(result.draws.map(row=>row[2])).size,3);
  for(const [title,won] of result.draws){assert.equal(title,'DRAW');assert.equal(won,false)}
  assert.ok(!result.sounds.some(sound=>['victory','defeat','eliminated'].includes(sound)));
  await click(p,'leave');await p.close();
}
async function burst(){
  const [a,b]=await createGroup(2);
  await click(b,'ready');await click(a,'start');await phase(b,'playing');
  await b.evaluate(()=>{
    const {room}=qa();
    const send=room.send.bind(room);
    room.send=(type,data)=>{if(type!=='input')send(type,data)};
    for(let i=0;i<3;i++)send('input',{seq:1000+i,x:i===2?1:0,z:0,jump:i===1});
  });
  await wait(800);
  const {jumpSeq,ack,input}=await a.evaluate(()=>qa().state.players[1]);
  console.log({jumpSeq,ack,input});
  assert.equal(jumpSeq,1);
  assert.equal(ack,1002);
  assert.equal(input.x,0);
  await all([a,b],p=>click(p,'leave'));await all([a,b],p=>p.close());
}
async function background(){
  const [a,b]=await createGroup(2);
  await click(b,'ready');await click(a,'start');await phase(b,'playing');
  const cover=await b.context().newPage();
  await b.bringToFront();
  const session=await b.evaluate(()=>qa().room.sessionId);
  await b.evaluate(()=>{
    window.visibility=[];
    document.addEventListener('visibilitychange',()=>window.visibility.push(document.visibilityState));
  });
  await b.keyboard.down('d');
  await a.waitForFunction(()=>qa().state.players[1].input.x>0);
  await cover.bringToFront();
  await wait(850);
  const input=await a.evaluate(()=>qa().state.players[1].input.x);
  await b.bringToFront();await wait(400);
  const seen=await b.evaluate(()=>window.visibility);
  console.log('background',seen,input);
  assert.ok(seen?.includes('hidden')&&seen.at(-1)==='visible');
  assert.equal(await b.evaluate(()=>qa().room.sessionId),session);
  assert.equal(input,0);
  assert.equal(await a.evaluate(()=>qa().state.players[1].input.x),0);
  await cover.close();await b.keyboard.up('d');await all([a,b],p=>click(p,'leave'));
  await all([a,b],p=>p.close());
}
async function collapseReconnect(){
  const pages=await createGroup(3);
  const [a,b,c]=pages;
  await all([b,c],p=>click(p,'ready'));await click(a,'start');await phase(a,'playing');
  await all(pages,(p,index)=>p.evaluate(index=>{
    let seq=0;
    window.delaySnapshot=(snapshot,deliver)=>{
      if(++seq%10===0)return;
      setTimeout(()=>deliver(snapshot),[15,75,125][index]+(seq%3)*9);
    };
  },index));
  await a.waitForFunction(()=>qa().state.tiles.some(t=>t.status==='warning'),null,{timeout:30000});
  const tile=await a.evaluate(()=>qa().state.tiles.find(t=>t.status==='warning'));
  await all(pages,async p=>{
    await p.waitForFunction(id=>qa().tileMeshes.get(id).userData.crack.visible,tile.id);
    await p.evaluate(id=>{
      const mesh=qa().tileMeshes.get(id);
      const log=window.collapseObservation={};
      function check(){
        const now=performance.timeOrigin+performance.now();
        if(mesh.position.y<-.7&&!log.sink)log.sink=now;
        if(!mesh.visible&&mesh.userData.splashed){log.gone=now;return}
        requestAnimationFrame(check);
      }
      requestAnimationFrame(check);
    },tile.id);
  });
  const session=await b.evaluate(()=>qa().room.sessionId);
  await b.context().setOffline(true);
  await b.evaluate(()=>qa().room.connection.close(4001));
  await b.waitForSelector('#connectionNotice');
  await a.waitForFunction(t=>qa().state.elapsed>t,tile.deadline+.6);
  await b.waitForFunction(()=>window.collapseObservation.gone);
  await b.context().setOffline(false);
  await b.waitForFunction(id=>qa().connectionState==='connected'&&
    qa().state.tiles.find(t=>t.id===id).status==='gone',tile.id);
  assert.equal(await b.evaluate(()=>qa().room.sessionId),session);
  const times=await all(pages,p=>p.evaluate(id=>({
    ...window.collapseObservation,visible:qa().tileMeshes.get(id).visible
  }),tile.id));
  const spread=key=>Math.max(...times.map(t=>t[key]))-Math.min(...times.map(t=>t[key]));
  console.log('collapse',tile.id,{sinkSkew:spread('sink'),goneSkew:spread('gone'),
    durations:times.map(t=>t.gone-t.sink)});
  assert.ok(spread('sink')<=100&&spread('gone')<=100,'100 ms collapse tolerance');
  for(const time of times){
    assert.ok(time.gone>time.sink);
    assert.equal(time.visible,false);
  }
  await all(pages,p=>click(p,'leave'));
  await all(pages,p=>p.close());
}
async function boundaries(){
  const pages=await createGroup(4);
  const [a,b,c,d]=pages;
  await all([b,c,d],p=>click(p,'ready'));await click(a,'start');
  await phase(a,'playing');
  const firstGuest=await a.evaluate(()=>qa().state.players[1].id);
  await a.keyboard.down('a');await a.keyboard.down('s');
  await a.waitForFunction(()=>qa().state.players.some(p=>p.bumpSeq>0),null,{timeout:3500});
  await a.keyboard.up('a');await a.keyboard.up('s');
  await d.waitForFunction(id=>qa().state.players.find(p=>p.id===id).bumpSeq>0,firstGuest);
  await b.keyboard.down('s');await b.waitForSelector('#watch');
  const target=await c.evaluate(()=>qa().room.sessionId);
  await b.selectOption('#watch',target);
  await click(c,'leave');
  await b.waitForFunction(id=>qa().watching&&qa().watching!==id,target);
  await a.waitForFunction(()=>qa().state.tiles.some(t=>t.status==='warning'),null,{timeout:30000});
  const tile=await a.evaluate(()=>qa().state.tiles.find(t=>t.status==='warning').id);
  await a.screenshot({path:'/private/tmp/chaos-quality-r5/warning.png'});
  await a.waitForFunction(id=>qa().tileMeshes.get(id).userData.splashed,tile);
  assert.ok(await a.evaluate(id=>!qa().tileMeshes.get(id).visible,tile));
  await a.screenshot({path:'/private/tmp/chaos-quality-r5/gone.png'});
  await d.reload();await d.waitForSelector('#friends');
  await a.waitForFunction(()=>qa().state.players.some(p=>!p.connected));
  await a.waitForFunction(()=>qa().state.phase==='result',null,{timeout:30000});
  assert.equal(await a.locator('#standings li').count(),4);
  await all(pages,p=>p.close());
  console.log('contact replicated, spectator switched, tile disappeared, refresh and standings passed');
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
  browser=process.env.QA_ONLY==='background'?await launchBackground():
    await chromium.launch({channel:'chrome',headless:true,args:['--enable-unsafe-swiftshader','--disable-background-timer-throttling']});
  if(process.env.QA_ONLY==='outages')await outages();
  if(process.env.QA_ONLY==='linkMatrix')await linkMatrix();
  if(process.env.QA_ONLY==='onboarding')await onboarding();
  if(!process.env.QA_ONLY)await graphics();
  if(process.env.QA_ONLY==='network')await reconnect();
  if(process.env.QA_ONLY==='matches')for(const size of [2,3,4,5,6])await match(size);
  if(process.env.QA_ONLY==='degraded')await degraded();
  if(process.env.QA_ONLY==='stress')await stress();
  if(process.env.QA_ONLY==='cycles')await cycles();
  if(process.env.QA_ONLY==='mobile')await mobile();
  if(process.env.QA_ONLY==='boundaries')await boundaries();
  if(process.env.QA_ONLY==='collapse')await collapseReconnect();
  if(process.env.QA_ONLY==='geometry')await geometry();
  if(process.env.QA_ONLY==='background')await background();
  if(process.env.QA_ONLY==='burst')await burst();
  assert.deepEqual(errors,[]);
}finally{
  await browser?.close();
  if(chrome&&chrome.exitCode===null&&chrome.signalCode===null){
    const closed=once(chrome,'exit');
    chrome.kill();
    await closed;
  }
  if(profile)await rm(profile,{recursive:true,force:true,maxRetries:3});
  await vite.close();
  server.kill();
}
