import { gsap } from 'gsap';
import { ScrollTrigger } from 'gsap/ScrollTrigger';
import { initOrder } from './order.js';
import { soundtrack } from './sound.js';

gsap.registerPlugin(ScrollTrigger);
ScrollTrigger.config({ignoreMobileResize:true});
const get = selector => document.querySelector(selector);
const list = selector => Array.from(document.querySelectorAll(selector));
const screen = get('.screen');
initOrder();
// Let the browser draw and hit-test the cursor. Track button state only,
// including a release outside the window followed by re-entry.
if(navigator.maxTouchPoints===0){
  const root=document.documentElement;
  root.classList.add('mouse-cursor');
  const syncButtons=event=>root.classList.toggle('mouse-down',!!event.buttons);
  const release=()=>root.classList.remove('mouse-down');
  window.addEventListener('pointerdown',syncButtons,true);
  window.addEventListener('pointerup',release,true);
  window.addEventListener('pointercancel',release,true);
  window.addEventListener('blur',release);
  root.addEventListener('pointerenter',syncButtons);
}
const reduced = matchMedia('(prefers-reduced-motion: reduce)');
// Blocked storage (for example in an embedded preview) should not stop the story.
function setting(key,value){
  try{
    const storage=key==='kitchen-motion'?localStorage:sessionStorage;
    if(value)storage.setItem(key,value);
    return storage.getItem(key);
  }catch{return null}
}
const preference = new URLSearchParams(location.search).get('motion')||setting('kitchen-motion');
const links = list('#chapters nav a');
const chapters = list('.narrative section');
const photos = list('[data-frame]');
const halves = list('.halves img');
const source = get('.standin');
const canvas = get('#world');
const gpu = !setting('kitchen-context-lost') && canvas.getContext('webgl2',{alpha:true,antialias:true});
const compact = !gpu || (preference ? preference==='still' : reduced.matches);
const modeButton=get('.mode');
modeButton.hidden=!gpu;
modeButton.textContent=compact?'Play the animated story':'Read the story without motion';
modeButton.onclick=()=>{
  const choice=compact?'full':'still';
  const url=new URL(location.href);
  if(setting('kitchen-motion',choice))url.searchParams.delete('motion');
  else url.searchParams.set('motion',choice);
  if(url.href===location.href)location.reload();
  else location.replace(url);
};
document.documentElement.classList.toggle('compact',compact);
const mix = soundtrack(get('.sound'));
const dialog = get('dialog');
const stops = [0,1,4.07,5,6,8];
const viewer=get('.viewer');
const worktop = get('#worktop');
// Allow extra travel for the lift, fall and first splash. Interpolate the
// same landmarks in both directions so chapter links land on the right pose.
const beats=compact?stops:[0,.64,1.92,2.55,2.96,3.22,3.73,3.84,4.22,4.73,5.03,5.55,6.25,6.84,7.1,8];
// Keep the skimmer handoff fixed. The crack and separation each take
// 45% of their previous scroll distance, with the same animation curves.
const travel=compact?[0,1,2,3,4,5]:[0,.62,6.7,7.28,8.18,8.55,9.42,9.82,10.54,11.94,12.89,14.34,15.8,16.6,16.924,17.554];
const storyLength=travel.at(-1);
get('#story').style.height=(100+storyLength*(compact?100:120))+(CSS.supports('height','1svh')?'svh':'vh');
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
const entry = {turn:0};
let syncLocation=false, leafStarted=false, turned=false;
const originHash=location.hash;
const offer=get('#order');
const parcel=get('.parcel img');
const leaf=get('.leaf');
const pressCopy=chapters[1].querySelector('p:last-child');
const pressStill=pressCopy.textContent;
let caption;

function reveal(img){
  if(img.hasAttribute('src'))return;
  const source=img.parentNode.querySelector('source[data-srcset]');
  if(source)source.srcset=source.dataset.srcset;
  img.src=img.dataset.src;
}
function warm(t){
  if(t>.001){
    stage?.mould.warm();
    if(!compact&&t<6.85)reveal(worktop);
    if(t<1.9&&!stage?.knead.ready)reveal(photos[0]);
    if(t>1.28&&t<5&&!stage?.mould.ready)reveal(photos[1]);
    if(t>2.85)stage?.fryer.warm(mobile);
    if(t>4.32&&t<6.85&&!(stage?.mould.ready&&stage.fryer.ready)){
      reveal(photos[2]);
      reveal(photos[3]);
    }
  }
  if(t>5.1&&!leafStarted){
    leafStarted=true;
    if(compact)halves.forEach(reveal);
    leaf.style.setProperty('--leaf','url("/story/leaf.webp")');
  }
  if(t>6.3)reveal(parcel);
}
function updateLocation(){
  if(!syncLocation)return;
  const remaining=offer.getBoundingClientRect().top;
  const order=remaining<height*.55;
  if(remaining<=height+2){
    const enter=compact?1:ease(1-remaining/height,0,.95);
    parcel.style.transform='scale('+(1+.135*(1-enter))+')';
    offer.style.setProperty('--arrival',1-enter);
  }
  const hash=order?'#order':links[active]?.hash;
  if(hash&&hash!==location.hash&&(location.hash||active||order))history.replaceState(null,'',hash);
}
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
  const livePrep=stage?.knead.ready && !compact;
  const chapter = compact?Math.round(story.time):[0.5,livePrep?1.88:1.59,4.5,5.55,6.74].filter(stop=>time>=stop).length;
  const t = compact ? stops[chapter] : time;
  warm(t);
  const working = livePrep && t>=.60 && t<1.92;
  canvas.classList.toggle('preparing',working);
  viewer.hidden=!stage || t>.18;
  if (t>.74 && (pointer.yaw || pointer.tilt)) {
    gsap.killTweensOf(pointer);
    pointer.yaw=pointer.tilt=0;
  }
  const boardReady = !!stage?.mould.ready;
  const animated = boardReady && !compact;
  const liveOil = animated && stage.fryer.ready;
  const cooking = liveOil && t>=4.245;
  const pressing = boardReady && t>=(livePrep?1.92:1.78) && t<4.87 && !cooking;
  const toKitchen = ease(t,0.27,0.88);
  const toTable = ease(t,6.18,6.47);
  const dark = toKitchen;
  show(leaf,toTable);
  get('.sun').classList.toggle('paused',t>.8);
  const stillBreak = compact && t===8;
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
  if(t>7.1||get('#story').dataset.hash!==String(active)){
    get('#story').dataset.hash=active;
    updateLocation();
  }
  document.documentElement.classList.toggle('dark',dark > 0.49);
  get('.sun').style.opacity=mobile && stage?.knead.ready && !compact ? 1-ease(t,.27,.64)+ease(t,5.97,6.18) : 1;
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
  const nextCaption=!animated ? pressStill
    : t<3.16?'Tip a spoonful of sweet filling into the centre. Leave the rim clear so the dough can seal.'
    : t<3.91?'Close the wooden mould. Its ridges press the two edges into a single scalloped seam.'
    :'Lift the lid. The seal holds, keeping every crumb of filling inside as the half-moon goes into the oil.';
  if(nextCaption!==caption){
    caption=nextCaption;
    pressCopy.textContent=caption;
  }
  if(animated)pressCopy.style.opacity=ease(Math.min(Math.abs(t-3.16),Math.abs(t-3.91)),0,.045);
  chapters.forEach((section,i) => {
    const delta = i===0&&livePrep?0:i===1 ? (t-3.1)*.093 : t-stops[i+1];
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
    roll: t<1 ? 0.25 + turn*0.95 : 0.025 + lift*0.095 + arc*0.14,
    turn: t<1 ? -0.12+turn*2.3 : arc*0.52,
    size: sceneSize,
    scale: t<1 ? 1+0.46*turn : 1.14*lift + (1-lift)*Math.min(launchWidth*0.78,height*1.63)/sceneSize,
    opacity: stillBreak ? 0 : 1-toKitchen + ease(t,6.18,6.44),
  };
  if(t<.64){
    const arrival=entry.turn*(1-ease(t,0,.64));
    pose.turn-=1.36*arrival;
    pose.y-=.19*arrival;
    pose.roll+=.52*arrival;
    pose.scale*=1-.3*arrival;

  }
  pose.opacity = clamp(pose.opacity);
  if (pose.opacity===0) pose.scale = 0;
  show(get('.shadow'),stillBreak ? 0 : .95*(1-turn+fresh));
  if (stage) {
    stage.render(t,pose,pointer,detail,pressing,cooking,working);
  } else {
    source.style.left = pose.x*100+'%';
    source.style.top = pose.y*100+'%';
    source.style.transform = 'translate(-50%,-50%) rotate('+(-pose.roll)+'rad) scale('+pose.scale+')';
    show(source,pose.opacity);
  }
  // The photograph is used only as a still in the nonanimated reader.
  get('.halves').hidden=!stillBreak;
  if(stillBreak)halves.forEach((piece,i)=>{
    const side=i===0?-1:1;
    piece.style.transformOrigin=(i===0?'25%':'75%')+' 50%';
    piece.style.transform='translate('+(-50+side*7)+'%,'+(-50+side*6)+'%) rotate('+side*19+'deg)';
    piece.parentElement.style.visibility='visible';
  });
  show(get('.finale'),ease(t,7.15,7.7));
  show(get('.progress'),ease(t,0.46,0.81)-ease(t,7.15,7.65));
  get('.rail span').style.transform = 'scaleX('+story.time/storyLength+')';
  mix(time,animated,liveOil);
}

size();
const scroll = gsap.to(story,{
  time:storyLength, ease:'none',onUpdate:draw,
  scrollTrigger:{trigger:'#story',start:'top top',end:'bottom bottom',scrub:compact ? true : 0.38,
    onRefresh:size,invalidateOnRefresh:false},
}).scrollTrigger;
function go(index,instant=false) {
  if(index===stops.length){
    warm(8);
    offer.scrollIntoView({behavior:compact||instant?'instant':'smooth'});
    return;
  }
  const n = Math.max(0,Math.min(stops.length-1,index));
  const enter = compact ? stops[n] : ({1:.69,2:1.97,3:4.83,4:5.94})[n] ?? stops[n];
  warm(enter);
  window.scrollTo({top:scroll.end*toScroll(enter)/storyLength,behavior:compact || instant?'instant':'smooth'});
}
function followHash(hash=location.hash) {
  if(hash==='#order')return go(stops.length,true);
  if(hash==='#sealed'){
    window.scrollTo({top:scroll.end*toScroll(4.08)/storyLength,behavior:'instant'});
    return;
  }
  const index = links.findIndex(link=>link.hash===(["#fold","#filling"].includes(hash)?"#press":hash));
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
  if(link.hash==='#order')return go(stops.length);
  const index = links.findIndex(item=>item.hash===link.hash);
  if (index>=0) history.replaceState(null,'',links[index].hash);
  go(index);
}));
get('.again').onclick = ()=>{history.replaceState(null,'',links[0].hash);go(0)};
get('.previous').onclick = ()=>go(active-1);
get('.next').onclick = ()=>go(active+1);
window.addEventListener('hashchange',()=>followHash());
window.addEventListener('scroll',updateLocation,{passive:true});
window.addEventListener('resize',size);
reduced.addEventListener('change',()=>{if(!preference)location.reload()});
// Hover makes one full revolution across the displayed pastry. Dragging
// uses relative travel so the same control works on touch and for extra turns.
let drag=null;
function spin(yaw,tilt) {
  if(!turned&&Math.abs(yaw)>.25){
    turned=true;
    get('.annotation span').innerHTML='A little taste<br>of home.';
  }
  gsap.killTweensOf(pointer);
  if(compact){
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
  if(!stage||dialog.open||get('#basket').open||story.time>.18||!e.isPrimary)return;
  if(e.pointerType==='mouse')get('.sun').style.translate=(.5-e.clientX/width)*1.8+'% '+(.5-e.clientY/height)*1.8+'%';
  const size=heroWidth();
  if(drag && drag.id===e.pointerId) {
    spin(drag.yaw+(e.clientX-drag.x)*Math.PI*2/(size*.82),
      gsap.utils.clamp(-.75,.75,drag.tilt+(e.clientY-drag.y)*1.6/size));
  } else if(!compact && e.pointerType==='mouse' && e.buttons===0 && e.target===viewer) {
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
  if(!compact){
    if(setting('kitchen-context-lost','1'))location.reload();
    else {
      const url=new URL(location.href);
      url.searchParams.set('motion','still');
      location.replace(url);
    }
    return;
  }
  canvas.hidden=true;
  get('.annotation span').innerHTML='A little taste<br>of home.';
  draw();
}
canvas.addEventListener('webglcontextlost',fallback);
async function start() {
  try {
    const [{kitchen}] = await Promise.all([import('./pastry.js'),source.decode()]);
    stage = kitchen(canvas,source,draw);
    if (!stage) return fallback();
    source.hidden = true;
    if(!story.time && performance.now()<1800){
      entry.turn=1;
      gsap.to(entry,{turn:0,duration:1.35,ease:'power3.out',onUpdate:draw});
    }
    draw();
  } catch(error) {
    console.warn('Using still photography',error);
    fallback();
  }
}
ScrollTrigger.refresh();
followHash(originHash);
syncLocation=true;
if(compact)fallback();
else start();
