export function collapse(status,deadline,time){
  const age=time-deadline;
  const warning=status==='warning'&&age<0;
  const sink=status!=='solid'&&!warning?Math.min(1,Math.max(0,age/.45)):0;
  return {
    visible:sink<1,
    supported:status==='solid'||warning,
    shake:warning&&age>=-2?Math.sin(age*25)*.035:0,
    tilt:warning?Math.max(0,1+age/.6)*.08:sink?.08+sink*.4:0,
    depth:sink*2.6
  };
}

export function standings(players,elapsed){
  return players.map(p=>{
    const time=p.alive?elapsed:p.eliminatedAt;
    const rank=1+players.filter(other=>!p.alive&&(other.alive||other.eliminatedAt>time)).length;
    return {name:p.name,rank,time,reason:p.alive?'Survived':p.reason||'Eliminated'};
  }).sort((a,b)=>a.rank-b.rank);
}

// Clip tile and deck fragments at the same world-space radius as player support.
export function clipGround(material,radius){
  material.onBeforeCompile=shader=>{
    shader.uniforms.safeRadius=radius;
    shader.vertexShader='varying vec2 groundXZ;\n'+shader.vertexShader.replace(
      '#include <begin_vertex>',
      '#include <begin_vertex>\n groundXZ=(modelMatrix*vec4(position,1.0)).xz;'
    );
    shader.fragmentShader='varying vec2 groundXZ; uniform float safeRadius;\n'+shader.fragmentShader.replace(
      '#include <color_fragment>',
      '#include <color_fragment>\n if(length(groundXZ)>safeRadius) discard;'
    );
  };
}
