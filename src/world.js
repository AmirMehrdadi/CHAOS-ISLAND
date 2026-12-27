import * as THREE from 'three';

// Decorative geometry is shared across the island to keep memory use predictable.
export function createWorld(scene) {
  const material = (color, options = {}) => new THREE.MeshStandardMaterial({ color, roughness: 0.8, ...options });
  const trunk = material('#9e6d44'), leaf = material('#267b60'), leafLight = material('#4da578');
  const sand = material('#e3c58b'), stone = material('#7c9184'), foam = new THREE.MeshBasicMaterial({ color:'#b6f4df', transparent:true, opacity:.32, side:THREE.DoubleSide });
  const waterGeometry = new THREE.PlaneGeometry(160,160,40,40);
  const water = new THREE.Mesh(waterGeometry, material('#158eaa',{roughness:.36, metalness:.1}));
  const seaColors=[];
  for(let i=0;i<waterGeometry.attributes.position.count;i++){
    const x=waterGeometry.attributes.position.getX(i),z=waterGeometry.attributes.position.getY(i);
    const color=new THREE.Color('#a1ffe4').lerp(new THREE.Color('#195481'),
      Math.min(1,Math.abs(Math.hypot(x,z)-10)/24));
    seaColors.push(color.r,color.g,color.b);
  }
  waterGeometry.setAttribute('color',new THREE.Float32BufferAttribute(seaColors,3));
  water.material.vertexColors=true;
  water.material.color.set('#ffffff');
  water.rotation.x=-Math.PI/2; water.position.y=-1.85; scene.add(water);
  // The waves are separable. Evaluate one sine per column and one cosine
  // per row, with analytic normals instead of periodic full-grid rebuilds.
  const positions=waterGeometry.attributes.position;
  const normals=waterGeometry.attributes.normal;
  const width=waterGeometry.parameters.widthSegments+1;
  const heights=new Float32Array(width);
  const slopes=new Float32Array(width);
  function waves(time){
    for(let i=0;i<width;i++){
      const angle=positions.getX(i)*.17+time*.8;
      heights[i]=Math.sin(angle)*.16;
      slopes[i]=-.17*.16*Math.cos(angle);
    }
    for(let row=0;row<positions.count;row+=width){
      const angle=positions.getY(row)*.14-time*.6;
      const height=Math.cos(angle)*.12;
      const slope=.14*.12*Math.sin(angle);
      for(let i=0;i<width;i++){
        positions.setZ(row+i,heights[i]+height);
        const scale=1/Math.sqrt(1+slopes[i]**2+slope**2);
        normals.setXYZ(row+i,slopes[i]*scale,slope*scale,scale);
      }
    }
    positions.needsUpdate=normals.needsUpdate=true;
  }
  const rings=[];
  for(let i=0;i<3;i++) { const ring=new THREE.Mesh(new THREE.RingGeometry(11.9+i*.6,12.02+i*.6,96),foam); ring.rotation.x=-Math.PI/2;ring.position.y=-1.76+i*.01;scene.add(ring);rings.push(ring); }
  const trunkGeometry=new THREE.CylinderGeometry(.13,.25,2.4,8,1);
  const frondGeometry=new THREE.SphereGeometry(1,8,5);frondGeometry.scale(.36,.1,1.35);
  const scenery=new THREE.Group();
  // Each palm grows from a reef above the waterline outside playable support.
  const rockGeometry=new THREE.DodecahedronGeometry(1,0);
  const basalt=material('#405870'), coral=material('#ff8466');
  // Three clustered offshore reefs leave the foreground approaches clear.
  const coast=[[-2.8,14],[-2.61,14.4],[-2.45,15.2],[-1.28,15],[-1.09,15.4],[-.44,14],[-.25,14.6],[.01,15.5]];
  for(const [i,[angle,radius]] of coast.entries()){
    const reef=new THREE.Group();
    reef.position.set(Math.cos(angle)*radius,-.63,Math.sin(angle)*radius);
    reef.rotation.y=-angle;
    scenery.add(reef);
    for(let j=0;j<5;j++){
      const lump=new THREE.Mesh(rockGeometry,j===0?sand:j%2?stone:basalt);
      lump.position.set(j===0?0:Math.cos(j*1.6)*.78,j===0?-.44:-.93,Math.sin(j*1.6)*.8);
      lump.scale.set(j===0?1.26:.61,j===0?.52:.83,j===0?1.18:.68);
      lump.rotation.y=j*.86;
      reef.add(lump);
    }
    const crown=new THREE.Group();
    crown.scale.setScalar(Math.sin(angle)>.45?.48:.76+(i%3)*.17);
    reef.add(crown);
    const stem=new THREE.Mesh(trunkGeometry,trunk);
    stem.position.y=1.1;
    stem.rotation.z=.15;
    crown.add(stem);
    for(let n=0;n<7;n++){
      const heading=n*2*Math.PI/7;
      const frond=new THREE.Mesh(frondGeometry,n%2?leaf:leafLight);
      frond.position.set(-.34+.69*Math.sin(heading),2.29,.69*Math.cos(heading));
      frond.rotation.set(.24+(n%3)*.12,heading,0,'YXZ');
      crown.add(frond);
      const shoot=new THREE.Mesh(frondGeometry,n%3?leafLight:coral);
      shoot.position.set(.5+.25*Math.sin(heading),.13,.25*Math.cos(heading));
      shoot.rotation.set(-.8,heading,0,'YXZ');
      shoot.scale.setScalar(.36);
      reef.add(shoot);
    }
  }
  scenery.updateMatrixWorld(true);
  const batches=new Map();
  scenery.traverse(part=>{
    if(!part.isMesh)return;
    if(!batches.has(part.material))batches.set(part.material,[]);
    batches.get(part.material).push(part);
  });
  for(const [surface,parts] of batches){
    const batch=new THREE.InstancedMesh(parts[0].geometry,surface,parts.length);
    parts.forEach((part,i)=>batch.setMatrixAt(i,part.matrixWorld));
    scene.add(batch);
  }
  // A low central compass provides a landmark without hiding the collision surface.
  const compass=new THREE.Mesh(new THREE.RingGeometry(.65,.76,32),new THREE.MeshBasicMaterial({color:'#f7e8ad',transparent:true,opacity:.75,side:THREE.DoubleSide}));compass.rotation.x=-Math.PI/2;compass.position.y=.015;scene.add(compass);
  return { update(time){
    const frame=Math.floor(time*30);
    if(frame===this.lastWave)return;
    this.lastWave=frame;
    waves(time);
    rings.forEach((ring,i)=>{const scale=1+((time*.025+i*.33)%1)*.08;ring.scale.setScalar(scale)})} };
}

export function createCollapseEffects(scene) {
  const debrisGeo=new THREE.BoxGeometry(1,1,1), debrisMat=new THREE.MeshStandardMaterial({color:'#d7bb80',roughness:1});
  const dustGeo=new THREE.SphereGeometry(1,6,4), dustMat=new THREE.MeshBasicMaterial({color:'#f5e1b5',transparent:true,opacity:.42,depthWrite:false});
  const splash=new THREE.MeshBasicMaterial({color:'#d6ffff'});
  const fragments=[];
  const pool=[];
  function take(geometry,material){
    const mesh=pool.pop()??new THREE.Mesh(geometry,material);
    mesh.geometry=geometry;
    mesh.material=material;
    mesh.rotation.set(0,0,0);
    return mesh;
  }
  function burst(x,z,age=0) {
    // The water impact uses the same deadline as the sinking mesh.
    if(age<.28){
      const mesh=take(dustGeo,splash);
      mesh.position.set(x,-1.7+2.2*age,z);
      mesh.scale.set(.55,.45,.55);
      scene.add(mesh);
      fragments.push({mesh,vx:0,vy:2.2,vz:0,life:.28-age});
    }
    if(fragments.length>72)return;
    for(let i=0;i<5;i++){const mesh=take(i<3?debrisGeo:dustGeo,i<3?debrisMat:dustMat);const size=i<3?.25+Math.random()*.25:.28+Math.random()*.28;mesh.scale.setScalar(size);mesh.position.set(x+(Math.random()-.5),-.1,z+(Math.random()-.5));scene.add(mesh);fragments.push({mesh,vx:(Math.random()-.5)*2,vy:1+Math.random()*2,vz:(Math.random()-.5)*2,life:1.2})}
  }
  function update(dt){for(let i=fragments.length-1;i>=0;i--){const f=fragments[i];f.life-=dt;f.vy-=8*dt;f.mesh.position.x+=f.vx*dt;f.mesh.position.y+=f.vy*dt;f.mesh.position.z+=f.vz*dt;f.mesh.rotation.x+=dt*2;f.mesh.rotation.z+=dt;if(f.life<=0||f.mesh.position.y< -1.9){if(f.mesh.geometry===debrisGeo){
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
}}}}
  return {burst,update};
}
