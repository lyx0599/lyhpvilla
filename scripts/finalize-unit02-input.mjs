import fs from 'node:fs';
import {getStairSystemGeometryFingerprint} from '../lib/stair-systems.ts';
import {getDrawingItemGeneratedFingerprint} from '../lib/drawing-items.ts';
const p='data/default-workspace.json';const d=JSON.parse(fs.readFileSync(p,'utf8'));
for(const s of d.stairSystems)s.lighting.geometryFingerprint=getStairSystemGeometryFingerprint(s,d.houseStructuresByFloor);
let refreshed=0;for(const item of d.drawingItems)if(item.generatedKey&&item.generatedFingerprint){item.generatedFingerprint=getDrawingItemGeneratedFingerprint(item);refreshed++;}
// Source scans remain frozen as references. Candidate 2D uses actual model layers
// until fresh02 native projections are available; do not display01 raster behind02.
for(const f of d.floors){delete f.floorPlanImage;if(f.visualSettings?.layerVisibility)f.visualSettings.layerVisibility.baseFloorPlan=false;}
fs.writeFileSync(p,JSON.stringify(d,null,2)+'\n');
console.log(JSON.stringify({refreshedCurrentDrawingFingerprints:refreshed,stairFingerprints:d.stairSystems.length,sourceHistory:'frozen-input/source-model-f499.json unchanged'}));
