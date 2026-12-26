export const STEP = 1 / 20;
export const COLORS = ['#ff765e','#f4c95d','#68d6cb','#b69aff','#ff8fc5','#a8e36a'];
export type Player = { id:string; name:string; color:string; x:number; y:number; z:number; vy:number; angle:number; alive:boolean; connected:boolean; grounded:boolean; input:{x:number; z:number; jump:boolean}; ready:boolean };
export type Tile = { id:string; x:number; z:number; status:'solid'|'warning'|'gone'; deadline:number };
export type Phase = 'lobby'|'countdown'|'playing'|'result';
export class Game {
  players = new Map<string,Player>(); tiles:Tile[] = []; phase:Phase='lobby'; elapsed=0; countdown=0; zone=11; winner=''; collapseClock=0;
  constructor(private random = Math.random) { this.resetTiles(); }
  resetTiles() { this.tiles=[]; for(let x=-5;x<=5;x++) for(let z=-5;z<=5;z++) if(Math.hypot(x*2,z*2)<11) this.tiles.push({id:`${x},${z}`,x:x*2,z:z*2,status:'solid',deadline:0}); }
  add(id:string,name:string) { const used=new Set([...this.players.values()].map(p=>p.color)); const color=COLORS.find(c=>!used.has(c))!; const i=COLORS.indexOf(color); const p:Player={id,name,color,x:Math.cos(i*Math.PI/3)*3,y:0,z:Math.sin(i*Math.PI/3)*3,vy:0,angle:0,alive:true,connected:true,grounded:true,input:{x:0,z:0,jump:false},ready:false}; this.players.set(id,p); return p; }
  begin() { this.resetTiles(); this.elapsed=0; this.zone=11; this.winner=''; this.collapseClock=0; let i=0; for(const p of this.players.values()) { p.x=Math.cos(i*Math.PI/3)*3;p.z=Math.sin(i*Math.PI/3)*3;p.y=0;p.vy=0;p.alive=true;p.grounded=true;p.ready=false;p.input={x:0,z:0,jump:false};i++; } this.phase='countdown';this.countdown=5; }
  input(id:string, raw:unknown) { const p=this.players.get(id); if(!p||!raw||typeof raw!=='object') return; const v=raw as Record<string,unknown>; if(typeof v.x!=='number'||typeof v.z!=='number'||!Number.isFinite(v.x)||!Number.isFinite(v.z)||typeof v.jump!=='boolean') return; let x=Math.max(-1,Math.min(1,v.x)), z=Math.max(-1,Math.min(1,v.z)); const n=Math.hypot(x,z); if(n>1){x/=n;z/=n} p.input={x,z,jump:p.input.jump||v.jump}; }
  tick(dt=STEP) { if(this.phase==='countdown'){this.countdown-=dt;if(this.countdown<=0)this.phase='playing';return} if(this.phase!=='playing')return; this.elapsed+=dt; this.zone=Math.max(2.2,11-8.8*this.elapsed/180);
    this.collapseClock-=dt; if(this.elapsed>15&&this.collapseClock<=0){const candidates=this.tiles.filter(t=>t.status==='solid'&&Math.hypot(t.x,t.z)>2.5);if(candidates.length){const t=candidates[Math.floor(this.random()*candidates.length)];this.warn(t,3);for(const n of this.tiles) if(n.status==='solid'&&Math.hypot(n.x-t.x,n.z-t.z)<2.1&&this.random()<.3)this.warn(n,4.5)}this.collapseClock=Math.max(1.5,5-this.elapsed/55)}
    for(const t of this.tiles) if(t.status==='warning'&&this.elapsed>=t.deadline)t.status='gone';
    for(const p of this.players.values()) {if(!p.alive)continue;const input=p.input;p.x+=input.x*6*dt;p.z+=input.z*6*dt;if(input.x||input.z)p.angle=Math.atan2(input.x,input.z);if(input.jump&&p.grounded){p.vy=7.5;p.grounded=false}input.jump=false;p.vy-=18*dt;const previous=p.y;p.y+=p.vy*dt;const ground=this.tiles.some(t=>t.status!=='gone'&&Math.abs(t.x-p.x)<=1&&Math.abs(t.z-p.z)<=1)&&Math.hypot(p.x,p.z)<=this.zone;if(ground&&previous>=0&&p.y<=0&&p.vy<=0){p.y=0;p.vy=0;p.grounded=true}else if(!ground)p.grounded=false;if(p.y< -4)p.alive=false; }
    const alive=[...this.players.values()].filter(p=>p.alive); if(alive.length<=1){this.winner=alive[0]?.id||'';this.phase='result'} else if(this.elapsed>=240){this.winner='';this.phase='result'}
  }
  warn(t:Tile,seconds:number){t.status='warning';t.deadline=this.elapsed+seconds}
  snapshot(){return {phase:this.phase,elapsed:this.elapsed,countdown:this.countdown,zone:this.zone,winner:this.winner,players:[...this.players.values()],tiles:this.tiles};}
}
