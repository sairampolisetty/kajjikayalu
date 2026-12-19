import * as THREE from 'three';
import { centre } from './crust.js';

const { smoothstep: ease, lerp } = THREE.MathUtils;
function randomSequence(seed) {
  return () => {
    seed = (Math.imul(1664525,seed)+1013904223)>>>0;
    return seed/4294967296;
  };
}

// Cut through triangles instead of stair-stepping along the mesh grid.
// Intersections belong to both sides, including the original crust UVs.
function cutSheet(source) {
  const {uv,crisp}=source.attributes;
  let rows=1;
  while(rows<uv.count && uv.getX(rows)===uv.getX(0))rows++;
  const rand=randomSequence(518);
  const path=Array.from({length:rows},(_,j)=>{
    const s=j/(rows-1);
    return .018*Math.sin(s*42)+.011*Math.cos(s*89)+.022*(rand()-.5);
  });
  path[rows-1]=path[0];
  const distance=Float32Array.from({length:uv.count},(_,i)=>crisp.getX(i)-path[i%rows]);
  const halves=[new THREE.BufferGeometry(),new THREE.BufferGeometry()];
  const pieces=[[],[]],cuts=[],cache=new Map();
  function intersect(a,b) {
    const id=Math.min(a,b)*uv.count+Math.max(a,b);
    if(!cache.has(id)){
      const f=distance[a]/(distance[a]-distance[b]);
      cache.set(id,uv.count+cuts.length);
      cuts.push({a,b,f,row:lerp(a%rows,b%rows,f)});
    }
    return cache.get(id);
  }
  const ix=source.index.array;
  for(let k=0;k<ix.length;k+=3){
    const bank=Number(distance[ix[k]]>0);
    if(Number(distance[ix[k+1]]>0)===bank && Number(distance[ix[k+2]]>0)===bank){
      pieces[bank].push(ix[k],ix[k+1],ix[k+2]);
      continue;
    }
    const polygon=[[],[]];
    for(let j=0;j<3;j++){
      const a=ix[k+j],b=ix[k+(j+1)%3];
      polygon[Number(distance[a]>0)].push(a);
      if(distance[a]*distance[b]<0){
        const v=intersect(a,b);
        polygon[0].push(v);
        polygon[1].push(v);
      }
    }
    polygon.forEach(([a,b,c,d],i)=>{
      pieces[i].push(a,b,c);
      if(d!==undefined)pieces[i].push(a,c,d);
    });
  }
  for(const [name,attr] of Object.entries(source.attributes)){
    if(name==='seam')continue;
    const n=attr.itemSize;
    const data=new Float32Array((uv.count+cuts.length)*n);
    data.set(attr.array);
    cuts.forEach(({a,b,f},i)=>{
      for(let j=0;j<n;j++)data[(uv.count+i)*n+j]=lerp(data[a*n+j],data[b*n+j],f);
    });
    const extended=new THREE.BufferAttribute(data,n);
    halves.forEach(g=>g.setAttribute(name,extended));
  }
  halves.forEach((g,index)=>{
    const seam=new Float32Array(uv.count+cuts.length);
    seam.fill(index?1:-1,uv.count);
    g.setAttribute('seam',new THREE.BufferAttribute(seam,1));
    g.setIndex(pieces[index]);
  });
  const rim=cuts.map(({row},i)=>({
    row, point:new THREE.Vector3().fromBufferAttribute(halves[0].attributes.crisp,uv.count+i),
    uv:new THREE.Vector2().fromBufferAttribute(halves[0].attributes.goldUV,uv.count+i)
  })).sort((a,b)=>a.row-b.row);
  rim.pop(); // coincident points at the crimp
  return {halves,rim};
}

// Build the torn lip, the cavity just underneath, and the packed filling
// inward from the actual cut. The texture is the same grain used on the spoon.
function crossSection(rim,side,grain,crust) {
  const rand=randomSequence(106+side);
  const positions=[],uv=[],colors=[],indices=[],lip=[];
  const count=rim.length;
  const rings=[1,.983,.946,.923,.894,.865,.84,.81,.78,.74,.7,.66,.62,.58,.54,.5,.46,.42,.38,.34,.3,.26,.22,.18,.14,.1,.06,.03,0];
  const points=[];
  for(const [j,r] of rings.entries()){
    for(let i=0;i<count;i++){
      const edge=rim[i].point;
      const radius=r+Math.min(.022,1-r,r)*(.75-rand()*1.5);
      const y=lerp(centre.y,edge.y,radius);
      const z=lerp(centre.z,edge.z,radius);
      const relief=.007*Math.sin(42*y+Math.sin(z*24))+.008*Math.cos(39*z-y*28);
      const depth= j===0 ? 0 : j<4 ? .006+rand()*.008 :
        .021+.022*ease(r,.67,.9)+relief+(rand()-.45)*.019;
      const x=edge.x*r*r+side*depth;
      positions.push(x,y,z);
      lip.push(rim[i].uv.x,rim[i].uv.y,ease(r,.86,1));
      if(r<.8&&r>.14&&rand()<.052)points.push([x,y,z]);
      uv.push(.5+side*(z-centre.z)*.93+depth*.53,.5+(y-centre.y)*.93+x*.16);
      const shade=(.82+.34*rand())*(j<4?1.09:j<6?.27:j<9?.51:1)
        *(1+relief*11+.16*Math.sin(34*y+17*z)+.1*Math.cos(48*z));
      colors.push(shade,shade*(j<4?.94:.77),shade*(j<4?.98:.59));
      if(j){
        const a=j*count+i,b=j*count+(i+1)%count;
        indices.push(a,b,a-count,b,b-count,a-count);
      }
    }
  }
  const geometry=new THREE.BufferGeometry();
  geometry.setAttribute('position',new THREE.Float32BufferAttribute(positions,3));
  geometry.setAttribute('uv',new THREE.Float32BufferAttribute(uv,2));
  geometry.setAttribute('color',new THREE.Float32BufferAttribute(colors,3));
  geometry.setIndex(indices);
  geometry.setAttribute('lip',new THREE.Float32BufferAttribute(lip,3));
  const material=new THREE.MeshBasicMaterial({map:grain,side:THREE.DoubleSide,vertexColors:true});
  // Carry the shell's blister relief through the lip to avoid a detached edge.
  material.onBeforeCompile=shader=>{
    shader.uniforms.crust=crust;
    shader.vertexShader='attribute vec3 lip; uniform sampler2D crust;\n'+shader.vertexShader.replace(
      '#include <begin_vertex>',`
        #include <begin_vertex>
        float dome=position.z-.085;
        transformed.z+=lip.z*sign(dome)*smoothstep(.036,.13,abs(dome))*.0218*(texture2D(crust,lip.xy).g-.38);
      `);
  };
  const face=new THREE.Mesh(geometry,material);
  const grains=new THREE.InstancedMesh(new THREE.IcosahedronGeometry(1,0),
    new THREE.MeshStandardMaterial({flatShading:true,roughness:.92}),points.length);
  const unit=new THREE.Object3D();
  points.forEach(([x,y,z],i)=>{
    unit.position.set(x,y,z);
    unit.rotation.set(rand()*5,rand()*5,rand()*5);
    const d=.004+rand()**2*.012;
    unit.scale.set(d*.77,d*1.25,d);
    unit.updateMatrix();
    grains.setMatrixAt(i,unit.matrix);
    grains.setColorAt(i,new THREE.Color().setHSL(.08+.025*rand(),.69,.32+.25*rand()));
  });
  face.add(grains);
  return {face, shade(open){
    const light=ease(open,0,.55);
    material.color.setScalar(.14+light*(side<0?.76:.63));
    grains.material.color.setScalar(.028+.78*light);
  }};
}

function looseCrumbs() {
  const rand=randomSequence(793);
  const mesh=new THREE.InstancedMesh(new THREE.IcosahedronGeometry(1,0),
    new THREE.MeshStandardMaterial({roughness:.84,flatShading:true}),28);
  const unit=new THREE.Object3D();
  mesh.frustumCulled=false;
  const particles=Array.from({length:mesh.count},(_,i)=>{
    const early=i<7;
    mesh.setColorAt(i,new THREE.Color().setHSL(.065+rand()*.044,.78,.46+rand()*.27));
    return {
      born:early?6.96+rand()*.103:7.08+rand()*.14,
      y:centre.y+(rand()-.5)*(early?.21:.49),
      vx:(rand()-.5)*(early?1.07:1.86),vy:rand()*1.55-.42,vz:rand()*.61,
      z:centre.z+(early?.206:.04+rand()*.11),
      radius:.003+rand()**2*(early?.005:.0115),spin:rand()*10-5
    };
  });
  return {mesh,update(t){
    // Analytic trajectories keep every fragment on the same path on rewind.
    let count=0;
    for(const p of particles){
      const age=(t-p.born)*1.97;
      if(age<=0)continue;
      unit.position.set(p.vx*age,p.y+p.vy*age-3.65*age*age,p.z+p.vz*age);
      unit.rotation.set(p.spin+age*8,age*p.spin*4,p.spin*age);
      unit.scale.set(p.radius,p.radius*.66,p.radius*1.24);
      unit.updateMatrix();
      mesh.setMatrixAt(count++,unit.matrix);
    }
    mesh.count=count;
    mesh.instanceMatrix.needsUpdate=true;
  }};
}

export function splitShell(food,texture,uniforms) {
  const [sheet,border]=food.children;
  const whole=sheet.geometry;
  const {halves,rim}=cutSheet(whole);
  const right=new THREE.Mesh(halves[1],sheet.material);
  right.frustumCulled=false;
  food.add(right);
  const grain=texture.clone();
  grain.repeat.set(1,1);
  grain.needsUpdate=true;
  const banks=[sheet,right].map((mesh,i)=>{
    const side=i?1:-1;
    const section=crossSection(rim,side,grain,uniforms.crust);
    mesh.add(section.face);
    return {side,mesh,section,pivot:centre.clone().add(new THREE.Vector3(side*.4,0,0))};
  });
  const flecks=looseCrumbs();
  border.add(flecks.mesh);
  const offset=new THREE.Vector3();
  let active=false;
  function reset(){
    if(!active)return;
    active=false;
    uniforms.crack.value=0;
    sheet.geometry=whole;
    sheet.position.set(0,0,0);
    sheet.rotation.set(0,0,0);
    banks[0].section.face.visible=right.visible=flecks.mesh.visible=false;
  }
  function update(t,mobile){
    active=true;
    sheet.geometry=halves[0];
    right.visible=flecks.mesh.visible=true;
    const release=ease(t,7.055,7.27);
    uniforms.crack.value=ease(t,6.85,7.09)*(1-release);
    const pull=.26*ease(t,7.055,7.24)+.74*ease(t,7.16,7.91);
    const recoil=Math.sin(Math.PI*ease(t,7.075,7.55));
    for(const {side,mesh,section,pivot} of banks){
      // On narrow screens clear the backs of the broken edges first.
      // Delay the twist until foreshortening leaves room for the tips.
      const delay=side>0?.018:0;
      const open=mobile?ease(t,7.195+delay,7.73):ease(t,7.074+delay,7.81);
      const yaw=side*(mobile?1.065*open:.91*open+.095*recoil);
      const roll=-side*(mobile?.26*open*open:.26*open+.072*recoil);
      mesh.rotation.set(side*.104*open,yaw,roll,'ZXY');
      // Rotate around each piece's own centre of mass, in the original
      // skimmer frame. Never scale or reposition the intact pastry.
      offset.copy(pivot).applyQuaternion(mesh.quaternion);
      mesh.position.copy(pivot).sub(offset);
      const clearance=.037*ease(t,7.055,7.28)+.061*ease(t,7.26,7.51)+.042*ease(t,7.51,7.9);
      mesh.position.x+=side*(mobile?clearance:.285*pull+.018*recoil);
      mesh.position.y+=side*.008*pull+.044*recoil;
      mesh.position.z+=side*.091*open;
      section.face.visible=pull>0;
      section.shade(Math.abs(yaw));
    }
    flecks.update(t);
  }
  return {update,reset};
}
