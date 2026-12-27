import { ROUND, sweepAngle } from './round.js';
import { movePlayer, sweepActive, STEP, getSafeZoneRadius } from '../server/game.ts';

export class Motion {
  sequence=0;
  pending=[];
  frames=[];
  local=null;
  state=null;

  receive(state,id,now){
    if(state.phase!=='playing'){
      this.frames=[];
      this.pending=[];
      this.local=null;
      this.state=null;
      return;
    }
    if(this.state && state.elapsed<this.state.elapsed)return;
    const player=state.players.find(p=>p.id===id);
    this.frames.push({now,players:state.players});
    if(this.frames.length>12)this.frames.shift();
    this.state=state;
    this.local=player?.alive?{...player}:null;
    this.sequence=Math.max(this.sequence,player?.ack||0);
    this.pending=this.local?this.pending.filter(input=>input.seq>player.ack):[];
    this.time=state.elapsed;
    for(const input of this.pending)this.advance(input);
  }

  // Preview unsent controls without accumulating extra movement between ticks.
  preview(input,fraction){
    if(!this.local||fraction<=0)return this.local;
    const original=this.local;
    const time=this.time;
    this.local={...original};
    this.advance(input);
    const next=this.local;
    this.local=original;
    this.time=time;
    const f=Math.min(1,fraction);
    return {...next,x:original.x+(next.x-original.x)*f,
      y:original.y+(next.y-original.y)*f,z:original.z+(next.z-original.z)*f};
  }

  advance(input){
    const p=this.local;
    const s=this.state;
    const oldBridge=s.bridge+3*(Math.sin(this.time*.65)-Math.sin(s.elapsed*.65));
    this.time+=STEP;
    const t=this.time;
    const wind=s.hazard?.kind==='wind'&&t>=s.hazard.start&&t<s.hazard.start+3 ?
      s.hazard.direction*(1.4+t/160):0;
    const x=Math.max(-1,Math.min(1,input.x)),z=Math.max(-1,Math.min(1,input.z));
    const norm=Math.max(1,Math.hypot(x,z));
    p.input={x:x/norm,z:z/norm,jump:input.jump};
    if(input.jump)p.jumpBuffer=.12;
    movePlayer(p,{
      tiles:s.tiles,at:t,
      bridge:3*Math.sin(t*.65),zone:getSafeZoneRadius(t),
      sweep:sweepAngle(t),rotating:sweepActive(t,s.hazard,s.nextEvent),finalIslandCollapseStarted:t>=ROUND.island
    },oldBridge,wind);
  }

  submit(input){
    const packet={...input,seq:++this.sequence};
    if(this.local){
      this.pending.push(packet);
      if(this.pending.length>40)this.pending.shift();
      this.advance(packet);
    }
    return packet;
  }

  remote(id,now){
    const at=now-100;
    const right=this.frames.findIndex(frame=>frame.now>=at);
    const b=this.frames[right<0?this.frames.length-1:right];
    const end=b?.players.find(p=>p.id===id);
    if(!end||right<=0)return end;
    const a=this.frames[right-1];
    const start=a.players.find(p=>p.id===id);
    if(!start||b.now===a.now)return end;
    const f=(at-a.now)/(b.now-a.now);
    return {...end,x:start.x+(end.x-start.x)*f,y:start.y+(end.y-start.y)*f,z:start.z+(end.z-start.z)*f};
  }
}
