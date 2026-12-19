import * as THREE from 'three';

const {PI,cos,sin,exp}=Math;
const {smoothstep:s,lerp}=THREE.MathUtils;
const V=THREE.Vector3;

// Build closed sections around a centreline. Two independent sets of UVs
// follow the back and palm, including each nail and fingertip. No billboard.
function skinMaterial(map){
  const skin=new THREE.MeshStandardMaterial({map,roughness:.69,bumpMap:map,bumpScale:.00092,color:0xe8d5c7,side:THREE.DoubleSide});
  skin.onBeforeCompile=shader=>{
    shader.vertexShader='attribute vec3 palmUV; attribute float nailBed; varying float gloss; varying vec3 innerSkin;\n'+shader.vertexShader
      .replace('#include <uv_vertex>','#include <uv_vertex>\ninnerSkin=palmUV; gloss=nailBed;');
    shader.fragmentShader='varying float gloss; varying vec3 innerSkin;\n'+shader.fragmentShader
      .replace('#include <map_fragment>',`
        vec4 dorsal=texture2D(map,vMapUv);
        vec4 palm=texture2D(map,innerSkin.xy);
        diffuseColor*=mix(dorsal,palm,smoothstep(-.44,.44,innerSkin.z));
        diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.65,.36,.245),.22*gloss);
      `)
      .replace('#include <roughnessmap_fragment>',
        '#include <roughnessmap_fragment>\nroughnessFactor-=.31*gloss;');
  };
  return skin;
}

function loft(group,mat,steps,count=24,name='palm'){
  const g=new THREE.BufferGeometry();
  const pos=new THREE.BufferAttribute(new Float32Array(steps*count*3),3);
  const uv=new THREE.BufferAttribute(new Float32Array(steps*count*2),2);
  const palm=new THREE.BufferAttribute(new Float32Array(steps*count*3),3);
  const nailBed=new THREE.BufferAttribute(new Float32Array(steps*count),1);
  const idx=[];
  for(let j=1;j<steps;j++)for(let i=0;i<count;i++){
    const a=count*j+i,b=count*j+(i+1)%count;
    idx.push(a-count,b-count,a,a,b-count,b);
  }
  g.setIndex(idx);
  g.setAttribute('nailBed',nailBed);
  g.setAttribute('position',pos);g.setAttribute('uv',uv);g.setAttribute('palmUV',palm);
  const obj=new THREE.Mesh(g,mat);
  obj.castShadow=obj.receiveShadow=true;
  obj.frustumCulled=false;
  obj.name=name;
  group.add(obj);
  const p=new V();
  return (j,origin,across,up,w,h,front,back,load=0,nail=0)=>{
    for(let k=0;k<count;k++){
      const i=count*j+k,a=2*PI*k/count;
      const x=sin(a),z=cos(a);
      // The fingertip pad and heel flatten on load. Flatten the dorsal
      // surface near the nail and leave a very slight ridge at its edge.
      const pad=load*s(-z,.22,1);
      const cap=nail*(.15*s(z,.3,.86)-.076*s(z,.83,1));
      let depth=h*(z+.132*pad+cap);
      if(name==='palm' && j>=8){
        const peaks=.5+.5*cos(36*(x*w+.085));
        depth+=.014*peaks*s(z,.08,.9)*exp(-(((origin.y-.215)/.109)**2));
        depth-=.012*s(-z,.2,1)*x*x;
      }
      p.copy(origin).addScaledVector(across,w*x*(1+.029*pad)).addScaledVector(up,depth);
      nailBed.setX(i,nail*s(z,.55,.72));
      pos.setXYZ(i,p.x,p.y,p.z);
      uv.setXY(i,(front[0]+x*front[2])/1536,1-(front[1]+x*(front[3]||0))/1024);
      palm.setXYZ(i,(back[0]-x*back[2])/1536,1-(back[1]+x*(back[3]||0))/1024,-z);
    }
    if(j===steps-1){
      pos.needsUpdate=uv.needsUpdate=palm.needsUpdate=true;
      g.computeVertexNormals();
    }
  };
}

const sections=[
  // distance along the hand, half width, thickness, elevation, centre of dorsal UV, atlas row, width
  [-4,.323,.246,.685,495,909,102],[-2.05,.296,.22,.268,495,1001,108],
  [-1.24,.249,.18,.101,491,970,105],[-.83,.218,.159,.042,491,910,102],
  [-.56,.205,.137,.012,491,825,101],[-.432,.212,.126,0,488,783,107],
  [-.35,.266,.14,0,472,735,135],[-.24,.312,.154,0,459,672,154],
  [-.11,.342,.153,0,467,604,170],[.045,.359,.141,.003,473,525,173],
  [.182,.352,.119,.001,485,457,166],[.26,.35,.106,-.003,488,411,160],
  [.314,.321,.079,-.008,481,393,145],[.353,.255,.023,-.015,480,386,100],
  [.36,.18,.001,-.015,480,383,85]
];
// MCP, PIP and DIP proportions vary by digit. Atlas endpoints follow
// the nail beds on the left and the finger pads on the right.
const digits=[
  [-.264,.25,.66,.079,369,356,80,1173,70],
  [-.085,.278,.732,.082,465,470,19,1074,14],
  [.093,.257,.674,.078,548,560,71,978,69],
  [.254,.214,.528,.069,630,647,190,899,189]
];
// Ring spacing follows the knuckle creases and the taper of the nail bed.
const joints=[0,.06,.15,.28,.374,.414,.448,.48,.51,.583,.656,.69,.719,.75,.78,.818,.86,.91,.948,.974,.991,1];
const girth=[.93,.986,1.01,.959,.94,.989,1.02,.996,.951,.864,.846,.892,.919,.89,.829,.794,.804,.81,.728,.563,.346,.002];
const ux=new V(1,0,0),uz=new V(0,0,1);

export function hands(parent,atlas){
  const skin=skinMaterial(atlas);
  const gold=new THREE.MeshStandardMaterial({color:0xffb93e,roughness:.26,metalness:.42});
  const copper=new THREE.MeshStandardMaterial({color:0x9e390e,roughness:.36,metalness:.34});
  function build(side){
    const arm=new THREE.Group();
    arm.name=side===1?'right':'left';
    arm.scale.x=-side;
    parent.add(arm);
    const trunk=loft(arm,skin,sections.length,32);
    const jointsAtWrist=[];
    function wrist(force,cup){
      const bend=s(cup,.82,1.4);
      const wristX=y=>.048*s(-y,.08,.43)-bend*.312*s(-y,.29,1.48);
      sections.forEach(([y,w,h,z,x,v,r],i)=>{
        const back=s(-y,.39,1.47);
        const rise=(.11+.29*force)*back + .04*cup*s(-y,.13,.7);
        const heel=force*exp(-(((y+.17)/.22)**2));
        trunk(i,new V(wristX(y),y,z+rise),ux,uz,w*(1+.022*heel),h,
          [x,v,r],[1542-x,v,r*.93],heel);
      });
      for(const b of jointsAtWrist){
        b.position.x=wristX(b.position.y);
        b.rotation.y=-.36*bend;
        b.position.z=.03+(.11+.29*force)*s(-b.position.y,.39,1.47)+.04*cup*s(-b.position.y,.13,.7);
        b.rotation.x=PI/2-.16-.21*force;
      }
    }
    for(const [y,r,mat] of [[-.63,.013,gold],[-.67,.021,copper],[-.704,.009,gold],[-.737,.011,gold]]){
      const b=new THREE.Mesh(new THREE.TorusGeometry(.226,r,10,64),mat);
      b.scale.y=.805;
      b.rotation.x=PI/2-.088;
      b.position.set(.047,y,.03);
      b.castShadow=true;
      arm.add(b);jointsAtWrist.push(b);
    }
    const tubes=['index','middle','ring','little'].map(name=>loft(arm,skin,joints.length,20,name));
    const thumb=loft(arm,skin,joints.length,22,'thumb');
    const base=new V(),right=new V(),up=new V(),axis=new V();
    const angles=new Float32Array(joints.length);
    const {clamp}=THREE.MathUtils;
    function move(x,y,z,az,bank,curl,reach=.16,grip=.3,spread=.06,force=0,phase=0){
      arm.visible=true;
      arm.position.set(x,y,z);
      arm.rotation.set(0,-side*bank,PI-side*az,'ZYX');
      wrist(force,bank);
      digits.forEach(([cx,cy,length,r,src,tip,tipV,pad,padV],d)=>{
        // MCP abduction diminishes with flexion. The distal joint follows
        // the middle joint and the shorter little finger curls first.
        const yaw=(d-1.43)*clamp(spread,.017,.113)*(1-.57*s(curl,.2,1));
        const stagger=.052*sin(phase-.68*d+.19*side);
        const mcp=clamp(reach+curl*(.46+.052*d)+stagger,-.26,1.31);
        const pip=clamp(curl*(1.05+.035*d)+stagger,.025,1.57);
        const dip=clamp(.66*pip+.024*sin(phase-d),.018,1.02);
        base.set(cx,cy,-.004);
        right.set(cos(yaw),-sin(yaw),0);
        for(let j=0;j<joints.length;j++){
          const u=joints[j];
          angles[j]=mcp*s(u,0,.165)+pip*s(u,.31,.549)+dip*s(u,.622,.825);
          const mid=j?(angles[j]+angles[j-1])*.5:0;
          axis.set(sin(yaw)*cos(mid),cos(yaw)*cos(mid),-sin(mid));
          if(j)base.addScaledVector(axis,length*(u-joints[j-1]));
          up.set(sin(yaw)*sin(angles[j]),cos(yaw)*sin(angles[j]),cos(angles[j]));
          const width=r*girth[j];
          const v=d===3?426:393;
          const nail=s(u,.785,.84)-s(u,.945,1);
          const crease=1-.047*exp(-(((u-.448)/.025)**2))-.045*exp(-(((u-.719)/.022)**2));
          tubes[d](j,base,right,up,width,.93*width*crease,
            [lerp(src,tip,u),lerp(v,tipV,u),width*404],
            [lerp(1544-src,pad,u),lerp(v,padV,u),width*368],force*s(u,.6,.88),nail);
        }
      });
      // Separate thumb saddle, MCP and IP axes. The first segment is
      // buried in the thenar pad, well behind the index knuckle.
      base.set(-.17,-.251,-.007);
      let prevFlex=0,prevYaw=-1.15;
      joints.forEach((u,j)=>{
        const flex=grip*(.21+.72*s(u,.25,.58)+.53*s(u,.65,.82));
        const yaw=-1.15+.35*s(u,.17,.58)+(.21+.18*grip)*s(u,.49,.88);
        const pitch=(flex+prevFlex)*.5,turn=(yaw+prevYaw)*.5;
        axis.set(sin(turn)*cos(pitch),cos(turn)*cos(pitch),-sin(pitch));
        if(j)base.addScaledVector(axis,.638*(u-joints[j-1]));
        right.set(cos(yaw),-sin(yaw),0);
        up.set(sin(yaw)*sin(flex),cos(yaw)*sin(flex),cos(flex));
        const w=(.135-.036*s(u,.02,.59))*girth[j];
        thumb(j,base,right,up,w,.93*w,
          [lerp(342,151,u),lerp(656,380,u),w*274,-w*169],
          [lerp(1200,1407,u),lerp(646,378,u),w*255,-w*176],force,s(u,.78,.868)-s(u,.94,1));
        prevFlex=flex;prevYaw=yaw;
      });
    }
    return {move,arm,side};
  }
  return [-1,1].map(build);
}
