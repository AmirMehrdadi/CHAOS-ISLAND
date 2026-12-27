import { escapePlan, leg, sweepActive } from '../server/game.ts';
import { Game, STEP } from '../server/game.ts';

// Solo uses the same fixed-step rules as an online room. Bots only submit inputs.
export function createSolo(name, onSnapshot, difficulty = 'Normal') {
  const game = new Game();
  const human = 'solo-player';
  game.add(human, name || 'PLAYER');
  const bots = ['MANGO BOT', 'COCONUT BOT', 'LIME BOT'].map((name, i) => {
    const id = `bot-${i}`;
    game.add(id, name);
    return id;
  });
  game.begin();
  const timer = setInterval(() => {
    updateBots(game, bots, difficulty);
    game.tick();
    onSnapshot(structuredClone({ ...game.snapshot(), code: 'SOLO', host: human, solo: true }));
  }, STEP * 1000);
  return {
    sessionId: human,
    send(type, data) {
      if (type === 'input') game.input(human, data);
      if (type === 'rematch' && game.phase === 'result') game.begin();
    },
    close() { clearInterval(timer); }
  };
}

const plans=new WeakMap();
export function updateBots(game, bots, difficulty = 'Normal') {
  const easy = difficulty === 'Easy';
  const expert = difficulty === 'INSANE';
  const skilled = expert || difficulty === 'Hard';
  if (game.phase !== 'playing') return;
  bots.forEach((id, index) => {
    const bot = game.players.get(id);
    if (!bot?.alive) return;
    // On the last square, approach separate corners and jump before contact.
    // Use ordinary input and the public sweep schedule for every difficulty.
    if(game.elapsed>=135 && bot.grounded){
      const center=game.tiles.find(tile=>tile.id==='0,0');
      const lead=expert?2:skilled?3:easy?6:4;
      const impact=game.elapsed+lead*STEP;
      const angle=impact*(.65+impact/450);
      const distance=Math.abs(bot.z*Math.cos(angle)-bot.x*Math.sin(angle));
      if(center?.status==='solid'&&sweepActive(impact,game.hazard,game.nextEvent)&&distance<.28){
        const heading=index*2*Math.PI/3+Math.floor(game.elapsed)*.35;
        const refuge={...center,x:.58*Math.cos(heading),z:.58*Math.sin(heading)};
        const dodge=leg(game,bot,refuge,true);
        if(dodge){
          plans.set(bot,{...dodge,tile:center,at:game.elapsed+STEP,index:1,
            hazard:game.hazard,collapse:game.collapseClock});
          game.input(id,dodge.input);
          return;
        }
      }
    }
    // Commit only when already facing a nearby rival. Jump to evade a visible tell.
    if(bot.grounded&&game.elapsed>2){
      const tickNow=Math.round(game.elapsed/STEP);
      for(const rival of game.players.values()){
        if(!rival.alive||rival===bot)continue;
        const dx=rival.x-bot.x,dz=rival.z-bot.z;
        const distance=Math.hypot(dx,dz);
        if(distance>2.1)continue;
        if(rival.shove.windup===(expert?3:skilled?4:5)&&!easy&&
           dx*Math.sin(rival.shove.facing)+dz*Math.cos(rival.shove.facing)<-.68*distance){
          plans.delete(bot);
          game.input(id,{...bot.input,jump:true});
          return;
        }
        if(!bot.shove.cooldown&&(tickNow+index*3)%(easy?24:skilled?8:14)===0&&
           dx*Math.sin(bot.angle)+dz*Math.cos(bot.angle)>.75*distance){
          game.input(id,{...bot.input,shove:true});
        }
      }
    }
    const previous=plans.get(bot);
    const command=previous?.commands[previous.index];
    if(command && previous.at===game.elapsed && previous.tile.status==='solid' &&
       previous.hazard===game.hazard && previous.collapse===game.collapseClock+STEP &&
       Math.hypot(command.fromX-bot.x,command.fromZ-bot.z,command.fromY-bot.y)<.00001){
      previous.index++;
      previous.at+=STEP;
      previous.collapse=game.collapseClock;
      game.input(id,command);
      return;
    }
    plans.delete(bot);
    const tick = Math.round(game.elapsed / STEP);
    if(easy && (tick+index)%6!==0 && !bot.input.x && !bot.input.z)return;
    const under = game.tiles.find(t=>t.status!=='gone'&&Math.abs(t.x-bot.x)<=1&&Math.abs(t.z-bot.z)<=1);
    const danger=!under||under.status==='warning'||Math.hypot(bot.x,bot.z)>game.zone-1;
    const patrol=Math.floor(game.elapsed/4)+index*2;
    const radius=danger?0:expert?1.6:skilled?2:easy?4:3;
    const x=radius*Math.cos(patrol),z=radius*Math.sin(patrol);
    const targets=game.tiles.filter(t=>t.status==='solid'&&Math.hypot(t.x-bot.x,t.z-bot.z)<=4.8);
    targets.sort((a,b)=>Math.hypot(a.x-x,a.z-z)-Math.hypot(b.x-x,b.z-z));
    // Distinct approach points on the center tile reduce synchronized camping.
    // Retain the original tile reference for warning invalidation.
    const center=targets.find(t=>t.id==='0,0');
    if(center&&game.elapsed>=120){
      const angle=index*2*Math.PI/3+patrol*.25;
      targets[targets.indexOf(center)]={...center,x:.56*Math.cos(angle),z:.56*Math.sin(angle)};
    }
    const plan=escapePlan(game,bot,targets,bot.grounded&&danger);
    if(plan&&plan.tile.id==='0,0')plan.tile=center;
    if(plan)plans.set(bot,{...plan,at:game.elapsed+STEP,index:1,hazard:game.hazard,collapse:game.collapseClock});
    game.input(id,plan?.input??{x:0,z:0,jump:false});
  });
}
