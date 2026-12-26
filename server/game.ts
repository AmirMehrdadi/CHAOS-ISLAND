export const STEP = 1 / 20;
export const SUDDEN_DEATH_START = 150;
export const FINAL_ZONE_RADIUS = 2.2;
export const FINAL_PLATFORM_RADIUS = 2.01;
export const JUMP_HORIZONTAL_REACH = 4.8;
export function getSafeZoneRadius(elapsed:number) {
  return elapsed < 180 ? Math.max(FINAL_ZONE_RADIUS,11-8.8*elapsed/180) : FINAL_ZONE_RADIUS;
}
export const COLORS = ['#ff765e','#f4c95d','#68d6cb','#b69aff','#ff8fc5','#a8e36a'];
export type Player = { id:string; name:string; color:string; x:number; y:number; z:number; vy:number; angle:number; alive:boolean; connected:boolean; grounded:boolean; eliminatedAt:number; coyoteTime:number; jumpBuffer:number; coyoteJump:boolean; jumpSeq:number; bumpCooldown:number; bumpSeq:number; input:{x:number; z:number; jump:boolean}; ready:boolean };
export type Tile = { id:string; x:number; z:number; status:'solid'|'warning'|'gone'; deadline:number };
export type HazardKind = 'wave'|'rocks'|'wind'|'quake';
export type Phase = 'lobby'|'countdown'|'playing'|'result';
export class Game {
  players = new Map<string,Player>(); tiles:Tile[] = []; phase:Phase='lobby'; elapsed=0; countdown=0; zone=11; winner=''; resultReason=''; collapseClock=0;
  finalIslandOrder:string[]=[]; finalIslandIndex=0; finalIslandNextWarning=180; finalIslandCollapseStarted=false; finalIslandExhausted=false;
  get suddenDeath(){return this.elapsed>=SUDDEN_DEATH_START;}
  isFinalPlatformTile(tile:Tile){return Math.hypot(tile.x,tile.z)<=FINAL_PLATFORM_RADIUS;}
  reachableTilesFrom(x:number,z:number,maxDistance=JUMP_HORIZONTAL_REACH){return this.tiles.filter(tile=>tile.status==='solid'&&Math.hypot(tile.x-x,tile.z-z)<=maxDistance&&Math.hypot(tile.x,tile.z)<=this.zone);}
  hazard: {kind:HazardKind; start:number; direction:number; targets:string[]} | null = null;
  nextEvent=12;
  order:HazardKind[]=['wave','rocks','wind','quake'];
  sweep=0;
  bridge=0;
  constructor(private random = Math.random) { this.resetTiles(); }
  resetTiles() { this.tiles=[]; for(let x=-5;x<=5;x++) for(let z=-5;z<=5;z++) if(Math.hypot(x*2,z*2)<11) this.tiles.push({id:`${x},${z}`,x:x*2,z:z*2,status:'solid',deadline:0}); }
  add(id:string,name:string) { const used=new Set([...this.players.values()].map(p=>p.color)); const color=COLORS.find(c=>!used.has(c))!; const i=COLORS.indexOf(color); const p:Player={id,name,color,x:Math.cos(i*Math.PI/3)*3,y:0,z:Math.sin(i*Math.PI/3)*3,vy:0,angle:0,alive:true,connected:true,grounded:true,eliminatedAt:-1,coyoteTime:.12,jumpBuffer:0,coyoteJump:false,jumpSeq:0,bumpCooldown:0,bumpSeq:0,input:{x:0,z:0,jump:false},ready:false}; this.players.set(id,p); return p; }
  begin() { this.hazard=null;this.nextEvent=12;this.sweep=this.bridge=0; this.resetTiles(); this.elapsed=0; this.zone=11; this.winner=''; this.resultReason=''; this.collapseClock=0; this.finalIslandOrder=[];this.finalIslandIndex=0;this.finalIslandNextWarning=180;this.finalIslandCollapseStarted=false;this.finalIslandExhausted=false; let i=0; for(const p of this.players.values()) { p.x=Math.cos(i*Math.PI/3)*3;p.z=Math.sin(i*Math.PI/3)*3;p.y=0;p.vy=0;p.alive=true;p.grounded=true;p.eliminatedAt=-1;p.coyoteTime=.12;p.jumpBuffer=0;p.coyoteJump=false;p.jumpSeq=0;p.bumpCooldown=0;p.bumpSeq=0;p.ready=false;p.input={x:0,z:0,jump:false};i++; } this.phase='countdown';this.countdown=5; }
  input(id:string, raw:unknown) { const p=this.players.get(id); if(!p||!raw||typeof raw!=='object') return; const v=raw as Record<string,unknown>; if(typeof v.x!=='number'||typeof v.z!=='number'||!Number.isFinite(v.x)||!Number.isFinite(v.z)||typeof v.jump!=='boolean') return; let x=Math.max(-1,Math.min(1,v.x)), z=Math.max(-1,Math.min(1,v.z)); const n=Math.hypot(x,z); if(n>1){x/=n;z/=n} p.input={x,z,jump:p.input.jump||v.jump};if(v.jump)p.jumpBuffer=Math.max(p.jumpBuffer,.12); }
  get rotating(){return this.elapsed>24 && !this.hazard && this.nextEvent-this.elapsed>1}
  hazards() {
    this.sweep=this.elapsed*(.65+this.elapsed/450);
    this.bridge=3*Math.sin(this.elapsed*.65);
    if(this.elapsed>=this.nextEvent && this.elapsed<234){
      if(this.nextEvent===12){
        const offset=Math.floor(this.random()*3);
        this.order=['wave','rocks','wind','quake'];
        this.order.push(...this.order.splice(0,offset));
      }
      const kind=this.order.shift()!;
      this.order.push(kind);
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
        for(const tile of this.tiles) if(targets.includes(tile.id)) this.warn(tile,4);
      }
      this.nextEvent=this.elapsed+22-Math.min(8,this.elapsed/25);
    }
    if(this.hazard && this.elapsed>=this.hazard.start+3) this.hazard=null;
  }
  updateFinalIsland() {
    if(this.elapsed<180)return;
    if(!this.finalIslandCollapseStarted){
      const outer=['-1,0','1,0','0,-1','0,1'];
      for(let i=outer.length-1;i>0;i--){const j=Math.floor(this.random()*(i+1));[outer[i],outer[j]]=[outer[j],outer[i]];}
      this.finalIslandOrder=[...outer,'0,0'];
      this.finalIslandCollapseStarted=true;
      this.finalIslandNextWarning=180;
    }
    if(this.finalIslandIndex<this.finalIslandOrder.length&&this.elapsed>=this.finalIslandNextWarning){
      const tile=this.tiles.find(t=>t.id===this.finalIslandOrder[this.finalIslandIndex]);
      if(tile&&tile.status==='solid')this.warn(tile,4,true);
      this.finalIslandIndex++;
      this.finalIslandNextWarning+=5;
    }
  }
  tick(dt=STEP) { if(this.phase==='countdown'){this.countdown-=dt;if(this.countdown<=0)this.phase='playing';return} if(this.phase!=='playing')return; const oldBridge=this.bridge; this.elapsed+=dt; this.zone=getSafeZoneRadius(this.elapsed);
    this.hazards();
    this.updateFinalIsland();
    const gust=this.hazard?.kind==='wind'&&this.elapsed>=this.hazard.start ? this.hazard.direction*(1.4+this.elapsed/160) : 0;
    this.collapseClock-=dt; if(!this.hazard&&this.nextEvent-this.elapsed>5&&this.elapsed>15&&this.collapseClock<=0){const candidates=this.tiles.filter(t=>t.status==='solid'&&!this.isFinalPlatformTile(t)&&Math.hypot(t.x,t.z)>2.5);if(candidates.length){const t=candidates[Math.floor(this.random()*candidates.length)];this.warn(t,3);for(const n of this.tiles) if(n.status==='solid'&&!this.isFinalPlatformTile(n)&&Math.hypot(n.x-t.x,n.z-t.z)<2.1&&this.random()<.3)this.warn(n,4.5)}this.collapseClock=Math.max(1.5,5-this.elapsed/55)}
    for(const t of this.tiles) if(t.status==='warning'&&this.elapsed+1e-8>=t.deadline){t.status='gone';if(t.id==='0,0'&&this.finalIslandCollapseStarted)this.finalIslandExhausted=true;}
    for(const p of this.players.values()) {if(!p.alive)continue;// Only carry grounded riders over holes. Solid ground takes precedence.
    const onDeck=!this.finalIslandCollapseStarted&&Math.abs(p.x-oldBridge)<=1.45&&Math.abs(p.z)<=.65;
    if(p.grounded && onDeck && !this.tiles.some(t=>t.status!=='gone' && Math.abs(t.x-p.x)<=1 && Math.abs(t.z-p.z)<=1)){
      p.x+=this.bridge-oldBridge;
    }
    const input=p.input;if(!p.grounded)p.coyoteTime=Math.max(0,p.coyoteTime-dt);else p.coyoteTime=.12;p.coyoteJump=false;p.x+=(input.x*6+gust*(p.grounded?1:1.35))*dt;p.z+=input.z*6*dt;if(input.x||input.z)p.angle=Math.atan2(input.x,input.z);const wantsJump=input.jump||p.jumpBuffer>0;if(wantsJump&&(p.grounded||p.coyoteTime>0)){p.coyoteJump=!p.grounded;p.jumpSeq++;p.vy=gust?6.8:7.5;p.grounded=false;p.coyoteTime=0;p.jumpBuffer=0}else if(p.jumpBuffer>0)p.jumpBuffer=Math.max(0,p.jumpBuffer-dt);input.jump=false;p.vy-=18*dt;const previous=p.y;p.y+=p.vy*dt;const along=p.x*Math.cos(this.sweep)+p.z*Math.sin(this.sweep);
    const across=p.z*Math.cos(this.sweep)-p.x*Math.sin(this.sweep);
    if(this.rotating && Math.abs(along)<Math.min(5,this.zone) && Math.abs(across)<.24 && p.grounded && previous===0){
      p.x-=Math.sin(this.sweep)*.55;
      p.z+=Math.cos(this.sweep)*.55;
      // Start above the surface so the next descending crossing can land.
      p.vy=3;
      p.y=previous+p.vy*dt;
      p.grounded=false;
    }
    const ground=(!this.finalIslandCollapseStarted&&Math.abs(p.x-this.bridge)<1.45&&Math.abs(p.z)<.65||this.tiles.some(t=>t.status!=='gone'&&Math.abs(t.x-p.x)<=1&&Math.abs(t.z-p.z)<=1))&&Math.hypot(p.x,p.z)<=this.zone;if(ground&&previous>=0&&p.y<=0&&p.vy<=0){p.y=0;p.vy=0;p.grounded=true;p.coyoteTime=.12}else if(!ground){if(p.grounded)p.coyoteTime=.12;p.grounded=false}if(p.y< -4&&p.alive){p.alive=false;p.eliminatedAt=this.elapsed;}p.bumpCooldown=Math.max(0,p.bumpCooldown-dt); }
    // Contact bumps create a brief, readable shove rather than sticky body blocking.
    const contenders=[...this.players.values()].filter(p=>p.alive);
    for(let i=0;i<contenders.length;i++)for(let j=i+1;j<contenders.length;j++){
      const a=contenders[i],b=contenders[j];
      if(a.bumpCooldown>0||b.bumpCooldown>0||!a.grounded||!b.grounded)continue;
      let dx=b.x-a.x,dz=b.z-a.z;const distance=Math.hypot(dx,dz);
      if(distance>=.9)continue;
      if(distance<.001){dx=a.id.localeCompare(b.id)<=0?1:-1;dz=0}else{dx/=distance;dz/=distance;}
      const shove=(.9-distance)*.5+.04;
      a.x-=dx*shove;a.z-=dz*shove;b.x+=dx*shove;b.z+=dz*shove;
      a.bumpCooldown=b.bumpCooldown=.55;a.bumpSeq++;b.bumpSeq++;
    }
    if(this.finalIslandExhausted){for(const p of this.players.values())if(p.alive){p.alive=false;p.eliminatedAt=this.elapsed;}}
    const alive=[...this.players.values()].filter(p=>p.alive);if(alive.length===1){this.winner=alive[0].id;this.resultReason='last_survivor';this.phase='result'}else if(alive.length===0){this.winner='';this.resultReason='simultaneous_draw';this.phase='result'}else if(this.elapsed>=240){this.winner='';this.resultReason='timeout_draw';this.phase='result'}
  }
  warn(t:Tile,seconds:number,finalCollapse=false){if(this.isFinalPlatformTile(t)&&!finalCollapse)return;t.status='warning';t.deadline=this.elapsed+seconds}
  snapshot(){return {rotating:this.rotating,suddenDeath:this.suddenDeath,finalIslandCollapseStarted:this.finalIslandCollapseStarted,finalIslandIndex:this.finalIslandIndex,finalIslandExhausted:this.finalIslandExhausted,hazard:this.hazard,sweep:this.sweep,bridge:this.bridge,phase:this.phase,elapsed:this.elapsed,countdown:this.countdown,zone:this.zone,winner:this.winner,resultReason:this.resultReason,players:[...this.players.values()],tiles:this.tiles};}
}
