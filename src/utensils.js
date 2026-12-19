import * as THREE from 'three';

const {PI,sin,cos,sqrt}=Math;

export function mesh(parent,shape,material){
  const obj=new THREE.Mesh(shape,material);
  obj.receiveShadow=obj.castShadow=true;
  parent.add(obj);
  return obj;
}

export function turn(parent,points,material,horizontal=false){
  const geometry=new THREE.LatheGeometry(points.map(([r,z])=>new THREE.Vector2(r,z)),112);
  if(horizontal)geometry.rotateZ(-PI/2);
  else geometry.rotateX(PI/2);
  return mesh(parent,geometry,material);
}

export function contact(parent){
  const mat=new THREE.ShaderMaterial({
    transparent:true,depthWrite:false,
    uniforms:{amount:{value:.55}},
    vertexShader:`varying vec2 p;
      void main(){ p=uv*2.-1.;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.); }`,
    fragmentShader:`varying vec2 p;uniform float amount;
      void main(){gl_FragColor=vec4(.075,.021,.005,amount*(1.-smoothstep(.43,1.,length(p))));}`
  });
  const shade=new THREE.Mesh(new THREE.PlaneGeometry(2,2),mat);
  parent.add(shade);
  return (x,y,z,rx,ry,a)=>{
    shade.position.set(x,y,z);
    shade.scale.set(rx,ry,1);
    mat.uniforms.amount.value=a;
  };
}

export function specks(parent,radius,z,count,mat){
  const flour=new THREE.InstancedMesh(new THREE.IcosahedronGeometry(1,0),mat,count);
  const dummy=new THREE.Object3D();
  let state=42;
  const random=()=>((state=Math.imul(state,1664525)+1013904223>>>0)/4294967296);
  for(let i=0;i<count;i++){
    const a=2*PI*random(),r=radius*sqrt(random()),d=.001+.0045*random()**5;
    dummy.position.set(r*cos(a),r*sin(a),z);
    dummy.scale.set(1.3*d,d,.44*d);
    dummy.updateMatrix();flour.setMatrixAt(i,dummy.matrix);
  }
  flour.receiveShadow=true;
  parent.add(flour);
}

// Use the same room as the spoon, with a warmer reflection in the brass.
export function metal(room,tint,roughness){
  const mat=new THREE.MeshStandardMaterial({color:tint,roughness,metalness:.48,side:THREE.DoubleSide});
  mat.onBeforeCompile=shader=>{
    shader.uniforms.kitchen={value:room};
    shader.fragmentShader='uniform sampler2D kitchen;\n'+shader.fragmentShader.replace('#include <opaque_fragment>',`
      vec3 r=reflect(-normalize(vViewPosition),normal);
      vec3 env=texture2D(kitchen,0.5+0.47*r.xy,3.).rgb;
      float shine=pow(max(0.,dot(r,normalize(vec3(.5,.45,.8)))),10.);
      float band=smoothstep(.38,.7,abs(r.x-.17*r.y));
      outgoingLight+=diffuseColor.rgb*(env*.94+band*.34+shine*.75);
      #include <opaque_fragment>`);
  };
  return mat;
}

export function chakla(parent,wood,flour){
  const walnut=new THREE.MeshStandardMaterial({map:wood,color:0xb58461,roughness:.57});
  const rim=new THREE.MeshStandardMaterial({map:wood,color:0x82533b,roughness:.48});
  turn(parent,[[0,-.23],[.91,-.23],[.98,-.203],[1,-.16],[1.067,-.14],[1.077,-.126],
    [1.077,-.104],[1.06,-.096],[1.077,-.086],[1.077,-.044],[1.063,-.02],[1.038,-.006],[1,0]],rim);
  const disk=new THREE.CircleGeometry(1,144);
  const uv=disk.attributes.uv;
  for(let i=0;i<uv.count;i++)uv.setX(i,uv.getX(i)*1.64);
  mesh(parent,disk,walnut);
  for(const r of [.952,.966,1.02]){
    const groove=mesh(parent,new THREE.TorusGeometry(r,.0038,8,144),rim);
    groove.position.z=r>1?-.004:.0001;
  }
  specks(parent,.947,.0006,4800,flour);
  contact(parent)(0,0,-.229,1.29,1.28,.54);
  const pin=new THREE.Group();
  parent.add(pin);
  const half=[[.129,0],[.128,.35],[.117,.69],[.108,.793],[.097,.84],[.079,.87],
    [.055,.9],[.052,.945],[.064,1.096],[.073,1.226],[.085,1.312],[.08,1.345],[.065,1.36],[0,1.366]];
  const barrel=turn(pin,[...half.slice(1).reverse().map(([r,x])=>[r,-x]),...half],walnut,true);
  const coords=barrel.geometry.attributes.uv;
  for(let j=0;j<coords.count;j++)coords.setXY(j,coords.getX(j)*2,(barrel.geometry.attributes.position.getX(j)+1.37)/2.74);
  for(const sign of [-1,1])for(const [x,r] of [[.78,.108],[.81,.104],[1.291,.083],[1.316,.084]]){
    const band=mesh(pin,new THREE.TorusGeometry(r,.004,8,48),rim);
    band.rotation.y=PI/2;band.position.x=x*sign;
  }
  return pin;
}

