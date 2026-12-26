import { escapePlan } from '../server/game.ts';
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
    const plan=escapePlan(game,bot,targets,bot.grounded&&danger);
    if(plan)plans.set(bot,{...plan,at:game.elapsed+STEP,index:1,hazard:game.hazard,collapse:game.collapseClock});
    game.input(id,plan?.input??{x:0,z:0,jump:false});
  });
}
