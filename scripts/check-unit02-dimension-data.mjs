// Run under Node 22 with --experimental-strip-types (the release helper supplies it).
import assert from 'node:assert/strict';
import fs from 'node:fs';
import {applyWorkspaceMigrations} from '../lib/workspace-migrations.ts';
import {validateWorkspaceReferences} from '../lib/workspace-reference-validator.ts';
import {getStairSystemGeometryFingerprint,validateStairSystems} from '../lib/stair-systems.ts';
import {UNIT02_PLAN_AXIS_X_MM} from '../lib/unit02-mirror.ts';
import {validateWorkspaceDocument} from './workspace-schema-validator.mjs';

const m=JSON.parse(fs.readFileSync(new URL('../data/default-workspace.json',import.meta.url)));
assert.equal(UNIT02_PLAN_AXIS_X_MM,6000);
assert.deepEqual(validateWorkspaceDocument(m),[]);
assert.deepEqual(applyWorkspaceMigrations(m).workspace,m,'Dimensions must survive normal workspace loading exactly');
const refs=validateWorkspaceReferences(m);
assert.deepEqual(refs.errors,[]);
assert.deepEqual(refs.warnings,[]);
for(const stair of m.stairSystems)
  assert.equal(stair.lighting.geometryFingerprint,getStairSystemGeometryFingerprint(stair,m.houseStructuresByFloor));
// Existing registered flights do not match the generic 20-step template.
// Preserve the original diagnostics in addition to the exact stair digest.
const issues=validateStairSystems({...m,structuresByFloor:m.houseStructuresByFloor});
assert.deepEqual(issues.map(x=>x.code),[
  'INVALID_FLIGHT_RISE','LANDING_CONNECTION_MISMATCH','LIGHTING_RESYNC_REQUIRED',
  'INVALID_STEP_COUNT','INVALID_FLIGHT_RISE','LANDING_CONNECTION_MISMATCH','LIGHTING_RESYNC_REQUIRED',
  'INVALID_STEP_COUNT','INVALID_FLIGHT_RISE','LANDING_CONNECTION_MISMATCH','LIGHTING_RESYNC_REQUIRED'
],'Stair validation differs from 875a948');

const {diningFurniture}=await import('../lib/model-preview.ts');
const everyday=m.furniture, party=diningFurniture(everyday,true);
assert.equal(diningFurniture(everyday,false),everyday);
assert.equal(new Set(party.map(f=>f.id)).size,everyday.length);
assert.equal(party.length,everyday.length);
for(const [inventory,n,y,width] of [[everyday,4,5650,135],[party,11,5900,180]]){
  const f1=inventory.filter(f=>f.floorId==='1F'&&!f.hidden);
  const table=f1.find(f=>f.id==='module-1f-table-001');
  const seats=f1.filter(f=>['salon-chair','basement-chair'].includes(f.render3d.variantId));
  assert.deepEqual([table.position.x*120,table.position.y*90,table.dimensions.width,table.dimensions.depth],[5100,y,width,width]);
  assert.equal(seats.length,n);
  assert.equal(inventory.filter(f=>f.floorId==='B2'&&f.render3d.variantId==='basement-chair').length,n===4?5:0);
  assert.equal(f1.filter(f=>f.render3d.variantId==='salon-lounge').length,2);
  for(const seat of seats){
    const dx=seat.position.x*120-5100,dy=seat.position.y*90-y;
    assert.ok(Math.abs(Math.hypot(dx,dy)-(n===4?890:1205))<.2);
    const a=seat.position.rotation*Math.PI/180;
    assert.ok(Math.abs(dx*Math.cos(a)+dy*Math.sin(a))<.2 && dy*Math.cos(a)-dx*Math.sin(a)<0);
  }
}
assert.deepEqual(m.drawingItems.find(i=>i.id==='L-1F-V1-33').positionMm,{x:5100,y:5650});
