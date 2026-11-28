import * as THREE from 'three';
/** Materialize the actual rendered buffer in world coordinates, correcting
 * negative-determinant winding. No proxy/replacement meshes are created. */
export function bakeEvidenceWorldGeometry(geometry:THREE.BufferGeometry,matrix:THREE.Matrix4){
 const a=geometry.attributes.position;
 const position:number[]=[];const point=new THREE.Vector3();
 for(let i=0;i<a.count;i++){point.fromBufferAttribute(a,i).applyMatrix4(matrix);position.push(point.x,point.y,point.z);}
 const index=geometry.index?Array.from(geometry.index.array):Array.from({length:a.count},(_,i)=>i);
 if(matrix.determinant()<0)for(let i=0;i<index.length;i+=3)[index[i+1],index[i+2]]=[index[i+2],index[i+1]];
 const normal:number[]=[];const n=geometry.attributes.normal;const normalMatrix=new THREE.Matrix3().getNormalMatrix(matrix);
 if(n)for(let i=0;i<n.count;i++){point.fromBufferAttribute(n,i).applyNormalMatrix(normalMatrix);normal.push(point.x,point.y,point.z);}
 return{position,index,normal:normal.length?normal:null,coordinateFrame:'unit02-world',negativeDeterminantWindingCorrected:matrix.determinant()<0};
}
