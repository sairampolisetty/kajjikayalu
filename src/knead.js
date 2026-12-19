import * as THREE from 'three';
import { contactSolver } from './contact.js';
import { hands } from './hands.js';
import { chakla } from './utensils.js';
import { flourWell } from './batch.js';
import { doughBatch } from './rolling.js';

const {sin,cos,PI}=Math;
const {smoothstep:s,lerp}=THREE.MathUtils;

// Pose channels: palm centre, wrist yaw and roll, finger flexion,
// knuckle angle, thumb opposition, and finger spread.
const blend=(a,b,t)=>a.map((v,i)=>lerp(v,b[i],t));
export function preparation(root,atlas,wood,flour,room){
  const tray=new THREE.Group(),board=new THREE.Group();
  root.add(tray,board);
  const powder=new THREE.MeshStandardMaterial({map:flour,roughness:1,bumpMap:flour,bumpScale:.009,
    side:THREE.DoubleSide,color:new THREE.Color(1.4,1.49,1.63)});
  const mix=flourWell(tray,root,powder,room);
  const pin=chakla(board,wood,powder);
  const dough=doughBatch(root,tray,flour);
  const palms=hands(root,atlas);
  const solve=contactSolver(palms,dough.surfaces,mix.flour);
  return (p,portrait)=>{
    // All positions are evaluated from absolute progress, even on a seek
    // straight from the hot oil back to the first spoonful of water.
    const track=s(p,57,63),carry=s(p,90,94.4);
    const distance=portrait?4.76:3.63;
    tray.position.y=distance*track;
    board.position.y=distance*(track-1-carry);
    tray.visible=p<64;
    board.visible=p>56&&p<95;
    const cup=tray.visible?mix(p):null;
    // Four strokes of different lengths. Drive and rotation transfer to
    // the other hand only as pressure comes off the heel of the palm.
    const times=[19.1,22.95,27.08,30.52,34.52];
    let press=0,fold=0,turn=-.065,drive=-1;
    for(let j=0;j<times.length-1;j++){
      const u=(p-times[j])/(times[j+1]-times[j]);
      const side=j%2?1:-1;
      const load=s(u,.022,.33)-s(u,.37,.63);
      const pull=s(u,.44,.724)-s(u,.735,.988);
      press+=load*(j===0?.79:1);
      fold+=pull;
      drive-=side*2*s(u,.767,1.049);
      turn+=side*(j===1?.331:.251)*s(u,.66,1);
    }
    const finish=s(p,33.3,36)-s(p,37.7,40);
    const forces=[];
    const lift=s(p,47,51)-s(p,62,65.6);
    const roll=dough(p,press,fold,lift,carry,turn,drive);
    pin.visible=p>=65.6&&p<87.5;
    const away=1-s(p,66.6,68)+s(p,84.8,86.14);
    const pinY=roll.y+away*2.69;
    const pinZ=.129+roll.gap+.487*away;
    pin.position.set(0,pinY,pinZ);
    pin.rotation.set(roll.angle,.063*away,-.24*away,'ZYX');
    palms.forEach(({move,arm},i)=>{
      const side=i?1:-1;
      const angle=p*(i?1.19:1.06)+(i?.6:2.23);
      const rake=.5+.5*cos(angle);
      const approach=s(p,0,4.5);
      const collect=s(p,8,16);
      const draw=(.26+.093*collect)*rake*approach;
      let pose=[
        side*(.965-draw),.62+.219*sin(angle)*approach+.174*(1-approach),
        .523-.086*approach+.034*sin(angle-.96),
        .37+.234*rake+.051*sin(angle-.5),.188+.113*sin(angle),
        .325+.233*rake,.111+.16*rake,.329+.125*rake,.081
      ];
      if(!i&&p<16){
        // Keep the cup in the left palm until it clears the parat.
        const grasp=[cup.x-.337,cup.y+.127,cup.z-.029,.24,1.31,.836,.212,.646,.026];
        pose=blend(grasp,pose,s(p,12.25,16));
      }
      const active=(1+side*drive)*.5;
      const pressure=active*press;
      const pull=active*fold;
      const brace=[side*(.952+.036*press),.422+.077*side+.083*fold,
        .46,.393+.088*fold,.65,.374+.102*press,.126,.36,.057];
      const heel=[side*(.422-.135*press+.013*side),.372-.399*press+.052*fold+.041*side,
        .417-.131*press+.049*fold,.118-.12*press+.082*fold,
        .186-.126*press+.127*fold,.216-.136*press+.378*fold,
        .078-.168*press+.158*fold,.285+.142*fold,.055+.012*side];
      pose=blend(pose,blend(brace,heel,active),s(p,16.5,19.3));
      const polish=.5+.5*sin((p-34)*2.06+side*.97);
      const smooth=[side*(.703-.119*polish),.36+.206*sin(p*1.93+side),.476,
        .189+.092*polish,.594-.16*polish,.322+.126*polish,.084,.338,.036];
      pose=blend(pose,smooth,finish);
      forces[i]=.12+.84*pressure+.38*pull+.154*finish*polish;
      const pinch=s(p,38,42)-s(p,44,47.6);
      const split=[side*(.69+.057*s(p,42,45)),.517-.144*pinch,
        .59-.078*pinch,.168,.265+.27*pinch,.485+.26*pinch,.146,.423+.155*pinch,.046];
      pose=blend(pose,split,s(p,37.25,39.88));
      const rub=s(p,48,51)-s(p,57,60);
      const release=s(p,65.5,67.5);
      const ball=[side*(.361+.628*release)+.019*rub*sin((p-48)*1.7),
        .149+.086*side*sin((p-49)*1.59)*rub+.09*release,
        .219+.505*lift+.108*track+.303*release,.008+.31*release,
        1.366-.042*rub-.61*release,.311-.134*rub-.051*release,.018,.117,.046];
      pose=blend(pose,ball,s(p,44.6,47.5));
      pose[0]+=side*.05*(s(p,44,45.7)-s(p,46,47.6));
      pose[1]+=.04*(s(p,44.5,46)-s(p,47.3,50.8));
      const hold=[side*1.136,pinY+.25-side*.258*away,pinZ+.21-side*.068*away,
        .012,.018,1.13,.252,.215,.01];
      pose[0]+=side*.225*s(p,65.36,65.85);
      pose=blend(pose,hold,s(p,65.85,66.65));
      const reach=s(p,87,90.5)-s(p,94,97);
      const leave=s(p,97,100);
      const grip=[side*(1.271-.09*reach+.57*leave),.553-.09*side*carry+2.65*leave,
        .399+.302*reach+.42*leave,.184,.501+.267*reach-.33*leave,.425+.107*reach-.28*leave,.111,.328,.013];
      pose=blend(pose,grip,s(p,86,87.2));
      move(...pose,forces[i],angle*.64+side*.4);
      arm.visible=p<100;
    });
    solve(p,forces,lift,track);
    return distance*(1-carry);
  };
}
