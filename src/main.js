import * as THREE from 'three';
import './style.css';

const root=document.querySelector('#game');
root.innerHTML=`
 <div class="hud">
  <div class="top"><div><div class="brand">CHAOS<span> ISLAND</span></div><div class="eyebrow">LAST ONE STANDING</div></div>
   <div class="stats"><div class="pill">SURVIVORS <b id="survivors">1</b>/6</div><div class="pill">TIME <b id="clock">03:00</b></div></div>
  </div>
  <div class="bottom"><div><div class="status" id="phase">THE ISLAND IS YOURS. FOR NOW.</div><div class="hint">WASD / ARROWS to move · SPACE to jump<br>Stay inside the safe zone. Trust nobody.</div></div><div class="pill">ROUND 01</div></div>
 </div>
 <div class="panel" id="lobby"><div class="eyebrow">A VERY BAD PLACE TO MAKE FRIENDS</div><h1>CHAOS<br><em>ISLAND</em></h1><p>The island is shrinking. The ground is getting weird. Be the last one standing.</p><div class="actions"><button class="btn" id="solo">PLAY QUICK MATCH</button><button class="btn secondary" id="host">CREATE PRIVATE ROOM</button><input class="field hidden" id="roomcode" maxlength="8" placeholder="ENTER ROOM CODE"><button class="btn secondary hidden" id="join">JOIN ROOM</button><div class="eyebrow">PROTOTYPE · 1–6 PLAYERS</div></div></div>
 <div class="panel hidden" id="result"><div class="eyebrow">ROUND COMPLETE</div><h1 id="resultTitle">YOU<br><em>SURVIVED</em></h1><p id="resultText">The island remembers.</p><button class="btn" id="again">PLAY AGAIN</button></div>
 <div class="mobile-controls"><div class="stick" id="stick"></div><button class="jump" id="jump">JUMP</button></div>
`;

const scene=new THREE.Scene();scene.background=new THREE.Color('#91c9c3');scene.fog=new THREE.Fog('#91c9c3',28,75);
const camera=new THREE.PerspectiveCamera(48,innerWidth/innerHeight,.1,150);camera.position.set(0,20,27);
const renderer=new THREE.WebGLRenderer({antialias:true,powerPreference:'high-performance'});renderer.setPixelRatio(Math.min(devicePixelRatio,1.7));renderer.setSize(innerWidth,innerHeight);renderer.shadowMap.enabled=true;renderer.shadowMap.type=THREE.PCFSoftShadowMap;renderer.toneMapping=THREE.ACESFilmicToneMapping;renderer.toneMappingExposure=1.15;root.prepend(renderer.domElement);
scene.add(new THREE.HemisphereLight('#d9fff0','#315b50',2.1));const sun=new THREE.DirectionalLight('#fff0c7',3.2);sun.position.set(-12,22,10);sun.castShadow=true;sun.shadow.mapSize.set(1024,1024);scene.add(sun);
const mat=(c,r=.8)=>new THREE.MeshStandardMaterial({color:c,roughness:r});
const sand=mat('#e6c982'),grass=mat('#68a86e'),deep=mat('#286c68'),rock=mat('#647d78'),leaf=mat('#236b54'),trunk=mat('#79563a'),white=mat('#f3eee0');
const island=new THREE.Group();scene.add(island);
const land=new THREE.Mesh(new THREE.CylinderGeometry(11,12,1.5,64,5),grass);land.position.y=-.8;land.receiveShadow=true;land.castShadow=true;island.add(land);
const shore=new THREE.Mesh(new THREE.CylinderGeometry(11.25,12.2,1.1,64),sand);shore.position.y=-1.05;island.add(shore);
const water=new THREE.Mesh(new THREE.CircleGeometry(80,80),mat('#3b9c9b',.3));water.rotation.x=-Math.PI/2;water.position.y=-1.8;scene.add(water);
const deco=new THREE.Group();scene.add(deco);
function tree(x,z,s=1){const g=new THREE.Group();const t=new THREE.Mesh(new THREE.CylinderGeometry(.13*s,.2*s,1.25*s,7),trunk);t.position.y=.2*s;t.castShadow=true;g.add(t);for(let i=0;i<3;i++){const f=new THREE.Mesh(new THREE.ConeGeometry((.85-i*.13)*s,1.35*s,7),leaf);f.position.y=(.9+i*.48)*s;f.castShadow=true;g.add(f)}g.position.set(x,0,z);deco.add(g)}
for(let i=0;i<18;i++){const a=i/18*Math.PI*2,r=8.5+Math.sin(i*8)*.8;tree(Math.cos(a)*r,Math.sin(a)*r,.7+((i*7)%5)*.09)}
for(let i=0;i<9;i++){const a=i*2.4,r=4+((i*13)%3);const b=new THREE.Mesh(new THREE.DodecahedronGeometry(.45+((i%3)*.2),0),rock);b.position.set(Math.cos(a)*r,.05,Math.sin(a)*r);b.castShadow=true;deco.add(b)}
const platform=new THREE.Mesh(new THREE.CylinderGeometry(2.4,2.7,.35,32),deep);platform.position.set(0,-.05,0);platform.castShadow=true;island.add(platform);
const ring=new THREE.Mesh(new THREE.TorusGeometry(11.2,.09,8,100),new THREE.MeshBasicMaterial({color:'#d7fa82'}));ring.rotation.x=Math.PI/2;ring.position.y=.05;scene.add(ring);
const avatars=[];const colors=['#ff765e','#f4c95d','#68d6cb','#b69aff','#ff8fc5','#a8e36a'];
function avatar(name,color,index){const g=new THREE.Group();const body=new THREE.Mesh(new THREE.CapsuleGeometry(.42,.65,4,8),mat(color,.45));body.position.y=.65;body.castShadow=true;g.add(body);const head=new THREE.Mesh(new THREE.SphereGeometry(.31,16,12),mat('#f0c7a2'));head.position.y=1.42;head.castShadow=true;g.add(head);const visor=new THREE.Mesh(new THREE.BoxGeometry(.48,.12,.12),mat('#17333a'));visor.position.set(0,1.48,.27);g.add(visor);const shadow=new THREE.Mesh(new THREE.CircleGeometry(.5,16),new THREE.MeshBasicMaterial({color:'#173a36',transparent:true,opacity:.25}));shadow.rotation.x=-Math.PI/2;shadow.position.y=.02;g.add(shadow);g.position.set(Math.cos(index*1.7)*3,0,Math.sin(index*1.7)*3);scene.add(g);return {name,color,index,mesh:g,vel:new THREE.Vector3(),alive:true,remote:false}}
let me=avatar('YOU',colors[0],0);avatars.push(me);
let playing=false,elapsed=0,zone=11,room=null,peer=null,connections=[],hostMode=false;
const keys={};let joy={x:0,y:0};let jumpQueued=false;
addEventListener('keydown',e=>{keys[e.key.toLowerCase()]=true;if(e.code==='Space'){e.preventDefault();jumpQueued=true}});addEventListener('keyup',e=>keys[e.key.toLowerCase()]=false);
document.querySelector('#jump').addEventListener('pointerdown',()=>jumpQueued=true);
const stick=document.querySelector('#stick');stick.addEventListener('pointerdown',e=>{stick.setPointerCapture(e.pointerId);moveStick(e)});stick.addEventListener('pointermove',e=>{if(e.buttons)moveStick(e)});stick.addEventListener('pointerup',()=>joy={x:0,y:0});function moveStick(e){const r=stick.getBoundingClientRect(),x=e.clientX-(r.left+r.width/2),y=e.clientY-(r.top+r.height/2),m=Math.max(1,Math.hypot(x,y));joy={x:x/m*Math.min(1,m/48),y:y/m*Math.min(1,m/48)}}
function start(){document.querySelector('#lobby').classList.add('hidden');playing=true;elapsed=0;document.querySelector('#phase').textContent='SURVIVE THE COLLAPSE';}
document.querySelector('#solo').onclick=()=>start();
document.querySelector('#host').onclick=()=>{hostMode=true;const code=Math.random().toString(36).slice(2,7).toUpperCase();document.querySelector('#roomcode').classList.remove('hidden');document.querySelector('#roomcode').value=code;document.querySelector('#join').classList.remove('hidden');document.querySelector('#host').textContent='ROOM CODE READY';document.querySelector('#phase').textContent='SHARE YOUR CODE: '+code;start()};
document.querySelector('#join').onclick=()=>{const code=document.querySelector('#roomcode').value.trim().toUpperCase();if(code){document.querySelector('#phase').textContent='ROOM '+code+' · NETWORK PLAY COMING ONLINE';start()}};
document.querySelector('#again').onclick=()=>{document.querySelector('#result').classList.add('hidden');me.mesh.position.set(0,0,0);me.alive=true;zone=11;ring.scale.setScalar(1);start()};
function finish(win){playing=false;document.querySelector('#resultTitle').innerHTML=win?'YOU<br><em>SURVIVED</em>':'YOU<br><em>FELL OFF</em>';document.querySelector('#resultText').textContent=win?'The island has chosen. For now.':'The island sends its regards.';document.querySelector('#result').classList.remove('hidden')}
function update(dt){if(!playing)return;elapsed+=dt;const left=Math.max(0,180-elapsed);document.querySelector('#clock').textContent=Math.floor(left/60).toString().padStart(2,'0')+':'+Math.floor(left%60).toString().padStart(2,'0');const p=Math.min(1,elapsed/165);zone=11-p*8.6;ring.scale.setScalar(zone/11);ring.position.y=.08+Math.sin(elapsed*3)*.04;const phase=elapsed<35?'THE ISLAND IS WAKING UP':elapsed<95?'THE SHORELINE IS CRUMBLING':elapsed<145?'GET TO THE CENTER':'FINAL SHOWDOWN';document.querySelector('#phase').textContent=phase;
 const x=(keys.d||keys.arrowright?1:0)-(keys.a||keys.arrowleft?1:0)+joy.x,z=(keys.s||keys.arrowdown?1:0)-(keys.w||keys.arrowup?1:0)+joy.y;const v=new THREE.Vector3(x,0,z);if(v.length()>1)v.normalize();me.vel.x=THREE.MathUtils.damp(me.vel.x,v.x*7,8,dt);me.vel.z=THREE.MathUtils.damp(me.vel.z,v.z*7,8,dt);me.mesh.position.x+=me.vel.x*dt;me.mesh.position.z+=me.vel.z*dt;if(jumpQueued&&me.mesh.position.y<.03){me.vel.y=7.5}jumpQueued=false;me.vel.y-=18*dt;me.mesh.position.y=Math.max(0,me.mesh.position.y+me.vel.y*dt);if(me.mesh.position.y===0)me.vel.y=0;if(v.lengthSq()>.02)me.mesh.rotation.y=Math.atan2(v.x,v.z);if(Math.hypot(me.mesh.position.x,me.mesh.position.z)>zone){me.mesh.position.y-=dt*2.8;if(me.mesh.position.y< -2)finish(false)}if(left<=0)finish(true);
 const target=new THREE.Vector3(me.mesh.position.x,0,me.mesh.position.z);camera.position.x=THREE.MathUtils.damp(camera.position.x,target.x,2,dt);camera.position.z=THREE.MathUtils.damp(camera.position.z,27,2,dt);camera.lookAt(target.x,0,target.z);
 // Cosmetic island pulse makes the world feel alive.
 island.rotation.y=Math.sin(elapsed*.12)*.025;
}
let last=performance.now();function loop(now){requestAnimationFrame(loop);const dt=Math.min(.04,(now-last)/1000);last=now;update(dt);renderer.render(scene,camera)}requestAnimationFrame(loop);
addEventListener('resize',()=>{camera.aspect=innerWidth/innerHeight;camera.updateProjectionMatrix();renderer.setSize(innerWidth,innerHeight);renderer.setPixelRatio(Math.min(devicePixelRatio,1.7))});
