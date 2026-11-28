import {PerspectiveCamera,Vector3} from 'three';
import {getWholeVillaCameraBounds,type CameraViewport} from './camera-composition.ts';
import type {FloorId,HouseStructure,FixedCameraView} from '../types/space.ts';
export function buildUnit02ReviewCamera(mode:string,structures:Record<FloorId,HouseStructure>,viewport:CameraViewport):FixedCameraView{
 const bounds=getWholeVillaCameraBounds(structures);
 if(mode==='stairs'){
  const points=Object.values(structures).flatMap(s=>s.rooms.filter(r=>r.name.includes('楼梯')).flatMap(r=>r.boundary));
  if(points.length){bounds.minX=(Math.min(...points.map(p=>p.x))-6000)/1000-.6;bounds.maxX=(Math.max(...points.map(p=>p.x))-6000)/1000+.6;bounds.minZ=(Math.min(...points.map(p=>p.y))-4500)/1000-.3;bounds.maxZ=(Math.max(...points.map(p=>p.y))-4500)/1000+.3;}
 }
 const target=new Vector3((bounds.minX+bounds.maxX)/2,(bounds.minY+bounds.maxY)/2,(bounds.minZ+bounds.maxZ)/2);
 const direction=mode==='whole'?new Vector3(-.8,.6,.9).normalize():new Vector3(0,.08,-1).normalize();
 const camera=new PerspectiveCamera(42,viewport.width/viewport.height,.1,150);let distance=5;const corners=[bounds.minX,bounds.maxX].flatMap(x=>[bounds.minY,bounds.maxY].flatMap(y=>[bounds.minZ,bounds.maxZ].map(z=>new Vector3(x,y,z))));let fitted=false;
 for(let i=0;i<150;i++){camera.position.copy(target).addScaledVector(direction,distance);camera.lookAt(target);camera.updateMatrixWorld();fitted=corners.every(p=>{const q=p.clone().project(camera);return Math.abs(q.x)<.9&&Math.abs(q.y)<.9&&q.z>-1&&q.z<1;});if(fitted)break;distance*=1.04;}
 if(!fitted)throw Error('Whole model camera did not fit actual bounds');
 return{id:'unit02-global-'+mode,name:mode==='stairs'?'四层共梯连续剖切｜实际同场景':mode==='section'?'全屋与地下连续剖切｜实际同场景':'02全屋与南北庭院｜实际同场景',floor:'B1',scope:'floor',mode:'perspective',fov:42,cameraPosition:{x:camera.position.x,y:camera.position.y,z:camera.position.z},target:{x:target.x,y:target.y,z:target.z},description:'由当前实际模型边界和双向视场拟合；虚拟检查相机，不代表人体可达。'};
}
