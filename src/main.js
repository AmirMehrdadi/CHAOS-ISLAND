const formatClock=seconds=>String(Math.floor(seconds/60)).padStart(2,'0')+':'+String(seconds%60).padStart(2,'0');
import { ROUND, arenaAspect, cameraFit } from './round.js';
import { Quality } from './quality.js';
import { clipGround } from './presentation.js';
import { Motion } from './motion.js';
import { ArenaClock, collapse, sectionPose, standings } from './presentation.js';
let motion=new Motion();
let watching='';
let clockSync=new ArenaClock();
let snapshotAt=0,renderTime=0;
function receive(snapshot){
  if(snapshot.phase==='playing'&&state?.phase==='playing'&&snapshot.elapsed<state.elapsed)return;
  if(snapshot.phase==='playing'&&state?.phase!=='playing'){renderTime=0;clockSync.reset()}
  if(snapshot.phase!=='result'||state?.phase!=='result')snapshotAt=performance.now();
  if(state?.phase!==snapshot.phase)resetInput();
  state=snapshot;
  motion.receive(snapshot,room.sessionId,snapshotAt);
  renderState();
}
import { hazardView } from './hazards.js';
import { finalGuidance } from './guidance.js';
import { Game, SHOVE } from '../server/game.ts';
import * as THREE from 'three';
import { Client } from '@colyseus/sdk';
import './style.css';
import { createSolo } from './solo.js';
import { playerFeedback } from './feedback.js';
import { createAudio } from './audio.js';
import { createWorld, createCollapseEffects } from './world.js';

const touchInput=matchMedia('(pointer:coarse)');
const root=document.querySelector('#game');
let lastSweep=false;
let lobbyDirty=true;
root.innerHTML=`<div id="count" class="hidden"></div><div class="hud"><div id="danger" role="alert"></div><div class="top"><div><div class="brand">CHAOS<span> ISLAND</span></div><div class="eyebrow">LAST ONE STANDING</div></div><div class="stats"><span class="pill" id="duel"></span><output class="pill" hidden id="ping"></output><button class="pill sound" id="mute" aria-pressed="false">SOUND ON</button><div class="pill">SURVIVORS <b id="survivors">0</b></div><div class="pill">TIME <b id="clock">${formatClock(ROUND.centerGone)}</b></div></div></div><div class="bottom"><div class="status-row"><div class="status" id="phase" role="status" aria-atomic="true">FIND YOUR FRIENDS</div><b id="seconds" aria-hidden="true"></b><div class="hint">WASD / ARROWS to move · SPACE jump · E shove<br>Jump just after an edge to recover. At ${formatClock(ROUND.centerGone-ROUND.sudden)}, reach the center.</div></div><div class="action-row"><span id="spectate"></span><select aria-label="Watch survivor" id="watch" style="pointer-events:auto" class="pill hidden"></select><div class="pill" id="roomlabel">PRIVATE ROOM</div><button class="pill sound hidden" id="leave" type="button">LEAVE MATCH</button></div></div></div>
<div class="panel" id="lobby">
<div class="eyebrow">LAST ONE STANDING</div><h1>CHAOS<br><em>ISLAND</em></h1>
<p>Move inside the ring. Jump the red bar. Leave cracked ground before it sinks.</p>
<div class="actions">
<input class="field" id="name" maxlength="16" placeholder="YOUR NAME" aria-label="Player name">
<div class="settings">
<fieldset class="quality-field">
<legend class="quality-label">Graphics</legend>
<div class="segmented" role="radiogroup" aria-label="Graphics quality">
<label class="segment"><input id="quality" type="radio" name="quality" value="auto" checked><span>Auto</span></label>
<label class="segment"><input type="radio" name="quality" value="low"><span>Low</span></label>
<label class="segment"><input type="radio" name="quality" value="high"><span>High</span></label>
</div>
</fieldset>
<label class="motion-setting">
<span class="motion-label">Reduce motion</span>
<input id="lessMotion" type="checkbox" role="switch" aria-checked="false">
<span class="motion-switch" aria-hidden="true"></span>
</label>
</div>
<div id="modes"  class="actions"><button class="btn" id="chooseSolo">PLAY SOLO</button><small>Solo · Three rival bots</small><button class="btn secondary" id="quick">QUICK SOLO</button><button class="btn secondary" id="friends">PLAY WITH FRIENDS</button></div>
<div class="actions hidden" id="soloMenu">
<button type="button" class="btn secondary" id="guide">HOW TO PLAY</button>
<section id="tips" aria-label="How to play">
<strong id="demo" aria-hidden="true"></strong><p id="lesson" aria-live="polite"></p>
<button type="button" class="btn secondary" id="nextTip">NEXT</button>
<button type="button" class="btn secondary" id="skipTips">SKIP</button>
</section>
<label for="difficulty"  class="eyebrow">Three bots · Choose difficulty</label>
<select class="field" id="difficulty"><option>Easy</option><option selected>Normal</option><option>Hard</option><option>INSANE</option></select>
<div id="description"></div><button class="btn" id="solo">START SOLO</button></div>
<div class="actions hidden" id="online">
<button class="btn" id="host">CREATE PRIVATE ROOM</button>
<input class="field" aria-describedby="error" autocapitalize="characters" spellcheck="false" id="roomcode" maxlength="6" placeholder="ROOM CODE" aria-label="Room code">
<button class="btn secondary" id="join">JOIN ROOM</button><div class="eyebrow">PRIVATE ROOMS · 2–6 PLAYERS</div></div>
<button class="btn secondary hidden" id="back">BACK</button></div><p id="error" role="alert"></p></div>
<div class="panel hidden" id="waiting"><div class="eyebrow" id="waitingLabel">PRIVATE ROOM</div><h1 id="code">------</h1><p id="shareHint">Share this code with friends.</p><button class="btn secondary" id="copyInvite">COPY INVITE LINK</button><output id="inviteFeedback"></output><p id="roster"></p><button class="btn hidden" id="ready">READY</button><button class="btn" id="start">START GAME</button><p id="waitingStatus">Waiting for at least 2 players</p></div>
<div class="panel hidden" id="result"><div class="eyebrow">ROUND COMPLETE</div><h1 id="resultTitle" aria-live="polite"></h1><p id="resultText"></p><ol id="standings" style="list-style:none;padding:0"></ol><button class="btn" id="again">REMATCH</button><p id="readyStatus"></p></div><div class="mobile-controls hidden" id="controls"><div class="stick" id="stick" role="group" aria-label="Movement joystick"></div><button type="button" class="jump shove" id="shove" aria-label="Shove">SHOVE</button><button class="jump" id="jump" aria-label="Jump">JUMP</button></div>`;
const $=s=>document.querySelector(s), show=(s,on)=>$(s).classList.toggle('hidden',!on);
root.tabIndex=-1;
root.setAttribute('aria-label','Chaos Island arena');

const scene=new THREE.Scene();scene.background=new THREE.Color('#a9dcd3');scene.fog=new THREE.Fog('#a9dcd3',75,160);
const camera=new THREE.PerspectiveCamera(48,innerWidth/innerHeight,.1,600);camera.position.set(0,20,27);camera.lookAt(innerWidth>=950?-8:0,0,0);
let renderer=null,rendererError=null,graphicsNotice=null;const quality=new Quality(devicePixelRatio);
const qualityInputs=[...document.querySelectorAll('input[name="quality"]')];
const storedSetting=key=>{try{return localStorage.getItem(key)}catch{return null}};
const setQuality=mode=>{
  const input=qualityInputs.find(control=>control.value===mode)||qualityInputs[0];
  if(!input)return;
  for(const control of qualityInputs)if(control!==input&&control.id==='quality')control.removeAttribute('id');
  input.id='quality';
  input.checked=true;
  quality.set(input.value);
  lobbyDirty=true;
  renderer?.setPixelRatio(quality.dpr);
};
for(const input of qualityInputs){
  input.addEventListener('change',()=>{
    if(!input.checked)return;
    setQuality(input.value);
    try{localStorage.setItem('chaosQuality',input.value)}catch{}
  });
}
const savedQuality=storedSetting('chaosQuality');
if(['auto','low','high'].includes(savedQuality))setQuality(savedQuality);
function blockGraphics(message){
  if(!graphicsNotice){graphicsNotice=document.createElement('div');graphicsNotice.setAttribute('role','alert');graphicsNotice.style.cssText='position:fixed;inset:0 0 auto;z-index:1000;padding:16px;background:#351f24;color:#fff;text-align:center;font:600 14px/1.5 system-ui';document.body.append(graphicsNotice);}
  graphicsNotice.textContent=message;
  for(const selector of ['#chooseSolo','#quick','#friends','#solo','#host','#join'])$(selector).disabled=true;
  $('#error').textContent=message;
}
try{renderer=new THREE.WebGLRenderer({antialias:true,powerPreference:'high-performance'});renderer.setPixelRatio(quality.dpr);renderer.setSize(innerWidth,innerHeight,false);renderer.toneMapping=THREE.ACESFilmicToneMapping;renderer.toneMappingExposure=.85;root.prepend(renderer.domElement);const canvas=renderer.domElement;
  const activeRenderer=renderer;
  canvas.addEventListener('webglcontextlost',event=>{
    event.preventDefault();
    renderer=null;
    blockGraphics('Graphics interrupted. Waiting for recovery. Online matches continue.');
  });
  canvas.addEventListener('webglcontextrestored',()=>{
    renderer=activeRenderer;
    sizeArena();
    graphicsNotice?.remove();
    graphicsNotice=null;
    $('#error').textContent='';
    for(const id of ['chooseSolo','quick','friends','solo','host','join'])$('#'+id).disabled=false;
  });
}
catch(error){rendererError=error;blockGraphics('3D graphics are unavailable in this browser. Enable WebGL/WebGL2 or try a supported, up-to-date browser. The match cannot start on this device.');}
scene.add(new THREE.HemisphereLight('#d9fff0','#315b50',2.1));const sun=new THREE.DirectionalLight('#fff0c7',3.2);sun.position.set(-12,22,10);scene.add(sun);
const mat=c=>new THREE.MeshStandardMaterial({color:c,roughness:.8});const grass=mat('#71bd63'),sand=mat('#e6c982'),rock=mat('#526272'),leaf=mat('#236b54'),trunk=mat('#79563a');
const podium=new THREE.Mesh(new THREE.CylinderGeometry(1.17,1.33,2.4,12),mat('#fcb743'));
scene.add(podium);
podium.visible=false;
const world=createWorld(scene), effects=createCollapseEffects(scene);
const tileMeshes=new Map(), avatars=new Map();const tileGeo=new THREE.BoxGeometry(2,1.2,2);const tileWarn=mat('#ed8b42'),tileQuake=mat('#d7b85b');
const safeRadius={value:11};

const groundMaterial=mat('#ffffff');
groundMaterial.vertexColors=true;
const colors=[];
// Cut only the submerged side of each block. The top still spans exactly 2×2.
const ledge=tileGeo.attributes.position;
for(let i=0;i<ledge.count;i++){
  if(ledge.getY(i)>=0)continue;
  const x=ledge.getX(i),z=ledge.getZ(i);
  ledge.setXYZ(i,x*(.81+.12*z),-.75+.16*x*z,z*(.82-.1*x));
}
tileGeo.computeVertexNormals();
const normals=tileGeo.getAttribute('normal');
for(let i=0;i<normals.count;i++){
  const vertex=tileGeo.attributes.position;
  const top=normals.getY(i)>.99;
  const color=top?grass.color.clone():vertex.getY(i)>0?sand.color:rock.color;
  if(top)color.multiplyScalar(1+vertex.getX(i)*.055-vertex.getZ(i)*.04);
  colors.push(color.r,color.g,color.b);
}
tileGeo.setAttribute('color',new THREE.Float32BufferAttribute(colors,3));
for(const material of [groundMaterial,tileWarn,tileQuake])clipGround(material,safeRadius,material===groundMaterial);
// Shared irregular undercut below the square collision surface.
const shelf=new THREE.CylinderGeometry(1,.52,1.2,9,2);
const strata=shelf.attributes.position;
for(let i=0;i<strata.count;i++){
  const factor=.86+.13*Math.sin(strata.getX(i)*7+strata.getZ(i)*4+strata.getY(i)*3);
  strata.setX(i,strata.getX(i)*factor);
  strata.setZ(i,strata.getZ(i)*factor);
}
shelf.computeVertexNormals();
shelf.translate(0,-1.03,0);
const warningEdge=new THREE.EdgesGeometry(tileGeo);
const outline=new THREE.LineBasicMaterial({color:'#fff4c4'});
const ring=new THREE.Mesh(new THREE.TorusGeometry(11,.09,8,100),new THREE.MeshBasicMaterial({color:'#d7fa82'}));ring.rotation.x=Math.PI/2;ring.position.y=.1;scene.add(ring);
const finalIslandRing=new THREE.Mesh(new THREE.TorusGeometry(2.05,.075,8,64),new THREE.MeshBasicMaterial({color:'#ffbd62',transparent:true,opacity:.95}));finalIslandRing.rotation.x=Math.PI/2;finalIslandRing.position.y=.14;finalIslandRing.visible=false;scene.add(finalIslandRing);
const bodyGeometry=new THREE.SphereGeometry(1,12,8);
// Shared leaf clusters sit within the square that carries them. Their bases
// follow the fracture and the plants disappear with that support.
const herbGeo=new THREE.ConeGeometry(.15,.55,5);
herbGeo.translate(0,.27,0);
const grove=new THREE.InstancedMesh(herbGeo,leaf,180);
grove.frustumCulled=false;
grove.count=0;
scene.add(grove);
const sprig=new THREE.Object3D();
const plantCache=new Map(),plantMatrix=new THREE.Matrix4();
const sectionEuler=new THREE.Euler(),sectionQuat=new THREE.Quaternion(),sectionOffset=new THREE.Vector3();
function plantMatrices(tile){
  if(plantCache.has(tile.id))return plantCache.get(tile.id);
  const seed=Math.abs(tile.x*17+tile.z*29);
  if(seed%7>1||seed===0){plantCache.set(tile.id,null);return null;}
  const matrices=[];
  for(let i=0;i<5;i++){
    const a=i*1.26+seed;
    sprig.position.set(.48*Math.sin(seed)+.14*Math.sin(a),.6,.45*Math.cos(seed)+.14*Math.cos(a));
    sprig.rotation.set(.7,a,.12,'YXZ');
    sprig.scale.set(1,.68+.23*Math.cos(a),.58);
    sprig.updateMatrix();
    matrices.push(sprig.matrix.clone());
  }
  plantCache.set(tile.id,matrices);
  return matrices;
}
function dressIsland(tiles,zone){
  let count=0;
  for(const tile of tiles){
    if(Math.hypot(tile.x,tile.z)>zone-.95)continue;
    const mesh=tileMeshes.get(tile.id);
    if(!mesh?.visible)continue;
    const matrices=plantMatrices(tile);
    if(!matrices)continue;
    mesh.updateMatrix();
    for(const local of matrices){
      if(count>=180)break;
      plantMatrix.multiplyMatrices(mesh.matrix,local);
      grove.setMatrixAt(count++,plantMatrix);
    }
  }
  grove.count=count;
  grove.instanceMatrix.needsUpdate=true;
}
const turf=new THREE.InstancedMesh(tileGeo,groundMaterial,160);
turf.frustumCulled=false;
scene.add(turf);
function batchGround(tiles){
  let count=0;
  for(const tile of tiles){
    const mesh=tileMeshes.get(tile.id);
    // Keep individual transforms for the animated fracture and its children.
    mesh.layers.set(tile.status==='solid'?1:0);
    if(tile.status!=='solid')continue;
    // A rematch returns fractured tiles to solid ground. Bake the canonical
    // rest matrix instead of a stale warning/sinking transform.
    mesh.position.set(tile.x,-.6,tile.z);
    mesh.rotation.set(0,0,0);
    mesh.updateMatrix();
    turf.setMatrixAt(count++,mesh.matrix);
  }
  turf.count=count;
  turf.instanceMatrix.needsUpdate=true;
}
const arcGeometry=new THREE.RingGeometry(.34,2.25,18,1,Math.PI/2-.82,1.64);
arcGeometry.rotateX(Math.PI/2);
const arcMaterial=new THREE.MeshBasicMaterial({color:'#ff8628',side:THREE.DoubleSide,transparent:true,opacity:.72,depthWrite:false});
function avatar(p) {
  const g = new THREE.Group();
  const suit = mat(p.color), ink = mat('#112739'), cream = mat('#fff3cf');
  const bot = p.id.startsWith('bot-');
  function oval(material,x,y,z,w,h,d){
    const part = new THREE.Mesh(bodyGeometry,material);
    part.position.set(x,y,z);
    part.scale.set(w,h,d);
    g.add(part);
    return part;
  }
  oval(suit,0,.79,0,.51,.59,.43);
  oval(cream,0,.78,.32,.32,.36,.15);
  oval(suit,0,1.48,0,.62,.56,.52);
  oval(cream,0,1.46,.32,.51,.42,.26);
  const feet = [];
  for(const side of [-1,1]){
    oval(ink,side*.19,1.53,.56,.067,.11,.045);
    oval(cream,side*.19+.016,1.57,.601,.022,.03,.014);
    oval(suit,side*.5,.84,0,.16,.29,.17).rotation.z=side*.42;
    feet.push(oval(ink,side*.23,.16,.08,.19,.16,.26));
  }
  oval(ink,0,1.32,.57,.09,.045,.025);
  if(bot){
    oval(ink,0,2.1,0,.036,.19,.036);
    oval(mat('#ffce48'),0,2.3,0,.115,.115,.115);
  }else{
    oval(ink,0,1.91,.03,.58,.13,.47);
    oval(suit,0,2,0,.46,.21,.4);
    oval(ink,0,1.89,.43,.48,.05,.33);
  }
  // A knotted scarf and a short pair of tails follow the runner's stride.
  const scarf=mat('#ffad38');
  oval(scarf,0,1.08,0,.49,.11,.44);
  oval(scarf,-.41,1.07,-.15,.16,.15,.16);
  g.userData.tail=oval(scarf,-.47,1.03,-.39,.12,.08,.32);
  const arc=new THREE.Mesh(arcGeometry,arcMaterial.clone());
  arc.visible=false;
  scene.add(arc);
  g.userData.arc=arc;
  // The head, visor and jacket move as one. Keep the two shoes and scarf animated.
  const fixed=g.children.filter(part=>part.isMesh&&part!==g.userData.tail&&!feet.includes(part));
  const body=new THREE.InstancedMesh(bodyGeometry,new THREE.MeshStandardMaterial(),fixed.length);
  fixed.forEach((part,index)=>{
    part.updateMatrix();
    body.setMatrixAt(index,part.matrix);
    body.setColorAt(index,part.material.color);
    g.remove(part);
  });
  g.add(body);
  g.userData.body=body;
  g.userData.feet=feet;
  const canvas=document.createElement('canvas');canvas.width=256;canvas.height=64;const c=canvas.getContext('2d');c.font='bold 26px sans-serif';c.textAlign='center';c.fillStyle='white';c.strokeStyle='#17333a';c.lineWidth=5;const name=p.id===room?.sessionId?'▼ YOU':p.name;
  c.lineWidth=8;
  c.fillStyle=p.id===room?.sessionId?'#fff097':'white';
  c.font='900 33px system-ui';
  c.strokeText(name,128,44,246);c.fillText(name,128,44,246);const texture=new THREE.CanvasTexture(canvas),label=new THREE.Sprite(new THREE.SpriteMaterial({map:texture,transparent:true,depthTest:false,depthWrite:false}));label.scale.set(3,.75,1);label.position.y=2.75;scene.add(label);
  label.renderOrder=10;
  g.userData.label=label;
  scene.add(g);
  return g}
let previousHudPhase='';
let lastStrike,feedback='',feedbackUntil=0,momentText='',momentUntil=0;
function strikeFeedback(player,elapsed){
  const action=player.shove;
  if(lastStrike){
    const confirm=(message,sound)=>{
      feedback=message;
      feedbackUntil=elapsed+.8;
      audio.play(sound);
    };
    if(action.windup&&!lastStrike.windup)confirm('AIM LOCKED','charge');
    if(action.hits>lastStrike.hits||lastStrike.windup&&!action.windup&&action.cooldown){
      if(action.hits>lastStrike.hits){confirm('SHOVE HIT','strike');shake=Math.max(shake,.18);}
      else confirm(player.grounded?'MISSED':'CANCELLED','miss');
    }
    if(action.dodges>lastStrike.dodges)confirm('NICE DODGE!','dodge');
    if(action.hit>lastStrike.hit)confirm('PUSHED · STEER','bump');
  }
  lastStrike=action;
  return elapsed<feedbackUntil?feedback:'';
}
let room=null,state=null,previousPhase='',wasGone=new Set(),wasWarn=new Set(),warnedSections=new Set(),splashedSections=new Set(),fractureById=new Map(),shake=0,muted=false,lastHazardKey='';
let vegetationActive=false,vegetationDirty=true;
const endpoint=import.meta.env.VITE_SERVER_URL || `${location.protocol==='https:'?'wss':'ws'}://${location.hostname}:2567`;
const client=new Client(endpoint);
let connectionState='idle',connectionAttempt=0,leaving=false;
function setConnectionState(next,message=''){
  connectionState=next;
  const busy=next==='connecting';
  $('#ping').hidden=next!=='connected';
  $('#host').disabled=busy;$('#join').disabled=busy;
  if(message)$('#error').textContent=message;
  let notice=document.querySelector('#connectionNotice');
  if(!notice){
    notice=document.createElement('div');
    notice.id='connectionNotice';
    notice.setAttribute('role','status');
    root.append(notice);
  }
  notice.hidden=next!=='reconnecting';
  notice.textContent=message;
}
const audio=createAudio();
const drawHazards=hazardView(scene);

const pushButton=$('#shove');
// Use the same tile renderer for the lobby preview and live snapshots.
const retry=document.createElement('button');
retry.className='btn hidden';
retry.id='retry';
retry.textContent='RETRY SOLO · 2s';
retry.onclick=()=>{
  if(!state?.solo||state.phase!=='playing'||state.players.find(p=>p.id===room?.sessionId)?.alive)return;
  room.close();
  resetInput();
  $('#solo').click();
};
const follow=document.createElement('button');
follow.id='follow';
follow.className='pill sound hidden';
follow.textContent='KEEP WATCHING';
let dismissedRetry=false;
follow.onclick=()=>{
  dismissedRetry=true;
  show('#retry',false);
  show('#follow',false);
  $('#watch').focus();
};
$('#spectate').append(retry,follow);
state={...new Game().snapshot(),phase:'preview',code:'',host:''};
room={sessionId:'preview'};
renderState();
room=null;
async function connect(create){
  if(connectionState==='connecting')return;
  if(!renderer){$('#error').textContent='3D graphics are unavailable. Enable WebGL/WebGL2 and reload.';return}
  const attempt=++connectionAttempt;
  setConnectionState('connecting','Connecting…');
  audio.unlock();
  const pending=(async()=>{
    const name=$('#name').value.trim().slice(0,16);
    if(create)return await client.create('island',{name});
    const code=$('#roomcode').value.trim().toUpperCase();
    if(!/^[A-Z2-9]{6}$/.test(code))throw Error('Enter a valid six-character room code');
    const url=endpoint.replace(/^ws/,'http').replace(/\/$/,'');
    const response=await fetch(`${url}/room/${encodeURIComponent(code)}`);
    if(!response.ok)throw Error('Could not look up that room. Try again.');
    const result=await response.json();
    if(!result.roomId)throw Error('Room not found or full');
    return await client.joinById(result.roomId,{name});
  })();
  const guarded=pending.then(async joined=>{
    if(attempt!==connectionAttempt){try{await joined.leave()}catch{};throw Error('Connection cancelled');}
    return joined;
  });
  let timeout;
  try{
    const joined=await Promise.race([guarded,new Promise((_,reject)=>{timeout=setTimeout(()=>reject(Error('Connection timed out. Check your network and try again.')),15000)})]);
    if(attempt!==connectionAttempt){try{await joined.leave()}catch{};return}
    rememberMatch();room=joined;setConnectionState('connected');bindRoom();
  }catch(e){
    if(attempt!==connectionAttempt)return;
    connectionAttempt++;
    setConnectionState('failed',e.message||'Could not connect to server. Try again.');
    room=null;
  }finally{clearTimeout(timeout)}
}
function bindRoom(){
  motion=new Motion();
  camera.lookAt(0,0,0);show('#lobby',false);
  const boundRoom=room;
  // Keep the existing token retry loop as the sole owner of reconnects.
  boundRoom.reconnection.enabled=false;
  clockSync=new ArenaClock();
  boundRoom.onMessage('clock',({sent,server})=>{
    if(room!==boundRoom)return;
    const now=performance.now();
    clockSync.sample(sent,now,server);
    const ping=$('#ping');
    ping.hidden=false;
    ping.classList.toggle('degraded',now-sent>240);
    ping.textContent=Math.round(now-sent)+' ms'+(now-sent>240?' · UNSTABLE':'');
  });
  const sync=()=>{if(room===boundRoom)boundRoom.send('clock',performance.now())};
  sync();
  const timer=setInterval(sync,2000);

  boundRoom.onMessage('snapshot',snapshot=>{if(room!==boundRoom)return;receive(snapshot)});
  boundRoom.onLeave(async code=>{
    clearInterval(timer);
    if(leaving||room!==boundRoom)return;
    if(code===1000){await returnToMenu();return}
    setConnectionState('reconnecting','Connection lost · attempting to reconnect…');
    const token=boundRoom.reconnectionToken;
    let timeout;
    try{
      const retry=async()=>{
        for(let delay=250;room===boundRoom&&!leaving;delay=Math.min(2000,delay*2)){
          try{return await client.reconnect(token)}
          catch{await new Promise(resolve=>setTimeout(resolve,delay))}
        }
        throw Error('Cancelled');
      };
      const reconnectPending=retry().then(async reconnected=>{
        if(room!==boundRoom||leaving){try{await reconnected.leave()}catch{};throw Error('Reconnect attempt became stale');}
        return reconnected;
      });
      const reconnected=await Promise.race([reconnectPending,new Promise((_,reject)=>{timeout=setTimeout(()=>reject(Error('Reconnect timed out')),20000)})]);
      if(room!==boundRoom||leaving){try{await reconnected.leave()}catch{};return}
      room=reconnected;setConnectionState('connected');bindRoom();
    }catch{
      if(room!==boundRoom)return;
      await returnToMenu();setConnectionState('failed','Connection could not be restored. Please reconnect.');
      show('#lobby',true);show('#waiting',false);show('#result',false);show('#controls',false);show('#leave',false);
      for(const key in keys)keys[key]=false;jump=false;joy={x:0,y:0};
    }finally{clearTimeout(timeout)}
  });
  boundRoom.onError((code,message)=>{$('#error').textContent=message||`Connection error ${code}`});
}
function rememberMatch(){
  if(!history.state?.islandMatch)history.pushState({islandMatch:true},'');
}
addEventListener('popstate',()=>{if(room&&!leaving)void returnToMenu()});
async function returnToMenu(){
  if(leaving)return;
  if(history.state?.islandMatch){
    leaving=true;
    await new Promise(resolve=>{
      addEventListener('popstate',resolve,{once:true});
      history.back();
    });
    leaving=false;
  }
  const current=room;
  if(current&&current.sessionId!=='preview'){
    leaving=true;setConnectionState('leaving');
    try{if(current.sessionId==='solo-player')current.close();else await Promise.race([current.leave(),new Promise(resolve=>setTimeout(resolve,1500))])}catch{}
  }
  room=null;previousPhase='';rosterKey='';connectionAttempt++;setConnectionState('idle');
  for(const key in keys)keys[key]=false;jump=false;joy={x:0,y:0};
  camera.position.set(0,20,27);camera.lookAt(innerWidth>=950?-8:0,0,0);
  state={...new Game().snapshot(),phase:'preview',code:'',host:''};room={sessionId:'preview'};renderState();room=null;
  show('#lobby',true);show('#leave',false);show('#waiting',false);show('#result',false);show('#controls',false);menu('modes');
  leaving=false;
}
$('#leave').onclick=returnToMenu;
const inviteCode = new URLSearchParams(location.search).get('room');
if (inviteCode && /^[A-Z2-9]{6}$/.test(inviteCode.toUpperCase())) $('#roomcode').value = inviteCode.toUpperCase();
$('#mute').onclick=event=>{
  if(event.detail>0&&state?.phase==='playing')root.focus({preventScroll:true});
  muted=!muted;audio.setMuted(muted);$('#mute').textContent=muted?'SOUND OFF':'SOUND ON';$('#mute').setAttribute('aria-pressed',String(muted));};
const levels = {
  Easy:['#76ebc3','Slower reactions and occasional missed jumps.'],
  Normal:['#cdf377','Bots explore and dodge collapsing tiles.'],
  Hard:['#ffc46c','Bots seek escape routes and anticipate gusts.'],
  INSANE:['#ff9288','Bots predict bar crossings and counter wind precisely.']
};
function menu(mode){
  for(const id of ['modes','soloMenu','online']) show('#'+id,id===mode);
  show('#back',mode!=='modes');
  $('#error').textContent='';
}
$('#difficulty').onchange=()=>{
  const [color,description]=levels[$('#difficulty').value];
  $('#difficulty').style.color=color;
  $('#description').textContent=description;
};
$('#difficulty').onchange();
const lessons=[
  '1 / 3 · Move with WASD, arrows or the touch stick. Outlast three bots to win.',
  '2 / 3 · Space jumps. Aim and press E to shove. On touch, tap Jump or Shove. Jump the orange arc to evade.',
  '3 / 3 · Leave cracked tiles before they sink. Stay inside the ring and be the last survivor.'
];
let tip=0;
function displayTip(){
  $('#lesson').textContent=lessons[tip];
  $('#tips').dataset.step=String(tip);
  $('#demo').textContent=['↔  MOVE','↗  JUMP','⚠  ESCAPE'][tip];
  $('#nextTip').textContent=tip===2?'DONE':'NEXT';
}
function dismissTips(){
  show('#tips',false);
  if(!$('#soloMenu').classList.contains('hidden'))$('#difficulty').focus();
  try{localStorage.setItem('chaosTips','seen')}catch{}
}
$('#guide').onclick=()=>{
  tip=0;
  displayTip();
  show('#tips',true);
  $('#nextTip').focus();
};
$('#nextTip').onclick=()=>{if(tip===2)dismissTips();else{tip++;displayTip()}};
$('#skipTips').onclick=dismissTips;
$('#chooseSolo').onclick=()=>{
  menu('soloMenu');
  tip=0;displayTip();
  try{show('#tips',!localStorage.getItem('chaosTips'))}catch{show('#tips',true)}
  ($('#tips').classList.contains('hidden')?$('#difficulty'):$('#nextTip')).focus();
};
$('#friends').onclick=()=>{
  menu('online');
  $('#host').focus();
};
$('#back').onclick=()=>{if(connectionState==='connecting'){connectionAttempt++;setConnectionState('idle','Connection cancelled.')}menu('modes')};
if($('#roomcode').value){menu('online');$('#join').focus()}
$('#roomcode').addEventListener('keydown',event=>{
  if(event.key==='Enter'&&!event.isComposing)$('#join').click();
});
$('#game').addEventListener('keydown',event=>{
  if(event.key==='Escape'&&!$('#back').classList.contains('hidden')&&!$('#lobby').classList.contains('hidden')){
    $('#back').click();
    $('#chooseSolo').focus();
  }
});
$('#ready').onclick=()=>room.send('ready');
let rosterKey='';
function roster(players,host){
  const key=JSON.stringify([host,room.sessionId,players.map(p=>[p.id,p.name,p.color,p.connected,p.ready])]);
  if(key===rosterKey)return;
  rosterKey=key;
  $('#roster').replaceChildren(...players.map(p=>{
    const row=document.createElement('span');
    row.style.borderLeftColor=p.color;
    row.style.setProperty('--coat',p.color);
    const status=!p.connected?'Reconnecting':p.id===host?'Host · Ready':p.ready?'✓ Ready':'Waiting';
    row.style.setProperty('--coat',p.color);
    row.textContent=p.name+(p.id===room.sessionId?' (you)':'')+' · '+status;
    return row;
  }));
}
// These buttons never send a rematch vote to an online room.
$('#quick').onclick=()=>$('#solo').click();
$('#solo').onclick=()=>{if(!renderer){$('#error').textContent='3D graphics are unavailable. Enable WebGL/WebGL2 and reload.';return}dismissTips();camera.lookAt(0,0,0);audio.unlock();show('#lobby',false);rememberMatch();motion=new Motion();room=createSolo($('#name').value.trim().slice(0,16), snapshot=>{receive(snapshot)},$('#difficulty').value);};
$('#host').onclick=()=>connect(true);$('#join').onclick=()=>connect(false);$('#copyInvite').onclick=async()=>{const url=new URL(location.pathname,location.origin);url.searchParams.set('room',state.code);try{await navigator.clipboard.writeText(url.href);$('#inviteFeedback').textContent='Invite link copied';}catch{$('#inviteFeedback').textContent=url.href}};$('#start').onclick=()=>room?.send('start');$('#again').onclick=()=>{
  if(state?.solo){
    room.close();
    resetInput();
    $('#solo').click();
  }else room?.send('rematch');
};
$('#watch').onchange=e=>{watching=e.target.value};
function renderState(){if(!state)return;
  lobbyDirty=true;
  fractureById=new Map((state.fractures??[]).map(fracture=>[fracture.id,fracture]));
const {players,tiles,phase}=state;show('#waiting',phase==='lobby'||(phase==='countdown'&&(state.countdown>3||players.some(p=>!p.connected))));
show('#count',phase==='countdown'&&state.countdown<=3&&players.every(p=>p.connected));
$('#count').textContent=Math.max(1,Math.ceil(state.countdown));
podium.visible=phase==='result'&&!!state.winner;
$('#result').classList.toggle('solo-winner',phase==='result'&&!!state.winner);
$('#result').classList.toggle('won',phase==='result'&&state.winner===room.sessionId);
show('#result',phase==='result');show('#controls',phase==='playing'&&players.some(p=>p.id===room.sessionId&&p.alive));show('#leave',!!room&&room.sessionId!=='preview'&&phase!=='preview');if(previousPhase!==phase)$('#inviteFeedback').textContent='';$('#code').textContent=state.solo?$('#difficulty').value:state.code;$('#roomlabel').textContent=phase==='preview'?'PRIVATE ROOM':state.solo?'SOLO · 3 BOTS':'ROOM '+state.code;const local=players.find(p=>p.id===room.sessionId);
const canStart=players.length>=2&&players.every(p=>p.connected&&(p.id===state.host||p.ready));
if(phase==='lobby')roster(players,state.host);
show('#roster',phase==='lobby');
show('#ready',phase==='lobby'&&state.host!==room.sessionId);
$('#ready').textContent=local?.ready?'CANCEL READY':'READY';
$('#again').disabled=false;
$('#again').textContent=state.solo?'RETRY SOLO · 2s':local?.ready?'CANCEL REMATCH':'REMATCH';
$('#waitingLabel').textContent=state.solo?'SOLO MATCH':'PRIVATE ROOM';$('#shareHint').style.display=state.solo?'none':'';$('#copyInvite').style.display=state.solo?'none':'';$('#waitingStatus').textContent=phase==='countdown'&&players.some(p=>!p.connected)?'Paused · waiting for reconnect':phase==='countdown'?`Starting in ${Math.max(1,Math.ceil(state.countdown))}…`:players.length<2?'Waiting for at least 2 players':state.host===room.sessionId?canStart?'Ready to start':'Waiting for players to ready up':'Waiting for host to start';$('#start').style.display=phase==='lobby'&&state.host===room.sessionId?'':'none';$('#start').disabled=!canStart;$('#survivors').textContent=players.filter(p=>p.alive).length;const left=Math.max(phase==='playing'?1:0,Math.ceil(ROUND.centerGone-state.elapsed));const clockValue=`${String(Math.floor(left/60)).padStart(2,'0')}:${String(Math.floor(left%60)).padStart(2,'0')}`;if($('#clock').textContent!==clockValue)$('#clock').textContent=clockValue;const baseCue=phase==='preview'?'FIND YOUR FRIENDS':phase==='playing'?(state.elapsed>=ROUND.island?'FINAL ISLAND · MOVE AS IT BREAKS':state.elapsed>=ROUND.sudden?'SUDDEN DEATH · REACH THE CENTER':'SURVIVE THE COLLAPSE'):phase.toUpperCase();safeRadius.value=state.zone;ring.scale.setScalar(state.zone/11);
const survivors=players.filter(p=>p.alive);
const spectating=phase==='playing'&&local&&!local.alive;
show('#watch',spectating);
if(!spectating)dismissedRetry=false;
show('#retry',spectating&&state.solo&&!dismissedRetry);
show('#follow',spectating&&state.solo&&!dismissedRetry);
if(spectating){
  if(!survivors.some(p=>p.id===watching))watching=survivors[0]?.id||'';
  const select=$('#watch');
  const ids=JSON.stringify(survivors.map(p=>[p.id,p.name]));
  if(select.dataset.ids!==ids){
    select.replaceChildren(...survivors.map(p=>new Option(p.name,p.id)));
    select.dataset.ids=ids;
  }
  select.value=watching;
}else watching='';
if(phase==='result'){
  $('#standings').replaceChildren(...standings(state.standings??players,state.elapsed).map(row=>{
    const item=document.createElement('li');
    if(row.id===room.sessionId)item.classList.add('my-row');
    item.textContent=`#${row.rank} ${row.name}${row.id===room.sessionId?' · YOU':''} · ${row.time.toFixed(1)}s · ${row.reason}`;
    return item;
  }));
}
const overtime=state.elapsed>=ROUND.sudden;
ring.visible=phase!=='preview';
ring.material.color.set(overtime?'#ff9b55':'#d7fa82');
const hazardKey=state.hazard?state.hazard.kind+':'+state.hazard.start:'';
if(hazardKey&&hazardKey!==lastHazardKey&&state.hazard.kind==='quake')audio.play('quake');
lastHazardKey=hazardKey;
finalIslandRing.visible=overtime&&state.elapsed<ROUND.island;
finalIslandRing.material.opacity=.65+.25*Math.sin(state.elapsed*2);
if(phase==='result'&&state.winner&&state.winner===room.sessionId){
  $('#result').classList.add('champion');
}else if(phase!=='result')$('#result').classList.remove('champion');
if(phase==='result'){$('#resultTitle').textContent=state.winner===room.sessionId?'YOU SURVIVED':state.winner?'ELIMINATED':state.resultReason==='abandoned'?'ROOM CLOSED':'DRAW';const winner=(state.standings??players).find(p=>p.id===state.winner);$('#resultText').textContent=winner?`${winner.name} is the last one standing.`:state.resultReason==='arena_exhaustion_draw'?'The last tile sank. Draw.':state.resultReason==='simultaneous_draw'?'The final survivors fell together. Draw.':state.resultReason==='timeout_draw'?'Time is up. Remaining survivors share a draw.':'The match ended after players left.';$('#readyStatus').textContent=state.solo?'':`${players.filter(p=>p.ready).length}/${players.length} ready`;}
if(state.winner&&phase==='result'&&previousPhase!=='result')audio.play(state.winner===room.sessionId?'victory':'defeat');
if(phase==='countdown'&&previousPhase!=='countdown'){
  wasGone.clear();wasWarn.clear();warnedSections.clear();splashedSections.clear();
  momentText='';momentUntil=0;
  for(const g of avatars.values()){
    g.userData.barSeq=0;
    g.userData.pivotSeq=0;
    g.userData.impact=0;
    g.userData.hit=0;
    g.userData.hits=0;
    g.userData.bump=0;
    g.userData.hitX=0;
    g.userData.hitZ=0;
  }
}previousPhase=phase;
const ids=new Set(players.map(p=>p.id));for(const [id,g] of avatars)if(!ids.has(id)){g.userData.body?.dispose();scene.remove(g);scene.remove(g.userData.arc);g.userData.arc.material?.dispose();scene.remove(g.userData.label);g.userData.label.material.map.dispose();g.userData.label.material.dispose();if(g.userData.shadow)scene.remove(g.userData.shadow);
g.traverse(part=>{

  if(part.isMesh&&part.geometry!==bodyGeometry) part.geometry.dispose();
  part.material?.map?.dispose();
  part.material?.dispose();
});
avatars.delete(id)}for(const p of players){let g=avatars.get(p.id);if(!g){g=avatar(p);avatars.set(p.id,g)}const old=g.userData.target;if(p.id===room.sessionId){for(const event of playerFeedback(old,p)){if(event==='jump')audio.play('jump');if(event==='edgeJump'){
  audio.play('edgeJump');
  g.userData.rescue=Math.max(g.userData.rescue||0,.38);
  momentText='EDGE SAVE!';momentUntil=state.elapsed+.85;
}if(event==='nearMiss'){
  audio.play('nearMiss');
  g.userData.rescue=Math.max(g.userData.rescue||0,.46);
  momentText='NEAR MISS!';momentUntil=state.elapsed+.85;
  if(!reducedMotion.matches)effects.touchdown(p.x,p.z,.45);
}if(event==='clutch'){
  audio.play('clutch');
  g.userData.rescue=Math.max(g.userData.rescue||0,.55);
  g.userData.landing=Math.max(g.userData.landing||0,.28);
  momentText='CLUTCH LANDING!';momentUntil=state.elapsed+.95;
  if(!reducedMotion.matches)effects.touchdown(p.x,p.z,1.15);
}if(event==='land'){
  audio.play('land');
  if(state.elapsed>=ROUND.island&&!reducedMotion.matches)effects.touchdown(p.x,p.z,.65);
}if(event==='bump'){audio.play('bump');shake=Math.max(shake,.14);g.userData.bump=.18}if(event==='eliminated'&&!(phase==='result'&&!state.winner)){audio.play('eliminated');shake=.5}}}g.userData.target=p;g.visible=phase==='result'?p.id===state.winner:p.alive}
for(const t of tiles){let m=tileMeshes.get(t.id);if(!m){m=new THREE.Mesh(tileGeo,groundMaterial);m.position.set(t.x,-.6,t.z);const crack=new THREE.LineSegments(new THREE.BufferGeometry().setFromPoints([new THREE.Vector3(-.7,.606,-.55),new THREE.Vector3(-.15,.606,-.12),new THREE.Vector3(-.15,.606,-.12),new THREE.Vector3(.05,.606,.22),new THREE.Vector3(.05,.606,.22),new THREE.Vector3(.7,.606,.6),new THREE.Vector3(.05,.606,.22),new THREE.Vector3(.5,.606,-.3)]),new THREE.LineBasicMaterial({color:'#663f2c'}));crack.visible=false;m.add(crack);m.userData.crack=crack;
const border=new THREE.LineSegments(warningEdge,outline);
border.visible=false;
m.add(border);
m.userData.border=border;
const cliff=new THREE.Mesh(shelf,rock);
cliff.rotation.y=t.x*.72+t.z*.17;
cliff.visible=false;
m.add(cliff);
m.userData.cliff=cliff;scene.add(m);tileMeshes.set(t.id,m)}m.userData.tile=t;m.userData.crack.visible=t.status==='warning';m.userData.warning=t.status==='warning';m.material=t.status==='warning'?(state.hazard?.kind==='quake'&&state.hazard.targets.includes(t.id)?tileQuake:tileWarn):groundMaterial;if(phase==='playing'&&t.status==='warning'&&!wasWarn.has(t.id)){wasWarn.add(t.id);const fracture=t.section?fractureById.get(t.section):null;if(fracture&&fracture.tiles.length>1&&!warnedSections.has(fracture.id)){warnedSections.add(fracture.id);audio.play('rumble');shake=Math.max(shake,.14)}audio.play(state.elapsed>=ROUND.cape&&state.elapsed<ROUND.cape+ROUND.warning?'quake':'warning')}if(phase==='playing'&&t.status==='gone'&&!wasGone.has(t.id)){wasGone.add(t.id);audio.play('collapse');shake=.3}}
// Update the single vegetation batch only when its occupied squares change.
if(tiles.some(t=>tileMeshes.get(t.id).userData.batched!==t.status)){
  batchGround(tiles);
  for(const t of tiles)tileMeshes.get(t.id).userData.batched=t.status;
  vegetationDirty=true;
}
world.coastline(tiles,state.zone);
const hazardCue=drawHazards(state,avatars);
const finalLocal=state.finalIslandCollapseStarted&&phase==='playing'&&local?.alive;
const finalWarning=finalLocal?finalGuidance(state,local,fractureById):'';
// During the final showdown the local #danger alert carries the single
// actionable instruction. Keep the global status cue generic so a rider on a
// safe outer tile is never told to leave the center.
const cue=finalLocal?baseCue:hazardCue;
if(phase==='playing'&&state.elapsed>=ROUND.cape&&state.elapsed<ROUND.cape+ROUND.warning){
  for(const t of tiles)if(t.status==='warning'&&Math.abs(t.deadline-ROUND.cape-ROUND.warning)<.06)tileMeshes.get(t.id).material=tileQuake;
}
if(phase==='playing'&&local?.alive){
  if(state.finalIslandCollapseStarted){
    if($('#danger').textContent!==finalWarning)$('#danger').textContent=finalWarning;
  }else{
    const edge=state.zone-Math.hypot(local.x,local.z);
    const warning=tiles.find(t=>t.status==='warning'&&Math.abs(local.x-t.x)<1&&Math.abs(local.z-t.z)<1);
    const section=warning?.section?fractureById.get(warning.section):null;
    const message=warning?section&&section.tiles.length>1
      ?'LANDMASS FRACTURE · '+section.tiles.length+' TILES · SINK IN '+Math.max(0,Math.ceil(warning.deadline-state.elapsed))+'s'
      :'CRACK UNDER YOU · MOVE IN '+Math.max(0,Math.ceil(warning.deadline-state.elapsed))+'s'
      :(edge<.65?'RING EDGE · MOVE INWARD':'');
    if($('#danger').textContent!==message)$('#danger').textContent=message;
  }
}else if($('#danger').textContent)$('#danger').textContent='';
const alert=$('#phase');
const cooldown=local?.shove?.cooldown||0;
const label=cooldown>0?cooldown.toFixed(1)+'s':'SHOVE';
if(pushButton.textContent!==label)pushButton.textContent=label;
pushButton.classList.toggle('cooling',cooldown>0);
const duel=$('#duel');
if(phase==='playing'&&local?.alive){
  const rival=players.find(p=>{
    if(!p.alive||p.id===local.id||!p.shove?.windup)return false;
    const dx=local.x-p.x,dz=local.z-p.z,distance=Math.hypot(dx,dz);
    return distance<SHOVE.reach+.45&&
      dx*Math.sin(p.shove.facing)+dz*Math.cos(p.shove.facing)>=distance*(SHOVE.cone-.08);
  });
  const response=strikeFeedback(local,state.elapsed);
  const moment=state.elapsed<momentUntil?momentText:'';
  const flight=local.barFlight?(local.barSource==='pivot'?'BLASTED!':'SWEPT!'):'';
  const hint=flight|| (rival?(state.elapsed>=ROUND.island?'SIDESTEP!':'DODGE!'):local.shove?.windup?'PUSH!':moment||response) || (cooldown>0?label:touchInput.matches?'SHOVE':'E · SHOVE');
  if(duel.textContent!==hint)duel.textContent=hint;
}else {lastStrike=null;feedbackUntil=0;momentText='';momentUntil=0;if(duel.textContent)duel.textContent='';}
root.classList.toggle('round-live',phase==='playing'||phase==='countdown');
if(phase!==previousHudPhase){
  previousHudPhase=phase;
  if(phase==='playing')root.focus({preventScroll:true});
  if(phase==='result')$('#again').focus({preventScroll:true});
}
alert.classList.toggle('urgent',phase==='playing'&&!!state.hazard);
const phaseCue=local && !local.alive&&phase==='playing'?
  (local.reason||'Eliminated')+' · WATCHING '+(players.find(p=>p.id===watching)?.name||'')+' · '+(cue||baseCue):(cue||baseCue);
const announcement=phaseCue.replace(/ · [0-9]+$| IN [0-9]+$/,'');
if(alert.dataset.message!==announcement){
  alert.dataset.message=announcement;
  alert.textContent=announcement;
}
const seconds=$('#seconds');
if(seconds.textContent!==phaseCue.slice(announcement.length))seconds.textContent=phaseCue.slice(announcement.length);

}
const systemMotion=matchMedia('(prefers-reduced-motion: reduce)');
const lessMotion=$('#lessMotion');
const savedMotion=storedSetting('chaosMotion');
if(savedMotion==='1'||savedMotion==='0')lessMotion.checked=savedMotion==='1';
const reducedMotion={get matches(){return systemMotion.matches||lessMotion.checked}};
const applyMotion=()=>{
  root.classList.toggle('calm',reducedMotion.matches);
  lessMotion.setAttribute('aria-checked',String(lessMotion.checked));
  if(reducedMotion.matches)shake=0;
};
systemMotion.addEventListener('change',applyMotion);
lessMotion.addEventListener('change',()=>{
  try{localStorage.setItem('chaosMotion',lessMotion.checked?'1':'0')}catch{}
  applyMotion();
});
applyMotion();

const keys={};let joy={x:0,y:0},jump=false,shove=false;
function queueShove(){
  if(!activePlayer())return;
  if(document.activeElement instanceof HTMLElement)document.activeElement.blur();
  shove=true;
}
pushButton.addEventListener('pointerdown',e=>{
  e.preventDefault();
  queueShove();
});
pushButton.addEventListener('click',e=>{if(e.detail===0)queueShove()});
pushButton.addEventListener('pointercancel',()=>{shove=false});
const stick=$('#stick');
let pointer=null,stickBounds;
function resetStick(){
  joy={x:0,y:0};
  const captured=pointer;
  pointer=null;
  if(captured!==null&&stick.hasPointerCapture(captured))stick.releasePointerCapture(captured);
  stick.style.removeProperty('--dx');
  stick.style.removeProperty('--dy');
}
function resetInput(){
  shove=false;
  jump=false;
  for(const k in keys)keys[k]=false;
  resetStick();
  $('#jump').classList.remove('pressed');
}
function activePlayer(){
  return state?.phase==='playing'&&motion.local&&room&&!leaving&&connectionState!=='reconnecting';
}
addEventListener('keydown',e=>{
  if(!activePlayer()||e.target.isContentEditable||
     e.target.closest?.('input,textarea,select,button,a,[role=button]')||
     e.altKey||e.ctrlKey||e.metaKey)return;
  if(e.code==='KeyE'){
    e.preventDefault();
    if(!e.repeat)shove=true;
  }else if(e.code==='Space'){
    e.preventDefault();
    if(!e.repeat)jump=true;
  }else if(/^(w|a|s|d|arrowup|arrowdown|arrowleft|arrowright)$/i.test(e.key)){
    e.preventDefault();
    keys[e.key.toLowerCase()]=true;
  }
});
addEventListener('keyup',e=>keys[e.key.toLowerCase()]=false);
addEventListener('blur',resetInput);

addEventListener('resize',resetInput);
screen.orientation?.addEventListener('change',resetInput);
addEventListener('pagehide',resetInput);
$('#jump').addEventListener('click',e=>{
  if(e.detail===0&&activePlayer())jump=true;
});
addEventListener('focusin',e=>{if(e.target.matches('button,input,textarea,select'))resetInput()});
$('#jump').addEventListener('pointerdown',e=>{
  if(!activePlayer())return;
  e.preventDefault();
  if(document.activeElement instanceof HTMLElement)document.activeElement.blur();
  e.currentTarget.setPointerCapture(e.pointerId);
  e.currentTarget.classList.add('pressed');
  jump=true;
});
function moveStick(e){
  if(!stickBounds)return;
  const r=stickBounds;
  const x=e.clientX-r.left-r.width/2,y=e.clientY-r.top-r.height/2;
  const radius=r.width*.31;
  const scale=Math.max(radius,Math.hypot(x,y));
  joy={x:x/scale,y:y/scale};
  stick.style.setProperty('--dx',joy.x*radius+'px');
  stick.style.setProperty('--dy',joy.y*radius+'px');
}
stick.addEventListener('pointerdown',e=>{
  if(!activePlayer()||pointer!==null)return;
  e.preventDefault();
  if(document.activeElement instanceof HTMLElement)document.activeElement.blur();
  pointer=e.pointerId;
  stickBounds=stick.getBoundingClientRect();
  stick.setPointerCapture(pointer);
  moveStick(e);
});
stick.addEventListener('pointermove',e=>{if(pointer===e.pointerId)moveStick(e)});
for(const event of ['pointerup','pointercancel','lostpointercapture']){
  stick.addEventListener(event,e=>{if(pointer===e.pointerId)resetStick()});
  $('#jump').addEventListener(event,e=>{
    e.currentTarget.classList.remove('pressed');
    if(event==='pointercancel')jump=false;
  });
}
function controls(){
  return ({x:(keys.d||keys.arrowright?1:0)-(keys.a||keys.arrowleft?1:0)+joy.x,z:(keys.s||keys.arrowdown?1:0)-(keys.w||keys.arrowup?1:0)+joy.y,jump,shove});
}
let lastSent=performance.now();
setInterval(()=>{
  if(!document.hidden&&room&&motion.local&&state?.phase==='playing'&&connectionState!=='reconnecting'&&!leaving){
    lastSent=performance.now();
    room.send('input',motion.submit(controls()));
    shove=false;
    jump=false;
  }
},50);
function pauseControls(){
  resetInput();
  if(room&&motion.local&&state?.phase==='playing'&&connectionState!=='reconnecting'&&!leaving){
    room.send('input',motion.submit({x:0,z:0,jump:false}));
  }
}
document.addEventListener('visibilitychange',()=>{if(document.hidden)pauseControls()});
document.addEventListener('freeze',pauseControls);
let last=performance.now();

function loop(now){
  requestAnimationFrame(loop);
  if(document.hidden){last=now;return}
  const dt=Math.min(.1,(now-last)/1000);last=now;
  if(!state||state.phase==='preview'){
    if(!renderer||!lobbyDirty)return;
    lobbyDirty=false;
    frameLobby();
  }
  effects.update(dt);const animating=state?.phase==='playing'||state?.phase==='result';
renderTime=animating?Math.max(renderTime,state.elapsed+(now-snapshotAt+clockSync.age(snapshotAt,state.stamp))/1000):0;
const time=renderTime;
const sweepOn=!!state?.rotating;
if(sweepOn&&!lastSweep&&state?.phase==='playing')audio.play('whoosh');
lastSweep=sweepOn;
let movingTile=false;
for(const mesh of tileMeshes.values()){
  const tile=mesh.userData.tile;
  if(tile.status==='solid'&&mesh.userData.stable)continue;
  mesh.userData.stable=tile.status==='solid';
  if(tile.status==='gone'&&!mesh.visible&&mesh.userData.splashed)continue;
  const section=tile.section?fractureById.get(tile.section):null;
  // Connected slabs share one coherent transform and a one-second visible
  // sink. Single-tile warnings keep the original collapse pose used by the
  // final island and QA contracts. Authoritative support ends at the deadline
  // in both paths; only the presentation descent is longer for slabs.
  const connected=!!section&&section.tiles.length>1;
  const shared=connected?sectionPose(section,time,mesh.userData.sectionPose??={}):null;
  const pose=collapse(tile.status,tile.deadline,time,mesh.userData.pose??={});
  const supported=shared?shared.warning:pose.supported;
  const visible=shared?shared.sink<1:pose.visible;
  const depth=shared?shared.sink*2.6:pose.depth;
  const shake=shared?0:pose.shake;
  const tilt=shared?0:pose.tilt;
  mesh.visible=visible;
  if(tile.status!=='solid'&&visible)movingTile=true;
  mesh.userData.border.visible=supported&&tile.status==='warning';
  if(mesh.userData.border.visible){
    const seconds=Math.max(0,tile.deadline-time);
    mesh.userData.crack.scale.setScalar(1+.26*Math.max(0,1-seconds/4));
    const urgency=Math.max(0,Math.min(1,1-seconds/4));
    mesh.userData.crack.material.color.setRGB(.35+.6*urgency,.19+.45*urgency,.11+.12*urgency);
  }
  mesh.userData.cliff.visible=visible&&(!supported||tile.status==='warning');
  mesh.userData.crack.position.x=reducedMotion.matches?0:shake;
  mesh.userData.crack.rotation.z=reducedMotion.matches?0:tilt;
  mesh.userData.crack.visible=supported&&tile.status==='warning';
  mesh.position.set(tile.x,-.6-depth,tile.z);
  mesh.rotation.set(0,0,0);
  if(!supported){
    mesh.userData.crack.visible=false;
    mesh.position.y-=.2;
    mesh.material=rock;
  }
  if(shared&&!reducedMotion.matches){
    sectionEuler.set(shared.pitch,0,shared.roll);
    sectionQuat.setFromEuler(sectionEuler);
    const dx=tile.x-section.x,dz=tile.z-section.z;
    sectionOffset.set(dx,0,dz).applyQuaternion(sectionQuat);
    let ox=sectionOffset.x-dx,oy=sectionOffset.y,oz=sectionOffset.z-dz;
    // Keep the warning pose above the browser's sink threshold; the real
    // descent starts only when authoritative support is removed.
    if(shared.warning)oy=Math.max(-.05,Math.min(.05,oy));
    if(shared.gap>0){
      const radius=Math.hypot(dx,dz)||1;
      ox+=dx/radius*shared.gap;
      oz+=dz/radius*shared.gap;
    }
    mesh.position.x+=ox+shared.rumbleX;
    mesh.position.y+=oy+shared.rumbleY;
    mesh.position.z+=oz+shared.rumbleZ;
    mesh.rotation.set(shared.pitch,0,shared.roll);
  }else if(!shared){
    mesh.rotation.z=pose.supported||reducedMotion.matches?0:pose.tilt*1.4;
    mesh.rotation.x=pose.supported||reducedMotion.matches?0:-pose.tilt*.45;
  }
  if(supported)mesh.userData.splashed=false;
  else if(!visible&&!mesh.userData.splashed){
    mesh.userData.splashed=true;
    if(connected){
      const key=section.id+'@'+section.deadline;
      if(!splashedSections.has(key)){
        splashedSections.add(key);
        if(clockSync.splash('section:'+key,section.deadline,time,1)){
          audio.play('splash');
          if(!reducedMotion.matches)effects.sectionBurst(section);
        }
      }
    }else if(clockSync.splash(tile.id,tile.deadline,time)){
      audio.play('splash');
      if(!reducedMotion.matches)effects.burst(tile.x,tile.z,time-tile.deadline-.45);
    }
  }
  mesh.updateMatrix();
}
// Follow moving slabs only while any tile is fracturing or sinking, plus one
// final pass to retire foliage when the last slab disappears.
if(vegetationDirty||movingTile||vegetationActive)dressIsland(state?.tiles??[],state?.zone??11);
vegetationActive=movingTile;
vegetationDirty=false;
world.update(reducedMotion.matches?0:now/1000,tileMeshes,state?.zone);
if(renderer&&quality.sample(dt))renderer.setPixelRatio(quality.dpr);
for(const g of avatars.values()){const p=g.userData.target;if(!p)continue;const pose=state?.phase==='playing'?(p.id===room?.sessionId?motion.preview(controls(),(now-lastSent)/50):motion.remote(p.id,now)):null;
const target=pose||p;
const arc=g.userData.arc;
arc.visible=!!(p.alive&&p.shove?.windup&&state.phase==='playing');
if(arc.visible){
  arc.position.set(p.x,.075,p.z);
  arc.rotation.y=p.shove.facing;
  // The committed cone charges from amber to hot orange over its 350 ms.
  const charge=Math.max(0,Math.min(1,1-p.shove.windup/SHOVE.windup));
  arc.scale.setScalar(1+(reducedMotion.matches?0:Math.sin(now*.05)*.04));
  arc.material.opacity=.55+.4*charge;
  arc.material.color.set(charge>=.7?'#ff5b2a':charge>=.35?'#ff8a2e':'#ffb84d');
}
// Only authoritative snapshots trigger the impact. A late join sets a baseline.
// Rotor launches and pivot-surge blasts carry independent counters so telemetry
// can still distinguish real bar contacts from the final-showdown surge.
if((p.barSeq??0)!==g.userData.barSeq){
  if(g.userData.barSeq!==undefined&&p.barSeq>g.userData.barSeq&&state.elapsed-p.barTime<.42){
    audio.play('smash');
    g.userData.impact=.42;
    if(!reducedMotion.matches){
      effects.impact(p.x,p.z,p.launchX??0,p.launchZ??0,1);
    }
    if(p.id===room?.sessionId){
      shake=Math.max(shake,.34);
    }
  }
  g.userData.barSeq=p.barSeq??0;
}
if((p.pivotSeq??0)!==g.userData.pivotSeq){
  if(g.userData.pivotSeq!==undefined&&p.pivotSeq>g.userData.pivotSeq&&state.elapsed-p.barTime<.42){
    audio.play('surge');
    g.userData.impact=.5;
    if(!reducedMotion.matches){
      effects.impact(p.x,p.z,p.launchX??0,p.launchZ??0,1.35);
    }
    if(p.id===room?.sessionId){
      shake=Math.max(shake,.5);
      momentText='PIVOT BLAST!';momentUntil=state.elapsed+.9;
    }
  }
  g.userData.pivotSeq=p.pivotSeq??0;
}
g.userData.impact=Math.max(0,(g.userData.impact||0)-dt);
if(p.shove&&p.shove.hit!==g.userData.hit){
  if(g.userData.hit!==undefined&&p.shove.hit>g.userData.hit&&p.alive){
    g.userData.bump=.22;
    g.userData.hitX=p.shove.hitX??0;
    g.userData.hitZ=p.shove.hitZ??0;
    g.userData.impact=Math.max(g.userData.impact||0,.34);
    if(!reducedMotion.matches){
      effects.impact(p.x-(p.shove.hitX||0)*.28,p.z-(p.shove.hitZ||0)*.28,p.shove.hitX??0,p.shove.hitZ??0,1.1);
    }
    if(p.id===room?.sessionId){
      audio.play('bump');
      shake=Math.max(shake,.34);
    }
  }
  g.userData.hit=p.shove.hit;
}
if(g.userData.airborne&&p.grounded){
  g.userData.landing=.15;
  if(p.id===room?.sessionId)audio.play('land');
}
g.userData.airborne=!p.grounded;
g.userData.landing=Math.max(0,(g.userData.landing||0)-dt);
const hitTime=Math.min(1,(g.userData.bump||0)/.22);
const hitX=g.userData.hitX||0,hitZ=g.userData.hitZ||0;
const hitForward=hitX*Math.sin(target.angle)+hitZ*Math.cos(target.angle);
const hitSide=hitX*Math.cos(target.angle)-hitZ*Math.sin(target.angle);
const runLean=Math.min(.16,Math.hypot(p.input?.x||0,p.input?.z||0)*.15);
g.rotation.x=reducedMotion.matches?0:p.shove?.windup?-.24:runLean-hitForward*hitTime*.2;

const rescue=g.userData.rescue||0;
g.userData.rescue=Math.max(0,rescue-dt);
if(!reducedMotion.matches){
  const impact=(g.userData.bump||0)/.18;
  g.userData.tail.scale.x=.12+impact*.12;
  g.userData.tail.scale.z=.32+rescue*.75;
}
g.position.set(target.x,target.y,target.z);
if(!reducedMotion.matches&&hitTime>0)g.position.y+=Math.sin((1-hitTime)*Math.PI)*.12;
// Lock the silhouette to the committed shove direction during wind-up.
const face=state?.phase==='playing'&&p.shove?.windup?p.shove.facing:target.angle;
const turn=face-g.rotation.y;
g.rotation.y+=Math.atan2(Math.sin(turn),Math.cos(turn))*Math.min(1,dt*14);
g.rotation.z=reducedMotion.matches?0:THREE.MathUtils.damp(g.rotation.z,(p.y<-.5?.45:0)-hitSide*hitTime*.24,6,dt);g.userData.bump=Math.max(0,(g.userData.bump||0)-dt);const moving=Math.hypot(p.input?.x||0,p.input?.z||0)>.1;const bounce=p.grounded&&moving?Math.sin(now*.012)*.045:0;const stride=moving?Math.sin(now*.018)*.16:0;
const [left,right]=g.userData.feet;
g.userData.tail.rotation.x=reducedMotion.matches?0:stride*1.6;
const guard=p.shove?.guard||0;
if(p.barFlight&&!reducedMotion.matches)g.rotation.x+=Math.min(1,Math.max(0,renderTime-p.barTime)/.54)*Math.PI*2;
g.userData.body.material.emissive.set(g.userData.impact>.21?'#ff8b38':'#000000');
g.userData.tail.material.color.set(guard>0?'#64edff':'#ffad38');
left.position.z=.08+stride;
right.position.z=.08-stride;
const stretch=reducedMotion.matches?0:p.grounded?bounce-(g.userData.bump||0)*.45:Math.min(.12,Math.max(0,p.y)*.09);
const squash=reducedMotion.matches?0:g.userData.landing*.7;
const readability=(camera.aspect<.8||camera.aspect>2?1.2:1)*
  (.72+.28*THREE.MathUtils.smoothstep(state?.zone??11,2,6));
if(state?.winner===p.id&&state.phase==='result'){
  // Lift the winner into the clear area beside the standings, even after a fall.
  g.position.set(camera.aspect>1.3?2.45:0,.35,0);
  podium.position.set(g.position.x,-.85,0);
}
if(state?.winner===p.id&&state.phase==='result'&&!reducedMotion.matches){
  g.position.y+=Math.abs(Math.sin(now*.005))*.24;
  g.rotation.y=Math.sin(now*.004)*.8;
}
g.scale.set(1-stretch+squash,1+stretch-squash,1-stretch+squash).multiplyScalar(readability)}const focus=state?.players.find(p=>p.id===room?.sessionId&&p.alive) || state?.players.find(p=>p.id===watching&&p.alive)||state?.players.find(p=>p.alive);
if(focus&&watching){
  const followed=avatars.get(focus.id);
  if(followed)followed.scale.multiplyScalar(1.08);
}
if(state&&state.phase!=='preview'){
  const frame=cameraFit(state.zone,camera.aspect,camera.fov);
  if(state.phase==='result'&&state.winner){
    const awardFrame=cameraFit(2.2,camera.aspect,camera.fov);
    camera.position.set(0,awardFrame.y,awardFrame.z);
  }else camera.position.set(0,frame.y,frame.z);
  camera.lookAt(0,0,0);
}
if(reducedMotion.matches)shake=0;
if(shake>0&&!reducedMotion.matches){shake-=dt;camera.position.x+=(Math.random()-.5)*shake}if(renderer){
  placeLabels();
  renderer.render(scene,camera);
}}requestAnimationFrame(loop);
// Keep the full canvas below the measured HUD, including wrapped mobile cues.
function frameLobby(){
  const wide=innerWidth>=950;
  const reach=Math.max(28,27/Math.max(.45,innerWidth/innerHeight));
  camera.position.set(0,wide?16:reach*.73,wide?24:reach*.72);
  camera.lookAt(wide?-6.4:0,0,0);
}
function sizeArena(){
  lobbyDirty=true;
  if(!renderer)return;
  const {width,height}=renderer.domElement.getBoundingClientRect();
  if(!width||!height)return;
  if(!state||state.phase==='preview')frameLobby();
  camera.aspect=arenaAspect(width,height);
  camera.updateProjectionMatrix();
  renderer.setSize(width,height,false);
}
const arenaObserver=new ResizeObserver(sizeArena);
if(renderer)arenaObserver.observe(renderer.domElement);
addEventListener('resize',sizeArena);
sizeArena();

// Project labels only after the camera settles. Keep names upright and skip
// a remote label when no lane is free. The local survivor has first choice.
const bodyRects=Array.from({length:6},()=>({x:0,top:0,bottom:0,radius:0}));
const labelPoint=new THREE.Vector3();
const lanes=Array.from({length:6},()=>({x:0,y:0}));
function placeLabels(){
  if(!avatars.size)return;
  camera.updateMatrixWorld();
  const width=renderer.domElement.clientWidth,height=renderer.domElement.clientHeight;
  const span=Math.min(width*.23,86);
  const unit=2*Math.tan(camera.fov*Math.PI/360)/height;
  let count=0,bodies=0;
  // Reserve the projected head and torso too, not just the other nameplates.
  for(const g of avatars.values()){
    if(!g.visible||!g.userData.target?.alive)continue;
    const rect=bodyRects[bodies++];
    labelPoint.copy(g.position);
    labelPoint.y+=2.38*g.scale.y;
    labelPoint.project(camera);
    rect.x=(labelPoint.x+1)*width/2;
    rect.top=(1-labelPoint.y)*height/2-3;
    labelPoint.copy(g.position).project(camera);
    rect.bottom=(1-labelPoint.y)*height/2;
    rect.radius=Math.max(9,(rect.bottom-rect.top)*.5);
  }
  function place(g){
    const tag=g.userData.label;
    const player=g.userData.target;
    tag.visible=false;
    if(!g.visible||!player?.alive||state?.phase==='result')return;
    labelPoint.copy(g.position);
    labelPoint.y+=2.45*g.scale.y;
    const depth=-labelPoint.applyMatrix4(camera.matrixWorldInverse).z;
    labelPoint.applyMatrix4(camera.projectionMatrix);
    const x=Math.max(span/2,Math.min(width-span/2,(labelPoint.x+1)*width/2));
    labelPoint.x=2*x/width-1;
    let y=(1-labelPoint.y)*height/2-8;
    for(let i=0;i<bodies+count;i++){
      const body=i<bodies;
      const item=body?bodyRects[i]:lanes[i-bodies];
      const top=body?item.top:item.y-11;
      const bottom=body?item.bottom:item.y+11;
      if(Math.abs(x-item.x)<span/2+(body?item.radius:span/2)&&y+11>top&&y-11<bottom){
        y=top-11;
        i=-1;
      }
    }
    if(y<12||count===lanes.length)return;
    const lane=lanes[count++];
    lane.x=x;lane.y=y;
    const scale=span*depth*unit;
    tag.scale.set(scale,scale*.25,1);
    labelPoint.y=1-2*y/height;
    tag.position.copy(labelPoint.unproject(camera));
    tag.visible=true;
  }
  const tracked=avatars.get(watching||room?.sessionId);
  if(tracked)place(tracked);
  for(const g of avatars.values())if(g!==tracked)place(g);
}
