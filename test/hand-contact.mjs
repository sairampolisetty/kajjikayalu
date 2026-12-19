import * as T from 'three';
import assert from 'node:assert/strict';
import {preparation} from '../src/knead.js';
// Independent mesh regression test. Traverse bounding boxes of triangle
// patches, then test edges in both directions for every overlapping pair.
// Usage: node test/hand-contact.mjs [step in percent] [start] [end]
const root=new T.Group();
const update=preparation(root,...Array.from({length:4},()=>new T.Texture()));
const arms=root.children.slice(-2);
const foods=[];root.traverse(n=>{if(n.geometry?.parameters?.widthSegments===72)foods.push(n)});

const ray=new T.Ray(),hit=new T.Vector3(),dir=new T.Vector3();
function cut(a,b,c,d,e){
  ray.set(a,dir.subVectors(b,a));
  return ray.intersectTriangle(c,d,e,false,hit)&&hit.distanceToSquared(a)<=dir.lengthSq();
}
function crosses(aa,bb){
  const [a,b,c]=aa,[d,e,f]=bb;
  return cut(a,b,d,e,f)||cut(b,c,d,e,f)||cut(c,a,d,e,f)||cut(d,e,a,b,c)||cut(e,f,a,b,c)||cut(f,d,a,b,c);
}
function tree(m){
  const g=m.geometry,v=Array.from({length:g.attributes.position.count},()=>new T.Vector3());
  const ix=g.index.array;
  function split(x,y,w,h){
    const bounds=new T.Box3(),n={bounds};
    if(w*h<=4){
      n.tri=[];
      for(let j=y;j<y+h;j++)for(let i=x;i<x+w;i++){
        const start=6*(j*cols+i);
        for(let k=start;k<=start+3;k+=3)n.tri.push([v[ix[k]],v[ix[k+1]],v[ix[k+2]]]);
      }
      n.refresh=()=>{bounds.makeEmpty();for(const tri of n.tri)for(const p of tri)bounds.expandByPoint(p);};
    }else{
      const a=w>=h?w>>1:h>>1;
      n.left=w>=h?split(x,y,a,h):split(x,y,w,a);
      n.right=w>=h?split(x+a,y,w-a,h):split(x,y+a,w,h-a);
      n.refresh=()=>{n.left.refresh();n.right.refresh();bounds.copy(n.left.bounds).union(n.right.bounds)};
    }
    return n;
  }
  const cols=g.parameters?.widthSegments||ix[2];
  const n=split(0,0,cols,ix.length/(6*cols));
  n.update=()=>{for(let j=0;j<v.length;j++)v[j].fromBufferAttribute(g.attributes.position,j).applyMatrix4(m.matrixWorld);n.refresh()};
  n.name=m.name;
  return n;
}
function collide(a,b){
  if(!a.bounds.intersectsBox(b.bounds))return false;
  if(a.left)return collide(b,a.left)||collide(b,a.right);
  if(b.left)return collide(a,b.left)||collide(a,b.right);
  for(const tri of a.tri)for(const other of b.tri)if(crosses(tri,other))return true;
  return false;
}
const skin=arms.map(a=>a.children.filter(m=>m.geometry.attributes.palmUV).map(tree));
const dough=foods.map(tree);
assert.equal(foods.length,3);
for(const parts of skin)assert.deepEqual(parts.map(p=>p.name),['palm','index','middle','ring','little','thumb']);
const failures={};let minGap=5;
const increment=Number(process.argv[2]||.25);
assert(increment>0);
let frames=0;
let minBowl=Infinity,worst=0,where=0;
const prev=[];
const profile=[[0,-.108],[.87,-.108],[.95,-.099],[1.027,-.061],[1.102,.013],[1.18,.125],[1.195,.146],[1.216,.152],[1.235,.152]];
function rim(r){
 for(let i=1;i<profile.length;i++){
   const [x,z]=profile[i]; if(r>x)continue;
   const [a,b]=profile[i-1];return b+(r-a)*(z-b)/(x-a);
 }
 return -.23;
}
for(let f=0;f*increment<=100;f++){
  const p=f*increment;
  if(p<Number(process.argv[3]||0)||p>Number(process.argv[4]||100))continue;
  update(p,false);root.updateMatrixWorld(true);
  const bounds=arms.map(m=>new T.Box3().setFromObject(m,true));
  const gap=bounds[1].min.x-bounds[0].max.x;
  minGap=Math.min(minGap,gap);
  if(gap<.06)(failures.hands??=[]).push(p);
  for(const piece of dough)piece.update();
  for(const [index,hand] of skin.entries()){
    for(const part of hand)part.update();
    const arm=arms[index];
    if(prev[index]&&p>=15&&p<=65){
      const change=arm.position.distanceTo(prev[index])/increment;
      if(change>worst){worst=change;where=p}
    }
    prev[index]=arm.position.clone();
    if(p<57)for(const part of arm.children){
      const a=part.geometry.attributes.position;
      for(let j=0;j<a.count;j++){
        hit.fromBufferAttribute(a,j).applyMatrix4(part.matrixWorld);
        const r=Math.sqrt(hit.x**2+hit.y**2);
        if(r>1.235)continue;
        const room=hit.z-rim(r);
        if(room<-.001)(failures.bowl??=[]).push(p);
        minBowl=Math.min(minBowl,room);
      }
    }
    for(let j=1;j<hand.length;j++)for(let k=j+1;k<hand.length;k++){
      if(collide(hand[j],hand[k]))(failures[hand[j].name+' vs '+hand[k].name]??=[]).push(p);
    }
    if(p>7)for(let k=0;k<3;k++){
      if(k<2&&p>=64)continue;
      for(const part of hand)if(collide(part,dough[k])){
        if(process.env.TRACE)console.log(p,arms[index].name,part.name,k,hit.toArray().map(n=>n.toFixed(3)).join(' '));
        const label=arms[index].name+' '+part.name+' v '+k;
        (failures[label]??=[]).push(p);
      }
    }
  }
  frames++;
}
console.log({minGap,frames,minBowl,worst,where});
for(const [k,v] of Object.entries(failures)){
 const ranges=[];for(const t of v){if(ranges.length&&t<=ranges.at(-1)[1]+increment+.0001)ranges.at(-1)[1]=t;else ranges.push([t,t])}
 console.log(k,JSON.stringify(ranges));
}
assert(frames>0);
assert.equal(Object.keys(failures).length,0);
