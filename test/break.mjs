// Run with node test/break.mjs. Exercise the actual folded sheet topology.
import assert from 'node:assert/strict';
import * as THREE from 'three';
import {chapati} from '../src/chapati.js';
import {splitShell} from '../src/break.js';
const food=new THREE.Group(), texture=new THREE.Texture();
const bend=chapati(food,texture);
bend(1,1,1);
const sheet=food.children[0], whole=sheet.geometry, a=whole.attributes;
whole.setAttribute('crisp',a.position);
whole.setAttribute('goldUV',a.uv);
const state={crack:{value:0},crust:{value:texture}};
const split=splitShell(food,texture,state);
const right=food.children[2];

function coverage(g){
  let sum=0;
  const t=g.index.array,uv=g.attributes.goldUV;
  for(let i=0;i<t.length;i+=3){
    const x=t[i],y=t[i+1],z=t[i+2];
    const area=(uv.getX(y)-uv.getX(x))*(uv.getY(z)-uv.getY(x))
      -(uv.getY(y)-uv.getY(x))*(uv.getX(z)-uv.getX(x));
    assert.ok(area>=-1e-9,'Inverted or invalid triangle');
    sum+=area;
  }
  return sum;
}

for(const mobile of [false,true]){
  split.update(6.84,mobile);
  assert.ok(Math.abs(coverage(whole)-coverage(sheet.geometry)-coverage(right.geometry))<1e-6);
  assert.equal(right.material,sheet.material);
  assert.equal(state.crack.value,0);
  split.update(7.01,mobile);
  assert.ok(state.crack.value>0);
  for(const half of [sheet,right]){
    assert.equal(half.position.length(),0);
    assert.equal(half.quaternion.w,1);
  }
  let previous=0;
  const poses=[];
  function sample(i){
    split.update(6.84+1.16*i/120,mobile);
    for(const half of [sheet,right]){
      half.updateMatrix();
      assert.equal(half.material.opacity,1);
      assert.deepEqual(half.scale.toArray(),[1,1,1]);
      assert.ok(half.matrix.elements.every(Number.isFinite));
    }
    return [state.crack.value,...sheet.matrix.elements,...right.matrix.elements];
  }
  for(let i=0;i<=120;i++){
    poses.push(sample(i));
    const gap=right.position.x-sheet.position.x;
    assert.ok(gap>=previous-.0001 && gap-previous<.04,'Discontinuous separation');
    previous=gap;
  }
  for(let i=120;i>=0;i--)assert.deepEqual(sample(i),poses[i]);
  split.reset();
  assert.equal(sheet.geometry,whole);
  assert.equal(right.visible,false);
  assert.equal(state.crack.value,0);
}
console.log('Verified intact coverage, rigid separation, reverse playback and reset.');
