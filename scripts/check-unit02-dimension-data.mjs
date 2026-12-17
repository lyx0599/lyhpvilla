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

// One registered site with net courts separate from the two indicative facade strips.
const garden=m.houseStructuresByFloor.YARD;
const courtItems=everyday.filter(f=>f.floorId==='YARD');
assert.equal(courtItems.length,28);
assert.ok(courtItems.every(f=>f.render3d.variantId.startsWith('garden-')));
assert.equal(courtItems.filter(f=>f.render3d.variantId==='garden-chair').length,4);
assert.equal(garden.fences.length,7);
assert.ok(garden.fences.every(f=>f.material==='hedge'&&f.height===1800&&f.thickness===400));
assert.deepEqual(garden.outdoors.map(o=>o.polygon),m.houseStructuresByFloor['1F'].outdoors.map(o=>o.polygon));
assert.deepEqual(garden.outdoors.map(o=>Math.round(o.area/10000)),[1589,6001]);
assert.equal(Math.round(garden.outdoorSurfaces.find(s=>s.id==='OS-GARDEN-SOUTH-LAWN').area),21034000);
const island=courtItems.filter(f=>f.render3d.variantId==='garden-island');
assert.equal(island.length,1);
assert.deepEqual([island[0].dimensions.width,island[0].dimensions.depth],[90,240]);
assert.deepEqual(courtItems.filter(f=>f.render3d.variantId==='garden-planter').map(f=>[Math.round(f.position.x*120-2159.583),Math.round(f.position.y*90-9686.329)]),[[765,1650],[765,2850],[8125,1650],[8125,2850]]);
assert.ok(!courtItems.some(f=>['wash','prep','rack','grill','tools','divider','canopy'].includes(f.render3d.variantId.slice(7))));
assert.equal(garden.outdoorSurfaces.filter(s=>s.id.startsWith('OS-GARDEN-SOUTH-STEP-')).length,4);
assert.equal(garden.skylights.length,5);
for(const f of courtItems){
  const o=garden.outdoors.find(o=>o.id===f.roomId);
  const x=f.position.x*120,y=f.position.y*90;
  const w=f.dimensions.width*5,d=f.dimensions.depth*5;
  assert.ok(x-w>=o.polygon[0].x&&x+w<=o.polygon[2].x&&y-d>=o.polygon[0].y&&y+d<=o.polygon[2].y,f.id);
  if(o.id.includes('NORTH'))assert.ok(x+w<=o.polygon[0].x+4550,f.id);
  for(const well of garden.skylights)assert.ok(Math.abs(x-well.center.x)>=w+well.width/2||Math.abs(y-well.center.y)>=d+well.depth/2,f.id);
}
const north=garden.outdoors.find(o=>o.id==='OD-YARD-NORTH-001');
const northPath=garden.outdoorZones.find(z=>z.outdoorId===north.id&&z.zoneType==='garden');
assert.equal(Math.round(north.polygon[2].y-north.polygon[0].y),2700);
assert.equal(Math.round(northPath.polygon[2].y-northPath.polygon[0].y),850);
assert.equal(Math.round(garden.fences[3].start.y-garden.fences[2].end.y),1000);

const equipment=garden.outdoorSurfaces.filter(x=>x.id.startsWith("OS-GARDEN-NORTH-EQUIP"));
assert.equal(equipment.length,2);
assert.equal(Math.round(equipment[1].polygon[0].y-equipment[0].polygon[2].y),500);
assert.equal(garden.outdoorSurfaces.find(x=>x.id==="OS-GARDEN-NORTH-GRASS").area,1350000);

const current = id => m.furniture.find(f=>f.id===id);
const fit = (id,x,y,w,d,r) => {
 const item=current(id);
 assert.ok(item && Math.abs(item.position.x*120-x)<.02 && Math.abs(item.position.y*90-y)<.02,id);
 assert.deepEqual([item.dimensions.width,item.dimensions.depth,item.position.rotation],[w,d,r]);
};
fit('furn-2f-master-bedroom-bed-001',3372,7351,186,214,270);
fit('furn-2f-master-pajama',3102,5446,160,59,180);
fit('module-2f-cloak-left',7363,2731.5,225.7,60,90);
fit('module-2f-cloak-right',5151,2731.5,225.7,60,270);
fit('furn-2f-accessory-east',7223,1416,36.8,32,90);
fit('furn-2f-accessory-west',5291,1416,36.8,32,270);
assert.ok(!current('furn-2f-bedroom2-bed-001')&&!current('furn-2f-master-bedroom-large-wardrobe-001'));
assert.equal(m.furniture.filter(f=>f.render3d.variantId==='fitted-seat'&&f.roomId==='ROOM-2F-005').length,2);
assert.equal(m.houseStructuresByFloor['2F'].doors.find(d=>d.id==='D-2F-008').visual.leafCount,2);
const masterBay=m.houseStructuresByFloor['2F'].bayWindows.find(o=>o.id==='BW-2F-002');
assert.deepEqual([masterBay.width,masterBay.depth,masterBay.height,masterBay.sillHeightMm,masterBay.verificationMeta.status],[2000,550,1800,450,'estimated']);
assert.ok(equipment.every(e=>e.area===600000));
assert.equal(Math.round(north.polygon[2].y-equipment[1].polygon[2].y),550);
