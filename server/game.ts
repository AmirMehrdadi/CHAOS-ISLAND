export const STEP = 1 / 20;
export const SUDDEN_DEATH_START = 95;
export const FINAL_ZONE_RADIUS = 2.2;
export const FINAL_PLATFORM_RADIUS = 2.01;
export const JUMP_HORIZONTAL_REACH = 4.8;
export function getSafeZoneRadius(elapsed:number) {
  return elapsed < 120 ? Math.max(FINAL_ZONE_RADIUS,11-8.8*elapsed/120) : FINAL_ZONE_RADIUS;
}
export const COLORS = ['#ff765e','#f4c95d','#68d6cb','#b69aff','#ff8fc5','#a8e36a'];
type Shove = {
  windup:number; cooldown:number; facing:number; guard:number;
  dx:number; dz:number; hit:number; queued:boolean;
};
function freshShove():Shove {
  return {windup:0,cooldown:0,facing:0,guard:0,dx:0,dz:0,hit:0,queued:false};
}
export type Player = { shove:Shove; fallCause?:string; ack:number; reason:string; id:string; name:string; color:string; x:number; y:number; z:number; vy:number; angle:number; alive:boolean; connected:boolean; grounded:boolean; eliminatedAt:number; coyoteTime:number; jumpBuffer:number; coyoteJump:boolean; jumpSeq:number; bumpCooldown:number; bumpSeq:number; input:{x:number; z:number; jump:boolean}; ready:boolean };
export type Tile = { id:string; x:number; z:number; status:'solid'|'warning'|'gone'; deadline:number };
export type HazardKind = 'wave'|'rocks'|'wind'|'quake';
export type Phase = 'lobby'|'countdown'|'playing'|'result';
type Surface = {at?:number;tiles:Tile[],bridge:number,finalIslandCollapseStarted:boolean,zone:number,sweep:number,rotating:boolean};
export function movePlayer(p:Player,world:Surface,oldBridge:number,gust:number,dt=STEP){
    const tiles=world.tiles;
    const onDeck=!world.finalIslandCollapseStarted&&Math.abs(p.x-oldBridge)<=1.45&&Math.abs(p.z)<=.65;
    if(p.grounded && onDeck && !tiles.some(t=>t.status!=='gone' && (!world.at||!t.deadline||t.deadline>world.at+1e-8)&& Math.abs(t.x-p.x)<=1 && Math.abs(t.z-p.z)<=1)){
      p.x+=world.bridge-oldBridge;
    }
    const input=p.input;if(!p.grounded)p.coyoteTime=Math.max(0,p.coyoteTime-dt);else p.coyoteTime=.12;p.coyoteJump=false;p.x+=(input.x*6+gust*(p.grounded?1:1.35))*dt;p.z+=input.z*6*dt;if(input.x||input.z)p.angle=Math.atan2(input.x,input.z);const wantsJump=input.jump||p.jumpBuffer>0;if(wantsJump&&(p.grounded||p.coyoteTime>0)){p.coyoteJump=!p.grounded;p.jumpSeq++;p.vy=gust?6.8:7.5;p.grounded=false;p.coyoteTime=0;p.jumpBuffer=0}else if(p.jumpBuffer>0)p.jumpBuffer=Math.max(0,p.jumpBuffer-dt);input.jump=false;p.vy-=18*dt;const previous=p.y;p.y+=p.vy*dt;const along=p.x*Math.cos(world.sweep)+p.z*Math.sin(world.sweep);
    const across=p.z*Math.cos(world.sweep)-p.x*Math.sin(world.sweep);
    if(world.rotating && Math.abs(along)<Math.min(5,world.zone) && Math.abs(across)<.24 && p.grounded && previous===0){
      const push=world.at!==undefined&&world.at>=135?1.65:.55;
      p.x-=Math.sin(world.sweep)*push;
      p.z+=Math.cos(world.sweep)*push;
      // Start above the surface so the next descending crossing can land.
      p.vy=3;
      p.y=previous+p.vy*dt;
      p.grounded=false;
    }
    const ground=(!world.finalIslandCollapseStarted&&Math.abs(p.x-world.bridge)<=1.45&&Math.abs(p.z)<=.65||tiles.some(t=>t.status!=='gone'&&(!world.at||!t.deadline||t.deadline>world.at+1e-8)&&Math.abs(t.x-p.x)<=1&&Math.abs(t.z-p.z)<=1))&&Math.hypot(p.x,p.z)<=world.zone;if(ground&&previous>=0&&p.y<=0&&p.vy<=0){p.y=0;p.vy=0;p.grounded=true;p.coyoteTime=.12}else if(!ground){if(p.grounded)p.coyoteTime=.12;p.grounded=false}
}
export class Game {
  standings:Player[]=[];
  departed:Player[]=[];
  players = new Map<string,Player>(); tiles:Tile[] = []; phase:Phase='lobby'; elapsed=0; countdown=0; zone=11; winner=''; resultReason=''; collapseClock=0;
  finalIslandOrder:string[]=[]; finalIslandIndex=0; finalIslandNextWarning=120; finalIslandCollapseStarted=false; finalIslandExhausted=false;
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
  nextEvent=12;
  order:HazardKind[]=['wave','rocks','wind','quake'];
  sweep=0;
  bridge=0;
  constructor(private random = Math.random) { this.resetTiles(); }
  resetTiles() { this.tiles=[]; for(let x=-5;x<=5;x++) for(let z=-5;z<=5;z++) if(Math.hypot(x*2,z*2)<11) this.tiles.push({id:`${x},${z}`,x:x*2,z:z*2,status:'solid',deadline:0}); }
  add(id:string,name:string) { const used=new Set([...this.players.values()].map(p=>p.color)); const color=COLORS.find(c=>!used.has(c))!; const i=COLORS.indexOf(color); const p:Player={shove:freshShove(),ack:0,reason:"",id,name,color,x:Math.cos(i*Math.PI/3)*3,y:0,z:Math.sin(i*Math.PI/3)*3,vy:0,angle:0,alive:true,connected:true,grounded:true,eliminatedAt:-1,coyoteTime:.12,jumpBuffer:0,coyoteJump:false,jumpSeq:0,bumpCooldown:0,bumpSeq:0,input:{x:0,z:0,jump:false},ready:false}; this.players.set(id,p); return p; }
  begin() { const rematch=this.phase==="result"; this.standings=[];this.departed=[];this.hazard=null;this.nextEvent=12;this.sweep=this.bridge=0; this.resetTiles(); this.elapsed=0; this.zone=11; this.winner=''; this.resultReason=''; this.collapseClock=0; this.finalIslandOrder=[];this.finalIslandIndex=0;this.finalIslandNextWarning=120;this.finalIslandCollapseStarted=false;this.finalIslandExhausted=false; let i=0; for(const p of this.players.values()) { p.x=Math.cos(i*Math.PI/3)*3;p.z=Math.sin(i*Math.PI/3)*3;p.y=0;p.vy=0;p.alive=true;p.grounded=true;p.fallCause='';p.ack=0;p.shove=freshShove();p.reason="";p.eliminatedAt=-1;p.coyoteTime=.12;p.jumpBuffer=0;p.coyoteJump=false;p.jumpSeq=0;p.bumpCooldown=0;p.bumpSeq=0;p.ready=false;p.input={x:0,z:0,jump:false};i++; } this.phase='countdown';this.countdown=rematch?2:3; }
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
    this.sweep=this.elapsed*(.65+this.elapsed/450);
    this.bridge=3*Math.sin(this.elapsed*.65);
    if(this.elapsed>=this.nextEvent && this.elapsed<113){
      if(this.nextEvent===12){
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
      const count=kind==='quake'?4:1+Math.floor(this.elapsed/80);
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
        this.hazard={kind,start:this.elapsed+4,direction,targets};
        for(const tile of this.tiles) if(targets.includes(tile.id)&&!this.warn(tile,4)){
          targets.splice(targets.indexOf(tile.id),1);
        }
        if(kind!=='wind'&&!targets.length)this.hazard=null;
      }
      this.nextEvent=this.elapsed+15-Math.min(6,this.elapsed/18);
    }
    if(this.hazard && this.elapsed>=this.hazard.start+3) this.hazard=null;
  }
  updateFinalIsland() {
    if(this.elapsed<120)return;
    if(!this.finalIslandCollapseStarted){
      const outer=['-1,0','1,0','0,-1','0,1'];
      for(let i=outer.length-1;i>0;i--){const j=Math.floor(this.random()*(i+1));[outer[i],outer[j]]=[outer[j],outer[i]];}
      this.finalIslandOrder=[...outer,'0,0'];
      this.finalIslandCollapseStarted=true;
      this.finalIslandNextWarning=120;
    }
    if(this.finalIslandIndex<this.finalIslandOrder.length&&this.elapsed>=this.finalIslandNextWarning){
      const tile=this.tiles.find(t=>t.id===this.finalIslandOrder[this.finalIslandIndex]);
      if(tile&&tile.status==='solid')this.warn(tile,4,true);
      this.finalIslandIndex++;
      this.finalIslandNextWarning+=5;
    }
  }
  tick(dt=STEP) { if(this.phase==='countdown'){this.countdown-=dt;if(this.countdown<=0)this.phase='playing';return} if(this.phase!=='playing')return; const oldBridge=this.bridge; this.elapsed+=dt; this.zone=getSafeZoneRadius(this.elapsed);
    // Give each quadrant an early, four-second escape cue before the first event.
    if(this.elapsed-dt<1 && this.elapsed>=1 && this.nextEvent===12){
      for(const tile of this.tiles){
        if(tile.status==='solid'&&Math.abs(tile.x)===4&&Math.abs(tile.z)===4){
          this.warn(tile,4);
        }
      }
    }
    this.hazards();
    this.updateFinalIsland();
    const gust=this.hazard?.kind==='wind'&&this.elapsed>=this.hazard.start ? this.hazard.direction*(1.4+this.elapsed/160) : 0;
    this.collapseClock-=dt; if(!this.hazard&&this.nextEvent-this.elapsed>5&&this.elapsed>10&&this.collapseClock<=0){const candidates=this.tiles.filter(t=>t.status==='solid'&&!this.isFinalPlatformTile(t)&&Math.hypot(t.x,t.z)>2.5);if(candidates.length){const t=candidates[Math.floor(this.random()*candidates.length)];this.warn(t,3);for(const n of this.tiles) if(n.status==='solid'&&!this.isFinalPlatformTile(n)&&Math.hypot(n.x-t.x,n.z-t.z)<2.1&&this.random()<.3)this.warn(n,4.5)}this.collapseClock=Math.max(1.5,5-this.elapsed/38)}
    for(const t of this.tiles) if(t.status==='warning'&&this.elapsed+1e-8>=t.deadline){t.status='gone';if(t.id==='0,0'&&this.finalIslandCollapseStarted)this.finalIslandExhausted=true;}
    let falls=0;
    for(const p of this.players.values()) {if(!p.alive)continue;// Only carry grounded riders over holes. Solid ground takes precedence.
    movePlayer(p,this,oldBridge,gust,dt);
    if(p.grounded||p.y>=0)p.fallCause='';
    else if(!p.fallCause)p.fallCause=Math.hypot(p.x,p.z)>this.zone?'Outside ring':'Fell through gap';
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
    }else if(this.elapsed>=150)this.finish('timeout_draw');
  }
  private resolveShoves(alive:Player[]){
    // Collect strikes before applying any impulses. Movement and jump resolve first.
    const strikes:Player[]=[];
    for(const player of alive){
      const action=player.shove;
      action.cooldown=Math.max(0,action.cooldown-STEP);
      action.guard=Math.max(0,action.guard-STEP);
      if(!player.connected||!player.grounded){
        action.windup=0;
      }else if(action.queued&&action.cooldown===0){
        action.facing=player.angle;
        action.windup=7;
        action.cooldown=2.6;
      }else if(action.windup>0&&--action.windup===0){
        strikes.push(player);
      }
      action.queued=false;
    }
    for(const target of alive){
      const action=target.shove;
      if(action.guard===0&&target.grounded){
        let x=0,z=0;
        for(const attacker of strikes){
          if(target===attacker)continue;
          const dx=target.x-attacker.x,dz=target.z-attacker.z;
          const distance=Math.hypot(dx,dz);
          if(distance>2.25||distance<.001)continue;
          const angle=attacker.shove.facing;
          if(dx*Math.sin(angle)+dz*Math.cos(angle)<distance*.68)continue;
          x+=dx/distance;
          z+=dz/distance;
        }
        const length=Math.hypot(x,z);
        if(length>.001){
          const strength=.28/Math.max(1,length);
          action.dx=x*strength;
          action.dz=z*strength;
          action.hit++;
          action.guard=1.35;
        }
      }
    }
    // Four short, steerable steps. Jumping cancels residual drift.
    for(const p of alive){
      const action=p.shove;
      if(!p.grounded||action.guard<1.2-1e-8){
        action.dx=action.dz=0;
        continue;
      }
      p.x+=action.dx;
      p.z+=action.dz;
      if(!this.hasSupport(p.x,p.z))p.grounded=false;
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
      if(!this.hasSupport(p.x,p.z))p.grounded=false;
    });
  }
  hasSupport(x:number,z:number){
    return Math.hypot(x,z)<=this.zone && ((!this.finalIslandCollapseStarted&&Math.abs(x-this.bridge)<=1.45&&Math.abs(z)<=.65) ||
      this.tiles.some(tile=>tile.status!=='gone'&&Math.abs(x-tile.x)<=1&&Math.abs(z-tile.z)<=1));
  }
  warn(t:Tile,seconds:number,finalCollapse=false){
    if(this.isFinalPlatformTile(t)&&!finalCollapse)return false;
    const oldStatus=t.status,oldDeadline=t.deadline;
    t.status='warning';
    t.deadline=this.elapsed+seconds;
    if(finalCollapse)return true;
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
    return true;
  }
  snapshot(){return {standings:this.standings,nextEvent:this.nextEvent,rotating:this.rotating,suddenDeath:this.suddenDeath,finalIslandCollapseStarted:this.finalIslandCollapseStarted,finalIslandIndex:this.finalIslandIndex,finalIslandExhausted:this.finalIslandExhausted,hazard:this.hazard,sweep:this.sweep,bridge:this.bridge,phase:this.phase,elapsed:this.elapsed,countdown:this.countdown,zone:this.zone,winner:this.winner,resultReason:this.resultReason,players:[...this.players.values()],tiles:this.tiles};}
}

type RouteStart = Pick<Player,'x'|'y'|'z'|'vy'|'grounded'> & {coyoteTime?:number};

function safe(game:Game,tile:Tile,time:number) {
  if(tile.status!=='solid'||(tile.deadline && tile.deadline<=time)) return false;
  if(Math.hypot(tile.x,tile.z)>Math.min(game.zone,getSafeZoneRadius(time))) return false;
  const index=game.finalIslandOrder.indexOf(tile.id);
  if(index>=0 && time>=124+5*index) return false;
  if(index<0 && time>=124 && game.isFinalPlatformTile(tile) && tile.id!=='0,0') return false;
  return tile.id!=='0,0'||time<144;
}

export function sweepActive(time:number,hazard:Game['hazard'],nextEvent:number){
  if(time>=136.5)return true;
  if(time>=120)return (time-120)%5>=1.5 && (time-120)%5<3.5;
  return time>24 && (!hazard||time>=hazard.start+3) && time<nextEvent-1;
}

function exposed(game:Game,x:number,z:number,time:number){
  if(!sweepActive(time,game.hazard,game.nextEvent))return false;
  const angle=time*(.65+time/450);
  return Math.abs(x*Math.cos(angle)+z*Math.sin(angle))<Math.min(5,getSafeZoneRadius(time)) &&
    Math.abs(z*Math.cos(angle)-x*Math.sin(angle))<.24;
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
    if(game.nextEvent<113 && time>=game.nextEvent && game.nextEvent>game.elapsed)return null;
    const wind=game.hazard?.kind==='wind'&&time>=game.hazard.start&&time<game.hazard.start+3 ?
      game.hazard.direction*(1.4+time/160):0;
    const oldBridge=world.bridge;
    world.at=time;
    world.bridge=3*Math.sin(time*.65);
    world.zone=Math.min(game.zone,getSafeZoneRadius(time));
    world.sweep=time*(.65+time/450);
    world.rotating=sweepActive(time,game.hazard,game.nextEvent);
    world.finalIslandCollapseStarted=time>=120||game.finalIslandCollapseStarted;
    const vx=((tile.x-body.x)/STEP-wind*(body.grounded?1:1.35))/6;
    const vz=(tile.z-body.z)/STEP/6;
    const scale=Math.max(1,Math.hypot(vx,vz));
    const input={x:vx/scale,z:vz/scale,jump:jump&&i===1};
    const grounded=body.grounded;
    commands.push({...input,fromX:body.x,fromZ:body.z,fromY:body.y});
    body.input={...input};
    movePlayer(body,world,oldBridge,wind);
    if(i===1)launchX=body.x-(input.x*6+wind*(grounded?1:1.35))*STEP;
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
