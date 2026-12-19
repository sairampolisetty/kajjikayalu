import * as THREE from 'three';
import {mesh,contact} from './utensils.js';
import {basin} from './batch.js';

const {PI,cos,sin,abs,sqrt,max,min,exp,floor}=Math;
const {smoothstep:s,lerp}=THREE.MathUtils;
const R=.234, finalRadius=.87;
const thin=4*R**3/(3*finalRadius**2);
const gaps=[2*R,.19,.103,.059,.036,.026,thin];
const ends=[.47,-.5,.62,-.73,.86,-.96,1.01];

// Integrate each strip left under the barrel, keeping the same volume as
// the ball. A reduced gap drives material out toward the free circumference.
function passes(p){
  const time=Math.max(0,Math.min(6,(p-68)/2.8));
  const k=min(5,floor(time)),u=s(time-k,0,1),dir=k%2?1:-1;
  const y=lerp(ends[k],ends[k+1],u);
  const last=gaps[k],gap=gaps[k+1];
  let radius=sqrt(thin/last)*finalRadius;
  // A soft rim survives the first passes. Each strip has a rounded
  // section whose upper and lower faces meet at the free edge.
  const round=[1,.91,.64,.41,.3,.24,.16];
  const cross=(index,dome)=>index===0 ? 2*R*dome :
    gaps[index]*sqrt(1-Math.max(0,1-dome/round[index])**2);
  const pressure=v=>s(dir*(y-v*radius),-.108,.032);
  const profile=(v,dome)=>lerp(cross(k,dome),cross(k+1,dome),pressure(v));
  // Numerical quadrature over concentric rings. This also handles the
  // round starting mass on the first stroke, before two flat faces form.
  for(let j=0;j<5;j++){
    let total=0;
    for(let i=0;i<12;i++){
      const r=sqrt((i+.5)/12),dome=sqrt(1-r*r);
      for(let n=0;n<24;n++)total+=profile(r*cos(PI*n/12),dome);
    }
    radius=finalRadius*sqrt(thin*288/total);
  }
  const edge=v=>k===0?lerp(R,gap*.5,pressure(v)):lerp(last,gap,pressure(v))*.5;
  const descent=s(time-k,0,k===0?.31:.155);
  return {y,profile,edge,radius,angle:(y-ends[0])/.129,gap:lerp(last,gap,descent)};
}

function portion(parent,material,side,surfaces){
  // Sweep circular sections along X. Keep an entire ring of vertices
  // at both ends so adjacent pieces can share a boundary before pinching.
  const geometry=new THREE.PlaneGeometry(1,1,72,96);
  const skin=mesh(parent,geometry,material);
  surfaces.push(skin);
  skin.frustumCulled=false;
  const position=geometry.attributes.position,uv=geometry.attributes.uv;
  const nodes=Array.from({length:position.count},(_,i)=>{
    const phi=PI*(uv.getX(i)-.5),a=2*PI*uv.getY(i)+PI/2;
    const x=sin(phi),span=cos(phi),ny=cos(a),nz=-sin(a);
    const y=ny*span,z=nz*span;
    const noise=.067*sin(11*x+9*z)*cos(8*y-4*z)+.045*cos(18*y+3*x)*sin(15*z)+.019*cos(34*z-16*y+9*x);
    uv.setXY(i,.5+.56*x*finalRadius,.5+.56*y*finalRadius);
    return {x,y,z,ny,nz,span,noise};
  });
  const shadow=contact(parent);
  return (p,press,fold,lift,roll,carry,turn,drive)=>{
    const pinch=s(p,37.4,44),part=s(p,42.8,45.7);
    const gather=s(p,7,23),smooth=s(p,15,38);
    const round=s(p,47,59);
    const work=1-s(p,36,39);
    const finish=s(p,32.7,37)-s(p,37.7,43);
    const width=.191+.019*press;
    const end=.65-.063*(1-pinch)-.144*finish;
    const kneadY=work*(.064*fold-.135*press);
    const height=.49-.155*press+.046*fold+.087*finish;
    const yaw=turn*work;
    const c=cos(yaw),sn=sin(yaw);
    const surface=basin*(1-s(p,57,63));
    const base=surface+.508*lift;
    const spin=(sin((p-49)*1.59)*1.21+.17*(p-49))*(s(p,48,51)-s(p,57,61));
    const wobble=.019*sin((p-48)*1.7)*(s(p,48,51)-s(p,57,61));
    const rolling=p>=68;
    const peel=s(p,87,90.5),place=s(p,94,97);
    const reach=peel-place;
    const tip=carry*(.022-thin);
    const arc=roll.radius;
    const tilt=-.129*carry;
    const sheet=s(p,68,70.8);
    skin.visible=p>7;
    if(!skin.visible){shadow(0,0,basin,0,0,0);return;}
    nodes.forEach(({x,y,z,ny,nz,span,noise},i)=>{
      let X,Y,Z;
      if(rolling){
        const dx=x*arc,dy=y*arc;
        const relief=.0012*sin(39*dx+17*dy)*cos(24*dy)+.0007*cos(50*dx-6*dy);
        const thickness=roll.profile(y,abs(z));
        // Lift the two edges first. The middle peels off the board last
        // and touches the die first as the hands lower the dough.
        const support=s(abs(x),.04,.98);
        const drape=.237*(1-support)+.075*y*y;
        const air=max(0,.466*reach-drape*min(1,reach*2.7));
        X=dx*(1-.059*reach);
        Y=dy*(1-.026*reach)+reach*.037*cos(x*5);
        Z=air+roll.edge(y)+.5*Math.sign(z)*thickness+sheet*relief+tip;
        X+=.003*reach*sin(9*y);
        position.setXYZ(i,X*cos(tilt)-Y*sin(tilt),X*sin(tilt)+Y*cos(tilt),Z);
        return;
      }
      // The three pieces share their boundary rings up to the pinch.
      // Draw the necks thin before separating the portions.
      const rawX=side?side*width+(x+side)*(end-width)*.5:x*width;
      const taper=sqrt(max(0,1-(rawX/end)**2));
      const joined=lerp(taper,span,pinch);
      const section=lerp(joined,span,part);
      const v=ny*section,w=nz*section;
      const creases=.052*sin(29*rawX+8*w)*cos(9*v)+.029*cos(47*rawX-14*v)+.014*cos(37*w+39*v+23*rawX);
      const rough=1+lerp(creases,noise,part)*(1.58-1.43*smooth);
      X=lerp(rawX,side*.801+x*.235,part);
      const lean=drive*rawX/.6;
      const stretch=1+.135*lean*press;
      Y=v*(.288+.126*press-.036*part+.122*finish)*rough*stretch+kneadY;
      Z=.5*height*(1+w*rough);
      // The forward lip catches on the bent fingers. Roll it up and
      // back over the centre before the other palm takes the load.
      const hook=fold*s(-v,.16,.998)*(.94-.18*lean);
      Y+=hook*.208;
      Z+=hook*(.132+.024*sin(rawX*8));
      const pressure=press*exp(-(((rawX-drive*.21)/.291)**2)-((v-.12)**2)*1.9);
      Z-=.061*pressure*max(0,w);
      X+=.037*drive*press*w*w;
      const px=X*c-Y*sn;
      Y=Y*c+X*sn;
      X=px;
      const start=basin-.136*(1-gather);
      const h=max(.001,Z*gather**1.12);
      if(side){
        position.setXYZ(i,X,Y+part*(-.333+.016*side),start+h);return;
      }
      const ball=R*(1+noise*.16*(1-round));
      const bx=ball*x,by=ball*y,bz=ball*z;
      // Round in material space, then apply rigid rolling. Interpolating
      // already rotated coordinates would squash the piece mid-turn.
      X=lerp(X,bx,round);
      Y=lerp(Y,by,round);
      Z=lerp(h,R+bz,round);
      position.setXYZ(i,X*cos(spin)-Y*sin(spin)+wobble,Y*cos(spin)+X*sin(spin),base+start-basin+Z);
    });
    position.needsUpdate=true;
    // The contact pass computes normals after applying pressure.
    if(p>=45)geometry.computeVertexNormals();
    const rx=rolling?arc:.265,ry=rolling?arc:.366+.16*press;
    shadow(side*.801,kneadY+(side?part*(-.333+.016*side):0),(side?basin:surface)+.005,rx*1.27,ry*1.24,
      .52*gather*(side?1:(1-lift)*(1-reach)*(1-place)));
  };
}

export function doughBatch(root,tray,flour){
  const mat=new THREE.MeshStandardMaterial({map:flour,roughness:.93,bumpMap:flour,bumpScale:.002,
    color:new THREE.Color(1.09,1.12,1.17),side:THREE.DoubleSide});
  const surfaces=[];
  const middle=portion(root,mat,0,surfaces);
  const sides=[-1,1].map(side=>portion(tray,mat,side,surfaces));
  const update=(p,press,fold,lift,carry,turn,drive)=>{
    const roll=passes(p);
    if(tray.visible)for(const update of sides)update(p,press,fold,0,roll,0,turn,drive);
    middle(p,press,fold,lift,roll,carry,turn,drive);
    return roll;
  };
  return Object.assign(update,{surfaces});
}
