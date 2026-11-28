import assert from 'node:assert/strict';
import {mirrorPlanPoint,mirrorWorldPoint,mirrorFurniturePose,mirrorTangentDegrees,mirrorPlanRing,mirrorIndexedWorldMesh} from '../lib/unit02-mirror.ts';
const near=(a,b)=>assert.ok(Math.abs(a-b)<1e-9,`${a} versus ${b}`);
const signedArea=p=>p.reduce((a,v,i)=>{const q=p[(i+1)%p.length];return a+v.x*q.y-q.x*v.y},0)/2;
for(const p of [{x:-100,y:-1650},{x:3954.2715716167227,y:9349.314},{x:13000,y:13349.314}]){const t=mirrorPlanPoint(mirrorPlanPoint(p));near(t.x,p.x);near(t.y,p.y);}
const p={x:950,y:4147},q={x:10264.057,y:9349.314};const a=mirrorPlanPoint(p),b=mirrorPlanPoint(q);near(Math.hypot(p.x-q.x,p.y-q.y),Math.hypot(a.x-b.x,a.y-b.y));
const ring=[{x:0,y:0},{x:300,y:0},{x:300,y:200},{x:0,y:200}];near(signedArea(ring),signedArea(mirrorPlanRing(ring)));assert.deepEqual(mirrorPlanRing(mirrorPlanRing(ring)),ring);
for(const theta of [0,30,90,180,270])for(const flipX of [false,true]){
 const pose={x:23,y:77,rotation:theta,flipX};const mirrored=mirrorFurniturePose(pose),twice=mirrorFurniturePose(mirrored);near(twice.x,pose.x);near(twice.rotation,theta);assert.equal(Boolean(twice.flipX),flipX);
 const transform=(v,t,f)=>{const c=Math.cos(t*Math.PI/180),s=Math.sin(t*Math.PI/180),x=f?-v.x:v.x;return{x:c*x-s*v.y,y:s*x+c*v.y}};
 const v={x:120,y:37},old=transform(v,theta,flipX),actual=transform(v,mirrored.rotation,Boolean(mirrored.flipX));near(actual.x,-old.x);near(actual.y,old.y);
}
assert.equal(mirrorTangentDegrees(0),180);assert.deepEqual(mirrorWorldPoint({x:2,y:2.8,z:-4}),{x:-2,y:2.8,z:-4});
const mesh={positions:[0,0,0,1,0,0,0,1,0],indices:[0,1,2],normals:[0,0,1,0,0,1,0,0,1]};const m=mirrorIndexedWorldMesh(mesh.positions,mesh.indices,mesh.normals);assert.deepEqual(m.indices,[0,2,1]);const twice=mirrorIndexedWorldMesh(m.positions,m.indices,m.normals);twice.positions.forEach((x,i)=>near(x,mesh.positions[i]));assert.deepEqual(twice.indices,mesh.indices);
console.log('PASS shared-frame points, distance/area/elevation invariance, local asymmetric pose, winding/normals and double reflection. Full model integration still pending.');
