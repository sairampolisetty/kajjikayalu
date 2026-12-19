import {releaseTime,fallTime,releaseHeight,contactTime} from './drop.js';
import { splitShell } from './break.js';
import * as THREE from 'three';
import {prepareCrust,centre,width} from './crust.js';

const { PI, sin, cos, min, max } = Math;
const {smoothstep:ease,lerp} = THREE.MathUtils;

// Coordinates are measured in pastry widths. The table is XY and the oil
// surface is at Z=0. All four shaders share the same point of impact.
const shared = /* glsl */ `
uniform float timer, heat, foam, shock, level, spin, flash, lightOn, ladle, wet;
uniform vec2 drift;
uniform sampler2D fizz;
vec2 aligned(vec2 xy) {
  float c=cos(spin), s=sin(spin);
  return mat2(c,-s,s,c)*(xy-drift);
}
float outline(vec2 p) {
  return max(p.y-.163,length(vec2(p.x,(p.y-.164)*1.16))-.478);
}
`;

function oilSurface(uniforms){
  const material=new THREE.ShaderMaterial({
    uniforms,transparent:true,depthWrite:false,depthTest:false,
    vertexShader:`varying vec2 coord;
      void main(){
        coord=uv;
        gl_Position=vec4(position.xy,.999,1.);
      }`,
    fragmentShader:shared+/* glsl */`
      varying vec2 coord;
      uniform vec2 extent,focus,cover;
      uniform float portrait,flatten,track;
      uniform sampler2D pan,portraitPan;
      void main(){
        vec2 p=(coord-focus)*extent;
        // The kadai enters above the retreating board. Feather only its
        // lower photographic boundary into the dark tabletop.
        p.y-=(1.-track)*mix(1.42,1.74,portrait);
        vec2 centre=portrait>.5 ? vec2(.5,.612) : vec2(.654,.454);
        vec2 uv=centre+p*cover;
        vec2 xy=p/vec2(1.,flatten);
        vec2 q=aligned(xy);
        float d=outline(q);
        vec2 radii=portrait>.5 ? vec2(.421,.174) : vec2(.362,.435);
        float basin=1.-smoothstep(.81,.986,length((uv-centre)/radii));
        float r=length(xy+vec2(.435,-.138));
        float pulse=r-shock+.026*sin(xy.x*18.+xy.y*9.)+.012*cos(xy.y*23.-timer*2.);
        float ring=exp(-abs(pulse)*15.)*sin(46.*pulse)*flash;
        float wake=pulse+.099;
        ring+=.47*exp(-abs(wake)*13.)*sin(63.*wake)*flash;
        float wave=sin(xy.x*33.+timer*1.8)*sin(xy.y*52.-timer*2.1);
        vec2 jitter=vec2(wave,sin(xy.x*53.+timer*3.3+wave));
        vec2 ray=normalize(xy+vec2(.435,-.138));
        vec2 moving=uv+basin*(jitter*(.0007+.0023*foam)+ray*ring*.015);
        vec3 col=portrait>.5 ? texture2D(portraitPan,moving).rgb : texture2D(pan,moving).rgb;
        float shade=1.-smoothstep(-.045,.082+max(level,0.)*.18,outline(q+max(0.,level)*vec2(.24,.26)));
        col*=1.-shade*(.79-.44*smoothstep(.05,.54,level));
        // Small wavelets and an expanding pressure ring bend the window reflection.
        col+=basin*vec3(1.,.49,.08)*(.078+.24*wave*wave)*max(0.,ring);
        if(foam>.001 && basin>.001){
          float reach=1.-smoothstep(.014,.243,d+wave*.034);
          float contact=1.-smoothstep(-.034,.124,level+q.x*.27*flash);
          vec2 flow=normalize(q+vec2(.001,.04))*.018;
          vec2 b=xy*.73+.5+jitter*.002;
          vec3 first=texture2D(fizz,b+flow*sin(timer*.83+wave*.23)).rgb;
          vec3 second=texture2D(fizz,b.yx*1.63+flow*cos(timer*1.21)).rgb;
          float flicker=smoothstep(-.7,.9,sin(xy.x*45.+xy.y*24.+timer*4.1+wave));
          vec3 hot=mix(first,second,.23+.62*flicker);
          float froth=foam*basin*reach*(.11+.89*contact);
          col=mix(col,hot*vec3(1.32,1.28,1.15),clamp(froth,0.,1.));
          col+=second*.31*froth;
          // Warm backlight through the rising wisps just above the oil.
          vec2 air=xy*vec2(1.,.78)-vec2(.0,timer*.093);
          float curl=sin(air.y*18.+sin(air.x*11.)+timer*.29);
          float vapor=sin(air.x*32.+curl*1.9+sin(air.y*8.));
          col+=vec3(.038,.030,.023)*pow(.5+.5*vapor,3.)*foam
            *smoothstep(.06,.29,xy.y)*(1.-smoothstep(.22,.68,length(xy)));
        }
        float mask=portrait>.5 ? smoothstep(.08,.50,coord.y) : smoothstep(.24,.58,coord.x);
        col*=mix(.085,1.,mask)*(.62+.38*smoothstep(0.,.155,1.-coord.y));
        float bottom=mix(smoothstep(.002,.18,uv.y),smoothstep(.26,.433,uv.y),portrait);
        col=mix(vec3(.009,.0024,.0007),col,smoothstep(.002,.085,uv.y));
        float maskPan=mix(bottom,1.,smoothstep(.81,1.,track));
        gl_FragColor=vec4(col,lightOn*maskPan);
        #include <colorspace_fragment>
      }`
  });
  const mesh = new THREE.Mesh(new THREE.PlaneGeometry(2,2),material);
  mesh.frustumCulled=false;
  mesh.renderOrder=-20;
  return mesh;
}

// A dished skimmer. The perforations expose the oil through the steel,
// with a broad contact shadow under the pastry and an amber waterline.
function skimmer(uniforms) {
  const mesh = new THREE.Mesh(new THREE.PlaneGeometry(2.3,2.3,62,62),
    new THREE.ShaderMaterial({
      uniforms,transparent:true,side:THREE.DoubleSide,forceSinglePass:true,
      vertexShader:shared+/* glsl */`
        varying vec3 world;
        varying vec2 st;
        uniform mat3 spoonAngle;
        uniform vec3 scoop;
        void main(){
          vec2 p=position.xy+.53;
          float radius=length(p);
          float handle=max(0.,dot(p,vec2(.7071))-.45);
          float z=.095*min(1.,radius*radius*4.)+handle*.49;
          world=spoonAngle*vec3(p,z)+scoop;
          st=p+.5;
          gl_Position=projectionMatrix*modelViewMatrix*vec4(p,z,1.);
        }`,
      fragmentShader:shared+/* glsl */`
        uniform sampler2D steel;
        varying vec3 world;
        varying vec2 st;
        void main(){
          vec2 q=st;
          if(min(q.x,q.y)<.001)discard;
          if(q.x+q.y>1.79){
            if(abs(q.x-q.y)>.11) discard;
            float along=dot(q,vec2(.5));
            q-=vec2(along-.914-.025*sin((along-.914)*40.));
          }
          if(max(q.x,q.y)>.999)discard;
          vec4 metal=texture2D(steel,q);
          if(metal.a<.47)discard;
          float occlusion=1.-smoothstep(-.012,.095,outline(aligned(world.xy+vec2(.0,.035))));
          vec3 col=metal.rgb*(1.-occlusion*.82);
          float below=1.-smoothstep(-.16,.035,world.z);
          float shine=exp(-abs(st.x-st.y-.04)*80.);
          col+=.055*shine*vec3(1.,.86,.59);
          col*=mix(vec3(1.),vec3(.65,.31,.09),below);
          gl_FragColor=vec4(col,ladle*(1.-below*.82));
          #include <colorspace_fragment>
        }`
    }));
  mesh.renderOrder=1;
  return mesh;
}

// Intersecting glassy beads travel from the seam along the surface, burst
// upward during impact, then drain from individual holes under gravity.
function droplets(uniforms){
  const count=876;
  let seed=471;
  function rand(){
    seed=(1664525*seed+1013904223)>>>0;
    return seed/4294967296;
  }
  const geometry=new THREE.InstancedBufferGeometry();
  const plane=new THREE.PlaneGeometry(2,2);
  geometry.index=plane.index;
  geometry.setAttribute('position',plane.attributes.position);
  const values=[];
  for(let i=0;i<863;i++)values.push(rand(),rand(),rand(),rand());
  // Pair each draining drop with a surface ripple at the same XY coordinates.
  values.push(...values.slice(850*4));
  geometry.setAttribute('grain',new THREE.InstancedBufferAttribute(new Float32Array(values),4));
  geometry.instanceCount=count;
  const material=new THREE.ShaderMaterial({
    uniforms,transparent:true,depthWrite:false,
    vertexShader:shared+/* glsl */`
      attribute vec4 grain;
      uniform float lift,drain,impact,flatten;
      uniform vec3 scoop;
      uniform mat3 spoonAngle;
      varying vec2 circle;
      varying float strength,ring;
      void main(){
        ring=-1.;
        float u=grain.x;
        float phase=fract(timer*(.48+.57*grain.z)+grain.y);
        float a=u*4.88;
        vec2 dir=vec2(cos(a),-sin(a));
        vec2 edge=vec2(.465*dir.x,.156+.411*dir.y);
        if(a>3.14159){
          edge=vec2(mix(-.46,.46,(a-3.14159)/1.74),.164);
          dir=vec2(0.,1.);
        }
        float radius=.003+.013*pow(grain.w,3.);
        float height=.01+grain.y*.018;
        vec2 xy=edge+dir*(phase*phase*.125+grain.z*.045-.026);
        mat2 rot=mat2(cos(spin),sin(spin),-sin(spin),cos(spin));
        strength=foam*smoothstep(0.,.19,phase)*(1.-smoothstep(.82,1.,phase));
        strength*=1.-smoothstep(-.008,.112,level+edge.x*.31*flash);
        radius*=.44+phase;
        if(gl_InstanceID>=690){
          float flight=clamp((impact-.28*grain.y-.25*edge.x)*1.68,0.,1.);
          xy=edge+dir*flight*(.065+.30*grain.z);
          height=.006+flight*(1.-flight)*(.14+.83*grain.y);
          strength=sin(flight*3.14159)*flash;
          radius*=.79;
        }
        vec3 world=vec3(rot*xy+drift,height);
        vec2 stretch=vec2(1.);
        if(gl_InstanceID>=850){
          float v=fract(timer*(.74+grain.x*.62)+grain.z);
          float theta=3.38+2.64*grain.y;
          float r=.28+.17*grain.z;
          world=scoop+spoonAngle*vec3(r*cos(theta),r*sin(theta),.38*r*r);
          float fall=clamp((v-.13)*1.58,0.,1.);
          if(gl_InstanceID>=863){
            ring=clamp((v-.758)*4.13,0.,1.);
            radius=.009+ring*.052;
            stretch.y=flatten;
            strength=drain*lift*.7*sin(3.14159*ring);
            world.z=.001;
          }else{
            world.z-=fall*fall*max(.0,world.z);
            radius=.0048+grain.w*.0056;
            stretch.y=1.1+fall*1.1;
            strength=drain*lift*smoothstep(.0,.16,v)*(1.-smoothstep(.746,.77,v));
          }
        }
        circle=position.xy;
        vec4 view=modelViewMatrix*vec4(world,1.);
        view.xy+=circle*radius*stretch*min(1.,strength*4.);
        gl_Position=projectionMatrix*view;
      }`,
    fragmentShader:/* glsl */`
      varying vec2 circle;
      varying float strength,ring;
      void main(){
        float rr=dot(circle,circle);
        if(rr>1.)discard;
        vec3 n=vec3(circle,sqrt(1.-rr));
        float rim=pow(rr,2.);
        float key=pow(max(0.,dot(n,normalize(vec3(.55,.58,.64)))),27.);
        float bounce=pow(max(0.,dot(n,normalize(vec3(-.52,-.73,.41)))),16.);
        vec3 amber=mix(vec3(.048,.012,.001),vec3(.81,.31,.039),rim);
        vec3 glints=vec3(2.,1.6,.95)*key+vec3(1.1,.68,.29)*bounce;
        gl_FragColor=vec4(amber+glints,strength*min(1.,.43+rim*.7+key+bounce));
        if(ring>=0.){
          float wave=abs(sqrt(rr)-.79);
          float shine=pow(abs(dot(circle,vec2(.52,.85))),3.);
          gl_FragColor=vec4(vec3(.83,.39,.064)*(.09+1.3*shine),
            (1.-smoothstep(.035,.12,wave))*strength);
        }
        #include <colorspace_fragment>
      }`
  });
  const mesh=new THREE.Mesh(geometry,material);
  mesh.frustumCulled=false;
  mesh.renderOrder=5;
  return mesh;
}

export function frying(mould,product,redraw) {
  let ready=false,spoon,beads,updateCrust,fracture;
  const offset=new THREE.Vector3(),pivot=new THREE.Vector3();
  mould.pan.scale.setScalar(width);
  const values={};
  for(const k of ['timer','heat','foam','shock','level','spin','flash','lightOn','ladle',
    'track','wet','puff','contact','portrait','flatten','lift','drain','impact','crack']){
    values[k]=0;
  }
  for(const k of ['drift','extent','focus','cover'])values[k]=new THREE.Vector2();
  values.scoop=new THREE.Vector3();
  values.spoonAngle=new THREE.Matrix3();
  const loader=new THREE.TextureLoader();
  async function load(name){
    const tex=await loader.loadAsync('/story/'+name+'.webp');
    tex.colorSpace=THREE.SRGBColorSpace;
    return tex;
  }
  let u;
  const textures=new Map();
  let started=false;
  function warm(mobile){
    const name=mobile?'pan-portrait':'pan';
    if(textures.has(name))return;
    const image=load(name);
    textures.set(name,image);
    if(started){
      image.then(tex=>{
        if(u){u[mobile?'portraitPan':'pan'].value=tex;redraw()}
      }).catch(()=>console.warn('Using the current pan orientation.'));
      return;
    }
    started=true;
    Promise.all([image,load('skimmer'),load('fizz')]).then(([pan,steel,fizz])=>{
      fizz.wrapS=fizz.wrapT=THREE.MirroredRepeatWrapping;
      Object.assign(values,{pan,steel,fizz,portraitPan:pan,crust:product.material.map});
      u=Object.fromEntries(Object.entries(values).map(([k,value])=>[k,{value}]));
      spoon=skimmer(u);
      beads=droplets(u);
      const spray=new THREE.Group();
      spray.renderOrder=5;
      spray.add(beads);
      mould.pan.add(oilSurface(u),spoon,spray);
      for(const [file,texture] of textures){
        if(file!==name)texture.then(tex=>{
          u[file==='pan'?'pan':'portraitPan'].value=tex;
          redraw();
        }).catch(()=>{});
      }
      ready=true;
      redraw();
    }).catch(error=>console.warn('Using the kitchen stills for the fry.',error));

  }

  function reset(){
    fracture?.reset();
    if(!updateCrust)return;
    for(const k of ['heat','puff','wet','contact'])u[k].value=0;
  }

  function render(t,w,h,pose){
    if(!updateCrust){
      updateCrust=prepareCrust(mould.food,product,u);
      // Direct links skip the shadowed handoff. Initialize the new shell
      // shader with the mould in view before switching to the oil camera.
      // Both draws complete before the browser presents the first frame.
      paint(4.31,w,h,pose);
    }
    if(t>=6.84){
      fracture??=splitShell(mould.food,mould.filling,u);
      fracture.update(t,w<=h);
    }else fracture?.reset();
    paint(t,w,h,pose);
  }

  function paint(t,w,h,pose){
    const mobile=w<=h;
    const splash=contactTime(mobile);
    const transfer=ease(t,4.245,releaseTime);
    const move=ease(t,4.38,releaseTime);
    const drop=THREE.MathUtils.clamp((t-releaseTime)/fallTime,0,1);
    const settle=ease(t,4.942,5.095);
    const boil=ease(t,splash,4.992)*(1-ease(t,5.77,6.045));
    const cook=ease(t,4.99,5.71);
    const puff=ease(t,4.945,5.5);
    const scoop=ease(t,5.53,5.816);
    const lift=ease(t,5.8,6.095);
    const release=ease(t,6.235,6.51);
    const exit=ease(t,6.25,6.84);
    const seconds=performance.now()*.001;
    const track=ease(t,4.375,4.724);
    const pan=ease(track,.0,.19)*(1-ease(t,6.18,6.48));
    const flash=ease(t,splash,splash+.032)*(1-ease(t,4.97,5.17));
    const depth=releaseHeight(mobile)*(1-drop*drop)-.041*ease(t,4.93,4.974)+.041*settle;
    const height=lerp(depth+.006*boil*sin(seconds*3.6)+.291*lift,0,exit);
    const angle=lerp(.75+.13*lift,0,exit);
    const turn=.095-.182*settle+.22*cook-.105*lift;
    const spin=lerp(turn+.025*boil*sin(seconds*1.79),pose.roll,exit);
    const panSize=mobile?min(w*.828,h*.64):min(w*.466,h*.832);
    const size=lerp(panSize*(1+.049*cook+.049*lift),pose.size*1.14,exit);
    const cx=lerp(mobile ? .5 : .679,.5,exit);
    const cy=lerp(mobile ? .398 : .566,mobile ? .49 : .52,exit);
    const dx=.018*sin(t*9.)*boil;
    const dy=.012*sin(t*7.)*boil;
    const aspect=mobile ? 941/1672 : 1672/941;
    const imageW=max(w*(mobile?1.27:1.09),h*aspect*(mobile?1.13:1.095));
    values.extent.set(w/size,h/size);
    values.focus.set(cx,1-cy);
    values.cover.set(size/imageW,size/imageW*aspect);
    values.drift.set(dx,dy);
    function place(food,roll){
      // Move the centre of mass clear of the lower cavity before crossing
      // to the pan. The left corner leads on impact and buoyancy levels it.
      pivot.copy(centre).applyQuaternion(food.quaternion);
      offset.set(dx,dy,height).multiplyScalar(width);
      pivot.lerp(offset,transfer);
      pivot.x+=.105*sin(PI*transfer);
      pivot.y+=.162*sin(PI*transfer);
      pivot.z+=.05*sin(PI*transfer);
      food.rotation.set(
        -.09*transfer*(1-settle)+.04*boil*cos(seconds*2.3)+lift*.17*(1-exit)+exit*.09,
        -.264*transfer*(1-settle)+.036*boil*sin(seconds*2.58)+pose.turn*exit,
        lerp(roll,spin,transfer)+.066*sin(PI*transfer),'ZXY');
      offset.copy(centre).applyQuaternion(food.quaternion);
      food.position.copy(pivot).sub(offset);
      updateCrust();
    }
    spoon.visible=t>=5.53&&t<6.51;
    spoon.position.set(.86*(1-scoop)+.54*release,.55*(1-scoop)+.048*lift-.68*release,
      -.27+.142*scoop+.296*lift-.28*release);
    spoon.rotation.set(.18*(1-scoop)-.098*lift,-.11*(1-scoop),.17*(1-scoop)-.055*lift);
    spoon.updateMatrix();
    values.spoonAngle.setFromMatrix4(spoon.matrix);
    values.scoop.copy(spoon.position);
    beads.visible=t>=splash && t<6.31;
    const flicker=boil*(1-.16*cook);
    const dynamic={
      timer:seconds*1.25+t*3.8,heat:cook,puff,foam:flicker,shock:(t-splash)*4.8,
      level:height,spin,flash,track,lightOn:pan,portrait:mobile?1:0,flatten:cos(angle),
      ladle:ease(t,5.53,5.72)*(1-release),contact:ease(t,splash-.007,splash+.022)*(1-ease(t,5.85,6.05)),
      wet:ease(t,splash,5.04)*(1-ease(t,5.97,6.65)),
      lift,drain:1-ease(t,6.14,6.31),impact:(t-splash)*6.2,
    };
    for(const k in dynamic)u[k].value=dynamic[k];
    mould.render(t,w,h,{place,move,angle,cx,cy,size:size/width,track});
  }
  return {warm,get ready(){return ready},render,reset};
}
