import { BAR, DUEL, ROUND, duelSurge, rotorActive, sweepOffset, sweepAngle } from '../src/round.js';
export const STEP = 1 / 20;
export const SUDDEN_DEATH_START = ROUND.sudden;
export const FINAL_ZONE_RADIUS = 2.2;
export const FINAL_PLATFORM_RADIUS = 2.01;
export const JUMP_HORIZONTAL_REACH = 4.8;
export function getSafeZoneRadius(elapsed:number) {
  if(elapsed>=ROUND.island)return FINAL_ZONE_RADIUS;
  // Pulses trade a fast crossing for a respite. The sinusoid's maximum
  // slope stays below the base rate so the ring cannot reopen a lost edge.
  const fraction=elapsed/ROUND.island;
  const pulse=Math.sin(Math.PI*6*fraction);
  return 11-(11-FINAL_ZONE_RADIUS)*fraction-.38*pulse;

}
export const COLORS = ['#ff765e','#f4c95d','#68d6cb','#b69aff','#ff8fc5','#a8e36a'];
// Committed directional shove: readable 350 ms wind-up, one decaying burst
// whose four steps total 1.12 units, steering that bends the slide, a short
// pair guard against chain hits and a long attacker cooldown. All values are
// authoritative and shared through snapshots; nothing here is random.
export const SHOVE = Object.freeze({
  windup: 7, cooldown: 2.6, guard: 1.35, reach: 2.25, cone: .68,
  knock: Object.freeze([.44, .32, .22, .14]), steer: .6
});
type Shove = {
  windup:number; cooldown:number; facing:number; guard:number;
  dx:number; dz:number; hit:number; queued:boolean; attempts:number; hits:number; dodges:number;
  hitX:number; hitZ:number; knock:number;
};
function freshShove():Shove {
  return {windup:0,cooldown:0,facing:0,guard:0,dx:0,dz:0,hit:0,attempts:0,hits:0,dodges:0,queued:false,hitX:0,hitZ:0,knock:0};
}
type Flight={barSource?:'rotor'|'pivot';barSeq?:number; pivotSeq?:number; launchX?:number; launchZ?:number; protectedUntil?:number; barFlight?:boolean; barTime?:number; nearMissSeq?:number; nearMissGuard?:number; clutchSeq?:number;};
export type Player = Flight & { shove:Shove; fallCause?:string; ack:number; reason:string; id:string; name:string; color:string; x:number; y:number; z:number; vy:number; angle:number; alive:boolean; connected:boolean; grounded:boolean; eliminatedAt:number; coyoteTime:number; jumpBuffer:number; coyoteJump:boolean; jumpSeq:number; bumpCooldown:number; bumpSeq:number; input:{x:number; z:number; jump:boolean}; ready:boolean };
export type Tile = { id:string; x:number; z:number; status:'solid'|'warning'|'gone'; deadline:number; section?:string };
export type Fracture = { id:string; x:number; z:number; tiles:string[]; deadline:number; start:number; radius:number };
export type HazardKind = 'wave'|'rocks'|'wind'|'quake';
export type Phase = 'lobby'|'countdown'|'playing'|'result';
type Surface = {at?:number;tiles:Tile[],bridge:number,finalIslandCollapseStarted:boolean,zone:number,sweep:number,rotating:boolean};
export function movePlayer(p:Player,world:Surface,oldBridge:number,gust:number,dt=STEP){
    const tiles=world.tiles;
    const onDeck=!world.finalIslandCollapseStarted&&Math.abs(p.x-oldBridge)<=1.45&&Math.abs(p.z)<=.65;
    if(p.grounded && onDeck && !tiles.some(t=>t.status!=='gone' && (!world.at||!t.deadline||t.deadline>world.at+1e-8)&& Math.abs(t.x-p.x)<=1 && Math.abs(t.z-p.z)<=1)){
      p.x+=world.bridge-oldBridge;
    }
    const input=p.input;
    if(!p.grounded)p.coyoteTime=Math.max(0,p.coyoteTime-dt);
    else p.coyoteTime=.12;
    p.coyoteJump=false;
    // Keep full control during a shove slide, but make momentum stronger than
    // a walking counter-step for its brief duration. A jump cancels the rest.
    const inShove=p.grounded&&!!p.shove&&(p.shove.dx!==0||p.shove.dz!==0);
    const steering=p.barFlight ? .47 : inShove ? SHOVE.steer : 1;
    p.x+=(input.x*6*steering+gust*(p.grounded?1:1.35)+(p.barFlight?p.launchX??0:0))*dt;
    p.z+=(input.z*6*steering+(p.barFlight?p.launchZ??0:0))*dt;
    if(p.barFlight){
      const decay=Math.pow(.83,dt/STEP);
      p.launchX=(p.barFlight?p.launchX??0:0)*decay;
      p.launchZ=(p.barFlight?p.launchZ??0:0)*decay;
    }
    if(input.x||input.z)p.angle=Math.atan2(input.x,input.z);
    const wantsJump=input.jump||p.jumpBuffer>0;
    if(wantsJump&&(p.grounded||p.coyoteTime>0)){
      p.coyoteJump=!p.grounded;
      p.jumpSeq++;
      p.vy=gust?6.8:7.5;
      p.grounded=false;
      p.coyoteTime=0;
      p.jumpBuffer=0;
    }else if(p.jumpBuffer>0)p.jumpBuffer=Math.max(0,p.jumpBuffer-dt);
    input.jump=false;
    p.vy-=18*dt;
    const previous=p.y;
    p.y+=p.vy*dt;
    const along=p.x*Math.cos(world.sweep)+p.z*Math.sin(world.sweep);
    const across=p.z*Math.cos(world.sweep)-p.x*Math.sin(world.sweep)-sweepOffset(world.at??0);
    const now=world.at??0;
    if(world.rotating && p.grounded && previous===0 && now>=(p.protectedUntil??0)
       && Math.abs(along)<Math.min(BAR.halfLength,world.zone) && Math.abs(across)<BAR.halfWidth){
      // Tangential speed changes sign on opposite arms. Near the pivot
      // choose the side already occupied rather than choosing a player.
      const side=Math.sign(along)||Math.sign(across)||1;
      const power=Math.max(0,Math.min(1,(now-ROUND.pressure)/(ROUND.power-ROUND.pressure)));
      const speed=(10.2+2.1*power)*side;
      p.launchX=-Math.sin(world.sweep)*speed;
      p.launchZ=Math.cos(world.sweep)*speed;
      p.vy=4.8+1.25*power;
      p.y=p.vy*dt;
      // Preserve remaining drift from a committed shove without a second launch.
      if(p.shove?.guard>=1.2){
        p.launchX+=p.shove.dx/STEP*.32;
        p.launchZ+=p.shove.dz/STEP*.32;
      }
      p.grounded=false;
      p.coyoteTime=0;
      p.barFlight=true;
      p.barSeq=(p.barSeq??0)+1;
      p.barSource='rotor';
      p.barTime=now;
      p.protectedUntil=now+BAR.guard;
    }
    // The final pivot surge sweeps the whole center square, including a
    // held-jump camper, onto an available outer tile. Leaving the square during
    // the 1.5 s warning is the primary dodge; the assisted arc, deterministic
    // target and guard make the launch steerable and fair. When no outer tile
    // can hold a landing the center is the only refuge and the surge is inert.
    const surge=duelSurge(now);
    if(world.finalIslandCollapseStarted&&surge.active&&!p.barFlight&&
       now>=(p.protectedUntil??0)&&Math.abs(p.x)<=1&&Math.abs(p.z)<=1){
      // Only solid outer tiles are valid blast destinations. A warning tile is
      // not presented as safe ground, and once no solid outer tile remains the
      // surge stays silent rather than forcing an unavoidable move.
      const outer=world.tiles.filter(tile=>tile.status==='solid'&&Math.hypot(tile.x,tile.z)>1.5&&
        Math.hypot(tile.x,tile.z)<world.zone);
      if(outer.length){
        const id=p.id??'';
        let hash=0;for(let i=0;i<id.length;i++)hash=(Math.imul(hash,31)+id.charCodeAt(i))>>>0;
        outer.sort((a,b)=>{
          const da=Math.abs(a.x-p.x)+Math.abs(a.z-p.z),db=Math.abs(b.x-p.x)+Math.abs(b.z-p.z);
          if(Math.abs(da-db)>1e-9)return da-db;
          const ia=(Math.round(a.x/2)*2+Math.round(a.z/2)+4)%4;
          const ib=(Math.round(b.x/2)*2+Math.round(b.z/2)+4)%4;
          return ((ia+hash)%4)-((ib+hash)%4)||a.id.localeCompare(b.id);
        });
        const target=outer[0];
        const dx=target.x-p.x,dz=target.z-p.z;
        const distance=Math.hypot(dx,dz);
        // Horizontal reach of a 4.6 launch arc under the shared 20 Hz flight
        // integration and 0.83 per-tick decay. Aim the assisted arc at the
        // centre of the chosen outer tile; steering still bends the flight.
        const travel=.25;
        const speed=distance/travel;
        p.launchX=dx/distance*speed;
        p.launchZ=dz/distance*speed;
        p.vy=4.6;
        if(p.y<=0)p.y=p.vy*dt;
        p.grounded=false;
        p.coyoteTime=0;
        p.barFlight=true;
        p.pivotSeq=(p.pivotSeq??0)+1;
        p.barSource='pivot';
        p.barTime=now;
        p.protectedUntil=now+DUEL.duration;
      }
    }
    // A timed jump over the live bar is a near miss. This is a cosmetic
    // authoritative counter, never a movement or scoring bonus.
    if(world.rotating&&!p.barFlight&&!p.grounded&&now>=(p.protectedUntil??0)&&
       now>=(p.nearMissGuard??0)&&p.y>=0&&p.y<1.8&&
       Math.abs(along)<Math.min(BAR.halfLength,world.zone)&&Math.abs(across)<BAR.halfWidth+.38){
      p.nearMissSeq=(p.nearMissSeq??0)+1;
      p.nearMissGuard=now+.65;
    }
    const deck=!world.finalIslandCollapseStarted&&Math.abs(p.x-world.bridge)<=1.45&&Math.abs(p.z)<=.65;
    const ground=Math.hypot(p.x,p.z)<=world.zone&&(deck||tiles.some(t=>t.status!=='gone'&&
      (!world.at||!t.deadline||t.deadline>world.at+1e-8)&&Math.abs(t.x-p.x)<=1&&Math.abs(t.z-p.z)<=1));
    if(ground&&previous>=0&&p.y<=0&&p.vy<=0){
      if(!p.grounded){
        const tileUnder=tiles.find(tile=>tile.status!=='gone'&&
          (!world.at||!tile.deadline||tile.deadline>world.at+1e-8)&&
          Math.abs(tile.x-p.x)<=1&&Math.abs(tile.z-p.z)<=1);
        const margin=world.zone-Math.hypot(p.x,p.z);
        if(p.barFlight||tileUnder?.status==='warning'||margin<.55){
          p.clutchSeq=(p.clutchSeq??0)+1;
        }
      }
      p.y=0;p.vy=0;p.grounded=true;p.coyoteTime=.12;
    }else if(!ground){
      if(p.grounded)p.coyoteTime=.12;
      p.grounded=false;
    }
    if(p.grounded){
      p.barFlight=false;
      p.launchX=p.launchZ=0;
    }
}
const FRACTURES=[
    [ROUND.cape,['2,-1','1,-1','1,0','1,1','1,2','1,3']],
    [19,['-1,-1','-1,0','-1,1','-1,2']],
    [32,['0,-2','0,2']],
    [44,['-2,0','2,0']]
    ] as const;

export class Game {
  standings:Player[]=[];
  departed:Player[]=[];
  players = new Map<string,Player>(); tiles:Tile[] = []; phase:Phase='lobby'; elapsed=0; countdown=0; zone=11; winner=''; resultReason=''; collapseClock=0;
  finalIslandOrder:string[]=[]; finalIslandIndex=0; finalIslandNextWarning:number=ROUND.island; finalIslandCollapseStarted=false; finalIslandExhausted=false;
  fractures:Fracture[]=[]; private fractureSeq=0; private warningBatch:Tile[]|null=null;
  // Horizontal flight is integral to simulation, not an extra renderer step.
  get suddenDeath(){return this.elapsed>=SUDDEN_DEATH_START;}
  isFinalPlatformTile(tile:Tile){return Math.hypot(tile.x,tile.z)<=FINAL_PLATFORM_RADIUS;}
  reachableTilesFrom(x:number,z:number,maxDistance=JUMP_HORIZONTAL_REACH){
    const from={x,z,y:0,vy:0,grounded:true};
    return this.tiles.filter(tile=>{
      if(Math.hypot(tile.x-x,tile.z-z)>maxDistance||!safe(this,tile,this.elapsed))return false;
      const landing=leg(this,from,tile,false)||leg(this,from,tile,true);
      return landing&&!unsafeLanding(this,landing);
    });
  }
  hazard: {kind:HazardKind; start:number; direction:number; targets:string[]} | null = null;
  nextEvent:number=ROUND.opening;
  order:HazardKind[]=['wave','rocks','wind','quake'];
  sweep=0;
  bridge=0;
  constructor(private random = Math.random) { this.resetTiles(); }
  resetTiles(){
    this.fractures=[]; this.fractureSeq=0; this.warningBatch=null;
    // Two open coves on the same island. Omitted cells have no support,
    // scenery, hazard targets or planner nodes, even in the lobby.
    const bays=new Set(['-5,-2','-4,-2','-4,-3','-3,-3','-3,-4','-2,-5',
      '-3,4','-2,4','-2,5','-1,5','0,5','1,5','1,4','2,5']);
    this.tiles=[];
    for(let x=-5;x<=5;x++)for(let z=-5;z<=5;z++){
      const id=x+','+z;
      if(Math.hypot(x*2,z*2)<11&&!bays.has(id)){
        this.tiles.push({id,x:x*2,z:z*2,status:'solid',deadline:0});
      }
    }
  }
  add(id:string,name:string) {
    const base=name.trim()||'PLAYER';
    name=base;
    let suffix=2;
    const occupied=(value:string)=>[...this.players.values(),...this.departed].some(p=>p.name.toLowerCase()===value.toLowerCase());
    while(occupied(name))name=base+' · '+suffix++;
 const used=new Set([...this.players.values()].map(p=>p.color)); const color=COLORS.find(c=>!used.has(c))!; const i=COLORS.indexOf(color); const p:Player={shove:freshShove(),ack:0,reason:"",id,name,color,x:Math.cos(i*Math.PI/3)*3,y:0,z:Math.sin(i*Math.PI/3)*3,vy:0,angle:0,alive:true,connected:true,grounded:true,eliminatedAt:-1,coyoteTime:.12,jumpBuffer:0,coyoteJump:false,jumpSeq:0,bumpCooldown:0,bumpSeq:0,nearMissSeq:0,nearMissGuard:0,clutchSeq:0,pivotSeq:0,input:{x:0,z:0,jump:false},ready:false}; this.players.set(id,p); return p; }
  begin() { const rematch=this.phase==="result"; this.standings=[];this.departed=[];this.hazard=null;this.nextEvent=ROUND.opening;this.sweep=this.bridge=0; this.resetTiles(); this.elapsed=0; this.zone=11; this.winner=''; this.resultReason=''; this.collapseClock=0; this.finalIslandOrder=[];this.finalIslandIndex=0;this.finalIslandNextWarning=ROUND.island;this.finalIslandCollapseStarted=false;this.finalIslandExhausted=false; let i=0; for(const p of this.players.values()) { p.x=Math.cos(i*Math.PI/3)*3;p.z=Math.sin(i*Math.PI/3)*3;p.y=0;p.vy=0;p.alive=true;p.grounded=true;p.barSource=undefined;p.barSeq=0;p.barFlight=false;p.launchX=p.launchZ=p.protectedUntil=p.barTime=0;p.fallCause='';p.ack=0;p.shove=freshShove();p.reason="";p.eliminatedAt=-1;p.coyoteTime=.12;p.jumpBuffer=0;p.coyoteJump=false;p.jumpSeq=0;p.bumpCooldown=0;p.bumpSeq=0;p.nearMissSeq=0;p.nearMissGuard=0;p.clutchSeq=0;p.pivotSeq=0;p.ready=false;p.input={x:0,z:0,jump:false};i++; } this.phase='countdown';this.countdown=rematch?2:3; }
  input(id:string, raw:unknown) { const p=this.players.get(id); if(!p||!raw||typeof raw!=='object') return; const v=raw as Record<string,unknown>; if(typeof v.x!=='number'||typeof v.z!=='number'||!Number.isFinite(v.x)||!Number.isFinite(v.z)||typeof v.jump!=='boolean') return; if(v.seq!==undefined){
      if(typeof v.seq!=='number'||!Number.isSafeInteger(v.seq)||v.seq<=p.ack)return;
      p.ack=v.seq;
    }
    if(v.shove===true&&this.phase==='playing'&&p.connected&&p.alive&&p.grounded&&p.shove.cooldown===0){
      p.shove.queued=true;
    }
    let x=Math.max(-1,Math.min(1,v.x)), z=Math.max(-1,Math.min(1,v.z)); const n=Math.hypot(x,z); if(n>1){x/=n;z/=n} p.input={x,z,jump:p.input.jump||v.jump};if(v.jump)p.jumpBuffer=Math.max(p.jumpBuffer,.12); }
  get at(){return this.elapsed}
  get rotating(){return sweepActive(this.elapsed,this.hazard,this.nextEvent)}
  hazards() {
    this.sweep=sweepAngle(this.elapsed);
    this.bridge=3*Math.sin(this.elapsed*.65);
    if(this.elapsed>=this.nextEvent && this.elapsed<ROUND.lastEvent){
      if(this.nextEvent===ROUND.opening){
        const offset=Math.floor(this.random()*1000003)%4;
        this.order=['wave','rocks','wind','quake'];
        this.order.push(...this.order.splice(0,offset));
      }
      const kind=this.order.shift()!;
      this.order.push(kind);
      if(this.random()>.5){
        [this.order[1],this.order[2]]=[this.order[2],this.order[1]];
      }
      const direction=this.random()<.5?-1:1;
      const targets:string[]=[];
      const count=kind==='quake'?4:1+Math.floor(this.elapsed/38);
      if(kind==='rocks'){
        const pool=this.tiles.filter(t=>t.status==='solid'&&!this.isFinalPlatformTile(t)&&Math.hypot(t.x,t.z)<this.zone&&Math.hypot(t.x,t.z)>1);
        while(pool.length && targets.length<count){
          targets.push(pool.splice(Math.floor(this.random()*pool.length),1)[0].id);
        }
      }
      if(kind==='quake'){
        const pool=this.tiles.filter(t=>t.status==='solid'&&!this.isFinalPlatformTile(t)&&Math.hypot(t.x,t.z)<this.zone-1.2);
        if(pool.length){
          const center=pool[Math.floor(this.random()*pool.length)];
          targets.push(...pool.filter(t=>Math.hypot(t.x-center.x,t.z-center.z)<=2.1).sort((a,b)=>Math.hypot(a.x-center.x,a.z-center.z)-Math.hypot(b.x-center.x,b.z-center.z)).slice(0,count).map(t=>t.id));
        }
      }
      if(kind==='wave'){
        const edge=this.tiles.filter(t=>t.status==='solid'&&!this.isFinalPlatformTile(t)&&t.z*direction>this.zone*.45&&Math.hypot(t.x,t.z)<=this.zone);
        targets.push(...edge.sort((a,b)=>direction*(b.z-a.z)).slice(0,count+2).map(t=>t.id));
      }
      if(kind==='wind'||targets.length){
        this.hazard={kind,start:this.elapsed+ROUND.warning,direction,targets};
        for(const tile of this.tiles) if(targets.includes(tile.id)&&!this.warn(tile,ROUND.warning)){
          targets.splice(targets.indexOf(tile.id),1);
        }
        if(kind!=='wind'&&!targets.length)this.hazard=null;
      }
      const respite=1+this.random()*2;
      this.nextEvent=this.elapsed+ROUND.warning+3+respite*.37;
    }
    if(this.hazard && this.elapsed>=this.hazard.start+3) this.hazard=null;
  }
  updateFinalIsland() {
    if(this.elapsed<ROUND.island)return;
    if(!this.finalIslandCollapseStarted){
      const outer=['-1,0','1,0','0,-1','0,1'].filter(id=>this.tiles.some(tile=>tile.id===id&&tile.status==='solid'));
      for(let i=outer.length-1;i>0;i--){const j=Math.floor(this.random()*(i+1));[outer[i],outer[j]]=[outer[j],outer[i]];}
      this.finalIslandOrder=[...outer,'0,0'];
      this.finalIslandCollapseStarted=true;
      // Preserve actual outer warnings and a full interval between collapses,
      // including when the midgame already broke one of the four arms.
      this.finalIslandNextWarning=outer.length?ROUND.island:ROUND.centerGone-ROUND.warning;
    }
    if(this.finalIslandIndex<this.finalIslandOrder.length&&this.elapsed>=this.finalIslandNextWarning){
      const tile=this.tiles.find(t=>t.id===this.finalIslandOrder[this.finalIslandIndex]);
      if(tile&&tile.status==='solid')this.warn(tile,ROUND.warning,true);
      this.finalIslandIndex++;
      // A broken approach is skipped, never restored. Keep the last deadline
      // identical to the HUD and route horizon even after a previous collapse.
      this.finalIslandNextWarning=this.finalIslandIndex===this.finalIslandOrder.length-1
        ?ROUND.centerGone-ROUND.warning:this.finalIslandNextWarning+ROUND.interval;
    }
  }
  private fracture(dt:number){
    for(const [at,ids] of FRACTURES){
      if(this.elapsed-dt>=at||this.elapsed<at)continue;
      for(const id of ids){
        const tile=this.tiles.find(t=>t.id===id);
        if(!tile||tile.status!=='solid')continue;
        this.warn(tile,ROUND.warning,false,true);
      }
    }
  }
  tick(dt=STEP) { if(this.phase==='countdown'){this.countdown-=dt;if(this.countdown<=0)this.phase='playing';return} if(this.phase!=='playing')return; const oldBridge=this.bridge; this.elapsed+=dt; this.zone=getSafeZoneRadius(this.elapsed); this.warningBatch=[];
    // Give each quadrant an early, four-second escape cue before the first event.
    if(this.elapsed-dt<ROUND.firstCrack && this.elapsed>=ROUND.firstCrack && this.nextEvent===ROUND.opening){
      for(const tile of this.tiles){
        if(tile.status==='solid'&&Math.abs(tile.x)===4&&Math.abs(tile.z)===4){
          this.warn(tile,ROUND.warning);
        }
      }
    }
    // Sunbird cape breaks in one connected batch. Each prefix still passes
    // the same route guard, even when a player is mid-jump.
    if(this.elapsed-dt<ROUND.cape && this.elapsed>=ROUND.cape && this.nextEvent===ROUND.opening){
      for(const id of ['3,-3','3,-2','4,-2','3,-1']){
        const tile=this.tiles.find(t=>t.id===id);
        if(tile?.status==='solid')this.warn(tile,ROUND.warning);
      }
    }
    // The crosscut joins the cape to both spawn lanes. Two crossing
    // stones remain through the opening, then one approach fractures at a time.
    this.fracture(dt);
    this.hazards();
    this.updateFinalIsland();
    const gust=this.hazard?.kind==='wind'&&this.elapsed>=this.hazard.start ? this.hazard.direction*(1.4+this.elapsed/160) : 0;
    this.collapseClock-=dt; if(!this.hazard&&this.nextEvent-this.elapsed>5&&this.elapsed>10&&this.collapseClock<=0){const candidates=this.tiles.filter(t=>t.status==='solid'&&!this.isFinalPlatformTile(t)&&Math.hypot(t.x,t.z)>2.5&&Math.hypot(t.x,t.z)<this.zone-.2);if(candidates.length){const t=candidates[Math.floor(this.random()*candidates.length)];this.warn(t,ROUND.warning);for(const n of this.tiles) if(n.status==='solid'&&!this.isFinalPlatformTile(n)&&Math.hypot(n.x-t.x,n.z-t.z)<2.1&&this.random()<.3)this.warn(n,4.5)}this.collapseClock=Math.max(1.5,5-this.elapsed/38)}
    this.commitFractures();
    for(const t of this.tiles) if(t.status==='warning'&&this.elapsed+1e-8>=t.deadline){t.status='gone';if(t.id==='0,0'&&this.finalIslandCollapseStarted)this.finalIslandExhausted=true;}
    let falls=0;
    for(const p of this.players.values()) {if(!p.alive)continue;// Only carry grounded riders over holes. Solid ground takes precedence.
    movePlayer(p,this,oldBridge,gust,dt);
    if(p.barFlight)p.fallCause=p.barSource==='pivot'?'Pivot surge':'Swept off';
    else if(p.grounded||p.vy>0)p.fallCause='';
    else if(p.y<0&&!p.fallCause)p.fallCause=Math.hypot(p.x,p.z)>this.zone?'Outside ring':'Fell through gap';
    if(p.y< -4){
      p.reason=p.fallCause!;
      p.alive=false;
      p.eliminatedAt=this.elapsed;
      falls++;
    }
    p.bumpCooldown=Math.max(0,p.bumpCooldown-dt);
    }
    const alive=[...this.players.values()].filter(p=>p.alive);
    this.resolveShoves(alive);
    this.contacts(alive);
    if(!alive.length)this.finish(falls>=2?'simultaneous_draw':'abandoned');
    else if(alive.length===1)this.finish('last_survivor',alive[0].id);
    else if(this.finalIslandExhausted){
      for(const player of alive){
        player.reason='Arena exhausted';
        player.alive=false;
        player.eliminatedAt=this.elapsed;
      }
      this.finish('arena_exhaustion_draw');
    }else if(this.elapsed>=ROUND.timeout)this.finish('timeout_draw');
  }
  private resolveShoves(alive:Player[]){
    // Collect strikes before applying any impulses. Movement and jump resolve first.
    const strikes:Player[]=[];
    // In the final showdown a committed shove catches an airborne rider, so a
    // sidestep or leaving the cone replaces the midgame jump dodge. The bar and
    // pivot surge still demand movement and jumps, keeping those choices live.
    const finalDuel=this.elapsed>=ROUND.island;
    for(const player of alive){
      const action=player.shove;
      action.cooldown=Math.max(0,action.cooldown-STEP);
      action.guard=Math.max(0,action.guard-STEP);
      if(!player.connected||!player.grounded){
        action.windup=0;
      }else if(action.queued&&action.cooldown===0){
        action.facing=player.angle;
        action.windup=SHOVE.windup;
        action.attempts++;
        action.cooldown=SHOVE.cooldown;
      }else if(action.windup>0&&--action.windup===0){
        strikes.push(player);
      }
      action.queued=false;
    }
    for(const target of alive){
      const action=target.shove;
      if(!target.grounded&&target.y>0&&strikes.some(a=>{
        const x=target.x-a.x,z=target.z-a.z,d=Math.hypot(x,z);
        return d>.001&&d<=SHOVE.reach&&x*Math.sin(a.shove.facing)+z*Math.cos(a.shove.facing)>=d*SHOVE.cone;
      })&&(!finalDuel||target.barFlight))action.dodges++;
      if(action.guard===0&&(target.grounded||(finalDuel&&!target.barFlight))){
        let x=0,z=0;
        const sources:Player[]=[];
        for(const attacker of strikes){
          if(target===attacker)continue;
          const dx=target.x-attacker.x,dz=target.z-attacker.z;
          const distance=Math.hypot(dx,dz);
          if(distance>SHOVE.reach||distance<.001)continue;
          const angle=attacker.shove.facing;
          if(dx*Math.sin(angle)+dz*Math.cos(angle)<distance*SHOVE.cone)continue;
          sources.push(attacker);
          x+=dx/distance;
          z+=dz/distance;
        }
        const length=Math.hypot(x,z);
        if(length>.001){
          // Normalise combined gank directions: multiple simultaneous strikes
          // still count as one hit and never stack impulses.
          action.hitX=x/length;
          action.hitZ=z/length;
          action.knock=0;
          action.dx=action.hitX*SHOVE.knock[0];
          action.dz=action.hitZ*SHOVE.knock[0];
          action.hit++;
          for(const attacker of sources)attacker.shove.hits++;
          action.guard=SHOVE.guard;
        }
      }
    }
    // Four decaying, steerable steps front-loaded into the first 50 ms.
    // Jumping cancels residual drift; guard blocks chain hits.
    for(const p of alive){
      const action=p.shove;
      if((!p.grounded&&(!finalDuel||p.barFlight))||action.guard<1.2-1e-8||action.knock>=SHOVE.knock.length){
        action.dx=action.dz=0;
        continue;
      }
      const step=SHOVE.knock[action.knock];
      p.x+=action.hitX*step;
      p.z+=action.hitZ*step;
      action.knock++;
      const next=SHOVE.knock[action.knock];
      if(next===undefined)action.dx=action.dz=0;
      else{action.dx=action.hitX*next;action.dz=action.hitZ*next;}
      if(!this.hasSupport(p.x,p.z)){
        p.grounded=false;
        p.fallCause='Shoved off';
      }
    }
  }
  leave(id:string){
    const player=this.players.get(id);
    if(player&&this.phase==='playing'){
      if(player.alive)Object.assign(player,{alive:false,eliminatedAt:this.elapsed,reason:'Left match'});
      this.departed.push(player);
    }
    this.players.delete(id);
  }
  private finish(reason:string,winner=''){
    this.winner=winner;
    this.resultReason=reason;
    this.phase='result';
    this.standings=[...this.players.values(),...this.departed].map(p=>({...p}));
  }
  private contacts(alive:Player[]){
    const group=alive.filter(p=>p.grounded);
    if(group.length<2)return;
    group.sort((a,b)=>a.id.localeCompare(b.id));
    const start=group.map(p=>({x:p.x,z:p.z}));
    const touching=new Set<Player>();
    // Resolve from common positions, applying equal and opposite displacements.
    // Coincident bodies get evenly spaced directions independent of join order.
    const angle=this.elapsed*2;
    for(let pass=0;pass<14;pass++){
      const delta=group.map(()=>({x:0,z:0}));
      let active=false;
      for(let i=0;i<group.length;i++)for(let j=i+1;j<group.length;j++){
        const a=group[i],b=group[j];
        let x=a.x-b.x,z=a.z-b.z;
        const distance=Math.hypot(x,z);
        if(distance>=.9)continue;
        if(distance<1e-6){
          const step=2*Math.PI/group.length;
          x=Math.cos(angle+i*step)-Math.cos(angle+j*step);
          z=Math.sin(angle+i*step)-Math.sin(angle+j*step);
        }
        const scale=(.98-distance)/Math.hypot(x,z)/group.length;
        delta[i].x+=x*scale;delta[i].z+=z*scale;
        delta[j].x-=x*scale;delta[j].z-=z*scale;
        touching.add(a);touching.add(b);active=true;
      }
      if(!active)break;
      group.forEach((p,i)=>{p.x+=delta[i].x;p.z+=delta[i].z});
    }
    // Preserve paired audio cues even when an odd crowd separates together.
    const contacts=[...touching];
    const quiet=contacts.length%2?Math.round(this.elapsed/STEP)%contacts.length:-1;
    contacts.forEach((p,i)=>{
      const origin=start[group.indexOf(p)];
      const dx=p.x-origin.x,dz=p.z-origin.z;
      const scale=Math.max(1,Math.hypot(dx,dz)/.49);
      p.x=origin.x+dx/scale;
      p.z=origin.z+dz/scale;
      if(p.bumpCooldown<=0){
        if(i!==quiet)p.bumpSeq++;
        p.bumpCooldown=.55;
      }
      if(!this.hasSupport(p.x,p.z)){
        p.grounded=false;
        p.fallCause='Bumped off';
      }
    });
  }
  hasSupport(x:number,z:number){
    return Math.hypot(x,z)<=this.zone && ((!this.finalIslandCollapseStarted&&Math.abs(x-this.bridge)<=1.45&&Math.abs(z)<=.65) ||
      this.tiles.some(tile=>tile.status!=='gone'&&Math.abs(x-tile.x)<=1&&Math.abs(z-tile.z)<=1));
  }
  warn(t:Tile,seconds:number,finalCollapse=false,fracture=false){
    if(this.isFinalPlatformTile(t)&&!finalCollapse&&(!fracture||t.id==='0,0'))return false;
    const oldStatus=t.status,oldDeadline=t.deadline;
    t.status='warning';
    t.deadline=this.elapsed+seconds;
    if(finalCollapse){this.queueFracture(t);return true;}
    // Test the cumulative batch, including previously warned footholds.
    for(const player of this.players.values()){
      if(!player.alive||player.y<0)continue;
      // Preserve scheduled landings as well as the next two footholds.
      // A grounded source can reach the threatened tile via an intermediate leg.
      if(Math.hypot(player.x-t.x,player.z-t.z)>3*JUMP_HORIZONTAL_REACH+1.5)continue;
      const under=this.tiles.find(tile=>tile.status!=='gone'&&
        Math.abs(player.x-tile.x)<=1&&Math.abs(player.z-tile.z)<=1);
      const riding=!this.finalIslandCollapseStarted &&
        Math.abs(player.x-this.bridge)<=1.45 && Math.abs(player.z)<=.65;
      if(player.grounded&&!under&&!riding)continue;
      const targets=this.tiles.filter(tile=>tile.status==='solid'&&
        Math.hypot(tile.x-player.x,tile.z-player.z)<=JUMP_HORIZONTAL_REACH);
      targets.sort((a,b)=>a.x*a.x+a.z*a.z-b.x*b.x-b.z*b.z);
      if(escapePlan(this,player,targets,player.grounded))continue;
      t.status=oldStatus;
      t.deadline=oldDeadline;
      return false;
    }
    this.queueFracture(t);
    return true;
  }
  private queueFracture(t:Tile){
    if(t.section){
      const old=this.fractures.find(f=>f.id===t.section);
      if(old){
        old.tiles=old.tiles.filter(id=>id!==t.id);
        if(!old.tiles.length)this.fractures=this.fractures.filter(f=>f!==old);
      }
      delete t.section;
    }
    if(this.warningBatch)this.warningBatch.push(t);
    else{this.warningBatch=[t];this.commitFractures();}
  }
  private commitFractures(){
    const batch=this.warningBatch;this.warningBatch=null;
    if(!batch?.length)return;
    const queues=new Map<string,Tile[]>();
    for(const tile of batch){
      if(tile.status!=='warning')continue;
      const key=tile.deadline.toFixed(6);
      if(!queues.has(key))queues.set(key,[]);
      const queue=queues.get(key)!;
      if(!queue.includes(tile))queue.push(tile);
    }
    for(const queued of queues.values()){
      // A landmass fracture is one four-neighbour connected component. Tiles
      // that merely share a deadline but not an edge stay separate sections.
      const byPosition=new Map(queued.map(tile=>[tile.x+','+tile.z,tile]));
      const remaining=new Set(queued);
      while(remaining.size){
        const start=remaining.values().next().value as Tile;
        remaining.delete(start);
        const stack=[start],component:Tile[]=[];
        while(stack.length){
          const tile=stack.pop()!;
          component.push(tile);
          for(const [dx,dz] of [[2,0],[-2,0],[0,2],[0,-2]] as const){
            const neighbor=byPosition.get((tile.x+dx)+','+(tile.z+dz));
            if(neighbor&&remaining.has(neighbor)){remaining.delete(neighbor);stack.push(neighbor);}
          }
        }
        const x=component.reduce((sum,tile)=>sum+tile.x,0)/component.length;
        const z=component.reduce((sum,tile)=>sum+tile.z,0)/component.length;
        const radius=Math.max(1,...component.map(tile=>Math.hypot(tile.x-x,tile.z-z)));
        const fracture:Fracture={id:'f'+(++this.fractureSeq),x,z,tiles:component.map(tile=>tile.id),deadline:component[0].deadline,start:this.elapsed,radius};
        this.fractures.push(fracture);
        for(const tile of component)tile.section=fracture.id;
      }
    }
  }
  snapshot(){return {standings:this.standings,nextEvent:this.nextEvent,rotating:this.rotating,suddenDeath:this.suddenDeath,duel:duelSurge(this.elapsed),finalIslandCollapseStarted:this.finalIslandCollapseStarted,finalIslandIndex:this.finalIslandIndex,finalIslandExhausted:this.finalIslandExhausted,fractures:this.fractures,hazard:this.hazard,sweep:this.sweep,bridge:this.bridge,phase:this.phase,elapsed:this.elapsed,countdown:this.countdown,zone:this.zone,winner:this.winner,resultReason:this.resultReason,players:[...this.players.values()],tiles:this.tiles};}
}

type RouteStart = Pick<Player,'x'|'y'|'z'|'vy'|'grounded'> & Flight & {coyoteTime?:number};

function safe(game:Game,tile:Tile,time:number) {
  if(tile.status!=='solid'||(tile.deadline && tile.deadline<=time)) return false;
  if(Math.hypot(tile.x,tile.z)>Math.min(game.zone,getSafeZoneRadius(time))) return false;
  const index=game.finalIslandOrder.indexOf(tile.id);
  if(index>=0 && time>=(tile.id==='0,0'?ROUND.centerGone:ROUND.island+ROUND.warning+ROUND.interval*index)) return false;
  if(index<0 && time>=ROUND.island+ROUND.warning && game.isFinalPlatformTile(tile) && tile.id!=='0,0') return false;
  return tile.id!=='0,0'||time<ROUND.centerGone;
}

export function sweepActive(time:number,_hazard?:Game['hazard'],_nextEvent?:number){
  return rotorActive(time);
}

function exposed(game:Game,x:number,z:number,time:number){
  if(!sweepActive(time,game.hazard,game.nextEvent))return false;
  const angle=sweepAngle(time);
  return Math.abs(x*Math.cos(angle)+z*Math.sin(angle))<Math.min(BAR.halfLength,getSafeZoneRadius(time)) &&
    Math.abs(z*Math.cos(angle)-x*Math.sin(angle)-sweepOffset(time))<BAR.halfWidth;
}

// Apply the same carry, jump, air steering and collision step used in a match.
export function leg(game:Game,player:RouteStart,tile:Tile,jump:boolean,start=game.elapsed){
  if(player.y<0 && !jump)return null;
  if(jump && !player.grounded && (player.coyoteTime??0)<=STEP)return null;
  const body={...player,coyoteTime:player.coyoteTime??0,jumpBuffer:0,jumpSeq:0} as Player;
  const world:Surface={tiles:game.tiles,bridge:start===game.elapsed?game.bridge:3*Math.sin(start*.65),
    zone:game.zone,sweep:0,rotating:false,finalIslandCollapseStarted:game.finalIslandCollapseStarted};
  const commands=[];
  let launchX=player.x;
  for(let i=1;i<=18;i++){
    const time=start+i*STEP;
    // Do not commit across an as-yet unknown change of wind or sweep.
    if(game.nextEvent<ROUND.lastEvent && time>=game.nextEvent && game.nextEvent>game.elapsed)return null;
    const wind=game.hazard?.kind==='wind'&&time>=game.hazard.start&&time<game.hazard.start+3 ?
      game.hazard.direction*(1.4+time/160):0;
    const oldBridge=world.bridge;
    world.at=time;
    world.bridge=3*Math.sin(time*.65);
    world.zone=Math.min(game.zone,getSafeZoneRadius(time));
    world.sweep=sweepAngle(time);
    world.rotating=sweepActive(time,game.hazard,game.nextEvent);
    world.finalIslandCollapseStarted=time>=ROUND.island||game.finalIslandCollapseStarted;
    const vx=((tile.x-body.x)/STEP-wind*(body.grounded?1:1.35))/6;
    const vz=(tile.z-body.z)/STEP/6;
    const scale=Math.max(1,Math.hypot(vx,vz));
    const input={x:vx/scale,z:vz/scale,jump:jump&&i===1};
    const grounded=body.grounded;
    commands.push({...input,fromX:body.x,fromZ:body.z,fromY:body.y});
    body.input={...input};
    movePlayer(body,world,oldBridge,wind);
    if(i===1)launchX=body.x-(input.x*6+wind*(grounded?1:1.35))*STEP;
    if(body.barFlight)return null;
    if(grounded&&!input.jump&&!body.grounded)return null;
    if(!body.grounded)continue;
    if(Math.hypot(body.x-tile.x,body.z-tile.z)<.32 && safe(game,tile,time+.1)){

      return {x:body.x,z:body.z,y:0,vy:0,grounded:true,time,input:commands[0],commands,launchX};
    }
    if(!grounded)return null;
  }
  return null;
}

type Landing=NonNullable<ReturnType<typeof leg>>;
function unsafeLanding(game:Game,landing:Landing){
  return exposed(game,landing.x,landing.z,landing.time+STEP)||
    exposed(game,landing.x,landing.z,landing.time+2*STEP);
}

function onward(game:Game,from:Landing,visited:Set<string>,depth:number):boolean{
  // Require two distinct further landings or a stable final refuge.
  const neighbors=game.tiles.filter(t=>!visited.has(t.id)&&safe(game,t,from.time)&&
    Math.hypot(t.x-from.x,t.z-from.z)<=JUMP_HORIZONTAL_REACH);
  neighbors.sort((a,b)=>a.x*a.x+a.z*a.z-b.x*b.x-b.z*b.z);
  for(const next of neighbors){
    const landing=leg(game,from,next,true,from.time);
    if(!landing||unsafeLanding(game,landing))continue;
    if(next.id==='0,0'||depth===1)return true;
    visited.add(next.id);
    if(onward(game,landing,visited,depth-1))return true;
    visited.delete(next.id);
  }
  return false;
}

export function escapePlan(game:Game,player:RouteStart,targets:Tile[],forceJump=false){
  const origin=game.tiles.find(t=>t.status!=='gone'&&Math.abs(player.x-t.x)<=1&&Math.abs(player.z-t.z)<=1);
  for(const tile of targets){
    if(!safe(game,tile,game.elapsed)||Math.hypot(tile.x-player.x,tile.z-player.z)>JUMP_HORIZONTAL_REACH)continue;
    const walk=forceJump?null:leg(game,player,tile,false);
    const landing=walk&&!unsafeLanding(game,walk)?walk:leg(game,player,tile,true);
    if(!landing||unsafeLanding(game,landing))continue;
    const visited=new Set([origin?.id??'',tile.id]);
    if(tile.id==='0,0'||onward(game,landing,visited,2))
      return {tile,input:landing.input,commands:landing.commands};
  }
  return null;
}
