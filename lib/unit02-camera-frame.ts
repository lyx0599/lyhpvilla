import type {Furniture,HouseStructure} from '../types/space.ts';
import {mirrorFurniturePose,mirrorPlanPoint,mirrorPlanRing} from './unit02-mirror.ts';
/** Involutive map for the current model, used only to make camera search
 * ordering covariant. No frozen source geometry replaces current scene edits. */
export function inverseUnit02Structure(structure:HouseStructure):HouseStructure{
 const result=structuredClone(structure);
 const visit=(o:any):void=>{
  if(!o||typeof o!=='object')return;
  if(Array.isArray(o)){o.forEach(visit);return;}
  for(const k of ['start','end','center','positionMm'])if(o[k]&&typeof o[k].x==='number'&&typeof o[k].y==='number')o[k]=mirrorPlanPoint(o[k]);
  for(const k of ['boundary','polygon'])if(Array.isArray(o[k])&&o[k][0]&&typeof o[k][0].x==='number')o[k]=mirrorPlanRing(o[k]);
  if(o.kind==='arc'){o.startAngle=(180-o.startAngle+360)%360;o.endAngle=(180-o.endAngle+360)%360;o.direction=o.direction==='clockwise'?'counterclockwise':'clockwise';}
  for(const [k,v] of Object.entries(o))if(!['start','end','center','positionMm','boundary','polygon','coordinateSystem'].includes(k))visit(v);
 };
 visit(result);return result;
}
export function mirrorUnit02Furniture(f:Furniture):Furniture{return {...f,position:mirrorFurniturePose(f.position)};}
