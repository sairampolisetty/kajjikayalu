import * as THREE from 'three';

const {sin,cos,PI,sqrt,max,min,abs}=Math;
const {lerp,smoothstep:ease}=THREE.MathUtils;
const rx=.218, ry=.324, depth=.108;

// Polished steel reflects the kitchen table, a bright window and its frame.
// Evaluate reflections from the moving bowl normal in camera space.
function silver(room){
  return new THREE.ShaderMaterial({
    uniforms:{room:{value:room}},
    side:THREE.DoubleSide,
    vertexShader:`
      varying vec3 N,P;
      void main(){
        vec4 p=modelViewMatrix*vec4(position,1.);
        N=normalMatrix*normal;
        P=p.xyz;
        gl_Position=projectionMatrix*p;
      }`,
    fragmentShader:`
      varying vec3 N,P;
      uniform sampler2D room;
      void main(){
        vec3 n=normalize(N), v=normalize(P);
        vec3 r=reflect(v,n);
        vec2 uv=vec2(.5+.46*r.x,.5+.47*r.y);
        vec3 kitchen=texture2D(room,uv).rgb;
        float x=r.x-.22*r.y;
        float window=(1.-smoothstep(.19,.32,abs(x-.43)))*smoothstep(-.56,-.16,r.y);
        float bar=smoothstep(.01,.052,abs(x-.43))*smoothstep(.015,.067,abs(r.y-.17));
        vec3 light=vec3(1.,.88,.69)*(window*(.18+bar)*1.6+.49*pow(max(0.,r.y),5.));
        light+=vec3(.74,.84,1.)*(.74*exp(-32.*abs(x+.62))+.17*exp(-8.*abs(x+.3)));
        float fresnel=pow(1.-abs(dot(v,n)),4.);
        float grain=fract(sin(dot(gl_FragCoord.xy,vec2(17.9,33.5)))*918.18);
        vec3 col=.024+vec3(.134,.122,.11)*(.76+r.z*.62)+.69*kitchen+light+.42*fresnel+.013*grain;
        gl_FragColor=vec4(col,1.);
        #include <colorspace_fragment>
      }`
  });
}

function spoonMesh(room){
  const group=new THREE.Group(),steel=silver(room);
  function part(rows){
    const geo=new THREE.BufferGeometry(),pos=[],idx=[];
    rows.forEach((row,j)=>row.forEach(([x,y,z],i)=>{
      const k=pos.length/3;
      pos.push(x,y,z);
      if(i&&j)idx.push(k-row.length-1,k-1,k,k-row.length-1,k,k-row.length);
    }));
    geo.setAttribute('position',new THREE.Float32BufferAttribute(pos,3));
    geo.setIndex(idx);
    geo.computeVertexNormals();
    const mesh=new THREE.Mesh(geo,steel);
    mesh.castShadow=true;
    group.add(mesh);
  }
  const shell=[];
  function ring(r,z){
    shell.push(Array.from({length:97},(_,i)=>{
      const a=i*PI/48;
      return [rx*r*cos(a)*(1-.1*r*sin(a)),ry*r*sin(a),z];
    }));
  }
  for(let i=0;i<=34;i++)ring(i/34,depth*((i/34)**2-1));
  ring(1.01,.001);ring(1.018,-.003);
  for(let i=34;i>=0;i--)ring(1.014*i/34,depth*((i/34)**2-1)-.008);
  part(shell);
  const handle=[];
  for(let j=0;j<=102;j++){
    const t=j/102;
    const w=.034+.018*ease(t,.04,.57)+.017*ease(t,.58,1)+.022*(1-ease(t,0,.055));
    const y=.302+2.78*t,z=-.012+.102*ease(t,0,.124)+.41*t;
    handle.push(Array.from({length:33},(_,i)=>{
      const a=i*PI/16;
      return [w*cos(a),y,z+.012*sin(a)+.006*cos(2*a)+.002*cos(9*cos(a))];
    }));
  }
  part(handle);
  return group;
}

// Pitch around the short axis. The handle remains above the bowl as it
// travels away. Sample the same trajectory at every particle's release time.
function move(tool,t){
  const enter=ease(t,1.99,2.475),tip=ease(t,2.38,2.825),out=ease(t,2.835,3.225);
  const away=1-enter+out;
  tool.position.set(-.137-.32*away+.068*tip-.061*sin(PI*enter),
    .295+2.32*away+1.25*away**4-.13*tip,.596+.34*away+.122*tip);
  tool.rotation.set(.055+1.31*tip-.87*out,.036+.061*tip,.474-.076*tip-.08*away,'ZXY');
  tool.updateMatrix();
}

export function fillingSpoon(root,grain,room){
  const spoon=spoonMesh(room);
  root.add(spoon);
  let state=494671;
  const random=()=>((state=1664525*state+1013904223>>>0)/4294967296);
  const count=1650;
  const granules=new THREE.InstancedMesh(new THREE.IcosahedronGeometry(1,0),
    new THREE.MeshStandardMaterial({map:grain,roughness:.93,flatShading:true}),count);
  grain.repeat.set(.18,.18);
  granules.castShadow=granules.receiveShadow=true;
  granules.frustumCulled=false;
  granules.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
  root.add(granules);
  const dummy=new THREE.Object3D(),frame=new THREE.Object3D();
  const tint=new THREE.Color(),lip=new THREE.Vector3(),p=new THREE.Vector3();
  const seeds=Array.from({length:count},(_,i)=>{
    const a=random()*2*PI,r=.955*sqrt(random()),u=r*cos(a),v=r*sin(a);
    const scale=.009+.015*random()**1.8;
    const base=-depth*(1-r*r);
    const layer=random();
    const start=new THREE.Vector3(rx*u*(1-.1*v),ry*v,lerp(base+.009,.013+.119*(1-r),layer));
    const release=2.54+.205*(.5+.5*v)+.055*random()+.028*(1-layer);
    const exitX=.56*u+.046,exitY=-sqrt(1-exitX*exitX);
    const edge=new THREE.Vector3(rx*exitX*(1-.1*exitY),ry*exitY,scale*.78);
    move(frame,release);
    const launch=edge.clone().applyMatrix4(frame.matrix);
    const angle=2*PI*random(),radius=random()**.65;
    const scatter=i%36===0;
    const dx=cos(angle)*radius*(scatter?.48:.364);
    const dy=sin(angle)*radius*(scatter?.35:.236);
    const dz=.02+scale*.78+(.15*(1-radius**1.47))*(scatter?0:.26+.74*layer);
    const duration=.106+.044*random()+.022*radius;
    const light=.76+random()*.81;
    granules.setColorAt(i,tint.setRGB(light,light*(.91+.18*random()),light*1.13));
    return {start,edge,launch,dx,dy,dz,scale,release,duration,scatter,
      spin:random()*6,ratio:.68+random()*.66};
  });

  let last;
  return function pour(t,fold){
    spoon.visible=t>1.99&&t<3.225;
    if(spoon.visible)move(spoon,t);
    const clock=Math.min(t,3.16)+fold;
    if(clock===last)return;
    last=clock;
    // Once enclosed, the granules are hidden inside the sealed shell.
    granules.visible=t>1.99 && fold<.99;
    if(!granules.visible)return;
    const tucked=ease(fold,.018,.52);
    seeds.forEach(({start,edge,launch,dx,dy,dz,scale,release,duration,scatter,spin,ratio},i)=>{
      const dt=t-release;
      const travel=min(1,max(0,dt/duration));
      if(dt<0){
        const slip=ease(dt,-.131,0);
        // The path follows the concave wall of the bowl until it clears the lip.
        lip.lerpVectors(start,edge,slip);
        const floor=depth*((lip.x/rx)**2+(lip.y/ry)**2-1);
        lip.z=max(floor+.009,lip.z-.052*sin(PI*slip));
        p.copy(lip).applyMatrix4(spoon.matrix);
      }else{
        const land=ease(dt,duration,duration+.092);
        const spread=.64+.36*travel;
        const roll=lerp(scatter?.56:.88,1,land);
        p.set(lerp(launch.x,dx*roll,travel*spread),lerp(launch.y,dy*roll,travel*spread),
          lerp(launch.z,dz,travel*(.19+.81*travel))+.022*sin(land*PI)*(1-land));
        // The near side of the pocket collects the loose grains as the
        // far edge rises. Relax them to their original bed on reopening.
        p.y=lerp(p.y,-.207+min(.159,max(-.179,dy*.72)),tucked);
        p.z-=tucked*.009;
      }
      dummy.position.copy(p);
      dummy.rotation.set(spin+travel*3,spin*2-travel*5,ratio+spin);
      dummy.scale.set(scale*ratio,scale,scale*.83);
      dummy.updateMatrix();
      granules.setMatrixAt(i,dummy.matrix);
    });
    granules.instanceMatrix.needsUpdate=true;
  };
}
