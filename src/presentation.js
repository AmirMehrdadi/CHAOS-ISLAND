export function collapse(status,deadline,time,out={}){
  const age=time-deadline;
  const warning=status==='warning'&&age<0;
  const sink=status!=='solid'&&!warning?Math.min(1,Math.max(0,age/.45)):0;
  out.visible=sink<1;
  out.supported=status==='solid'||warning;
  out.shake=warning&&age>=-2?Math.sin(age*25)*.035:0;
  out.tilt=warning?Math.max(0,1+age/.6)*.08:sink?.08+sink*.4:0;
  out.depth=sink*2.6;
  return out;
}

export function standings(players,elapsed){
  return players.map(p=>{
    const time=p.alive?elapsed:p.eliminatedAt;
    const rank=1+players.filter(other=>!p.alive&&(other.alive||other.eliminatedAt>time)).length;
    return {id:p.id,name:p.name,rank,time,reason:p.alive?'Survived':p.reason||'Eliminated'};
  }).sort((a,b)=>a.rank-b.rank);
}

// Clip tile and deck fragments at the same world-space radius as player support.
export function clipGround(material,radius,turf=false){
  // Continuous world coordinates bridge solid tile seams. Warning surfaces keep
  // their own high contrast paint, and the same radial discard applies to both.
  const coastline=turf?`
    vec2 uvIsland=groundXZ;
    float grove=sin(uvIsland.x*.65+sin(uvIsland.y*.79))+
                cos(uvIsland.y*.84+uvIsland.x*.65);
    float grain=fract(sin(dot(floor(uvIsland*9.),vec2(12.9898,78.233)))*43758.545);
    float inlet=sin(uvIsland.x*2.7+uvIsland.y)*.19+grove*.65+grain*.14;
    float shore=smoothstep(-1.6,-.12,length(uvIsland)-safeRadius+inlet);
    vec3 canopy=mix(vec3(.032,.27,.12),vec3(.25,.58,.045),smoothstep(-1.5,1.8,grove));
    vec3 beach=mix(vec3(.94,.65,.26),vec3(1.,.86,.52),grain);
    float trail=abs(uvIsland.x*.78+sin(uvIsland.y*.65)*1.3-.9+grain*.19);
    canopy=mix(canopy,vec3(.69,.46,.115),.56*(1.-smoothstep(.17,.61,trail)));
    if(vIslandTop>.5)diffuseColor.rgb=mix(canopy*(.9+.11*grain),beach,shore);
  `:'';
  material.customProgramCacheKey=()=>turf?'tropical-ground':'clipped-support';
  material.onBeforeCompile=shader=>{
    shader.uniforms.safeRadius=radius;
    shader.vertexShader='varying float vIslandTop; varying vec2 groundXZ;\n'+shader.vertexShader.replace(
      '#include <begin_vertex>',
      '#include <begin_vertex>\n vIslandTop=normal.y; \n#ifdef USE_INSTANCING\n groundXZ=(modelMatrix*instanceMatrix*vec4(position,1.0)).xz;\n#else\n groundXZ=(modelMatrix*vec4(position,1.0)).xz;\n#endif\n'
    );
    shader.fragmentShader='varying float vIslandTop; varying vec2 groundXZ; uniform float safeRadius;\n'+shader.fragmentShader.replace(
      '#include <color_fragment>',
      '#include <color_fragment>\n if(length(groundXZ)>safeRadius) discard;'+coastline
    );
  };
}

// Relate a local monotonic clock to the server's monotonic clock.
// The shortest recent round trip is least affected by queueing.
export class ArenaClock {
  samples=[];
  events=new Map();
  reset(){this.events.clear()}
  sample(sent,received,server){
    this.samples.push({rtt:received-sent,offset:server-(sent+received)/2});
    if(this.samples.length>12)this.samples.shift();
    this.best=this.samples.reduce((a,b)=>a.rtt<b.rtt?a:b);
  }
  age(now,stamp){
    return this.best&&Number.isFinite(stamp)?Math.max(0,now+this.best.offset-stamp):0;
  }
  splash(id,deadline,time){
    if(time<deadline+.45||this.events.get(id)===deadline)return false;
    this.events.set(id,deadline);
    return time-deadline<1;
  }
}
