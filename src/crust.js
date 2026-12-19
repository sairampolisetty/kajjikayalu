import * as THREE from 'three';

// The press is measured in board radii. Pan distances and the finished
// product silhouette are in pastry widths. Rotate around the filling.
export const width=1.82;
export const centre=new THREE.Vector3(0,-.382,.085);

// Give each rolled-dough vertex a destination on the blistered shell.
// Both sides of the sheet join the same curved seam as steam inflates it.
export function prepareCrust(food,product,uniforms){
  const [sheet,border]=food.children;
  const src=product.geometry.attributes;
  const rows=65, columns=src.position.count/rows;
  const samples=sheet.geometry.attributes.uv;
  const toPan=new THREE.Matrix4();
  const point=new THREE.Vector3(),normal=point.clone(),tex=new THREE.Vector2();
  const {lerp,clamp}=THREE.MathUtils;
  function sample(attr,c,r){
    const a=Math.floor(c),b=Math.floor(r);
    const k=a*rows+b;
    const read=(offset,index)=>attr.array[offset*attr.itemSize+index];
    const result=attr.itemSize===2?tex:attr===src.normal?normal:point;
    for(let i=0;i<attr.itemSize;i++){
      const left=lerp(read(k,i),read(k+1,i),r-b);
      const right=lerp(read(k+rows,i),read(k+rows+1,i),r-b);
      result.setComponent(i,lerp(left,right,c-a));
    }
    return result;
  }
  function setup(mesh,edge){
    const geometry=mesh.geometry;
    const position=[],direction=[],uv=[];
    const indices=geometry.userData.perimeter;
    for(let i=0;i<geometry.attributes.position.count;i++){
      const j=edge?indices[Math.floor(i/(geometry.attributes.position.count/indices.length))]:i;
      const x=(samples.getX(j)-.5)/(.56*.87);
      const y=(samples.getY(j)-.5)/(.56*.87);
      const v=edge?1:clamp(Math.abs(y)/Math.sqrt(Math.max(1e-7,1-x*x)),0,1);
      const c=clamp((x+1)*.5*(columns-1),0,columns-1.00001);
      const angle=Math.acos(1-2*v)/(2*Math.PI);
      const r=Math.min(63.9999,64*(y<0?1-angle:angle));
      sample(src.position,c,r).multiplyScalar(width).add(centre).toArray(position,3*i);
      // The flat sheet is wound face up. After the fold its outside is
      // the back face, so the destination normals must point inward too.
      // Opposing normals cancel halfway through puffing and streak the shell.
      sample(src.normal,c,r).normalize().negate().toArray(direction,3*i);
      sample(src.uv,c,r).toArray(uv,2*i);
    }
    geometry.setAttribute('crisp',new THREE.Float32BufferAttribute(position,3));
    geometry.setAttribute('crispNormal',new THREE.Float32BufferAttribute(direction,3));
    geometry.setAttribute('goldUV',new THREE.Float32BufferAttribute(uv,2));
    geometry.setAttribute('seam',new THREE.BufferAttribute(new Float32Array(geometry.attributes.position.count),1));
    mesh.material.onBeforeCompile=program=>{
      program.uniforms.crack=uniforms.crack;
      for(const key of ['puff','heat','timer','wet','contact','fizz','crust'])program.uniforms[key]=uniforms[key];
      program.uniforms.toPan={value:toPan};
      program.vertexShader=`
        attribute vec3 crisp,crispNormal;
        attribute vec2 goldUV;
        attribute float seam;
        uniform float crack;
        varying float crease;
        uniform float puff;
        uniform mat4 toPan;
        uniform sampler2D crust;
        varying vec2 pastryUV;
        varying vec3 oilPoint;
      `+program.vertexShader
        .replace('#include <beginnormal_vertex>',`
          #include <beginnormal_vertex>
          objectNormal=mix(objectNormal,crispNormal,puff);
        `)
        .replace('#include <begin_vertex>',`
          vec3 transformed=mix(position,crisp,puff);
          pastryUV=goldUV;
          // A narrow split travels from the crown out to both edges.
          // Only the two banks of the shared cut can move before release.
          crease=0.;
          if(crack>0. && seam!=0.){
            float front=abs(goldUV.y-.53)*1.53;
            float open=smoothstep(front,front+.15,crack);
            transformed.x+=seam*open*.0032;
            crease=open;
          }
          float dome=crisp.z-.085;
          transformed.z+=puff*sign(dome)*smoothstep(.036,.13,abs(dome))*.0218*(texture2D(crust,goldUV).g-.38);
          oilPoint=(toPan*vec4(transformed,1.)).xyz;
        `);
      program.fragmentShader=`
        uniform float heat,wet,timer,contact;
        varying float crease;
        uniform sampler2D crust,fizz;
        varying vec2 pastryUV;
        varying vec3 oilPoint;
      `+program.fragmentShader.replace('#include <opaque_fragment>',`
        if(heat>0. || contact>0.){
          vec3 crustColor=texture2D(crust,pastryUV).rgb;
          float rim=smoothstep(.26,.43,length(pastryUV-vec2(.5,.61)));
          float hot=heat+(.13*rim+.14*(.44-crustColor.g)+.046*sin(21.*pastryUV.x+sin(pastryUV.y*12.))
            +.055*cos(16.*pastryUV.y+sin(34.*pastryUV.x)))*sin(3.14159*heat);
          float sideLight=max(0.,dot(normal,normalize(vec3(.42,.6,1.))));
          vec3 blonde=outgoingLight*vec3(1.15,.91,.59)*(.77+crustColor.g*.64);
          vec3 fried=crustColor*vec3(1.04,.965,.92)*(.77+.37*sideLight);
          outgoingLight=mix(mix(outgoingLight,blonde,smoothstep(.04,.62,hot)),fried,smoothstep(.22,1.,hot));
          float sheen=pow(max(0.,dot(normal,normalize(vec3(.29,.29,1.)))),16.);
          outgoingLight+=wet*(.025+.093*crustColor.g)*sheen*vec3(1.,.86,.46);
          float plane=oilPoint.z+.004*sin(63.*oilPoint.x+timer*3.)+.003*cos(oilPoint.y*87.-timer*5.);
          float submerged=1.-smoothstep(-.031,.023,plane);
          vec3 bubbles=texture2D(fizz,oilPoint.xy*1.3+.5+.008*sin(37.*oilPoint.yx+timer*3.)).rgb;
          vec3 under=mix(outgoingLight*vec3(.86,.46,.12),bubbles,clamp(.38-plane*9.,0.,.96));
          outgoingLight=mix(outgoingLight,under,submerged*contact);
          outgoingLight+=contact*vec3(.56,.28,.07)*(1.-smoothstep(.0,.006,abs(plane)))*bubbles.r;
        }
        outgoingLight*=1.-.89*smoothstep(.18,.98,crease);
        #include <opaque_fragment>
      `);
    };
    mesh.material.needsUpdate=true;
  }
  setup(sheet,false);
  setup(border,true);
  return ()=>{
    food.updateMatrix();
    toPan.makeScale(1/width,1/width,1/width).multiply(food.matrix);
  };
}
