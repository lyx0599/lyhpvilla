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
