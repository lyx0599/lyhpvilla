import assert from 'node:assert/strict';
import fs from 'node:fs';
import crypto from 'node:crypto';
import {applyWorkspaceMigrations} from '../lib/workspace-migrations.ts';
import {validateWorkspaceReferences} from '../lib/workspace-reference-validator.ts';
const read=p=>JSON.parse(fs.readFileSync(new URL('../'+p,import.meta.url)));
const sha=b=>crypto.createHash('sha256').update(b).digest('hex');
const bytes=fs.readFileSync(new URL('../data/default-workspace.json',import.meta.url)),m=JSON.parse(bytes);
assert.equal(sha(bytes),'16001f8ad88fc22da3ed7343a0002ce3907f1339f45eddf0009f190b767a1c83');
assert.equal(m.defaultWorkspaceRevision,'UNIFIED-JOINT-20261128-R12-UNIT02-MIRROR-CANDIDATE');
assert.deepEqual(applyWorkspaceMigrations(m).workspace,m,'Publication must not migrate reflected coordinates back');
assert.deepEqual(validateWorkspaceReferences(m).errors,[]);
assert.equal(m.furniture.length,111);assert.equal(new Set(m.furniture.map(f=>f.id)).size,111);
assert.ok(m.furniture.every(f=>f.position.flipX===true),'All current adopted furniture has persistent local reflection');
const binding=read('public/model-releases/2026-11-29-r12-publication.json');
assert.equal(binding.reviewedRenderSourceSha256,'d832700cc0e7032ee7426afb46aa5fb37259c906cf8e4f415c441ddc9b02487f');
const plans=read('public/unit02-plans/manifest.json');
assert.equal(plans.identity.modelFileSha256,sha(bytes));assert.equal(plans.identity.sourceBundleSha256,binding.reviewedRenderSourceSha256);
assert.deepEqual(plans.files.map(f=>f.file).sort(),['B2-up.svg','B1-section.svg','1F-closed.svg','1F-expanded.svg','2F-entry0.svg','YARD-site.svg'].sort());
for(const f of plans.files){
 const meta=f.metadata;
 assert.equal(meta.modelSha256,sha(bytes));assert.equal(meta.sourceSha256,binding.reviewedRenderSourceSha256);assert.equal(meta.handDrawing,false);assert.equal(meta.sharedAxisPlanXmm,6000);assert.equal(meta.northUnchanged,true);assert.equal(meta.allVisibleFurnitureIncluded,true);
 const expected=m.furniture.filter(x=>(x.floorId===f.floor||(f.floor==='YARD'&&x.floorId==='1F'))&&x.visible!==false&&!x.hidden&&x.render3d?.visibleIn3d!==false).map(x=>x.id).sort();
 assert.deepEqual([...meta.furnitureOwners].sort(),expected,'Native furniture coverage '+f.file);
 if(f.floor==='1F')assert.deepEqual([...meta.chairIds].sort(),['R1','R2','R3','R4','R5','R6']);
 const b=fs.readFileSync(new URL('../public/unit02-plans/'+f.file,import.meta.url));assert.equal(sha(b),f.sha256);assert.ok(b.toString().includes(sha(bytes)));assert.match(meta.nativeGzipSha256,/^[a-f0-9]{64}$/);assert.match(meta.stairPanelsNativeGzipSha256,/^[a-f0-9]{64}$/);
}
process.env.R12_RELEASE_VALIDATE_ONLY='1';await import('./write-r12-unit02-release-manifest.mjs');delete process.env.R12_RELEASE_VALIDATE_ONLY;
console.log('R12 exact model, unchanged migrations, references, frozen-source/adapter binding, six native plans and visible furniture coverage verified. Native equivalence and physical-use boundaries remain limited to independent archived reports.');
