import { BAR, ROUND, ROTOR, duelSurge, nextRotorStart, rotorWarning, sweepOffset } from './round.js';
import { clipGround } from './presentation.js';
import * as THREE from 'three';

export function hazardView(scene) {
  function mesh(geometry,color) {
    const object=new THREE.Mesh(geometry,new THREE.MeshStandardMaterial({color}));
    scene.add(object);
    object.visible=false;
    return object;
  }
  const rotor=mesh(new THREE.BoxGeometry(BAR.halfLength*2,.25,BAR.halfWidth*2),'#ea5038');
  // The gold outline tracks the next half-second of the actual sweep.
  // The actual collision strip remains red. Amber projects both arms ahead.
  const pathMaterial=new THREE.MeshBasicMaterial({color:'#ffdf44',transparent:true,
    opacity:.32,side:THREE.DoubleSide,depthWrite:false});
  const wedge=new THREE.RingGeometry(.05,5,36,1,0,.49);
  const path=new THREE.Mesh(wedge,pathMaterial);
  path.rotation.x=-Math.PI/2;
  const opposite=path.clone();
  scene.add(path,opposite);
  const raft=mesh(new THREE.BoxGeometry(2.9,.26,1.3),'#ab6938');
  const radius={value:11};
  clipGround(raft.material,radius);
  const wave=mesh(new THREE.CylinderGeometry(.87,.87,22,12),'#38dcef');
  wave.rotation.z=Math.PI/2;
  const rocks=Array.from({length:4},()=>mesh(new THREE.DodecahedronGeometry(.8),'#514653'));
  const quakeRings=Array.from({length:3},(_,i)=>{
    const ring=mesh(new THREE.RingGeometry(.45+i*.45,.58+i*.45,48),'#f3d16b');
    ring.rotation.x=-Math.PI/2;
    ring.material.transparent=true;
    ring.material.opacity=.8-i*.18;
    return ring;
  });
  // The final-showdown pivot surge telegraphs on the center square itself.
  const surgeOuter=mesh(new THREE.RingGeometry(.78,1.02,48),'#ffcf5a');
  const surgeInner=mesh(new THREE.RingGeometry(.18,.29,32),'#ffcf5a');
  for(const ring of [surgeOuter,surgeInner]){ring.rotation.x=-Math.PI/2;ring.material.transparent=true;ring.material.depthWrite=false;}
  const wind=mesh(new THREE.BoxGeometry(1,.035,.06),'#edffff');
  const gusts=Array.from({length:12},()=>wind.clone());
  scene.add(...gusts);
  const zoneShadow=new THREE.CircleGeometry(.52,16);
  const shade=new THREE.MeshBasicMaterial({color:'#102936',transparent:true,opacity:.32,depthWrite:false});
  return function draw(state,avatars) {
    const {elapsed,zone,hazard,tiles,phase}=state;
    const playing=phase==='playing';
    const cycle=(elapsed-ROUND.island)%ROUND.interval;
    const duel=elapsed>=ROUND.island&&cycle<ROTOR.finalDelay;
    const surgeAvailable=tiles.some(tile=>tile.status==='solid'&&Math.hypot(tile.x,tile.z)>1.5&&Math.hypot(tile.x,tile.z)<zone);
    const surge=elapsed>=ROUND.island&&elapsed<ROUND.continuous&&surgeAvailable?duelSurge(elapsed):null;
    const surgeOn=playing&&!!surge&&state.finalIslandCollapseStarted!==false&&(surge.warning||surge.active);
    for(const [ring,radius] of [[surgeOuter,1],[surgeInner,.34]]){
      ring.visible=surgeOn;
      if(!ring.visible)continue;
      ring.material.color.set(surge.active?'#ff5a3c':'#ffcf5a');
      ring.material.opacity=(surge.active?.9:.62)+.2*Math.sin(elapsed*18);
      ring.position.set(0,.15+(surge.active?.035:0),0);
      const pulse=surge.active?1.06+.12*Math.sin(elapsed*26):.78+.12*Math.sin(elapsed*7);
      ring.scale.setScalar(pulse/radius);
    }
    const warm=rotorWarning(elapsed);
    const warmRemaining=warm?Math.max(1,Math.ceil(nextRotorStart(elapsed)-elapsed)):0;
    rotor.visible=playing&&(state.rotating||warm||duel);
    rotor.material.color.set(state.rotating ? '#ea5038' : '#ffcc66');
    const offset=sweepOffset(elapsed);
    rotor.position.set(-Math.sin(state.sweep)*offset,.17,Math.cos(state.sweep)*offset);
    rotor.rotation.y=-state.sweep;
    path.visible=opposite.visible=rotor.visible;
    path.position.copy(rotor.position);
    path.position.y=.044;
    path.rotation.z=state.sweep;
    opposite.rotation.z=state.sweep+Math.PI;
    opposite.position.copy(path.position);
    path.scale.setScalar(Math.min(5,zone)/5);
    opposite.scale.copy(path.scale);
    rotor.scale.x=Math.min(BAR.halfLength,zone)/BAR.halfLength;
    radius.value=zone;raft.visible=playing&&!state.finalIslandCollapseStarted;
    raft.position.set(state.bridge,-.13,0);
    const remaining=hazard ? hazard.start-elapsed : 0;
    wave.visible=hazard?.kind==='wave' && remaining>-.5;
    if(wave.visible){
      const edge=Math.max(...tiles.filter(t=>hazard.targets.includes(t.id)).map(t=>t.z*hazard.direction));
      wave.position.set(0,-.55,hazard.direction*(edge+remaining*2));
    }
    rocks.forEach((rock,i)=>{
      const tile=tiles.find(t=>t.id===hazard?.targets[i]);
      rock.visible=hazard?.kind==='rocks' && !!tile && remaining>-.3;
      if(rock.visible) rock.position.set(tile.x,Math.min(6,remaining*8),tile.z);
    });
    const quakeTiles=tiles.filter(tile=>hazard?.targets.includes(tile.id));
    const quakeCenter=quakeTiles.length?quakeTiles.reduce((point,tile)=>({x:point.x+tile.x/quakeTiles.length,z:point.z+tile.z/quakeTiles.length}),{x:0,z:0}):{x:0,z:0};
    quakeRings.forEach((ring,i)=>{
      ring.visible=hazard?.kind==='quake'&&remaining>-.3;
      if(ring.visible){ring.position.set(quakeCenter.x,-.42+i*.015,quakeCenter.z);const pulse=1+Math.max(0,ROUND.warning-remaining)*.18+i*.5;ring.scale.setScalar(pulse);}
    });
    gusts.forEach((line,i)=>{
      line.visible=hazard?.kind==='wind';
      if(line.visible) line.position.set(hazard.direction*((elapsed*12+i*3)%20-10),1,i*1.6-9);
    });
    for(const avatar of avatars.values()){
      const p=avatar.userData.target;
      if(!avatar.userData.shadow){
        const shadow=new THREE.Mesh(zoneShadow,shade);
        shadow.rotation.x=-Math.PI/2;
        scene.add(shadow);
        avatar.userData.shadow=shadow;
      }
      const shadow=avatar.userData.shadow;
      shadow.visible=p.alive && p.y>=0;
      shadow.position.set(p.x,.025,p.z);
      shadow.scale.setScalar(1/(1+Math.max(0,p.y)*.4));
    }
    if(!playing) return '';
    if(!hazard&&elapsed<ROUND.firstCrack)return 'MOVE · FIRST CRACKS IN '+Math.ceil(ROUND.firstCrack-elapsed);
    if(!hazard&&elapsed<ROUND.firstCrack+ROUND.warning&&state.tiles.some(t=>t.status==='warning'))
      return 'LEAVE CRACKS · SINKING IN '+Math.ceil(ROUND.firstCrack+ROUND.warning-elapsed);
    if(!hazard&&elapsed>=ROUND.cape&&elapsed<ROUND.cape+ROUND.warning&&tiles.some(t=>t.status==='warning'))
      return 'RIFT · CROSS OR JUMP IN '+Math.ceil(ROUND.cape+ROUND.warning-elapsed);
    const split=tiles.find(t=>t.status==='warning'&&Math.abs(t.x)===2&&Math.abs(t.z)<=2);
    if(split&&elapsed<ROUND.sudden){
      return 'RIFT · JUMP OR CHANGE BANK IN '+Math.ceil(split.deadline-elapsed)+(warm?' · BAR IN '+warmRemaining:'');
    }
    if(!hazard&&elapsed<ROUND.opening)return 'GET CLEAR · NEXT HAZARD IN '+Math.ceil(ROUND.opening-elapsed);
    const connected=state.fractures?.find(fracture=>
      fracture.deadline>elapsed&&fracture.tiles.length>1&&
      fracture.tiles.some(id=>tiles.some(tile=>tile.id===id&&tile.status==='warning')));
    if(!hazard&&connected){
      return 'LANDMASS FRACTURE · '+connected.tiles.length+' TILES · SINK IN '+Math.ceil(connected.deadline-elapsed);
    }
    if(hazard){
      const cue=hazard.kind==='wind' ? (hazard.direction>0?'WIND →':'← WIND') :
        hazard.kind==='wave'?'TIDAL WAVE · LEAVE ORANGE TILES':
        hazard.kind==='quake'?'GROUND QUAKE · LEAVE GOLD TILES':'FALLING ROCKS · LEAVE ORANGE TILES';
      let text=remaining>0?cue+' · '+Math.ceil(remaining):hazard.kind==='wind'?cue+' · PUSH BACK':'SURVIVE THE COLLAPSE';
      if(warm)text+=' · BAR IN '+warmRemaining;
      else if(state.rotating)text+=' · DODGE BAR';
      return text;
    }
    if(state.finalIslandCollapseStarted){
      if(surge?.active)return 'PIVOT SURGE · LEAVE CENTER';
      if(surge?.warning)return 'PIVOT SURGE · LEAVE CENTER IN '+Math.ceil(surge.remaining);
      if(elapsed>=ROUND.continuous)return 'POWER BAR · JUMP OR DODGE';
      if(elapsed>=ROUND.power)return 'POWER BAR IN '+Math.ceil(ROUND.continuous-elapsed);
      if(cycle<ROTOR.finalDelay)return 'LEAVE CRACKS · BAR IN '+Math.ceil(ROTOR.finalDelay-cycle);
      return state.rotating?'JUMP THE RED BAR':'CRACKS SINK · MOVE TO GREEN';
    }
    if(warm)return 'BAR STARTS IN '+warmRemaining;
    if(state.rotating)return 'JUMP THE RED BAR';
    if(elapsed>=ROUND.sudden)return 'SUDDEN DEATH · REACH THE CENTER';
    return 'SURVIVE THE COLLAPSE';
  };
}
