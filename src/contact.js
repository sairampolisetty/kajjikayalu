import * as THREE from 'three';
import {basin} from './batch.js';

const {min,max,sqrt,abs}=Math;
const {smoothstep:s,lerp,clamp}=THREE.MathUtils;

// The bowl is a turned profile. A slightly expanded inner surface accounts
// for the rolled lip and for triangles between neighbouring sample points.
function floorAt(r){
  return basin+.006+.013*s(r,.84,.951)+.057*s(r,.916,1.046)
    +.2*s(r,1.007,1.196);
}

// Signed minimum of the hand's entire vertex set in a direction. Each
// triangle shares its vertices' half-space. This includes thumbs and wrists.
function support(hand){
  const m=hand.arm;
  m.updateMatrix();
  const e=m.matrix.elements;
  let edge=Infinity;
  for(const part of m.children){
    if(!part.geometry.attributes.palmUV)continue;
    const a=part.geometry.attributes.position.array;
    for(let k=0;k<a.length;k+=3){
      const x=e[0]*a[k]+e[4]*a[k+1]+e[8]*a[k+2]+e[12];
      edge=min(edge,x*hand.side);
    }
  }
  return edge;
}

const N=137,K=64,H=(N-1)/2;
function lowerSkin(hand){
  const grid=new Float32Array(N*N);
  const samples=hand.arm.children.filter(c=>c.geometry.attributes.palmUV);
  const bands=hand.arm.children.filter(c=>!c.geometry.attributes.palmUV);
  const bandMatrix=new THREE.Matrix4();
  const xyz=samples.map(c=>new Float32Array(c.geometry.attributes.position.array.length));
  function sample(){
    hand.arm.updateMatrix();
    const e=hand.arm.matrix.elements;
    for(let j=0;j<samples.length;j++){
      const a=samples[j].geometry.attributes.position.array;
      const b=xyz[j];
      for(let k=0;k<a.length;k+=3){
        const x=a[k],y=a[k+1],z=a[k+2];
        b[k]=e[0]*x+e[4]*y+e[8]*z+e[12];
        b[k+1]=e[1]*x+e[5]*y+e[9]*z+e[13];
        b[k+2]=e[2]*x+e[6]*y+e[10]*z+e[14];
      }
    }
  }
  // Conservative lower envelope of the articulated skin. Parabolic kernels
  // fill the spaces between ring samples, including the broad palm pads.
  function stamp(collect){
    grid.fill(4);
    for(let j=0;j<xyz.length;j++){
      const a=xyz[j],radius=Math.round(lerp(j===0?9:6,3,collect));
      const curvature=lerp(j===0?3.6:7.5,18,collect)/(K*K);
      for(let k=0;k<a.length;k+=3){
        const x=H+a[k]*K,y=H+a[k+1]*K,z=a[k+2];
        if(x< -radius||x>N+radius||y< -radius||y>N+radius)continue;
        const lo=max(0,Math.ceil(x-radius)),hi=min(N-1,Math.floor(x+radius));
        for(let v=max(0,Math.ceil(y-radius));v<=min(N-1,y+radius);v++){
          const row=v*N,h=z+curvature*(v-y)**2;
          for(let u=lo;u<=hi;u++){
            const height=h+curvature*(u-x)**2;
            if(grid[row+u]>height)grid[row+u]=height;
          }
        }
      }
    }
  }
  function height(x,y){
    const i=H+x*K,j=H+y*K;
    if(i<0||i>=N-1||j<0||j>=N-1)return 4;
    const u=i|0,v=j|0,k=v*N+u;
    return lerp(lerp(grid[k],grid[k+1],i-u),lerp(grid[k+N],grid[k+N+1],i-u),j-v);
  }
  function againstSphere(center,drift,radius){
    // A sphere can touch the middle of a broad palm triangle even when
    // all three corners are clear. Include the closest point of each face.
    const target=new THREE.Vector3(drift,0,center);
    const hit=new THREE.Vector3(),tri=new THREE.Triangle();
    const side=hand.side;
    let dx=-.25;
    function bound(x,y,z){
      const r2=radius*radius-y*y-(z-center)**2;
      if(r2>0)dx=max(dx,sqrt(r2)-side*(x-drift));
    }
    for(let n=0;n<xyz.length;n++){
      const a=xyz[n];
      for(let k=0;k<a.length;k+=3)bound(a[k],a[k+1],a[k+2]);
      if(n!==0)continue;
      const ix=samples[n].geometry.index.array;
      for(let k=0;k<ix.length;k+=3){
        tri.a.fromArray(a,3*ix[k]);
        tri.b.fromArray(a,3*ix[k+1]);
        tri.c.fromArray(a,3*ix[k+2]);
        tri.closestPointToPoint(target,hit);
        bound(hit.x,hit.y,hit.z);
      }
    }
    return max(-.076,dx);
  }
  function braceletStop(){
    let z=-5;
    for(const band of bands){
      band.updateMatrix();
      bandMatrix.multiplyMatrices(hand.arm.matrix,band.matrix);
      const m=bandMatrix.elements,a=band.geometry.attributes.position.array;
      for(let k=0;k<a.length;k+=3){
        const x=m[0]*a[k]+m[4]*a[k+1]+m[8]*a[k+2]+m[12];
        const y=m[1]*a[k]+m[5]*a[k+1]+m[9]*a[k+2]+m[13];
        const h=m[2]*a[k]+m[6]*a[k+1]+m[10]*a[k+2]+m[14];
        z=max(z,floorAt(sqrt(x*x+y*y))-h);
      }
    }
    return z;
  }
  return {sample,stamp,height,againstSphere,braceletStop,xyz,hand};
}

export function contactSolver(palms,batch,flour){
  const pads=palms.map(lowerSkin);
  const sheet=batch[0];
  function separate(p){
    const a=support(palms[0]),b=support(palms[1]);
    // A common separating plane can follow the active hand across the
    // centre. Preserve the grip on the cup while the other hand stirs.
    const overlap=.068-a-b;
    if(overlap>0){
      const share=.5*s(p,10.8,15);
      palms[0].arm.position.x-=share*overlap;
      palms[1].arm.position.x+=(1-share)*overlap;
    }
  }
  return function solve(p,forces,lift,track){
    separate(p);
    const cupped=s(p,44.7,47.36)-s(p,65.5,66.1);
    const work=p<50.5||p>86;
    const table=basin;
    const center=basin*(1-track)+.508*lift+.234;
    const drift=.019*Math.sin((p-48)*1.7)*(s(p,48,51)-s(p,57,61));
    for(let i=0;i<pads.length;i++){
      const pad=pads[i],{arm,side}=pad.hand;
      pad.sample();
      if(cupped){
        // Solve the palm separation against the rounded portion in the
        // plane perpendicular to its rolling axis. Use the moving centre.
        const radius=.237+.023*(1-s(p,47,59));
        arm.position.x+=side*cupped*pad.againstSphere(center,drift,radius);
      }
    }
    // Grip constraints can change X. Finalise both lateral poses before
    // looking up the floor and food under either hand.
    if(cupped)separate(p);
    for(let i=0;i<pads.length;i++){
      const pad=pads[i],{arm,side}=pad.hand;
      if(cupped)pad.sample();
      let stop=p<56?pad.braceletStop():-5;
      for(const a of pad.xyz)for(let k=0;k<a.length;k+=3){
        const x=a[k],y=a[k+1],z=a[k+2],r=sqrt(x*x+y*y);
        const rim=lerp(floorAt(r),-.222,s(p,56,58));
        const board=lerp(-.222,.005,s(p,60,63)*(1-s(r,1.035,1.123)));
        stop=max(stop,max(rim,board)-z);
        if(p>=45.7&&p<53){
          // Clearance for the two neighbouring portions as the pinkies
          // move between them to take the selected piece.
          const q=1-((x-side*.801)/.247)**2-((y+.333-side*.016)/.27)**2;
          if(q>-.6)stop=max(stop,.137+.258*(q>.16?sqrt(q):.2+1.25*q)-z);
        }
      }
      if(!work){
        arm.position.z+=max(0,stop);
        continue;
      }
      pad.stamp(s(p,44.5,46)-s(p,51,52));
      let peak=-4,resting=-4;
      for(const surface of batch){
        if(!surface.visible || (p>86&&surface!==sheet))continue;
        const a=surface.geometry.attributes.position.array;
        let high=-4;
        for(let k=0;k<a.length;k+=3){
          high=max(high,a[k+2]-pad.height(a[k],a[k+1]));
        }
        peak=max(peak,high);
        if(surface!==sheet)resting=max(resting,high);
      }
      if(p<22){
        const a=flour.geometry.attributes.position.array;
        for(let k=0;k<a.length;k+=6)peak=max(peak,a[k+2]-pad.height(a[k],a[k+1]));
      }
      const touch=(i===0?s(p,13,16.5):s(p,.3,3.8))*(1-s(p,43.8,47.45))+
        (s(p,86.6,87.25)-s(p,96.9,97.85));
      const pressure=lerp(.012+.043*forces[i],-.009,s(p,43,45));
      const adjust=max(stop,lerp(max(0,peak+.006),clamp(peak-pressure,-.22,.21),touch));
      const free=p>86?0:s(p,45.65,47.38);
      pad.offset=p>86 ? max(peak+.004,adjust) :
        max(lerp(adjust,max(0,stop),free),lerp(-1,resting+.012,s(p,44,45)));
      arm.position.z+=pad.offset;
    }
    if(!work||p>=45)return;
    // Move only the material beneath the pads. Leave the bottom seated,
    // tapering the displacement into the surrounding uncompressed dough.
    const contact=(x,y)=>min(pads[0].height(x,y)+pads[0].offset,pads[1].height(x,y)+pads[1].offset);
    for(const obj of p<24?[...batch,flour]:batch){
      if(!obj.visible)continue;
      const pos=obj.geometry.attributes.position,a=pos.array;
      for(let k=0;k<a.length;k+=3){
        const z=a[k+2],limit=contact(a[k],a[k+1])-.011;
        const d=z-limit;
        if(d>-.035)a[k+2]=max(table+.0005,z-max(0,d)-max(0,.035-abs(d))**2/.14);
      }
      pos.needsUpdate=true;
      obj.geometry.computeVertexNormals();
    }
  };
}

