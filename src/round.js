const island=72, interval=5, warning=4;
export const ROUND=Object.freeze({
  firstCrack:1, cape:6, opening:12, pressure:24, sudden:55, lastEvent:70,
  island, interval, warning, power:island+3*interval, continuous:island+3*interval+1.5,
  centerGone:island+4*interval+warning, timeout:island+30
});

// The midgame rotor follows one authoritative clock, independent from the
// terrain event cycle so simultaneous hazards never suppress its window.
// Four seconds before every window the renderer shows the amber warning pose.
export const ROTOR=Object.freeze({period:12,duration:5,finalDelay:1.5,finalDuration:2});

// Final-showdown rhythm. After each final rotor window, the center pivot
// telegraphs a short radial surge. Leaving the center square for an outer
// tile avoids it; the collision change is deterministic and shared by every
// client through the same clock as the rotor.
export const DUEL=Object.freeze({warning:1.5,duration:1});
export function duelSurge(time){
  const inactive={warning:false,active:false,remaining:0,progress:0,cycle:0};
  if(time<ROUND.island+ROTOR.finalDelay||time>=ROUND.continuous)return inactive;
  const cycle=(time-ROUND.island-ROTOR.finalDelay+ROUND.interval)%ROUND.interval;
  const warningStart=ROTOR.finalDuration;
  const activeStart=warningStart+DUEL.warning;
  const active=cycle>=activeStart&&cycle<activeStart+DUEL.duration;
  const warning=cycle>=warningStart&&cycle<activeStart;
  if(!warning&&!active)return {...inactive,cycle};
  const remaining=active?activeStart+DUEL.duration-cycle:activeStart-cycle;
  const progress=active?(cycle-activeStart)/DUEL.duration:(cycle-warningStart)/DUEL.warning;
  return {warning,active,remaining,progress,cycle};
}

export function rotorActive(time){
  if(time>=ROUND.continuous)return true;
  if(time>=ROUND.island){
    const cycle=(time-ROUND.island)%ROUND.interval;
    return cycle>=ROTOR.finalDelay&&cycle<ROTOR.finalDelay+ROTOR.finalDuration;
  }
  if(time<ROUND.pressure)return false;
  return (time-ROUND.pressure)%ROTOR.period<ROTOR.duration;
}

export function nextRotorStart(time){
  if(time>=ROUND.island)return time;
  if(time<ROUND.pressure)return ROUND.pressure;
  const cycleStart=ROUND.pressure+Math.floor((time-ROUND.pressure)/ROTOR.period)*ROTOR.period;
  if(time<cycleStart+ROTOR.duration)return time;
  const next=cycleStart+ROTOR.period;
  return next<ROUND.island?next:Number.POSITIVE_INFINITY;
}

export function rotorWarning(time){
  if(time>=ROUND.island||rotorActive(time))return false;
  if(time<ROUND.pressure)return time>=ROUND.pressure-ROUND.warning;
  const next=nextRotorStart(time);
  return Number.isFinite(next)&&next-time<=ROUND.warning+1e-9;
}

export function arenaAspect(width,height){
  return width/Math.max(1,height);
}
export function cameraFit(zone,aspect,fov){
  const half=Math.atan(Math.tan(fov*Math.PI/360)*Math.min(1,aspect));
  const pitch=aspect<.8?1.12:aspect>2?.96:.92;
  const radius=Math.max(4.3,zone+1.05);
  const distance=radius/Math.sin(half);
  return {y:distance*Math.sin(pitch),z:distance*Math.cos(pitch)};
}

// A slow lateral drift opens the center between passes. Fade before the last ledge.
export function sweepOffset(t){
  const reach=Math.max(0,Math.min(1.65,(t-32)*.45,(ROUND.island-t)*.45));
  return reach>0?Math.sin(t*.42)*reach:0;
}

export function sweepAngle(t){return t*(.65+t/450)}

// Shared collision dimensions and short airborne impulse, in world units.
export const BAR=Object.freeze({halfLength:5,halfWidth:.24,guard:.94});
