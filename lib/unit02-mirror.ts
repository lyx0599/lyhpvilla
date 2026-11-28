/** One affine frame for all adopted floors/yards. No renderer-root-only mirroring. */
export const UNIT02_PLAN_AXIS_X_MM = 6000;
export type PlanPoint = {x:number;y:number};
export type WorldPoint = {x:number;y:number;z:number};
export function mirrorPlanPoint<T extends PlanPoint>(p:T):T {
  return {...p,x:2*UNIT02_PLAN_AXIS_X_MM-p.x};
}
export function mirrorPlanVector<T extends PlanPoint>(v:T):T {return {...v,x:-v.x};}
export function mirrorWorldPoint<T extends WorldPoint>(p:T):T {return {...p,x:-p.x};}
export function mirrorWorldVector<T extends WorldPoint>(p:T):T {return {...p,x:-p.x};}
const degrees=(angle:number)=>((angle%360)+360)%360;
/** Directed segment tangent angle (endpoints keep their IDs/order). */
export function mirrorTangentDegrees(angle:number){return degrees(180-angle);}
/** M R(theta) F = R(-theta) M F: reflect the asymmetric local shape as well. */
export function mirrorFurniturePose<T extends {x:number;y:number;rotation:number;flipX?:boolean;flipY?:boolean}>(pose:T):T {
  const next={...pose,x:100-pose.x,rotation:degrees(-pose.rotation)};
  if(pose.flipX)delete next.flipX;else next.flipX=true;
  return next;
}
/** Preserve original ring orientation and anchor after the negative-determinant map. */
export function mirrorPlanRing<T extends PlanPoint>(points:T[]):T[]{
  if(!points.length)return [];
  const closed=points.length>1&&points[0].x===points[points.length-1].x&&points[0].y===points[points.length-1].y;
  const ring=(closed?points.slice(0,-1):points).map(mirrorPlanPoint);
  const mirrored=[ring[0],...ring.slice(1).reverse()];
  return closed?[...mirrored,{...mirrored[0]}]:mirrored;
}
/** Bake reflected mesh vertices/normals with positive front-face winding. */
export function mirrorIndexedWorldMesh(positions:number[],indices:number[],normals?:number[]){
  if(positions.length%3||indices.length%3||(normals&&normals.length!==positions.length))throw Error('Malformed indexed mesh');
  const p=positions.map((value,i)=>i%3===0?-value:value);
  const n=normals?.map((value,i)=>i%3===0?-value:value);
  const ix=indices.slice();for(let i=0;i<ix.length;i+=3)[ix[i+1],ix[i+2]]=[ix[i+2],ix[i+1]];
  return {positions:p,indices:ix,normals:n};
}
