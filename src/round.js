const island=72, interval=5, warning=4;
export const ROUND=Object.freeze({
  firstCrack:1, cape:6, opening:12, pressure:24, sudden:55, lastEvent:70,
  island, interval, warning, power:island+3*interval, continuous:island+3*interval+1.5,
  centerGone:island+4*interval+warning, timeout:island+30
});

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
