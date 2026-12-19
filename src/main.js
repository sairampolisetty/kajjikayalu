import { gsap } from 'gsap';
import { ScrollTrigger } from 'gsap/ScrollTrigger';
import { soundtrack } from './sound.js';

gsap.registerPlugin(ScrollTrigger);
ScrollTrigger.config({ignoreMobileResize:true});
const get = selector => document.querySelector(selector);
const list = selector => Array.from(document.querySelectorAll(selector));
const screen = get('.screen');
const motion = matchMedia('(prefers-reduced-motion: reduce)');
const links = list('dialog a');
const chapters = list('.narrative section');
const photos = list('[data-frame]');
const halves = list('.halves img');
const source = get('.standin');
const canvas = get('#world');
const mix = soundtrack(get('.sound'));
const dialog = get('dialog');
const stops = [0,1,4.07,5,6,8];
const viewer=get('.viewer');
const worktop = get('#worktop');
// Allow extra travel for the lift, fall and first splash. Interpolate the
// same landmarks in both directions so chapter links land on the right pose.
const beats=motion.matches?[0,1.5,3.18,4.2,5.03,6.25,8]:[0,.64,1.92,3.18,4.2,5.03,6.25,8];
const travel=motion.matches?[0,1.5,4.3,6.77,9.66,12.25,14]:[0,.64,10.2,12.3,14.77,17.66,20.25,22];
const storyLength=travel.at(-1);
if(storyLength>14)get('#story').classList.add('with-preparation');
const toScroll=t=>mapClock(t,beats,travel);
function mapClock(value,from,to) {
  const i=from.findIndex(stop=>stop>=value);
  if(i<0)return to.at(-1);
  return i===0 ? to[0] : gsap.utils.mapRange(from[i-1],from[i],to[i-1],to[i],value);
}
const toStory=s=>mapClock(s,travel,beats);
const pointer = {yaw:0,tilt:0};
let stage, width, height, mobile, active;
const story = {time:0};
const clamp = gsap.utils.clamp(0,1);
function ease(t,start,end) {
  const x = clamp((t-start)/(end-start));
  return x*x*(3-2*x);
}
function show(node,opacity) {
  node.style.opacity = opacity;
  node.style.visibility = opacity < 0.002 ? 'hidden' : 'visible';
}

function size() {
  width = screen.clientWidth;
  height = screen.clientHeight;
  mobile = width <= height;
  stage?.resize();
  draw();
}

const preparationSteps=[
  [.48,'Start','soft.','A little water in a well of flour. Fingertips sweep the flour in, a handful at a time.'],
  [.91,'Press','& fold.','Push with the heel of the hand, fold the dough back and press again. Soon the last dry flecks are gone.'],
  [1.145,'Palm','to palm.','Pinch off a small piece. Roll it between floured palms until the seams disappear.'],
  [1.438,'Roll','it thin.','Set the ball on the wooden board. With each pass of the belan, the circle grows a little wider.'],
  [1.734,'Lift','gently.','Ease the thin round off the board by its edges and lay it across the open mould.']
];
const heading=chapters[0].querySelector('h2'),copy=chapters[0].querySelector('p:last-child');
const still=[0,'Start','soft.',copy.textContent];
let lastStep;
function preparationCopy(t,live){
  const index=live?Math.max(0,preparationSteps.findLastIndex(step=>t>=step[0])):-1;
  const [start,first,second,body]=preparationSteps[index]||still;
  if(index!==lastStep){
    heading.innerHTML=first+'<br><em>'+second+'</em>';
    copy.textContent=body;
    lastStep=index;
  }
  const end=preparationSteps[index+1]?.[0]??1.88;
  return ease(t,start,start+(index===0?.17:.028))-ease(t,end-.03,end);
}

function draw() {
  const time = toStory(story.time);
  const livePrep=stage?.knead.ready && !motion.matches;
  const chapter = [0.5,livePrep?1.88:1.59,4.5,5.55,6.74].filter(stop=>time>=stop).length;
  const t = motion.matches ? stops[chapter] : time;
  const working = livePrep && t>=.60 && t<1.92;
  canvas.classList.toggle('preparing',working);
  viewer.hidden=!stage || t>.18;
  if (t>.74 && (pointer.yaw || pointer.tilt)) {
    gsap.killTweensOf(pointer);
    pointer.yaw=pointer.tilt=0;
  }
  const boardReady = !!stage?.mould.ready;
  const animated = boardReady && !motion.matches;
  const liveOil = animated && stage.fryer.ready;
  const cooking = liveOil && t>=4.245 && t<6.84;
  const pressing = boardReady && t>=(livePrep?1.92:1.78) && t<4.87 && !cooking;
  const toKitchen = ease(t,0.27,0.88);
  const toTable = ease(t,6.18,6.47);
  const dark = toKitchen-toTable;
  const breakOpen = ease(t,6.84,7.09);
  const flight = ease(t,6.92,7.94);
  const onCover = 1-ease(t,0.04,0.55);
  const fresh = ease(t,6.41,6.79);
  const sceneSize = heroWidth();
  if (chapter !== active) {
    active = chapter;
    links.forEach((link,index) => {
      if (index === active) link.setAttribute('aria-current','location');
      else link.removeAttribute('aria-current');
    });
  }
  document.documentElement.classList.toggle('dark',dark > 0.49);
  get('.sun').style.opacity=mobile && stage?.knead.ready && !motion.matches ? 1-ease(t,.27,.64)+ease(t,5.97,6.18) : 1;
  show(get('.opening'),onCover);
  get('h1').style.transform = 'translate(-50%,'+(-50-t*110)+'%)';
  show(get('.begin'),1-ease(t,0,0.24));
  show(get('.shade'),dark);
  const pressFade = (livePrep?1:ease(t,1.78,1.95))*(1-ease(t,4.49,4.87));
  const tableFade = (livePrep?ease(t,.28,.64):ease(t,1.37,1.77))*(1-ease(t,4.87,4.97));
  show(worktop,boardReady ? tableFade : 0);
  if (boardReady && tableFade>0) {
    const track=liveOil ? ease(t,4.375,4.724) : 0;
    const pan=working?ease(t,1.3696,1.4464)-ease(t,1.792,1.84832):0;
    worktop.style.transform = 'translateY('+(track*13-pan*12)+'%) scale('+(1+.05*ease(t,1.8,4.4)+.23*track+.32*pan)+')';
    worktop.style.transformOrigin = mobile?'50% 33%':'67% 50%';
  }
  canvas.style.opacity = working ? ease(t,.60,.645) : pressing ? pressFade : 1;
  let detail;
  for (const photo of photos) {
    const n = Number(photo.dataset.frame);
    const incoming = n===1 ? toKitchen : n===4 ? ease(t,1.37,1.78) :
      n===5 && animated ? ease(t,4.49,4.87) : ease(t,n-0.6,n-0.13);
    const outgoing = n===1 ? (working ? ease(t,.88,1.1) : ease(t,1.56,1.8))
      : n===6 ? toTable : ease(t,n+0.86,n+1);
    const opacity = (n===1 && livePrep) || (boardReady && n===4) || (liveOil && n>=5) ? 0 : incoming*(1-outgoing);
    show(photo,opacity);
    if (opacity>0) {
      // Leave both end hinges in frame while approaching the wooden press.
      const zoom = 1.015+clamp(((t)-n+0.6)/1.6)*(n===4 ? 0.06 : 0.13);
      if(n!==4 && photo.naturalWidth && opacity>.05){
        const fade = n<6 ? 1-ease(t,n+.28,n+.78) : 1;
        if(fade>0) detail = {n,photo,zoom,opacity:opacity*fade,time:t};
      }
      photo.style.transform = 'scale('+zoom+')';
      photo.style.transformOrigin = (mobile?'61%':'69%')+' 49%';
    }
  }
  const prepAlpha=preparationCopy(t,livePrep);
  chapters.forEach((section,i) => {
    const delta = i===0&&livePrep?0:i===1 ? (t-3.1)*.19 : t-stops[i+1];
    const alpha = i===0 ? (livePrep?prepAlpha:ease(t,.46,.87)-ease(t,1.27,1.59))
      : i===1 ? (livePrep?ease(t,1.88,1.958):ease(t,1.59,1.89))-ease(t,4.34,4.5)
      : i===2 ? ease(t,4.59,4.76)-ease(t,5.45,5.575)
      : ease(t,5.55,5.685)-ease(t,6.1,6.35);
    show(section,alpha);
    section.style.translate = '0 '+(-delta*(mobile?54:105))+'px';
  });
  const turn = ease(t,0,0.85);
  // Match the skimmer photograph first. Pull back and turn only after the dissolve.
  const skimmer = photos[photos.length-1];
  const ratio = skimmer.naturalHeight ? skimmer.naturalWidth/skimmer.naturalHeight : 1.78;
  const launchWidth = Math.max(width,height*ratio);
  const launchX = mobile ? .66 - .04*launchWidth/width : .62;
  const lift = ease(t,6.4,6.86);
  const arc = Math.sin(Math.PI*lift);
  const pose = {
    x: 0.5 + (t<1 ? Math.sin(turn*Math.PI)*0.105 : (launchX-.5)*(1-lift)),
    y: t<1 ? (mobile ? 0.48 : 0.54) - turn*0.83 : 0.444 + (mobile ? 0.046 : 0.076)*lift - arc*0.065,
    roll: t<1 ? 0.25 + turn*0.95 : 0.025 + lift*0.095 + arc*0.14 - flight*0.12,
    turn: t<1 ? -0.12+turn*2.3 : arc*0.52,
    size: sceneSize,
    scale: t<1 ? 1+0.46*turn : 1.14*lift + (1-lift)*Math.min(launchWidth*0.78,height*1.63)/sceneSize,
    opacity: 1-toKitchen + ease(t,6.18,6.44)-breakOpen,
  };
  pose.opacity = clamp(pose.opacity);
  if (pose.opacity===0) pose.scale = 0;
  show(get('.shadow'),0.95*(1-turn+fresh)*(1-breakOpen));
  if (stage) {
    stage.render(t,pose,pointer,detail,pressing,cooking,working);
  } else {
    source.style.left = pose.x*100+'%';
    source.style.top = pose.y*100+'%';
    source.style.transform = 'translate(-50%,-50%) rotate('+(-pose.roll)+'rad) scale('+pose.scale+')';
    show(source,pose.opacity);
  }
  show(get('.halves'),breakOpen);
  halves.forEach((piece,i) => {
    const sign = i===0 ? -1 : 1;
    const shift = sign*(flight*11-4);
    const rotation = sign*(flight*23-4);
    piece.style.transformOrigin = (i===0?'25%':'75%')+' 50%';
    piece.style.transform = 'translate('+(-50+shift)+'%,'+(-50+sign*flight*6)+'%) rotate('+rotation+'deg)';
  });
  show(get('.finale'),ease(t,7.15,7.7));
  show(get('.progress'),ease(t,0.46,0.81)-ease(t,7.15,7.65));
  get('.rail span').style.transform = 'scaleX('+story.time/storyLength+')';
  mix(time,animated,liveOil);
}

size();
const scroll = gsap.to(story,{
  time:storyLength, ease:'none',onUpdate:draw,
  scrollTrigger:{trigger:'#story',start:'top top',end:'bottom bottom',scrub:motion.matches ? true : 0.38,
    onRefresh:size,invalidateOnRefresh:false},
}).scrollTrigger;
function go(index,instant=false) {
  const n = Math.max(0,Math.min(stops.length-1,index));
  const enter = motion.matches ? stops[n] : ({1:stage&&!stage.knead.ready?1:.677,2:1.96,3:4.732,4:5.69})[n] ?? stops[n];
  window.scrollTo({top:scroll.end*toScroll(enter)/storyLength,behavior:motion.matches || instant?'instant':'smooth'});
}
function followHash() {
  if(location.hash==='#sealed'){
    window.scrollTo({top:scroll.end*toScroll(4.08)/storyLength,behavior:'instant'});
    return;
  }
  const index = links.findIndex(link=>link.hash===(["#fold","#filling"].includes(location.hash)?"#press":location.hash));
  if (index>=0) go(index,true);
}
get('.menu').onclick = () => dialog.showModal();
get('.close').onclick = () => dialog.close();
dialog.addEventListener('click',event=>{
  if (event.target===dialog && event.clientX<dialog.getBoundingClientRect().left) dialog.close();
});
list('a[href^="#"]').forEach(link=>link.addEventListener('click',event=>{
  if (event.metaKey || event.ctrlKey || event.shiftKey) return;
  event.preventDefault();
  dialog.close();
  const index = links.findIndex(item=>item.hash===link.hash);
  if (index>=0) history.replaceState(null,'',links[index].hash);
  go(index);
}));
get('.again').onclick = ()=>{history.replaceState(null,'',links[0].hash);go(0)};
get('.previous').onclick = ()=>go(active-1);
get('.next').onclick = ()=>go(active+1);
window.addEventListener('hashchange',followHash);
window.addEventListener('resize',size);
motion.addEventListener('change',draw);
// Hover makes one full revolution across the displayed pastry. Dragging
// uses relative travel so the same control works on touch and for extra turns.
let drag=null;
function spin(yaw,tilt) {
  gsap.killTweensOf(pointer);
  if(motion.matches){
    Object.assign(pointer,{yaw,tilt});
    draw();
  } else {
    gsap.to(pointer,{yaw,tilt,duration:drag ? .14 : .29,ease:'power2.out',onUpdate:draw});
  }
}
function heroWidth(){return mobile?Math.min(width*.84,height*.93):Math.min(width*.45,height*.82)}
viewer.addEventListener('pointerdown',e=>{
  if(!e.isPrimary || e.button!==0)return;
  viewer.setPointerCapture(e.pointerId);
  drag={id:e.pointerId,x:e.clientX,y:e.clientY,yaw:pointer.yaw,tilt:pointer.tilt};
  viewer.classList.add('turning');
});
viewer.addEventListener('lostpointercapture',()=>{
  drag=null;
  viewer.classList.remove('turning');
});
window.addEventListener('pointermove',e=>{
  if(!stage||dialog.open||story.time>.18||!e.isPrimary)return;
  const size=heroWidth();
  if(drag && drag.id===e.pointerId) {
    spin(drag.yaw+(e.clientX-drag.x)*Math.PI*2/(size*.82),
      gsap.utils.clamp(-.75,.75,drag.tilt+(e.clientY-drag.y)*1.6/size));
  } else if(!motion.matches && e.pointerType==='mouse' && e.buttons===0 && e.target===viewer) {
    const rel=gsap.utils.clamp(-.5,.5,(e.clientX-width/2)/(size*.89));
    const angle=rel*Math.PI*2;
    const nearest=angle+Math.round((pointer.yaw-angle)/(2*Math.PI))*2*Math.PI;
    spin(nearest,gsap.utils.clamp(-.45,.45,(e.clientY-height*(mobile ? .48 : .54))/size*1.4));
  }
});
viewer.addEventListener('keydown',e=>{
  if(!['ArrowRight','ArrowLeft','Home'].includes(e.key))return;
  e.preventDefault();
  spin(e.key==='Home'?0:pointer.yaw+(e.key==='ArrowLeft'?-1:1)*Math.PI/6,0);
});
viewer.addEventListener('dblclick',()=>spin(0,0));
function fallback() {
  stage?.stop();
  stage = null;
  canvas.hidden = true;
  source.hidden = false;
  screen.classList.add('static');
  draw();
}
canvas.addEventListener('webglcontextlost',fallback);
async function start() {
  try {
    const [{kitchen}] = await Promise.all([import('./pastry.js'),source.decode()]);
    stage = kitchen(canvas,source,draw);
    if (!stage) return fallback();
    source.hidden = true;
    draw();
  } catch(error) {
    console.warn('Using still photography',error);
    fallback();
  }
}
ScrollTrigger.refresh();
followHash();
start();
