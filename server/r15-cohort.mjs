// Reproduction of the R14 independent three-style controller contract.
// Seeds, cadence, start order and decisions stay identical across difficulty.
import { Game } from './game.ts';
import { updateBots } from '../src/solo.js';
import { sweepOffset } from '../src/round.js';

function randomFrom(seed){
  return ()=>{seed=seed*16807%2147483647;return seed/2147483647};
}

function direct(game,player,ids,style){
  const radius=Math.hypot(player.x,player.z);
  const warning=game.tiles.some(tile=>tile.status==='warning'&&
    Math.abs(tile.x-player.x)<=1&&Math.abs(tile.z-player.z)<=1);
  const crossing=player.z*Math.cos(game.sweep)-player.x*Math.sin(game.sweep)-sweepOffset(game.elapsed);
  const danger=warning||radius>game.zone-1;
  const jump=player.grounded&&(danger||(game.rotating&&radius<5&&Math.abs(crossing)<.7));
  let x=0,z=0,shove=false;
  if(style==='chase'&&!danger){
    let best=Infinity;
    for(const id of ids){
      const other=game.players.get(id);
      if(!other.alive)continue;
      const dx=other.x-player.x,dz=other.z-player.z;
      const distance=Math.hypot(dx,dz);
      if(distance>=best)continue;
      best=distance;
      if(distance<=.1){x=z=0;shove=false;continue}
      x=dx/distance;
      z=dz/distance;
      shove=distance<2.1&&!player.shove.cooldown&&player.grounded;
    }
  }else if(radius>.55){
    x=-player.x/radius;z=-player.z/radius;
  }
  game.input(player.id,{x,z,jump,shove});
}

function measure(difficulty,style,seed){
  const game=new Game(randomFrom(seed));
  const person=game.add('human','REVIEW');
  const ids=['a','b','c'];
  const bots=ids.map(id=>game.add(id,id));
  game.begin();
  const checkpoints={30:0,60:0,90:0};
  let decision=0,firstDeath=null,samples=0,inside=0,early=0,innerEarly=0,near=0;
  let pushes=0,sweeps=0;
  while(game.phase!=='result'&&game.elapsed<=155){
    updateBots(game,ids,difficulty);
    if(game.phase==='playing'&&style!=='idle'&&person.alive&&game.elapsed>=decision){
      decision=game.elapsed+.15;
      direct(game,person,ids,style);
    }
    game.tick();
    if(firstDeath===null&&[...game.players.values()].some(p=>!p.alive))firstDeath=game.elapsed;
    if(game.phase!=='playing')continue;
    for(const p of bots){
      if(!p.alive)continue;
      if(game.elapsed<=90){
        samples++;
        const center=Math.hypot(p.x,p.z)<4;
        if(center)inside++;
        if(game.elapsed<=30){
          early++;
          if(center)innerEarly++;
        }
      }
      if(game.elapsed>=6&&game.elapsed<=10&&p.x>=5&&p.z<=-1)near++;
    }
    for(const mark of [30,60,90])if(game.elapsed>=mark&&game.elapsed-.05<mark)
      checkpoints[mark]=bots.filter(p=>p.alive).length;
  }
  if(game.phase!=='result')throw Error('Unresolved '+difficulty+'/'+style+'/'+seed);
  const causes={};
  for(const p of game.players.values()){
    sweeps+=p.barSeq??0;
    pushes+=p.shove.hits;
    if(!p.alive)causes[p.reason]=(causes[p.reason]??0)+1;
  }
  return {difficulty,style,seed,round:game.elapsed,firstDeath,win:game.winner==='human',
    result:game.resultReason,winner:game.winner,reason:person.reason||'Survived',
    wait:person.alive?0:game.elapsed-person.eliminatedAt,
    botInnerFirst90:inside/Math.max(1,samples),botInnerFirst30:innerEarly/Math.max(1,early),
    capeNear:near,botsAlive30:checkpoints[30],botsAlive60:checkpoints[60],botsAlive90:checkpoints[90],
    attempts:person.shove.attempts,hits:person.shove.hits,botHits:pushes-person.shove.hits,sweeps,causes};
}

const rows=[];
for(const difficulty of ['Easy','Normal','Hard','INSANE'])
  for(const style of ['idle','chase','cautious'])
    for(let seed=1;seed<=8;seed++)rows.push(measure(difficulty,style,seed));
console.log(JSON.stringify(rows));
