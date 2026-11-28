import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import {execFileSync} from 'node:child_process';
import {fileURLToPath} from 'node:url';
const root=path.resolve(path.dirname(fileURLToPath(import.meta.url)),'..');
const read=p=>JSON.parse(fs.readFileSync(path.join(root,p),'utf8'));
const sha=b=>crypto.createHash('sha256').update(b).digest('hex');
const binding=read('public/model-releases/2026-11-29-r12-publication.json');
const frozen=read('public/model-releases/2026-11-29-r12-frozen-source.json');
const full=read('public/model-releases/2026-11-29-r12-full-frozen-source.json');
const bytes=fs.readFileSync(path.join(root,'data/default-workspace.json')),model=JSON.parse(bytes);
if(sha(bytes)!==binding.modelSha256||model.defaultWorkspaceRevision!==binding.modelRevision)throw Error('R12 model identity mismatch');
if(sha(JSON.stringify(frozen.files))!==binding.reviewedRenderSourceSha256)throw Error('R12 reviewed source catalog mismatch');
const adapters=new Map(binding.sourceAdapters.map(x=>[x.path,x]));
for(const f of full.files){
 if(f.path==='public/release-manifest.json')continue;
 const actual=sha(fs.readFileSync(path.join(root,f.path))),a=adapters.get(f.path);
 if(a?(a.beforeSha256!==f.sha256||a.afterSha256!==actual):actual!==f.sha256)throw Error('Frozen source/explicit adapter mismatch: '+f.path);
}
const publication=binding.publicationSourceFiles.map(f=>{if(sha(fs.readFileSync(path.join(root,f.path)))!==f.sha256)throw Error('R12 publication source changed: '+f.path);return f;});
if(sha(JSON.stringify(publication))!==binding.publicationSourceSha256)throw Error('R12 publication bundle mismatch');
if(binding.phase!=='PMO_ADOPTED_R12_UNIT02_DESIGN_RELEASE'||sha(fs.readFileSync(path.join(root,binding.adoptionRecord)))!==binding.adoptionRecordSha256)throw Error('R12 actual adoption record missing');
const commit=process.env.GITHUB_SHA||execFileSync('git',['rev-parse','HEAD'],{cwd:root,encoding:'utf8'}).trim();
const dirty=execFileSync('git',['status','--porcelain','--untracked-files=normal'],{cwd:root,encoding:'utf8'}).trim().length>0;
const manifest={sourceCommit:commit,workingTreeDirty:dirty,modelRevision:model.defaultWorkspaceRevision,modelSha256:sha(bytes),productionModelSha256:sha(bytes),reviewedModelSha256:sha(bytes),reviewedRenderSourceSha256:binding.reviewedRenderSourceSha256,reviewedFullSourceTreeSha256:full.fullSourceTreeSha256,publicationSourceSha256:binding.publicationSourceSha256,publicationAdapters:binding.sourceAdapters,publicationIdentityExclusions:binding.publicationIdentityExclusions,generatedAt:new Date().toISOString(),integrationStatus:'pmo-adopted-r12-unit02-design-model',reviewQueue:binding.reviewQueue,reviewScopes:binding.reviewScopes,scope:binding.scope,openItems:binding.retainedLimits,floors:Object.fromEntries(['B2','B1','1F','2F','YARD'].map(id=>[id,{walls:model.houseStructuresByFloor[id].walls.length,furniture:model.furniture.filter(x=>x.floorId===id).length}])),publicationBindingRecord:'model-releases/2026-11-29-r12-publication.json'};
if(process.env.R12_RELEASE_VALIDATE_ONLY!=='1')fs.writeFileSync(path.join(root,'public/release-manifest.json'),JSON.stringify(manifest,null,2)+'\n');
console.log(`R12 model ${manifest.modelSha256}; reviewed source ${binding.reviewedRenderSourceSha256}; publication source ${binding.publicationSourceSha256}; commit ${commit}`);
