import { ROUND, sweepOffset, sweepAngle } from './round.js';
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
  game.countdown=2;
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
    if((game.elapsed>=ROUND.power||(!easy&&game.rotating)) && bot.grounded){
      const center=game.tiles.find(tile=>tile.id==='0,0');
      const lead=expert?2:skilled?3:easy?6:4;
      const impact=game.elapsed+lead*STEP;
      const angle=sweepAngle(impact);
      const distance=Math.abs(bot.z*Math.cos(angle)-bot.x*Math.sin(angle)-sweepOffset(impact));
      if(center?.status==='solid'&&Math.hypot(bot.x,bot.z)<3&&sweepActive(impact,game.hazard,game.nextEvent)&&distance<.28){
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
    // Commit only when facing a rival. A jump counter needs a simulated landing.
    if(bot.grounded&&game.elapsed>2){
      const tickNow=Math.round(game.elapsed/STEP);
      for(const rival of game.players.values()){
        if(!rival.alive||rival===bot)continue;
        const dx=rival.x-bot.x,dz=rival.z-bot.z;
        const distance=Math.hypot(dx,dz);
        if(distance>2.1)continue;
        if(rival.shove.windup===(expert?5:skilled?4:2)&&!easy&&
           dx*Math.sin(rival.shove.facing)+dz*Math.cos(rival.shove.facing)<-.68*distance){
          plans.delete(bot);
          const refuge=game.tiles.find(tile=>tile.status==='solid'&&Math.abs(tile.x-bot.x)<=1&&Math.abs(tile.z-bot.z)<=1);
          const dodge=refuge&&leg(game,bot,refuge,true);
          if(!dodge)continue;
          game.input(id,dodge.input);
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
    // Stagger decisions, then aim beside a rival in alternating approach windows.
    // The target is only a preference. The escape planner still validates each leg.
    const patrol=Math.floor((game.elapsed+index*.8)/(easy?5:expert?2.8:3.6))+index*2;
    const radius=danger?0:Math.min(game.zone-1.1,[.71,.55,.8][index%3]*game.zone);
    let x=radius*Math.cos(patrol),z=radius*Math.sin(patrol);
    if(!danger&&game.elapsed>ROUND.opening&&game.elapsed<ROUND.island&&!easy&&
       (patrol+index)%(expert?2:skilled?3:4)===0){
      let nearest=5;
      for(const rival of game.players.values()){
        if(!rival.alive||rival===bot)continue;
        const distance=Math.hypot(rival.x-bot.x,rival.z-bot.z);
        if(distance>=nearest)continue;
        nearest=distance;
        x=rival.x+.75*Math.sin(index*2);
        z=rival.z+.75*Math.cos(index*2);
      }
    }
    const targets=game.tiles.filter(t=>t.status==='solid'&&Math.hypot(t.x-bot.x,t.z-bot.z)<=4.8);
    // Hold a selected approach between decisions. Different bots contest different banks.
    if(!danger&&game.elapsed<ROUND.sudden&&Math.hypot(x,z)>=radius-.01){
      const side=(index%2?1:-1)*(Math.floor(game.elapsed/(easy?12:skilled?7:9))%2?1:-1);
      x=side*radius*.8;
      z=Math.sin(patrol)*radius*.72;
    }
    targets.sort((a,b)=>Math.hypot(a.x-x,a.z-z)-Math.hypot(b.x-x,b.z-z));
    // Distinct approach points on the center tile reduce synchronized camping.
    // Retain the original tile reference for warning invalidation.
    const center=targets.find(t=>t.id==='0,0');
    if(center&&game.elapsed>=ROUND.island){
      const angle=index*2*Math.PI/3+patrol*.25;
      targets[targets.indexOf(center)]={...center,x:.56*Math.cos(angle),z:.56*Math.sin(angle)};
    }
    const plan=escapePlan(game,bot,targets,bot.grounded&&danger);
    if(plan&&plan.tile.id==='0,0')plan.tile=center;
    if(plan)plans.set(bot,{...plan,at:game.elapsed+STEP,index:1,hazard:game.hazard,collapse:game.collapseClock});
    game.input(id,plan?.input??{x:0,z:0,jump:false});
  });
}
