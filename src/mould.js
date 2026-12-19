import { preparation } from './knead.js';
import * as THREE from 'three';
import { fillingSpoon } from './spoon.js';
import { chapati, pinHeight, well, tooth } from './chapati.js';

const { cos,sin,PI,min,max,abs,sqrt }=Math;
const smooth=THREE.MathUtils.smoothstep;
const depth=.231;
const slices=288;

// Build a continuous indexed surface from rings. The ring UVs are independent
// of the shape coordinates, so each cut face can follow its own grain.
function surface(rows, material, flip=false) {
  const pos=[], uv=[], colors=[], indices=[];
  const cols = rows[0].length;
  for(let j=0;j<rows.length;j++){
    rows[j].forEach(([x,y,z,u,v,light=1],i)=>{
      pos.push(x,y,z);
      uv.push(u,v);
      colors.push(light,light,light);
      if(i && j){
        const k = i+cols*j;
        indices.push(k-cols-1,k-1,k,k-cols-1,k,k-cols);
      }
    });
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position',new THREE.Float32BufferAttribute(pos,3));
  geo.setAttribute('uv',new THREE.Float32BufferAttribute(uv,2));
  geo.setAttribute('color',new THREE.Float32BufferAttribute(colors,3));
  if(flip) indices.reverse();
  geo.setIndex(indices);
  geo.computeVertexNormals();
  const mesh = new THREE.Mesh(geo,material);
  mesh.receiveShadow = true;
  return mesh;
}

// Mill both halves from one outline. The straight cut, bearing axis and
// groove positions are identical, including the shoulders of the hinge tabs.
function board(root,face,wood) {
  const half=new THREE.Group();
  const ring=Array.from({length:slices+1},(_,i)=>{
    const a=i*PI/slices,x=cos(a),y=sin(a),angle=Math.acos(abs(x));
    const tab=1.431/max(.01,abs(x));
    const shoulder=1+.516*(1-smooth(angle,.088,.59))**2;
    return {x,y,r:min(tab,shoulder),a};
  });
  function band(rows,material,flip=false) {
    const mesh=surface(rows,material,flip);
    mesh.castShadow=true;
    half.add(mesh);
  }
  const timber=new THREE.MeshStandardMaterial({map:wood,vertexColors:true,roughness:.61,
    bumpMap:wood,bumpScale:.0021,color:0xffebcf,side:THREE.DoubleSide});
  // Keep the warm, pale sapwood around the lacquered well.
  timber.onBeforeCompile=shader=>{
    shader.fragmentShader=shader.fragmentShader.replace('#include <map_fragment>',`
      #include <map_fragment>
      diffuseColor.rgb=mix(diffuseColor.rgb,vec3(1.,.79,.49)*diffuseColor.r,.37);
    `);
  };
  const lacquer=new THREE.MeshStandardMaterial({map:face,color:0xff685a,vertexColors:true,
    roughness:.38,bumpMap:face,bumpScale:.0013});
  const rings=[.172,.245,.46,.523,.722];
  const bowlRing=ring.filter((_,i)=>i%3===0);
  const cut=[];
  // Concentrate vertices where the curved well meets the toothed rim.
  const inside=Array.from({length:32},(_,j)=>{
    const angle=j*PI/62;
    const r=well*sin(angle),z=-.181*cos(angle);
    cut.push([r,z]);
    return bowlRing.map(({x,y})=>[x*r,y*r,z,(626+x*r*407)/1254,1-(617+y*r*455)/1254,1]);
  });
  band(inside,lacquer);
  const inlay=new THREE.MeshStandardMaterial({color:0xffc389,roughness:.51});
  for(const r of rings){
    const line=new THREE.Mesh(new THREE.TorusGeometry(r,.003,6,72,PI),inlay);
    line.position.z=-.181*sqrt(1-(r/well)**2)+.001;
    half.add(line);
  }
  const lip=[];
  for(const radius of [well,.772,.783,.802,.825,.85,.867,.879,.897,.931,.965,.986]){
    lip.push(ring.map(({x,y,a,r})=>{
      const d=radius+(r-1)*smooth(radius,.879,.986);
      const crest=tooth(a)*smooth(y,.015,.09);
      const teeth=smooth(d,well,.79)*(1-smooth(d,.85,.884));
      const line=cos(144*a)*smooth(y,.18,.39)*smooth(d,.878,.897);
      const z=.0105*teeth*crest+.0017*line;
      return [x*d,y*d,z,.5+x*d*.34,.5+y*d*.43,1.54+.34*line+.42*teeth*(crest-.7)];
    }));
  }
  band(lip,timber);
  band([[-.014,0,1.36],[0,-.012,1.28],[.003,-.029,1.15],[.003,-depth+.018,1],[0,-depth+.006,.83],[-.017,-depth,.6]]
    .map(([offset,z,light])=>ring.map(({x,y,r,a})=>[x*(r+offset),y*(r+offset),z,a*.52,.46+z,light])),timber);

  // Closed lid: solid end grain at the split and two shallow lathe cuts
  // along the outside. Recesses stop before the flat hinge lugs.
  const back=[0,.33,.55,.69,.75,.773,.779,.785,.792,.811,.819,.826,.832,.863,.91,.956,.983];
  band(back.map(d=>ring.map(({x,y,r})=>{
    const trim=(d===.779||d===.819)?smooth(y,.09,.29):0;
    const curve=d+(r-1)*smooth(d,.85,.983);
    return [x*curve,y*curve,-depth+.009*trim,.5+x*curve*.34,.08+y*curve*.79,1.47-.99*trim];
  })),timber,true);
  cut.push([.989,0],[1.414,0],[1.43,-.014]);
  const section=[...cut.slice(1).reverse().map(([x,z])=>[-x,z]),...cut];
  band([0,1].map(v=>section.map(([x,z])=>[x,0,v?z:-depth,.5+x*.34,v?.67+z:.67-depth,v?.98:.68])),timber);
  const steel=new THREE.MeshStandardMaterial({color:0xaa9c8e,roughness:.3,metalness:.32});
  for(const side of [-1,1]){
    const hinge=new THREE.PlaneGeometry(.427,.15);
    const uv=hinge.attributes.uv;
    for(let i=0;i<uv.count;i++){
      uv.setXY(i,((side<0?20:1082)+uv.getX(i)*151)/1254,1-(573-uv.getY(i)*86)/1254);
    }
    const plate=new THREE.Mesh(hinge,new THREE.MeshStandardMaterial({map:face,roughness:.5,bumpMap:face,bumpScale:.001}));
    plate.position.set(side*1.204,.098,.012);
    plate.receiveShadow=true;
    half.add(plate);
    const mount=new THREE.Mesh(new THREE.BoxGeometry(.427,.153,.012),steel);
    mount.position.set(side*1.204,.098,.005);
    half.add(mount);
    for(let i=-1;i<=1;i++){
      const barrel=new THREE.Mesh(new THREE.CylinderGeometry(.029,.029,.136,24),steel);
      barrel.rotation.z=PI/2;
      barrel.position.set(side*1.204+i*.141,0,pinHeight);
      barrel.castShadow=true;
      root.add(barrel);
    }
  }
  // Only the moving leaf turns. The pin barrels stay on the common axis.
  const fixed=half.clone();
  const hinge=new THREE.Group();
  fixed.scale.y=-1;
  fixed.position.y=-.002;
  hinge.position.z=pinHeight;
  half.position.set(0,.002,-pinHeight);
  hinge.add(half);
  root.add(fixed,hinge);
  const shade=contact(1);
  root.add(shade,contact(-1));
  return closed=>{
    hinge.rotation.x=PI*closed;
    shade.material.uniforms.weight.value=1-smooth(closed,0,.25);
  };
}

// Contact shading on the tabletop underneath each half, with a soft falloff. A directional shadow map handles occlusion across the actual pastry.
function contact(sign) {
  const material = new THREE.ShaderMaterial({
    uniforms:{side:{value:sign},weight:{value:1}},
    transparent:true,depthWrite:false,
    vertexShader:`varying vec2 xy;
      void main(){ xy=position.xy; gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.); }`,
    fragmentShader:`varying vec2 xy; uniform float side,weight;
      void main(){
        vec2 q=xy+vec2(.0,.04);
        q.y*=side;
        float r=max(length(q)-1.,-q.y);
        r=min(r,max(abs(q.x)-1.425,abs(q.y-.12)-.12));
        float d=max(0.,r);
        float a=.64*exp(-d*31.)+.45*exp(-d*7.);
        gl_FragColor=vec4(.065,.021,.005,min(.94,a)*weight);
      }`
  });
  const plane = new THREE.Mesh(new THREE.PlaneGeometry(4,4),material);
  plane.renderOrder=-31;
  plane.position.z=-depth-.002;
  return plane;
}

export function woodenMould(renderer,redraw) {
  const scene = new THREE.Scene();
  const camera = new THREE.PerspectiveCamera(30,1,.1,30);
  const rig = new THREE.Group();
  const root = new THREE.Group();
  const food=new THREE.Group(),pan=new THREE.Group();
  // The mould, pastry and oil share a camera. Only the background passes
  // under the pastry as the camera follows it into the kadai.
  rig.add(root,food,pan);
  food.renderOrder=3;
  pan.visible=false;
  scene.add(rig);
  const key = new THREE.DirectionalLight(0xffedd8,2.18);
  key.position.set(2.8,2.6,4.6);
  key.castShadow=true;
  key.shadow.mapSize.set(896,896);
  Object.assign(key.shadow.camera,{left:-2,right:2,top:2,bottom:-2,near:1,far:10});
  key.shadow.camera.updateProjectionMatrix();
  key.shadow.bias=-.00115;
  key.shadow.normalBias=0;
  key.shadow.radius=3.7;
  const bounce = new THREE.DirectionalLight(0xffdfb8,.81);
  bounce.position.set(-3,-1,.8);
  scene.add(key,bounce,new THREE.HemisphereLight(0xfff5e9,0xc99576,1.38));
  const floor = new THREE.Mesh(new THREE.PlaneGeometry(5.2,9.6),new THREE.ShadowMaterial({opacity:.53,color:0x1e0902}));
  floor.position.z=-depth-.003;
  floor.renderOrder=-31;
  floor.receiveShadow=true;
  rig.add(floor);
  const kitchen=new THREE.Group();
  rig.add(kitchen);
  kitchen.visible=false;
  let ready=false,dough,spoon,lid,prepare,filling;
  const loader=new THREE.TextureLoader();
  async function load(name) {
    const tex=await loader.loadAsync('/story/'+name+'.webp');
    tex.colorSpace=THREE.SRGBColorSpace;
    tex.anisotropy=4;
    return tex;
  }
  // A small burst from the outer seam as the two halves meet.
  const dust = new THREE.InstancedMesh(new THREE.IcosahedronGeometry(1,0),
    new THREE.MeshBasicMaterial({color:0xffedcf,transparent:true,depthWrite:false}),106);
  const grainPose=new THREE.Object3D();
  dust.frustumCulled=false;
  root.add(dust);
  function pressDust(t){
    dust.visible=t>3.706&&t<3.99;
    if(!dust.visible)return;
    const age=(t-3.706)/.284;
    dust.material.opacity=.65*(1-smooth(age,.18,1));
    for(let i=0;i<dust.count;i++){
      const theta=PI*(.04+.92*((i*.618034)%1));
      const speed=(i*.4233)%1;
      const r=1.003+age*(.07+speed*.43);
      const z=age*(.31+((i*.735)%1)*.52)-age*age*.94;
      grainPose.position.set(cos(theta)*r,-sin(theta)*r,max(-depth,z));
      grainPose.scale.setScalar((.0018+.004*((i*.813)%1))*smooth(age,0,.08));
      grainPose.updateMatrix();
      dust.setMatrixAt(i,grainPose.matrix);
    }
    dust.instanceMatrix.needsUpdate=true;
  }
  let started=false;
  function warm(){
    if(started)return;
    started=true;
    Promise.all(['mould-face','mould-wood','flour','grain','mould-table'].map(load))
    .then(([face,wood,flour,grain,room])=>{
      wood.wrapS=THREE.RepeatWrapping;
      lid=board(root,face,wood);
      dough=chapati(food,flour);
      filling=grain;
      spoon=fillingSpoon(root,grain,room);
      load('hands').then(atlas=>{
        prepare=preparation(kitchen,atlas,wood,flour,room);
        redraw();
      }).catch(error=>console.warn('Using the kneading photograph.',error));
      ready=true;
      redraw();
    }).catch(error=>console.warn('Using the press photograph.',error));

  }

  const ortho=new THREE.OrthographicCamera(-1,1,1,-1,.1,30);
  function render(t,w,h,flight=null,working=false) {
    const p=THREE.MathUtils.clamp((t-.64)/1.28,0,1)*100;
    kitchen.visible=working;
    food.visible=!working;
    const prep=working?1-smooth(p,90,97):0;
    const portrait=w<=h;
    const travel=smooth(t,1.85,4.38);
    // Closing is permanent past contact. Only rewinding past the press
    // releases the dough and puts the filling back on the spoon.
    const fold=smooth(t,3.22,3.73);
    const closed=fold-smooth(t,3.84,4.22);
    pressDust(t);
    const scoop=smooth(t,2.13,2.62)-smooth(t,2.96,3.32);
    const palms=working?smooth(p,37,51)-smooth(p,58,69):0;
    const macro=1+(portrait?.109:.159)*scoop+.175*palms+.047*closed;
    const radius=macro*(portrait?min(.316*w,.21*h):min(.193*w,.39*h))*(.973+.05*travel)*(1+prep*(portrait?.016:.048));
    const roll=-.129+.075*travel;
    const inclination=.29+prep*.184+.19*sin(PI*travel)+.135*closed;
    const cameraMove=flight?.move||0;
    const size=THREE.MathUtils.lerp(radius,flight?.size??radius,cameraMove);
    camera.aspect=w/h;
    camera.position.z=h/(2*Math.tan(PI/12)*size);
    camera.updateProjectionMatrix();
    camera.projectionMatrix.elements[8]=portrait?0:-.373;
    camera.projectionMatrix.elements[9]=portrait?-.326:.005;
    if(cameraMove){
      // Normalize the perspective projection at the board plane so the
      // transition to the close oil shot preserves apparent size.
      const {cx,cy}=flight;
      Object.assign(ortho,{left:-cx*w/size,right:(1-cx)*w/size,top:cy*h/size,bottom:(cy-1)*h/size});
      ortho.updateProjectionMatrix();
      const matrix=camera.projectionMatrix.elements;
      for(let i=0;i<16;i++)matrix[i]=THREE.MathUtils.lerp(matrix[i]/camera.position.z,ortho.projectionMatrix.elements[i],cameraMove);
    }
    camera.projectionMatrixInverse.copy(camera.projectionMatrix).invert();
    rig.rotation.x=-THREE.MathUtils.lerp(inclination,flight?.angle??inclination,cameraMove);
    root.rotation.z=roll;
    // Track across the work surface. The press and its shadow move away
    // together while the pastry follows its independent trajectory.
    root.visible=floor.visible=!flight || flight.track<1;
    root.position.y=-(portrait ? 4.95 : 3.24)*smooth(flight?.track??0,0,.72);
    pan.visible=!!flight;
    // Span both the receding press and the airborne pastry.
    floor.position.y=root.position.y*.5;
    if(working){
      root.position.y=prepare(p,portrait);
      root.visible=p>89;
      floor.position.y=0;
    }
    lid(closed);
    dough(fold,smooth(t,2.55,2.96),smooth(t,3.69,3.746));
    spoon(t,fold);
    food.position.set(0,0,0);
    food.rotation.set(0,0,roll,'ZXY');
    if(flight)flight.place(food,roll);
    for(const part of food.children){
      part.receiveShadow=root.visible;
      const blended=!!flight;
      if(part.material.transparent!==blended){
        part.material.transparent=blended;
        part.material.forceSinglePass=true;
        part.material.needsUpdate=true;
      }
    }
    renderer.shadowMap.enabled=root.visible||working;
    renderer.render(scene,camera);
    renderer.shadowMap.enabled=false;
  }
  return {warm,get filling(){return filling},get ready(){return ready},get prepReady(){return !!prepare},render,food,pan};
}
