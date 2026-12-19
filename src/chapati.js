import * as THREE from 'three';

const {PI,cos,sin,abs,min,exp}=Math;
const {smoothstep:ease,clamp}=THREE.MathUtils;
const radius=.87;
const X=216,Y=96;
// Shared die dimensions in board radii. Each ridge on the tool leaves
// a matching depression at the same angle in the pastry.
export const pinHeight=.026, well=.76;
export const tooth=angle=>.5+.5*cos(72*angle);

// Material coordinates never change. Each strip can curl at a different
// rate. Its bend radius depends on the amount of filling beneath the strip.
export function chapati(root,flour){
  const geo=new THREE.BufferGeometry();
  const indices=[],uv=[],samples=[];
  for(let i=0;i<=X;i++){
    const angle=(i/X-.5)*PI;
    const x=radius*sin(angle),span=radius*cos(angle);
    const cushion=exp(-((x/.41)**2)*1.19);
    for(let j=0;j<=Y;j++){
      const u=2*j/Y-1,y=span*u;
      const r=Math.hypot(x,y)/radius;
      const k=samples.length;
      samples.push({x,y,span,u,r,cushion,
        roll:.0012*sin(39*x+17*y)*cos(24*y)+.0007*cos(50*x-6*y),
        ridge:tooth(Math.atan2(y,x))*ease(r,.862,.91)});
      uv.push(.5+.56*x,.5+.56*y);
      if(i && j)indices.push(k-Y-2,k-1,k,k-Y-2,k,k-Y-1);
    }
  }
  const positions=new THREE.BufferAttribute(new Float32Array(samples.length*3),3);
  const colors=new THREE.BufferAttribute(new Float32Array(samples.length*3),3);
  geo.setAttribute('position',positions);
  geo.setAttribute('uv',new THREE.Float32BufferAttribute(uv,2));
  geo.setAttribute('color',colors);
  geo.setIndex(indices);
  const skin=new THREE.MeshStandardMaterial({map:flour,bumpMap:flour,bumpScale:.0019,
    side:THREE.DoubleSide,shadowSide:THREE.DoubleSide,roughness:.93,vertexColors:true});
  const sheet=new THREE.Mesh(geo,skin);
  sheet.castShadow=sheet.receiveShadow=true;
  sheet.frustumCulled=false;
  root.add(sheet);

  // A rounded cut edge gives the thin floury sheet thickness even edge-on.
  const edge=new THREE.BufferGeometry();
  const side=[],tris=[],round=8;
  for(let i=0;i<X;i++)side.push(i*(Y+1));
  for(let i=X;i>0;i--)side.push(i*(Y+1)+Y);
  for(let i=0;i<side.length;i++)for(let j=0;j<round;j++){
    const a=i*round+j,b=i*round+(j+1)%round;
    const c=(a+round)%(round*side.length),d=(b+round)%(round*side.length);
    tris.push(a,b,c,b,d,c);
  }
  const rim=new THREE.BufferAttribute(new Float32Array(side.length*round*3),3);
  edge.userData.perimeter=side;
  edge.setIndex(tris);
  edge.setAttribute('position',rim);
  const border=new THREE.Mesh(edge,new THREE.MeshStandardMaterial({color:0xe3c398,side:THREE.DoubleSide,roughness:.9}));
  border.receiveShadow=border.castShadow=true;
  border.frustumCulled=false;
  root.add(border);
  const tangent=new THREE.Vector3(),p=new THREE.Vector3(),q=p.clone(),normal=p.clone(),across=p.clone();
  let previous;
  return function bend(fold,weight,imprint){
    const key=fold+2*weight+4*imprint;
    if(key===previous)return;
    previous=key;
    const angle=PI*fold, sweep=sin(angle), flat=cos(angle);
    const load=ease(fold,.04,.57);
    const pressure=imprint*ease(fold,.94,1);
    let a,theta,c,s,stretch;
    samples.forEach(({x,y,u,span,r,cushion,roll,ridge},k)=>{
      if(k%(Y+1)===0){
        // The far corners lag behind the raised middle; ease the last
        // centimetre down so the two rims meet at the same radius.
        theta=PI*clamp(fold+sweep*(.049-.077*(x/radius)**2+.022*sin(6*x)),0,1);
        a=min(span*.19,.012+.076*cushion);
        c=cos(theta);s=sin(theta);
        stretch=ease(theta,1.55,PI);
      }
      let py=y,z=.022+roll;
      if(y>0){
        const arc=a*theta;
        const distance=y+arc*stretch*ease(u,0,1);
        if(distance<arc){
          py=a*sin(distance/a);
          z+=a*(1-cos(distance/a));
        }else{
          const free=distance-arc;
          const curl=sweep*span*u*u*(.217+.035*sin(7*x));
          py=a*s+free*c-curl*s;
          z+=a*(1-c)+free*s+curl*c;
          const drape=ease(-py,.01,.67);
          z-=stretch*(2*a-.023)*drape;
          z+=stretch*cushion*.048*sin(PI*ease(-py,0,.65));
          z+=.013*sin(PI*abs(u))*stretch*ease(fold,.61,.98);
          z+=.009*sweep*sin(x*19+u*5)*u;
        }
      }
      // Keep the rim seated on the die. Only the soft centre stretches
      // around the filling. The top and bottom surfaces meet under load.
      const seat=ease(r,.58,.86);
      const height=.022+roll*(1-pressure)-.006*imprint*ridge-.004*pressure;
      if(y>0){
        const offset=height-pinHeight;
        const rimY=y*flat-offset*sweep;
        const rimZ=pinHeight+y*sweep+offset*flat;
        py+=seat*(rimY-py);
        z+=seat*(rimZ-z);
      }else{
        z+=seat*(height-z);
      }
      const mound=(x/.4)**2+((y+.19*load)/.265)**2;
      if(y<=0||!fold)z-=.009*weight*exp(-mound*1.6);
      positions.setXYZ(k,x,py,z);
      const shadow=weight*(1-ease(fold,.04,.4))*.69*exp(-mound*1.72);
      const tint=1.09-shadow-.12*ease(r,.953,1)-.39*imprint*ridge;
      colors.setXYZ(k,tint,tint*1.03,tint*1.075);
    });
    positions.needsUpdate=colors.needsUpdate=true;
    geo.computeVertexNormals();
    for(let i=0;i<side.length;i++){
      p.fromBufferAttribute(positions,side[i]);
      normal.fromBufferAttribute(geo.attributes.normal,side[i]).normalize();
      tangent.fromBufferAttribute(positions,side[(i+1)%side.length])
        .sub(q.fromBufferAttribute(positions,side[(i+side.length-1)%side.length])).normalize();
      across.crossVectors(tangent,normal).normalize();
      for(let j=0;j<round;j++){
        const angle=2*PI*j/round;
        q.copy(p).addScaledVector(normal,.0105*cos(angle)).addScaledVector(across,.01*sin(angle));
        rim.setXYZ(i*round+j,q.x,q.y,q.z);
      }
    }
    rim.needsUpdate=true;
    edge.computeVertexNormals();
  };
}
