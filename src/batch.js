import * as THREE from 'three';
import {turn,mesh,metal,specks,contact} from './utensils.js';

const {PI,sin,cos,sqrt,exp,max,min}=Math;
const {smoothstep:s,lerp}=THREE.MathUtils;
export const basin=-.108;

export function flourWell(tray,root,flour,room){
  const brass=metal(room,0xc58a42,.36);
  const steel=metal(room,0xdfc6a4,.44);
  turn(tray,[[0,-.23],[.87,-.23],[.928,-.201],[1.09,-.096],[1.21,.113],[1.227,.118],
    [1.234,.14],[1.216,.152],[1.195,.146],[1.18,.125],[1.102,.013],[1.027,-.061],[.95,-.099],[.87,basin],[0,basin]],steel);
  for(const [r,z,t] of [[1.21,.132,.019],[1.16,.072,.007],[1.15,.055,.005],[.86,basin,.003]]){
    mesh(tray,new THREE.TorusGeometry(r,t,10,144),brass).position.z=z;
  }
  contact(tray)(0,0,-.229,1.28,1.25,.6);
  specks(tray,.958,basin+.002,1800,flour);
  const cup=new THREE.Group();
  root.add(cup);
  turn(cup,[[0,-.24],[.18,-.24],[.207,-.216],[.216,-.202],[.226,.18],
    [.239,.221],[.234,.235],[.218,.232],[.206,.18],[.196,-.187],[.18,-.208],[0,-.208]],brass);
  for(const z of [-.18,-.15,.16,.21]){
    mesh(cup,new THREE.TorusGeometry(.224+.02*z,.006,8,64),steel).position.z=z;
  }
  const wet=new THREE.MeshPhysicalMaterial({color:0xd4b788,roughness:.16,clearcoat:1,transparent:true,opacity:.79});
  const pool=mesh(tray,new THREE.RingGeometry(.001,1,96,20),wet);
  pool.castShadow=false;
  const poolBase=pool.geometry.attributes.position.clone();
  const flow=mesh(root,new THREE.CylinderGeometry(1,1,1,14,28, true),
    new THREE.MeshPhysicalMaterial({color:0xfff4dd,roughness:.09,clearcoat:1,transparent:true,opacity:.68,side:THREE.DoubleSide}));
  flow.castShadow=false;
  const stream=flow.geometry.attributes.position,base=stream.clone();
  flow.frustumCulled=false;
  const lip=new THREE.Vector3();
  const dry=mesh(tray,new THREE.RingGeometry(.001,.989,160,54),flour);
  const g=dry.geometry;
  const samples=Array.from({length:g.attributes.position.count},(_,i)=>{
    const x=g.attributes.position.getX(i),y=g.attributes.position.getY(i);
    return [x,y,Math.hypot(x,y),Math.atan2(y,x),.013*(Math.abs(sin(i*17.581)*9368.82)%1-.5)+.005*sin(i*814.36)];
  });
  const n=1880;
  const crumbs=new THREE.InstancedMesh(new THREE.IcosahedronGeometry(1,0),flour,n);
  const grain=new THREE.Object3D();
  crumbs.receiveShadow=true;
  crumbs.frustumCulled=false;
  tray.add(crumbs);
  const grains=Array.from({length:n},(_,i)=>[
    .295+.611*(.5+.5*sin(i*329.312))**.76,i*2.3999,.002+.017*(.5+.5*cos(i*16.73))**4
  ]);
  function height(r,a,p){
    const sweep=s(p-1.6*sin(3*a+r*8-p*.93),6,22);
    const ridge=.46+.039*sin(5*a)+.03*sin(9*a)-.23*sweep;
    const rake=1-.36*sweep*sin(4*a+12*r-.97*p);
    return (.156*exp(-(((r-ridge)/.21)**2))*rake+.082*exp(-(((r-.66)/.26)**2))+.022)*(1-s(p,11,24))*(1-s(r,.82,.965));
  }
  const update=p=>{
    const tip=s(p,1,5)-s(p,8,11),exit=s(p,9,15);
    cup.visible=p<15;
    cup.rotation.set(-.18,1.51*tip,-.28);
    cup.position.set(-.56+.104*tip-1.42*exit,.23-.11*tip+2.7*exit,.628+.16*tip+.31*exit);
    lip.set(.226,0,.225).applyQuaternion(cup.quaternion).add(cup.position);
    const fill=s(p,3,9),soak=s(p,9,19);
    const waterZ=basin+.029+fill*.081-.086*soak;
    const endX=lip.x+.201*tip,endY=lip.y-.14;
    flow.visible=p>2.6&&p<10;
    if(flow.visible){
      const start=s(p,8.65,10),end=s(p,2.6,3.8);
      for(let i=0;i<stream.count;i++){
        const a=lerp(start,end,.5-base.getY(i));
        const r=(.035-.018*a+.003*sin(a*21-p*10))*(s(p,2.6,3.45)-s(p,8.62,10));
        stream.setXYZ(i,lerp(lip.x,endX,a)+base.getX(i)*r,lerp(lip.y,endY,a)+base.getZ(i)*r,lerp(lip.z,waterZ-.023,a*a));
      }
      stream.needsUpdate=true;flow.geometry.computeVertexNormals();
    }
    pool.visible=p>3&&p<19;
    if(pool.visible){
      const pos=pool.geometry.attributes.position;
      const r=.368*sqrt(fill)*(1-soak);
      for(let i=0;i<pos.count;i++){
        const x=r*poolBase.getX(i),y=r*poolBase.getY(i);
        const d=Math.hypot(x-endX,y-endY);
        pos.setXYZ(i,x,y,waterZ+.013*sin(71*d-8*p)*exp(-3*d));
      }
      pos.needsUpdate=true;pool.geometry.computeVertexNormals();
    }
    dry.visible=p<24;
    if(dry.visible){
      samples.forEach(([x,y,r,a,grain],i)=>{
        const h=height(r,a,p);
        g.attributes.position.setZ(i,basin-.004+h+(grain+.005*sin(67*r+sin(a*19)*3+sin(11*r+4*a)*6-4*a))*s(h,0,.046));
      });
      g.attributes.position.needsUpdate=true; // normals follow contact in contact.js
    }
    crumbs.visible=p<25;
    if(crumbs.visible){
      grains.forEach(([r,a,d],i)=>{
        // Fingers draw in successive bands. Clumps rotate faster close to
        // the well, then stick together and disappear under the folded mass.
        const caught=s(p+.94*sin(a*3)-1.8*(cos(a)<0?1:0),4+r*8,15+r*10);
        const radius=r*(1-.85*caught);
        const angle=a+.18*sin(a*131)+caught*(1.77-r*1.04)*cos(a)+.17*sin(a+p)*caught;
        const z=basin+height(radius,angle,p)+d*.14+.095*caught-.16*s(p,20,25);
        grain.position.set(radius*cos(angle),radius*sin(angle),z);
        grain.rotation.set(a,angle,i);
        const size=d*(1+1.11*caught);
        grain.scale.set(1.35*size,size,.78*size);
        grain.updateMatrix();crumbs.setMatrixAt(i,grain.matrix);
      });
      crumbs.instanceMatrix.needsUpdate=true;
    }
    return cup.position;
  };
  return Object.assign(update,{flour:dry});
}
