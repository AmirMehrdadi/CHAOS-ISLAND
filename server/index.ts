import { Server, Room, Client, matchMaker, createRouter, createEndpoint } from '@colyseus/core';
import { WebSocketTransport } from '@colyseus/ws-transport';
import { Game, STEP } from './game.js';

const log=(event:string, details:Record<string,unknown>={})=>console.log(JSON.stringify({time:new Date().toISOString(),event,...details}));
class IslandRoom extends Room {
  maxClients=6; game=new Game(); code='';
  rates=new Map<string,{credit:number,at:number,lastSequence:number}>();
  async onCreate() {
    // Codes are looked up via matchmaking metadata, not client-supplied state.
    const alphabet='ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
    do { this.code=Array.from({length:6},()=>alphabet[Math.floor(Math.random()*alphabet.length)]).join(''); } while((await matchMaker.query({name:'island'})).some(r=>r.metadata?.code===this.code));
    await this.setPrivate(true);
    await this.setMetadata({code:this.code});
    this.onMessage('input',(client,data)=>{
      const id=client.sessionId;
      const player=this.game.players.get(id);
      if(!player?.connected||this.game.phase!=='playing')return;
      // Jitter can batch a jump and a direction change into one network read.
      // Allow four messages together, replenishing one credit every 30 ms.
      const now=performance.now();
      const budget=this.rates.get(id)??{credit:120,at:now,lastSequence:0};
      budget.credit=Math.min(120,budget.credit+now-budget.at);
      budget.at=now;
      if(budget.credit<30)return;
      budget.credit-=30;
      this.rates.set(id,budget);
      const ack=player.ack;
      this.game.input(id,data);
      if(player.ack>ack)budget.lastSequence=now;
    });
    this.onMessage('clock',(client,sent)=>{
      if(Number.isFinite(sent))client.send('clock',{sent,server:performance.now()});
    });
    this.onMessage('ready',client=>{
      const player=this.game.players.get(client.sessionId);
      if(player && this.game.phase==='lobby') player.ready=!player.ready;
    });
    this.onMessage('start',client=>{if(this.game.phase==='lobby'&&this.clients[0]?.sessionId===client.sessionId&&this.game.players.size>=2&&[...this.game.players.values()].every(p=>p.connected&&(p.id===client.sessionId||p.ready)))this.game.begin()});
    this.onMessage('rematch',client=>{const p=this.game.players.get(client.sessionId);if(this.game.phase!=='result'||!p||!p.connected)return;p.ready=!p.ready;this.evaluateRematch()});
    let lastSummary='';
    let lastSent=0;
    this.setSimulationInterval(()=>{
      // Sequenced clients send at 20 Hz. Stop stale movement after seven missed updates.
      const time=performance.now();
      for(const player of this.game.players.values()){
        if(player.ack && time-(this.rates.get(player.id)?.lastSequence??0)>350){
          player.input.x=player.input.z=0;
        }
      }
      const paused=this.game.phase==='countdown' &&
        [...this.game.players.values()].some(player=>!player.connected);
      if(!paused)this.game.tick();
      const host=this.clients[0]?.sessionId;
      const now=Date.now();
      if(this.game.phase==='lobby'||this.game.phase==='result'){
        const summary=JSON.stringify([this.game.phase,host,[...this.game.players.values()].map(p=>[p.id,p.ready,p.connected])]);
        if(summary===lastSummary&&now-lastSent<1000)return;
        lastSummary=summary;
      }else lastSummary='';
      this.broadcast('snapshot',{...this.game.snapshot(),stamp:performance.now(),code:this.code,host});
      lastSent=now;
    },STEP*1000);
    log('room_created',{roomId:this.roomId,code:this.code});
  }
  evaluateRematch() {
    if(this.game.phase!=='result'&&this.game.phase!=='countdown')return;
    if(this.game.players.size<2){
      this.game.phase='lobby';
      this.game.countdown=0;
      for(const player of this.game.players.values())player.ready=false;
      return;
    }
    if(this.game.phase!=='result')return;
    const players=[...this.game.players.values()];
    if(players.length>=2&&players.every(p=>p.connected&&p.ready))this.game.begin();
  }
  onJoin(client:Client,options:{name?:unknown}) {if(this.game.phase!=='lobby')throw new Error('Round already started');const name=typeof options.name==='string'?options.name.trim().slice(0,16):'';this.game.add(client.sessionId,name||'PLAYER');log('player_joined',{roomId:this.roomId,sessionId:client.sessionId});}
  onDrop(client:Client) {
    const player=this.game.players.get(client.sessionId);
    if(!player)return;
    player.connected=false;
    player.shove.windup=0;
    player.shove.queued=false;
    player.ready=false;
    player.input={x:0,z:0,jump:false};
    // Colyseus 0.17 calls onLeave after the reservation expires.
    this.allowReconnection(client,20);
  }
  onReconnect(client:Client) {
    const player=this.game.players.get(client.sessionId);
    if(!player)return;
    player.connected=true;
    this.evaluateRematch();
  }
  onLeave(client:Client) {
    if(!this.game.players.has(client.sessionId))return;
    this.game.leave(client.sessionId);
    this.rates.delete(client.sessionId);
    this.evaluateRematch();
    log('player_left',{roomId:this.roomId,sessionId:client.sessionId});
  }
  onDispose(){log('room_disposed',{roomId:this.roomId})}
}
const port=Number(process.env.PORT||2567);
const server=new Server({transport:new WebSocketTransport()});
// The 0.17 router also installs the SDK matchmaking routes and CORS headers.
server.router=createRouter({
  health:createEndpoint('/',{method:'GET'},async()=>new Response('CHAOS ISLAND server')),
  lookup:createEndpoint('/room/:code',{method:'GET'},async ctx=>{
    const code=ctx.params.code.toUpperCase();
    if(!/^[A-Z2-9]{6}$/.test(code))return Response.json({},{status:400});
    const rooms=await matchMaker.query({name:'island'});
    const found=rooms.find(r=>r.metadata?.code===code&&!r.locked);
    return Response.json({roomId:found?.roomId??null});
  })
});
server.define('island',IslandRoom);
server.listen(port,process.env.ARENA_BIND).then(()=>log('listening',{port})).catch(e=>{
  log('fatal',{error:String(e)});
  process.exit(1);
});
