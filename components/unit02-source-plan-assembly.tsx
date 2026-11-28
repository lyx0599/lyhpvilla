"use client";
import type {ReactNode} from 'react';
/** Explicit adapter for immutable source-frame assemblies, not the scene root.
 * Primary workspace, cameras and ordinary structure are already in02 coordinates.
 * Three reverses front-face winding for each negative-determinant object matrix;
 * evidence exports additionally bake a positive-winding world geometry.
 */
export function SourcePlanAssembly({children}:{children:ReactNode}){
 return <group name="unit02-canonical-assembly-adapter" scale={[-1,1,1]} userData={{sourceCoordinateFrame:'adopted-R11-canonical',targetCoordinateFrame:'unit02-world',unit02AssemblyReflection:true}}>{children}</group>;
}
