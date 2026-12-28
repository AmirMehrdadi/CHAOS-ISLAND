import * as THREE from 'three';

// Decorative geometry is shared across the island to keep memory use predictable.
export function createWorld(scene) {
  const material = (color, options = {}) => new THREE.MeshStandardMaterial({ color, roughness: 0.8, ...options });
  // The lagoon is a single screen-filling surface. No per-frame vertex uploads.
  const tide={value:0}, shore={value:11};
  const sea=new THREE.MeshBasicMaterial({fog:false,toneMapped:false});
  sea.onBeforeCompile=shader=>{
    shader.uniforms.tide=tide;
    shader.uniforms.shore=shore;
    shader.vertexShader='varying vec2 seaXZ;\n'+shader.vertexShader.replace('#include <begin_vertex>',
      '#include <begin_vertex>\nseaXZ=position.xy;');
    shader.fragmentShader='varying vec2 seaXZ; uniform float tide,shore;\n'+shader.fragmentShader.replace('#include <color_fragment>',`
      vec2 p=seaXZ;
      float r=length(p);
      float swell=sin(p.x*.48+sin(p.y*.54)+tide*.6)+cos(p.y*.71+p.x*.15-tide*.55);
      float shoal=smoothstep(0.,13.,r-shore+swell*1.4);
      float ripple=sin(p.y*5.+swell*2.+tide)+sin(p.x*1.75+cos(p.y*2.+swell)+tide*.7);
      diffuseColor.rgb=mix(vec3(.015,.68,.61),vec3(.008,.139,.34),shoal);
      diffuseColor.rgb+=.012*swell+.23*smoothstep(1.93,2.,ripple);
      diffuseColor.rgb+=vec3(.42,.55,.49)*(1.-smoothstep(.0,.17,abs(r-shore-.57-swell*.23)));
    `);
  };
  const seaPlane=new THREE.Mesh(new THREE.PlaneGeometry(1200,1200),sea);
  seaPlane.rotation.x=-Math.PI/2;
  seaPlane.position.y=-1.85;
  scene.add(seaPlane);

  // The rim stops at the support line. Only submerged talus flares out.
  const coast=new THREE.BufferGeometry(), vertices=[],colors=[],indices=[];
  const strata=['#ffce72','#c77940','#863e38','#394560','#183859'];
  const segments=156;
  for(let i=0;i<segments;i++){
    const a=2*Math.PI*i/segments;
    const fault=Math.sin(7*a)+.52*Math.sin(13*a)+.32*Math.sin(23*a);
    const spur=Math.max(0,Math.sin(3*a+1)+.5*Math.cos(5*a));
    const radii=[1,.98+.018*fault,1.012+.039*fault,1+.046*fault+.063*spur,1.06+.05*fault+.09*spur];
    const heights=[-.012,-.24+.09*fault,-.61+.13*fault,-1.16+.2*fault,-2.3];
    for(let j=0;j<5;j++){
      vertices.push(Math.cos(a)*radii[j],heights[j],Math.sin(a)*radii[j]);
      const color=new THREE.Color(strata[j]).multiplyScalar(.78+.18*Math.sin(i*3.1)+.13*fault);
      colors.push(color.r,color.g,color.b);
      if(j===4)continue;
      const k=i*5+j,n=((i+1)%segments)*5+j;
      indices.push(k,n,k+1,k+1,n,n+1);
    }
  }
  coast.setIndex(indices);
  coast.setAttribute('position',new THREE.Float32BufferAttribute(vertices,3));
  coast.setAttribute('color',new THREE.Float32BufferAttribute(colors,3));
  coast.computeVertexNormals();
  const wall=material('white',{vertexColors:true,side:THREE.DoubleSide,flatShading:true});
  const rim=new THREE.Mesh(coast,wall);
  scene.add(rim);
  const owners=new Array(segments);
  const cells=new Map();

  const faces=new THREE.BoxGeometry(1,1,1);
  const ledges=new THREE.InstancedMesh(faces,material('white'),768);
  const faceMatrix=new THREE.Object3D();
  ledges.frustumCulled=false;
  scene.add(ledges);
  const bands=['#ba6636','#6b3640','#22334c'];
  function exposedFaces(tiles){
    let n=0,boulders=0;
    for(const tile of tiles){
      if(tile.status==='gone'||Math.hypot(tile.x,tile.z)>shore.value+Math.SQRT2)continue;
      for(const delta of [-32,32,-1,1]){
        const neighbor=cells.get(tile.x+32*tile.z+2*delta);
        if(neighbor&&neighbor.status!=='gone')continue;
        const dx=Math.abs(delta)===1?delta:0,dz=dx?0:delta/32;
        // Clip the span against the authoritative circle, even on partial squares.
        const side=dx?tile.x+dx:tile.z+dz;
        const limit=Math.sqrt(Math.max(0,shore.value**2-side**2));
        const start=dx?tile.z:tile.x;
        const lo=Math.max(-limit,start-1),hi=Math.min(limit,start+1);
        if(hi<=lo)continue;
        const angle=tile.x*13+tile.z*17+delta*3.1;
        if(hi-lo>.6&&Math.sin(angle)>.04&&Math.hypot(tile.x,tile.z)>shore.value*.58){
          faceMatrix.position.set(dx?side:(lo+hi)/2,-1.31,dz?side:(lo+hi)/2);
          faceMatrix.scale.set(dx?.55:(hi-lo)*.62,.65+.21*Math.cos(angle),dz?.55:(hi-lo)*.62);
          faceMatrix.rotation.set(.16,angle*.09,.3);
          faceMatrix.updateMatrix();
          talus.setMatrixAt(boulders,faceMatrix.matrix);
          talus.setColorAt(boulders++,bandsColor[1+Number(Math.cos(angle)>0)]);
          faceMatrix.rotation.set(0,0,0);
        }
        for(let band=0;band<3;band++){
          const inset=.09+.08*band;
          const thickness=2*inset;
          faceMatrix.position.set(dx?side-dx*inset:(lo+hi)/2,-.37-.66*band,dz?side-dz*inset:(lo+hi)/2);
          faceMatrix.scale.set(dx?thickness:hi-lo,.67,dz?thickness:hi-lo);
          faceMatrix.updateMatrix();
          ledges.setColorAt(n,bandsColor[band]);
          ledges.setMatrixAt(n++,faceMatrix.matrix);
        }
      }
    }
    talus.count=boulders;
    talus.instanceMatrix.needsUpdate=true;
    if(talus.instanceColor)talus.instanceColor.needsUpdate=true;
    ledges.count=n;
    ledges.instanceMatrix.needsUpdate=true;
    if(ledges.instanceColor)ledges.instanceColor.needsUpdate=true;
  }
  const bandsColor=bands.map(c=>new THREE.Color(c));
  // Broken basalt talus below the grass line, never a horizontal landing.
  const talus=new THREE.InstancedMesh(new THREE.DodecahedronGeometry(1),material('white'),240);
  talus.frustumCulled=false;
  scene.add(talus);
  let lastGone=-1,lastKey='',lastTiles;
  function coastline(tiles,radius){
    shore.value=radius;
    rim.scale.set(radius,1,radius);
    const key=radius.toFixed(2);
    let gone=0;
    for(const tile of tiles)if(tile.status==='gone')gone++;
    if(lastGone===gone&&key===lastKey&&tiles===lastTiles)return;
    lastTiles=tiles;
    lastGone=gone;
    lastKey=key;
    cells.clear();
    for(const tile of tiles)cells.set(tile.x+32*tile.z,tile);
    for(let i=0;i<segments;i++){
      const a=2*Math.PI*(i+.5)/segments;
      owners[i]=cells.get(2*Math.round(radius*Math.cos(a)/2)+64*Math.round(radius*Math.sin(a)/2));
    }
    exposedFaces(tiles);
    const index=coast.index;
    let used=0;
    for(let i=0;i<segments;i++){
      if(!owners[i]||owners[i].status==='gone')continue;
      for(let j=0;j<24;j++)index.array[used++]=indices[i*24+j];
    }
    coast.setDrawRange(0,used);
    index.needsUpdate=true;
  }

  // Sunbird cape, the twin grove and the eastern point ride their own supports.
  const stone=new THREE.DodecahedronGeometry(1), blade=new THREE.SphereGeometry(1,8,4);
  const stem=new THREE.CylinderGeometry(.11,.2,1,7);
  const gold=new THREE.TorusGeometry(.48,.115,7,18);
  const parts=[],dummy=new THREE.Object3D();
  const groups=new Map();
  function add(owner,geo,color,x,y,z,w,h,d,yaw=0,roll=0){
    dummy.position.set(x,y,z);
    dummy.rotation.set(0,yaw,roll,'YXZ');
    dummy.scale.set(w,h,d);
    dummy.updateMatrix();
    if(!groups.has(geo))groups.set(geo,[]);
    // Scenery is stored relative to its owner's top surface. Offset into the
    // tile's centre space so cliffs, trees and the temple can ride a fracture.
    const offset=new THREE.Matrix4().makeTranslation(0,.6,0).multiply(dummy.matrix);
    groups.get(geo).push({owner,matrix:dummy.matrix.clone(),offset,color:new THREE.Color(color)});
  }
  for(const [x,z,size] of [[-6,-4,.93],[-4,-6,.72],[6,-4,1],[6,-2,.7],[-8,2,.75]]){
    const owner={x,z};
    add(owner,stem,'#8e4224',.16,1.1*size,0,1,2.4*size,1,0,-.17);
    for(let i=0;i<9;i++){
      const a=i*2.4;
      add(owner,blade,['#126542','#75bb19','#07984c'][i%3],
        .36+.74*Math.cos(a)*size,2.29*size,.74*Math.sin(a)*size,
        1.21*size,.11,.34*size,-a,i%2?.39:-.31);
      add(owner,blade,i%3?'#067246':'#ff6231',.47*Math.cos(a),.12,.47*Math.sin(a),.53,.145,.16,-a,.39);
    }
    add(owner,blade,'#315526',0,.015,0,.92,.012,.72);
  }
  const temple={x:0,z:-8};
  for(const side of [-1,1]){
    for(let j=0;j<4;j++)add(temple,stone,j===3?'#ffa325':'#355061',side*.75,.25+j*.54,0,.61-j*.05,.48,.56,j,.1*side);
    add(temple,stone,'#26634d',side*.95,2.37,0,.77,.29,.45,.2,side*.37);
  }
  add(temple,gold,'#ffb416',0,2.36,0,1,1,1);
  add(temple,stone,'#ff6523',0,2.36,0,.23,.23,.23);
  for(const [geometry,items] of groups){
    const batch=new THREE.InstancedMesh(geometry,material('white'),items.length);
    batch.frustumCulled=false;
    items.forEach((item,i)=>{
      batch.setColorAt(i,item.color);
      parts.push({...item,batch,i});
    });
    scene.add(batch);
  }
  return {coastline,update(time,meshes,zone=11){
    tide.value=time;
    for(const part of parts){
      const {x,z}=part.owner;
      const tile=meshes.get(x/2+','+z/2);
      const visible=!!(tile?.visible&&Math.hypot(x,z)<zone-.33);
      if(visible){
        tile.updateMatrix();
        dummy.matrix.copy(tile.matrix).multiply(part.offset);
      }else{
        dummy.matrix.copy(part.offset);
        dummy.matrix.elements[12]+=x;
        dummy.matrix.elements[14]+=z;
        dummy.matrix.elements[13]-=24;
      }
      const elements=dummy.matrix.elements,last=part.last;
      let changed=!last;
      if(!changed){
        for(let i=0;i<16;i++){
          if(Math.abs(elements[i]-last[i])>1e-5){changed=true;break}
        }
      }
      if(!changed)continue;
      if(!last)part.last=new Float32Array(16);
      part.last.set(elements);
      part.batch.setMatrixAt(part.i,dummy.matrix);
      part.batch.instanceMatrix.needsUpdate=true;
    }
  }};
}

export function createCollapseEffects(scene) {
  const debrisGeo=new THREE.BoxGeometry(1,1,1), debrisMat=new THREE.MeshStandardMaterial({color:'#d7bb80',roughness:1});
  const dustGeo=new THREE.SphereGeometry(1,6,4), dustMat=new THREE.MeshBasicMaterial({color:'#f5e1b5',transparent:true,opacity:.42,depthWrite:false});
  const splash=new THREE.MeshBasicMaterial({color:'#d6ffff'});
  const ringGeo=new THREE.RingGeometry(.72,1,32);
  const ringPool=[],rings=[];
  const fragments=[];
  const pool=[];
  const MAX_FRAGMENTS=72, MAX_RINGS=10;
  function take(geometry,material){
    const mesh=pool.pop()??new THREE.Mesh(geometry,material);
    mesh.geometry=geometry;
    mesh.material=material;
    mesh.rotation.set(0,0,0);
    return mesh;
  }
  function foamRing(x,z,scale=1,life=.75,y=-1.78,color='#d6ffff'){
    if(rings.length>=MAX_RINGS){
      const oldest=rings.shift();
      scene.remove(oldest.mesh);
      if(ringPool.length<MAX_RINGS)ringPool.push(oldest.mesh);
    }
    let mesh=ringPool.pop();
    if(!mesh){
      mesh=new THREE.Mesh(ringGeo,new THREE.MeshBasicMaterial({
        color:'#d6ffff',transparent:true,opacity:.8,depthWrite:false,side:THREE.DoubleSide
      }));
      mesh.rotation.x=-Math.PI/2;
    }
    mesh.visible=true;
    mesh.position.set(x,y,z);
    mesh.scale.setScalar(scale);
    mesh.material.color.set(color);
    mesh.material.opacity=.8;
    scene.add(mesh);
    rings.push({mesh,age:0,life,scale});
  }
  function burst(x,z,age=0,impact=false) {
    // The water impact uses the same deadline as the sinking mesh.
    if(!impact&&age<.28){
      const mesh=take(dustGeo,splash);
      mesh.position.set(x,-1.7+2.2*age,z);
      mesh.scale.set(.55,.45,.55);
      scene.add(mesh);
      fragments.push({mesh,vx:0,vy:2.2,vz:0,life:.28-age});
    }
    if(fragments.length>=MAX_FRAGMENTS)return;
    for(let i=0;i<5;i++){const mesh=take(!impact&&i<3?debrisGeo:dustGeo,!impact&&i<3?debrisMat:dustMat);const size=!impact&&i<3?.25+Math.random()*.25:.28+Math.random()*.28;mesh.scale.setScalar(size);mesh.position.set(x+(Math.random()-.5),impact?.12:-.1,z+(Math.random()-.5));scene.add(mesh);fragments.push({mesh,vx:(Math.random()-.5)*2,vy:1+Math.random()*2,vz:(Math.random()-.5)*2,life:impact?.35:1.2})}
  }
  // Directional impact burst for rotor launches, pivot blasts and shove hits.
  // Shares the bounded fragment and ring pools with every
  // other effect, and never changes authoritative physics.
  function impact(x,z,dx=0,dz=0,power=1){
    const hasDirection=Math.hypot(dx,dz)>.0001;
    const base=hasDirection?Math.atan2(dz,dx):Math.random()*Math.PI*2;
    foamRing(x,z,.42+.34*power,.34+.10*power,.14,'#ffe2a0');
    const room=MAX_FRAGMENTS-fragments.length;
    if(room<=0)return;
    const count=Math.min(room,Math.max(4,Math.round(7*power)));
    for(let i=0;i<count;i++){
      const angle=base+(Math.random()-.5)*(hasDirection?1.65:Math.PI*2);
      const speed=(1.3+Math.random()*2.5)*power;
      const debris=i%2===0;
      const mesh=take(debris?debrisGeo:dustGeo,debris?debrisMat:dustMat);
      const size=(debris?.18+Math.random()*.22:.22+Math.random()*.25)*Math.min(1.4,.75+power*.35);
      mesh.scale.setScalar(size);
      mesh.position.set(x+(Math.random()-.5)*.22,debris?.14:.2,z+(Math.random()-.5)*.22);
      scene.add(mesh);
      fragments.push({
        mesh,vx:Math.cos(angle)*speed,vy:.8+Math.random()*2.1*power,
        vz:Math.sin(angle)*speed,life:debris?.55+Math.random()*.4:.34+Math.random()*.25
      });
    }
  }
  // A connected slab enters the lagoon as one event: expanding foam rings,
  // cliff debris and dust spread across the whole section footprint.
  function sectionBurst(fracture){
    const {x,z,radius}=fracture;
    const ringsAt=[[0,0,1],[.55,0,.5],[-.55,0,.5],[0,.55,.5],[0,-.55,.5],[.38,.38,.42],[-.38,-.38,.42]];
    for(let i=0;i<ringsAt.length;i++){
      const [ox,oz,factor]=ringsAt[i];
      foamRing(x+ox*radius,z+oz*radius,Math.max(.7,radius*factor*.85),.68+(i%3)*.1);
    }
    const room=MAX_FRAGMENTS-fragments.length;
    if(room<=0)return;
    const count=Math.min(room,Math.min(18,Math.max(8,Math.round(radius*4))));
    for(let i=0;i<count;i++){
      const angle=i/count*Math.PI*2+Math.random()*.35;
      const distance=Math.sqrt(Math.random())*radius*.8;
      const debris=i%3!==0;
      const mesh=take(debris?debrisGeo:dustGeo,debris?debrisMat:dustMat);
      const size=(debris?.22:.34)+Math.random()*.34;
      mesh.scale.setScalar(size);
      mesh.position.set(x+Math.cos(angle)*distance,debris?.14:.02,z+Math.sin(angle)*distance);
      scene.add(mesh);
      fragments.push({
        mesh,vx:Math.cos(angle)*(.8+Math.random()*1.7),vy:1.1+Math.random()*2.3,
        vz:Math.sin(angle)*(.8+Math.random()*1.7),life:debris?1.25:1.0
      });
    }
  }
  function update(dt){
    for(let i=fragments.length-1;i>=0;i--){const f=fragments[i];f.life-=dt;f.vy-=8*dt;f.mesh.position.x+=f.vx*dt;f.mesh.position.y+=f.vy*dt;f.mesh.position.z+=f.vz*dt;f.mesh.rotation.x+=dt*2;f.mesh.rotation.z+=dt;if(f.life<=0||f.mesh.position.y< -1.9){if(f.mesh.geometry===debrisGeo){
  f.mesh.geometry=dustGeo;
  f.mesh.material=splash;
  f.mesh.position.y=-1.7;
  f.mesh.scale.set(.12,.4,.12);
  f.life=.28;
  f.vy=2.2;
}else{
  scene.remove(f.mesh);
  if(pool.length<80)pool.push(f.mesh);
  fragments[i]=fragments[fragments.length-1];
  fragments.pop();
}}}
    for(let i=rings.length-1;i>=0;i--){
      const ring=rings[i];
      ring.age+=dt;
      const progress=ring.age/ring.life;
      if(progress>=1){
        scene.remove(ring.mesh);
        ring.mesh.visible=false;
        if(ringPool.length<MAX_RINGS)ringPool.push(ring.mesh);
        rings[i]=rings[rings.length-1];
        rings.pop();
        continue;
      }
      ring.mesh.scale.setScalar(ring.scale*(1+progress*2.3));
      ring.mesh.material.opacity=.8*(1-progress);
    }
  }
  // A compact ripple for final-island landings and near misses. It reuses the
  // bounded ring pool and never adds debris, keeping close-call feedback clear.
  function touchdown(x,z,power=.7){
    foamRing(x,z,.20+.20*power,.24+.08*power,.075,'#ffe7ae');
    if(power>=1)foamRing(x,z,.10+.14*power,.30,.055,'#fff4d0');
  }
  return {burst,impact,touchdown,sectionBurst,update};
}
