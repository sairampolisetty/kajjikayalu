import { contactTime } from './drop.js';
import { frying } from './frying.js';
import { woodenMould } from './mould.js';
import * as THREE from 'three';

const lerp = THREE.MathUtils.lerp;
const ramp = (t, a, b) => THREE.MathUtils.smoothstep(t, a, b);
const tau = 2 * Math.PI;

function randomSeries(seed) {
  return () => {
    seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
    return seed / 4294967296;
  };
}

// Sample the silhouette and build both rounded faces, meeting at the pressed rim.
function friedShell(image) {
  const canvas = document.createElement('canvas');
  canvas.width = image.naturalWidth;
  canvas.height = image.naturalHeight;
  const { width, height } = canvas;
  const context = canvas.getContext('2d');
  context.drawImage(image, 0, 0);
  const pixels = context.getImageData(0, 0, width, height).data;
  const solid = (x, y) => pixels[(y * width + x) * 4 + 3] > 160;
  const points = [], uv = [], indices = [];
  const rows = 64;
  let columns = 0;
  for (let x = 1; x < width; x += 7) {
    let top = 0, bottom = height - 1;
    while (top < height && !solid(x, top)) top++;
    while (bottom > top && !solid(x, bottom)) bottom--;
    if (bottom <= top + 1) continue;
    const col = columns++;
    for (let row = 0; row <= rows; row++) {
      const angle = tau * row / rows;
      const v = (1 - Math.cos(angle)) / 2;
      const y = lerp(top, bottom, v);
      const light = pixels[(Math.floor(y) * width + x) * 4 + 1] / 255;
      const depth = Math.sin(angle) * (bottom - top) / width;
      const thickness = 0.29 + 0.045 * light - 0.19 * ramp(v, 0.73, 0.97);
      points.push(x / width - 0.5, (height / 2 - y) / width, depth * thickness);
      uv.push(x / width, 1 - y / height);
      if (row && col) {
        const i = col * (rows + 1) + row;
        const j = i - rows - 1;
        indices.push(j - 1, j, i, j - 1, i, i - 1);
      }
    }
  }
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.Float32BufferAttribute(points, 3));
  geometry.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  geometry.setIndex(indices);
  geometry.computeVertexNormals();
  const map = new THREE.Texture(image);
  map.colorSpace = THREE.SRGBColorSpace;
  map.anisotropy = 4;
  map.needsUpdate = true;
  const material = new THREE.MeshStandardMaterial({
    map, bumpMap: map, bumpScale: 0.0011, roughness: 0.78, emissiveMap: map,
    emissive: 0xffffff, emissiveIntensity: 0.34, side: THREE.DoubleSide,
  });
  return new THREE.Mesh(geometry, material);
}

// The reverse face has its own photograph. Fit each texture column between
// the two rim edges and feather it into the front around the seam.
async function toastedBack(product, redraw) {
  const image = new Image();
  image.src='/story/reverse.webp';
  await image.decode();
  const c=document.createElement('canvas');
  const w=c.width=image.naturalWidth, h=c.height=image.naturalHeight;
  const context=c.getContext('2d');
  context.drawImage(image,0,0);
  const rgba=context.getImageData(0,0,w,h).data;
  const visible=(x,y)=>rgba[(y*w+x)*4+3]>175;
  const bands=[];
  for(let x=0;x<w;x++){
    let top=0,bottom=h-1;
    while(top<h&&!visible(x,top))top++;
    while(bottom>top&&!visible(x,bottom))bottom--;
    if(bottom-top>6) bands.push({x,top,bottom});
  }
  if(!bands.length)return;
  const coords=[];
  const columns=product.geometry.attributes.position.count/65;
  for(let i=0;i<columns;i++){
    const {x,top,bottom}=bands[Math.round((1-i/(columns-1))*(bands.length-1))];
    for(let j=0;j<=64;j++){
      const a=j*tau/64;
      const y=lerp(top+1,bottom-1,(1-Math.cos(a))*.5);
      coords.push(x/w,1-y/h,ramp(-Math.sin(a),0,.29));
    }
  }
  product.geometry.setAttribute('backFaceUV',new THREE.Float32BufferAttribute(coords,3));
  const back=new THREE.Texture(image);
  back.colorSpace=THREE.SRGBColorSpace;
  back.anisotropy=4;
  back.needsUpdate=true;
  const mat=product.material;
  mat.onBeforeCompile = shader=>{
    shader.uniforms.reversePhoto={value:back};
    shader.vertexShader='attribute vec3 backFaceUV; varying vec3 toastUV;\n'+shader.vertexShader.replace(
      '#include <begin_vertex>','#include <begin_vertex>\n toastUV=backFaceUV;');
    shader.fragmentShader='uniform sampler2D reversePhoto; varying vec3 toastUV;\n'+shader.fragmentShader
      .replace('#include <map_fragment>',`
        vec4 crust=mix(texture2D(map,vMapUv),texture2D(reversePhoto,toastUV.xy),toastUV.z);
        diffuseColor.rgb*=crust.rgb;`)
      .replace('#include <emissivemap_fragment>','totalEmissiveRadiance*=crust.rgb;');
  };
  mat.needsUpdate=true;
  redraw();
}

function flakes() {
  const rand = randomSeries(601);
  const mesh = new THREE.InstancedMesh(new THREE.IcosahedronGeometry(1,0),
    new THREE.MeshStandardMaterial({ roughness: 0.76, flatShading: true }), 124);
  const parts = [];
  for (let i = 0; i < mesh.count; i++) {
    const theta = rand() * tau;
    parts.push({theta, r:0.38 + rand()*0.4, z:rand()-0.5, size:0.002+rand()**3*0.012, speed:0.45+rand()});
    mesh.setColorAt(i,new THREE.Color().setHSL(0.067 + rand()*0.035,0.85,0.4 + rand()*0.32));
  }
  mesh.frustumCulled = false;
  const part = new THREE.Object3D();
  function update(t, width, height, origin, scale) {
    mesh.visible = t < .78 && scale > 0;
    if (!mesh.visible) return;
    const phase=performance.now()*.00065;
    const count = 42;
    mesh.count = count;
    for (let i = 0; i < count; i++) {
      const {theta,r,z,size,speed} = parts[i];
      const distance = r * (1 + t * speed);
      const x = Math.cos(theta) * distance;
      const y = Math.sin(theta) * distance * .58 + x * 0.23
        + .028*Math.sin(theta+phase*speed);
      const drop = t * t * 0.75;
      part.position.set(origin.x + width*x, origin.y + (y-drop)*width, z*height*0.28);
      part.rotation.set(theta+t*5+phase,theta*3+t*speed,theta*2+t*2);
      const unit = width * size * scale;
      part.scale.set(unit,unit*0.54,unit*0.7);
      part.updateMatrix();
      mesh.setMatrixAt(i,part.matrix);
    }
    mesh.instanceMatrix.needsUpdate = true;
  }
  return {mesh,update};
}

// Map particles from the source photographs into the camera's coordinate system.
// Their positions use scroll distance, so reversing the story rewinds each drop.
function kitchenDetails() {
  const rand = randomSeries(408);
  const seed = Array.from({length:104},()=>[rand(),rand(),rand(),rand(),rand()]);
  const model = new THREE.InstancedMesh(new THREE.IcosahedronGeometry(1,1),
    new THREE.MeshStandardMaterial({transparent:true,depthWrite:false}),seed.length);
  model.frustumCulled=false;
  const sample = new THREE.Object3D();
  const hue = new THREE.Color();
  let last;
  function update(t,w,h,cameraZ,frame) {
    model.visible = !!frame;
    if (!frame) return;
    const {n,photo,zoom,opacity} = frame;
    const portrait = w<=h;
    const fit = Math.max(w/photo.naturalWidth,h/photo.naturalHeight);
    const iw = photo.naturalWidth*fit, ih = photo.naturalHeight*fit;
    const left = (w-iw)*(portrait ? 0.66 : 0.62);
    const top = (h-ih)*(portrait?0.45:0.5);
    const ox = (portrait?0.61:0.69)*w, oy = 0.49*h;
    const elapsed = t-n+0.6;
    const oil = n>=5;
    model.count = n===6?8:n===1?55:seed.length;
    model.material.roughness=oil?0.09:0.84;
    model.material.opacity=opacity*(n===1?0.42:n===5?0.52:0.86);
    for(let i=0;i<model.count;i++){
      const [a,b,c,d,e]=seed[i];
      const u=(a+elapsed*(0.7+b*0.7)*(oil?3:1.7))%1;
      let x,y,r;
      if(n===1) { // Fine flour hanging above the board
        x=0.34+b*0.33 + Math.sin(u*6+c*4)*0.018;
        y=0.38+c*0.25-u*0.25;
        r=0.00045+0.001*d;
      } else if(n===5){
        x=0.38+b*0.56+u*0.009;
        y=(i%2?0.48:0.86)+0.15*(c-0.5)-u*u*0.12;
        r=0.001+0.0035*d;
      } else {
        x=0.51+0.16*b;
        y=0.703+0.25*u*u-0.055*(0.67-x);
        r=0.0016+0.0017*d;
      }
      const px=ox+(left+iw*x-ox)*zoom, py=oy+(top+ih*y-oy)*zoom;
      const z=h*(e-.35)*.28;
      const distance=1-z/cameraZ;
      sample.position.set((px-w/2)*distance,(h/2-py)*distance,z);
      sample.rotation.set(0,oil?0:c+u*5,oil?0:b*3+u*5);
      const size=iw*r*Math.min(1,7*u,6*(1-u));
      sample.scale.set(size,size*(n===6?1.4+u:oil?1:0.68),size);
      sample.updateMatrix();
      model.setMatrixAt(i,sample.matrix);
      if(last!==n) model.setColorAt(i,hue.setHSL(oil ? .093:.088,oil ? .96:.6,n===1 ? .91:.4+.46*e));
    }
    if(last!==n) model.instanceColor.needsUpdate=true;
    last=n;
    model.instanceMatrix.needsUpdate=true;
  }
  return {model,update};
}

export function kitchen(canvas, source, redraw) {
  const context = canvas.getContext('webgl2',{alpha:true, antialias:true});
  if (!context) return null;
  const renderer = new THREE.WebGLRenderer({canvas,context,alpha:true,antialias:true});
  const mould = woodenMould(renderer,redraw);
  const scene = new THREE.Scene();
  const camera = new THREE.PerspectiveCamera(32,1,1,16000);
  const key = new THREE.DirectionalLight(0xfff4e7,1.72);
  key.position.set(-2,3,4);
  const edge = new THREE.DirectionalLight(0xffcf8b,1.5);
  edge.position.set(1,3,-2);
  scene.add(key,edge,new THREE.HemisphereLight(0xfff6ee,0xe3a979,1.28));
  const product = friedShell(source);
  const fryer = frying(mould,product,redraw);
  const knead={get ready(){return mould.prepReady;}};
  toastedBack(product,redraw).catch(()=>console.warn('Using the front crust on both sides.'));
  const debris = flakes();
  const details = kitchenDetails();
  scene.add(product,debris.mesh,details.model);
  let w,h,empty=false,finalFrame=false;
  function resize() {
    finalFrame=false;
    w = canvas.clientWidth;
    h = canvas.clientHeight;
    renderer.setPixelRatio(Math.min(devicePixelRatio,1.65));
    renderer.setSize(w,h,false);
    camera.aspect = w/h;
    camera.position.z = h / (2 * Math.tan(16 * Math.PI / 180));
    camera.updateProjectionMatrix();
  }
  resize();
  // Let bubbles and oil drops keep moving at a resting scroll position.
  // The scroll renderer owns position, so a pending frame can never move the food.
  let idleFrame, lastDraw=0;
  function render(t, pose, pointer, frame, pressing, cooking, working) {
    cancelAnimationFrame(idleFrame);
    if(working){
      empty=finalFrame=false;
      fryer.reset();
      mould.render(t,w,h,null,true);
      return;
    }
    if(cooking){
      finalFrame=false;
      empty=false;
      const paint=()=>{
        fryer.render(t,w,h,pose);
        lastDraw=performance.now();
      };
      paint();
      if(t>=contactTime(w<=h) && t<6.31){
        const live=now=>{
          if(!document.hidden && now-lastDraw>=1000/28)paint();
          idleFrame=requestAnimationFrame(live);
        };
        idleFrame=requestAnimationFrame(live);
      }
      return;
    }
    if (pressing) {
      if (t>=4.47 && finalFrame) return;
      fryer.reset();
      mould.render(t,w,h);
      finalFrame=t>=4.47;
      empty=false;
      return;
    }
    finalFrame=false;
    product.visible = pose.scale > 0.001;
    product.position.set(w * (pose.x - 0.5),h * (0.5 - pose.y),0);
    const explore=1-ramp(t,.08,.74);
    const yaw=Math.atan2(Math.sin(pointer.yaw),Math.cos(pointer.yaw));
    product.rotation.set(.09+pointer.tilt*explore,pose.turn+(t<.08?pointer.yaw:yaw)*explore,pose.roll,'ZXY');
    product.scale.setScalar(pose.size * pose.scale);
    product.material.transparent = pose.opacity < 1;
    product.material.opacity = pose.opacity;
    debris.update(t,pose.size,h,product.position, t < 1 ? 1-ramp(t,0.3,0.77) : 1);
    details.update(frame?.time ?? t,w,h,camera.position.z,frame);
    const clear = !product.visible && !debris.mesh.visible && !details.model.visible;
    if (!clear || !empty) renderer.render(scene,camera);
    empty = clear;
    if(t<.01 && w>h && !document.hidden){
      lastDraw=performance.now();
      const hover=now=>{
        if(now-lastDraw>55)render(t,pose,pointer,frame,pressing,cooking,working);
        else idleFrame=requestAnimationFrame(hover);
      };
      idleFrame=requestAnimationFrame(hover);
    }
  }
  return {resize,render,mould,fryer,knead,stop(){cancelAnimationFrame(idleFrame)}};
}
